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
  it('offers the reward this check-in unlocks: 9 points becomes 10', async () => {
    start({ pointsBalance: 9 })
    expect(await screen.findByRole('button', { name: 'Redeem $10 off' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Redeem 20% off' })).toBeNull()
  })

  it('takes it off an amount already typed, to a whole dollar', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Redeem $10 off')
    expect(amount()).toBe('$36.00to pay')
    expect(screen.getByText('What is the full price?')).toBeVisible()
    await press('Cash')
    expect(flow.current.payments).toEqual([{ method: 'cash', amountCents: 3600 }])
    expect(flow.current.reward?.programId).toBe('p10')
    expect(flow.current.priceCents).toBe(4550)
  })

  it('takes it off an amount typed afterwards, and Remove restores the price', async () => {
    const { press, type } = start()
    await press('Redeem $10 off')
    expect(screen.getByText('Type the price before the discount')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Split between cash and card' })).toBeDisabled()
    await type('4550')
    expect(amount()).toBe('$36.00to pay')
    await press('Remove $10 off')
    expect(amount()).toBe('$45.50')
  })

  it('uses one reward at a time', async () => {
    const { press, type } = start({ pointsBalance: 30 })
    await type('2100')
    await press('Redeem $10 off')
    expect(amount()).toBe('$11.00to pay')
    await press('Redeem 20% off')
    expect(amount()).toBe('$17.00to pay')
    expect(screen.getByRole('button', { name: 'Redeem $10 off' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('asks for nothing when the reward covers it all', async () => {
    const { flow, press, type } = start()
    await type('800')
    await press('Redeem $10 off')
    expect(screen.getByText('Your reward covers it all')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Cash' })).toBeNull()
    await press('Nothing to pay – NEXT')
    expect(flow.current.payments).toEqual([])
    expect(flow.current.reward?.programId).toBe('p10')
    expect(path()).toBe('/kiosk/success')
  })

  it("gives a returning customer their tier's birthday percent", async () => {
    db.tables.loyalty_program = [birthdayProgram]
    const { press, type } = start({ tier: 'vip', birthday: birthdayToday() })
    await type('2100')
    await press('Claim 20% off')
    expect(amount()).toBe('$17.00to pay')
  })

  it('offers a standing promo to a new customer, from what they entered', async () => {
    db.tables.loyalty_program = [welcomeOffer]
    const view = renderKiosk(<PaymentEntry />, (flow) => {
      flow.setPhone('0400000000')
      flow.setName('New Person')
    })
    await view.user.click(await screen.findByRole('button', { name: 'Claim 50% off' }))
    for (const key of ['2', '1', '0', '0', 'Card'])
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

  it('records each part and needs nothing left untapped', async () => {
    const { flow, press, type } = start({ pointsBalance: 1 })
    await type('2000')
    await press('Split between cash and card')
    expect(screen.getByText('Nothing added yet')).toBeVisible()
    expect(amount()).toBe('$20.00')
    expect(next()).toBeDisabled()
    await press('Cash')
    expect(screen.getByText('Total of 1 part')).toBeVisible()
    expect(screen.getByText('Type the next amount, or tap NEXT')).toBeVisible()
    await type('1550')
    expect(screen.getByText('Tap Cash or Card to add it')).toBeVisible()
    expect(next()).toBeDisabled()
    await press('Card')
    expect(screen.getByText('Total of 2 parts')).toBeVisible()
    await press('NEXT')
    expect(flow.current.payments).toEqual([
      { method: 'cash', amountCents: 2000 },
      { method: 'card', amountCents: 1550 },
    ])
    expect(path()).toBe('/kiosk/success')
  })

  it('removes a part, allows four at most, and cancels', async () => {
    const { flow, press, type } = start({ pointsBalance: 1 })
    await press('Split between cash and card')
    expect(screen.getByText('Type the amount')).toBeVisible()
    for (const d of ['1', '2', '3', '4']) {
      await type(d)
      await press('Cash')
    }
    expect(screen.getByText('That is the most parts for one visit')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cash' })).toBeDisabled()
    await press('Remove Cash $0.02')
    expect(flow.current.payments.map((p) => p.amountCents)).toEqual([1, 3, 4])
    await press('Cancel split')
    expect(flow.current.payments).toEqual([])
    expect(amount()).toBe('$0.00')
  })

  it('opens in split mode when coming back to one', async () => {
    start({ pointsBalance: 1 }, (f) => f.addPayment({ method: 'card', amountCents: 500 }))
    expect(await screen.findByText('Split payment')).toBeVisible()
  })

  it('divides exactly the discounted amount', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Redeem $10 off')
    await press('Split between cash and card')
    expect(screen.getByText('Type a part, or tap Cash or Card for the rest')).toBeVisible()
    expect(screen.queryByLabelText('Your rewards')).toBeNull()
    await type('9999')
    expect(amount()).toBe('$9.99') // a part can't be more than what is left
    await press('Clear all')
    await type('2000')
    expect(screen.getByText('Tap Cash or Card to add it')).toBeVisible()
    await press('Cash')
    expect(next()).toBeDisabled()
    await press('Card') // nothing typed: the rest
    expect(screen.getByText('All paid — tap NEXT')).toBeVisible()
    await press('NEXT')
    expect(flow.current.payments).toEqual([
      { method: 'cash', amountCents: 2000 },
      { method: 'card', amountCents: 1600 },
    ])
  })

  it('makes the fourth part of a discounted split the rest', async () => {
    const { flow, press, type } = start()
    await type('4550')
    await press('Redeem $10 off')
    await press('Split between cash and card')
    for (let i = 0; i < 3; i++) {
      await type('100')
      await press('Cash')
    }
    expect(screen.getByText('Tap Cash or Card for the rest')).toBeVisible()
    await type('5')
    expect(amount()).toBe('$33.00')
    await press('Card')
    expect(flow.current.payments.reduce((n, p) => n + p.amountCents, 0)).toBe(3600)
    await press('Cancel split')
    expect(amount()).toBe('$36.00to pay') // the full price was kept
  })

  it('adds the parts up when a reward is picked during a split', async () => {
    const { flow, press, type } = start()
    await press('Split between cash and card')
    await type('3000')
    await press('Cash')
    await type('1550')
    await press('Redeem $10 off')
    expect(amount()).toBe('$36.00to pay')
    expect(flow.current).toMatchObject({ priceCents: 4550, payments: [] })
  })

  it('asks for the price again when the parts add up to too much', async () => {
    const { flow, press, type } = start()
    await press('Split between cash and card')
    await type('60000')
    await press('Cash')
    await type('60000')
    await press('Redeem $10 off')
    expect(flow.current.priceCents).toBe(0)
  })
})

it('goes back to the start without a phone number', async () => {
  renderKiosk(<PaymentEntry />)
  await waitFor(() => expect(path()).toBe('/'))
})
