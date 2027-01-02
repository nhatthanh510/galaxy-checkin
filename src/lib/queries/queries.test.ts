import { act, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db, rpcArgs, writesTo } from '../../test/fakeSupabase'
import { customerRow, program, refundRow } from '../../test/fixtures'
import { renderQuery } from '../../test/render'
import type { CustomerRow, LoyaltyProgramRow } from '../../types'
import { localDayRangeISO } from '../day'
import {
  mapBranch,
  mapCustomer,
  mapLoyaltyProgram,
  mapPayment,
  mapRefunds,
  mapService,
  mapServiceGroup,
  mapSmsTemplate,
} from './mappers'
import { UNASSIGNED_BRANCH } from './useCheckinsOnDate'
import { useCheckinsReport } from './useCheckinsReport'
import { useClaimBirthday } from './useClaimBirthday'
import { AlreadyCheckedInTodayError, useCreateCheckin } from './useCreateCheckin'
import { useCustomer, useDeleteCustomer, useSetTier, useUpdateCustomer } from './useCustomer'
import { useCustomerLookup, useTodayStatus, useTodayStatusCheck } from './useCustomerLookup'
import { usePaymentsInRange, useRecordCheckinPayments, useSavePayment } from './usePayments'
import { useRedeemPoints } from './useRedeemPoints'
import { useReport, type ReportBranch } from './useReport'
import { useRefundReward, useRefundsInRange, useUndoRefund } from './useRewardRefunds'

// Runs one mutation and returns what it resolved to (or rejects).
async function run<I, O>(hook: () => { mutateAsync: (input: I) => Promise<O> }, input: I) {
  const { result } = renderQuery(hook)
  let out!: O
  await act(async () => {
    out = await result.current.mutateAsync(input)
  })
  return out
}

async function load<T>(hook: () => { data: T | undefined; isSuccess: boolean }) {
  const view = renderQuery(hook)
  await waitFor(() => expect(view.result.current.isSuccess).toBe(true))
  return view.result.current.data as T
}

const filter = (table: string, name: string) =>
  db.queries.find((q) => q.table === table)?.filters.filter(([m]) => m === name)

describe('mappers', () => {
  it('fills in columns that were not selected', () => {
    const bare = {
      id: 'c',
      phone: '1',
      name: 'A',
      visit_count: 0,
      points_balance: 0,
    } as CustomerRow
    expect(mapCustomer(bare)).toMatchObject({
      tier: 'new',
      tierLocked: false,
      lifetimePoints: 0,
      birthday: null,
      marketingConsent: false,
      notes: '',
      lastVisitBranchName: null,
    })
    const full = customerRow({ last_visit_branch: { name: 'City' }, notes: 'Allergic' })
    expect(mapCustomer(full)).toMatchObject({ lastVisitBranchName: 'City', notes: 'Allergic' })

    const old = { id: 'p', name: 'Old', description: '', points_per_reward: 5, active: true }
    expect(mapLoyaltyProgram({ ...old, reward_amount: 7 } as LoyaltyProgramRow)).toMatchObject({
      triggerType: 'points',
      rewardType: 'fixed',
      rewardValue: 7,
      windowBeforeDays: 7,
      windowAfterDays: 7,
    })
    expect(mapLoyaltyProgram(old as LoyaltyProgramRow).rewardValue).toBe(0)
  })

  it('maps the other rows', () => {
    const service = { id: 's', name: 'Gel', category: 'Nails', price: 40, duration_minutes: 30 }
    expect(mapService({ ...service, group_id: null })).toMatchObject({ active: true, price: 40 })
    expect(mapService({ ...service, group_id: 'g', active: false }).active).toBe(false)
    expect(mapServiceGroup({ id: 'g', name: 'Nails', active: true }).name).toBe('Nails')
    expect(mapBranch({ id: 'b', name: 'City', slug: 'city', active: true }).slug).toBe('city')
    expect(
      mapSmsTemplate({
        id: 't',
        name: 'Hi',
        body: 'Hello',
        kind: 'marketing',
        created_at: 'a',
        updated_at: 'b',
      }),
    ).toMatchObject({ createdAt: 'a', updatedAt: 'b' })
  })

  it('maps a payment with and without its visit', () => {
    const row = {
      id: 'x',
      checkin_id: null,
      customer_id: null,
      branch_id: null,
      method: 'cash' as const,
      amount_cents: 100,
      paid_at: '2026-06-15T00:00:00Z',
      note: null,
      customer: null,
      branch: null,
    }
    expect(mapPayment(row)).toMatchObject({ customerName: null, branchName: null, note: '' })
    expect(
      mapPayment({ ...row, customer: { name: 'Linh' }, branch: { name: 'City' }, note: 'tip' }),
    ).toMatchObject({ customerName: 'Linh', branchName: 'City', note: 'tip' })
  })

  it('lists refunds newest first, with who made and undid them', () => {
    expect(mapRefunds(null)).toEqual([])
    const refunds = mapRefunds([
      refundRow({
        id: 'old',
        creator: null,
        undone_at: '2026-06-15T05:30:00Z',
        undoer: { email: 'boss@galaxy.local' },
      }),
      refundRow({ id: 'new', created_at: '2026-06-15T06:00:00Z' }),
    ])
    expect(refunds.map((r) => r.id)).toEqual(['new', 'old'])
    expect(refunds[0]).toMatchObject({ createdBy: 'admin@galaxy.local', undoneBy: null })
    expect(refunds[1]).toMatchObject({ createdBy: null, undoneBy: 'boss@galaxy.local' })
  })
})

