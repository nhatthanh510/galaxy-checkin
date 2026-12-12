import { useQuery } from '@tanstack/react-query'
import type { RewardType } from '../../types'
import { getSupabase } from '../supabase'
import { toDateInputValue } from '../day'
import { UNASSIGNED_BRANCH } from './useCheckinsOnDate'

// Admin Report page data. Everything is read through the admin's normal RLS
// access (admin can read checkin, checkin_service, customer, service,
// loyalty_program, loyalty_transaction) and aggregated here, so the report needs
// no migration. Times are bucketed in the browser's LOCAL time — the admin uses
// the salon's timezone, the same assumption the kiosk's "today" makes.

// Branch filter: null = all branches, UNASSIGNED_BRANCH = check-ins with no
// branch, else a branch id.
export type ReportBranch = string | null

// [start, end): local midnights. The previous period is the same length,
// immediately before `start`.
export interface ReportRange {
  start: Date
  end: Date
}

export interface DailyCount {
  day: string // YYYY-MM-DD (local)
  count: number
}

export interface ServiceStat {
  id: string
  name: string
  count: number
}

export interface RewardStat {
  label: string // program name, or "Birthday"
  count: number
  rewardType: RewardType | null // null when the program can't be matched
  rewardValue: number | null
  // Dollars given for fixed-$ rewards (count × value); null for % rewards,
  // whose dollar value depends on a bill the app doesn't record.
  dollars: number | null
}

export interface ReportData {
  checkins: number
  prevCheckins: number
  daily: DailyCount[]
  // Unique customers who visited in the range: first-ever visit in the range
  // (new) vs had visited before it (returning).
  newCustomers: number
  returningCustomers: number
  // [weekday 0=Mon..6=Sun][hour 0..23] check-in counts.
  heatmap: number[][]
  services: ServiceStat[]
  checkinsWithServices: number
  rewards: RewardStat[]
  rewardsTotal: number
  rewardDollars: number
}

const PAGE = 1000
const ID_CHUNK = 100

interface CheckinRow {
  created_at: string
  customer_id: string
  branch_id: string | null
  checkin_service: { service_id: string }[] | null
}

interface TxRow {
  customer_id: string
  reason: string
  created_at: string
}

// Page through a select past PostgREST's 1000-row cap.
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    const rows = (data as T[]) ?? []
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

const dayKey = (iso: string) => toDateInputValue(new Date(iso))

// Monday-first weekday index (Date.getDay() is Sunday-first).
const weekdayMon0 = (d: Date) => (d.getDay() + 6) % 7

