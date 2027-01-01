import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Customer, PaymentEntry } from '../../types'
import { FlowContext, type FlowContextValue, type FlowState } from './kioskFlowContext'

const emptyState: FlowState = {
  phone: '',
  name: '',
  birthday: null,
  consent: true, // marketing consent opt-in checked by default
  customer: null,
  selectedServiceIds: [],
  payments: [],
}

export function KioskFlowProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FlowState>(emptyState)

  const setPhone = useCallback(
    (phone: string | ((current: string) => string)) =>
      setState((s) => ({ ...s, phone: typeof phone === 'function' ? phone(s.phone) : phone })),
    [],
  )
  const setName = useCallback((name: string) => setState((s) => ({ ...s, name })), [])
  const setBirthday = useCallback(
    (birthday: string | null) => setState((s) => ({ ...s, birthday })),
    [],
  )
  const setConsent = useCallback(
    (consent: boolean) => setState((s) => ({ ...s, consent })),
    [],
  )
  const setCustomer = useCallback(
    (customer: Customer | null) => setState((s) => ({ ...s, customer })),
    [],
  )
  const toggleService = useCallback(
    (serviceId: string) =>
      setState((s) => ({
        ...s,
        selectedServiceIds: s.selectedServiceIds.includes(serviceId)
          ? s.selectedServiceIds.filter((id) => id !== serviceId)
          : [...s.selectedServiceIds, serviceId],
      })),
    [],
  )
  const setPayments = useCallback(
    (payments: PaymentEntry[]) => setState((s) => ({ ...s, payments })),
    [],
  )
  const addPayment = useCallback(
    (payment: PaymentEntry) => setState((s) => ({ ...s, payments: [...s.payments, payment] })),
    [],
  )
  const removePayment = useCallback(
    (index: number) =>
      setState((s) => ({ ...s, payments: s.payments.filter((_, i) => i !== index) })),
    [],
  )
  const reset = useCallback(() => setState(emptyState), [])

  // Lock the document while any kiosk screen is up (no page scroll / bounce /
  // double-tap zoom on the tablet — see `html.kiosk-lock` in index.css).
  useEffect(() => {
    document.documentElement.classList.add('kiosk-lock')
    return () => document.documentElement.classList.remove('kiosk-lock')
  }, [])

  const value = useMemo<FlowContextValue>(
    () => ({
      ...state,
      setPhone,
      setName,
      setBirthday,
      setConsent,
      setCustomer,
      toggleService,
      setPayments,
      addPayment,
      removePayment,
      reset,
    }),
    [
      state,
      setPhone,
      setName,
      setBirthday,
      setConsent,
      setCustomer,
      toggleService,
      setPayments,
      addPayment,
      removePayment,
      reset,
    ],
  )

  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>
}
