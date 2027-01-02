import { useState } from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toDateInputValue } from '../../lib/day'
import { db, rpcArgs, writesTo } from '../../test/fakeSupabase'
import {
  bigSpender,
  birthdayProgram,
  customerRow,
  deferred,
  program,
  refund,
  settingsRow,
} from '../../test/fixtures'
import { renderApp } from '../../test/render'
import type { RewardRefund } from '../../types'
import { VisitPaymentsDialog, type EditablePayment, type NewPaymentTarget } from './paymentParts'
import { PaidLines, RefundPreview } from './refundParts'

const cash: EditablePayment = {
  id: 'pay1',
  method: 'cash',
  amountCents: 4550,
  note: 'tip in',
  paidAt: new Date(2026, 5, 15, 14).toISOString(),
}
const card: EditablePayment = { ...cash, id: 'pay2', method: 'card', amountCents: 1000, note: '' }
const VISIT_AT = new Date(2026, 5, 15, 14).toISOString()
const target: NewPaymentTarget = {
  checkinId: 'v1',
  customerId: 'c1',
  branchId: 'b1',
  paidAt: VISIT_AT,
}

beforeEach(() => {
  db.tables = {
    customer: [customerRow({ points_balance: 10 })],
    loyalty_program: [program(), bigSpender],
    app_settings: [settingsRow],
    branch: [
      { id: 'b1', name: 'City', slug: 'city', active: true },
      { id: 'b2', name: 'Closed', slug: 'closed', active: false },
    ],
  }
  db.rpcs.admin_refund_reward = { amount_cents: 950 }
})

function open(props: Partial<Parameters<typeof VisitPaymentsDialog>[0]> = {}) {
  const onClose = vi.fn()
  const view = renderApp(
    <VisitPaymentsDialog subtitle="Linh" payments={[cash]} onClose={onClose} {...props} />,
  )
  const press = async (name: string | RegExp) =>
    view.user.click(await screen.findByRole('button', { name }))
  return { ...view, press, onClose }
}
const amountBox = () => screen.getByPlaceholderText('0.00')
const status = () => screen.findByRole('status')

