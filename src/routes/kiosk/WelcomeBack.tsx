import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { KioskLayout } from '../../components/KioskLayout'
import { NextButton } from '../../components/NextButton'
import { useTodayStatus } from '../../lib/queries'
import { useEligiblePromotions } from '../../lib/useEligiblePromotions'
import { maskPhone } from '../../lib/phone'
import { greetingName } from '../../lib/name'
import { PointsProgressCard } from './PointsProgressCard'
import { RewardList } from '../../components/RewardList'
import { useKioskFlow } from './useKioskFlow'
import { useRewardRedeem } from './useRewardRedeem'

// A customer who already checked in today and typed their number again (usually
// at the front desk, to pay): not a dead end. They see their points, how close
// the next reward is, and any reward they can still take (inside the points
// card) — one reward per visit, so if they already took one today they're told so. No second check-in happens here.
// Stays until Done; the kiosk-wide idle timeout (with "Still there?") clears it
// if it's left.
export function WelcomeBack() {
  const navigate = useNavigate()
  const flow = useKioskFlow()
  const customer = flow.customer
  const status = useTodayStatus(customer?.id ?? null)
  const { onAct, actingId, redeemed, redeemedAny, error } = useRewardRedeem(
    customer,
    flow.setCustomer,
  )

  // Offered against the current balance. Hidden once a reward was used today
  // (here or earlier — on the success screen or by staff in the admin).
  const eligible = useEligiblePromotions(customer)
  // Rewards wait for the status, so one already taken today never flashes up.
  const rewardUsedEarlier = status.data?.rewardUsedToday === true && !redeemedAny
  const promotions = status.data && !rewardUsedEarlier ? eligible : []
  // Once one is taken here, nothing else is offered (one reward per visit).
  const offered = redeemedAny ? [] : promotions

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
    ? new Date(status.data.checkedInAt).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).toLowerCase()
    : null
  const canRedeem = promotions.length > 0 && !redeemedAny
  const firstName = greetingName(customer.name)

  return (
    <KioskLayout>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto px-8 py-6 text-center text-white *:shrink-0">
        {/* Masked number, so a mistyped number shows up as "not my account"
            without showing the whole number on a shared screen. */}
        <p className="text-lg font-medium tracking-widest text-white/50 tabular-nums">
          {maskPhone(customer.phone)}
        </p>
        <h1 className="mt-2 text-4xl font-black tracking-wide">
          {redeemedAny ? 'Reward redeemed — enjoy!' : `Welcome back, ${firstName}!`}
        </h1>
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
          // 'available' only once the status says no reward was taken today.
          redeemToday={status.data && !rewardUsedEarlier && !redeemedAny ? 'available' : 'used'}
          rewardsBelow={redeemed != null || offered.length > 0}
        />

        {/* Rewards still on offer today (one per visit); after a redeem, the
            one taken — its row says to show this screen at the front desk. */}
        <RewardList
          promotions={offered}
          redeemed={redeemed}
          actingId={actingId}
          error={error}
          onAct={(promo) => void onAct(promo)}
        />

        <div className="mt-8 flex flex-col items-center gap-3">
          <NextButton
            variant={canRedeem ? 'ghost' : 'primary'}
            onClick={done}
            disabled={actingId != null}
            className="min-w-64"
          >
            {canRedeem ? "No thanks, I'm done" : 'Done'}
          </NextButton>
          <button
            type="button"
            onClick={done}
            disabled={actingId != null}
            className="min-h-12 px-4 text-lg text-white/60 underline-offset-4 hover:text-white hover:underline"
          >
            Not you? <span className="font-semibold text-white/80">Start over</span>
          </button>
        </div>
      </div>
    </KioskLayout>
  )
}
