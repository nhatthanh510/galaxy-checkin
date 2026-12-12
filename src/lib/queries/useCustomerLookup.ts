import { useMutation, useQuery } from '@tanstack/react-query'
import type { Customer, CustomerRow } from '../../types'
import { getSupabase } from '../supabase'
import { mapCustomer } from './mappers'
import { startOfLocalDayISO } from '../day'

// Look up a customer by phone (digits only) via the lookup_customer_by_phone
// RPC. Returns the customer or null if unknown. The RPC is SECURITY DEFINER and
// returns only the single matching row — anon has no blanket SELECT on customer.
export function useCustomerLookup() {
  return useMutation<Customer | null, Error, string>({
    mutationFn: async (phone: string) => {
      const { data, error } = await getSupabase().rpc('lookup_customer_by_phone', {
        p_phone: phone,
      })
      if (error) throw error
      const rows = (data ?? []) as CustomerRow[]
      return rows.length > 0 ? mapCustomer(rows[0]) : null
    },
  })
}

// Today's status for a known customer: when they checked in today (null if they
// haven't), and whether they already took a reward today (one per visit).
export interface TodayStatus {
  checkedInAt: string | null
  rewardUsedToday: boolean
}

interface TodayStatusRow {
  checked_in_at: string | null
  reward_used_today: boolean
}

async function fetchTodayStatus(customerId: string): Promise<TodayStatus> {
  const { data, error } = await getSupabase().rpc('customer_today_status', {
    p_customer_id: customerId,
    // Local day boundary (tablet timezone), matching the check-in guard.
    p_day_start: startOfLocalDayISO(),
  })
  if (error) throw error
  const row = ((data ?? []) as TodayStatusRow[])[0]
  return {
    checkedInAt: row?.checked_in_at ?? null,
    rewardUsedToday: Boolean(row?.reward_used_today),
  }
}

export const todayStatusKey = (customerId: string) => ['customer-today-status', customerId]

// Kiosk pre-flight after a known-customer lookup: has this customer already
// checked in today? If so the phone screen sends them to the "welcome back"
// screen (points + rewards) instead of a second check-in.
export function useTodayStatusCheck() {
  return useMutation<TodayStatus, Error, string>({ mutationFn: fetchTodayStatus })
}

// The same status as a query, for the "welcome back" screen itself.
export function useTodayStatus(customerId: string | null) {
  return useQuery<TodayStatus, Error>({
    queryKey: todayStatusKey(customerId ?? ''),
    queryFn: () => fetchTodayStatus(customerId as string),
    enabled: customerId != null,
    staleTime: 0,
  })
}