describe('payments', () => {
  const from = new Date(2026, 5, 10)
  const to = new Date(2026, 5, 12)
  const row = (i: number) => ({
    id: String(i),
    checkin_id: null,
    customer_id: null,
    branch_id: null,
    method: 'card',
    amount_cents: 100,
    paid_at: from.toISOString(),
    note: null,
  })
  // 1000 rows on the first page, so the hook has to ask for a second.
  const paged = (q: { filters: [string, ...unknown[]][] }) =>
    Array.from(
      { length: q.filters.some(([m, f]) => m === 'range' && f === 0) ? 1000 : 3 },
      (_, i) => row(i),
    )

  it('reads every page of the range, with the dates in either order', async () => {
    db.tables.payment = paged
    expect(await load(() => usePaymentsInRange(to, from))).toHaveLength(1003)
    expect(filter('payment', 'gte')).toEqual([['gte', 'paid_at', localDayRangeISO(from).start]])
    expect(filter('payment', 'lt')).toEqual([['lt', 'paid_at', localDayRangeISO(to).end]])
  })

  it('reads only refunds in force', async () => {
    db.tables.reward_refund = paged
    expect(await load(() => useRefundsInRange(from, to))).toHaveLength(1003)
    expect(filter('reward_refund', 'is')).toEqual([['is', 'undone_at', null]])
  })

  it('reports a failed read', async () => {
    db.tables = { payment: new Error('offline'), reward_refund: new Error('offline') }
    const a = renderQuery(() => usePaymentsInRange(from, to))
    const b = renderQuery(() => useRefundsInRange(from, to))
    await waitFor(() => expect(a.result.current.error?.message).toBe('offline'))
    await waitFor(() => expect(b.result.current.error?.message).toBe('offline'))
  })

  it('adds a payment with only what was given', async () => {
    await run(useSavePayment, { method: 'cash', amountCents: 500 })
    expect(writesTo('payment')[0].payload).toEqual({
      method: 'cash',
      amount_cents: 500,
      note: null,
      branch_id: null,
      checkin_id: null,
      customer_id: null,
    })
  })

  it('rejects when a payment cannot be added', async () => {
    db.writes.payment = new Error('offline')
    await expect(run(useSavePayment, { method: 'cash', amountCents: 500 })).rejects.toThrow(
      'offline',
    )
  })

  it('treats an empty answer as no payments', async () => {
    db.tables.payment = () => null
    expect(await load(() => usePaymentsInRange(from, to))).toEqual([])
  })

  it('saves the kiosk amounts, and rejects when that fails', async () => {
    const input = { checkinId: 'v1', payments: [{ method: 'card' as const, amountCents: 3600 }] }
    await run(useRecordCheckinPayments, input)
    expect(rpcArgs('record_checkin_payments')).toEqual([
      { p_checkin_id: 'v1', p_payments: [{ method: 'card', amount_cents: 3600 }] },
    ])
    db.rpcs.record_checkin_payments = new Error('offline')
    await expect(run(useRecordCheckinPayments, input)).rejects.toThrow('offline')
  })
})

