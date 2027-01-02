import { useQuery } from '@tanstack/react-query'
import type {
  CheckinStatus,
  CustomerTier,
  PaymentMethod,
  RewardRefund,
  RewardRefundRow,
} from '../../types'
import { getSupabase } from '../supabase'
import { localDayRangeISO } from '../day'
import { customerTier } from '../tier'
import { mapRefunds, REFUND_SELECT } from './mappers'

// The [start, end) UTC instants spanning an inclusive local-date range: from the
// start of `from`'s local day to the start of the day AFTER `to`. Handles the two
// dates in either order.
function localRangeISO(from: Date, to: Date): { start: string; end: string } {
  const lo = from <= to ? from : to
  const hi = from <= to ? to : from
  return { start: localDayRangeISO(lo).start, end: localDayRangeISO(hi).end }
}

// One row of the daily check-ins report: a single visit with its customer and
// branch resolved. `branchName` is null for a branchless (unassigned) check-in.
export interface CheckinReportRow {
  id: string
  createdAt: string
  status: CheckinStatus
  customerId: string | null
  customerName: string
  customerPhone: string
  // The customer's persisted, activity-maintained tier, so the row can show the
  // tier badge (New/Regular/VIP) matching what the customer actually holds.
  customerTier: CustomerTier
  branchId: string | null
  branchName: string | null
  // Services picked for this visit, A–Z (empty = the customer skipped the step).
  serviceNames: string[]
  // Cash / card amounts recorded for this visit (empty = none recorded).
  payments: { id: string; method: PaymentMethod; amountCents: number; note: string }[]
  // Rewards taken off after paying, newest first (undone ones included).
  refunds: RewardRefund[]
}

// Shape Supabase returns for the joined select. Embedded relations come back as
// a nested object (or null when the FK is null / no match).
interface RawRow {
  id: string
  created_at: string
  status: CheckinStatus
  customer_id: string | null
  customer: { name: string; phone: string; lifetime_points: number; tier: CustomerTier | null } | null
  branch: { id: string; name: string } | null
  checkin_service: { service: { name: string } | null }[] | null
  payment: { id: string; method: PaymentMethod; amount_cents: number; note: string | null }[] | null
  reward_refund: RewardRefundRow[] | null
}

const PAGE_SIZE = 1000

// How often an open page re-reads the check-ins, so a kiosk check-in shows up
// without a refresh. A single day is a small read; longer ranges (and "All") can
// be thousands of rows, so they go slower. A range that ended before today can't
// gain check-ins, so it isn't polled. (Polling pauses while the tab is hidden;
// the refetch on focus covers coming back to it.)
const POLL_DAY_MS = 10_000
const POLL_LONG_MS = 60_000

function pollInterval(range: { start: string; end: string } | null): number | false {
  if (!range) return POLL_LONG_MS
  const end = new Date(range.end).getTime()
  if (end <= Date.now()) return false
  // 25 h: the day the clocks go back is still a single day.
  return end - new Date(range.start).getTime() <= 25 * 3_600_000 ? POLL_DAY_MS : POLL_LONG_MS
}

// Admin: check-ins joined to customer + branch + services, newest first. A customer with
// several visits appears once per visit. Reads the checkin table directly (admin
// RLS covers SELECT); pages through in case the result exceeds PostgREST's
// 1000-row cap.
//
// When `from` AND `to` are given, returns that inclusive local-date range. When
// BOTH are null, returns ALL check-ins (no date filter) — the "All" mode.
export function useCheckinsReport(from: Date | null, to: Date | null) {
  const range = from && to ? localRangeISO(from, to) : null
  return useQuery<CheckinReportRow[]>({
    queryKey: ['checkins-report', range?.start ?? 'all', range?.end ?? 'all'],
    queryFn: async () => {
      const rows: CheckinReportRow[] = []
      for (let from = 0; ; from += PAGE_SIZE) {
        let q = getSupabase()
          .from('checkin')
          .select(
            `id, created_at, status, customer_id, customer:customer_id(name, phone, lifetime_points, tier), branch:branch_id(id, name), checkin_service(service:service_id(name)), payment(id, method, amount_cents, note), ${REFUND_SELECT}`,
          )
        // Range mode: bound by [start, end). All mode: no date filter.
        if (range) q = q.gte('created_at', range.start).lt('created_at', range.end)
        const { data, error } = await q
          .order('created_at', { ascending: false })
          .range(from, from + PAGE_SIZE - 1)
        if (error) throw error
        const page = (data as unknown as RawRow[]) ?? []
        for (const r of page) {
          rows.push({
            id: r.id,
            createdAt: r.created_at,
            status: r.status,
            customerId: r.customer_id,
            customerName: r.customer?.name ?? 'Unknown',
            customerPhone: r.customer?.phone ?? '',
            // Fall back to the earned tier if the column is somehow absent.
            customerTier: r.customer?.tier ?? customerTier(r.customer?.lifetime_points ?? 0),
            branchId: r.branch?.id ?? null,
            branchName: r.branch?.name ?? null,
            serviceNames: (r.checkin_service ?? [])
              .map((cs) => cs.service?.name)
              .filter((n): n is string => Boolean(n))
              .sort((a, b) => a.localeCompare(b)),
            payments: (r.payment ?? []).map((p) => ({
              id: p.id,
              method: p.method,
              amountCents: p.amount_cents,
              note: p.note ?? '',
            })),
            refunds: mapRefunds(r.reward_refund),
          })
        }
        if (page.length < PAGE_SIZE) break
      }
      return rows
    },
    // Always re-read when the page is opened or its tab is focused, even seconds
    // after the last read: a check-in may just have happened on the kiosk.
    staleTime: 0,
    refetchInterval: () => pollInterval(range),
  })
}
