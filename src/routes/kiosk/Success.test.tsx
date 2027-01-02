import { StrictMode } from 'react'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Customer } from '../../types'
import { useDeviceBranch } from '../../lib/queries'
import type { Promotion } from '../../lib/useEligiblePromotions'
import { db, rpcArgs } from '../../test/fakeSupabase'
import { bigSpender, customer, program, promo, settingsRow } from '../../test/fixtures'
import { renderKiosk } from '../../test/render'
import { Success } from './Success'

const checkedIn = (balance = 10) => [
  {
    checkin_id: 'v1',
    customer_id: 'c1',
    customer_name: 'linh nguyen',
    visit_count: 10,
    points_balance: balance,
    lifetime_points: 10,
    tier: 'regular',
  },
]
const redeemed = [
  { points_balance: 0, redeemed_points: 10, reward_type: 'fixed', reward_value: 10 },
]
const rewardFailed = /Your reward wasn't recorded/
const paymentFailed = /Your payment amount wasn't saved/

beforeEach(() => {
  db.tables = { loyalty_program: [program(), bigSpender], app_settings: [settingsRow], branch: [] }
  db.rpcs = { create_checkin: checkedIn(), redeem_points: redeemed }
})

function start({
  known = customer() as Customer | null,
  reward = null as Promotion | null,
  paid = [{ method: 'cash' as const, amountCents: 3600 }],
  name = '',
} = {}) {
  return renderKiosk(
    <Success />,
    (flow) => {
      flow.setPhone('0412345678')
      flow.setName(name)
      if (known) flow.setCustomer(known)
      flow.setPayments(paid)
      flow.setReward(reward)
    },
    '/kiosk/success',
  )
}
const order = () => db.rpcCalls.map((c) => c.name)

it('checks in, saves the payment and offers no reward', async () => {
  const { user, flow } = start()
  expect(screen.getByText('Checking you in…')).toBeVisible()
  expect(await screen.findByText("You're checked in, Linh!")).toBeVisible()
  expect(order()).toEqual(['create_checkin', 'record_checkin_payments'])
  expect(rpcArgs('create_checkin')[0]).toMatchObject({ p_award_point: true })
  expect(rpcArgs('record_checkin_payments')[0]).toEqual({
    p_checkin_id: 'v1',
    p_payments: [{ method: 'cash', amount_cents: 3600 }],
  })
  expect(screen.queryByRole('button', { name: /Redeem/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Done' }))
  expect(flow.current.phone).toBe('')
  expect(screen.getByTestId('path')).toHaveTextContent('/')
})

it('checks in only once when React runs the effect twice', async () => {
  renderKiosk(
    <StrictMode>
      <Success />
    </StrictMode>,
    (flow) => {
      flow.setPhone('0412345678')
      flow.setCustomer(customer())
    },
  )
  await screen.findByText("You're checked in, Linh!")
  expect(order()).toEqual(['create_checkin'])
})

it('has a greeting for a customer saved without a name', async () => {
  db.rpcs.create_checkin = [{ ...checkedIn()[0], customer_name: '' }]
  start()
  expect(await screen.findByText("You're checked in!")).toBeVisible()
})

it("records the tablet's branch", async () => {
  localStorage.setItem('kiosk-branch-slug', 'city')
  db.tables.branch = [{ id: 'b1', name: 'City', slug: 'city', active: true }]
  // As in the app: the earlier steps have already loaded the branch.
  const AfterBranch = () => (useDeviceBranch().branch ? <Success /> : null)
  renderKiosk(<AfterBranch />, (flow) => {
    flow.setPhone('0412345678')
    flow.setCustomer(customer())
  })
  await screen.findByText("You're checked in, Linh!")
  expect(rpcArgs('create_checkin')[0]).toMatchObject({ p_branch_id: 'b1' })
})

describe('redeeming the chosen reward', () => {
  it('happens once, after the check-in', async () => {
    start({ reward: promo() })
    expect(await screen.findByText('Reward redeemed — enjoy!')).toBeVisible()
    expect(screen.getByText('✓ Redeemed')).toBeVisible()
    expect(order()[0]).toBe('create_checkin')
    expect(rpcArgs('redeem_points')).toEqual([{ p_customer_id: 'c1', p_program_id: 'p10' }])
  })

  it('saves no payment when the reward covered it all', async () => {
    start({ reward: promo({ tierNote: 'VIP', tierNoteClass: undefined }), paid: [] })
    expect(await screen.findByText('✓ Redeemed')).toBeVisible()
    expect(rpcArgs('record_checkin_payments')).toEqual([])
    expect(screen.getByText('VIP')).toBeVisible()
  })

  it('keeps the check-in when it fails, and retries', async () => {
    db.rpcs.redeem_points = new Error('offline')
    db.rpcs.customer_today_status = [{ checked_in_at: 'x', reward_used_today: false }]
    const { user } = start({ reward: promo() })
    expect(await screen.findByText(rewardFailed)).toBeVisible()
    expect(rpcArgs('record_checkin_payments')).toHaveLength(1)
    db.rpcs.redeem_points = redeemed
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('✓ Redeemed')).toBeVisible()
    expect(screen.queryByText(rewardFailed)).toBeNull()
    expect(rpcArgs('redeem_points')).toHaveLength(2)
    expect(rpcArgs('create_checkin')).toHaveLength(1)
  })

  it('never spends twice when only the answer was lost', async () => {
    db.rpcs.redeem_points = new Error('network')
    db.rpcs.customer_today_status = [{ checked_in_at: 'x', reward_used_today: true }]
    const { user } = start({ reward: promo() })
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('✓ Redeemed')).toBeVisible()
    expect(rpcArgs('redeem_points')).toHaveLength(1)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 of 20 points')
  })
})

it('keeps the check-in when the payment fails, and retries', async () => {
  db.rpcs.record_checkin_payments = new Error('offline')
  const { user } = start()
  expect(await screen.findByText(paymentFailed)).toBeVisible()
  db.rpcs.record_checkin_payments = null
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.queryByText(paymentFailed)).toBeNull())
  expect(rpcArgs('create_checkin')).toHaveLength(1)
})

describe('when the check-in itself fails', () => {
  it('saves nothing else, and can be tried again', async () => {
    db.rpcs.create_checkin = new Error('offline')
    const { user } = start({ reward: promo() })
    expect(await screen.findByText('Something went wrong')).toBeVisible()
    expect(order()).toEqual(['create_checkin'])
    db.rpcs.create_checkin = checkedIn()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('✓ Redeemed')).toBeVisible()
  })

  it('sends a known customer who already visited today to welcome back', async () => {
    db.rpcs.create_checkin = new Error('already_checked_in_today')
    start({ reward: promo() })
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/kiosk/welcome-back'))
    expect(rpcArgs('redeem_points')).toEqual([])
  })

  it.each([
    ['Linh', "You're already checked in today, Linh!"],
    ['', "You're already checked in today!"],
  ])('tells an unmatched customer named %j', async (name, text) => {
    db.rpcs.create_checkin = new Error('already_checked_in_today')
    start({ known: null, name })
    expect(await screen.findByText(text)).toBeVisible()
  })
})

it('greets a new customer with what the server returned', async () => {
  db.rpcs.create_checkin = checkedIn(1)
  start({ known: null, name: 'Linh' })
  expect(await screen.findByText("You're checked in, Linh!")).toBeVisible()
  expect(await screen.findByText('9 more visits to $10 off')).toBeVisible()
})

it('goes back to the start without a phone number', async () => {
  renderKiosk(<Success />, undefined, '/kiosk/success')
  await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/'))
  expect(db.rpcCalls).toEqual([])
})
