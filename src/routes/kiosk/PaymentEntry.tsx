import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Keypad } from '../../components/Keypad'
import { NextButton } from '../../components/NextButton'
import { KioskLayout } from '../../components/KioskLayout'
import { BackButton } from '../../components/BackButton'
import { PaymentMethodIcon } from '../../components/PaymentMethodIcon'
import { formatMoneyCents, MAX_PAYMENT_CENTS } from '../../lib/money'
import { METHOD_LABEL } from '../../lib/payment'
import { amountAfterReward, formatReward } from '../../lib/reward'
import { useEligiblePromotions, type Promotion } from '../../lib/useEligiblePromotions'
import type { PaymentMethod } from '../../types'
import { useKioskFlow } from './useKioskFlow'
import { useConfirmUnload } from './useConfirmUnload'
import { PaymentRewards } from './PaymentRewards'
import { previewCustomer } from './previewCustomer'

// A split rarely needs more than two entries (part cash, part card); the cap
// just stops the list growing without end on a tablet left alone.
const MAX_ENTRIES = 4

// Step 4: payment (required — there is no skip). Works like a till: type the
// amount, then tap Cash or Card. That tap records it and moves on; there is no
// separate NEXT. Until an amount is typed the tiles are flat grey; then they
// take their colour and the line above them asks "How did you pay?", so it's
// clear the screen is waiting for that tap.
//
// Paying part cash and part card is the rare case, so it sits behind a small
// link: there each tap adds an entry to a list and NEXT finishes.
//
// Rewards are offered here, before the money is recorded, so the amount saved is
// the discounted one. The keypad always types the full price; the reward comes
// off it (to a whole dollar) whether it was picked before or after typing. A
// split with a reward divides that fixed amount to pay: each part comes off
// what's left, and a tile tapped with nothing typed takes the rest.
//
// The amounts stay in the flow and are saved with the check-in on the success
// screen. Nothing about the day's takings is shown here — totals are admin-only.
export function PaymentEntry() {
  const navigate = useNavigate()
  const flow = useKioskFlow()
  // Split mode: the part being typed, in cents. (Outside split mode the keypad
  // edits flow.priceCents.) Keys fill an amount from the right like a cash
  // register (4, 5, 5, 0 -> $45.50), so the keypad needs no decimal key.
  const [partCents, setPartCents] = useState(0)
  // Split mode. Starts on if entries are already there (came back to this step).
  const [split, setSplit] = useState(flow.payments.length > 0)

  const promotions = useEligiblePromotions(flow.phone ? previewCustomer(flow) : null)
  // Looked up again rather than trusted, in case it stopped being on offer.
  const reward = promotions.find((p) => p.id === flow.reward?.id) ?? null

  // Kiosk guard: only valid mid-flow (see ServiceSelection) — a refresh or a
  // deep link has no phone in memory, so go back to the start.
  useEffect(() => {
    if (!flow.phone) navigate('/', { replace: true })
  }, [flow.phone, navigate])

  useConfirmUnload(Boolean(flow.phone))

  const price = flow.priceCents
  const toPay = reward ? amountAfterReward(price, reward.rewardType, reward.rewardValue) : price
  const total = flow.payments.reduce((sum, p) => sum + p.amountCents, 0)
  const hasEntries = flow.payments.length > 0
  // Splitting a discounted price: the parts must add up to exactly toPay.
  const fixedSplit = split && reward != null
  const left = Math.max(0, toPay - total)
  // The last part allowed has to be the rest, or the split could never finish.
  const lastPart = fixedSplit && flow.payments.length === MAX_ENTRIES - 1

  const maxTyped = !fixedSplit ? MAX_PAYMENT_CENTS : lastPart ? 0 : left
  const setTyped = split ? setPartCents : flow.setPriceCents
  // Updater form, so two key presses handled before a re-render both count.
  const onDigit = (d: string) =>
    setTyped((current) => {
      const next = current * 10 + Number(d)
      return next > maxTyped ? current : next
    })
  const onDelete = () => setTyped((current) => Math.floor(current / 10))
  const onClear = () => setTyped(0)

  // The big number, which is also what a tap on Cash / Card records.
  const amount = !split ? toPay : partCents > 0 || !fixedSplit ? partCents : left
  const full = split && flow.payments.length >= MAX_ENTRIES
  const canPay = amount > 0 && !full
  // The reward covers the whole price: no Cash / Card to ask for.
  const nothingToPay = !split && reward != null && price > 0 && toPay === 0

  const goNext = () => {
    // Keep the reward in step with the one the amount was worked out from.
    flow.setReward(reward)
    navigate('/kiosk/success')
  }

  const pay = (method: PaymentMethod) => {
    if (split) {
      flow.addPayment({ method, amountCents: amount })
      setPartCents(0)
      return
    }
    // One tap: this amount is the whole payment — record it and continue.
    flow.setPayments([{ method, amountCents: amount }])
    goNext()
  }

  const payNothing = () => {
    flow.setPayments([])
    goNext()
  }

  const startSplit = () => {
    // Without a reward, an amount already typed becomes the first part.
    setPartCents(reward ? 0 : price)
    setSplit(true)
  }

  const cancelSplit = () => {
    flow.setPayments([])
    setPartCents(0)
    // With a reward the full price was typed before splitting: keep it.
    if (!reward) flow.setPriceCents(0)
    setSplit(false)
  }

  const selectReward = (promo: Promotion | null) => {
    if (split) {
      // Parts typed so far were of the full price: add them up, take the reward
      // off that, and go back to the one-tap screen. (Over the cap: type again.)
      const sum = total + partCents
      flow.setPriceCents(sum > MAX_PAYMENT_CENTS ? 0 : sum)
      flow.setPayments([])
      setPartCents(0)
      setSplit(false)
    }
    flow.setReward(promo)
  }

  // A physical keyboard works too (desktop / testing), like the phone screen.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) onDigit(e.key)
      else if (e.key === 'Backspace') onDelete()
      else if (e.key === 'Escape') onClear()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const hint = () => {
    if (fixedSplit) {
      if (left === 0) return 'All paid — tap NEXT'
      if (partCents > 0) return 'Tap Cash or Card to add it'
      return lastPart
        ? 'Tap Cash or Card for the rest'
        : 'Type a part, or tap Cash or Card for the rest'
    }
    if (full) return 'That is the most parts for one visit'
    if (split) {
      if (partCents > 0) return 'Tap Cash or Card to add it'
      return hasEntries ? 'Type the next amount, or tap NEXT' : 'Type the amount'
    }
    if (nothingToPay) return 'Your reward covers it all'
    if (price === 0) return reward ? 'Type the price before the discount' : 'Type the amount'
    return 'How did you pay?'
  }

  return (
    <KioskLayout>
      <div className="mx-auto flex w-full max-w-6xl min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-4">
          <BackButton />
          <h1 className="text-2xl font-black tracking-wide text-white sm:text-3xl short-desktop:text-2xl">
            {split
              ? 'Split payment'
              : reward
                ? 'What is the full price?'
                : 'How much did you pay today?'}
          </h1>
        </div>

        {/* Two columns, like the phone screen. LEFT is the answer, as two
            numbered steps — the amount, then how it was paid. RIGHT is only the
            tool for typing it. Stacked on a narrow screen the order is amount,
            keypad, choice (the order you use them in), which is why the left
            column is two grid cells. */}
        <div className="scrollbar-slim mt-4 grid min-h-0 flex-1 grid-cols-1 content-start gap-x-12 gap-y-6 overflow-y-auto overscroll-contain lg:grid-cols-2 lg:content-center-safe lg:gap-y-6">
          {/* The amount: the largest thing on the screen. At most $999.99, so
              it can be this big without ever wrapping. The heading already
              asks for it, so it carries no label of its own. */}
          <div className="min-w-0 lg:col-start-1 lg:row-start-1 lg:self-start">
            {/* A split with a reward is a fixed amount: change the reward by
                cancelling the split. */}
            {!fixedSplit && (
              <PaymentRewards promotions={promotions} selected={reward} onSelect={selectReward} />
            )}
            {reward && (
              <p className="text-xl font-semibold tabular-nums text-white/70">
                {formatMoneyCents(price)}{' '}
                <span className="text-brand-300">
                  − {formatReward(reward.rewardType, reward.rewardValue)}
                </span>
                {fixedSplit && ` = ${formatMoneyCents(toPay)} to pay`}
              </p>
            )}
            <div
              aria-label="Amount"
              aria-live="polite"
              className={
                'text-7xl font-black tabular-nums tracking-tight sm:text-8xl short-desktop:text-7xl ' +
                (amount > 0 || nothingToPay ? 'text-white' : 'text-white/25')
              }
            >
              {formatMoneyCents(amount)}
              {reward && !split && (
                <span className="ml-3 text-2xl font-semibold tracking-normal text-white/60">
                  to pay
                </span>
              )}
            </div>
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
            <Keypad onDigit={onDigit} onDelete={onDelete} onClear={onClear} />
          </div>

          {/* The choice, under one short line saying what to do next. The line
              is dim until there is an amount; then it brightens and the tiles
              take their colour — that change is the cue to tap one. */}
          <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
            <p
              aria-live="polite"
              className={
                'text-xl font-semibold sm:text-2xl short-desktop:text-xl ' +
                (canPay || nothingToPay || (fixedSplit && left === 0)
                  ? 'text-white'
                  : 'text-white/40')
              }
            >
              {hint()}
            </p>
            {nothingToPay ? (
              <NextButton onClick={payNothing} className="mt-3 w-full">
                Nothing to pay – NEXT
              </NextButton>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
                <MethodTile method="cash" disabled={!canPay} onClick={() => pay('cash')} />
                <MethodTile method="card" disabled={!canPay} onClick={() => pay('card')} />
              </div>
            )}

            {nothingToPay ? null : !split ? (
              // The rare case, as an outlined secondary button: plainly tappable
              // (border, icons, chevron) but far quieter than the two tiles.
              <button
                type="button"
                onClick={startSplit}
                // With a reward the price must be known before it is divided.
                disabled={reward != null && price === 0}
                className="disabled:pointer-events-none disabled:opacity-40 mt-4 flex min-h-14 w-full touch-manipulation select-none items-center gap-3 rounded-2xl border-2 border-white/20 px-5 text-left text-lg font-semibold text-white/80 transition hover:border-white/40 hover:bg-white/5 hover:text-white active:scale-[0.98]"
              >
                <span className="flex items-center gap-1 text-white/60" aria-hidden>
                  <PaymentMethodIcon method="cash" className="h-6 w-6" />
                  <span className="text-base font-bold">+</span>
                  <PaymentMethodIcon method="card" className="h-6 w-6" />
                </span>
                Split between cash and card
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="ml-auto h-5 w-5 text-white/50"
                >
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
            ) : (
              // What has been added so far: one compact chip per part, in the
              // same two columns as the tiles that add them, so two parts (the
              // usual split) take a single row.
              hasEntries && (
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
                  {flow.payments.map((p, i) => (
                    <li
                      key={i}
                      className="flex min-w-0 items-center gap-2 rounded-2xl bg-white/5 py-1 pl-4 pr-1"
                    >
                      <PaymentMethodIcon
                        method={p.method}
                        labelled
                        className={`h-6 w-6 shrink-0 ${METHOD_TINT[p.method]}`}
                      />
                      <span className="min-w-0 truncate text-xl font-semibold tabular-nums text-white">
                        {formatMoneyCents(p.amountCents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => flow.removePayment(i)}
                        aria-label={`Remove ${METHOD_LABEL[p.method]} ${formatMoneyCents(p.amountCents)}`}
                        className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl text-white/50 hover:bg-white/10 hover:text-white active:scale-95"
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )
            )}
          </div>
        </div>

        {/* Split mode's bottom bar, pinned under the scroll area like NEXT on
            the other steps: the running total on the left, the way forward on
            the right. NEXT needs at least one part and no amount still waiting
            for a tile, so a typed amount is never silently dropped. */}
        {split && (
          <div className="flex shrink-0 items-center gap-4 border-t border-white/10 pt-3 sm:pt-4">
            <div aria-live="polite">
              <p className="text-base font-medium text-white/50">
                {fixedSplit
                  ? 'Left to pay'
                  : hasEntries
                    ? `Total of ${flow.payments.length} ${flow.payments.length === 1 ? 'part' : 'parts'}`
                    : 'Nothing added yet'}
              </p>
              <p
                className={
                  'text-3xl font-black tabular-nums ' +
                  (hasEntries || fixedSplit ? 'text-white' : 'text-white/25')
                }
              >
                {formatMoneyCents(fixedSplit ? left : total)}
              </p>
            </div>
            {/* Cancel sits beside NEXT as the other way out, in a muted red
                outline so it can't be mistaken for it. Drops the parts and
                returns to the one-tap screen. */}
            <button
              type="button"
              onClick={cancelSplit}
              className="ml-auto min-h-14 shrink-0 touch-manipulation select-none rounded-2xl border-2 border-red-400/40 px-5 text-lg font-semibold text-red-300 transition hover:border-red-400/70 hover:bg-red-500/10 hover:text-red-200 active:scale-[0.98] sm:px-6"
            >
              Cancel split
            </button>
            <NextButton
              onClick={goNext}
              disabled={!hasEntries || partCents > 0 || (fixedSplit && left > 0)}
              className="min-w-44"
            >
              NEXT
            </NextButton>
          </div>
        )}
      </div>
    </KioskLayout>
  )
}

// Cash and Card are two tiles of equal size, each in its own colour so they
// can't be mistaken for one another: Cash is a deep green tile with a green
// border, Card a deep brown tile with a tan border. The icon carries a lighter
// tint of the same colour. No animation; hover lightens the surface. Disabled
// (no amount typed): flat and dim, icon included.
const METHOD_TINT: Record<PaymentMethod, string> = {
  cash: 'text-emerald-300',
  card: 'text-brand-200',
}

const METHOD_TILE: Record<PaymentMethod, string> = {
  cash: 'border-emerald-400 bg-[#0f3d2e] hover:border-emerald-300 hover:bg-[#14503c]',
  card: 'border-brand-300 bg-brand-900 hover:border-brand-200 hover:bg-brand-800',
}

function MethodTile({
  method,
  disabled,
  onClick,
}: {
  method: PaymentMethod
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        // One style everywhere (one-tap and split): icon beside the word.
        'flex h-20 touch-manipulation select-none items-center justify-center gap-3 rounded-3xl border-2 text-2xl font-bold transition ' +
        (disabled
          ? 'pointer-events-none border-transparent bg-white/5 text-white/25'
          : `${METHOD_TILE[method]} text-white active:scale-[0.98]`)
      }
    >
      <PaymentMethodIcon
        method={method}
        className={`h-9 w-9 ${disabled ? '' : METHOD_TINT[method]}`}
      />
      {METHOD_LABEL[method]}
    </button>
  )
}
