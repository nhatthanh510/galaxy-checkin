import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Customer } from '../../types'
import { db } from '../../test/fakeSupabase'
import {
  bigSpender,
  birthdayProgram,
  birthdayToday,
  customer,
  program,
  promo,
  settingsRow,
} from '../../test/fixtures'
import { renderApp, renderKiosk } from '../../test/render'
import { PointsProgressCard, type RedeemToday } from './PointsProgressCard'
import { previewCustomer } from './previewCustomer'
import { ServiceSelection } from './ServiceSelection'
import { WelcomeBack } from './WelcomeBack'

beforeEach(() => {
  db.tables = { loyalty_program: [program(), bigSpender], app_settings: [settingsRow], branch: [] }
})
const path = () => screen.getByTestId('path').textContent

describe('WelcomeBack', () => {
  const start = (over: Partial<Customer> = {}, status: unknown = [{ checked_in_at: null }]) => {
    db.rpcs.customer_today_status = status
    return renderKiosk(<WelcomeBack />, (flow) => flow.setCustomer(customer(over)))
  }

  it('sends a forgotten reward to the staff, with no Redeem button', async () => {
    const at = new Date(2026, 5, 15, 14, 10).toISOString()
    start({ pointsBalance: 12 }, [{ checked_in_at: at, reward_used_today: false }])
    expect(await screen.findByText(/You have \$10 off/)).toBeVisible()
    expect(screen.getByText(/Ask our staff to use it today, or save it/)).toBeVisible()
    expect(screen.getByText(/Checked in today at 2:10/)).toBeVisible()
    expect(screen.queryByRole('button', { name: /Redeem|Claim/ })).toBeNull()
  })

  it('does not promise that a birthday reward keeps', async () => {
    db.tables.loyalty_program = [birthdayProgram]
    start({ birthday: birthdayToday() })
    expect(await screen.findByText(/You have 15% off/)).toBeVisible()
    expect(screen.getByText('Ask our staff to use it today.')).toBeVisible()
  })

  it('offers nothing once a reward was used today', async () => {
    start({ pointsBalance: 12 }, [{ checked_in_at: null, reward_used_today: true }])
    expect(await screen.findByText('$10 off saved for your next visit')).toBeVisible()
    expect(screen.queryByText(/Ask our staff/)).toBeNull()
  })

  it('offers nothing while the status is unknown', async () => {
    const { client } = start({ pointsBalance: 12 }, new Error('offline'))
    await waitFor(() => expect(client.isFetching()).toBe(0))
    expect(screen.queryByText(/Ask our staff/)).toBeNull()
    expect(screen.getByText('Checked in for today')).toBeVisible()
  })

  it.each(['Done', /Not you/])('clears the customer on %s', async (name) => {
    const { user, flow } = start()
    await user.click(await screen.findByRole('button', { name }))
    expect(flow.current.customer).toBeNull()
    expect(path()).toBe('/')
  })

  it('goes back to the start without a customer', async () => {
    renderKiosk(<WelcomeBack />)
    await waitFor(() => expect(path()).toBe('/'))
  })
})

