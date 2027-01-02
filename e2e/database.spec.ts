import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'
import { amountAfterReward } from '../src/lib/reward'
import {
  createCustomer,
  createProgram,
  createVisit,
  lastJson,
  points,
  refunds,
  rows,
} from './support/db'
import { ADMIN_STATE, LOCAL_SUPABASE_URL, STAFF_STATE } from './support/env'
import { expect, test } from './support/test'

// What the database itself allows, whatever the screens do.

// A client signed in like the saved browser state (none = the public key only).
function clientFor(state?: string) {
  const key =
    process.env.VITE_SUPABASE_ANON_KEY ?? loadEnv('development', '.').VITE_SUPABASE_ANON_KEY
  let token: string | undefined
  if (state) {
    const saved = JSON.parse(readFileSync(state, 'utf8')) as {
      origins: { localStorage: { name: string; value: string }[] }[]
    }
    const item = saved.origins[0].localStorage.find((i) => i.name.endsWith('-auth-token'))
    token = (JSON.parse(item!.value) as { access_token: string }).access_token
  }
  return createClient(LOCAL_SUPABASE_URL, key, {
    auth: { persistSession: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : {},
  })
}

function paidVisit() {
  const customer = createCustomer({ points_balance: 30 })
  const at = new Date()
  const checkinId = createVisit(customer, [{ method: 'cash', cents: 4550 }], { at })
  const [{ id: programId }] = rows<{ id: string }>(
    `select id from loyalty_program where name = 'E2E Ten'`,
  )
  const args = {
    p_checkin_id: checkinId,
    p_program_id: programId,
    p_method: 'cash',
    p_day_start: new Date(at.getTime() - 60_000).toISOString(),
    p_day_end: new Date(at.getTime() + 60_000).toISOString(),
  }
  return { customer, checkinId, args }
}

for (const [who, state] of [
  ['staff', STAFF_STATE],
  ['the public key', undefined],
] as const) {
  test(`${who} can't refund, undo, read or write refunds`, async () => {
    const { customer, checkinId, args } = paidVisit()
    const admin = await clientFor(ADMIN_STATE).rpc('admin_refund_reward', args)
    expect(admin.error).toBeNull()

    const client = clientFor(state)
    const second = paidVisit()
    expect((await client.rpc('admin_refund_reward', second.args)).error).not.toBeNull()
    const undo = { p_refund_id: (admin.data as { id: string }).id }
    expect((await client.rpc('admin_undo_reward_refund', undo)).error).not.toBeNull()
    for (const table of ['reward_refund', 'payment'])
      expect((await client.from(table).select('id')).data ?? []).toEqual([])
    const write = await client
      .from('reward_refund')
      .insert({ checkin_id: checkinId, label: 'x', method: 'cash', amount_cents: 1 })
    expect(write.error).not.toBeNull()

    expect(refunds(customer)).toMatchObject([{ undone: false }])
    expect(points(second.customer)).toBe(30)
  })
}

test('even an admin can only change refunds through the functions', async () => {
  const { customer, args } = paidVisit()
  const admin = clientFor(ADMIN_STATE)
  await admin.rpc('admin_refund_reward', args)
  await admin.from('reward_refund').update({ amount_cents: 1 }).eq('customer_id', customer.id)
  await admin.from('reward_refund').delete().eq('customer_id', customer.id)
  expect(refunds(customer)).toMatchObject([{ amount_cents: 950 }])
})

test('refusals, and an undo sent twice', async () => {
  const admin = clientFor(ADMIN_STATE)
  const { customer, args } = paidVisit()
  const refuse = async (change: Record<string, unknown>, message: string) =>
    expect(
      (await admin.rpc('admin_refund_reward', { ...args, ...change })).error?.message,
    ).toContain(message)
  await refuse({ p_method: 'cheque' }, 'Choose cash or card')
  await refuse({ p_day_start: args.p_day_end }, 'does not match this check-in')
  await refuse({ p_checkin_id: createVisit(customer, []) }, 'no payment to refund')
  await refuse(
    { p_program_id: createProgram({ name: 'E2E Off', active: false }) },
    'no longer active',
  )
  await refuse(
    { p_program_id: createProgram({ name: 'E2E Dear', points_per_reward: 99 }) },
    'Not enough points',
  )
  expect(points(customer)).toBe(30)

  const { data } = await admin.rpc('admin_refund_reward', args)
  await refuse({}, 'already used on this visit')
  const undo = { p_refund_id: (data as { id: string }).id }
  await admin.rpc('admin_undo_reward_refund', undo)
  await admin.rpc('admin_undo_reward_refund', undo)
  expect(points(customer)).toBe(30) // given back once
})

// The kiosk works the amount out in TypeScript, a refund in SQL.
test('the kiosk and the database round every price the same way', async () => {
  const prices = [1, 49, 50, 51, 99, 100, 800, 1000, 1049, 1050, 1070, 2080, 2098, 2100, 4549, 4550]
  prices.push(...Array.from({ length: 60 }, (_, i) => 1234 + i * 1637))
  const rewards = [
    ['fixed', 10],
    ['fixed', 12.5],
    ['percent', 1],
    ['percent', 15],
    ['percent', 33.33],
    ['percent', 50],
    ['percent', 100],
  ] as const
  const customer = createCustomer({ points_balance: 1_000_000 })
  const cases = rewards.flatMap(([type, value]) => prices.map((price) => ({ type, value, price })))
  // Runs the real function for each case, then rolls everything back.
  const fromSql = lastJson<number[]>(`
    begin;
    select set_config('request.jwt.claims',
      json_build_object('sub', (select id from profile where email = 'admin@galaxy.local'))::text, true);
    create temp table answer (n serial, to_pay int) on commit drop;
    do $$
    declare c jsonb; v uuid; p uuid; r int; i int := 0;
    begin
      for c in select * from jsonb_array_elements('${JSON.stringify(cases)}') loop
        i := i + 1;
        insert into loyalty_program (name, description, trigger_type, points_per_reward, reward_type, reward_value, active)
          values ('E2E R' || i, '', 'points', 1, (c->>'type')::reward_type, (c->>'value')::numeric, true) returning id into p;
        insert into checkin (customer_id, status, created_at)
          values ('${customer.id}', 'completed', now() - i * interval '1 day') returning id into v;
        insert into payment (checkin_id, customer_id, method, amount_cents)
          values (v, '${customer.id}', 'cash', (c->>'price')::int);
        begin
          select (c->>'price')::int - amount_cents into r from admin_refund_reward(
            v, p, 'cash', now() - i * interval '1 day' - interval '1 hour', now() - i * interval '1 day' + interval '1 hour');
        exception when raise_exception then
          if sqlerrm <> 'This reward takes nothing off this payment.' then raise; end if;
          r := (c->>'price')::int;
        end;
        insert into answer (to_pay) values (r);
      end loop;
    end $$;
    select json_agg(to_pay order by n) from answer;
    rollback;
  `)
  const fromApp = cases.map((c) => amountAfterReward(c.price, c.type, c.value))
  expect(fromSql).toEqual(fromApp)
})
