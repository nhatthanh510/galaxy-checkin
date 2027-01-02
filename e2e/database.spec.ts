import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'
import { createCustomer, createVisit, payments } from './support/db'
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

for (const [who, state] of [
  ['staff', STAFF_STATE],
  ['the public key', undefined],
] as const) {
  test(`${who} can't read or change payments`, async () => {
    const customer = createCustomer()
    const checkinId = createVisit(customer, [{ method: 'cash', cents: 4550 }])
    const client = clientFor(state)
    expect((await client.from('payment').select('id')).data ?? []).toEqual([])
    const write = await client
      .from('payment')
      .insert({ checkin_id: checkinId, customer_id: customer.id, method: 'cash', amount_cents: 1 })
    expect(write.error).not.toBeNull()
    await client.from('payment').update({ amount_cents: 1 }).eq('checkin_id', checkinId)
    await client.from('payment').delete().eq('checkin_id', checkinId)
    expect(payments(customer)).toEqual([{ method: 'cash', amount_cents: 4550 }])
  })
}

test('an admin can read payments', async () => {
  const checkinId = createVisit(createCustomer(), [{ method: 'card', cents: 2100 }])
  const { data } = await clientFor(ADMIN_STATE)
    .from('payment')
    .select('amount_cents')
    .eq('checkin_id', checkinId)
  expect(data).toEqual([{ amount_cents: 2100 }])
})
