import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Customer } from '../../types'
import { db } from '../../test/fakeSupabase'
import {
  bigSpender,
  birthdayProgram,
  birthdayToday,
  customer,
  program,
  settingsRow,
  welcomeOffer,
} from '../../test/fixtures'
import { renderKiosk } from '../../test/render'
import type { FlowContextValue } from './kioskFlowContext'
import { PaymentEntry } from './PaymentEntry'

beforeEach(() => {
  db.tables = { loyalty_program: [program(), bigSpender], app_settings: [settingsRow], branch: [] }
})

const withCustomer =
  (over: Partial<Customer> = {}) =>
  (flow: FlowContextValue) => {
    flow.setPhone('0412345678')
    flow.setCustomer(customer(over))
  }

function start(over: Partial<Customer> = {}, extra?: (flow: FlowContextValue) => void) {
  const view = renderKiosk(
    <PaymentEntry />,
    (flow) => {
      withCustomer(over)(flow)
      extra?.(flow)
    },
    '/kiosk/payment',
  )
  const press = async (name: string | RegExp) =>
    view.user.click(await screen.findByRole('button', { name }))
  const type = async (digits: string) => {
    for (const d of digits) await press(d)
  }
  return { ...view, press, type }
}

const amount = () => screen.getByLabelText('Amount').textContent
const path = () => screen.getByTestId('path').textContent

describe('without a reward', () => {
  const noReward = { pointsBalance: 3 }

  it('records the amount exactly as typed, with no rounding', async () => {
    const { flow, press, type } = start(noReward)
    expect(screen.getByText('How much did you pay today?')).toBeVisible()
    expect(screen.getByText('Type the amount')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cash' })).toBeDisabled()
    await type('4550')
    expect(amount()).toBe('$45.50')
    expect(screen.getByText('How did you pay?')).toBeVisible()
    expect(screen.queryByLabelText('Your rewards')).toBeNull()
    await press('Card')
    expect(flow.current.payments).toEqual([{ method: 'card', amountCents: 4550 }])
    expect(flow.current.reward).toBeNull()
    expect(path()).toBe('/kiosk/success')
  })

  it('stops at $999.99, and deletes and clears', async () => {
    const { press, type } = start(noReward)
    await type('999999')
    expect(amount()).toBe('$999.99')
    await press('Delete')
    expect(amount()).toBe('$99.99')
    await press('Clear all')
    expect(amount()).toBe('$0.00')
  })

  it('takes a physical keyboard, leaving shortcuts alone', () => {
    start(noReward)
    const key = (k: string, mod = {}) => fireEvent.keyDown(window, { key: k, ...mod })
    for (const k of ['1', '2', '3']) key(k)
    key('4', { metaKey: true })
    key('5', { ctrlKey: true })
    key('6', { altKey: true })
    key('a')
    expect(amount()).toBe('$1.23')
    key('Backspace')
    expect(amount()).toBe('$0.12')
    key('Escape')
    expect(amount()).toBe('$0.00')
  })
})

describe('with a reward', () => {
  it('asks after Cash or Card, offering what this check-in unlocks', async () => {
    const { flow, press, type } = start({ pointsBalance: 9 }) // this visit makes 10
    expect(await screen.findByText(/We'll ask you next/)).toBeVisible()
    expect(screen.queryByLabelText('Your rewards')).toBeNull()
    await type('5800')
    await press('Card')
    expect(screen.getByRole('dialog', { name: /Use a reward today/ })).toHaveFocus()
    expect(screen.getByText('$58.00 by card')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Redeem $10 off (10 Point): Pay $48.00' }),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /Big Spender/ })).toBeNull()
    expect(flow.current.payments).toEqual([]) // nothing recorded until they answer
  })

  it('records the discounted amount, to a whole dollar, in one tap', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Cash')
    await press('Redeem $10 off (10 Point): Pay $36.00')
    expect(flow.current.payments).toEqual([{ method: 'cash', amountCents: 3600 }])
    expect(flow.current.reward?.programId).toBe('p10')
    expect(flow.current.priceCents).toBe(4550)
    expect(path()).toBe('/kiosk/success')
  })

  it('records the full amount, untouched, on No thanks', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Card')
    await press('No thanks, pay $45.50')
    expect(flow.current.payments).toEqual([{ method: 'card', amountCents: 4550 }])
    expect(flow.current.reward).toBeNull()
    expect(path()).toBe('/kiosk/success')
  })

  it('goes back to fix the amount, and ignores typing while asking', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Cash')
    fireEvent.keyDown(window, { key: '9' })
    expect(amount()).toBe('$45.50')
    await press('Back')
    expect(screen.queryByRole('dialog')).toBeNull()
    await press('Card')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(amount()).toBe('$45.50')
    expect(flow.current.payments).toEqual([])
  })

  it('shows what each reward leaves to pay', async () => {
    const { press, type } = start({ pointsBalance: 30 })
    await type('2100')
    await press('Cash')
    expect(screen.getByRole('button', { name: /10 Point\): Pay \$11\.00$/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /Big Spender\): Pay \$17\.00$/ })).toBeVisible()
  })

  it('records no payment when the reward covers it all', async () => {
    const { flow, press, type } = start()
    await type('800')
    await press('Cash')
    await press('Redeem $10 off (10 Point): Nothing to pay')
    expect(flow.current.payments).toEqual([])
    expect(flow.current.reward?.programId).toBe('p10')
    expect(path()).toBe('/kiosk/success')
  })

  it("gives a returning customer their tier's birthday percent", async () => {
    db.tables.loyalty_program = [birthdayProgram]
    const { flow, press, type } = start({ tier: 'vip', birthday: birthdayToday() })
    await type('2100')
    await press('Cash')
    await press('Claim 20% off (🎂 Birthday): Pay $17.00')
    expect(flow.current.payments[0].amountCents).toBe(1700)
  })

  it('offers a standing promo to a new customer, from what they entered', async () => {
    db.tables.loyalty_program = [welcomeOffer]
    const view = renderKiosk(<PaymentEntry />, (flow) => {
      flow.setPhone('0400000000')
      flow.setName('New Person')
    })
    await screen.findByText(/We'll ask you next/)
    for (const key of ['2', '1', '0', '0', 'Card', 'Claim 50% off (Welcome): Pay $11.00'])
      await view.user.click(screen.getByRole('button', { name: key }))
    expect(view.flow.current.payments).toEqual([{ method: 'card', amountCents: 1100 }])
    expect(view.flow.current.customer).toBeNull()
    expect(view.flow.current.reward?.programId).toBe('pa')
  })

  it('drops a reward that is no longer on offer', async () => {
    const { flow, press, type } = start({ pointsBalance: 2 }, (f) =>
      f.setReward({
        id: 'program-p10',
        programId: 'p10',
        stampsYear: false,
        highlight: '$10 off',
        title: '',
        detail: '',
        rewardType: 'fixed',
        rewardValue: 10,
        pointsCost: 10,
        actionLabel: 'Redeem',
      }),
    )
    await type('4550')
    await press('Cash')
    expect(flow.current.reward).toBeNull()
    expect(flow.current.payments[0].amountCents).toBe(4550)
  })
})

