import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Unit and component tests (`yarn test`). Nothing here touches a database: the
// Supabase client is replaced by src/test/fakeSupabase.ts. The SQL functions and
// the real screens are covered by the Playwright tests in e2e/.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
    // The salon's own timezone, so day boundaries are the same on every machine.
    env: { TZ: 'Australia/Hobart' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      // The payment, reward and refund feature: every file that takes part in it.
      // Add a file here when it gets tests, so the threshold protects it too.
      include: [
        'src/lib/{birthday,day,money,payment,reward,useEligiblePromotions}.ts',
        'src/lib/queries/{mappers,useCheckinsReport,useClaimBirthday,useCreateCheckin,useCustomer,useCustomerLookup,usePayments,useRedeemPoints,useReport,useRewardRefunds}.ts',
        'src/components/{PaymentMethodIcon,RedeemedReward}.tsx',
        'src/routes/kiosk/{FlowContext,PaymentEntry,PaymentRewards,PointsProgressCard,ServiceSelection,Success,WelcomeBack}.tsx',
        'src/routes/kiosk/previewCustomer.ts',
        'src/routes/admin/{CustomerDetail,CustomerProfileForm,CustomerTables,DailyCheckins,ReportTakings,paymentParts,refundParts}.tsx',
      ],
      thresholds: { 100: true },
    },
  },
})
