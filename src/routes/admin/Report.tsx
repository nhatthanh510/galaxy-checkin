import { useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  UNASSIGNED_BRANCH,
  reportRangeDays,
  useBranches,
  useReport,
  ARRIVAL_SHIFT_HOURS,
} from '../../lib/queries'
import type { ReportBranch, ReportRange } from '../../lib/queries'
import { localDateFromInput, toDateInputValue } from '../../lib/day'
import { formatReward } from '../../lib/reward'
import { Select } from '../../components/ui/Select'
import { DateChip } from './customersListParts'
import {
  BusyHeatmap,
  Change,
  DailyBars,
  HourlyBars,
  Empty,
  Kpi,
  ReportCard,
  ShareRow,
} from './reportParts'
import { formatMoney } from '../../lib/money'
import { ReportTakings } from './ReportTakings'

type Preset = 'today' | 'yesterday' | 7 | 30
const PRESETS: { value: Preset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
]
const ALL = '__all__'
// Visits are recorded at checkout. The hour charts show an estimated check-in
// time by default (checkout minus ARRIVAL_SHIFT_HOURS), or the checkout time.
type TimeBasis = 'checkout' | 'checkin'
const TIME_NOTE: Record<TimeBasis, string> = {
  checkout: 'checkout time',
  checkin: `est. check-in (checkout − ${ARRIVAL_SHIFT_HOURS} h)`,
}

// Check-in / Checkout switch for the hour charts (both cards share it).
function TimeBasisToggle({ value, onChange }: { value: TimeBasis; onChange: (v: TimeBasis) => void }) {
  return (
    <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 whitespace-nowrap max-sm:[&>button]:px-2 max-sm:[&>button]:text-[13px]">
      <DateChip active={value === 'checkin'} onClick={() => onChange('checkin')}>
        Check-in (est.)
      </DateChip>
      <DateChip active={value === 'checkout'} onClick={() => onChange('checkout')} bordered>
        Checkout
      </DateChip>
    </div>
  )
}

// The last `days` days including today, as [start, end) local midnights.
function lastDays(days: number): ReportRange {
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  end.setDate(end.getDate() + 1)
  const start = new Date(end)
  start.setDate(start.getDate() - days)
  return { start, end }
}

const fmtDay = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

// ?period=… → a preset; anything unknown falls back to Today.
function parsePeriod(v: string | null): Preset | 'custom' {
  if (v === 'yesterday' || v === 'custom') return v
  if (v === '7') return 7
  if (v === '30') return 30
  return 'today'
}

function presetRange(p: Preset): ReportRange {
  if (p === 'today') return lastDays(1)
  if (p === 'yesterday') {
    const { start } = lastDays(1)
    const prev = new Date(start)
    prev.setDate(prev.getDate() - 1)
    return { start: prev, end: start }
  }
  return lastDays(p)
}