describe('PointsProgressCard', () => {
  const card = (pointsBalance: number, redeemToday: RedeemToday, rewardsBelow = false) =>
    renderApp(
      <PointsProgressCard
        customer={customer({ pointsBalance, tier: 'new' })}
        redeemToday={redeemToday}
        rewardsBelow={rewardsBelow}
      />,
    )

  it.each([
    [9, 'available', false, '1 more visit to $10 off'],
    [1, 'available', false, '9 more visits to $10 off'],
    [10, 'used', false, '$10 off saved for your next visit'],
    [10, 'used', true, '10 more visits to 20% off'],
  ] as const)('%i points, %s, list below %s: %s', async (points, today, below, text) => {
    card(points, today, below)
    expect(await screen.findByText(text)).toBeVisible()
  })

  it('has no message at the top reward with the list below', async () => {
    card(25, 'available', true)
    expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '20')
    expect(screen.queryByText(/more visit/)).toBeNull()
  })

  it('shows just the balance without points programs', async () => {
    db.tables.loyalty_program = []
    const { client } = card(1, 'available')
    await waitFor(() => expect(client.isFetching()).toBe(0))
    expect(screen.getByText('point')).toBeVisible()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})

describe('the flow', () => {
  const start = () =>
    renderKiosk(<></>, (flow) => {
      flow.setPhone('0412345678')
      flow.setCustomer(customer())
      flow.setPriceCents(4550)
      flow.setReward(promo())
      flow.setPayments([{ method: 'cash', amountCents: 3600 }])
    })

  it('keeps the payment when the same customer is refreshed', () => {
    const { flow } = start()
    act(() => flow.current.setCustomer(customer({ pointsBalance: 11 })))
    expect(flow.current).toMatchObject({ priceCents: 4550, reward: { programId: 'p10' } })
  })

  it("never carries one customer's amount or reward to the next", () => {
    const { flow } = start()
    act(() => flow.current.setCustomer(customer({ id: 'c2' })))
    expect(flow.current).toMatchObject({ priceCents: 0, reward: null, payments: [] })
  })

  it('builds the number on the latest digits, so no fast key press is lost', () => {
    const { flow } = start()
    act(() => {
      flow.current.setPhone('04')
      flow.current.setPhone((current) => current + '1')
      flow.current.setPhone((current) => current + '2')
    })
    expect(flow.current.phone).toBe('0412')
  })

  it('starts empty after a reset', () => {
    const { flow } = start()
    act(() => flow.current.reset())
    expect(flow.current).toMatchObject({ phone: '', customer: null, reward: null, payments: [] })
  })

  it('previews the customer as after this check-in', () => {
    const { flow } = start()
    expect(previewCustomer(flow.current)).toMatchObject({ visitCount: 10, pointsBalance: 10 })
    act(() => {
      flow.current.setCustomer(null)
      flow.current.setBirthday('2000-01-01')
      flow.current.setConsent(false)
    })
    expect(previewCustomer(flow.current)).toMatchObject({
      visitCount: 1,
      pointsBalance: 1,
      tier: 'new',
      birthday: '2000-01-01',
      marketingConsent: false,
    })
  })

  it('locks page scrolling only while the kiosk is open', () => {
    const { unmount } = start()
    expect(document.documentElement).toHaveClass('kiosk-lock')
    unmount()
    expect(document.documentElement).not.toHaveClass('kiosk-lock')
  })
})

describe('ServiceSelection', () => {
  const service = (id: string, over = {}) => ({
    id,
    name: id,
    category: 'Old category',
    group_id: null,
    price: 1,
    duration_minutes: 1,
    ...over,
  })
  const start = (known: Customer | null = customer()) =>
    renderKiosk(<ServiceSelection />, (flow) => {
      flow.setPhone('0412345678')
      flow.setCustomer(known)
    })

  it('groups services and goes on to payment with the ones picked', async () => {
    db.tables.service = [
      service('Gel', { group_id: 'g1' }),
      service('Wax'),
      service('Extra', { category: '' }),
    ]
    db.tables.service_group = [{ id: 'g1', name: 'Nails', active: true }]
    const { user, flow } = start()
    expect(await screen.findByText('Nails')).toBeVisible()
    expect(screen.getByText('Old category')).toBeVisible()
    expect(screen.getByText('Other')).toBeVisible()
    expect(screen.getByRole('button', { name: 'NEXT' })).toBeDisabled()
    await user.click(screen.getByText('Gel'))
    await user.click(screen.getByText('Wax'))
    await user.click(screen.getByText('Wax'))
    expect(flow.current.selectedServiceIds).toEqual(['Gel'])
    await user.click(screen.getByRole('button', { name: 'NEXT' }))
    expect(path()).toBe('/kiosk/payment')
  })

  it('can be skipped when there are none', async () => {
    const { user } = start(customer({ pointsBalance: 1 }))
    expect(await screen.findByText(/No services to choose/)).toBeVisible()
    expect(screen.getByText(/You have/)).toHaveTextContent('You have 1 point.')
    await user.click(screen.getByRole('button', { name: 'SKIP' }))
    expect(path()).toBe('/kiosk/payment')
  })

  it('is no dead end when the services cannot be read', async () => {
    db.tables.service = new Error('offline')
    const { user } = start()
    expect(await screen.findByText(/No services to choose/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'SKIP' }))
    expect(path()).toBe('/kiosk/payment')
  })

  it('has no greeting for a new customer', () => {
    start(null)
    expect(screen.queryByText(/Welcome back/)).toBeNull()
  })

  it('goes back to the start without a phone number', async () => {
    renderKiosk(<ServiceSelection />)
    await waitFor(() => expect(path()).toBe('/'))
  })
})
