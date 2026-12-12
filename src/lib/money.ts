// Whole-dollar AUD amounts for admin summaries, e.g. "$1,240".
const money = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'AUD',
  // Plain "$": a browser set to US English would otherwise write "A$".
  currencyDisplay: 'narrowSymbol',
  maximumFractionDigits: 0,
})

export const formatMoney = (n: number) => money.format(n)
