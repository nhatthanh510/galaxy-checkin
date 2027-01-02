import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { PaymentMethod, RewardRefund } from '../../types'
import { useBranches, useDeletePayment, useSavePayment } from '../../lib/queries'
import {
  centsToInputValue,
  formatMoneyCents,
  MAX_PAYMENT_CENTS,
  parseAmountToCents,
} from '../../lib/money'
import { localDateFromInput, toDateInputValue } from '../../lib/day'
import { activeRefund, METHOD_ICON_COLOR, METHOD_LABEL } from '../../lib/payment'
import { Button } from '../../components/ui/Button'
import { PaymentMethodIcon } from '../../components/PaymentMethodIcon'
import { Select } from '../../components/ui/Select'
import { TextInput } from '../../components/ui/TextInput'
import { VisitRefunds } from './refundParts'

// Shared admin pieces for payments: the method pill, the add / edit form, and
// the two dialogs built on it (one payment; all payments of one visit).

const METHOD_PILL: Record<PaymentMethod, string> = {
  cash: 'bg-emerald-100 text-emerald-700',
  card: 'bg-sky-100 text-sky-700',
}

export function MethodPill({ method }: { method: PaymentMethod }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${METHOD_PILL[method]}`}
    >
      <PaymentMethodIcon method={method} className="h-3.5 w-3.5" />
      {METHOD_LABEL[method]}
    </span>
  )
}

// The slice of a payment the form edits.
export interface EditablePayment {
  id: string
  method: PaymentMethod
  amountCents: number
  note: string
  paidAt?: string
  branchId?: string | null
}

// What a NEW payment is attached to. A visit's payment takes the visit's
// customer, branch and time (so it counts on the day of the visit).
export interface NewPaymentTarget {
  checkinId?: string | null
  customerId?: string | null
  branchId?: string | null
  paidAt?: string
}

const NO_BRANCH = '__none__'

// The new time of a payment moved to another day: "now" for today, else midday of
// the chosen local day (no time is asked for — only the day matters for totals).
function paidAtForDay(day: Date): string {
  const now = new Date()
  const sameDay =
    day.getFullYear() === now.getFullYear() &&
    day.getMonth() === now.getMonth() &&
    day.getDate() === now.getDate()
  if (sameDay) return now.toISOString()
  const noon = new Date(day)
  noon.setHours(12, 0, 0, 0)
  return noon.toISOString()
}

// Add (no `payment`) or edit one payment. `withDateBranch` adds the day and
// branch fields — for payments with no check-in, whose day and branch nothing
// else supplies.
function PaymentForm({
  payment,
  target,
  withDateBranch = false,
  submitLabel,
  onDone,
  onCancel,
}: {
  payment?: EditablePayment
  target?: NewPaymentTarget
  withDateBranch?: boolean
  submitLabel: string
  onDone: () => void
  onCancel?: () => void
}) {
  const save = useSavePayment()
  const { data: branches } = useBranches(true)
  const [method, setMethod] = useState<PaymentMethod>(payment?.method ?? 'cash')
  const [amount, setAmount] = useState(payment ? centsToInputValue(payment.amountCents) : '')
  const [note, setNote] = useState(payment?.note ?? '')
  const initialDay = toDateInputValue(payment?.paidAt ? new Date(payment.paidAt) : new Date())
  const [day, setDay] = useState(initialDay)
  const [branchId, setBranchId] = useState<string>(
    payment?.branchId ?? target?.branchId ?? NO_BRANCH,
  )
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amountCents = parseAmountToCents(amount)
    if (amountCents == null) {
      setError('Enter an amount like 45 or 45.50.')
      return
    }
    if (amountCents > MAX_PAYMENT_CENTS) {
      setError(`The most one payment can be is ${formatMoneyCents(MAX_PAYMENT_CENTS)}.`)
      return
    }
    const parsedDay = localDateFromInput(day)
    if (withDateBranch && (!parsedDay || parsedDay > new Date())) {
      setError('Pick a date that is today or earlier.')
      return
    }
    setError(null)
    try {
      await save.mutateAsync({
        id: payment?.id,
        method,
        amountCents,
        note,
        ...(withDateBranch
          ? {
              branchId: branchId === NO_BRANCH ? null : branchId,
              // Keep the original time unless the day itself was changed.
              ...(parsedDay && day !== initialDay ? { paidAt: paidAtForDay(parsedDay) } : {}),
            }
          : payment
            ? {}
            : { branchId: target?.branchId ?? null, paidAt: target?.paidAt }),
        checkinId: target?.checkinId ?? null,
        customerId: target?.customerId ?? null,
      })
      onDone()
    } catch (err) {
      // Not `instanceof Error`: a refusal from the database is a plain object.
      setError((err as Error).message)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Amount">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-slate-500">
            $
          </span>
          <TextInput
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            autoFocus
            className="pl-8 text-lg font-semibold tabular-nums"
          />
        </div>
      </Field>

      {/* Two equal choices with their icons; the chosen one is outlined + tinted. */}
      <Field label="Paid by" as="div">
        <div className="grid grid-cols-2 gap-2">
          {(['cash', 'card'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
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
      </Field>

      {withDateBranch && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Date">
            <input
              type="date"
              value={day}
              max={toDateInputValue(new Date())}
              onChange={(e) => setDay(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </Field>
          <Field label="Branch" as="div">
            <Select
              value={branchId}
              aria-label="Branch"
              options={[
                { value: NO_BRANCH, label: 'No branch' },
                ...(branches ?? [])
                  // Keep a deactivated branch choosable only if it is the current one.
                  .filter((b) => b.active || b.id === branchId)
                  .map((b) => ({ value: b.id, label: b.name })),
              ]}
              onChange={setBranchId}
              className="[&>button]:py-2 [&>button]:text-base"
            />
          </Field>
        </div>
      )}

      <Field label="Note" hint="optional">
        <TextInput
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Anything worth remembering"
          maxLength={200}
        />
      </Field>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-3">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={save.isPending}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

// A labelled form field. A <label> wraps a single input so clicking the label
// focuses it; `as="div"` is for a group of buttons / a custom select.
function Field({
  label,
  hint,
  as = 'label',
  children,
}: {
  label: string
  hint?: string
  as?: 'label' | 'div'
  children: ReactNode
}) {
  const Tag = as
  return (
    <Tag className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">
        {label}
        {hint && <span className="ml-1 font-normal text-slate-400">({hint})</span>}
      </span>
      {children}
    </Tag>
  )
}

// Centered card over a dimmed backdrop (same look as ConfirmDialog). Escape or
// a backdrop click closes it.
function Modal({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 text-left"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            {subtitle && <div className="mt-0.5 text-sm text-slate-500">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

// A list of payments with edit / delete, and add when a `target` is given. Two uses:
//  * the Check-ins page — every payment of ONE visit (`target` = that visit);
//    this is where a skipped or mistyped kiosk amount is put right.
//  * the Report — the payments with NO check-in in the period, e.g. left behind
//    by a deleted customer (`withDateBranch`: each has its own day and branch, and
//    shows its day). No `target`, so none can be added: a new payment always
//    belongs to a visit.
export function VisitPaymentsDialog({
  title = 'Payments for this visit',
  subtitle,
  emptyText = 'No payment recorded for this visit yet.',
  payments,
  target,
  refunds = [],
  withDateBranch = false,
  onClose,
}: {
  title?: string
  subtitle: ReactNode
  emptyText?: string
  payments: EditablePayment[]
  target?: NewPaymentTarget
  // The visit's reward refunds. While one is in force the payments are locked:
  // its amount was worked out from them.
  refunds?: RewardRefund[]
  withDateBranch?: boolean
  onClose: () => void
}) {
  const del = useDeletePayment()
  const [editingId, setEditingId] = useState<string | null>(null)
  // The row asking "Delete this payment?" — deleting takes a second click.
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  // The add form stays closed until "Add a payment" is clicked, so the dialog
  // opens as a plain list of what's recorded.
  const [addOpen, setAddOpen] = useState(false)
  // "✓ Payment added" etc. — shown for a few seconds after each change (the
  // same inline confirmation the other admin forms use).
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])
  const editing = payments.find((p) => p.id === editingId)
  const locked = activeRefund(refunds) != null
  const total = payments.reduce((sum, p) => sum + p.amountCents, 0)

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      {payments.length === 0 && <p className="mb-4 text-sm text-slate-500">{emptyText}</p>}
      {payments.length > 0 && (
        <ul className="mb-5 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {payments.map((p) => {
            const isEditing = editingId === p.id
            return (
              <li key={p.id} className={'px-3 py-2.5 ' + (isEditing ? 'bg-brand-50' : 'bg-white')}>
                <div className="flex items-center gap-3">
                  <MethodPill method={p.method} />
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatMoneyCents(p.amountCents)}
                  </span>
                  {withDateBranch && p.paidAt && (
                    <span className="whitespace-nowrap text-sm text-slate-500">
                      {new Date(p.paidAt).toLocaleDateString(undefined, {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  )}
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    {locked ? null : confirmingId === p.id ? (
                      <>
                        <span className="mr-1 text-sm text-slate-600">Delete?</span>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(null)}
                          className={rowButton + ' text-slate-600 hover:bg-slate-100'}
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmingId(null)
                            del.mutate(p.id, { onSuccess: () => setNotice('Payment deleted') })
                          }}
                          disabled={del.isPending}
                          className={
                            rowButton +
                            ' bg-red-600 text-white hover:bg-red-500 disabled:opacity-50'
                          }
                        >
                          Yes, delete
                        </button>
                      </>
                    ) : isEditing ? (
                      <span className="px-2 text-sm font-medium text-brand-700">Editing below</span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAddOpen(false)
                            setEditingId(p.id)
                          }}
                          className={rowButton + ' text-brand-700 hover:bg-brand-50'}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(p.id)}
                          className={rowButton + ' text-red-600 hover:bg-red-50'}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {p.note && <p className="mt-1 text-sm text-slate-500">{p.note}</p>}
              </li>
            )
          })}
          {payments.length > 1 && (
            <li className="flex items-center justify-between bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
              <span>Total</span>
              <span className="tabular-nums">{formatMoneyCents(total)}</span>
            </li>
          )}
        </ul>
      )}
      {del.error && <p className="mb-3 text-sm text-red-600">{del.error.message}</p>}

      {notice && (
        <p
          role="status"
          className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700"
        >
          ✓ {notice}
        </p>
      )}

      {/* The form only appears on request (Edit on a row, or "Add a payment"),
          in its own tinted panel so it reads as a separate step from the list. */}
      {editing ? (
        <div className="rounded-xl bg-slate-50 p-4">
          <h3 className="mb-3 font-semibold text-slate-900">Edit this payment</h3>
          <PaymentForm
            key={editing.id}
            payment={editing}
            withDateBranch={withDateBranch}
            submitLabel="Save changes"
            onDone={() => {
              setEditingId(null)
              setNotice('Payment updated')
            }}
            onCancel={() => setEditingId(null)}
          />
        </div>
      ) : !target || locked ? null : addOpen ? (
        <div className="rounded-xl bg-slate-50 p-4">
          <h3 className="mb-3 font-semibold text-slate-900">Add a payment</h3>
          <PaymentForm
            target={target}
            submitLabel="Add payment"
            onDone={() => {
              setAddOpen(false)
              setNotice('Payment added')
            }}
            onCancel={() => setAddOpen(false)}
          />
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setAddOpen(true)} className="w-full">
          + Add a payment
        </Button>
      )}

      {/* A reward the customer forgot to use before paying. */}
      {target?.checkinId &&
        target.customerId &&
        target.paidAt &&
        payments.length > 0 &&
        !editing &&
        !addOpen && (
          <VisitRefunds
            checkinId={target.checkinId}
            customerId={target.customerId}
            visitAt={target.paidAt}
            payments={payments}
            refunds={refunds}
            onNotice={setNotice}
          />
        )}
    </Modal>
  )
}

const rowButton = 'rounded-lg px-2.5 py-1.5 text-sm font-medium'
