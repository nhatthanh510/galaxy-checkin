import { useActiveLoyaltyPrograms } from '../../lib/queries'
import { formatReward } from '../../lib/reward'
import { tierBadgeKiosk } from '../../lib/tier'
import type { Customer, LoyaltyProgram } from '../../types'

// Can the customer take a reward on this screen? One reward per visit:
//   'available' — not taken today
//   'used'      — already taken today (here, earlier, or by staff)
export type RedeemToday = 'available' | 'used'

interface PointsProgressCardProps {
  customer: Customer
  redeemToday: RedeemToday
  // The reward list is showing below the card (rewards to pick, or the one just
  // redeemed). Then the card stays quiet and lets the list lead.
  rewardsBelow: boolean
}

// The kiosk's points card: the balance, a bar to the top reward, and ONE
// message, so nothing competes for attention:
//   reward list below → just the quiet "7 more visits to 20% off"
//   used today        → "$10 off saved for your next visit" (gold)
//   nothing reached   → "5 more visits to $10 off" (white)
// The reward itself is shown under the card, not here.
//
// Colour roles (keep them this way): gold = something you have / can use,
// white = the balance and the main fact, grey = what's next. Green is only the
// "Checked in" status outside the card.
//
// Wording says "visits", not points: every check-in earns exactly 1 point
// (create_checkin), and customers count visits. If that rule ever changes,
// switch this copy back to points.
export function PointsProgressCard({ customer, redeemToday, rewardsBelow }: PointsProgressCardProps) {
  const { data: programs } = useActiveLoyaltyPrograms()
  const balance = customer.pointsBalance

  // Points rewards, cheapest first.
  const steps = (programs ?? [])
    .filter((p) => p.triggerType === 'points' && p.pointsPerReward > 0)
    .sort((a, b) => a.pointsPerReward - b.pointsPerReward)
  const reached = steps.filter((p) => p.pointsPerReward <= balance)
  const best = reached[reached.length - 1] // best points reward they have enough for
  const next = steps.find((p) => p.pointsPerReward > balance) // next one to work towards
  const top = steps[steps.length - 1]?.pointsPerReward ?? 0

  const reward = (p: LoyaltyProgram) => formatReward(p.rewardType, p.rewardValue)
  const visitsTo = (p: LoyaltyProgram) => {
    const n = p.pointsPerReward - balance
    return `${n} more ${n === 1 ? 'visit' : 'visits'} to ${reward(p)}`
  }
  // Only used by the bar, which needs at least one reward (so top > 0).
  const pctOf = (points: number) => Math.min(100, (points / top) * 100)

  // Tier badge only for an earned standing: "New member" next to "Welcome back"
  // reads as a contradiction, so the New tier shows nothing.
  const badge = customer.tier !== 'new' ? tierBadgeKiosk(customer.tier) : null

  // The main message, then at most one quiet line for what's next.
  const saved = !rewardsBelow && redeemToday === 'used' && best ? best : null
  const nextIsMain = !rewardsBelow && !saved
  const quiet = next && !nextIsMain ? visitsTo(next) : null

  return (
    <div className="mt-8 w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] px-8 py-6">
      {badge && (
        <div className="mb-3 flex justify-center">
          <span className={`rounded-full px-4 py-1.5 text-lg font-bold ${badge.className}`}>
            {badge.label} member
          </span>
        </div>
      )}

      {/* The balance — white. */}
      <div className="flex items-baseline justify-center gap-2 text-white">
        <span className="text-6xl font-black tabular-nums">{balance}</span>
        <span className="text-2xl font-semibold text-white/70">
          {balance === 1 ? 'point' : 'points'}
        </span>
      </div>

      {/* Bar to the top reward; a mark per reward, gold once reached. */}
      {steps.length > 0 && (
        <div className="mt-5">
          <div
            className="relative h-3 w-full overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={top}
            aria-valuenow={Math.min(balance, top)}
            aria-valuetext={`${balance} of ${top} points`}
          >
            <div className="h-full rounded-full bg-brand-300" style={{ width: `${pctOf(balance)}%` }} />
            {steps.slice(0, -1).map((p) => (
              <span
                key={p.id}
                className="absolute top-0 h-full w-0.5 -translate-x-1/2 bg-[#0b0b12]"
                style={{ left: `${pctOf(p.pointsPerReward)}%` }}
              />
            ))}
          </div>
          <div className="relative mt-1.5 h-5 text-sm">
            {steps.map((p, i) => {
              const last = i === steps.length - 1
              const hit = p.pointsPerReward <= balance
              return (
                <span
                  key={p.id}
                  className={`absolute whitespace-nowrap ${
                    last ? 'right-0' : '-translate-x-1/2'
                  } ${hit ? 'font-semibold text-brand-300' : 'text-white/50'}`}
                  style={last ? undefined : { left: `${pctOf(p.pointsPerReward)}%` }}
                >
                  {hit ? '✓ ' : ''}
                  {reward(p)}
                </span>
              )
            })}
          </div>
        </div>
      )}

      {/* The one main message (nothing when the list below leads and there's
          no next reward to mention). */}
      {(saved || (nextIsMain && next) || quiet) && (
      <div className="mt-5">
        {saved ? (
          <p className="text-2xl font-bold text-brand-300">
            {reward(saved)} saved for your next visit
          </p>
        ) : nextIsMain && next ? (
          <p className="text-2xl font-bold text-white">{visitsTo(next)}</p>
        ) : null}

        {quiet && <p className={`${saved ? 'mt-3' : ''} text-lg text-white/60`}>{quiet}</p>}
      </div>
      )}
    </div>
  )
}
