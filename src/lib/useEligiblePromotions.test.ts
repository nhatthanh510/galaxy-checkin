import { waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Customer, LoyaltyProgramRow } from '../types'
import { db } from '../test/fakeSupabase'
import {
  bigSpender,
  birthdayProgram,
  customer,
  program,
  settingsRow,
  welcomeOffer,
} from '../test/fixtures'
import { renderQuery } from '../test/render'
import { useEligiblePromotions } from './useEligiblePromotions'

// The birthday window and the once-a-year rule go by today's date.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 15) }))
afterEach(() => void vi.useRealTimers())

async function offers(who: Customer | null, programs: LoyaltyProgramRow[], settings = true) {
  db.tables = {
    loyalty_program: programs,
    app_settings: settings ? [settingsRow] : new Error('no'),
  }
  const { result, client } = renderQuery(() => useEligiblePromotions(who))
  await waitFor(() => expect(client.isFetching()).toBe(0))
  return result.current
}

describe('useEligiblePromotions', () => {
  it('offers nothing without a customer', async () => {
    expect(await offers(null, [program()])).toEqual([])
  })

  it('offers a points reward from exactly the threshold', async () => {
    const both = [program(), bigSpender, program({ id: 'zero', points_per_reward: 0 })]
    expect(await offers(customer({ pointsBalance: 9 }), both)).toEqual([])
    expect(await offers(customer({ pointsBalance: 10 }), both)).toMatchObject([
      { programId: 'p10', highlight: '$10 off', pointsCost: 10, stampsYear: false },
    ])
    expect(await offers(customer({ pointsBalance: 20 }), both)).toHaveLength(2)
  })

  describe('birthday', () => {
    const born = (over: Partial<Customer> = {}) => customer({ birthday: '2000-06-15', ...over })

    it.each([
      ['new', 10],
      ['regular', 15],
      ['vip', 20],
    ] as const)('gives a %s customer %i%%, not the program value', async (tier, pct) => {
      for (const settings of [true, false]) {
        expect(await offers(born({ tier }), [birthdayProgram], settings)).toMatchObject([
          { rewardType: 'percent', rewardValue: pct, highlight: `${pct}% off`, stampsYear: true },
        ])
      }
    })

    it('is not for a first visit, outside the window, or twice a year', async () => {
      expect(await offers(born({ visitCount: 1 }), [birthdayProgram])).toEqual([])
      expect(await offers(born({ birthday: '2000-09-15' }), [birthdayProgram])).toEqual([])
      expect(await offers(born({ birthdayRedeemedYear: 2026 }), [birthdayProgram])).toEqual([])
      expect(await offers(born({ birthdayRedeemedYear: 2025 }), [birthdayProgram])).toHaveLength(1)
    })

    it('ignores a date window with no anchor', async () => {
      expect(await offers(born(), [{ ...birthdayProgram, date_anchor: null }])).toEqual([])
    })
  })

  it('offers a standing promo once a year', async () => {
    expect(await offers(customer(), [welcomeOffer])).toMatchObject([
      { rewardValue: 50, pointsCost: 0, actionLabel: 'Claim' },
    ])
    expect(await offers(customer({ birthdayRedeemedYear: 2026 }), [welcomeOffer])).toEqual([])
  })
})
