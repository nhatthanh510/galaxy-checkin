// Whole-dollar AUD amounts for admin summaries, e.g. "$1,240".
const money = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'AUD',
  // Plain "$": a browser set to US English would otherwise write "A$".
  currencyDisplay: 'narrowSymbol',
  maximumFractionDigits: 0,
})

export const formatMoney = (n: number) => money.format(n)

// Exact amounts from integer cents, e.g. 4550 -> "$45.50". Payments are stored
// in cents so a day's takings sum without float rounding.
const moneyCents = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'AUD',
  currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const formatMoneyCents = (cents: number) => moneyCents.format(cents / 100)

// The most one payment entry may be: $999.99 — the salon never takes more than
// that for a visit. Mirrors the cap in the record_checkin_payments RPC
// (migration 0020). It also keeps the kiosk amount to six digits, so it can be
// shown very large.
export const MAX_PAYMENT_CENTS = 99_999

// Parse what an admin typed ("45", "45.5", "$1,045.50") into cents. Returns null
// when it isn't a positive amount with at most two decimals. The cap is NOT
// checked here: the caller compares with MAX_PAYMENT_CENTS, so it can say so.
export function parseAmountToCents(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const [dollars, decimals = ''] = cleaned.split('.')
  const cents = Number(dollars) * 100 + Number(decimals.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents <= 0) return null
  return cents
}

// Cents as a plain editable amount, e.g. 4550 -> "45.50" (for an input value).
export const centsToInputValue = (cents: number) => (cents / 100).toFixed(2)