describe('split', () => {
  const next = () => screen.getByRole('button', { name: 'NEXT' })
  const box = (name: string) => screen.getByRole('button', { name })
  const noReward = { pointsBalance: 1 }

  it('waits for the price, then asks only for the cash: the card fills in', async () => {
    const { flow, press, type } = start(noReward)
    expect(box('Split between cash and card')).toBeDisabled()
    await type('5850')
    await press('Split between cash and card') // no reward: no question

    expect(screen.getByText('$58.50 to pay')).toBeVisible()
    expect(screen.getByText('Type the cash amount')).toBeVisible()
    expect(box('Cash $0.00')).toHaveAttribute('aria-pressed', 'true')
    expect(box('Card $58.50')).toHaveAttribute('aria-pressed', 'false')
    expect(next()).toBeDisabled()
    await type('2000')
    expect(box('Cash $20.00')).toBeVisible()
    expect(box('Card $38.50')).toBeVisible()
    expect(screen.getByText('Check both amounts, then tap NEXT')).toBeVisible()
    await press('NEXT')
    expect(flow.current.payments).toEqual([
      { method: 'cash', amountCents: 2000 },
      { method: 'card', amountCents: 3850 },
    ])
    expect(path()).toBe('/kiosk/success')
  })

  it('can type the card amount instead', async () => {
    const { flow, press, type } = start(noReward)
    await type('5000')
    await press('Split between cash and card')
    await type('1000')
    await press('Cash $10.00') // already typing here: keeps the amount
    expect(box('Cash $10.00')).toBeVisible()
    await press('Card $40.00')
    expect(screen.getByText('Type the card amount')).toBeVisible()
    await type('1500')
    await press('NEXT')
    expect(flow.current.payments).toEqual([
      { method: 'cash', amountCents: 3500 },
      { method: 'card', amountCents: 1500 },
    ])
  })

  it("can't go over the amount to pay, and saves one payment if it is all cash", async () => {
    const { flow, press, type } = start(noReward)
    await type('5000')
    await press('Split between cash and card')
    await type('9999')
    expect(box('Cash $9.99')).toBeVisible()
    await press('Clear all')
    await type('5000')
    expect(box('Card $0.00')).toBeVisible()
    await press('NEXT')
    expect(flow.current.payments).toEqual([{ method: 'cash', amountCents: 5000 }])
  })

  it('takes the reward off first, then divides what is left', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Split between cash and card')
    expect(screen.getByText('$45.50, split')).toBeVisible()
    await press('Back')
    expect(amount()).toBe('$45.50')
    await press('Split between cash and card')
    await press('Redeem $10 off (10 Point): Pay $36.00')
    expect(screen.getByText('$36.00 to pay')).toBeVisible()
    expect(screen.getByText('($10 off)')).toBeVisible()
    await type('2000')
    await press('NEXT')
    expect(flow.current.reward?.programId).toBe('p10')
    expect(flow.current.payments).toEqual([
      { method: 'cash', amountCents: 2000 },
      { method: 'card', amountCents: 1600 },
    ])
  })

  it('divides the full price on No thanks', async () => {
    const { flow, press, type } = start()
    await type('5850')
    await press('Split between cash and card')
    await press('No thanks, pay $58.50')
    expect(screen.getByText('$58.50 to pay')).toBeVisible()
    await type('2000')
    await press('NEXT')
    expect(flow.current.reward).toBeNull()
    expect(flow.current.payments.map((p) => p.amountCents)).toEqual([2000, 3850])
  })

  it('has nothing to divide when the reward covers it all', async () => {
    const { flow, press, type } = start()
    await type('800')
    await press('Split between cash and card')
    await press('Redeem $10 off (10 Point): Nothing to pay')
    expect(flow.current.payments).toEqual([])
    expect(flow.current.reward?.programId).toBe('p10')
    expect(path()).toBe('/kiosk/success')
  })

  it('cancels back to the price, without the reward, and divides afresh', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Split between cash and card')
    await press('Redeem $10 off (10 Point): Pay $36.00')
    await press('Card $36.00')
    await type('500')
    await press('Cancel split')
    expect(screen.getByText('What is the full price?')).toBeVisible()
    expect(amount()).toBe('$45.50')
    expect(flow.current).toMatchObject({ priceCents: 4550, payments: [], reward: null })
    await press('Split between cash and card')
    await press('No thanks, pay $45.50')
    expect(box('Cash $0.00')).toHaveAttribute('aria-pressed', 'true')
    expect(box('Card $45.50')).toBeVisible()
  })

  it('shows the same split when coming back to it', async () => {
    start(noReward, (f) => {
      f.setPriceCents(4000)
      f.setPayments([
        { method: 'cash', amountCents: 500 },
        { method: 'card', amountCents: 3500 },
      ])
    })
    expect(await screen.findByRole('button', { name: 'Cash $5.00' })).toBeVisible()
    expect(box('Card $35.00')).toBeVisible()
  })
})