describe('payments of a visit', () => {
  it("adds one that counts on the visit's day, customer and branch", async () => {
    const { user, press } = open({ payments: [], target })
    expect(screen.getByText('No payment recorded for this visit yet.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Use a reward/ })).toBeNull()
    await press('+ Add a payment')
    await press('Card')
    await user.type(amountBox(), '36')
    await user.type(screen.getByPlaceholderText(/worth remembering/), '  late  ')
    await press('Add payment')
    expect(await status()).toHaveTextContent('Payment added')
    expect(writesTo('payment')[0].payload).toEqual({
      method: 'card',
      amount_cents: 3600,
      note: 'late',
      branch_id: 'b1',
      checkin_id: 'v1',
      customer_id: 'c1',
      paid_at: VISIT_AT,
    })
  })

  it.each([
    ['abc', 'Enter an amount like 45 or 45.50.'],
    ['1000', 'The most one payment can be is $999.99.'],
  ])('refuses %j', async (text, message) => {
    const { user, press } = open({ payments: [], target: {} })
    await press('+ Add a payment')
    await user.type(amountBox(), text)
    await press('Add payment')
    expect(screen.getByText(message)).toBeVisible()
    expect(writesTo('payment')).toEqual([])
    await press('Cancel')
    expect(screen.getByRole('button', { name: '+ Add a payment' })).toBeVisible()
  })

  it('adds one to a visit with no customer or branch', async () => {
    const { user, press } = open({ payments: [], target: {} })
    await press('+ Add a payment')
    await user.type(amountBox(), '36')
    await press('Add payment')
    await status()
    const nobody = { branch_id: null, checkin_id: null, customer_id: null }
    expect(writesTo('payment')[0].payload).toMatchObject(nobody)
  })

  it('edits the amount and method, leaving the day and branch', async () => {
    const { user, press } = open({ payments: [cash, card], target })
    expect(screen.getByText('$55.50')).toBeVisible()
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0])
    expect(screen.getByText('Editing below')).toBeVisible()
    await user.clear(amountBox())
    await user.type(amountBox(), '40')
    await press('Save changes')
    expect(await status()).toHaveTextContent('Payment updated')
    expect(writesTo('payment')[0]).toMatchObject({
      op: 'update',
      payload: { method: 'cash', amount_cents: 4000, note: 'tip in' },
      filters: [['eq', 'id', 'pay1']],
    })
    expect(Object.keys(writesTo('payment')[0].payload as object)).toHaveLength(3)
  })

  it('stays open with the reason when saving fails', async () => {
    const pending = deferred<Error>()
    db.writes.payment = () => pending.promise
    const { press } = open({ target })
    await press('Edit')
    await press('Save changes')
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    pending.resolve(new Error('offline'))
    expect(await screen.findByText('offline')).toBeVisible()
    await press('Cancel')
    expect(screen.queryByText('Edit this payment')).toBeNull()
  })

  it('deletes only after a second click', async () => {
    const { press } = open({ target })
    await press('Delete')
    await press('No')
    expect(writesTo('payment')).toEqual([])
    await press('Edit')
    await press('Cancel')
    await press('Delete')
    await press('Yes, delete')
    expect(await status()).toHaveTextContent('Payment deleted')
    expect(writesTo('payment')[0]).toMatchObject({ op: 'delete', filters: [['eq', 'id', 'pay1']] })
  })

  it('reports a failed delete', async () => {
    db.writes.payment = new Error('offline')
    const { press } = open({ target })
    await press('Delete')
    await press('Yes, delete')
    expect(await screen.findByText('offline')).toBeVisible()
  })

  it('closes on Escape, the cross and the backdrop, not on the card', async () => {
    const { user, press, onClose } = open()
    fireEvent.keyDown(window, { key: 'a' })
    await user.click(screen.getByRole('heading', { name: 'Payments for this visit' }))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'Escape' })
    await press('Close')
    await user.click(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('clears the confirmation after a few seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderApp(
      <VisitPaymentsDialog subtitle="" payments={[cash]} target={target} onClose={() => {}} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await status()
    await vi.advanceTimersByTimeAsync(4100)
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })
})

describe('payments with no check-in', () => {
  const edit = async (payment: EditablePayment) => {
    const view = open({ payments: [payment], withDateBranch: true })
    expect(screen.queryByRole('button', { name: '+ Add a payment' })).toBeNull()
    await view.press('Edit')
    const date = screen.getByLabelText('Date')
    return { ...view, setDay: (value: string) => fireEvent.change(date, { target: { value } }) }
  }
  const saved = async () => {
    await status()
    return writesTo('payment')[0].payload as { paid_at?: string; branch_id: string | null }
  }

  it('keeps the time unless the day changes, and can set a branch', async () => {
    const { press, user } = await edit(cash)
    await press('Branch')
    expect(screen.queryByRole('option', { name: /Closed/ })).toBeNull()
    await user.click(screen.getByRole('option', { name: /City/ }))
    await press('Save changes')
    const row = await saved()
    expect(row.branch_id).toBe('b1')
    expect(row.paid_at).toBeUndefined()
  })

  it('moves to midday of another day, keeping a closed branch', async () => {
    const { press, setDay } = await edit({ ...cash, branchId: 'b2' })
    expect(await screen.findByRole('button', { name: 'Branch' })).toHaveTextContent('Closed')
    setDay('2026-06-10')
    await press('Save changes')
    const row = await saved()
    expect(row.paid_at).toBe(new Date(2026, 5, 10, 12).toISOString())
    expect(row.branch_id).toBe('b2')
  })

  it('moves to now when the day is today', async () => {
    const { press, setDay } = await edit(cash)
    setDay(toDateInputValue(new Date()))
    await press('Save changes')
    const row = await saved()
    expect(Math.abs(Date.parse(row.paid_at!) - Date.now())).toBeLessThan(5000)
    expect(row.branch_id).toBeNull()
  })

  it.each(['', '2999-01-01'])('refuses the date %j', async (day) => {
    const { setDay } = await edit({ ...cash, paidAt: undefined })
    setDay(day)
    // Submitted directly: the browser's own max-date check is not what is tested.
    fireEvent.submit(amountBox().closest('form')!)
    expect(screen.getByText('Pick a date that is today or earlier.')).toBeVisible()
    expect(writesTo('payment')).toEqual([])
  })
})

