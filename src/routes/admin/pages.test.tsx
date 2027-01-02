import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UNASSIGNED_BRANCH } from '../../lib/queries'
import { db, rpcArgs, writesTo } from '../../test/fakeSupabase'
import {
  bigSpender,
  birthdayProgram,
  birthdayToday,
  customer,
  customerRow,
  deferred,
  program,
  settingsRow,
  visit,
} from '../../test/fixtures'
import { renderApp } from '../../test/render'
import type { Customer } from '../../types'
import { CustomerDetail } from './CustomerDetail'
import { ProfileForm } from './CustomerProfileForm'
import { LoyaltyTransactions, VisitHistory } from './CustomerTables'
import { DailyCheckins } from './DailyCheckins'
import { ReportTakings } from './ReportTakings'

const branches = [
  { id: 'b1', name: 'City', slug: 'city', active: true },
  { id: 'b2', name: 'Beach', slug: 'beach', active: true },
]
beforeEach(() => {
  db.tables = {
    loyalty_program: [program(), bigSpender, birthdayProgram],
    app_settings: [settingsRow],
    branch: branches,
  }
})

describe('customer profile', () => {
  const start = (over: Partial<Customer> = {}) => {
    const view = renderApp(
      <ProfileForm customer={customer({ pointsBalance: 12, lifetimePoints: 12, ...over })} />,
    )
    const press = async (name: string | RegExp) =>
      view.user.click(await screen.findByRole('button', { name }))
    return { ...view, press }
  }
  const dialog = () => within(screen.getByRole('dialog'))
  const redeemed = [
    { points_balance: 2, redeemed_points: 10, reward_type: 'fixed', reward_value: 10 },
  ]

  describe('redeem', () => {
    it('only spends the points, leaving payments alone', async () => {
      db.rpcs.redeem_points = redeemed
      const { user, press } = start()
      await press('Redeem 10 Point')
      expect(dialog().getByText(/can't be undone/)).toBeVisible()
      await user.click(dialog().getByRole('button', { name: 'Redeem' }))
      expect(await screen.findByText(/for \$10 off. New balance: 2./)).toBeVisible()
      expect(screen.getByText('(2 pts)')).toBeVisible()
      expect(rpcArgs('redeem_points')).toEqual([{ p_customer_id: 'c1', p_program_id: 'p10' }])
      expect(writesTo('payment')).toEqual([])
    })

    it('keeps the dialog open on failure', async () => {
      db.rpcs.redeem_points = new Error('refused')
      const { user, press } = start()
      await press('Redeem 10 Point')
      await user.click(dialog().getByRole('button', { name: 'Redeem' }))
      expect(await dialog().findByText('refused')).toBeVisible()
      await user.click(dialog().getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('cannot be pressed twice while redeeming', async () => {
      const pending = deferred<unknown>()
      db.rpcs.redeem_points = () => pending.promise
      const { user, press } = start()
      await press('Redeem 10 Point')
      await user.click(dialog().getByRole('button', { name: 'Redeem' }))
      expect(await screen.findByRole('button', { name: 'Redeeming…' })).toBeDisabled()
      pending.resolve(redeemed)
      expect(await screen.findByText(/New balance: 2./)).toBeVisible()
      expect(rpcArgs('redeem_points')).toHaveLength(1)
    })

    it('needs enough points, or an active program', async () => {
      start({ pointsBalance: 9 })
      expect(await screen.findByText('Not enough points for any reward yet.')).toBeVisible()
      db.tables.loyalty_program = []
      start({ pointsBalance: 9 })
      expect(await screen.findByText('No active loyalty program.')).toBeVisible()
    })
  })

  describe('birthday', () => {
    const born = { birthday: birthdayToday() }

    it('warns on a first visit, and can just be claimed', async () => {
      db.rpcs.claim_birthday = 2026
      const { user, press } = start({ ...born, visitCount: 1 })
      expect(await screen.findByText(/This is the customer's first visit/)).toBeVisible()
      await press(/Mark birthday discount used/)
      await user.click(dialog().getByRole('button', { name: 'Cancel' }))
      await press(/Mark birthday discount used/)
      await user.click(dialog().getByRole('button', { name: 'Claim anyway' }))
      expect(await screen.findByText(/marked as used/)).toBeVisible()
      expect(rpcArgs('claim_birthday')).toEqual([{ p_customer_id: 'c1' }])
      expect(screen.queryByRole('button', { name: /Mark birthday/ })).toBeNull()
    })

    it('keeps the dialog open when the claim fails', async () => {
      db.rpcs.claim_birthday = new Error('refused')
      const { user, press } = start(born)
      await press(/Mark birthday discount used/)
      await user.click(dialog().getByRole('button', { name: 'Mark as used' }))
      expect(await dialog().findByText('refused')).toBeVisible()
    })

    it('cannot be pressed twice while claiming', async () => {
      const pending = deferred<number>()
      db.rpcs.claim_birthday = () => pending.promise
      const { user, press } = start(born)
      await press(/Mark birthday discount used/)
      await user.click(dialog().getByRole('button', { name: 'Mark as used' }))
      expect(await screen.findByRole('button', { name: 'Marking…' })).toBeDisabled()
      pending.resolve(2026)
      expect(await screen.findByText(/marked as used/)).toBeVisible()
    })
  })

  it('saves the profile', async () => {
    db.rpcs.admin_update_customer = (args: Record<string, unknown>) =>
      customerRow({
        name: 'Mai',
        points_balance: 15,
        lifetime_points: 30,
        notes: String(args.p_notes),
      })
    const { user, press } = start()
    expect(screen.getByText('No changes to save')).toBeVisible()
    const set = async (box: HTMLElement, text: string) => {
      await user.clear(box)
      if (text) await user.type(box, text)
    }
    await set(screen.getByLabelText('Name'), 'Mai ')
    await set(screen.getByLabelText('Points balance'), '15')
    await set(screen.getByLabelText(/Lifetime points/), '')
    await user.selectOptions(screen.getByLabelText('Birthday day'), '6')
    await user.selectOptions(screen.getByLabelText('Birthday month'), '7')
    fireEvent.change(screen.getByPlaceholderText(/Allergies/), {
      target: { value: 'x'.repeat(200) },
    })
    expect(screen.getByText('140/140')).toBeVisible()
    await press('Save')
    expect(await screen.findByText(/Mai's profile updated/)).toBeVisible()
    expect(rpcArgs('admin_update_customer')[0]).toMatchObject({
      p_name: 'Mai',
      p_points_balance: 15,
      p_lifetime_points: 0,
      p_birthday: '2000-07-06',
    })
  })

  it('saves emptied points as zero, and needs a change first', async () => {
    db.rpcs.admin_update_customer = customerRow({ points_balance: 0 })
    const { user, press } = start({ lifetimePoints: 0 })
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await user.clear(screen.getByLabelText('Points balance'))
    await user.clear(screen.getByLabelText(/Lifetime points/))
    await press('Save')
    await screen.findByText(/profile updated/)
    expect(rpcArgs('admin_update_customer')).toMatchObject([
      { p_points_balance: 0, p_lifetime_points: 0 },
    ])
  })

  it('says why saving failed', async () => {
    db.rpcs.admin_update_customer = new Error('refused')
    const { user, press } = start()
    await user.type(screen.getByLabelText('Name'), 'x')
    await press('Save')
    expect(await screen.findByText('refused')).toBeVisible()
  })

  it('clears its messages after a while', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    db.rpcs.admin_update_customer = customerRow()
    db.rpcs.redeem_points = redeemed
    start()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Mai' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText(/profile updated/)
    fireEvent.click(await screen.findByRole('button', { name: 'Redeem 10 Point' }))
    fireEvent.click(dialog().getByRole('button', { name: 'Redeem' }))
    await screen.findByText(/New balance/)
    await vi.advanceTimersByTimeAsync(4100)
    await waitFor(() => expect(screen.queryByText(/New balance|profile updated/)).toBeNull())
  })
})

describe('customer page', () => {
  const start = async (over = {}) => {
    db.tables = {
      ...db.tables,
      customer: [customerRow(over)],
      checkin: [],
      loyalty_transaction: [],
    }
    renderApp(<CustomerDetail />, { url: '/admin/customers/c1', path: '/admin/customers/:id' })
    await screen.findByText('Danger zone')
  }

  it('shows the tier, its birthday percent and a decay', async () => {
    await start({ lifetime_points: 30, birthday: birthdayToday() })
    expect(await screen.findByText('🎂 15% off birthday (Regular tier)')).toBeVisible()
    expect(screen.getByText(/Lowered for inactivity — earned VIP/)).toBeVisible()
    expect(screen.getByText('🎂 Birthday today')).toBeVisible()
  })

  it('shows a locked tier, without the decay note', async () => {
    db.tables.app_settings = new Error('offline')
    await start({ lifetime_points: 30, tier_locked: true })
    expect(screen.getByText('🔒 Tier locked')).toBeVisible()
    expect(screen.queryByText(/Lowered for inactivity/)).toBeNull()
  })

  it('reports a customer that cannot be read', async () => {
    db.tables.customer = new Error('offline')
    renderApp(<CustomerDetail />, { url: '/c/c1', path: '/c/:id' })
    expect(await screen.findByText('offline')).toBeVisible()
  })

  it('shows nothing without an id', () => {
    renderApp(<CustomerDetail />)
    expect(screen.queryByText('Danger zone')).toBeNull()
  })

  it('lists visits with what was paid', () => {
    renderApp(
      <VisitHistory
        checkins={[
          visit({ branchName: 'City', serviceNames: ['Gel', 'Wax'] }),
          visit({ id: 'v2', payments: [] }),
        ]}
      />,
    )
    const [, paid, unpaid] = screen.getAllByRole('row')
    expect(paid).toHaveTextContent(/City.*Gel, Wax.*\$45.50/)
    expect(unpaid).not.toHaveTextContent('$')
  })

  it('lists points moves, signed', () => {
    const tx = { id: 't1', customerId: 'c1', checkinId: null, createdAt: '2026-06-15T00:00:00Z' }
    renderApp(
      <LoyaltyTransactions
        transactions={[
          { ...tx, amount: 1, reason: 'Check-in' },
          { ...tx, id: 't2', amount: -10, reason: 'Redeemed: 10 Point' },
        ]}
      />,
    )
    expect(screen.getByText('+1')).toBeVisible()
    expect(screen.getByText('-10')).toBeVisible()
  })
})

describe('check-ins page', () => {
  const daysAgo = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() - n)
    return d.toISOString()
  }
  const row = (id: string, over: object = {}) => ({
    id,
    created_at: daysAgo(0),
    status: 'completed',
    customer_id: id,
    customer: { name: `Person ${id}`, phone: `040000000${id}`, lifetime_points: 30, tier: null },
    branch: { id: 'b1', name: 'City' },
    checkin_service: [{ service: { name: 'Wax' } }, { service: { name: 'Gel' } }],
    payment: [{ id: `p${id}`, method: 'cash', amount_cents: 4550, note: null }],
    ...over,
  })
  const start = async () => {
    const view = renderApp(<DailyCheckins />)
    await screen.findByText(/^\d+ visits?$/) // beside the title, once loaded
    const press = async (name: string | RegExp) =>
      view.user.click(await screen.findByRole('button', { name }))
    return { ...view, press }
  }

  it('shows what was paid, and opens the visit', async () => {
    db.tables.checkin = [
      row('1'),
      row('2', { payment: [], branch: null, checkin_service: [], created_at: daysAgo(1) }),
      row('3', { customer_id: null, customer: null, created_at: daysAgo(2) }),
      row('4', { created_at: '2020-03-04T02:00:00Z' }),
    ]
    const { press } = await start()
    const paid = screen.getAllByTitle('Edit payments')[0]
    expect(paid).toHaveTextContent('$45.50')
    for (const day of ['Today', 'Yesterday']) expect(screen.getAllByText(day)[0]).toBeVisible()
    expect(screen.getByText(/2020/)).toBeVisible()
    expect(screen.getByText('Unknown')).toBeVisible()
    expect(screen.getAllByText('Gel, Wax')[0]).toBeVisible()
    fireEvent.click(paid)
    expect(screen.getByRole('dialog')).toHaveTextContent(/Person 1 .* City/)
    await press('Close')
    fireEvent.click(screen.getByTitle('Add a payment'))
    expect(screen.getByRole('dialog')).toHaveTextContent('No payment recorded')
  })

  it("adds a payment on the visit's own day", async () => {
    const at = daysAgo(3)
    db.tables.checkin = [row('1', { payment: [], created_at: at })]
    const { user, press } = await start()
    fireEvent.click(screen.getByTitle('Add a payment'))
    await press('+ Add a payment')
    await user.type(screen.getByPlaceholderText('0.00'), '20')
    await press('Add payment')
    await screen.findByRole('status')
    expect(writesTo('payment')[0].payload).toMatchObject({
      paid_at: at,
      checkin_id: '1',
      customer_id: '1',
      branch_id: 'b1',
    })
  })

  it('searches and filters, with chips to clear each', async () => {
    db.tables.checkin = [row('1'), row('2', { branch: null }), row('3', { branch: branches[1] })]
    const { user, press } = await start()
    const shown = () => screen.queryAllByRole('link', { name: /Person/ }).map((l) => l.textContent)
    const search = screen.getByPlaceholderText(/Search by name/)
    await user.type(search, 'person 2')
    expect(shown()).toEqual(['Person 2'])
    await user.clear(search)
    await user.type(search, '0003')
    expect(shown()).toEqual(['Person 3'])
    expect(screen.getByText('1 visit')).toBeVisible()
    await user.type(search, '9')
    expect(screen.getByText('No check-ins match your filters in this range.')).toBeVisible()
    await press(/Search: "00039"/)
    expect(shown()).toHaveLength(3) // every branch together
    expect(screen.getByText('3 visits')).toBeVisible()
    await user.type(search, '1')
    await press('7 days')
    await press('Clear all')
    expect(shown()).toHaveLength(3)
  })

  it('shows a visit whose customer has no name', async () => {
    db.tables.checkin = [row('1', { customer: { name: '', phone: '0400000001', tier: 'new' } })]
    await start()
    expect(screen.getByText('?')).toBeVisible()
  })

  it('reads the chosen dates', async () => {
    db.tables.checkin = []
    const { press } = await start()
    expect(screen.getByText('No check-ins in this range.')).toBeVisible()
    const chip = (name: RegExp) => screen.findByRole('button', { name })
    await press('Yesterday')
    expect(await chip(/Date: Yesterday/)).toBeVisible()
    await press('7 days')
    expect(await chip(/Date: Last 7 days/)).toBeVisible()
    await press('All')
    expect(await chip(/Date: All time/)).toBeVisible()
    await press('Custom')
    const [from, to] = [...document.querySelectorAll<HTMLInputElement>('input[type=date]')]
    fireEvent.change(from, { target: { value: '2026-06-01' } })
    fireEvent.change(to, { target: { value: '2026-06-02' } })
    fireEvent.change(from, { target: { value: '' } })
    fireEvent.change(to, { target: { value: '' } })
    await waitFor(() =>
      expect(db.queries.filter((q) => q.table === 'checkin').pop()?.filters).toContainEqual([
        'lt',
        'created_at',
        new Date(2026, 5, 3).toISOString(),
      ]),
    )
    await press(/^Date: /)
    expect(screen.queryByRole('button', { name: /^Date: / })).toBeNull()
    await press('Yesterday')
    await press('Today')
    expect(screen.queryByRole('button', { name: /^Date: / })).toBeNull()
  })

  it('goes back to the first page when the filter changes', async () => {
    db.tables.checkin = Array.from({ length: 30 }, (_, i) => row(String(i)))
    const { user } = await start()
    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    expect(screen.getByText('Page 2 of 2')).toBeVisible()
    expect(screen.getByText('30 visits')).toBeVisible() // all pages
    await user.type(screen.getByPlaceholderText(/Search by name/), 'person')
    expect(screen.getByText('Page 1 of 2')).toBeVisible()
  })

  it('reports a failed read', async () => {
    db.tables.checkin = new Error('offline')
    renderApp(<DailyCheckins />)
    expect(await screen.findByText('offline')).toBeVisible()
  })
})

describe('takings on the report', () => {
  const day = (d: number) => new Date(2026, 5, d, 12).toISOString()
  const pay = (id: string, d: number, method: string, amount_cents: number, over = {}) => ({
    id,
    checkin_id: id,
    customer_id: 'c1',
    branch_id: 'b1',
    method,
    amount_cents,
    paid_at: day(d),
    note: null,
    ...over,
  })
  const start = async (branch: string | null = null, last = 16) => {
    const onSelectDay = vi.fn()
    const view = renderApp(
      <ReportTakings
        range={{ start: new Date(2026, 5, 15), end: new Date(2026, 5, last + 1) }}
        branch={branch}
        onSelectDay={onSelectDay}
      />,
    )
    await screen.findByText('Total', { selector: 'div' })
    return { ...view, onSelectDay }
  }
  const figure = (name: string) =>
    screen.getByText(name, { selector: 'div' }).parentElement?.textContent
  const totals = () => ['Cash', 'Card', 'Total'].map(figure)

  beforeEach(() => {
    db.tables.payment = [
      pay('1', 15, 'cash', 4550),
      pay('2', 15, 'card', 2000, { branch_id: 'b2' }),
      pay('3', 16, 'card', 3000, { checkin_id: null, branch_id: null }),
    ]
  })

  it('adds up each method and day', async () => {
    const { user, onSelectDay } = await start()
    expect(totals()).toEqual(['Cash$45.50', 'Card$50.00', 'Total$95.50'])
    const [, tuesday, monday] = screen.getAllByRole('row')
    expect(tuesday).toHaveTextContent(/16 Jun1\$0.00\$30.00\$30.00/)
    expect(monday).toHaveTextContent(/15 Jun2\$45.50\$20.00\$65.50/)
    await user.click(within(monday).getByRole('button'))
    expect(onSelectDay).toHaveBeenCalledWith('2026-06-15')
  })

  it('lists the newest day first, whatever order the payments come in', async () => {
    db.tables.payment = [16, 15, 14].map((d) => pay(String(d), d, 'cash', 100))
    await start()
    const days = screen.getAllByRole('row').slice(1)
    expect(days.map((r) => r.textContent?.match(/\d+ Jun/)?.[0])).toEqual([
      '16 Jun',
      '15 Jun',
      '14 Jun',
    ])
  })

  it('follows the branch filter', async () => {
    await start('b2')
    expect(totals()[2]).toBe('Total$20.00')
  })

  it('can show only visits with no branch', async () => {
    await start(UNASSIGNED_BRANCH)
    expect(totals()[2]).toBe('Total$30.00')
  })

  it('has no day table for one day', async () => {
    await start(null, 15)
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('says when nothing was paid', async () => {
    db.tables.payment = []
    await start()
    expect(screen.getByText('No payments recorded in this period.')).toBeVisible()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('opens the payments with no check-in', async () => {
    db.tables.payment = [
      pay('1', 15, 'cash', 100, { checkin_id: null }),
      pay('2', 15, 'cash', 200, { checkin_id: null }),
    ]
    const { user } = await start()
    expect(screen.getByText(/Includes 2 payments with no check-in/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'View' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Payments with no check-in')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('never shows totals when the payments cannot be read', async () => {
    db.tables.payment = new Error('offline')
    renderApp(
      <ReportTakings
        range={{ start: new Date(2026, 5, 15), end: new Date(2026, 5, 16) }}
        branch={null}
        onSelectDay={() => {}}
      />,
    )
    expect(await screen.findByText("Couldn't load the takings: offline")).toBeVisible()
    expect(screen.queryByText('Cash', { selector: 'div' })).toBeNull()
  })
})