describe('calculator', () => {
  const noReward = { pointsBalance: 1 }

  it('fills in the price, and its typing stays out of the price behind', async () => {
    const { flow, press } = start(noReward)
    await press('Calculator')
    const dialog = screen.getByRole('dialog', { name: 'Calculator' })
    for (const key of ['3', '5', '+', '2', '3', '=']) fireEvent.keyDown(dialog, { key })
    expect(flow.current.priceCents).toBe(0)
    await press('Use $58.00 as the price')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(amount()).toBe('$58.00')
  })

  it('fills in the cash amount of a split, up to what there is to pay', async () => {
    const { press, type } = start(noReward)
    await type('5000')
    await press('Split between cash and card')
    await press('Calculator')
    const dialog = screen.getByRole('dialog', { name: 'Calculator' })
    for (const key of ['6', '0']) fireEvent.keyDown(dialog, { key })
    expect(screen.getByRole('button', { name: 'Use $60.00 as the cash amount' })).toBeDisabled()
    for (const key of ['-', '4', '0', '=']) fireEvent.keyDown(dialog, { key })
    await press('Use $20.00 as the cash amount')
    expect(screen.getByRole('button', { name: 'Card $30.00' })).toBeVisible()
  })
})

it('goes back to the start without a phone number', async () => {
  renderKiosk(<PaymentEntry />)
  await waitFor(() => expect(path()).toBe('/'))
})
