import { describe, expect, it } from 'vitest'
import {
  birthdayDayDiff,
  birthdayStatus,
  birthdayStatusBadge,
  dateStringToParts,
  dayOptions,
  formatBirthday,
  formatBirthdayCsv,
  monthOptions,
  partsToDateString,
  shouldClaimDateWindow,
  shouldRemindBirthday,
} from './birthday'

const at = (month: number, day: number) => new Date(2026, month - 1, day)

describe('birthday dates', () => {
  it('offers every day and month', () => {
    expect(dayOptions()).toHaveLength(31)
    expect(monthOptions()[11]).toEqual({ value: 12, label: 'December' })
  })

  it('converts to and from the stored date', () => {
    expect(partsToDateString({ day: 6, month: 7 })).toBe('2000-07-06')
    expect(partsToDateString({ day: 6, month: null })).toBeNull()
    expect(partsToDateString({ day: null, month: 7 })).toBeNull()
    expect(dateStringToParts('2000-07-06')).toEqual({ day: 6, month: 7 })
    expect(dateStringToParts('bad')).toEqual({ day: null, month: null })
  })

  it('formats for display and CSV', () => {
    expect(formatBirthday('2000-03-15')).toBe('15 March')
    expect(formatBirthday(null)).toBe('—')
    expect(formatBirthday('bad')).toBe('—')
    expect(formatBirthdayCsv('2000-07-06')).toBe('06/07')
    expect(formatBirthdayCsv(null)).toBe('')
  })
})

describe('birthday window', () => {
  it.each([
    ['2000-06-20', at(6, 15), 5],
    ['2000-06-10', at(6, 15), -5],
    ['2000-01-02', at(12, 30), 3],
    ['2000-12-30', at(1, 2), -3],
  ])('%s is %s days away', (birthday, today, diff) =>
    expect(birthdayDayDiff(birthday, today)).toBe(diff),
  )

  it('has no distance without a readable birthday', () => {
    expect(birthdayDayDiff(null, at(6, 15))).toBeNull()
    expect(birthdayDayDiff('bad', at(6, 15))).toBeNull()
  })

  it('opens and closes on the edge days', () => {
    const open = (today: Date) => shouldClaimDateWindow('2000-06-15', null, today, 7, 3)
    expect([open(at(6, 7)), open(at(6, 8)), open(at(6, 18)), open(at(6, 19))]).toEqual([
      false,
      true,
      true,
      false,
    ])
  })

  it('is once per calendar year', () => {
    expect(shouldRemindBirthday('2000-06-15', 2026, at(6, 15), 7, 7)).toBe(false)
    expect(shouldRemindBirthday('2000-06-15', 2025, at(6, 15), 7, 7)).toBe(true)
    expect(shouldRemindBirthday(null, null, at(6, 15), 7, 7)).toBe(false)
  })

  it.each([
    [at(6, 15), null, 'today', '🎂 Birthday today'],
    [at(6, 12), null, 'upcoming', '🎂 Birthday soon'],
    [at(6, 18), null, 'recent', '🎂 Recent birthday'],
    [at(6, 15), 2026, 'claimed', '✓ Claimed'],
    [at(9, 1), null, 'none', undefined],
  ])('on %s (claimed %s) is %s', (today, claimed, status, label) => {
    const result = birthdayStatus('2000-06-15', claimed, today, 7, 7)
    expect(result).toBe(status)
    expect(birthdayStatusBadge(result)?.label).toBe(label)
  })
})
