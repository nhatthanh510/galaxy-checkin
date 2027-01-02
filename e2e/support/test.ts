import { expect, test as base, type Locator, type Page } from '@playwright/test'
import { cleanUp, createProgram } from './db'

// The kiosk, driven the way a customer does.
export class Kiosk {
  constructor(readonly page: Page) {}

  press(name: string): Promise<void> {
    return this.page.getByRole('button', { name, exact: true }).click()
  }

  async type(digits: string) {
    for (const d of digits) await this.press(d)
  }

  async enterPhone(phone: string) {
    await this.page.goto('/')
    await this.type(phone)
    await this.press('NEXT')
  }

  // Up to the payment step.
  async toPayment(phone: string) {
    await this.enterPhone(phone)
    await this.press('SKIP')
    await expect(this.amount).toBeVisible()
  }

  get amount(): Locator {
    return this.page.getByLabel('Amount', { exact: true })
  }

  // One reward's Redeem / Claim / Remove button. By name: the local database has
  // its own rewards on offer too.
  reward(name: string): Locator {
    return this.page
      .getByRole('list', { name: 'Your rewards' })
      .getByRole('listitem')
      .filter({ hasText: name })
      .getByRole('button')
  }

  async expectDone() {
    await expect(this.page.getByRole('button', { name: 'Done' })).toBeEnabled()
  }
}

export const test = base.extend<{ kiosk: Kiosk; data: void }>({
  // Clean before as well, in case an earlier run was stopped half way.
  data: [
    async ({}, use) => {
      cleanUp()
      createProgram()
      await use()
      cleanUp()
    },
    { auto: true },
  ],
  kiosk: async ({ page }, use) => use(new Kiosk(page)),
})
export { expect }
