import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Payment, PaymentEntry, PaymentMethod, PaymentRow } from '../../types'
import type { TablesUpdate } from '../../types/database.types'
import { getSupabase } from '../supabase'
import { localDayRangeISO } from '../day'
import { mapPayment } from './mappers'

export const paymentsKey = ['payments'] as const

const PAGE_SIZE = 1000
const PAYMENT_SELECT =
  'id, checkin_id, customer_id, branch_id, method, amount_cents, paid_at, note, customer:customer_id(name), branch:branch_id(name)'

// Admin: every payment taken in an inclusive local-date range, newest first,
// with the customer and branch names resolved. Reads the payment table directly
// (admin-only RLS — a staff account gets no rows); pages past PostgREST's
// 1000-row cap. The two dates may be given in either order.
export function usePaymentsInRange(from: Date, to: Date) {
  const lo = from <= to ? from : to
  const hi = from <= to ? to : from
  const start = localDayRangeISO(lo).start
  const end = localDayRangeISO(hi).end
  return useQuery<Payment[]>({
    queryKey: [...paymentsKey, start, end],
    queryFn: async () => {
      const rows: Payment[] = []
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await getSupabase()
          .from('payment')
          .select(PAYMENT_SELECT)
          .gte('paid_at', start)
          .lt('paid_at', end)
          .order('paid_at', { ascending: false })
          .order('id')
          .range(offset, offset + PAGE_SIZE - 1)
        if (error) throw error
        const page = (data as unknown as PaymentRow[]) ?? []
        for (const r of page) rows.push(mapPayment(r))
        if (page.length < PAGE_SIZE) break
      }
      return rows
    },
    staleTime: 30 * 1000,
  })
}

// Payments show on the Report, the Check-ins "Paid" column and customer detail.
export function useInvalidatePayments() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: paymentsKey }),
      qc.invalidateQueries({ queryKey: ['checkins-report'] }),
      // The customer detail page lists each visit's payments.
      qc.invalidateQueries({ queryKey: ['customer'] }),
    ])
}

// Admin: add a payment (no `id`) or correct one (`id` given). On an update only
// the fields an admin can change are written: method, amount, note — and, when
// given, when it was taken and at which branch.
export interface SavePaymentInput {
  id?: string
  method: PaymentMethod
  amountCents: number
  note?: string
  paidAt?: string // ISO; omitted on insert = now
  branchId?: string | null
  // Insert only: link the payment to a visit (and its customer).
  checkinId?: string | null
  customerId?: string | null
}

export function useSavePayment() {
  const invalidate = useInvalidatePayments()
  return useMutation<void, Error, SavePaymentInput>({
    mutationFn: async (input) => {
      const note = input.note?.trim() || null
      if (input.id) {
        const patch: TablesUpdate<'payment'> = {
          method: input.method,
          amount_cents: input.amountCents,
          note,
        }
        if (input.paidAt !== undefined) patch.paid_at = input.paidAt
        if (input.branchId !== undefined) patch.branch_id = input.branchId
        const { error } = await getSupabase().from('payment').update(patch).eq('id', input.id)
        if (error) throw error
        return
      }
      const { error } = await getSupabase()
        .from('payment')
        .insert({
          method: input.method,
          amount_cents: input.amountCents,
          note,
          branch_id: input.branchId ?? null,
          checkin_id: input.checkinId ?? null,
          customer_id: input.customerId ?? null,
          ...(input.paidAt ? { paid_at: input.paidAt } : {}),
        })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

// Admin: delete a payment entered by mistake.
export function useDeletePayment() {
  const invalidate = useInvalidatePayments()
  return useMutation<void, Error, string>({
    mutationFn: async (id) => {
      const { error } = await getSupabase().from('payment').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

// Kiosk: save the payments typed during the flow against the check-in that was
// just created. Goes through the record_checkin_payments RPC (staff can't write
// the table directly), which takes the customer and branch from the check-in
// and writes nothing if that visit already has payments — so retrying is safe.
export function useRecordCheckinPayments() {
  return useMutation<void, Error, { checkinId: string; payments: PaymentEntry[] }>({
    mutationFn: async ({ checkinId, payments }) => {
      const { error } = await getSupabase().rpc('record_checkin_payments', {
        p_checkin_id: checkinId,
        p_payments: payments.map((p) => ({ method: p.method, amount_cents: p.amountCents })),
      })
      if (error) throw error
    },
  })
}
