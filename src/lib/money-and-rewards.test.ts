import { describe, expect, it } from 'vitest'
import {
  formatDateTime,
  localDateFromInput,
  localDayRangeISO,
  startOfLocalDayISO,
  toDateInputValue,
} from './day'
import { centsToInputValue, formatMoney, formatMoneyCents, parseAmountToCents } from './money'
import { activeRefund, mainMethod, sumCents } from './payment'
import { amountAfterReward, formatReward } from './reward'
import { refund } from '../test/fixtures'
import type { RewardType } from '../types'

describe('amountAfterReward', () => {
  it.each<[number, RewardType, number, number, string]>([
    // price, type, value, to pay
    [2080, 'percent', 50, 1000, '10.40 rounds down'],
    [2100, 'percent', 50, 1100, '10.50 rounds up'],
    [2100, 'percent', 20, 1700, '16.80 rounds up'],
    [2098, 'percent', 50, 1000, '10.49 rounds down'],
    [4550, 'fixed', 10, 3600, '35.50 rounds up'],
    [4549, 'fixed', 10, 3500, '35.49 rounds down'],
    [4500, 'fixed', 12.5, 3300, 'a reward with cents'],
    [3000, 'percent', 33.33, 2000, 'a percent with decimals'],
    [800, 'fixed', 10, 0, 'never below zero'],
    [1000, 'fixed', 10, 0, 'covers it exactly'],
    [5000, 'percent', 100, 0, 'free'],
    [1060, 'percent', 1, 1000, 'a tiny discount still rounds down'],
    [1055, 'percent', 1, 1000, '10.44'],
    [1070, 'percent', 1, 1070, 'rounding up never charges more than the price'],
    [0, 'percent', 20, 0, 'nothing typed yet'],
  ])('%i cents, %s %d -> %i (%s)', (price, type, value, toPay) => {
    expect(amountAfterReward(price, type, value)).toBe(toPay)
  })

  it('is always a whole dollar from 0 to the price, or the price itself', () => {
    for (let price = 0; price <= 99_999; price += 7) {
      for (const pct of [5, 10, 15, 20, 33, 50]) {
        const toPay = amountAfterReward(price, 'percent', pct)
        expect(toPay).toBeGreaterThanOrEqual(0)
        expect(toPay).toBeLessThanOrEqual(price)
        expect(toPay % 100 === 0 || toPay === price).toBe(true)
      }
    }
  })
})

it('formats rewards', () => {
  expect(formatReward('fixed', 10)).toBe('$10 off')
  expect(formatReward('percent', 20)).toBe('20% off')
})

describe('money', () => {
  it('formats dollars and cents', () => {
    expect(formatMoney(1240)).toBe('$1,240')
    expect(formatMoneyCents(4550)).toBe('$45.50')
    expect(centsToInputValue(4505)).toBe('45.05')
  })

  it.each([
    ['45', 4500],
    ['45.5', 4550],
    ['$1,045.50', 104_550],
    ['0', null],
    ['-5', null],
    ['1.234', null],
    ['abc', null],
    ['', null],
    ['99999999999999999', null],
  ])('reads %j as %s cents', (text, cents) => expect(parseAmountToCents(text)).toBe(cents))
})

describe('payment helpers', () => {
  const part = (method: 'cash' | 'card', amountCents: number) => ({
    id: method,
    method,
    amountCents,
  })

  it('adds up', () => {
    expect(sumCents([])).toBe(0)
    expect(sumCents([part('cash', 100), part('card', 250)])).toBe(350)
  })

  it('starts a refund on the way most was paid, cash on a tie', () => {
    expect(mainMethod([part('cash', 100), part('card', 250)])).toBe('card')
    expect(mainMethod([part('cash', 300), part('card', 250)])).toBe('cash')
    expect(mainMethod([part('cash', 250), part('card', 250)])).toBe('cash')
  })

  it('finds the refund in force, skipping undone ones', () => {
    const undone = refund({ id: 'old', undoneAt: '2026-06-15T06:00:00Z' })
    expect(activeRefund([undone])).toBeUndefined()
    expect(activeRefund([undone, refund()])?.id).toBe('r1')
  })
})

describe('days', () => {
  it('bounds a local day', () => {
    const { start, end } = localDayRangeISO(new Date(2026, 5, 15, 18, 30))
    expect(new Date(start)).toEqual(new Date(2026, 5, 15))
    expect(new Date(end)).toEqual(new Date(2026, 5, 16))
    expect(startOfLocalDayISO(new Date(2026, 5, 15, 18, 30))).toBe(start)
  })

  it('keeps the day when the clocks change (23 and 25 hours)', () => {
    const hours = (d: Date) => {
      const r = localDayRangeISO(d)
      return (Date.parse(r.end) - Date.parse(r.start)) / 3_600_000
    }
    expect(hours(new Date(2026, 9, 4))).toBe(23)
    expect(hours(new Date(2026, 3, 5))).toBe(25)
  })

  it('reads and writes date inputs as local days', () => {
    expect(toDateInputValue(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(localDateFromInput('2026-01-05')).toEqual(new Date(2026, 0, 5))
    expect(localDateFromInput('5/1/2026')).toBeNull()
  })

  it('formats a date and time', () => {
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime('nope')).toBe('—')
    expect(formatDateTime(new Date(2026, 5, 15, 14, 5).toISOString())).toContain('14:05')
  })
})
