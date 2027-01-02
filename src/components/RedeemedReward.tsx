import type { Promotion } from '../lib/useEligiblePromotions'

// The reward used on this visit, below the points card on the success screen:
// names it for the front desk.
export function RedeemedReward({ promo }: { promo: Promotion }) {
  return (
    <div className="mt-6 w-full max-w-md space-y-3">
      <p className="text-lg font-semibold text-brand-200">🎁 Reward redeemed</p>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-left">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-semibold text-white">{promo.title}</p>
            {promo.tierNote && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  promo.tierNoteClass ?? 'bg-white/10 text-white/60'
                }`}
              >
                {promo.tierNote}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-2xl font-black text-brand-300">{promo.highlight}</p>
          <p className="mt-0.5 text-sm text-white/60">Show this screen at the front desk</p>
        </div>
        <span className="shrink-0 text-base font-bold text-brand-200">✓ Redeemed</span>
      </div>
      <p className="text-sm text-white/50">Just one reward per visit — enjoy!</p>
    </div>
  )
}
