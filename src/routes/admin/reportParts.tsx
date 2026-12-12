import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { WEEKDAYS, WEEKDAYS_LONG, hourLabel } from '../../lib/reportFormat'
import type { DailyCount } from '../../lib/queries'
import { cardClass } from '../../components/ui/Card'

// Building blocks for the admin Report page: cards, KPI tiles and the two
// charts, drawn with plain elements (no chart library).

export function ReportCard({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`${cardClass} flex min-w-0 flex-col p-5 ${className}`}>
      {/* Wraps on narrow screens so an action (e.g. a toggle) keeps its size. */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="text-base font-semibold text-slate-800">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  )
}

export function Kpi({
  label,
  value,
  sub,
  loading,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  loading: boolean
}) {
  return (
    <div className={`${cardClass} min-w-0 p-4`}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      {loading ? (
        <div className="mt-2 h-8 w-16 animate-pulse rounded bg-slate-200" />
      ) : (
        <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
      )}
      {sub && !loading && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

// "↑ 12% vs previous 30 days" / "vs yesterday", green up / red down / grey flat.
export function Change({ now, before, against }: { now: number; before: number; against: string }) {
  if (before === 0) {
    // "No visits yesterday" / "No visits in previous 7 days".
    const when = against.startsWith('previous') || against.startsWith('the same') ? `in ${against}` : against
    return <span>{now === 0 ? 'No change' : 'No visits'} {when}</span>
  }
  const pct = Math.round(((now - before) / before) * 100)
  const tone = pct > 0 ? 'text-emerald-600' : pct < 0 ? 'text-red-600' : 'text-slate-500'
  return (
    <span>
      <span className={`font-semibold ${tone}`}>
        {pct > 0 ? '↑' : pct < 0 ? '↓' : '→'} {Math.abs(pct)}%
      </span>{' '}
      vs {against} ({before})
    </span>
  )
}

interface Bar {
  key: string
  label: string // shown under the bar (some) and in its hover tip
  axis?: ReactNode // what to show under the bar instead of `label`
  count: number
}

// Vertical bars with a few labels under them. With `showValues` each bar has
// its count on top, so nobody needs to hover to read it. With `onSelect` each
// bar is a button (e.g. open that day's report).
function Bars({
  bars,
  ariaLabel,
  showValues = false,
  average,
  lastIsPartial = false,
  onSelect,
  selectHint,
}: {
  bars: Bar[]
  ariaLabel: string
  showValues?: boolean
  average?: number // draws a dashed average line at this value
  lastIsPartial?: boolean // the last bar is still counting (today): drawn lighter
  onSelect?: (key: string) => void
  selectHint?: string // shown in the hover tip of a clickable bar
}) {
  const max = Math.max(1, ...bars.map((d) => d.count))
  // Touch has no hover: the first tap on a clickable bar shows its tip, a
  // second tap on the same bar opens it. A tap anywhere else hides the tip.
  const [tapped, setTapped] = useState<string | null>(null)
  const byTouch = useRef(false)
  const chartRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!tapped) return
    const away = (e: PointerEvent) => {
      if (!chartRef.current?.contains(e.target as Node)) setTapped(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [tapped])
  // A label under every bar when there are only a few (a week), centred on it;
  // otherwise at most ~6, so they never overlap.
  const labelAll = bars.length <= 7
  const every = labelAll ? 1 : Math.max(1, Math.ceil(bars.length / 6))
  // Leave room above the tallest bar for its count.
  const scale = showValues ? 85 : 100
  const tallAxis = bars.some((d) => d.axis) && labelAll
  return (
    <div>
      <div
        ref={chartRef}
        className="relative flex h-40 items-end gap-px sm:gap-0.5"
        role={onSelect ? undefined : 'img'}
        aria-label={ariaLabel}
      >
        {/* The average sits BEHIND the bars and their counts (they paint over
            it), so it reads as a quiet guide rather than striking through them.
            Its value is named in the card's subtitle, not on the chart. */}
        {average != null && average > 0 && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-400"
            style={{ bottom: `${(average / max) * scale}%` }}
          />
        )}
        {bars.map((d, i) => {
          const partial = lastIsPartial && i === bars.length - 1
          // Hover tip: above the bar's count when it shows one (so the number
          // stays visible), otherwise just above the bar itself.
          const tip = (!showValues || onSelect) && (
            <span
              className={`pointer-events-none absolute bottom-full z-10 mb-1.5 rounded bg-slate-800 px-2 py-1 text-xs font-normal whitespace-nowrap text-white shadow-sm ${
                // Centred, but kept inside the chart at the first / last bars.
                i < 2 ? 'left-0' : i >= bars.length - 2 ? 'right-0' : 'left-1/2 -translate-x-1/2'
              } ${tapped === d.key ? 'block' : 'hidden group-hover:block'}`}
            >
              {d.label}: {d.count}
              {partial && ' (so far)'}
              {onSelect && selectHint && (
                <span className="block text-[11px] text-slate-300">
                  {tapped === d.key ? 'Tap again to see this day' : selectHint}
                </span>
              )}
            </span>
          )
          const countShown = showValues && d.count > 0
          const inner = (
            <>
              {countShown && (
                <span className="relative mb-0.5 rounded bg-white px-0.5 text-[11px] leading-none font-semibold text-slate-600 tabular-nums">
                  {d.count}
                  {tip}
                </span>
              )}
              <div
                className={`relative w-full rounded-t-sm transition-colors group-hover:bg-brand-700 ${
                  partial ? 'bg-brand-300' : 'bg-brand-500'
                }`}
                style={{ height: d.count ? `${Math.max(3, (d.count / max) * scale)}%` : '1px' }}
              >
                {!countShown && tip}
              </div>
            </>
          )
          const cls = 'group relative z-[1] flex h-full min-w-0 flex-1 flex-col items-center justify-end'
          return onSelect ? (
            <button
              key={d.key}
              type="button"
              onPointerDown={(e) => {
                byTouch.current = e.pointerType !== 'mouse'
              }}
              onClick={() => {
                if (byTouch.current && tapped !== d.key) {
                  setTapped(d.key) // first tap: show the tip
                  return
                }
                setTapped(null)
                onSelect(d.key)
              }}
              aria-label={`${d.label}: ${d.count} check-in${d.count === 1 ? '' : 's'}. ${selectHint ?? ''}`}
              className={`${cls} cursor-pointer rounded-t-sm outline-none focus-visible:ring-2 focus-visible:ring-brand-400`}
            >
              {inner}
            </button>
          ) : (
            <div key={d.key} className={cls}>
              {inner}
            </div>
          )
        })}
      </div>
      {/* Labels are placed at their bar's position but may run past its width,
          so short bars (30 a row on a phone) still get readable dates. */}
      <div className={`relative mt-2 text-[11px] whitespace-nowrap text-slate-400 ${tallAxis ? 'h-8' : 'h-4'}`}>
        {bars.map((d, i) =>
          i % every === 0 ? (
            <span
              key={d.key}
              className={`absolute top-0 ${labelAll ? '-translate-x-1/2 text-center' : ''}`}
              style={{ left: `${((labelAll ? i + 0.5 : i) / bars.length) * 100}%` }}
            >
              {(labelAll && d.axis) || d.label}
            </span>
          ) : null,
        )}
      </div>
    </div>
  )
}

// Check-ins per day, with the weekday ("Mon 7 Dec"). With `onSelectDay` a bar
// opens that day's report.
export function DailyBars({
  daily,
  average,
  todayPartial = false,
  onSelectDay,
}: {
  daily: DailyCount[]
  average?: number
  todayPartial?: boolean
  onSelectDay?: (day: string) => void
}) {
  const bars = daily.map((d) => {
    const date = new Date(`${d.day}T00:00:00`)
    const weekday = date.toLocaleDateString(undefined, { weekday: 'short' })
    const dayMonth = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    const weekend = date.getDay() === 0 || date.getDay() === 6
    return {
      key: d.day,
      label: `${weekday} ${dayMonth}`,
      // A week: weekday on its own line above the date (weekends a little darker).
      axis: (
        <>
          <span className={`block font-medium ${weekend ? 'text-slate-600' : 'text-slate-500'}`}>{weekday}</span>
          {dayMonth}
        </>
      ),
      count: d.count,
    }
  })
  return (
    <Bars
      bars={bars}
      ariaLabel="Check-ins per day"
      showValues={bars.length <= 14}
      average={average}
      lastIsPartial={todayPartial}
      onSelect={onSelectDay}
      selectHint="Click to see this day"
    />
  )
}

// Check-ins per hour (for a single day), 7am–9pm with earlier / later visits
// folded into the first / last bar, like the busiest-times grid.
export function HourlyBars({ heatmap }: { heatmap: number[][] }) {
  const perHour = heatmap[0].map((_, h) => heatmap.reduce((n, row) => n + row[h], 0))
  const bars = []
  for (let h = EARLIEST; h <= LATEST; h++) {
    const count =
      h === EARLIEST
        ? perHour.slice(0, h + 1).reduce((a, b) => a + b, 0)
        : h === LATEST
          ? perHour.slice(h).reduce((a, b) => a + b, 0)
          : perHour[h]
    const folded =
      (h === EARLIEST && perHour.slice(0, h).some((n) => n > 0) && `≤${hourLabel(h)}`) ||
      (h === LATEST && perHour.slice(h + 1).some((n) => n > 0) && `${hourLabel(h)}+`)
    bars.push({ key: String(h), label: folded || hourLabel(h), count })
  }
  return <Bars bars={bars} ariaLabel="Check-ins per hour" showValues />
}


// Three steps on one warm scale, each a share of the busiest hour in the grid:
// two even brand steps for quiet and busy hours, then a terracotta red (from
// the same warm family, not a stock red) reserved for the real peaks, at 80%+
// of the busiest hour. Empty hours are the palest brand tint, so the grid reads
// as one surface rather than cold grey holes.
const HEAT_LEVELS = [
  { below: 0.4, label: 'Quiet', cell: 'bg-brand-100 text-brand-700' },
  { below: 0.8, label: 'Busy', cell: 'bg-brand-300 text-brand-900' },
  { below: Infinity, label: 'Busiest', cell: 'bg-[#c2553d] text-white' },
]
const heatLevel = (share: number) => HEAT_LEVELS.find((l) => share < l.below) ?? HEAT_LEVELS[2]

// Weekday × hour grid in three colours (quiet / busy / busiest), with the
// count in each cell and a legend underneath. Shows the hours that had any
// visit, padded to at least 9am–6pm so a quiet range still reads as a day, and
// capped at 7am–9pm: a stray check-in outside that (a test at midnight, say) is
// folded into the first / last column ("≤7am", "9pm+") instead of stretching the
// grid across the whole day.
const EARLIEST = 7
const LATEST = 21

export function BusyHeatmap({ heatmap: raw }: { heatmap: number[][] }) {
  const used = raw[0].map((_, h) => raw.some((row) => row[h] > 0))
  const firstUsed = used.indexOf(true)
  const lastUsed = used.lastIndexOf(true)
  const first = Math.max(EARLIEST, Math.min(9, firstUsed === -1 ? 9 : firstUsed))
  const last = Math.min(LATEST, Math.max(18, lastUsed))
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  // Fold out-of-window hours into the edge columns.
  const heatmap = raw.map((row) =>
    hours.map((h) =>
      h === first
        ? row.slice(0, first + 1).reduce((a, b) => a + b, 0)
        : h === last
          ? row.slice(last).reduce((a, b) => a + b, 0)
          : row[h],
    ),
  )
  const foldsEarly = firstUsed !== -1 && firstUsed < first
  const foldsLate = lastUsed > last
  const max = Math.max(0, ...heatmap.flat())
  const columnLabel = (h: number) =>
    h === first && foldsEarly ? `≤${hourLabel(h)}` : h === last && foldsLate ? `${hourLabel(h)}+` : hourLabel(h)

  // Busiest slot, written out for a quick read.
  let peak: { d: number; h: number; n: number } | null = null
  heatmap.forEach((row, d) =>
    row.forEach((n, i) => {
      if (n > 0 && (!peak || n > peak.n)) peak = { d, h: hours[i], n }
    }),
  )
  const peakSlot = peak as { d: number; h: number; n: number } | null

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-[11px]">
          <thead>
            <tr>
              <th />
              {hours.map((h) => (
                <th key={h} className="font-normal whitespace-nowrap text-slate-400">
                  {columnLabel(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {heatmap.map((row, d) => (
              <tr key={WEEKDAYS[d]}>
                {/* Day name with its total for the period, e.g. "Fri (28)". */}
                <th className="pr-2 text-left font-medium whitespace-nowrap text-slate-500">
                  {WEEKDAYS[d]} <span className="font-normal text-slate-400">({row.reduce((a, b) => a + b, 0)})</span>
                </th>
                {hours.map((h, i) => {
                  const n = row[i]
                  const level = n && max ? heatLevel(n / max) : null
                  return (
                    <td
                      key={h}
                      title={`${WEEKDAYS[d]} ${columnLabel(h)}: ${n} check-in${n === 1 ? '' : 's'}`}
                      className={`h-8 min-w-7 rounded-md text-center font-semibold tabular-nums ${level ? level.cell : 'bg-brand-50'}`}
                    >
                      {n || ''}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        {HEAT_LEVELS.map((l) => (
          <span key={l.label} className="flex items-center gap-1">
            <span className={`size-3 rounded-sm ${l.cell}`} />
            {l.label}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {peakSlot
          ? `Busiest: ${WEEKDAYS_LONG[peakSlot.d]} around ${hourLabel(peakSlot.h)} (${peakSlot.n} check-ins).`
          : 'No check-ins in this period.'}
      </p>
    </div>
  )
}

// A label, a value and a thin bar showing its share of the largest row.
export function ShareRow({
  label,
  value,
  share,
  right,
}: {
  label: ReactNode
  value: ReactNode
  share: number // 0..1
  right?: ReactNode
}) {
  return (
    <li className="py-2">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate text-slate-700">{label}</span>
        <span className="shrink-0 tabular-nums">
          <span className="font-semibold text-slate-900">{value}</span>
          {/* A fixed-width column, kept even when empty, so counts line up. */}
          {right !== undefined && <span className="ml-2 inline-block min-w-12 text-right text-slate-500">{right}</span>}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-brand-400" style={{ width: `${Math.max(2, share * 100)}%` }} />
      </div>
    </li>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-400">{children}</p>
}
