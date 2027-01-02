import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PaymentMethod } from '../../types'
import { getSupabase } from '../supabase'
import { localDayRangeISO } from '../day'
import { customersKey } from './useCustomers'
import { paymentsKey, useInvalidatePayments } from './usePayments'

const PAGE_SIZE = 1000

export interface RefundInRange {
  id: string
  branchId: string | null
  method: PaymentMethod
  amountCents: number
  paidAt: string // the visit's time: a refund counts on the visit's day
}

// Admin: the reward refunds in force for visits in an inclusive local-date
// range, to take off the takings. Keyed under paymentsKey so every payment
// change refreshes it too.
export function useRefundsInRange(from: Date, to: Date) {
  const start = localDayRangeISO(from).start
  const end = localDayRangeISO(to).end
  return useQuery<RefundInRange[]>({
    queryKey: [...paymentsKey, 'refunds', start, end],
    queryFn: async () => {
      const rows: RefundInRange[] = []
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await getSupabase()
          .from('reward_refund')
          .select('id, branch_id, method, amount_cents, paid_at')
          .is('undone_at', null)
          .gte('paid_at', start)
          .lt('paid_at', end)
          .order('paid_at', { ascending: false })
          .order('id')
          .range(offset, offset + PAGE_SIZE - 1)
        if (error) throw error
        for (const r of data)
          rows.push({
            id: r.id,
            branchId: r.branch_id,
            method: r.method as PaymentMethod,
            amountCents: r.amount_cents,
            paidAt: r.paid_at,
          })
        if (data.length < PAGE_SIZE) break
      }
      return rows
    },
    staleTime: 30 * 1000,
  })
}

// A refund changes the takings, the visit, the customer's points and the
// Report's rewards.
function useInvalidateRefunds() {
  const qc = useQueryClient()
  const invalidatePayments = useInvalidatePayments()
  return () => {
    // The customer page's form copies the points once, when it opens: drop a copy
    // cached before this change, so it can't open on (and save back) old points.
    qc.removeQueries({ queryKey: ['customer'], type: 'inactive' })
    return Promise.all([
      invalidatePayments(),
      qc.invalidateQueries({ queryKey: customersKey }),
      qc.invalidateQueries({ queryKey: ['report'] }),
    ])
  }
}

export interface RefundRewardInput {
  checkinId: string
  visitAt: string // the check-in's time, for its local day
  programId: string
  method: PaymentMethod
}

// Admin: redeem a reward against an already-paid visit. The server spends the
// reward and records the money to give back in one transaction, and works out the
// amount itself. Resolves to that amount, in cents.
export function useRefundReward() {
  const invalidate = useInvalidateRefunds()
  return useMutation<number, Error, RefundRewardInput>({
    mutationFn: async ({ checkinId, visitAt, programId, method }) => {
      const day = localDayRangeISO(new Date(visitAt))
      const { data, error } = await getSupabase().rpc('admin_refund_reward', {
        p_checkin_id: checkinId,
        p_program_id: programId,
        p_method: method,
        p_day_start: day.start,
        p_day_end: day.end,
      })
      if (error) throw error
      return data.amount_cents
    },
    onSuccess: invalidate,
  })
}

// Admin: undo a refund made by mistake — the total and the reward come back.
export function useUndoRefund() {
  const invalidate = useInvalidateRefunds()
  return useMutation<void, Error, string>({
    mutationFn: async (refundId) => {
      const { error } = await getSupabase().rpc('admin_undo_reward_refund', {
        p_refund_id: refundId,
      })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}
