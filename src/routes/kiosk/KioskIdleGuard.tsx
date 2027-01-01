import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useKioskFlow } from './useKioskFlow'

// Seconds without a tap or key press before "Still there?" appears.
const IDLE_SECONDS = 120
// How long "Still there?" then counts down before the kiosk starts over, so the
// reset comes IDLE_SECONDS + WARNING_SECONDS after the last touch.
const WARNING_SECONDS = 15
// Screens the idle timeout leaves alone (admin-only branch setup).
const EXEMPT_PATHS = new Set(['/kiosk/setup'])

// The kiosk's one idle timeout, for every step: after IDLE_SECONDS untouched a
// "Still there?" prompt counts down WARNING_SECONDS, then the kiosk clears the
// customer and returns to the phone screen, so a walk-away never leaves
// someone's name or points up for the next person, and a customer holding the
// tablet (or waiting for staff) isn't sent back without warning. Any tap or key press restarts the
// wait. No screen has a countdown of its own. At rest (empty phone screen)
// nothing runs.
export function KioskIdleGuard() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const flow = useKioskFlow()
  const { reset: resetFlow } = flow
  // Seconds left on the warning while it shows, else null.
  const [warningLeft, setWarningLeft] = useState<number | null>(null)
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const reset = useCallback(() => {
    setWarningLeft(null)
    resetFlow()
    navigate('/', { replace: true })
  }, [resetFlow, navigate])

  const atRest = (pathname === '/' && flow.phone === '') || EXEMPT_PATHS.has(pathname)
  const warningShown = warningLeft !== null

  // Arm the idle wait, re-arming on every tap / key. While the warning shows,
  // only its buttons close it, so a stray touch can't hide it.
  useEffect(() => {
    if (atRest || warningShown) return
    const arm = () => {
      clearTimeout(idleTimer.current)
      idleTimer.current = setTimeout(
        () => setWarningLeft(WARNING_SECONDS),
        IDLE_SECONDS * 1000,
      )
    }
    arm()
    window.addEventListener('pointerdown', arm)
    window.addEventListener('keydown', arm)
    return () => {
      clearTimeout(idleTimer.current)
      window.removeEventListener('pointerdown', arm)
      window.removeEventListener('keydown', arm)
    }
  }, [atRest, warningShown, pathname])

  // The warning's countdown, a second at a time, then the reset.
  useEffect(() => {
    if (warningLeft === null) return
    const t = setTimeout(
      () => (warningLeft <= 1 ? reset() : setWarningLeft(warningLeft - 1)),
      1000,
    )
    return () => clearTimeout(t)
  }, [warningLeft, reset])

  if (warningLeft === null) return null

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="still-there-title"
      aria-describedby="still-there-text"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
    >
      {/* Covers the screen so a passer-by sees no more of the customer's details. */}
      <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-3xl border border-white/10 bg-[#16161f] p-8 text-center text-white">
        <span
          role="timer"
          aria-label={`${warningLeft} ${warningLeft === 1 ? 'second' : 'seconds'} left`}
          className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-brand-400 text-5xl font-black tabular-nums"
        >
          {warningLeft}
        </span>
        <h2 id="still-there-title" className="text-4xl font-black">
          Still there?
        </h2>
        <p id="still-there-text" className="text-lg text-white/60">
          Tap “I'm still here” to keep going.
        </p>
        <div className="flex w-full gap-3">
          <button
            type="button"
            onClick={reset}
            className="min-h-16 flex-1 rounded-2xl border-2 border-white/15 px-6 text-xl font-bold text-white/80"
          >
            Start over
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => setWarningLeft(null)}
            className="min-h-16 flex-1 rounded-2xl bg-brand-600 px-6 text-xl font-bold text-white hover:bg-brand-500"
          >
            I'm still here
          </button>
        </div>
      </div>
    </div>
  )
}
