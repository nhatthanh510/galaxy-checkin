import type { Page } from '@playwright/test'
import {
  createBirthdayProgram,
  createCustomer,
  createVisit,
  insert,
  payments,
  points,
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
  await page.getByRole('button', { name: 'All', exact: true }).click() // opens on today
  await page.getByPlaceholder(/Search by name/).fill(c.name)
  await row(page, c).getByTitle('Edit payments').click()
  return page.getByRole('dialog')
}

const takings = (page: Page) => page.locator('section').filter({ hasText: 'Takings' })

test('a forgotten reward: points on the customer page, payment on Check-ins', async ({
  kiosk,
  page,
}) => {
  const branchId = insert('branch', { name: 'E2E Branch', slug: 'e2e-branch', active: true })
  const customer = createCustomer({ points_balance: 30 })
  createVisit(customer, CASH_4550, { branchId })

  await test.step('the kiosk does not redeem after payment', async () => {
    await kiosk.enterPhone(customer.phone)
    await expect(page.getByText('Welcome back, E2E!')).toBeVisible()
    await expect(page.getByText(/Ask our staff to use it today/)).toBeVisible()
    await expect(page.getByRole('button', { name: /Redeem|Claim/ })).toHaveCount(0)
  })

  await test.step('redeeming only spends the points', async () => {
    await page.goto(`/admin/customers/${customer.id}`)
    await page.getByRole('button', { name: 'Redeem E2E Ten' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Redeem' }).click()
    await expect(page.getByText(/New balance: 20./)).toBeVisible()
    expect(points(customer)).toBe(20)
    expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }])
  })

  await test.step('the payment is corrected on Check-ins, and the report follows', async () => {
    const dialog = await openPaid(page, customer)
    await expect(dialog.getByRole('button', { name: /reward|refund|undo/i })).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Edit' }).click()
    await dialog.getByPlaceholder('0.00').fill('36')
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(dialog.getByRole('status')).toContainText('Payment updated')
    expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 3600 }])
    expect(points(customer)).toBe(20)
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(row(page, customer)).toContainText('$36.00')
    await page.goto(`/admin/report?branch=${branchId}`)
    await expect(takings(page)).toContainText('Cash$36.00')
  })

  await test.step('the kiosk offers nothing more today', async () => {
    await kiosk.enterPhone(customer.phone)
    await expect(page.getByText(/saved for your next visit/)).toBeVisible()
    await expect(page.getByText(/Ask our staff/)).toHaveCount(0)
  })
})

test('marking a birthday as used leaves the payment alone', async ({ page }) => {
  createBirthdayProgram()
  const [, month, day] = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'Australia/Hobart' })
    .split('-')
  const customer = createCustomer({ points_balance: 0, birthday: `2000-${month}-${day}` })
  createVisit(customer, CASH_4550)
  await page.goto(`/admin/customers/${customer.id}`)
  await page.getByRole('button', { name: /Mark birthday discount used/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as used' }).click()
  await expect(page.getByText(/Birthday discount marked as used/)).toBeVisible()
  const [{ year }] = rows<{ year: number | null }>(
    `select birthday_redeemed_year as year from customer where id = '${customer.id}'`,
  )
  expect(year).not.toBeNull()
  expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }])
})

test('adds and deletes payments on an older visit, counted on that day', async ({ page }) => {
  const customer = createCustomer()
  const at = daysAgo(3)
  createVisit(customer, CASH_4550, { at })
  const dialog = await openPaid(page, customer)
  await dialog.getByRole('button', { name: '+ Add a payment' }).click()
  await dialog.getByRole('button', { name: 'Card' }).click()
  await dialog.getByPlaceholder('0.00').fill('20')
  await dialog.getByRole('button', { name: 'Add payment' }).click()
  await expect(dialog.getByRole('status')).toContainText('Payment added')
  const [{ paid_at }] = rows<{ paid_at: string }>(
    `select paid_at from payment where customer_id = '${customer.id}' and method = 'card'`,
  )
  expect(new Date(paid_at).getTime()).toBe(at.getTime())
  await dialog.getByRole('button', { name: 'Delete' }).first().click()
  await dialog.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(dialog.getByRole('status')).toContainText('Payment deleted')
  expect(payments(customer)).toHaveLength(1)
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
