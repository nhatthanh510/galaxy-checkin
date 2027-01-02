import { expect, test as setup } from '@playwright/test'
import { ADMIN_STATE, STAFF_STATE } from './support/env'

// The throwaway local logins from supabase/seed.local-users.sql.
for (const [role, state] of [
  ['admin', ADMIN_STATE],
  ['staff', STAFF_STATE],
]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    await page.goto('/login')
    await page.locator('input[type=email]').fill(`${role}@galaxy.local`)
    await page.locator('input[type=password]').fill('galaxy-local')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).not.toHaveURL(/login/)
    await page.context().storageState({ path: state })
  })
}