export function reportRangeDays({ start, end }: ReportRange): number {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

export function useReport(range: ReportRange, branch: ReportBranch) {
  const startISO = range.start.toISOString()
  const endISO = range.end.toISOString()
  const prevStart = new Date(range.start)
  prevStart.setDate(prevStart.getDate() - reportRangeDays(range))
  const prevStartISO = prevStart.toISOString()

  return useQuery<ReportData>({
    queryKey: ['report', startISO, endISO, branch ?? 'all'],
    staleTime: 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase()

      // Check-ins for the range AND the previous period (for the comparison),
      // with their services. Cancelled visits don't count anywhere.
      const rows = await fetchAll<CheckinRow>((from, to) => {
        let q = sb
          .from('checkin')
          .select('created_at, customer_id, branch_id, checkin_service(service_id)')
          .gte('created_at', prevStartISO)
          .lt('created_at', endISO)
          .neq('status', 'cancelled')
        if (branch === UNASSIGNED_BRANCH) q = q.is('branch_id', null)
        else if (branch) q = q.eq('branch_id', branch)
        return q.order('created_at').range(from, to)
      })
      const current = rows.filter((r) => r.created_at >= startISO)
      const prevCheckins = rows.length - current.length

      // Daily series: every day of the range, zero-filled.
      const perDay = new Map<string, number>()
      for (const r of current) perDay.set(dayKey(r.created_at), (perDay.get(dayKey(r.created_at)) ?? 0) + 1)
      const daily: DailyCount[] = []
      for (const d = new Date(range.start); d < range.end; d.setDate(d.getDate() + 1)) {
        const key = toDateInputValue(d)
        daily.push({ day: key, count: perDay.get(key) ?? 0 })
      }

      // Busiest times.
      const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
      for (const r of current) {
        const d = new Date(r.created_at)
        heatmap[weekdayMon0(d)][d.getHours()] += 1
      }

      // New vs returning: a visitor is returning if they have ANY earlier
      // (non-cancelled) check-in, at any branch — "new to the salon".
      const visitorIds = [...new Set(current.map((r) => r.customer_id))]
      const seenBefore = new Set<string>()
      for (let i = 0; i < visitorIds.length; i += ID_CHUNK) {
        const chunk = visitorIds.slice(i, i + ID_CHUNK)
        const earlier = await fetchAll<{ customer_id: string }>((from, to) =>
          sb
            .from('checkin')
            .select('customer_id')
            .lt('created_at', startISO)
            .neq('status', 'cancelled')
            .in('customer_id', chunk)
            .range(from, to),
        )
        for (const e of earlier) seenBefore.add(e.customer_id)
      }

      // Top services by times picked (inactive services included). No prices:
      // the salon doesn't keep them in the app.
      const { data: serviceRows, error: serviceError } = await sb
        .from('service')
        .select('id, name')
      if (serviceError) throw serviceError
      const serviceById = new Map(
        (serviceRows as { id: string; name: string }[]).map((s) => [s.id, s.name]),
      )
      const serviceCounts = new Map<string, number>()
      let checkinsWithServices = 0
      for (const r of current) {
        const picked = r.checkin_service ?? []
        if (picked.length) checkinsWithServices += 1
        for (const s of picked) serviceCounts.set(s.service_id, (serviceCounts.get(s.service_id) ?? 0) + 1)
      }
      const services: ServiceStat[] = [...serviceCounts]
        .map(([id, count]) => {
          return { id, name: serviceById.get(id) ?? 'Deleted service', count }
        })
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

      // Rewards taken in the range. Redeems aren't linked to a check-in, so with
      // a branch selected a redeem counts when the customer checked in at that
      // branch the same day (redeeming happens on the visit).
      const txs = await fetchAll<TxRow>((from, to) =>
        sb
          .from('loyalty_transaction')
          .select('customer_id, reason, created_at')
          .gte('created_at', startISO)
          .lt('created_at', endISO)
          .order('created_at')
          .range(from, to),
      )
      const visitDays = new Set(current.map((r) => `${r.customer_id}|${dayKey(r.created_at)}`))
      const { data: programRows, error: programError } = await sb
        .from('loyalty_program')
        .select('name, reward_type, reward_value')
      if (programError) throw programError
      const programByName = new Map(
        (programRows as { name: string; reward_type: RewardType; reward_value: number | string }[]).map(
          (p) => [p.name, { rewardType: p.reward_type, rewardValue: Number(p.reward_value) || 0 }],
        ),
      )
      const rewardCounts = new Map<string, number>()
      for (const t of txs) {
        const label = rewardLabel(t.reason)
        if (!label) continue
        if (branch && !visitDays.has(`${t.customer_id}|${dayKey(t.created_at)}`)) continue
        rewardCounts.set(label, (rewardCounts.get(label) ?? 0) + 1)
      }
      const rewards: RewardStat[] = [...rewardCounts]
        .map(([label, count]) => {
          const p = programByName.get(label)
          const rewardType = label === BIRTHDAY ? 'percent' : (p?.rewardType ?? null)
          const rewardValue = label === BIRTHDAY ? null : (p?.rewardValue ?? null)
          return {
            label,
            count,
            rewardType,
            rewardValue,
            dollars: rewardType === 'fixed' && rewardValue != null ? count * rewardValue : null,
          }
        })
        .sort((a, b) => b.count - a.count)

      return {
        checkins: current.length,
        prevCheckins,
        daily,
        newCustomers: visitorIds.filter((id) => !seenBefore.has(id)).length,
        returningCustomers: visitorIds.filter((id) => seenBefore.has(id)).length,
        heatmap,
        services,
        checkinsWithServices,
        rewards,
        rewardsTotal: rewards.reduce((n, r) => n + r.count, 0),
        rewardDollars: rewards.reduce((n, r) => n + (r.dollars ?? 0), 0),
      }
    },
  })
}

const BIRTHDAY = 'Birthday'

// The reward a points-history reason records, or null for anything else
// (points earned, admin adjustments, birthday greetings). Must match the
// reasons written by redeem_points / claim_birthday.
function rewardLabel(reason: string): string | null {
  if (reason.startsWith('Redeemed: ')) return reason.slice('Redeemed: '.length)
  if (reason.startsWith('Reward: ')) return reason.slice('Reward: '.length)
  if (reason === 'Birthday discount claimed') return BIRTHDAY
  return null
}
