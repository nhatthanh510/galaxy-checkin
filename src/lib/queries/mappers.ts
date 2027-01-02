// Map Supabase DB rows (snake_case) to camelCase domain types.
import type {
  Branch,
  BranchRow,
  Customer,
  CustomerRow,
  LoyaltyProgram,
  LoyaltyProgramRow,
  LoyaltyTransaction,
  LoyaltyTransactionRow,
  Payment,
  PaymentRow,
  RewardRefund,
  RewardRefundRow,
  Service,
  ServiceGroup,
  ServiceGroupRow,
  ServiceRow,
  SmsTemplate,
  SmsTemplateRow,
} from '../../types'
import { customerTier } from '../tier'

export function mapCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    visitCount: row.visit_count,
    pointsBalance: row.points_balance,
    lifetimePoints: row.lifetime_points ?? 0,
    // Prefer the stored, activity-maintained tier; fall back to the earned tier
    // for rows selected before the column existed / without it selected.
    tier: row.tier ?? customerTier(row.lifetime_points ?? 0),
    tierLocked: row.tier_locked ?? false,
    lastVisitAt: row.last_visit_at ?? null,
    lastVisitBranchName: row.last_visit_branch?.name ?? null,
    birthday: row.birthday ?? null,
    birthdayRedeemedYear: row.birthday_redeemed_year ?? null,
    marketingConsent: row.marketing_consent ?? false,
    notes: row.notes ?? '',
  }
}

export function mapSmsTemplate(row: SmsTemplateRow): SmsTemplate {
  return {
    id: row.id,
    name: row.name,
    body: row.body,
    kind: row.kind,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapService(row: ServiceRow): Service {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    groupId: row.group_id ?? null,
    price: Number(row.price),
    durationMinutes: row.duration_minutes,
    active: row.active ?? true,
  }
}

export function mapServiceGroup(row: ServiceGroupRow): ServiceGroup {
  return { id: row.id, name: row.name, active: row.active }
}

export function mapBranch(row: BranchRow): Branch {
  return { id: row.id, name: row.name, slug: row.slug, active: row.active }
}

export function mapLoyaltyProgram(row: LoyaltyProgramRow): LoyaltyProgram {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    triggerType: row.trigger_type ?? 'points',
    dateAnchor: row.date_anchor ?? null,
    windowBeforeDays: row.window_before_days ?? 7,
    windowAfterDays: row.window_after_days ?? 7,
    pointsPerReward: row.points_per_reward,
    rewardType: row.reward_type ?? 'fixed',
    rewardValue: Number(row.reward_value ?? row.reward_amount ?? 0),
    active: row.active,
  }
}

export function mapLoyaltyTransaction(row: LoyaltyTransactionRow): LoyaltyTransaction {
  return {
    id: row.id,
    customerId: row.customer_id,
    checkinId: row.checkin_id,
    amount: row.amount,
    reason: row.reason,
    createdAt: row.created_at,
  }
}

// The embed that reads a visit's refunds with who made / undid them. Two foreign
// keys point at profile, so each is named.
export const REFUND_SELECT =
  'reward_refund(id, label, method, amount_cents, created_at, undone_at, creator:profile!reward_refund_created_by_fkey(email), undoer:profile!reward_refund_undone_by_fkey(email))'

// Newest first.
export function mapRefunds(rows: RewardRefundRow[] | null): RewardRefund[] {
  return (rows ?? [])
    .map((r) => ({
      id: r.id,
      label: r.label,
      method: r.method,
      amountCents: r.amount_cents,
      createdAt: r.created_at,
      createdBy: r.creator?.email ?? null,
      undoneAt: r.undone_at,
      undoneBy: r.undoer?.email ?? null,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function mapPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    checkinId: row.checkin_id,
    customerId: row.customer_id,
    customerName: row.customer?.name ?? null,
    branchId: row.branch_id,
    branchName: row.branch?.name ?? null,
    method: row.method,
    amountCents: row.amount_cents,
    paidAt: row.paid_at,
    note: row.note ?? '',
  }
}
