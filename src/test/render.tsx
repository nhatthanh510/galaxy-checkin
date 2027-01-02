import { useEffect, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, renderHook } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthContext } from '../lib/auth/authContext'
import { KioskFlowProvider } from '../routes/kiosk/FlowContext'
import type { FlowContextValue } from '../routes/kiosk/kioskFlowContext'
import { useKioskFlow } from '../routes/kiosk/useKioskFlow'

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })

const auth = {
  session: null,
  role: 'admin' as const,
  isAdmin: true,
  loading: false,
  signIn: async () => {},
  signOut: async () => {},
}

function Location() {
  return <span data-testid="path">{useLocation().pathname}</span>
}

// A screen with everything around it that it has in the app. `path` is a route
// pattern for screens that read a URL parameter.
export function renderApp(ui: ReactNode, { url = '/', path = '*' } = {}) {
  const client = newClient()
  const view = render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[url]}>
          <Location />
          <Routes>
            <Route path={path} element={ui} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return { ...view, client, user: userEvent.setup() }
}

export function renderQuery<T>(hook: () => T) {
  const client = newClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { ...renderHook(hook, { wrapper }), client }
}

// A kiosk step inside the real flow provider. `setup` fills the flow in as the
// earlier steps would have; `flow.current` is the state as it is now.
export function renderKiosk(
  ui: ReactNode,
  setup?: (flow: FlowContextValue) => void,
  url = '/step',
) {
  const flow = { current: null as unknown as FlowContextValue }
  let ready = setup == null
  function Seed() {
    const value = useKioskFlow()
    useEffect(() => {
      flow.current = value
    })
    useEffect(() => {
      ready = true
      setup?.(value)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
    return ready ? <>{ui}</> : null
  }
  const view = renderApp(
    <KioskFlowProvider>
      <Seed />
    </KioskFlowProvider>,
    { url, path: url },
  )
  return { ...view, flow }
}
