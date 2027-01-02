import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { PaymentMethod, RewardRefund, RewardType } from '../../types'
import { useCustomer, useRefundReward, useUndoRefund } from '../../lib/queries'
import { useEligiblePromotions } from '../../lib/useEligiblePromotions'
import { amountAfterReward } from '../../lib/reward'
import { formatMoneyCents } from '../../lib/money'
import {
  activeRefund,
  mainMethod,
  METHOD_ICON_COLOR,
  METHOD_LABEL,
  sumCents,
  type PaidPart,
} from '../../lib/payment'
import { Button } from '../../components/ui/Button'
import { PaymentMethodIcon } from '../../components/PaymentMethodIcon'

// Admin pieces for a reward used AFTER a visit was paid. The payment stays as it
// was; the money given back is its own line, with who recorded it and an Undo.

// What a visit was paid, as the "Paid" table cells show it: one line per
// payment, then the refund and the new total when a reward was used later.
export function PaidLines({
  payments,
  refunds,
}: {
  payments: PaidPart[]
  refunds: RewardRefund[]
}) {
  const refund = activeRefund(refunds)
  return (
    <>
      {payments.map((p) => (
        <span key={p.id} className="flex items-center justify-end gap-1.5 tabular-nums">
          <PaymentMethodIcon
            method={p.method}
            labelled
            className={`h-4 w-4 ${METHOD_ICON_COLOR[p.method]}`}
          />
          <span className="font-semibold text-slate-800">{formatMoneyCents(p.amountCents)}</span>
        </span>
      ))}
      {refund && (
        <>
          <span
            title={`Refund: ${refund.label}`}
            className="flex items-center justify-end gap-1 text-xs tabular-nums text-red-600"
          >
            <span aria-hidden>🎁</span>−{formatMoneyCents(refund.amountCents)}
          </span>
          <span className="flex justify-end text-xs font-semibold tabular-nums text-slate-500">
            = {formatMoneyCents(sumCents(payments) - refund.amountCents)}
          </span>
        </>
      )}
    </>
  )
}

