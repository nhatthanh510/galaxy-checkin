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
  await kiosk.type('4550')
  await expect(kiosk.amount).toHaveText('$45.50')
  await kiosk.press('Cash') // no question: straight to the success screen
  await expect(page.getByText("You're checked in, E2E!")).toBeVisible()
  await expect.poll(() => payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }])
  expect(points(customer)).toBe(4)
})

test('a reward used after Card: saves the discounted amount', async ({ kiosk, page }) => {
  const customer = createCustomer() // 9 points: this visit makes 10
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.press('Card')
  await expect(kiosk.reward('E2E Ten')).toHaveAccessibleName(/: Pay \$36\.00$/)
  await kiosk.reward('E2E Ten').click()
  await expect(page.getByText('✓ Redeemed')).toBeVisible()
  await expect.poll(() => payments(customer)).toEqual([{ method: 'card', amount_cents: 3600 }])
  expect(points(customer)).toBe(0)
  expect(redeems(customer)).toEqual([{ amount: -10, reason: 'Redeemed: E2E Ten' }])
})

test('No thanks saves the full amount and keeps the points', async ({ kiosk }) => {
  const customer = createCustomer()
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.press('Cash')
  await kiosk.press('No thanks, pay $45.50')
  await kiosk.expectDone()
  await expect.poll(() => payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }])
  expect(points(customer)).toBe(10)
  expect(redeems(customer)).toEqual([])
})

test('a double tap on Cash only opens the question', async ({ kiosk, page }) => {
  const customer = createCustomer({ points_balance: 30 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await page.getByRole('button', { name: 'Cash', exact: true }).click()
  // Straight away, on the exact spot where a reward now is.
  const box = (await kiosk.reward('E2E Ten').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(600)
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(rows(`select id from checkin where customer_id = '${customer.id}'`)).toEqual([])
})

test('the question shows each amount, rounded both ways', async ({ kiosk }) => {
  createProgram({ name: 'E2E Half', reward_type: 'percent', reward_value: 50 })
  const customer = createCustomer({ points_balance: 30 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('2080')
  await kiosk.press('Cash')
  await expect(kiosk.reward('E2E Ten')).toHaveAccessibleName(/: Pay \$11\.00$/) // 10.80 rounds up
  await expect(kiosk.reward('E2E Half')).toHaveAccessibleName(/: Pay \$10\.00$/) // 10.40 rounds down
  await kiosk.press('Back')
  await kiosk.press('Clear all')
  await kiosk.type('2100')
  await kiosk.press('Cash')
  await expect(kiosk.reward('E2E Half')).toHaveAccessibleName(/: Pay \$11\.00$/) // 10.50 rounds up
})

test('a reward that covers it all saves no payment', async ({ kiosk, page }) => {
  const customer = createCustomer()
  await kiosk.toPayment(customer.phone)
  await kiosk.type('800')
  await kiosk.press('Cash')
  await expect(kiosk.reward('E2E Ten')).toHaveAccessibleName(/: Nothing to pay$/)
  await kiosk.reward('E2E Ten').click()
  await expect(page.getByText('✓ Redeemed')).toBeVisible()
  expect(payments(customer)).toEqual([])
  expect(points(customer)).toBe(0)
})

test('a split divides the discounted amount', async ({ kiosk, page }) => {
  const customer = createCustomer()
  await kiosk.toPayment(customer.phone)
  const split = page.getByRole('button', { name: 'Split between cash and card' })
  await expect(split).toBeDisabled() // not until there is a price
  await kiosk.type('4550')
  await split.click()
  await kiosk.reward('E2E Ten').click()
  await expect(page.getByText('$36.00 to pay')).toBeVisible()
  await kiosk.type('2000')
  await expect(page.getByRole('button', { name: 'Card $16.00' })).toBeVisible() // the rest
  await kiosk.press('NEXT')
  await kiosk.expectDone()
  await expect
    .poll(() => payments(customer))
    .toEqual([
      { method: 'cash', amount_cents: 2000 },
      { method: 'card', amount_cents: 1600 },
    ])
  expect(redeems(customer)).toHaveLength(1) // spent once, not per part
})

test('a customer with no reward splits without the question', async ({ kiosk }) => {
  const customer = createCustomer({ points_balance: 3 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.press('Split between cash and card')
  await kiosk.type('2000')
  await kiosk.press('NEXT')
  await kiosk.expectDone()
  await expect
    .poll(() => payments(customer))
    .toEqual([
      { method: 'card', amount_cents: 2550 }, // largest first
      { method: 'cash', amount_cents: 2000 },
    ])
})

test('going back keeps the amount; starting over spends nothing', async ({ kiosk, page }) => {
  const customer = createCustomer({ points_balance: 15 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.press('Cash')
  await kiosk.press('Back')
  await kiosk.press('Go back')
  await kiosk.press('SKIP')
  await expect(kiosk.amount).toHaveText('$45.50')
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
  await kiosk.press('Cash') // left on the question
  await expect(page.getByRole('dialog')).toBeVisible()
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
  await kiosk.press('Cash')
  await expect(kiosk.reward('E2E Birthday')).toContainText(`$${100 - pct}.00`)
  await kiosk.reward('E2E Birthday').click()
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
  await kiosk.press('Cash')
  await kiosk.reward('E2E Welcome').click()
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
    await kiosk.press('Cash')
    await kiosk.reward('E2E Ten').click()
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

test('the calculator in the header adds up the price', async ({ kiosk, page }) => {
  const customer = createCustomer({ points_balance: 1 })
  await kiosk.toPayment(customer.phone)
  await kiosk.press('Calculator')
  const calculator = page.getByRole('dialog', { name: 'Calculator' })
  for (const key of ['3', '5', 'Plus', '2', '3', 'Equals'])
    await calculator.getByRole('button', { name: key, exact: true }).click()
  await expect(calculator.getByLabel('Result')).toHaveText('58')
  await calculator.getByRole('button', { name: 'Use $58.00 as the price' }).click()
  await expect(kiosk.amount).toHaveText('$58.00')
})
