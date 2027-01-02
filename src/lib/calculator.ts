// The kiosk's calculator: a pocket calculator for adding up prices. Pure, so the
// component only draws it. Money rounding: results are kept to 2 decimals.

export type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | '.' | '+' | '−' | '×' | '÷' | '%' | '=' | 'C' | '⌫'

export interface CalcState {
  // What has been typed, e.g. "35+12.50". ("−" subtracts; "-" is a minus sign,
  // which only a result carried on from can have.)
  expr: string
  // After "=": the sum, with `expr` now its result ('' if it has none, such as
  // 5 ÷ 0). The next digit starts a new sum.
  solved: string | null
}

export const CALC_START: CalcState = { expr: '', solved: null }

const MAX_RESULT = 9_999_999
const isOperator = (s: string) => /^[+−×÷]$/.test(s)

// The result so far (an operator at the end is ignored), or null if there is
// none: divided by zero, or far too big. × and ÷ go first. A percentage added or
// taken off is of the amount before it: 50 − 10% is 45.
export function evaluate(expr: string): number | null {
  const tokens = expr.match(/-?\d+(?:\.\d*)?%?|[+−×÷]/g) ?? ['0']
  const value = (token: string) => parseFloat(token) / (token.endsWith('%') ? 100 : 1)
  let total = 0
  let sign = 1
  let term = value(tokens[0])
  for (let i = 1; i + 1 < tokens.length; i += 2) {
    const [op, token] = [tokens[i], tokens[i + 1]]
    if (op === '×') term *= value(token)
    else if (op === '÷') term /= value(token)
    else {
      total += sign * term
      sign = op === '+' ? 1 : -1
      term = token.endsWith('%') ? total * value(token) : value(token)
    }
  }
  // Through a string with fewer digits first, so 1.005 (held as 1.00499…) rounds up.
  const result = Math.round(Number(((total + sign * term) * 100).toPrecision(12))) / 100
  return Math.abs(result) <= MAX_RESULT ? result : null // false for NaN / Infinity too
}

// "58", "46.40", and "-5".
export const formatResult = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

// "35+12.50" -> "35 + 12.50"
export const formatExpr = (expr: string) => expr.replace(/[+−×÷]/g, ' $& ').trim()

export function pressKey(state: CalcState, key: CalcKey): CalcState {
  if (key === 'C') return CALC_START

  if (key === '=') {
    const result = evaluate(state.expr)
    if (state.expr === '' || state.solved !== null) return state
    return { expr: result === null ? '' : formatResult(result), solved: formatExpr(state.expr) }
  }

  const startsNew = state.solved !== null && /[\d.⌫]/.test(key)
  const expr = startsNew ? '' : state.expr
  const next = (e: string): CalcState => ({ expr: e, solved: null })

  // Not leaving a lone minus sign behind.
  if (key === '⌫') return next(expr.slice(0, -1).replace(/^-$/, ''))
  const last = expr.slice(-1)
  if (isOperator(key)) {
    if (expr === '') return state
    return next((isOperator(last) ? expr.slice(0, -1) : expr) + key)
  }
  if (key === '%') return /[\d.]/.test(last) ? next(expr + '%') : state

  // A digit or the point, added to the number being typed.
  if (last === '%') return state
  const number = expr.slice(expr.search(/[\d.]*$/))
  if (key === '.') {
    return number.includes('.') ? state : next(expr + (number === '' ? '0.' : '.'))
  }
  if (number === '0') return next(expr.slice(0, -1) + key)
  const full = number.includes('.') ? /\.\d\d$/.test(number) : number.length >= 6
  return full ? state : next(expr + key)
}
