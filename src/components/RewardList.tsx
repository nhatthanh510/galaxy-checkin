import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import type { Promotion } from '../lib/useEligiblePromotions'

interface RewardListProps {
  // Rewards the customer can take right now (empty once one is taken).
  promotions: Promotion[]
  // The reward taken on this screen, if any — kept on screen so the front desk
  // can see exactly which discount to apply.
  redeemed: Promotion | null
  // Program id being redeemed right now, else null.
  actingId: string | null
  error: Error | null
  onAct: (promo: Promotion) => void
}

// The kiosk's redeemable rewards, below the points card: one row per reward
// with its Redeem button (plus a "🎁 Pick one reward" heading when there are
// several) — the same row style either way. After a redeem the list becomes a
// single "✓ Redeemed" row naming the reward taken. Shared by the success screen
// and the "welcome back" screen.
export function RewardList({ promotions, redeemed, actingId, error, onAct }: RewardListProps) {
  // The reward waiting for "Yes, redeem" — redeeming spends points and can't be
  // undone at the kiosk, so a stray tap must not do it.
  const [confirming, setConfirming] = useState<Promotion | null>(null)
  if (!redeemed && promotions.length === 0) return null
  const busy = actingId != null
  const rows = redeemed ? [redeemed] : promotions

  return (
    <div className="mt-6 w-full max-w-md space-y-3">
      {/* "Pick one" only when there is a choice; a single reward's row speaks
          for itself. */}
      {(redeemed || rows.length > 1) && (
        <p className="text-lg font-semibold text-brand-200">
          🎁 {redeemed ? 'Reward redeemed' : 'Pick one reward'}
        </p>
      )}
      {rows.map((promo) => (
        <div
          key={promo.id}
          className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-left"
        >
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
            {promo.highlight && (
              <p className="mt-0.5 text-2xl font-black text-brand-300">{promo.highlight}</p>
            )}
            <p className="mt-0.5 text-sm text-white/60">
              {redeemed ? 'Show this screen at the front desk' : promo.detail}
            </p>
          </div>
          {redeemed ? (
            // Not a button any more: a status, so it reads as done.
            <span className="shrink-0 text-base font-bold text-brand-200">✓ Redeemed</span>
          ) : (
            <Popover.Root
              open={confirming?.id === promo.id}
              onOpenChange={(open) => setConfirming(open ? promo : null)}
            >
              <Popover.Trigger asChild>
                <button
                  type="button"
                  disabled={busy}
                  className="shrink-0 rounded-xl bg-brand-500 px-6 py-3 text-base font-bold text-white hover:bg-brand-400 disabled:opacity-50"
                >
                  {actingId === promo.programId ? '…' : promo.actionLabel}
                </button>
              </Popover.Trigger>
              <RedeemPopover
                promo={promo}
                onCancel={() => setConfirming(null)}
                onConfirm={() => {
                  setConfirming(null)
                  onAct(promo)
                }}
              />
            </Popover.Root>
          )}
        </div>
      ))}
      {redeemed && <p className="text-sm text-white/50">Just one reward per visit — enjoy!</p>}
      {error && <p className="text-sm text-red-300">{error.message}</p>}
    </div>
  )
}

// The "are you sure?" step, as a Radix popover on the Redeem button it belongs
// to (not a full-screen modal). Just the question and two buttons: the row it
// opens from already shows the reward and its cost. A warm light card, so it
// clearly sits on top of the dark kiosk screen.
//
// Radix handles the rest: it opens below the button and flips above near the
// bottom of the screen (or slides sideways at an edge), and a tap outside or
// Escape closes it. z-40 keeps it under the kiosk's "Still there?" prompt (z-50).
function RedeemPopover({
  promo,
  onCancel,
  onConfirm,
}: {
  promo: Promotion
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Popover.Portal>
      <Popover.Content
        side="bottom"
        align="end"
        sideOffset={10}
        collisionPadding={12}
        aria-label={`${promo.actionLabel} ${promo.highlight ?? promo.title}`}
        className="z-40 w-48 origin-(--radix-popover-content-transform-origin) rounded-xl bg-brand-50 p-3 text-left text-stone-900 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.85)] ring-1 ring-black/5 transition duration-150 ease-out starting:scale-95 starting:opacity-0"
      >
        <p className="text-base font-bold text-stone-900">
          {promo.actionLabel} {promo.highlight ?? promo.title}?
        </p>
        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 flex-1 rounded-lg text-sm font-semibold text-stone-600 hover:bg-stone-900/5 active:bg-stone-900/10"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-10 flex-[1.4] rounded-lg bg-brand-600 text-sm font-bold text-white shadow-sm hover:bg-brand-700 active:bg-brand-800"
          >
            {promo.actionLabel}
          </button>
        </div>
        <Popover.Arrow width={14} height={7} className="fill-brand-50" />
      </Popover.Content>
    </Popover.Portal>
  )
}
