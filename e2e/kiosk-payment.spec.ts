import {
  createBirthdayProgram,
  createCustomer,
  createProgram,
  newPhone,
  payments,
  points,
  redeems,
  rows,
} from './support/db'
import { STAFF_STATE } from './support/env'
import { expect, test } from './support/test'

// The kiosk runs signed in as staff.
test.use({ storageState: STAFF_STATE })

const today = () => {
  const [, month, day] = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'Australia/Hobart' })
    .split('-')
  return `2000-${month}-${day}`
}

test('no reward used: saves exactly what was typed', async ({ kiosk, page }) => {
  const customer = createCustomer({ points_balance: 3 })
  await kiosk.toPayment(customer.phone)
  await expect(kiosk.reward('E2E Ten')).toHaveCount(0)
  await kiosk.type('4550')
  await expect(kiosk.amount).toHaveText('$45.50')
  await kiosk.press('Cash')
  await expect(page.getByText("You're checked in, E2E!")).toBeVisible()
  await expect.poll(() => payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }])
  expect(points(customer)).toBe(4)
})

for (const order of ['before', 'after'] as const) {
  test(`reward picked ${order} typing: saves the discounted amount`, async ({ kiosk, page }) => {
    const customer = createCustomer() // 9 points: this visit makes 10
    await kiosk.toPayment(customer.phone)
    if (order === 'before') await kiosk.reward('E2E Ten').click()
    await kiosk.type('4550')
    if (order === 'after') await kiosk.reward('E2E Ten').click()
    await expect(kiosk.amount).toContainText('$36.00')
    await kiosk.press('Card')
    await expect(page.getByText('✓ Redeemed')).toBeVisible()
    await expect.poll(() => payments(customer)).toEqual([{ method: 'card', amount_cents: 3600 }])
    expect(points(customer)).toBe(0)
    expect(redeems(customer)).toEqual([{ amount: -10, reason: 'Redeemed: E2E Ten' }])
  })
}