describe('using a reward after paying', () => {
  it('previews and records the refund on the selected check-in', async () => {
    const { press } = open({ target })
    await press(/Use a reward on this visit/)
    expect(await screen.findByText('New total')).toBeVisible()
    expect(screen.getByText('$36.00')).toBeVisible()
    expect(screen.getByText('$9.50')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cash' })).toHaveAttribute('aria-pressed', 'true')
    await press('Card')
    await press('Use reward')
    expect(await status()).toHaveTextContent('Reward used — give back $9.50')
    expect(rpcArgs('admin_refund_reward')[0]).toMatchObject({
      p_checkin_id: 'v1',
      p_program_id: 'p10',
      p_method: 'card',
      p_day_start: new Date(2026, 5, 15).toISOString(),
    })
    expect(writesTo('payment')).toEqual([])
  })

  it('still says how much to give back when the visit refreshes first', async () => {
    function Dialog() {
      const [refunds, setRefunds] = useState<RewardRefund[]>([])
      db.rpcs.admin_refund_reward = () => {
        setRefunds([refund()]) // takes the form away before the save settles
        return new Promise((r) => setTimeout(() => r({ amount_cents: 950 }), 20))
      }
      return (
        <VisitPaymentsDialog
          subtitle=""
          payments={[cash]}
          refunds={refunds}
          target={target}
          onClose={() => {}}
        />
      )
    }
    const { user } = renderApp(<Dialog />)
    await user.click(screen.getByRole('button', { name: /Use a reward/ }))
    await user.click(await screen.findByRole('button', { name: 'Use reward' }))
    expect(screen.queryByRole('button', { name: 'Use reward' })).toBeNull()
    expect(await status()).toHaveTextContent('give back $9.50')
  })

  it('starts on the way most of a split was paid, off the whole total', async () => {
    const { press } = open({
      payments: [card, { ...card, id: 'x' }, { ...cash, amountCents: 550 }],
      target,
    })
    await press(/Use a reward on this visit/)
    expect(await screen.findByText('Give back')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Card' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('$16.00')).toBeVisible() // 25.50 - 10 = 15.50
  })

  it('asks which one when there are several', async () => {
    db.tables.customer = [customerRow({ points_balance: 25 })]
    const { user, press } = open({ target })
    await press(/Use a reward on this visit/)
    const radios = await screen.findAllByRole('radio')
    expect(screen.getByRole('button', { name: 'Use reward' })).toBeDisabled()
    await user.click(radios[1])
    expect(screen.getByText('$9.50')).toBeVisible() // 36.40 to pay, so $36
    await press('Use reward')
    await status()
    expect(rpcArgs('admin_refund_reward')[0]).toMatchObject({ p_program_id: 'p20' })
  })

  it("judges a birthday by the visit's day", async () => {
    db.tables.loyalty_program = [birthdayProgram]
    db.tables.customer = [customerRow({ birthday: '2000-06-15', tier: 'vip' })]
    const { press } = open({ target })
    await press(/Use a reward on this visit/)
    expect(await screen.findByText('20% off')).toBeVisible()
    expect(screen.queryByText(/points/)).toBeNull()
  })

  it('says so when there is none, and can be closed', async () => {
    db.tables.customer = [customerRow({ points_balance: 3 })]
    const { press } = open({ target })
    await press(/Use a reward on this visit/)
    expect(await screen.findByText(/No reward available for/)).toHaveTextContent('(3 points)')
    await press('Cancel')
    expect(screen.queryByText(/No reward available for/)).toBeNull()
  })

  it('reports a customer that cannot be read', async () => {
    db.tables.customer = new Error('offline')
    const { press } = open({ target })
    await press(/Use a reward on this visit/)
    expect(await screen.findByText('offline')).toBeVisible()
  })

  it('cannot take nothing off', async () => {
    db.tables.loyalty_program = [program({ reward_type: 'percent', reward_value: 1 })]
    const { press } = open({ payments: [{ ...cash, amountCents: 1070 }], target })
    await press(/Use a reward on this visit/)
    expect(await screen.findByText('This reward takes nothing off this payment.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Use reward' })).toBeDisabled()
  })

  it("shows the server's reason when it refuses", async () => {
    const pending = deferred<Error>()
    db.rpcs.admin_refund_reward = () => pending.promise
    const { press } = open({ target })
    await press(/Use a reward on this visit/)
    await press('Use reward')
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled()
    pending.resolve(new Error('A reward was already used on this visit.'))
    expect(await screen.findByText('A reward was already used on this visit.')).toBeVisible()
  })
})

describe('a visit with a refund', () => {
  it('locks the payments and can be undone after a second click', async () => {
    function Dialog() {
      const [refunds, setRefunds] = useState<RewardRefund[]>([refund()])
      db.rpcs.admin_undo_reward_refund = () => {
        setRefunds([refund({ undoneAt: '2026-06-15T06:00:00Z', undoneBy: 'boss@galaxy.local' })])
        return {}
      }
      return (
        <VisitPaymentsDialog
          subtitle=""
          payments={[cash]}
          refunds={refunds}
          target={target}
          onClose={() => {}}
        />
      )
    }
    const { user } = renderApp(<Dialog />)
    const press = (name: string) => user.click(screen.getByRole('button', { name }))
    expect(screen.getByText(/New total \$36.00/)).toBeVisible()
    expect(screen.getByText(/by admin@galaxy.local/)).toBeVisible()
    for (const name of ['Edit', 'Delete', '+ Add a payment', /Use a reward/])
      expect(screen.queryByRole('button', { name })).toBeNull()
    await press('Undo')
    await press('No')
    expect(rpcArgs('admin_undo_reward_refund')).toEqual([])
    await press('Undo')
    await press('Yes, undo')
    expect(await status()).toHaveTextContent('the customer has their reward back')
    // Kept in the history, and everything is open again.
    expect(screen.getByText(/Undone .* by boss@galaxy.local/)).toBeVisible()
    for (const name of ['Edit', '+ Add a payment', /Use a reward/])
      expect(screen.getByRole('button', { name })).toBeVisible()
  })

  it('reports a failed undo', async () => {
    db.rpcs.admin_undo_reward_refund = new Error('offline')
    const { press } = open({ refunds: [refund({ createdBy: null })], target })
    await press('Undo')
    await press('Yes, undo')
    expect(await screen.findByText('offline')).toBeVisible()
  })
})

describe('PaidLines', () => {
  const part = { id: 'x', method: 'cash' as const, amountCents: 4550 }

  it('shows the payment, the refund and the new total', () => {
    const { container } = renderApp(<PaidLines payments={[part]} refunds={[refund()]} />)
    expect(within(container).getByText('$45.50')).toBeVisible()
    expect(container).toHaveTextContent('−$9.50')
    expect(container).toHaveTextContent('= $36.00')
  })

  it('ignores an undone refund', () => {
    const undone = refund({ undoneAt: '2026-06-15T06:00:00Z' })
    const { container } = renderApp(<PaidLines payments={[part]} refunds={[undone]} />)
    expect(container).not.toHaveTextContent('−')
  })
})

it('previews a free visit', () => {
  renderApp(
    <RefundPreview
      payments={[{ id: 'x', method: 'card', amountCents: 800 }]}
      reward={{ type: 'fixed', value: 10 }}
      method="card"
      onMethod={() => {}}
    />,
  )
  expect(screen.getByText('$0.00')).toBeVisible()
})
