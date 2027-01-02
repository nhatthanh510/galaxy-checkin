import { describe, expect, it } from 'vitest'
import {
  CALC_START,
  evaluate,
  formatExpr,
  formatResult,
  pressKey,
  type CalcKey,
} from './calculator'

const type = (keys: string) => [...keys].reduce((s, k) => pressKey(s, k as CalcKey), CALC_START)

describe('evaluate', () => {
  it.each([
    ['', 0],
    ['58', 58],
    ['35+12.50+10', 57.5],
    ['35+', 35],
    ['100−20×2', 60],
    ['2+3×4−6÷2', 11],
    ['50−10%', 45],
    ['50+10%', 55],
    ['50×10%', 5],
    ['10%', 0.1],
    ['0.1+0.2', 0.3],
    ['1.005×1', 1.01],
    ['10÷3', 3.33],
    ['-5+8', 3],
  ])('%s = %s', (expr, result) => expect(evaluate(expr)).toBe(result))

  it.each(['5÷0', '0÷0', '999999×999999'])('%s has no result', (expr) =>
    expect(evaluate(expr)).toBeNull(),
  )
})

it('formats results and sums', () => {
  expect([58, 46.4, -5].map(formatResult)).toEqual(['58', '46.40', '-5'])
  expect(formatExpr('35+12.50')).toBe('35 + 12.50')
})

describe('pressKey', () => {
  it.each([
    ['35+12.5', '35+12.5'],
    ['007', '7'], // no leading zeros
    ['.5', '0.5'],
    ['5+.5', '5+0.5'],
    ['1.2.3', '1.23'], // one point a number
    ['1.999', '1.99'], // two decimals
    ['12345678', '123456'], // six digits
    ['+5', '5'], // can't start with an operator
    ['5+×3', '5×3'], // the last operator wins
    ['5+%', '5+'], // a percentage needs a number
    ['10%5', '10%'],
    ['10%%', '10%'],
    ['10%+5', '10%+5'],
    ['12⌫', '1'],
    ['⌫', ''],
    ['12+3C', ''],
  ])('%s types %s', (keys, expr) => expect(type(keys)).toEqual({ expr, solved: null }))

  it('= shows the result, and the next key starts again or carries on', () => {
    expect(type('35+23=')).toEqual({ expr: '58', solved: '35 + 23' })
    expect(type('35+23==')).toEqual(type('35+23='))
    expect(type('35+23=7').expr).toBe('7')
    expect(type('35+23=⌫').expr).toBe('')
    expect(type('35+23=+2=').expr).toBe('60')
  })

  it('= with no sum does nothing, and with no answer leaves it empty', () => {
    expect(type('=')).toEqual(CALC_START)
    expect(type('5÷0=')).toEqual({ expr: '', solved: '5 ÷ 0' })
    expect(type('5÷0=+7').expr).toBe('7')
  })

  it('does not leave a lone minus sign when a negative result is deleted', () => {
    expect(type('5−8=+⌫').expr).toBe('-3')
    expect(type('5−8=+⌫⌫').expr).toBe('')
  })
})
