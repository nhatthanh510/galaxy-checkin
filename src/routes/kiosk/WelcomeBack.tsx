import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { KioskLayout } from '../../components/KioskLayout'
import { NextButton } from '../../components/NextButton'
import { useTodayStatus } from '../../lib/queries'
import { useEligiblePromotions } from '../../lib/useEligiblePromotions'
import { maskPhone } from '../../lib/phone'
import { greetingName } from '../../lib/name'
import { PointsProgressCard } from './PointsProgressCard'
import { useKioskFlow } from './useKioskFlow'

// A customer who already checked in today and typed their number again (usually
// at the front desk): not a dead end. They see their points, how close the next
// reward is, and any reward they could still use. It can't be redeemed here: the
// visit is already paid, so using one means giving money back, which an admin
// records against the check-in. No second check-in happens here.
// Stays until Done; the kiosk-wide idle timeout (with "Still there?") clears it
// if it's left.
export function WelcomeBack() {
  const navigate = useNavigate()
  const flow = useKioskFlow()
  const customer = flow.customer
  const status = useTodayStatus(customer?.id ?? null)

  // Against the current balance. Hidden once a reward was used today, and until
  // the status says so, so one already taken never flashes up.
  const eligible = useEligiblePromotions(customer)
  const promotions = status.data && !status.data.rewardUsedToday ? eligible : []
  // A points reward keeps; a birthday / standing offer may not.
  const canSave = promotions.every((p) => p.pointsCost > 0)

  // Entered without a customer (e.g. a reload): back to the start.
  useEffect(() => {
    if (!customer) navigate('/', { replace: true })
  }, [customer, navigate])
  if (!customer) return null

  const done = () => {
    flow.reset()
    navigate('/', { replace: true })
  }

  const time = status.data?.checkedInAt
    ? new Date(status.data.checkedInAt)
        .toLocaleTimeString(undefined, {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
        .toLowerCase()
    : null
  const firstName = greetingName(customer.name)

  return (
    <KioskLayout>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto px-8 py-6 text-center text-white *:shrink-0">
        {/* Masked number, so a mistyped number shows up as "not my account"
            without showing the whole number on a shared screen. */}
        <p className="text-lg font-medium tracking-widest text-white/50 tabular-nums">
          {maskPhone(customer.phone)}
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-wide">Welcome back, {firstName}!</h1>
        {/* Not an error: they're simply checked in already — a highlighted
            status line, not a warning. */}
        {/* Muted sage, text and check alike (not the New badge's emerald). */}
        <p className="mt-4 inline-flex items-center gap-2 text-xl font-semibold text-[#9cc5ad]">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          {time ? `Checked in today at ${time}` : 'Checked in for today'}
        </p>
        <PointsProgressCard
          customer={customer}
          redeemToday="used"
          rewardsBelow={promotions.length > 0}
        />

        {promotions.length > 0 && (
          <div className="mt-6 w-full max-w-md rounded-2xl border border-white/10 bg-white/5 px-5 py-4">
            <p className="text-2xl font-black text-brand-300">
              🎁 You have {promotions.map((p) => p.highlight).join(' or ')}
            </p>
            <p className="mt-1 text-lg text-white/70">
              {canSave
                ? 'Ask our staff to use it today, or save it for your next visit.'
                : 'Ask our staff to use it today.'}
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-col items-center gap-3">
          <NextButton onClick={done} className="min-w-64">
            Done
          </NextButton>
          <button
            type="button"
            onClick={done}
            className="min-h-12 px-4 text-lg text-white/60 underline-offset-4 hover:text-white hover:underline"
          >
            Not you? <span className="font-semibold text-white/80">Start over</span>
          </button>
        </div>
      </div>
    </KioskLayout>
  )
}
