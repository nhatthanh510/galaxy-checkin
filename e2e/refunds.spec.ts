import type { Page } from '@playwright/test'
import {
  createBirthdayProgram,
  createCustomer,
  createVisit,
  insert,
  payments,
  points,
  redeems,
  refunds,
  rows,
  type TestCustomer,
} from './support/db'
import { STAFF_STATE } from './support/env'
import { expect, test } from './support/test'

const CASH_4550 = [{ method: 'cash' as const, cents: 4550 }]
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)

// The customer's row on the Check-ins page, and its payments dialog.
const row = (page: Page, c: TestCustomer) =>
  page.getByRole('row').filter({ has: page.getByRole('link', { name: c.name }) })
async function openPaid(page: Page, c: TestCustomer) {
  await page.goto('/admin/checkins')
  await page.getByPlaceholder(/Search by name/).fill(c.name)
  await row(page, c).getByTitle('Edit payments').click()
  return page.getByRole('dialog')
}

test('a forgotten reward: kiosk sends them to staff, admin refunds it, then undoes it', async ({
  kiosk,
  page,
}) => {
  const branchId = insert('branch', { name: 'E2E Branch', slug: 'e2e-branch', active: true })
  const customer = createCustomer({ points_balance: 30 })
  const visitId = createVisit(customer, CASH_4550, { branchId })

  await test.step('the kiosk does not redeem after payment', async () => {
    await kiosk.enterPhone(customer.phone)
    await expect(page.getByText('Welcome back, E2E!')).toBeVisible()
    await expect(page.getByText(/Ask our staff to use it today/)).toBeVisible()
    await expect(page.getByRole('button', { name: /Redeem|Claim/ })).toHaveCount(0)
  })

  await test.step('an admin refunds it on that check-in', async () => {
    const dialog = await openPaid(page, customer)
    await dialog.getByRole('button', { name: /Use a reward on this visit/ }).click()
    await dialog.getByRole('radio', { name: /E2E Ten/ }).check()
    await expect(dialog.getByText('$9.50')).toBeVisible()
    await dialog.getByRole('button', { name: 'Use reward' }).click()
    await expect(dialog.getByRole('status')).toContainText('give back $9.50')
    await expect(dialog.getByRole('button', { name: 'Edit' })).toHaveCount(0)
    expect(refunds(customer)).toMatchObject([
      {
        checkin_id: visitId,
        method: 'cash',
        amount_cents: 950,
        undone: false,
        by: 'admin@galaxy.local',
      },
    ])
    expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }]) // unchanged
    expect(points(customer)).toBe(20)
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(row(page, customer)).toContainText('= $36.00')
  })

  const takings = page.locator('section').filter({ hasText: 'Takings' })
  await test.step('the report takes it off the takings', async () => {
    await page.goto(`/admin/report?branch=${branchId}`)
    await expect(takings).toContainText('Cash$36.00')
    await expect(takings).toContainText('−$9.50 given back for 1 reward')
  })

  await test.step('the kiosk offers nothing more today', async () => {
    await kiosk.enterPhone(customer.phone)
    await expect(page.getByText('Welcome back, E2E!')).toBeVisible()
    await expect(page.getByText(/saved for your next visit/)).toBeVisible()
    await expect(page.getByText(/Ask our staff/)).toHaveCount(0)
  })

  await test.step('undo gives the points back and keeps the history', async () => {
    const dialog = await openPaid(page, customer)
    await dialog.getByRole('button', { name: 'Undo' }).click()
    await dialog.getByRole('button', { name: 'Yes, undo' }).click()
    await expect(dialog.getByText(/^Undone .* by admin@galaxy.local/)).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Edit' })).toBeVisible()
    expect(points(customer)).toBe(30)
    expect(refunds(customer)).toMatchObject([{ undone: true }])
    expect(redeems(customer)).toEqual([])
    await page.goto(`/admin/report?branch=${branchId}`)
    await expect(takings).toContainText('Cash$45.50')
  })
})

