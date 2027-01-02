import type { PaymentMethod } from '../types'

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
