import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Keypad } from '../../components/Keypad'
import { NextButton } from '../../components/NextButton'
import { KioskLayout } from '../../components/KioskLayout'
import { BackButton } from '../../components/BackButton'
import { PaymentMethodIcon } from '../../components/PaymentMethodIcon'
import { formatMoneyCents, MAX_PAYMENT_CENTS } from '../../lib/money'
import { METHOD_LABEL } from '../../lib/payment'
import { amountAfterReward } from '../../lib/reward'
import { useEligiblePromotions, type Promotion } from '../../lib/useEligiblePromotions'
import type { PaymentMethod } from '../../types'
import { useKioskFlow } from './useKioskFlow'
import { useConfirmUnload } from './useConfirmUnload'
import { previewCustomer } from './previewCustomer'
import { RewardPrompt } from './RewardPrompt'

// Step 4: payment (required — there is no skip). Works like a till: type the
// amount, then tap Cash or Card. That tap records it and moves on; there is no
// separate NEXT. Until an amount is typed the tiles are flat grey; then they
// take their colour and the line above them asks "How did you pay?", so it's
// clear the screen is waiting for that tap.
//
// Nearly every payment is one or the other, so those two lead. Split (part cash,
// part card) is a small, quiet button under them, in the same shape. It opens a
// second step with a Cash and a Card box: type one and the other fills in
// with the rest (tap it to type that one instead), so the two always add up.
// Cancelling goes back to the price.
//
// Rewards are offered here, before the money is recorded, so the amount saved is
// the discounted one (to a whole dollar). Everyone types the full price, and a
// customer who has a reward is asked about it (RewardPrompt) after the Cash, Card
// or Split tap. A split then divides what is left to pay.
//
// The amounts stay in the flow and are saved with the check-in on the success
// screen. Nothing about the day's takings is shown here — totals are admin-only.
export function PaymentEntry() {
  const navigate = useNavigate()
  const flow = useKioskFlow()
  // Dividing the amount between cash and card. Opens there when coming back to a
  // split.
  const [dividing, setDividing] = useState(flow.payments.length > 1)
  // Dividing: the box being typed in, and its amount. The other box is the rest.
  const [typing, setTyping] = useState<PaymentMethod>('cash')
  const [partCents, setPartCents] = useState(
    flow.payments.length > 1 ? flow.payments[0].amountCents : 0,
  )
  // The customer is being asked about a reward, and how they are paying.
  const [asking, setAsking] = useState<PaymentMethod | 'split' | null>(null)

  const promotions = useEligiblePromotions(flow.phone ? previewCustomer(flow) : null)
  // The reward being split. Looked up again rather than trusted, in case it
  // stopped being on offer.
  const reward = (dividing && promotions.find((p) => p.id === flow.reward?.id)) || null

  // Kiosk guard: only valid mid-flow (see ServiceSelection) — a refresh or a
  // deep link has no phone in memory, so go back to the start.
  useEffect(() => {
    if (!flow.phone) navigate('/', { replace: true })
  }, [flow.phone, navigate])

  useConfirmUnload(Boolean(flow.phone))

  const price = flow.priceCents
  const toPay = reward ? amountAfterReward(price, reward.rewardType, reward.rewardValue) : price

  // Keys fill an amount from the right like a cash register (4, 5, 5, 0 ->
  // $45.50), so the keypad needs no decimal key.
  const setTyped = dividing ? setPartCents : flow.setPriceCents
  const maxTyped = dividing ? toPay : MAX_PAYMENT_CENTS
  // Updater form, so two key presses handled before a re-render both count.
  const onDigit = (d: string) =>
    setTyped((current) => {
      const next = current * 10 + Number(d)
      return next > maxTyped ? current : next
    })
  const onDelete = () => setTyped((current) => Math.floor(current / 10))
  const onClear = () => setTyped(0)

  // The reward question is answered (or there was none to ask).
  const settle = (how: PaymentMethod | 'split', promo: Promotion | null) => {
    const due = promo ? amountAfterReward(price, promo.rewardType, promo.rewardValue) : price
    flow.setReward(promo)
    setAsking(null)
    if (how === 'split' && due > 0) {
      setTyping('cash')
      setPartCents(0)
      setDividing(true)
      return
    }
    // One payment for everything, or none if the reward covers it all.
    flow.setPayments(how !== 'split' && due > 0 ? [{ method: how, amountCents: due }] : [])
    navigate('/kiosk/success')
  }

  // Cash, Card or Split was tapped: ask about a reward, if there is one to use.
  const ask = (how: PaymentMethod | 'split') =>
    promotions.length > 0 ? setAsking(how) : settle(how, null)

  const splitAmount = (method: PaymentMethod) => (method === typing ? partCents : toPay - partCents)

  const finishSplit = () => {
    // Keep the reward in step with the one the amount was worked out from.
    flow.setReward(reward)
    flow.setPayments(
      METHODS.map((method) => ({ method, amountCents: splitAmount(method) })).filter(
        (p) => p.amountCents > 0,
      ),
    )
    navigate('/kiosk/success')
  }

  // Back to the price, which is kept; the reward is asked about again.
  const cancelSplit = () => {
    flow.setPayments([])
    flow.setReward(null)
    setDividing(false)
  }

  // A physical keyboard works too (desktop / testing), like the phone screen.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return // typed on the calculator
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (asking) {
        // The amount is settled while the question is up; Escape closes it.
        if (e.key === 'Escape') setAsking(null)
        return
      }
      if (/^\d$/.test(e.key)) onDigit(e.key)
      else if (e.key === 'Backspace') onDelete()
      else if (e.key === 'Escape') onClear()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const hint = dividing
    ? partCents === 0
      ? `Type the ${METHOD_LABEL[typing].toLowerCase()} amount`
      : 'Check both amounts, then tap NEXT'
    : price === 0
      ? 'Type the amount'
      : 'How did you pay?'
  const hintLine = (
    <p
      aria-live="polite"
      className={
        'text-xl font-semibold sm:text-2xl short-desktop:text-xl ' +
        (price > 0 ? 'text-white' : 'text-white/40')
      }
    >
      {hint}
    </p>
  )

  return (
    <KioskLayout
      calculatorTarget={{
        label: dividing ? `${METHOD_LABEL[typing].toLowerCase()} amount` : 'price',
        maxCents: maxTyped,
        onUse: setTyped,
      }}
    >
      <div className="mx-auto flex w-full max-w-6xl min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-4">
          <BackButton />
          <h1 className="text-2xl font-black tracking-wide text-white sm:text-3xl short-desktop:text-2xl">
            {dividing
              ? 'How much was cash, how much card?'
              : promotions.length > 0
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
            {dividing ? (
              <>
                <p className="text-2xl font-bold tabular-nums text-white">
                  {reward && (
                    <span className="mr-2 font-medium text-white/50 line-through">
                      {formatMoneyCents(price)}
                    </span>
                  )}
                  <span className={reward ? 'text-brand-300' : ''}>
                    {formatMoneyCents(toPay)} to pay
                  </span>
                  {reward && (
                    <span className="ml-2 text-lg font-medium text-white/60">
                      ({reward.highlight})
                    </span>
                  )}
                </p>
                <div className="my-4 space-y-3">
                  {METHODS.map((method) => (
                    <SplitBox
                      key={method}
                      method={method}
                      amountCents={splitAmount(method)}
                      typing={method === typing}
                      onSelect={() => {
                        setTyping(method)
                        setPartCents(0)
                      }}
                    />
                  ))}
                </div>
                {hintLine}
              </>
            ) : (
              <>
                {promotions.length > 0 && (
                  <p className="mb-2 text-lg font-semibold text-brand-300">
                    🎁 You have a reward! We'll ask you next.
                  </p>
                )}
                <div
                  aria-label="Amount"
                  aria-live="polite"
                  className={
                    'text-7xl font-black tabular-nums tracking-tight sm:text-8xl short-desktop:text-7xl ' +
                    (price > 0 ? 'text-white' : 'text-white/25')
                  }
                >
                  {formatMoneyCents(price)}
                </div>
              </>
            )}
          </div>

          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
            <Keypad onDigit={onDigit} onDelete={onDelete} onClear={onClear} />
          </div>

          {/* The choice, under one short line saying what to do next. The line
              is dim until there is an amount; then it brightens and the tiles
              take their colour — that change is the cue to tap one. */}
          {!dividing && (
            <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
              {hintLine}
              <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
                {METHODS.map((method) => (
                  <MethodTile
                    key={method}
                    method={method}
                    disabled={price === 0}
                    onClick={() => ask(method)}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Split between cash and card"
                disabled={price === 0}
                onClick={() => ask('split')}
                className="mt-3 flex h-14 w-full touch-manipulation select-none items-center justify-center gap-2.5 rounded-2xl bg-white/5 text-lg font-semibold text-white/70 transition hover:bg-white/10 hover:text-white active:scale-[0.98] disabled:pointer-events-none disabled:text-white/25 sm:mt-4"
              >
                <PaymentMethodIcon method="cash" className="h-6 w-6" />
                Split cash + card
                <PaymentMethodIcon method="card" className="h-6 w-6" />
              </button>
            </div>
          )}
        </div>

        {/* Split mode's bottom bar, pinned under the scroll area like NEXT on
            the other steps. */}
        {dividing && (
          <div className="flex shrink-0 items-center gap-4 border-t border-white/10 pt-3 sm:pt-4">
            {/* Cancel sits beside NEXT as the other way out, in a muted red
                outline so it can't be mistaken for it. Returns to the
                price. */}
            <button
              type="button"
              onClick={cancelSplit}
              className="ml-auto min-h-14 shrink-0 touch-manipulation select-none rounded-2xl border-2 border-red-400/40 px-5 text-lg font-semibold text-red-300 transition hover:border-red-400/70 hover:bg-red-500/10 hover:text-red-200 active:scale-[0.98] sm:px-6"
            >
              Cancel split
            </button>
            <NextButton
              onClick={finishSplit}
              disabled={partCents === 0}
              className="flex-1 sm:min-w-44 sm:flex-none"
            >
              NEXT
            </NextButton>
          </div>
        )}
      </div>

      {asking && (
        <RewardPrompt
          how={asking}
          priceCents={price}
          promotions={promotions}
          onChoose={(promo) => settle(asking, promo)}
          onBack={() => setAsking(null)}
        />
      )}
    </KioskLayout>
  )
}

const METHODS: PaymentMethod[] = ['cash', 'card']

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
        'flex h-24 touch-manipulation select-none items-center justify-center gap-3 rounded-3xl border-2 text-2xl font-bold transition sm:text-3xl ' +
        (disabled
          ? 'pointer-events-none border-transparent bg-white/5 text-white/25'
          : `${METHOD_TILE[method]} text-white active:scale-[0.98]`)
      }
    >
      <PaymentMethodIcon
        method={method}
        className={`h-10 w-10 ${disabled ? '' : METHOD_TINT[method]}`}
      />
      {METHOD_LABEL[method]}
    </button>
  )
}

// One of a split's two amounts. The box being typed in has its method's colour;
// the other fills in with the rest, and a tap moves the typing there.
function SplitBox({
  method,
  amountCents,
  typing,
  onSelect,
}: {
  method: PaymentMethod
  amountCents: number
  typing: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={typing}
      aria-label={`${METHOD_LABEL[method]} ${formatMoneyCents(amountCents)}`}
      // Already typing here: a stray tap must not clear the amount.
      onClick={typing ? undefined : onSelect}
      className={
        'flex h-20 w-full touch-manipulation select-none items-center gap-3 rounded-3xl border-2 px-5 text-white transition ' +
        (typing ? METHOD_TILE[method] : 'border-white/10 bg-white/5 hover:bg-white/10')
      }
    >
      <PaymentMethodIcon method={method} className={`h-9 w-9 shrink-0 ${METHOD_TINT[method]}`} />
      <span className="text-left">
        <span className="block text-2xl font-bold leading-tight">{METHOD_LABEL[method]}</span>
        {!typing && <span className="block text-sm text-white/60">The rest</span>}
      </span>
      <span
        className={
          'ml-auto text-4xl font-black tabular-nums tracking-tight ' +
          (amountCents > 0 ? '' : 'text-white/40')
        }
      >
        {formatMoneyCents(amountCents)}
      </span>
    </button>
  )
}
