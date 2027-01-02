import { useEffect, useRef } from 'react'
import { formatMoneyCents } from '../../lib/money'
import { METHOD_LABEL } from '../../lib/payment'
import { amountAfterReward } from '../../lib/reward'
import type { Promotion } from '../../lib/useEligiblePromotions'
import type { PaymentMethod } from '../../types'

interface RewardPromptProps {
  // Cash, card, or about to be split between them.
  how: PaymentMethod | 'split'
  priceCents: number
  promotions: Promotion[]
  // Finish with this reward, or with none (null).
  onChoose: (promo: Promotion | null) => void
  onBack: () => void
}

// Asked after Cash, Card or Split is tapped, and only of a customer who has a
// reward: use one today? Each choice shows what there is to pay. It is the last
// tap of the step, except in a split.
// Below the idle prompt (z-50), which must be able to cover it.
export function RewardPrompt({ how, priceCents, promotions, onChoose, onBack }: RewardPromptProps) {
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => card.current?.focus(), [])

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 sm:p-6">
      {/* tap-guard: a double tap on Cash / Card must not land on a reward. */}
      <div
        ref={card}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reward-prompt-title"
        className="tap-guard relative flex max-h-full w-full max-w-lg flex-col rounded-3xl border border-white/10 bg-[#16161f] p-5 text-white shadow-2xl outline-none sm:p-7"
      >
        <button
          type="button"
          aria-label="Back"
          onClick={onBack}
          className="absolute right-4 top-4 flex size-12 touch-manipulation items-center justify-center rounded-full bg-white/5 text-white/60 hover:bg-white/10 hover:text-white active:scale-95"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            className="size-5"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <h2
          id="reward-prompt-title"
          className="px-12 pt-1 text-center text-2xl font-black sm:text-3xl"
        >
          Use a reward today?
        </h2>
        <p className="mt-1.5 text-center text-lg tabular-nums text-white/60">
          {formatMoneyCents(priceCents)}
          {how === 'split' ? ', split' : ` by ${METHOD_LABEL[how].toLowerCase()}`}
        </p>

        <ul className="scrollbar-slim mt-6 min-h-0 space-y-3 overflow-y-auto overscroll-contain">
          {promotions.map((promo) => {
            const due = amountAfterReward(priceCents, promo.rewardType, promo.rewardValue)
            const pay = due > 0 ? `Pay ${formatMoneyCents(due)}` : 'Nothing to pay'
            return (
              <li key={promo.id}>
                {/* The kiosk's reward card (see RedeemedReward), with gold kept for
                    the one number that matters: what they pay with this reward. */}
                <button
                  type="button"
                  aria-label={`${promo.actionLabel} ${promo.highlight} (${promo.title}): ${pay}`}
                  onClick={() => onChoose(promo)}
                  className="flex w-full touch-manipulation select-none items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-left transition hover:border-brand-300/60 hover:bg-white/10 active:scale-[0.98]"
                >
                  <span className="min-w-0">
                    <span className="block text-xl font-bold text-white sm:text-2xl">
                      {promo.highlight}
                    </span>
                    <span className="mt-0.5 block truncate text-base text-white/60">
                      {promo.pointsCost > 0 ? `${promo.pointsCost} points` : promo.title}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block text-base font-medium text-white/50 line-through">
                      {formatMoneyCents(priceCents)}
                    </span>
                    <span className="block text-3xl font-black leading-none tracking-tight text-brand-300 sm:text-4xl">
                      {formatMoneyCents(due)}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <button
          type="button"
          onClick={() => onChoose(null)}
          className="mt-5 min-h-16 w-full shrink-0 touch-manipulation select-none rounded-2xl bg-white/10 px-4 text-xl font-bold tabular-nums text-white/90 hover:bg-white/15 hover:text-white active:scale-[0.98]"
        >
          No thanks, pay {formatMoneyCents(priceCents)}
        </button>
      </div>
    </div>
  )
}
