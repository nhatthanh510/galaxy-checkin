import type {
  AppSettingsRow,
  CheckinHistoryItem,
  Customer,
  CustomerRow,
  LoyaltyProgramRow,
  RewardRefund,
  RewardRefundRow,
} from '../types'
import type { Promotion } from '../lib/useEligiblePromotions'

export const customer = (over: Partial<Customer> = {}): Customer => ({
  id: 'c1',
  phone: '0412345678',
  name: 'Linh Nguyen',
  visitCount: 9,
  pointsBalance: 9,
  lifetimePoints: 9,
  tier: 'regular',
  tierLocked: false,
  lastVisitAt: null,
  lastVisitBranchName: null,
  birthday: null,
  birthdayRedeemedYear: null,
  marketingConsent: true,
  notes: '',
  ...over,
})

export const customerRow = (over: Partial<CustomerRow> = {}): CustomerRow => ({
  id: 'c1',
  phone: '0412345678',
  name: 'Linh Nguyen',
  visit_count: 9,
  points_balance: 10,
  lifetime_points: 10,
  tier: 'regular',
  tier_locked: false,
  birthday: null,
  birthday_redeemed_year: null,
  ...over,
})

export const program = (over: Partial<LoyaltyProgramRow> = {}): LoyaltyProgramRow => ({
  id: 'p10',
  name: '10 Point',
  description: '10 points get $10 off',
  points_per_reward: 10,
  reward_type: 'fixed',
  reward_value: 10,
  trigger_type: 'points',
  date_anchor: null,
  window_before_days: 7,
  window_after_days: 7,
  active: true,
  ...over,
})
export const bigSpender = program({
  id: 'p20',
  name: 'Big Spender',
  points_per_reward: 20,
  reward_type: 'percent',
  reward_value: 20,
})
export const birthdayProgram = program({
  id: 'pb',
  name: 'Birthday',
  points_per_reward: 0,
  trigger_type: 'date_window',
  date_anchor: 'birthday',
  reward_type: 'percent',
  reward_value: 5,
})
export const welcomeOffer = program({
  id: 'pa',
  name: 'Welcome',
  points_per_reward: 0,
  trigger_type: 'always',
  reward_type: 'percent',
  reward_value: 50,
})

export const settingsRow: AppSettingsRow = {
  birthday_days_before: 7,
  birthday_days_after: 7,
  birthday_percent_new: 10,
  birthday_percent_regular: 15,
  birthday_percent_vip: 20,
  tier_window_months: 6,
  tier_vip_min_visits: 0,
  tier_regular_min_visits: 0,
}

export const promo = (over: Partial<Promotion> = {}): Promotion => ({
  id: 'program-p10',
  programId: 'p10',
  stampsYear: false,
  title: '10 Point',
  highlight: '$10 off',
  detail: 'Redeem 10 points',
  rewardType: 'fixed',
  rewardValue: 10,
  pointsCost: 10,
  actionLabel: 'Redeem',
  ...over,
})

export const refund = (over: Partial<RewardRefund> = {}): RewardRefund => ({
  id: 'r1',
  label: '10 Point ($10 off)',
  method: 'cash',
  amountCents: 950,
  createdAt: '2026-06-15T05:00:00Z',
  createdBy: 'admin@galaxy.local',
  undoneAt: null,
  undoneBy: null,
  ...over,
})

export const refundRow = (over: Partial<RewardRefundRow> = {}): RewardRefundRow => ({
  id: 'r1',
  label: '10 Point ($10 off)',
  method: 'cash',
  amount_cents: 950,
  created_at: '2026-06-15T05:00:00Z',
  undone_at: null,
  creator: { email: 'admin@galaxy.local' },
  undoer: null,
  ...over,
})

export const visit = (over: Partial<CheckinHistoryItem> = {}): CheckinHistoryItem => ({
  id: 'v1',
  status: 'completed',
  createdAt: new Date().toISOString(),
  serviceNames: [],
  branchName: null,
  payments: [{ id: 'pay1', method: 'cash', amountCents: 4550 }],
  refunds: [],
  ...over,
})

// A promise settled by the test, to look at a screen while a call is running.
export function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

// "YYYY-MM-DD" birthday for today (the year is not used).
export const birthdayToday = () => {
  const d = new Date()
  return `2000-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
