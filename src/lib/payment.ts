import type { PaymentMethod, RewardRefund } from '../types'

// Display names for the two payment methods (kiosk + admin).
export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'Cash', card: 'Card' }

// Icon colour in the admin tables: cash reads green, card reads blue (the same
// colours as the method pills).
export const METHOD_ICON_COLOR: Record<PaymentMethod, string> = {
  cash: 'text-emerald-600',
  card: 'text-sky-600',
}

// One payment of a visit, as the admin lists carry it.
export interface PaidPart {
  id: string
  method: PaymentMethod
  amountCents: number
}

export const sumCents = (list: { amountCents: number }[]) =>
  list.reduce((sum, p) => sum + p.amountCents, 0)

// The refund in force on a visit (at most one), if any.
export const activeRefund = (refunds: RewardRefund[]) => refunds.find((r) => !r.undoneAt)

// The way most of the visit was paid: what a refund starts on.
export function mainMethod(payments: PaidPart[]): PaymentMethod {
  const of = (m: PaymentMethod) => sumCents(payments.filter((p) => p.method === m))
  return of('card') > of('cash') ? 'card' : 'cash'
}
