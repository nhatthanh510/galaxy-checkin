import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useKioskFlow } from '../routes/kiosk/useKioskFlow'
import { useRefreshCustomerOnFocus } from '../routes/kiosk/useRefreshCustomerOnFocus'
import { useAuth } from '../lib/auth/useAuth'
import { Calculator, type CalculatorTarget } from './Calculator'

interface KioskLayoutProps {
  children: ReactNode
  showStartOver?: boolean
  // On a screen that takes an amount: lets the calculator fill it in.
  calculatorTarget?: CalculatorTarget
}

// Shared dark kiosk shell. Provides a persistent "Start over" path so no screen
// is a dead end, and resets flow state on the way out. Steps render their own
// back arrow (BackButton) next to their title. Rewards are offered on the
// success screen (after check-in), not from this shell.
export function KioskLayout({
  children,
  showStartOver = true,
  calculatorTarget,
}: KioskLayoutProps) {
  const navigate = useNavigate()
  const { reset } = useKioskFlow()
  const { isAdmin, signOut } = useAuth()
  const [calculating, setCalculating] = useState(false)

  // Reflect external redeems (e.g. from the admin side) on the active kiosk
  // customer when the tab regains focus.
  useRefreshCustomerOnFocus()

  const startOver = () => {
    reset()
    navigate('/', { replace: true })
  }

  const onSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#0b0b12] text-white">
      <header className="px-4 py-3 sm:px-8 sm:py-5">
        {/* Logo + Calculator / Start over / Admin / Sign out. */}
        <div className="flex items-center justify-between gap-2">
          {/* Logo sits on a light chip so the dark-brown mark stays readable on
              the near-black kiosk header. */}
          <div className="shrink-0 rounded-xl bg-white px-3 py-1.5 sm:px-4 sm:py-2">
            <img src="/logo.png" alt="Galaxy Nails" className="h-6 w-auto sm:h-8" />
          </div>
          <div className="flex items-center justify-end gap-2 sm:gap-3">
            <button
              type="button"
              aria-label="Calculator"
              onClick={() => setCalculating(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm font-medium text-white/70 hover:bg-white/10 sm:px-5 sm:py-3 sm:text-base"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-5"
              >
                <rect x="5" y="3" width="14" height="18" rx="2.5" />
                <path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" />
              </svg>
              <span className="hidden sm:inline">Calculator</span>
            </button>
            {showStartOver && (
              <button
                type="button"
                onClick={startOver}
                className="shrink-0 rounded-xl bg-white/5 px-3 py-2 text-sm font-medium text-white/70 hover:bg-white/10 sm:px-5 sm:py-3 sm:text-base"
              >
                ↺ <span className="hidden sm:inline">Start over</span>
              </button>
            )}
            {isAdmin && (
              <Link
                to="/admin"
                className="shrink-0 rounded-xl bg-white/5 px-3 py-2 text-sm font-medium text-brand-200 hover:bg-white/10 sm:px-4 sm:py-3 sm:text-base"
              >
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="shrink-0 rounded-xl px-2 py-2 text-sm font-medium text-white/40 hover:text-white/70 sm:px-3 sm:py-3"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      {/* The document is locked on the kiosk (html.kiosk-lock), so a screen
          taller than the viewport scrolls here instead — without chaining. */}
      <main className="min-h-0 flex-1 flex flex-col overflow-y-auto overscroll-contain px-4 pb-10 sm:px-8">{children}</main>
      {calculating && (
        <Calculator target={calculatorTarget} onClose={() => setCalculating(false)} />
      )}
    </div>
  )
}
