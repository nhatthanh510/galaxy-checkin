import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { db, resetDb } from './fakeSupabase'

// Every test talks to the in-memory fake, never to a real project.
vi.mock('../lib/supabase', () => ({ getSupabase: () => db.client }))

beforeEach(() => resetDb())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
})
