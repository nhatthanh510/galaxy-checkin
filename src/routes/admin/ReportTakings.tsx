import { useMemo, useState } from 'react'
import { UNASSIGNED_BRANCH, usePaymentsInRange, useRefundsInRange } from '../../lib/queries'
import type { ReportBranch, ReportRange } from '../../lib/queries'
import type { Payment, PaymentMethod } from '../../types'
import { toDateInputValue } from '../../lib/day'
import { formatMoneyCents } from '../../lib/money'
import { Empty, ReportCard } from './reportParts'
import { VisitPaymentsDialog } from './paymentParts'
import { sumCents } from '../../lib/payment'

interface Totals {
  cash: number
  card: number
}
type Money = { method: PaymentMethod; amountCents: number }
// Payments less the reward refunds, each by its own method.
const sumOf = (list: Money[], refunds: Money[]): Totals => {
  const t = { cash: 0, card: 0 }
  for (const p of list) t[p.method] += p.amountCents
  for (const r of refunds) t[r.method] -= r.amountCents
  return t
}

const inBranch = <T extends { branchId: string | null }>(list: T[], branch: ReportBranch) =>
  !branch
    ? list
    : list.filter((p) =>
        branch === UNASSIGNED_BRANCH ? p.branchId == null : p.branchId === branch,
      )

// The Report's "Takings" section: cash, card and total taken in the period
// (following the report's period + branch filters), and one line per day when
// the period is longer than a day. Amounts come from the kiosk payment step; a
// visit's amounts are added and corrected on the Check-ins page. Payments with NO
// check-in (their customer was deleted, which deletes the visits but keeps the
// money) have no visit row there, so a link at the bottom lists them to fix or
// delete; it only shows when there are some.
export function ReportTakings({
  range,
  branch,
  onSelectDay,
}: {
  range: ReportRange
  branch: ReportBranch
  onSelectDay: (day: string) => void
}) {
  // The report range is [start, end) local midnights; the hook takes inclusive days.
  const lastDay = useMemo(() => {
    const d = new Date(range.end)
    d.setDate(d.getDate() - 1)
    return d
  }, [range.end])
  const paymentsQuery = usePaymentsInRange(range.start, lastDay)
  const refundsQuery = useRefundsInRange(range.start, lastDay)
  const isLoading = paymentsQuery.isLoading || refundsQuery.isLoading
  const error = paymentsQuery.error ?? refundsQuery.error
  const [managing, setManaging] = useState(false)

  const payments = useMemo(() => {
    return inBranch(paymentsQuery.data ?? [], branch)
  }, [paymentsQuery.data, branch])
  const refunds = useMemo(
    () => inBranch(refundsQuery.data ?? [], branch),
    [refundsQuery.data, branch],
  )

  const totals = useMemo(() => sumOf(payments, refunds), [payments, refunds])
  const noCheckin = useMemo(() => payments.filter((p) => p.checkinId == null), [payments])

  // One line per local day that has takings, newest first.
  const byDay = useMemo(() => {
    const map = new Map<string, Payment[]>()
    for (const p of payments) {
      const key = toDateInputValue(new Date(p.paidAt))
      const list = map.get(key)
      if (list) list.push(p)
      else map.set(key, [p])
    }
    const refundsByDay = new Map<string, Money[]>()
    for (const r of refunds) {
      const key = toDateInputValue(new Date(r.paidAt))
      refundsByDay.set(key, [...(refundsByDay.get(key) ?? []), r])
      // A payment moved to another day must not hide its visit's refund.
      if (!map.has(key)) map.set(key, [])
    }
    return Array.from(map, ([day, list]) => ({
      day,
      count: list.length,
      ...sumOf(list, refundsByDay.get(day) ?? []),
    })).sort((a, b) => (a.day < b.day ? 1 : -1))
  }, [payments, refunds])

  const multiDay = toDateInputValue(range.start) !== toDateInputValue(lastDay)

  return (
    <ReportCard
      title="Takings"
      subtitle="Cash and card amounts entered at check-in. Fix a visit's amount on the Check-ins page."
    >
      {error ? (
        <p className="text-sm text-red-600">Couldn't load the takings: {error.message}</p>
      ) : isLoading ? (
        <div className="h-24 animate-pulse rounded bg-slate-100" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Figure label="Cash" cents={totals.cash} dot="bg-emerald-500" />
            <Figure label="Card" cents={totals.card} dot="bg-sky-500" />
            <Figure label="Total" cents={totals.cash + totals.card} dot="bg-brand-500" strong />
          </div>

          {refunds.length > 0 && (
            <p className="mt-3 text-sm text-slate-600">
              After{' '}
              <span className="font-semibold text-red-600">
                −{formatMoneyCents(sumCents(refunds))}
              </span>{' '}
              given back for {refunds.length} {refunds.length === 1 ? 'reward' : 'rewards'} used
              after paying.
            </p>
          )}

          {payments.length === 0 && <Empty>No payments recorded in this period.</Empty>}

          {multiDay && byDay.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Day</th>
                    <th className="px-3 py-2 text-right font-medium">Payments</th>
                    <th className="px-3 py-2 text-right font-medium">Cash</th>
                    <th className="px-3 py-2 text-right font-medium">Card</th>
                    <th className="py-2 pl-3 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {byDay.map((d) => (
                    <tr key={d.day} className="border-b border-slate-100 last:border-0">
                      <td className="whitespace-nowrap py-2 pr-3">
                        {/* Same as clicking a bar on the per-day chart. */}
                        <button
                          type="button"
                          onClick={() => onSelectDay(d.day)}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {formatDay(d.day)}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                        {d.count}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                        {formatMoneyCents(d.cash)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                        {formatMoneyCents(d.card)}
                      </td>
                      <td className="py-2 pl-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoneyCents(d.cash + d.card)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {noCheckin.length > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              {`Includes ${noCheckin.length} payment${noCheckin.length === 1 ? '' : 's'} with no check-in. `}
              <button
                type="button"
                onClick={() => setManaging(true)}
                className="font-medium text-brand-600 hover:text-brand-800"
              >
                View
              </button>
            </p>
          )}
        </>
      )}

      {managing && (
        <VisitPaymentsDialog
          title="Payments with no check-in"
          subtitle="For example, from a customer who was later deleted. Shows the ones in this report's period."
          emptyText="None in this period."
          payments={noCheckin}
          withDateBranch
          onClose={() => setManaging(false)}
        />
      )}
    </ReportCard>
  )
}

function Figure({
  label,
  cents,
  dot,
  strong = false,
}: {
  label: string
  cents: number
  dot: string
  strong?: boolean
}) {
  return (
    <div
      className={
        'rounded-xl border px-3 py-3 sm:px-4 ' +
        (strong ? 'border-brand-200 bg-brand-50' : 'border-slate-200 bg-slate-50')
      }
    >
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {label}
      </div>
      <div className="mt-1 truncate text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">
        {formatMoneyCents(cents)}
      </div>
    </div>
  )
}

// "Monday, 28 Dec" from a "YYYY-MM-DD" local-day key.
function formatDay(key: string): string {
  const d = new Date(`${key}T00:00`) // with a time, it is read as local
  // "Friday, 31 Dec" — built from parts so the order is the same in every locale.
  const weekday = d.toLocaleDateString(undefined, { weekday: 'long' })
  const month = d.toLocaleDateString(undefined, { month: 'short' })
  return `${weekday}, ${d.getDate()} ${month}`
}