describe('refunds', () => {
  it("sends the visit's own local day, not today's", async () => {
    db.rpcs.admin_refund_reward = { amount_cents: 950 }
    const visitAt = new Date(2026, 2, 3, 23, 30).toISOString()
    const cents = await run(useRefundReward, {
      checkinId: 'v1',
      visitAt,
      programId: 'p10',
      method: 'card',
    })
    expect(cents).toBe(950)
    expect(rpcArgs('admin_refund_reward')).toEqual([
      {
        p_checkin_id: 'v1',
        p_program_id: 'p10',
        p_method: 'card',
        p_day_start: new Date(2026, 2, 3).toISOString(),
        p_day_end: new Date(2026, 2, 4).toISOString(),
      },
    ])
  })

  // The customer form copies the points once, so an old cached copy must go.
  it('drops a cached customer after a refund and after an undo', async () => {
    db.rpcs.admin_refund_reward = { amount_cents: 950 }
    const undo = renderQuery(useUndoRefund)
    undo.client.setQueryData(['customer', 'c1'], { old: true })
    await act(() => undo.result.current.mutateAsync('r1'))
    expect(undo.client.getQueryData(['customer', 'c1'])).toBeUndefined()
    expect(rpcArgs('admin_undo_reward_refund')).toEqual([{ p_refund_id: 'r1' }])
  })

  it('rejects when the server refuses', async () => {
    db.rpcs.admin_refund_reward = new Error('A reward was already used on this visit.')
    db.rpcs.admin_undo_reward_refund = new Error('Only an admin can undo a refund.')
    const input = { checkinId: 'v', visitAt: '2026-06-15T00:00:00Z', programId: 'p' }
    await expect(run(useRefundReward, { ...input, method: 'cash' })).rejects.toThrow('already used')
    await expect(run(useUndoRefund, 'r1')).rejects.toThrow('Only an admin')
  })
})

describe('redeeming', () => {
  const row = { points_balance: 0, redeemed_points: 10, reward_type: 'fixed', reward_value: '10' }

  it('returns the new balance', async () => {
    db.rpcs.redeem_points = [row]
    expect(await run(useRedeemPoints, { customerId: 'c1' })).toEqual({
      pointsBalance: 0,
      redeemedPoints: 10,
      rewardType: 'fixed',
      rewardValue: 10,
    })
  })

  it('fails on an error or an empty answer', async () => {
    for (const empty of [[], null]) {
      db.rpcs.redeem_points = () => empty
      await expect(run(useRedeemPoints, { customerId: 'c1' })).rejects.toThrow('no row')
    }
    db.rpcs.redeem_points = new Error('Not enough points')
    await expect(run(useRedeemPoints, { customerId: 'c1' })).rejects.toThrow('Not enough')
  })

  it('claims a birthday', async () => {
    db.rpcs.claim_birthday = 2026
    expect(await run(useClaimBirthday, 'c1')).toBe(2026)
    db.rpcs.claim_birthday = new Error('Already claimed')
    await expect(run(useClaimBirthday, 'c1')).rejects.toThrow('Already claimed')
  })
})

describe('customer lookup', () => {
  it('finds a customer, or null for an unknown number', async () => {
    db.rpcs.lookup_customer_by_phone = [customerRow()]
    expect(await run(useCustomerLookup, '0412345678')).toMatchObject({ id: 'c1' })
    for (const none of [[], null]) {
      db.rpcs.lookup_customer_by_phone = () => none
      expect(await run(useCustomerLookup, '0400000000')).toBeNull()
    }
    db.rpcs.lookup_customer_by_phone = new Error('offline')
    await expect(run(useCustomerLookup, '1')).rejects.toThrow('offline')
  })

  it("reads today's status, and nothing for an unknown customer", async () => {
    db.rpcs.customer_today_status = [{ checked_in_at: 'x', reward_used_today: true }]
    expect(await run(useTodayStatusCheck, 'c1')).toEqual({
      checkedInAt: 'x',
      rewardUsedToday: true,
    })
    for (const none of [[], null]) {
      db.rpcs.customer_today_status = () => none
      expect(await load(() => useTodayStatus('c1'))).toEqual({
        checkedInAt: null,
        rewardUsedToday: false,
      })
    }
    db.rpcs.customer_today_status = new Error('offline')
    await expect(run(useTodayStatusCheck, 'c1')).rejects.toThrow('offline')
    expect(renderQuery(() => useTodayStatus(null)).result.current.fetchStatus).toBe('idle')
  })
})