// "Paid $45.50, new total $36.00, give back $9.50", and how it was given back.
export function RefundPreview({
  payments,
  reward,
  method,
  onMethod,
}: {
  payments: PaidPart[]
  reward: { type: RewardType; value: number }
  method: PaymentMethod
  onMethod: (method: PaymentMethod) => void
}) {
  const paid = sumCents(payments)
  const toPay = amountAfterReward(paid, reward.type, reward.value)
  if (toPay === paid) {
    return <p className="text-sm text-amber-700">This reward takes nothing off this payment.</p>
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <dl className="space-y-1 text-sm tabular-nums text-slate-600">
        <Row label="Paid">{formatMoneyCents(paid)}</Row>
        <Row label="New total">{formatMoneyCents(toPay)}</Row>
        <div className="flex justify-between border-t border-slate-100 pt-1 text-base font-bold text-slate-900">
          <dt>Give back</dt>
          <dd>{formatMoneyCents(paid - toPay)}</dd>
        </div>
      </dl>
      <p className="mb-1 mt-3 text-sm font-medium text-slate-700">Given back by</p>
      <div className="grid grid-cols-2 gap-2">
        {(['cash', 'card'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onMethod(m)}
            aria-pressed={method === m}
            className={
              'flex items-center justify-center gap-2 rounded-lg border-2 px-3 py-2 text-sm font-semibold ' +
              (method === m
                ? 'border-brand-600 bg-brand-50 text-brand-800'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50')
            }
          >
            <PaymentMethodIcon
              method={m}
              className={`h-5 w-5 ${method === m ? METHOD_ICON_COLOR[m] : 'text-slate-400'}`}
            />
            {METHOD_LABEL[m]}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        This only records it: hand back the cash or refund the card yourself.
      </p>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// The rewards part of a visit's payments dialog (Check-ins page): its refunds
// with Undo, and "Use a reward" when none is in force.
export function VisitRefunds({
  checkinId,
  customerId,
  visitAt,
  payments,
  refunds,
  onNotice,
}: {
  checkinId: string
  customerId: string
  visitAt: string
  payments: PaidPart[]
  refunds: RewardRefund[]
  onNotice: (text: string) => void
}) {
  const undo = useUndoRefund()
  const [open, setOpen] = useState(false)
  const [confirmingUndo, setConfirmingUndo] = useState(false)
  const active = activeRefund(refunds)

  return (
    <div className="mt-5 border-t border-slate-200 pt-4">
      {refunds.length > 0 && (
        <ul className="mb-3 space-y-2">
          {refunds.map((r) => (
            <li key={r.id} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
              <div className="flex items-center gap-2">
                <span
                  className={
                    'font-semibold tabular-nums ' +
                    (r.undoneAt ? 'text-slate-400 line-through' : 'text-red-600')
                  }
                >
                  −{formatMoneyCents(r.amountCents)}
                </span>
                <span className={r.undoneAt ? 'text-slate-400' : 'text-slate-700'}>
                  🎁 {r.label} · {METHOD_LABEL[r.method]}
                </span>
                {!r.undoneAt && (
                  <span className="ml-auto flex shrink-0 items-center gap-1">
                    {confirmingUndo ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmingUndo(false)}
                          className="rounded-lg px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          disabled={undo.isPending}
                          onClick={() =>
                            undo.mutate(r.id, {
                              onSuccess: () => {
                                setConfirmingUndo(false)
                                onNotice('Refund undone — the customer has their reward back')
                              },
                            })
                          }
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 font-medium text-white hover:bg-red-500 disabled:opacity-50"
                        >
                          Yes, undo
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingUndo(true)}
                        className="rounded-lg px-2.5 py-1.5 font-medium text-red-600 hover:bg-red-50"
                      >
                        Undo
                      </button>
                    )}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {when('Refunded', r.createdAt, r.createdBy)}
              </p>
              {r.undoneAt && (
                <p className="text-xs text-slate-500">{when('Undone', r.undoneAt, r.undoneBy)}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {undo.error && <p className="mb-3 text-sm text-red-600">{undo.error.message}</p>}

      {active ? (
        <p className="text-sm font-semibold text-slate-700">
          New total {formatMoneyCents(sumCents(payments) - active.amountCents)}
          <span className="font-normal text-slate-500">
            {' '}
            · To change the payments, undo the refund first.
          </span>
        </p>
      ) : open ? (
        <UseRewardForm
          checkinId={checkinId}
          customerId={customerId}
          visitAt={visitAt}
          payments={payments}
          onCancel={() => setOpen(false)}
          onDone={(cents) => {
            setOpen(false)
            onNotice(`Reward used — give back ${formatMoneyCents(cents)}`)
          }}
        />
      ) : (
        <Button variant="secondary" onClick={() => setOpen(true)} className="w-full">
          🎁 Use a reward on this visit
        </Button>
      )}
    </div>
  )
}

const when = (verb: string, iso: string, by: string | null) =>
  `${verb} ${new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}${by ? ` by ${by}` : ''}`

function UseRewardForm({
  checkinId,
  customerId,
  visitAt,
  payments,
  onCancel,
  onDone,
}: {
  checkinId: string
  customerId: string
  visitAt: string
  payments: PaidPart[]
  onCancel: () => void
  onDone: (refundCents: number) => void
}) {
  const { data, isLoading, error } = useCustomer(customerId)
  const promotions = useEligiblePromotions(data?.customer ?? null, new Date(visitAt))
  const refund = useRefundReward()
  const [picked, setPicked] = useState<string | null>(null)
  const [method, setMethod] = useState<PaymentMethod>(mainMethod(payments))
  const promo =
    promotions.find((p) => p.programId === picked) ??
    (promotions.length === 1 ? promotions[0] : undefined)
  const paid = sumCents(payments)
  const nothingOff =
    promo != null && amountAfterReward(paid, promo.rewardType, promo.rewardValue) === paid

  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <h3 className="mb-3 font-semibold text-slate-900">Use a reward on this visit</h3>
      {isLoading ? (
        <div className="h-16 animate-pulse rounded bg-slate-200" />
      ) : error ? (
        <p className="text-sm text-red-600">{error.message}</p>
      ) : promotions.length === 0 ? (
        <p className="text-sm text-slate-500">
          No reward available for{' '}
          <Link to={`/admin/customers/${customerId}`} className="text-brand-700 hover:underline">
            {data?.customer.name}
          </Link>{' '}
          ({data?.customer.pointsBalance} points).
        </p>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2">
            {promotions.map((p) => (
              <label
                key={p.programId}
                className={
                  'flex cursor-pointer items-center gap-3 rounded-lg border-2 bg-white px-3 py-2 text-sm ' +
                  (promo?.programId === p.programId ? 'border-brand-600' : 'border-slate-200')
                }
              >
                <input
                  type="radio"
                  name="reward"
                  checked={promo?.programId === p.programId}
                  onChange={() => setPicked(p.programId)}
                />
                <span className="font-semibold text-slate-900">{p.highlight}</span>
                <span className="text-slate-500">
                  {p.title}
                  {p.pointsCost > 0 && ` · ${p.pointsCost} points`}
                </span>
              </label>
            ))}
          </div>
          {promo && (
            <RefundPreview
              payments={payments}
              reward={{ type: promo.rewardType, value: promo.rewardValue }}
              method={method}
              onMethod={setMethod}
            />
          )}
        </div>
      )}
      {refund.error && <p className="mt-3 text-sm text-red-600">{refund.error.message}</p>}
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel} disabled={refund.isPending}>
          Cancel
        </Button>
        <Button
          disabled={!promo || nothingOff || refund.isPending}
          // A promise, not mutate's onSuccess: the refreshed visit can take this form
          // away before the save settles, and onSuccess would then never run.
          onClick={() =>
            promo &&
            void refund
              .mutateAsync({ checkinId, visitAt, programId: promo.programId, method })
              .then(onDone, () => {}) // a failure is shown above
          }
        >
          {refund.isPending ? 'Saving…' : 'Use reward'}
        </Button>
      </div>
    </div>
  )
}
