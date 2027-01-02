import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCheckinsReport } from '../../lib/queries'
import type { CheckinReportRow } from '../../lib/queries'
import { localDateFromInput, toDateInputValue } from '../../lib/day'
import { tierBadge } from '../../lib/tier'
import { TextInput } from '../../components/ui/TextInput'
import { Pagination } from '../../components/Pagination'
import { usePagination } from '../../components/usePagination'
import { DateChip } from './customersListParts'
import { CopyablePhone } from '../../components/CopyablePhone'
import { PaidLines, VisitPaymentsDialog } from './paymentParts'

const PAGE_SIZE = 25

// Date-range mode for the report.
type DateMode = 'today' | 'yesterday' | '7d' | 'all' | 'custom'

const isSameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

// Admin: the check-ins report — an ACTIVITY view (distinct from the customer
// list, which is one row per person). Pick a date range and see every visit in a
// paginated table: a customer who came several times appears once per visit. Day
// separators break up the rows so it still reads as an activity feed. Every
// branch is listed together (see the Branch column; the Report has the counts per
// branch). Little sits above the table, so it gets most of an iPad's screen.
export function DailyCheckins() {
  const dayOffset = (days: number) => {
    const d = new Date()
    d.setDate(d.getDate() + days)
    return d
  }
  // The selected date mode drives what range is queried. 'all' fetches every
  // check-in (no date bounds); the presets set a range; 'custom' reveals the
  // from/to pickers. Default: today.
  const [mode, setMode] = useState<DateMode>('today')
  // Custom-range bounds (only used in 'custom' mode). Seeded to the last 7 days.
  const [customFrom, setCustomFrom] = useState<Date>(() => dayOffset(-6))
  const [customTo, setCustomTo] = useState<Date>(() => dayOffset(0))
  const [search, setSearch] = useState('')
  // The visit whose payments dialog is open. Held by id and looked up in `rows`
  // so the dialog shows fresh data after each add / edit / delete refetch.
  const [paymentsFor, setPaymentsFor] = useState<string | null>(null)

  // Resolve the mode to the [from, to] the hook wants. null/null = All.
  const { from, to } = useMemo<{ from: Date | null; to: Date | null }>(() => {
    if (mode === 'all') return { from: null, to: null }
    if (mode === 'today') return { from: dayOffset(0), to: dayOffset(0) }
    if (mode === 'yesterday') return { from: dayOffset(-1), to: dayOffset(-1) }
    if (mode === '7d') return { from: dayOffset(-6), to: dayOffset(0) }
    return { from: customFrom, to: customTo } // 'custom'
  }, [mode, customFrom, customTo])

  const { data: rows, isLoading, error } = useCheckinsReport(from, to)
  const paymentsRow = paymentsFor ? rows?.find((r) => r.id === paymentsFor) : undefined

  // Rows after the search filter.
  const visible = useMemo(() => {
    let list = rows ?? []
    const q = search.trim().toLowerCase()
    if (q) {
      const digits = q.replace(/\D/g, '')
      list = list.filter(
        (r) =>
          r.customerName.toLowerCase().includes(q) ||
          (digits !== '' && r.customerPhone.includes(digits)),
      )
    }
    return list
  }, [rows, search])

  const { page, pageCount, pageItems, setPage, canPrev, canNext, total } = usePagination(
    visible,
    PAGE_SIZE,
  )

  const dayKey = (iso: string) => {
    const d = new Date(iso)
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  }

  // The active filters, as removable chips (label + how to clear it). Shown as a
  // row under the controls so it's always obvious what's narrowing the table —
  // mirrors the customer list. The date chip only appears for a non-default
  // range ('today' is the default, so it isn't shown as a filter); clearing it
  // returns to Today.
  const dateChipLabel = () => {
    switch (mode) {
      case 'yesterday':
        return 'Date: Yesterday'
      case '7d':
        return 'Date: Last 7 days'
      case 'all':
        return 'Date: All time'
      default: // custom ('today' has no chip)
        return `Date: ${customFrom.toLocaleDateString()} – ${customTo.toLocaleDateString()}`
    }
  }
  const activeFilters: { key: string; label: string; clear: () => void }[] = [
    search.trim() && {
      key: 'search',
      label: `Search: "${search.trim()}"`,
      clear: () => setSearch(''),
    },
    mode !== 'today' && {
      key: 'date',
      label: dateChipLabel(),
      clear: () => setMode('today'),
    },
  ].filter((x): x is { key: string; label: string; clear: () => void } => Boolean(x))

  const clearAllFilters = () => {
    setSearch('')
    setMode('today')
  }

  // Reset to page 1 when filters/range change (usePagination clamps, but this
  // snaps back to the top rather than the last valid page of a shorter list).
  const resetKey = `${from ? toDateInputValue(from) : 'all'}|${
    to ? toDateInputValue(to) : 'all'
  }|${search}`
  const [lastResetKey, setLastResetKey] = useState(resetKey)
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey)
    setPage(0)
  }

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="mb-3 flex items-center gap-3">
        <h1 className="text-2xl font-bold">Check-in activity</h1>
        {/* How many visits the table lists: all its pages, after the search. */}
        {rows && (
          <span className="shrink-0 rounded-full bg-brand-600 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-white">
            {total.toLocaleString()} {total === 1 ? 'visit' : 'visits'}
          </span>
        )}
      </div>

      {/* Search and date presets share a line where they fit, else the search goes
          above (iPad with the menu open). */}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <TextInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or phone…"
          className="min-w-56 flex-1"
        />
        {/* Date presets + (Custom) pickers. */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex overflow-hidden whitespace-nowrap rounded-lg border border-slate-300">
            <DateChip active={mode === 'today'} onClick={() => setMode('today')}>
              Today
            </DateChip>
            <DateChip active={mode === 'yesterday'} onClick={() => setMode('yesterday')} bordered>
              Yesterday
            </DateChip>
            <DateChip active={mode === '7d'} onClick={() => setMode('7d')} bordered>
              7 days
            </DateChip>
            <DateChip active={mode === 'all'} onClick={() => setMode('all')} bordered>
              All
            </DateChip>
            <DateChip active={mode === 'custom'} onClick={() => setMode('custom')} bordered>
              Custom
            </DateChip>
          </div>
          {/* From/to pickers appear only in Custom mode. */}
          {mode === 'custom' && (
            <div className="flex w-full items-center gap-1.5 text-sm text-slate-500 sm:w-auto">
              <input
                type="date"
                value={toDateInputValue(customFrom)}
                max={toDateInputValue(customTo)}
                onChange={(e) => {
                  const d = localDateFromInput(e.target.value)
                  if (d) setCustomFrom(d)
                }}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:flex-none"
              />
              <span>–</span>
              <input
                type="date"
                value={toDateInputValue(customTo)}
                min={toDateInputValue(customFrom)}
                onChange={(e) => {
                  const d = localDateFromInput(e.target.value)
                  if (d) setCustomTo(d)
                }}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 sm:flex-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Active-filter chips — one removable pill per active filter, so it's
          always clear what's narrowing the table (mirrors the customer list). */}
      {activeFilters.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Filters
          </span>
          {activeFilters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={f.clear}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 py-1 pl-3 pr-2 text-sm font-medium text-brand-700 hover:bg-brand-200"
            >
              {f.label}
              <span className="text-brand-500" aria-hidden>
                ✕
              </span>
              <span className="sr-only">Remove filter</span>
            </button>
          ))}
          {activeFilters.length > 1 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-sm font-medium text-slate-500 hover:text-slate-700"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {isLoading && (
        <div className="flex-1 animate-pulse rounded-xl border border-slate-200 bg-white" />
      )}
      {error && <p className="text-red-600">{error.message}</p>}

      {/* Keep the table up if a background refresh fails; the next one retries. */}
      {rows && (
        <>
          <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-500 shadow-sm">
                <tr>
                  <th className="w-20 px-3 py-3 font-medium sm:w-24 sm:px-4">Time</th>
                  <th className="px-2 py-3 font-medium sm:px-4">Customer</th>
                  <th className="hidden px-4 py-3 font-medium xl:table-cell">Services</th>
                  <th className="px-2 py-3 text-right font-medium sm:px-4 sm:text-left">Branch</th>
                  <th className="px-2 py-3 text-right font-medium sm:px-4">Paid</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((r, i) => {
                  // A highlighted day-separator row whenever the local day changes
                  // (rows are newest-first). Keeps the "activity feed" feel.
                  const prev = i > 0 ? pageItems[i - 1] : undefined
                  const showDay =
                    !prev || !isSameLocalDay(new Date(prev.createdAt), new Date(r.createdAt))
                  return (
                    <ActivityRows
                      key={r.id}
                      row={r}
                      showDay={showDay}
                      dayCount={pageItems.filter((x) => dayKey(x.createdAt) === dayKey(r.createdAt)).length}
                      onPayments={() => setPaymentsFor(r.id)}
                    />
                  )
                })}
                {pageItems.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-16 text-center text-slate-400">
                      {search.trim()
                        ? 'No check-ins match your filters in this range.'
                        : 'No check-ins in this range.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <Pagination
              page={page}
              pageCount={pageCount}
              canPrev={canPrev}
              canNext={canNext}
              onPage={setPage}
            />
          </div>
        </>
      )}

      {paymentsRow && (
        <VisitPaymentsDialog
          subtitle={`${paymentsRow.customerName} · ${new Date(paymentsRow.createdAt).toLocaleString(
            undefined,
            { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false },
          )}${paymentsRow.branchName ? ` · ${paymentsRow.branchName}` : ''}`}
          payments={paymentsRow.payments}
          target={{
            checkinId: paymentsRow.id,
            customerId: paymentsRow.customerId,
            branchId: paymentsRow.branchId,
            // Count it on the day of the visit, not the day it was typed in.
            paidAt: paymentsRow.createdAt,
          }}
          onClose={() => setPaymentsFor(null)}
        />
      )}
    </div>
  )
}

