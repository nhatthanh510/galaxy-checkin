import { createContext } from 'react'
import type { Customer, PaymentEntry } from '../../types'

// Shared state for the multi-step kiosk flow. Held in context so steps compose
// without prop-drilling. Reset on start-over / when the flow ends so the kiosk
// is clean for the next person (no leaking of the previous customer's data).
// In its own (non-component) module so FlowContext.tsx exports only a component
// — required for React Fast Refresh.
export interface FlowState {
  phone: string // digits only
  name: string
  birthday: string | null // "YYYY-MM-DD" or null (new customers only)
  consent: boolean // marketing-contact consent
  customer: Customer | null // matched known customer, else null
  selectedServiceIds: string[]
  // Cash / card amounts typed on the payment step; saved with the check-in on
  // the success screen. A split payment is two entries. Empty = step skipped.
  payments: PaymentEntry[]
}

export interface FlowContextValue extends FlowState {
  // Takes the new digits, or an updater of the current ones. Key presses use the
  // updater so two presses handled before a re-render can't overwrite each other.
  setPhone: (phone: string | ((current: string) => string)) => void
  setName: (name: string) => void
  setBirthday: (birthday: string | null) => void
  setConsent: (consent: boolean) => void
  setCustomer: (customer: Customer | null) => void
  toggleService: (serviceId: string) => void
  // Replace the whole list (the one-tap path: a single amount, cash or card).
  setPayments: (payments: PaymentEntry[]) => void
  addPayment: (payment: PaymentEntry) => void
  removePayment: (index: number) => void
  reset: () => void
}

export const FlowContext = createContext<FlowContextValue | null>(null)