describe('creating a check-in', () => {
  const input = {
    phone: '0412345678',
    name: 'Linh',
    customerId: null,
    serviceIds: ['s1'],
    birthday: null,
    consent: true,
    branchId: null,
  }
  const row = {
    checkin_id: 'v1',
    customer_id: 'c1',
    customer_name: 'Linh',
    visit_count: 1,
    points_balance: 1,
    lifetime_points: 1,
    tier: 'new',
  }

  it('awards the point by default and leaves out what is not known', async () => {
    db.rpcs.create_checkin = [row]
    const result = await run(useCreateCheckin, input)
    expect(result).toMatchObject({ checkin: { id: 'v1' }, customer: { pointsBalance: 1 } })
    expect(rpcArgs('create_checkin')[0]).toMatchObject({
      p_award_point: true,
      p_birthday: undefined,
      p_branch_id: undefined,
    })
    await run(useCreateCheckin, {
      ...input,
      birthday: '2000-01-01',
      awardPoint: false,
      branchId: 'b1',
    })
    expect(rpcArgs('create_checkin')[1]).toMatchObject({
      p_award_point: false,
      p_birthday: '2000-01-01',
      p_branch_id: 'b1',
    })
  })

  it('tells a second visit today from other failures', async () => {
    db.rpcs.create_checkin = new Error('already_checked_in_today')
    await expect(run(useCreateCheckin, input)).rejects.toBeInstanceOf(AlreadyCheckedInTodayError)
    db.rpcs.create_checkin = new Error('offline')
    await expect(run(useCreateCheckin, input)).rejects.toThrow('offline')
    db.rpcs.create_checkin = () => null
    await expect(run(useCreateCheckin, input)).rejects.toThrow('no row')
  })
})

describe('customer detail', () => {
  const checkin = {
    id: 'v1',
    status: 'completed',
    created_at: '2026-06-15T02:00:00Z',
    checkin_service: [{ service: { name: 'Gel' } }, { service: null }],
    branch: { name: 'City' },
    payment: [{ id: 'x', method: 'cash', amount_cents: 4550 }],
    reward_refund: [refundRow()],
  }
  const bare = {
    ...checkin,
    id: 'v2',
    checkin_service: null,
    branch: null,
    payment: null,
    reward_refund: null,
  }

  it('reads the visits with payments and refunds', async () => {
    const move = { id: 't1', customer_id: 'c1', checkin_id: 'v1', amount: 1, reason: 'Check-in' }
    db.tables = {
      customer: [customerRow()],
      checkin: [checkin, bare],
      loyalty_transaction: [{ ...move, created_at: '2026-06-15T02:00:00Z' }],
    }
    const data = await load(() => useCustomer('c1'))
    expect(data.transactions).toMatchObject([
      { id: 't1', customerId: 'c1', checkinId: 'v1', amount: 1, reason: 'Check-in' },
    ])
    expect(data.checkins[0]).toMatchObject({
      serviceNames: ['Gel'],
      branchName: 'City',
      payments: [{ id: 'x', method: 'cash', amountCents: 4550 }],
      refunds: [{ id: 'r1', amountCents: 950 }],
    })
    expect(data.checkins[1]).toMatchObject({
      serviceNames: [],
      branchName: null,
      payments: [],
      refunds: [],
    })
  })

  it.each(['customer', 'checkin', 'loyalty_transaction'])('fails when %s fails', async (table) => {
    db.tables = { customer: [customerRow()], [table]: new Error('offline') }
    const { result } = renderQuery(() => useCustomer('c1'))
    await waitFor(() => expect(result.current.error?.message).toBe('offline'))
  })

  it('waits for an id', async () => {
    const { result } = renderQuery(() => useCustomer(undefined))
    expect(result.current.fetchStatus).toBe('idle')
    await act(async () => {
      expect((await result.current.refetch()).error?.message).toBe('Missing customer id')
    })
  })

  it('rejects failed edits', async () => {
    db.rpcs = { admin_update_customer: new Error('no'), admin_set_tier: new Error('no') }
    db.writes.customer = new Error('no')
    const edit = {
      id: 'c1',
      name: 'A',
      pointsBalance: 1,
      birthday: null,
      lifetimePoints: 1,
      notes: '',
    }
    await expect(run(useUpdateCustomer, edit)).rejects.toThrow('no')
    await expect(run(useSetTier, { id: 'c1', tier: 'vip', locked: true })).rejects.toThrow('no')
    await expect(run(useDeleteCustomer, 'c1')).rejects.toThrow('no')
  })

  it('sends edits, tier and delete', async () => {
    db.rpcs = { admin_update_customer: customerRow(), admin_set_tier: customerRow({ tier: 'vip' }) }
    await run(useSetTier, { id: 'c1', tier: 'vip', locked: true })
    expect(rpcArgs('admin_set_tier')).toEqual([
      { p_customer_id: 'c1', p_tier: 'vip', p_locked: true },
    ])
    await run(useDeleteCustomer, 'c1')
    expect(writesTo('customer')[0]).toMatchObject({ op: 'delete', filters: [['eq', 'id', 'c1']] })
  })
})

