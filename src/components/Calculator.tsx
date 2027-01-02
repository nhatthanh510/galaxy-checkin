import { useEffect, useRef, useState } from 'react'
import { formatMoneyCents } from '../lib/money'
import {
  CALC_START,
  formatExpr,
  pressKey,
  type CalcKey,
} from '../lib/calculator'
import { Key } from './Keypad'

// Left alone this long, it closes: the empty phone screen has no idle timer of
// its own, and the next customer should not find someone else's sums.
const IDLE_MS = 120_000

// Where the result can go on the current screen, if anywhere.
export interface CalculatorTarget {
  label: string // "price", "cash amount"
  maxCents: number
  onUse: (cents: number) => void
}

const KEYS: CalcKey[] = [
  '⌫', 'C', '%', '÷',
  '7', '8', '9', '×',
  '4', '5', '6', '−',
  '1', '2', '3', '+',
  '0', '.', '=',
]

const NAMES: Partial<Record<CalcKey, string>> = {
  C: 'Clear',
  '⌫': 'Delete',
  '%': 'Percent',
  '÷': 'Divide',
  '×': 'Times',
  '−': 'Minus',
  '+': 'Plus',
  '=': 'Equals',
  '.': 'Point',
}

// The same keys on a physical keyboard.
const KEYBOARD: Record<string, CalcKey> = {
  Enter: '=',
  Backspace: '⌫',
  Delete: 'C',
  '-': '−',
  '*': '×',
  '/': '÷',
  ',': '.',
}

const keyColour = (key: CalcKey) =>
  key === '='
    ? 'bg-brand-600! hover:bg-brand-500!'
    : /[÷×−+]/.test(key)
      ? 'bg-brand-900! text-brand-200! hover:bg-brand-800!'
      : /[C⌫%]/.test(key)
        ? 'text-white/60!'
        : ''

// A simple calculator over the kiosk, so staff can add up prices without leaving
// it. On the payment screen the result can be put straight in as the amount.
export function Calculator({
  target,
  onClose,
}: {
  target?: CalculatorTarget
  onClose: () => void
}) {
  const [state, setState] = useState(CALC_START)
  const press = (key: CalcKey) => setState((s) => pressKey(s, key))

  const card = useRef<HTMLDivElement>(null)
  useEffect(() => card.current?.focus(), [])

  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const timer = setTimeout(() => close.current(), IDLE_MS)
    return () => clearTimeout(timer)
  }, [state])

  // Like a phone's calculator: the sum is big while it is typed, then "=" moves it
  // up small and shows the answer. No running total.
  const shown = state.solved !== null && state.expr === '' ? 'Error' : formatExpr(state.expr) || '0'
  // Only a finished number can be used: an answer, or one typed on its own.
  const cents = /^\d+\.?\d*$/.test(state.expr) ? Math.round(parseFloat(state.expr) * 100) : 0

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div
        ref={card}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Calculator"
        // preventDefault also tells the screen behind not to type the same keys
        // (its listener skips handled ones); the idle timer still hears them.
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || e.key === ' ') return
          e.preventDefault()
          if (e.key === 'Escape') onClose()
          else if (KEYBOARD[e.key]) press(KEYBOARD[e.key])
          else if (/^[\d.+%=]$/.test(e.key)) press(e.key as CalcKey)
        }}
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#16161f] p-4 text-white outline-none sm:p-5"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 text-right tabular-nums">
            {/* Right-aligned and clipped on the left: the end is what's being typed. */}
            <p
              aria-label="Sum"
              className="flex h-8 justify-end overflow-hidden whitespace-nowrap text-2xl text-white/50"
            >
              {state.solved}
            </p>
            <p
              aria-label="Result"
              aria-live="polite"
              className={
                'flex h-16 items-center justify-end overflow-hidden whitespace-nowrap font-bold tracking-tight ' +
                (shown.length > 12 ? 'text-3xl sm:text-4xl' : 'text-5xl sm:text-6xl')
              }
            >
              {shown}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close calculator"
            onClick={onClose}
            className="order-first flex size-12 shrink-0 touch-manipulation items-center justify-center rounded-full bg-white/5 text-xl text-white/60 hover:bg-white/10 hover:text-white active:scale-95"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2.5 sm:gap-3">
          {KEYS.map((key) => (
            <Key
              key={key}
              onPress={() => press(key)}
              aria-label={NAMES[key]}
              // As tall as the screen allows, so it fits a landscape iPad unscrolled.
              className={`h-[clamp(3.25rem,10.5vh,6rem)]! text-3xl! ${keyColour(key)} ${key === '0' ? 'col-span-2' : ''}`}
            >
              {key}
            </Key>
          ))}
        </div>

        {target && (
          <button
            type="button"
            disabled={cents === 0 || cents > target.maxCents}
            onClick={() => {
              target.onUse(cents)
              onClose()
            }}
            className="mt-3 min-h-14 w-full touch-manipulation select-none rounded-2xl border-2 border-brand-300/70 px-4 text-xl font-bold tabular-nums text-brand-200 hover:bg-white/5 active:scale-[0.98] disabled:pointer-events-none disabled:border-white/10 disabled:text-white/30"
          >
            Use {cents > 0 && `${formatMoneyCents(cents)} `}as the {target.label}
          </button>
        )}
      </div>
    </div>
  )
}
