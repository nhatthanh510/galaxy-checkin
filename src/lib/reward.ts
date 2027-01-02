import type { RewardType } from '../types'

// Human-readable reward, e.g. "$10 off" or "20% off".
export function formatReward(type: RewardType, value: number): string {
  return type === 'percent' ? `${value}% off` : `$${value} off`
}

// What is left to pay, in cents, after a reward: rounded to a whole dollar, 50
// cents and up going up ($21.00 at 50% off = $10.50 -> $11; $10.40 -> $10).
// Never below zero, and never above the price (rounding up a tiny discount).
// Worked in integers, so no float error can tip a .50 the wrong way.
export function amountAfterReward(priceCents: number, type: RewardType, value: number): number {
  // value is dollars or a percent, with at most two decimals.
  const hundredths = Math.round(value * 100)
  const dollars =
    type === 'percent'
      ? Math.floor((priceCents * (10_000 - hundredths) + 500_000) / 1_000_000)
      : Math.floor((priceCents - hundredths + 50) / 100)
  return Math.min(priceCents, Math.max(0, dollars * 100))
}