// Admin Report: how the salon is doing over a period — check-ins (vs the
// previous period), average per day, new customers, takings (cash / card),
// busiest times, top services, and rewards given.
export function Report() {
  // The filters live in the page address (?period=30&branch=…&time=checkout),
  // so a refresh or a shared link keeps them. Defaults are left out of it.
  const [params, setParams] = useSearchParams()
  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value == null) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )

  const preset = parsePeriod(params.get('period'))
  const setPreset = (p: Preset | 'custom') => setParam('period', p === 'today' ? null : String(p))
  const fromParam = params.get('from')
  const toParam = params.get('to')
  const branchValue = params.get('branch') ?? ALL
  const setBranchValue = (v: string) => setParam('branch', v === ALL ? null : v)

  const { range, customFrom, customTo } = useMemo(() => {
    const today = lastDays(1).start
    const from = (fromParam && localDateFromInput(fromParam)) || lastDays(30).start
    const to = (toParam && localDateFromInput(toParam)) || today
    if (preset !== 'custom') return { range: presetRange(preset), customFrom: from, customTo: to }
    const end = new Date(to)
    end.setDate(end.getDate() + 1)
    return { range: { start: from, end } as ReportRange, customFrom: from, customTo: to }
  }, [preset, fromParam, toParam])
  // Clicking a day on the per-day chart opens that day as its own report. It's
  // a new history entry (not a replace), so Back — or the link below — returns
  // to the range it came from.
  const navigate = useNavigate()
  const location = useLocation()
  const cameFrom = (location.state as { backLabel?: string } | null)?.backLabel
  const rangeLabel =
    preset === 'custom'
      ? `${fmtDay(range.start)} – ${fmtDay(new Date(range.end.getTime() - 86_400_000))}`
      : (PRESETS.find((p) => p.value === preset)?.label ?? '')
  const openDay = (day: string) => {
    const next = new URLSearchParams(params)
    next.set('period', 'custom')
    next.set('from', day)
    next.set('to', day)
    navigate({ search: `?${next}` }, { state: { backLabel: rangeLabel } })
  }
  const setCustomFrom = (d: Date) => setParam('from', toDateInputValue(d))
  const setCustomTo = (d: Date) => setParam('to', toDateInputValue(d))
  const days = reportRangeDays(range)
  const periodLabel = `${days} day${days === 1 ? '' : 's'}`
  // What the check-ins figure is compared with: the same length just before.
  const isOneDay = days === 1

  const branch: ReportBranch = branchValue === ALL ? null : branchValue
  const { data: branches } = useBranches(true)
  const branchOptions = [
    { value: ALL, label: 'All branches' },
    ...(branches ?? []).map((b) => ({ value: b.id, label: b.name })),
    { value: UNASSIGNED_BRANCH, label: 'Unassigned' },
  ]

  const report = useReport(range, branch)
  const r = report.data
  // While the period is still running, both sides stop at the same time of day.
  const sameTime = r?.partial ?? false
  const against =
    days === 1
      ? preset === 'today'
        ? sameTime ? 'this time yesterday' : 'yesterday'
        : 'the day before'
      : sameTime
        ? `the same point of the previous ${periodLabel}`
        : `previous ${periodLabel}`
  const loading = report.isLoading

  const visitors = r ? r.newCustomers + r.returningCustomers : 0
  const newShare = visitors ? r!.newCustomers / visitors : 0
  const topService = r?.services[0]?.count ?? 0
  const topReward = r?.rewards[0]?.count ?? 0
  // Estimated check-in by default; ?time=checkout switches to checkout time.
  const timeBasis: TimeBasis = params.get('time') === 'checkout' ? 'checkout' : 'checkin'
  const setTimeBasis = (v: TimeBasis) => setParam('time', v === 'checkout' ? 'checkout' : null)
  const heatmap =
    (timeBasis === 'checkin' ? r?.arrivalHeatmap : r?.heatmap) ??
    Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  const timeToggle = <TimeBasisToggle value={timeBasis} onChange={setTimeBasis} />

  return (
    <div className="min-w-0 space-y-5">
      <div>
        {/* After opening a day from the per-day chart: a breadcrumb back to the range. */}
        {cameFrom && (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="mb-2 text-sm font-medium text-brand-600 hover:text-brand-800"
          >
            ← Back to {cameFrom}
          </button>
        )}
        <h1 className="text-2xl font-bold">Report</h1>
        <p className="mt-1 text-sm text-slate-500">How the salon is doing over a period.</p>
      </div>

      {/* Period + branch. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {/* Five periods: tighter buttons on a phone so they fit in one row. */}
        <div className="inline-flex self-start overflow-hidden rounded-lg border border-slate-300 whitespace-nowrap max-sm:[&>button]:px-2 max-sm:[&>button]:text-[13px]">
          {PRESETS.map((p, i) => (
            <DateChip key={p.value} active={preset === p.value} onClick={() => setPreset(p.value)} bordered={i > 0}>
              {p.label}
            </DateChip>
          ))}
          <DateChip active={preset === 'custom'} onClick={() => setPreset('custom')} bordered>
            Custom
          </DateChip>
        </div>
        {preset === 'custom' && (
          <div className="flex items-center gap-1.5 text-sm text-slate-500">
            <input
              type="date"
              aria-label="From"
              value={toDateInputValue(customFrom)}
              max={toDateInputValue(customTo)}
              onChange={(e) => {
                const d = localDateFromInput(e.target.value)
                if (d) setCustomFrom(d)
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
            <span>–</span>
            <input
              type="date"
              aria-label="To"
              value={toDateInputValue(customTo)}
              min={toDateInputValue(customFrom)}
              onChange={(e) => {
                const d = localDateFromInput(e.target.value)
                if (d) setCustomTo(d)
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>
        )}
        <Select
          value={branchValue}
          aria-label="Filter by branch"
          options={branchOptions}
          onChange={setBranchValue}
          className="w-full sm:ml-auto sm:w-52"
        />
      </div>

      {report.error && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Couldn't load the report: {report.error.message}
        </p>
      )}

      {/* Headline numbers. The per-day average only means something over
          several days, so a single day shows three. */}
      <div className={`grid gap-3 sm:grid-cols-2 ${isOneDay ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
        <Kpi
          label="Check-ins"
          loading={loading}
          value={r?.checkins ?? 0}
          sub={r && <Change now={r.checkinsSoFar} before={r.prevCheckins} against={against} />}
        />
        {!isOneDay && (
          <Kpi
            label="Average per day"
            loading={loading}
            value={r ? (r.checkins / r.daysElapsed).toFixed(1) : '0'}
            sub={r && `over ${r.daysElapsed} day${r.daysElapsed === 1 ? '' : 's'}${r.partial ? ', today so far' : ''}`}
          />
        )}
        <Kpi
          label="New customers"
          loading={loading}
          value={r?.newCustomers ?? 0}
          sub={
            visitors
              ? `${Math.round(newShare * 100)}% of ${visitors} visitor${visitors === 1 ? '' : 's'} · ${r!.returningCustomers} returning`
              : 'No visitors'
          }
        />
        <Kpi
          label="Rewards redeemed"
          loading={loading}
          value={r?.rewardsTotal ?? 0}
          sub={r && r.rewardDollars > 0 ? `${formatMoney(r.rewardDollars)} in $-off rewards` : undefined}
        />
      </div>

      {/* Money taken (cash / card) in the period, entered at check-in. */}
      <ReportTakings range={range} branch={branch} onSelectDay={openDay} />

      {/* One day → by hour; longer → by day. */}
      <ReportCard
        title={isOneDay ? 'Check-ins by hour' : 'Check-ins per day'}
        subtitle={
          isOneDay
            ? `${range.start.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · ${TIME_NOTE[timeBasis]}`
            : `${
                preset === 'custom'
                  ? `${fmtDay(range.start)} – ${fmtDay(new Date(range.end.getTime() - 86_400_000))}`
                  : `Last ${periodLabel}`
              }${r ? ` · dashed line = average ${(r.checkins / r.daysElapsed).toFixed(1)} a day` : ''} · tap or click a day to open it`
        }
        action={isOneDay ? timeToggle : undefined}
      >
        {loading ? (
          <div className="h-40 animate-pulse rounded bg-slate-100" />
        ) : isOneDay ? (
          <HourlyBars heatmap={heatmap} />
        ) : (
          <DailyBars
            daily={r?.daily ?? []}
            average={r ? r.checkins / r.daysElapsed : undefined}
            todayPartial={r?.partial}
            onSelectDay={openDay}
          />
        )}
      </ReportCard>

      {/* A single day has one weekday: the hourly chart above covers it. */}
      {!isOneDay && (
        <ReportCard
          title="Busiest days and times"
          subtitle={`By weekday and hour, for staffing · ${TIME_NOTE[timeBasis]}`}
          action={timeToggle}
        >
          {loading ? <div className="h-56 animate-pulse rounded bg-slate-100" /> : <BusyHeatmap heatmap={heatmap} />}
        </ReportCard>
      )}

      <ReportCard
        title="Top services"
        subtitle={
          r
            ? `Picked at check-in (${r.checkinsWithServices} of ${r.checkins} visits picked a service).`
            : 'Picked at check-in.'
        }
      >
        {loading ? (
          <div className="h-40 animate-pulse rounded bg-slate-100" />
        ) : !r?.services.length ? (
          <Empty>No services picked in this period.</Empty>
        ) : (
          <ul className="divide-y divide-slate-100">
            {r.services.slice(0, 8).map((s) => (
              <ShareRow
                key={s.id}
                label={
                  <>
                    {s.name}
                    {s.group && <span className="ml-1.5 text-xs text-slate-400">· {s.group}</span>}
                  </>
                }
                value={`×${s.count}`}
                share={topService ? s.count / topService : 0}
              />
            ))}
          </ul>
        )}
      </ReportCard>

      <ReportCard
        title="Rewards redeemed"
        subtitle={
          branch
            ? 'Counted at the branch where the customer checked in that day.'
            : 'Points rewards and birthday rewards taken.'
        }
      >
        {loading ? (
          <div className="h-24 animate-pulse rounded bg-slate-100" />
        ) : !r?.rewards.length ? (
          <Empty>No rewards redeemed in this period.</Empty>
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {r.rewards.map((rw) => (
                <ShareRow
                  key={rw.label}
                  label={
                    <>
                      {rw.label}
                      {rw.rewardType && (
                        <span className="ml-2 text-xs text-slate-400">
                          {rw.rewardValue != null
                            ? formatReward(rw.rewardType, rw.rewardValue)
                            : '% off by tier' /* birthday: percent depends on the tier */}
                        </span>
                      )}
                    </>
                  }
                  value={`×${rw.count}`}
                  // $ given for fixed rewards; blank for % rewards (the bill isn't recorded).
                  right={rw.dollars != null ? formatMoney(rw.dollars) : ''}
                  share={topReward ? rw.count / topReward : 0}
                />
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              {formatMoney(r.rewardDollars)} given in $-off rewards. % rewards depend on the bill,
              which isn't recorded.
            </p>
          </>
        )}
      </ReportCard>
    </div>
  )
}