test('from the customer page, on an older visit: counted on that day', async ({ page }) => {
  const customer = createCustomer({ points_balance: 12 })
  const at = daysAgo(40)
  const visitId = createVisit(customer, [{ method: 'card', cents: 2100 }], { at })
  await page.goto(`/admin/customers/${customer.id}`)
  await page.getByRole('button', { name: 'Redeem E2E Ten' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Check-in to take the reward off' }).click()
  await dialog.getByRole('option', { name: /\$21\.00/ }).click()
  await expect(dialog.getByRole('button', { name: 'Card' })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Redeem' }).click()
  await expect(page.getByText(/Give back \$10.00 on the card. New balance: 2./)).toBeVisible()
  const [refund] = refunds(customer)
  expect(refund).toMatchObject({ checkin_id: visitId, method: 'card', amount_cents: 1000 })
  expect(new Date(refund.paid_at).getTime()).toBe(at.getTime())
})

test('redeeming with no check-in leaves every payment alone', async ({ page }) => {
  const customer = createCustomer({ points_balance: 12 })
  createVisit(customer, CASH_4550)
  await page.goto(`/admin/customers/${customer.id}`)
  await page.getByRole('button', { name: 'Redeem E2E Ten' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Check-in to take the reward off' }).click()
  await dialog.getByRole('option', { name: /None/ }).click()
  await dialog.getByRole('button', { name: 'Redeem' }).click()
  await expect(page.getByText(/New balance: 2./)).toBeVisible()
  expect(refunds(customer)).toEqual([])
  expect(points(customer)).toBe(2)
})

test('a birthday reward on a paid visit, and its undo', async ({ page }) => {
  createBirthdayProgram()
  const [{ pct }] = rows<{ pct: number }>('select birthday_percent_vip as pct from app_settings')
  const [, month, day] = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'Australia/Hobart' })
    .split('-')
  const lastYear = new Date().getFullYear() - 1
  const customer = createCustomer({
    tier: 'vip',
    lifetime_points: 30,
    points_balance: 0,
    birthday: `2000-${month}-${day}`,
    birthday_redeemed_year: lastYear,
  })
  createVisit(customer, [{ method: 'cash', cents: 10_000 }])
  const claimed = () =>
    rows<{ y: number }>(
      `select birthday_redeemed_year as y from customer where id = '${customer.id}'`,
    )[0].y

  await page.goto(`/admin/customers/${customer.id}`)
  await page.getByRole('button', { name: /Mark birthday discount used/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as used' }).click()
  await expect(page.getByText(`Give back $${pct}.00 in cash.`)).toBeVisible()
  expect(claimed()).toBe(lastYear + 1)

  const dialog = await openPaid(page, customer)
  await dialog.getByRole('button', { name: 'Undo' }).click()
  await dialog.getByRole('button', { name: 'Yes, undo' }).click()
  await expect(dialog.getByText(/^Undone/)).toBeVisible()
  expect(claimed()).toBe(lastYear)
})

test('a split payment: refunds off the whole total, by the chosen method', async ({ page }) => {
  const customer = createCustomer({ points_balance: 12 })
  createVisit(customer, [
    { method: 'cash', cents: 1000 },
    { method: 'card', cents: 3550 },
  ])
  const dialog = await openPaid(page, customer)
  await dialog.getByRole('button', { name: /Use a reward on this visit/ }).click()
  await dialog.getByRole('radio', { name: /E2E Ten/ }).check()
  await expect(dialog.getByRole('button', { name: 'Card' })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Cash' }).click()
  await dialog.getByRole('button', { name: 'Use reward' }).click()
  await expect(dialog.getByRole('status')).toContainText('give back $9.50')
  expect(refunds(customer)).toMatchObject([{ method: 'cash', amount_cents: 950 }])
})

test('one reward per visit: a reward already used on the kiosk blocks a refund', async ({
  kiosk,
  page,
}) => {
  const customer = createCustomer({ points_balance: 29 })
  await kiosk.toPayment(customer.phone)
  await kiosk.type('4550')
  await kiosk.reward('E2E Ten').click()
  await kiosk.press('Cash')
  await expect(page.getByText('✓ Redeemed')).toBeVisible()
  await expect.poll(() => payments(customer)).toHaveLength(1)
  const dialog = await openPaid(page, customer)
  await dialog.getByRole('button', { name: /Use a reward on this visit/ }).click()
  await dialog.getByRole('radio', { name: /E2E Ten/ }).check()
  await dialog.getByRole('button', { name: 'Use reward' }).click()
  await expect(dialog.getByText('A reward was already used on this visit.')).toBeVisible()
  expect(points(customer)).toBe(20)
  expect(refunds(customer)).toEqual([])
})

test('a payment the database refuses says why', async ({ page }) => {
  const customer = createCustomer()
  createVisit(customer, CASH_4550)
  const dialog = await openPaid(page, customer)
  await page.route('**/rest/v1/payment?*', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 400, json: { code: 'P0001', message: 'Refused: test reason' } })
      : route.fallback(),
  )
  await dialog.getByRole('button', { name: 'Edit' }).click()
  await dialog.getByPlaceholder('0.00').fill('40')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.getByText('Refused: test reason')).toBeVisible()
  expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }])
})

test.describe('as staff', () => {
  test.use({ storageState: STAFF_STATE })
  test('the admin area is closed', async ({ page }) => {
    await page.goto('/admin/checkins')
    await expect(page.getByText('Not authorized')).toBeVisible()
  })
})