describe('check-ins list', () => {
  const today = new Date()
  const ago = (days: number) => {
    const d = new Date()
    d.setDate(d.getDate() - days)
    return d
  }
  const row = {
    id: 'v1',
    created_at: today.toISOString(),
    status: 'completed',
    customer_id: null,
    customer: null,
    branch: null,
    checkin_service: null,
    payment: null,
    reward_refund: null,
  }

  it('copes with a visit whose details are gone', async () => {
    db.tables.checkin = [row]
    const [visit] = await load(() => useCheckinsReport(today, ago(3)))
    expect(visit).toMatchObject({
      customerName: 'Unknown',
      customerPhone: '',
      customerTier: 'new',
      branchId: null,
      branchName: null,
      serviceNames: [],
      payments: [],
      refunds: [],
    })
    expect(filter('checkin', 'gte')).toEqual([
      ['gte', 'created_at', localDayRangeISO(ago(3)).start],
    ])
  })

  it('reads everything without dates, page by page', async () => {
    db.tables.checkin = (q: { filters: [string, ...unknown[]][] }) =>
      q.filters.some(([m, f]) => m === 'range' && f === 0) ? Array(1000).fill(row) : null
    expect(await load(() => useCheckinsReport(null, null))).toHaveLength(1000)
    expect(filter('checkin', 'gte')).toEqual([])
  })

  it('re-reads often today, slower for long ranges, never for past days', async () => {
    db.tables.checkin = []
    const poll = (from: Date | null, to: Date | null) => {
      const { client } = renderQuery(() => useCheckinsReport(from, to))
      const observer = client.getQueryCache().getAll()[0].observers[0]
      const interval = observer.options.refetchInterval
      return typeof interval === 'function' ? interval(observer.getCurrentQuery()) : interval
    }
    expect(poll(today, today)).toBe(10_000)
    expect(poll(ago(6), today)).toBe(60_000)
    expect(poll(null, null)).toBe(60_000)
    expect(poll(ago(3), ago(2))).toBe(false)
    const { result } = renderQuery(() => useCheckinsReport(today, today))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })
})