// A highlighted day-separator row (when the day changes) followed by the visit
// row. The separator is a sticky, branded band with the day's count so each date
// group is visually distinct as you scroll.
function ActivityRows({
  row: r,
  showDay,
  dayCount,
  onPayments,
}: {
  row: CheckinReportRow
  showDay: boolean
  dayCount: number
  onPayments: () => void
}) {
  const initial = r.customerName.charAt(0).toUpperCase() || '?'
  return (
    <>
      {showDay && (
        <tr>
          <td colSpan={5} className="sticky top-11 z-[9] p-0">
            <div className="flex items-center gap-2 border-y border-brand-100 bg-brand-50 px-4 py-2">
              <span className="text-sm font-bold text-brand-800">
                {dayLabel(new Date(r.createdAt))}
              </span>
              <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
                {dayCount} {dayCount === 1 ? 'check-in' : 'check-ins'}
              </span>
            </div>
          </td>
        </tr>
      )}
      <tr className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
        <td className="w-20 whitespace-nowrap px-3 py-3 align-middle text-xs text-slate-500 tabular-nums sm:w-24 sm:px-4 sm:text-sm">
          {formatTime(r.createdAt)}
        </td>
        <td className="w-full px-2 py-3 align-middle sm:px-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 sm:flex">
              {initial}
            </span>
            {/* Cap the name block so a long name can't crowd out the branch. */}
            <div className="min-w-0 max-w-[10rem] sm:max-w-none">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {r.customerId ? (
                  <Link
                    to={`/admin/customers/${r.customerId}`}
                    className="truncate font-medium text-slate-800 hover:text-brand-700 hover:underline"
                  >
                    {r.customerName}
                  </Link>
                ) : (
                  <span className="truncate font-medium text-slate-800">{r.customerName}</span>
                )}
                {r.customerId &&
                  (() => {
                    const badge = tierBadge(r.customerTier)
                    return (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    )
                  })()}
              </div>
              {r.customerPhone && (
                <div className="text-xs text-slate-400">
                  <CopyablePhone phone={r.customerPhone} />
                </div>
              )}
              {/* No room for the Services column below xl: list them here. */}
              {r.serviceNames.length > 0 && (
                <div className="mt-0.5 text-xs text-slate-600 xl:hidden">
                  {r.serviceNames.join(', ')}
                </div>
              )}
            </div>
          </div>
        </td>
        <td className="hidden min-w-[14rem] px-4 py-3 align-middle text-slate-700 xl:table-cell">
          {r.serviceNames.length > 0 ? (
            r.serviceNames.join(', ')
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </td>
        {/* A long branch name wraps below xl, so Paid isn't pushed off an iPad. */}
        <td className="px-2 py-3 text-right align-middle sm:px-4 sm:text-left xl:whitespace-nowrap">
          {r.branchName ? (
            <span className="inline-flex items-center gap-1 rounded-2xl bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
              <span aria-hidden>📍</span>
              {r.branchName}
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </td>
        {/* What was paid for this visit; the whole cell opens the payments dialog
            (add when nothing was recorded at the kiosk, or fix a wrong amount). */}
        <td className="whitespace-nowrap px-2 py-3 text-right align-middle sm:px-4">
          <button
            type="button"
            onClick={onPayments}
            title={r.payments.length ? 'Edit payments' : 'Add a payment'}
            className="rounded-lg px-2 py-1 text-right hover:bg-brand-50"
          >
            {r.payments.length === 0 ? (
              <span className="text-sm font-medium text-brand-600">+ Add</span>
            ) : (
              <PaidLines payments={r.payments} />
            )}
          </button>
        </td>
      </tr>
    </>
  )
}

// "Today" / "Yesterday" / weekday-date for a day-separator row.
function dayLabel(d: Date): string {
  const now = new Date()
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diffDays = Math.round((start(now) - start(d)) / 86_400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}

// Time of day, e.g. "14:15".
function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}
