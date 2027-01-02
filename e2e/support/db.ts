import { execFileSync } from 'node:child_process'

// Straight into the local Docker database, as the owner: to prepare data and to
// check what was really saved.
const CONTAINER = 'supabase_db_galaxy-checkin'

function psql(sql: string): string {
  return execFileSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'],
    { input: sql, encoding: 'utf8' },
  ).trim()
}

export const exec = (sql: string) => void psql(sql)
// Rows of a query, as objects.
export const rows = <T = Record<string, unknown>>(query: string): T[] =>
  JSON.parse(psql(`select coalesce(json_agg(q), '[]') from (${query}) q`)) as T[]
// The last line printed by a script, as JSON (for scripts that roll back).
export const lastJson = <T>(script: string): T =>
  JSON.parse(psql(script).split('\n').filter(Boolean).pop() ?? 'null') as T

const quote = (v: unknown) =>
  v === null ? 'null' : typeof v === 'string' ? `'${v.replaceAll("'", "''")}'` : String(v)

export function insert(table: string, row: Record<string, unknown>): string {
  const columns = Object.keys(row).join(', ')
  const values = Object.values(row).map(quote).join(', ')
  return psql(`insert into ${table} (${columns}) values (${values}) returning id`)
}

// Everything the tests create is named "E2E …" with a 0499 990 … phone, so it can
// be removed without touching other local data.
const MINE = `(select id from customer where name like 'E2E %' and phone like '0499990%')`
export function cleanUp() {
  exec(`
    delete from reward_refund where customer_id in ${MINE};
    delete from payment where customer_id in ${MINE};
    delete from customer where id in ${MINE};
    delete from loyalty_program where name like 'E2E %';
    delete from branch where name like 'E2E %';
  `)
}

let nextPhone = 0
export interface TestCustomer {
  id: string
  phone: string
  name: string
}
export const newPhone = () => `0499990${String(nextPhone++ % 1000).padStart(3, '0')}`

export function createCustomer(row: Record<string, unknown> = {}): TestCustomer {
  const phone = newPhone()
  const name = `E2E Customer ${phone.slice(-3)}`
  const id = insert('customer', {
    phone,
    name,
    visit_count: 9,
    points_balance: 9,
    lifetime_points: 9,
    tier: 'regular',
    ...row,
  })
  return { id, phone, name }
}

// A past or present visit, with what was paid for it.
export function createVisit(
  customer: TestCustomer,
  paid: { method: 'cash' | 'card'; cents: number }[],
  { at = new Date(), branchId = null as string | null } = {},
): string {
  const created_at = at.toISOString()
  const id = insert('checkin', {
    customer_id: customer.id,
    status: 'completed',
    created_at,
    branch_id: branchId,
  })
  for (const p of paid)
    insert('payment', {
      checkin_id: id,
      customer_id: customer.id,
      branch_id: branchId,
      method: p.method,
      amount_cents: p.cents,
      paid_at: created_at,
    })
  return id
}

// The reward most tests use: 10 points for $10 off.
export const createProgram = (row: Record<string, unknown> = {}) =>
  insert('loyalty_program', {
    name: 'E2E Ten',
    description: 'For the end-to-end tests',
    trigger_type: 'points',
    points_per_reward: 10,
    reward_type: 'fixed',
    reward_value: 10,
    active: true,
    ...row,
  })
export const createBirthdayProgram = () =>
  createProgram({
    name: 'E2E Birthday',
    trigger_type: 'date_window',
    date_anchor: 'birthday',
    points_per_reward: 0,
    reward_type: 'percent',
    reward_value: 5,
  })

export const points = (c: TestCustomer) =>
  rows<{ points_balance: number }>(`select points_balance from customer where id = '${c.id}'`)[0]
    .points_balance
export const payments = (c: TestCustomer) =>
  rows<{ method: string; amount_cents: number }>(
    `select method, amount_cents from payment where customer_id = '${c.id}' order by amount_cents desc`,
  )
export const redeems = (c: TestCustomer) =>
  rows<{ amount: number; reason: string }>(
    `select amount, reason from loyalty_transaction where customer_id = '${c.id}'
     and (reason like 'Redeemed: %' or reason like 'Reward: %')`,
  )
export const refunds = (c: TestCustomer) =>
  rows<{
    checkin_id: string
    method: string
    amount_cents: number
    paid_at: string
    undone: boolean
    by: string | null
  }>(
    `select r.checkin_id, r.method, r.amount_cents, r.paid_at, r.undone_at is not null as undone,
            p.email as by
     from reward_refund r left join profile p on p.id = r.created_by
     where r.customer_id = '${c.id}' order by r.created_at`,
  )
