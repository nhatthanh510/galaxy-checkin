import { useState } from 'react'
import { useRedeemPoints } from '../../lib/queries'
import type { Promotion } from '../../lib/useEligiblePromotions'
import type { Customer } from '../../types'

// Redeem/claim one reward from a kiosk screen, then patch the customer in place
// so the offered rewards and the balance recompute. Remembers WHICH reward was
// taken, so the screen can keep naming it for the front desk. Shared by the
// success screen and the "welcome back" screen.
export function useRewardRedeem(
  customer: Customer | null,
  setCustomer: (customer: Customer) => void,
) {
  const redeem = useRedeemPoints()
  const [actingId, setActingId] = useState<string | null>(null)
  const [redeemed, setRedeemed] = useState<Promotion | null>(null)

  const onAct = async (promo: Promotion) => {
    if (!customer) return
    setActingId(promo.programId)
    try {
      const result = await redeem.mutateAsync({
        customerId: customer.id,
        programId: promo.programId,
      })
      setRedeemed(promo)
      setCustomer(
        promo.stampsYear
          ? // Birthday / standing claim: no balance change, mark the year claimed.
            { ...customer, birthdayRedeemedYear: new Date().getFullYear() }
          : // Points reward: balance dropped (the visit's +1 is kept).
            { ...customer, pointsBalance: result.pointsBalance },
      )
    } catch {
      // Leave the reward on offer to retry; the error is shown under the list.
    } finally {
      setActingId(null)
    }
  }

  return { onAct, actingId, redeemed, redeemedAny: redeemed != null, error: redeem.error }
}
