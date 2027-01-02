import type { Promotion } from '../../lib/useEligiblePromotions'

interface PaymentRewardsProps {
  promotions: Promotion[]
  // The reward in use, if any.
  selected: Promotion | null
  // Pick a reward (replacing any other — one per visit), or null to remove it.
  onSelect: (promo: Promotion | null) => void
}

// The rewards a customer can use on this payment: one compact row each, above
// the amount. Tapping only picks the reward and takes it off the price; points
// are spent with the check-in, so there is no "are you sure?" here.
export function PaymentRewards({ promotions, selected, onSelect }: PaymentRewardsProps) {
  if (promotions.length === 0) return null
  return (
    <ul aria-label="Your rewards" className="mb-4 space-y-2">
      {promotions.map((promo) => {
        const active = selected?.id === promo.id
        return (
          <li
            key={promo.id}
            className={
              'flex items-center justify-between gap-3 rounded-2xl border px-4 py-2 ' +
              (active ? 'border-brand-300 bg-brand-500/15' : 'border-white/10 bg-white/5')
            }
          >
            <div className="min-w-0">
              <p className="text-xl font-black text-brand-300">{promo.highlight}</p>
              <p className="truncate text-sm text-white/60">
                {promo.title} · {promo.detail}
              </p>
            </div>
            <button
              type="button"
              aria-pressed={active}
              aria-label={`${active ? 'Remove' : promo.actionLabel} ${promo.highlight}`}
              onClick={() => onSelect(active ? null : promo)}
              className={
                'min-h-12 shrink-0 touch-manipulation select-none rounded-xl px-5 text-base font-bold active:scale-[0.98] ' +
                (active
                  ? 'border-2 border-white/20 text-white/80 hover:border-white/40'
                  : 'bg-brand-500 text-white hover:bg-brand-400')
              }
            >
              {active ? '✓ Using · Remove' : promo.actionLabel}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