test('swapping and removing a reward, and rounding both ways', async ({ kiosk }) => {
  createProgram({ name: 'E2E Half', reward_type: 'percent', reward_value: 50 })
  const customer = createCustomer({ points_balance: 30 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('2100')
  await kiosk.reward('E2E Ten').click()
  await expect(kiosk.amount).toContainText('$11.00')
  await kiosk.press('Clear all')
  await kiosk.type('2080')
  await kiosk.reward('E2E Half').click()
  await expect(kiosk.amount).toContainText('$10.00') // 10.40 rounds down
  await expect(kiosk.reward('E2E Ten')).toHaveText('Redeem')
  await kiosk.press('Clear all')
  await kiosk.type('2100')
  await expect(kiosk.amount).toContainText('$11.00') // 10.50 rounds up
  await kiosk.reward('E2E Half').click()
  await expect(kiosk.amount).toHaveText('$21.00')
})

test('a reward that covers it all saves no payment', async ({ kiosk, page }) => {
  const customer = createCustomer()
  await kiosk.toPayment(customer.phone)
  await kiosk.type('800')
  await kiosk.reward('E2E Ten').click()
  await kiosk.press('Nothing to pay – NEXT')
  await expect(page.getByText('✓ Redeemed')).toBeVisible()
  expect(payments(customer)).toEqual([])
  expect(points(customer)).toBe(0)
})

test('a split divides the discounted amount', async ({ kiosk }) => {
  const customer = createCustomer()
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.reward('E2E Ten').click()
  await kiosk.press('Split between cash and card')
  await kiosk.type('2000')
  await kiosk.press('Cash')
  await kiosk.press('Card') // the rest
  await kiosk.press('NEXT')
  await kiosk.expectDone()
  await expect
    .poll(() => payments(customer))
    .toEqual([
      { method: 'cash', amount_cents: 2000 },
      { method: 'card', amount_cents: 1600 },
    ])
})

test('going back keeps the choice; starting over spends nothing', async ({ kiosk, page }) => {
  const customer = createCustomer({ points_balance: 15 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.reward('E2E Ten').click()
  await kiosk.press('Go back')
  await kiosk.press('SKIP')
  await expect(kiosk.amount).toContainText('$36.00')
  await page.getByRole('button', { name: 'Start over' }).click()
  await expect(page.getByRole('textbox', { name: 'Phone number' })).toHaveValue('')
  expect(points(customer)).toBe(15)
  expect(rows(`select id from checkin where customer_id = '${customer.id}'`)).toEqual([])
})

test('walking away resets the kiosk and spends nothing', async ({ kiosk, page }) => {
  await page.clock.install()
  const customer = createCustomer({ points_balance: 15 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.reward('E2E Ten').click()
  await page.clock.runFor(120_000)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  // A second at a time: each tick of the countdown starts the next one.
  for (let s = 15; s > 0; s--) {
    await expect(page.getByRole('timer')).toHaveText(String(s))
    await page.clock.runFor(1000)
  }
  await expect(page.getByRole('textbox', { name: 'Phone number' })).toHaveValue('')
  expect(points(customer)).toBe(15)
  expect(payments(customer)).toEqual([])
})

test("birthday reward uses the customer's tier, once a year", async ({ kiosk, page }) => {
  createBirthdayProgram()
  const [{ pct }] = rows<{ pct: number }>('select birthday_percent_vip as pct from app_settings')
  const customer = createCustomer({ tier: 'vip', lifetime_points: 30, birthday: today() })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('10000')
  await kiosk.reward('E2E Birthday').click()
  await expect(kiosk.amount).toContainText(`$${100 - pct}.00`)
  await kiosk.press('Cash')
  await expect(page.getByText('✓ Redeemed')).toBeVisible()
  const [{ year }] = rows<{ year: number }>(
    `select birthday_redeemed_year as year from customer where id = '${customer.id}'`,
  )
  expect(year).toBe(new Date().getFullYear())
  expect(points(customer)).toBe(10) // costs no points
})

test('a new customer can use a standing offer on the first visit', async ({ kiosk, page }) => {
  createProgram({
    name: 'E2E Welcome',
    trigger_type: 'always',
    points_per_reward: 0,
    reward_type: 'percent',
    reward_value: 50,
  })
  const phone = newPhone()
  await kiosk.enterPhone(phone)
  await page.getByPlaceholder('Your name').fill('E2E New')
  await kiosk.press('NEXT')
  await kiosk.press('SKIP')
  await kiosk.type('2100')
  await kiosk.reward('E2E Welcome').click()
  await kiosk.press('Cash')
  await expect(page.getByText('✓ Redeemed')).toBeVisible()
  const [{ id }] = rows<{ id: string }>(`select id from customer where phone = '${phone}'`)
  await expect
    .poll(() => payments({ id, phone, name: 'E2E New' }))
    .toEqual([{ method: 'cash', amount_cents: 1100 }])
})

test.describe('when the connection drops', () => {
  const pay = async (kiosk: import('./support/test').Kiosk, phone: string) => {
    await kiosk.toPayment(phone)
    await kiosk.type('4550')
    await kiosk.reward('E2E Ten').click()
    await kiosk.press('Cash')
  }

  for (const lost of ['request', 'answer'] as const) {
    test(`a lost redeem ${lost} is retried and spends once`, async ({ kiosk, page }) => {
      const customer = createCustomer({ points_balance: 24 })
      await page.route(
        '**/rpc/redeem_points',
        async (route) => {
          if (lost === 'answer') await route.fetch() // it did go through
          await route.abort()
        },
        { times: 1 },
      )
      await pay(kiosk, customer.phone)
      await expect(page.getByText(/Your reward wasn't recorded/)).toBeVisible()
      expect(points(customer)).toBe(lost === 'answer' ? 15 : 25)
      await kiosk.press('Try again')
      await expect(page.getByText('✓ Redeemed')).toBeVisible()
      expect(points(customer)).toBe(15)
      expect(redeems(customer)).toHaveLength(1)
      expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 3600 }])
    })
  }

  test('a lost payment is retried and saved once', async ({ kiosk, page }) => {
    const customer = createCustomer()
    await page.route('**/rpc/record_checkin_payments', (r) => r.abort(), { times: 1 })
    await pay(kiosk, customer.phone)
    await expect(page.getByText(/Your payment amount wasn't saved/)).toBeVisible()
    await kiosk.press('Try again')
    await expect(page.getByText(/Your payment amount wasn't saved/)).toBeHidden()
    expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 3600 }])
  })
})
