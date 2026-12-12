import { useMemo, useState } from 'react'
import {
  UNASSIGNED_BRANCH,
  reportRangeDays,
  useBranches,
  useReport,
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

type Preset = 'today' | 'yesterday' | 7 | 30
const PRESETS: { value: Preset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
]
const ALL = '__all__'

// The last `days` days including today, as [start, end) local midnights.
function lastDays(days: number): ReportRange {
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  end.setDate(end.getDate() + 1)
  const start = new Date(end)
  start.setDate(start.getDate() - days)
  return { start, end }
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
// previous period), new vs returning customers, busiest times, top services,
// and rewards given.
export function Report() {
  const [preset, setPreset] = useState<Preset | 'custom'>('today')
  const [customFrom, setCustomFrom] = useState(() => lastDays(30).start)
  const [customTo, setCustomTo] = useState(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  })
  const [branchValue, setBranchValue] = useState<string>(ALL)

  const range = useMemo<ReportRange>(() => {
    if (preset !== 'custom') return presetRange(preset)
    const end = new Date(customTo)
    end.setDate(end.getDate() + 1)
    return { start: customFrom, end }
  }, [preset, customFrom, customTo])
  const days = reportRangeDays(range)
  const periodLabel = `${days} day${days === 1 ? '' : 's'}`
  // What the check-ins figure is compared with: the same length just before.
  const against =
    days === 1 ? (preset === 'today' ? 'yesterday' : 'the day before') : `previous ${periodLabel}`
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
  const loading = report.isLoading

  const visitors = r ? r.newCustomers + r.returningCustomers : 0
  const newShare = visitors ? r!.newCustomers / visitors : 0
  const topService = r?.services[0]?.count ?? 0
  const topReward = r?.rewards[0]?.count ?? 0
  const heatmap = r?.heatmap ?? Array.from({ length: 7 }, () => Array<number>(24).fill(0))

  return (
    <div className="min-w-0 space-y-5">
      <div>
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

      {/* Headline numbers. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi
          label="Check-ins"
          loading={loading}
          value={r?.checkins ?? 0}
          sub={r && <Change now={r.checkins} before={r.prevCheckins} against={against} />}
        />
        <Kpi
          label="New customers"
          loading={loading}
          value={r?.newCustomers ?? 0}
          sub={visitors ? `${Math.round(newShare * 100)}% of ${visitors} visitor${visitors === 1 ? '' : 's'}` : 'No visitors'}
        />
        <Kpi
          label="Rewards redeemed"
          loading={loading}
          value={r?.rewardsTotal ?? 0}
          sub={r && r.rewardDollars > 0 ? `${formatMoney(r.rewardDollars)} in $-off rewards` : undefined}
        />
      </div>

      {/* One day → by hour; longer → by day. */}
      <ReportCard
        title={isOneDay ? 'Check-ins by hour' : 'Check-ins per day'}
        subtitle={isOneDay ? range.start.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : `Last ${periodLabel}`}
      >
        {loading ? (
          <div className="h-40 animate-pulse rounded bg-slate-100" />
        ) : isOneDay ? (
          <HourlyBars heatmap={heatmap} />
        ) : (
          <DailyBars daily={r?.daily ?? []} />
        )}
      </ReportCard>

      {/* A single day has one weekday: the hourly chart above covers it. */}
      {!isOneDay && (
        <ReportCard title="Busiest days and times" subtitle="Check-ins by weekday and hour, for staffing.">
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
                label={s.name}
                value={`×${s.count}`}
                share={topService ? s.count / topService : 0}
              />
            ))}
          </ul>
        )}
      </ReportCard>

      <div className="grid gap-5 lg:grid-cols-2">
        <ReportCard
          title="New vs returning"
          subtitle="Unique customers who visited. New = first visit ever in this period."
        >
          {loading ? (
            <div className="h-24 animate-pulse rounded bg-slate-100" />
          ) : visitors === 0 ? (
            <Empty>No visitors in this period.</Empty>
          ) : (
            <div>
              <div className="flex h-4 overflow-hidden rounded-full bg-slate-100">
                <div className="bg-emerald-500" style={{ width: `${newShare * 100}%` }} />
                <div className="bg-brand-500" style={{ width: `${(1 - newShare) * 100}%` }} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <dt className="flex items-center gap-2 text-sm text-slate-500">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> New
                  </dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums">
                    {r!.newCustomers}{' '}
                    <span className="text-sm font-medium text-slate-400">{Math.round(newShare * 100)}%</span>
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-2 text-sm text-slate-500">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-500" /> Returning
                  </dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums">
                    {r!.returningCustomers}{' '}
                    <span className="text-sm font-medium text-slate-400">
                      {100 - Math.round(newShare * 100)}%
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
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
                        {rw.rewardType && rw.rewardValue != null && (
                          <span className="ml-2 text-xs text-slate-400">
                            {formatReward(rw.rewardType, rw.rewardValue)}
                          </span>
                        )}
                      </>
                    }
                    value={`×${rw.count}`}
                    right={rw.dollars != null ? formatMoney(rw.dollars) : '% off'}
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
    </div>
  )
}
