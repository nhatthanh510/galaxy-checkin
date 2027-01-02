import type { MouseEvent, PointerEvent, ReactNode } from 'react'

interface KeypadProps {
  onDigit: (digit: string) => void
  onDelete: () => void
  onClear: () => void
}

// On-screen numeric keypad. Bottom row: Clear (C) · 0 · Delete (⌫). Big targets.
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

// Big touch targets on tablet (sm+). On phones the buttons/text shrink so the
// whole keypad + NEXT fit without scrolling, and on a short-height desktop
// (14" laptop) they shrink too. Tablet size is the sm: baseline.
// touch-none: a finger that drifts on a key never starts a scroll or a zoom.
const keyClass =
  'h-16 touch-none select-none rounded-2xl bg-white/5 text-2xl font-semibold text-white ' +
  'hover:bg-white/10 active:scale-[0.97] transition sm:h-20 sm:text-3xl short-desktop:h-16'

interface KeyProps {
  onPress: () => void
  className?: string
  'aria-label'?: string
  children: ReactNode
}

// One key. It acts on pointer DOWN, not on click: a click only fires after the
// finger lifts without having moved, and iOS drops it altogether when a second
// finger lands first — so fast (two-thumb) typing on the tablet lost digits.
// The click handler stays for keyboard / assistive activation, which sends a
// click with no pointer press before it (detail 0).
export function Key({ onPress, className = '', children, ...rest }: KeyProps) {
  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    onPress()
  }
  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) onPress()
  }
  return (
    <button
      type="button"
      className={`${keyClass} ${className}`}
      onPointerDown={onPointerDown}
      onClick={onClick}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Keypad({ onDigit, onDelete, onClear }: KeypadProps) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:gap-4 short-desktop:gap-3">
      {KEYS.map((k) => (
        <Key key={k} onPress={() => onDigit(k)}>
          {k}
        </Key>
      ))}
      <Key onPress={onClear} className="text-lg text-white/70 sm:text-2xl" aria-label="Clear all">
        Clear
      </Key>
      <Key onPress={() => onDigit('0')}>0</Key>
      <Key onPress={onDelete} className="text-xl sm:text-2xl" aria-label="Delete">
        ⌫
      </Key>
    </div>
  )
}
