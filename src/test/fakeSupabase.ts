// A stand-in for the Supabase client. A test says what each table read or RPC
// returns, then checks what the app sent. Filters are recorded, not applied.

export interface Query {
  table: string
  op: 'select' | 'insert' | 'update' | 'delete'
  payload?: unknown
  filters: [method: string, ...args: unknown[]][]
}

type Answer<T> = unknown | ((input: T) => unknown)

interface FakeDb {
  client: unknown
  // What a read returns: rows, a function of the query, or an Error to fail with.
  tables: Record<string, Answer<Query>>
  // The same for inserts, updates and deletes (default: succeed).
  writes: Record<string, Answer<Query>>
  rpcs: Record<string, Answer<Record<string, unknown>>>
  queries: Query[]
  rpcCalls: { name: string; args: Record<string, unknown> }[]
}

async function resolve(answer: unknown, input: unknown) {
  const value = typeof answer === 'function' ? await answer(input) : answer
  return value instanceof Error
    ? // Like the real client: a plain object, not an Error.
      { data: null, error: { message: value.message, code: '', details: '', hint: '' } }
    : { data: structuredClone(value), error: null }
}

function from(table: string) {
  const query: Query = { table, op: 'select', filters: [] }
  let single = false
  db.queries.push(query)
  const run = async () => {
    const source = query.op === 'select' ? db.tables : db.writes
    const result = await resolve(source[table] ?? [], query)
    if (single && Array.isArray(result.data)) result.data = result.data[0] ?? null
    return result
  }
  const chain: object = new Proxy(
    {},
    {
      get(_target, method: string) {
        if (method === 'then') {
          const promise = run()
          return promise.then.bind(promise)
        }
        return (...args: unknown[]) => {
          if (method === 'insert' || method === 'update' || method === 'delete') {
            query.op = method
            query.payload = args[0]
          } else if (method === 'single' || method === 'maybeSingle') single = true
          else query.filters.push([method, ...args])
          return chain
        }
      },
    },
  )
  return chain
}

const client = {
  from,
  rpc: (name: string, args: Record<string, unknown>) => {
    db.rpcCalls.push({ name, args })
    return resolve(db.rpcs[name] ?? [], args)
  },
}

export const db: FakeDb = {
  client,
  tables: {},
  writes: {},
  rpcs: {},
  queries: [],
  rpcCalls: [],
}

export function resetDb() {
  db.tables = {}
  db.writes = {}
  db.rpcs = {}
  db.queries = []
  db.rpcCalls = []
}

// The arguments of every call to one RPC, oldest first.
export const rpcArgs = (name: string) =>
  db.rpcCalls.filter((c) => c.name === name).map((c) => c.args)

export const writesTo = (table: string) =>
  db.queries.filter((q) => q.table === table && q.op !== 'select')
