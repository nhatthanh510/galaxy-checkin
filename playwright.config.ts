import { defineConfig, devices } from '@playwright/test'
import { ADMIN_STATE, LOCAL_SUPABASE_URL } from './e2e/support/env'

// End-to-end tests (`yarn test:e2e`) against the LOCAL Supabase stack in Docker
// (`yarn db:start` first). They start their own dev server on a spare port.
const PORT = 5199

export default defineConfig({
  testDir: './e2e',
  // The tests share one database and its loyalty programs, so they take turns.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    timezoneId: 'Australia/Hobart',
  },
  projects: [
    { name: 'setup', testMatch: 'auth.setup.ts' },
    {
      name: 'tests',
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        // iPad landscape, the size the kiosk is built for.
        viewport: { width: 1180, height: 820 },
        storageState: ADMIN_STATE,
      },
    },
  ],
  webServer: {
    command: `yarn dev --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // Wins over every .env file, so the tests can never reach the hosted project.
    env: { VITE_SUPABASE_URL: LOCAL_SUPABASE_URL },
  },
})