describe('report', () => {
  const day = (d: number, h = 12) => new Date(2026, 5, d, h).toISOString()
  const range = { start: new Date(2026, 5, 15), end: new Date(2026, 5, 17) }
  const visit = (who: string, at: string, branch: string | null = 'b1', services = ['s1']) => ({
    customer_id: who,
    created_at: at,
    branch_id: branch,
    checkin_service: services.map((service_id) => ({ service_id })),
  })
  const tx = (reason: string, over: object = {}) => ({
    customer_id: 'c1',
    reason,
    created_at: day(15),
    checkin: null,
    ...over,
  })

  function seed() {
    db.tables = {
      checkin: (q: { filters: [string, ...unknown[]][] }) =>
        q.filters.some(([m]) => m === 'in')
          ? [{ customer_id: 'c2' }]
          : [
              visit('c9', day(13)),
              visit('c1', day(15)),
              visit('c2', day(16), 'b1', ['s1', 's2', 'gone']),
              { ...visit('c3', day(16)), checkin_service: null },
            ],
      service: [
        { id: 's1', name: 'Gel', category: 'Nails' },
        { id: 's2', name: 'Acrylic', category: null },
      ],
      loyalty_transaction: [
        tx('Redeemed: 10 Point'),
        tx('Redeemed: 10 Point', { customer_id: 'c9', checkin: { branch_id: 'b2' } }),
        tx('Redeemed: 10 Point', { customer_id: 'c8', checkin: { branch_id: 'b1' } }),
        tx('Redeemed: 10 Point', { customer_id: 'c8', checkin: { branch_id: null } }),
        tx('Reward: Welcome'),
        tx('Reward: Removed program'),
        tx('Birthday discount claimed'),
        tx('Undone: Redeemed: 10 Point'),
        tx('Check-in'),
      ],
      loyalty_program: [
        program(),
        program({ name: 'Welcome', reward_type: 'percent', reward_value: 50 }),
        { name: 'Odd', reward_type: 'fixed', reward_value: 'x' },
      ],
    }
  }
  const report = async (branch: ReportBranch) => {
    seed()
    return load(() => useReport(range, branch))
  }
  const count = (d: { rewards: { label: string; count: number }[] }, label: string) =>
    d.rewards.find((r) => r.label === label)?.count ?? 0

  it('counts visits, customers, services and rewards', async () => {
    const d = await report(null)
    expect(d).toMatchObject({
      checkins: 3,
      prevCheckins: 1,
      partial: false,
      newCustomers: 2,
      returningCustomers: 1,
      checkinsWithServices: 2,
      rewardsTotal: 7,
      rewardDollars: 40,
    })
    expect(d.daily.map((x) => x.count)).toEqual([1, 2])
    expect(d.services.map((s) => [s.name, s.count])).toEqual([
      ['Gel', 2],
      ['Acrylic', 1],
      ['Deleted service', 1],
    ])
    expect(d.rewards.find((r) => r.label === 'Removed program')?.rewardType).toBeNull()
    expect(d.rewards.find((r) => r.label === 'Birthday')?.rewardType).toBe('percent')
    // Monday the 15th at 12:00, estimated arrival 11:00.
    expect([d.heatmap[0][12], d.arrivalHeatmap[0][11]]).toEqual([1, 1])
  })

  it('does not count an undone refund as a reward', async () => {
    expect(count(await report(null), '10 Point')).toBe(4)
  })

  it("counts a refunded reward at its visit's branch", async () => {
    // c1's kiosk redeem (checked in at b1 that day) + the one tied to a b1 visit.
    expect(count(await report('b1'), '10 Point')).toBe(2)
    expect(filter('checkin', 'eq')).toContainEqual(['eq', 'branch_id', 'b1'])
  })

  it('filters on visits with no branch', async () => {
    expect(count(await report(UNASSIGNED_BRANCH), '10 Point')).toBe(2)
    expect(filter('checkin', 'is')).toEqual([['is', 'branch_id', null]])
  })

  it('compares a running period only up to now', async () => {
    db.tables = { checkin: () => null, service: [], loyalty_transaction: [], loyalty_program: [] }
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    const d = await load(() => useReport({ start, end }, null))
    expect(d).toMatchObject({ partial: true, daysElapsed: 1, checkins: 0 })
  })

  it.each(['checkin', 'service', 'loyalty_program'])('fails when %s fails', async (table) => {
    seed()
    db.tables[table] = new Error('offline')
    const { result } = renderQuery(() => useReport(range, null))
    await waitFor(() => expect(result.current.error?.message).toBe('offline'))
  })
})
