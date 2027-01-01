import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { NextButton } from '../../components/NextButton'
import { KioskLayout } from '../../components/KioskLayout'
import { ServiceRow } from '../../components/ServiceRow'
import { ServiceListSkeleton } from '../../components/ServiceListSkeleton'
import { BackButton } from '../../components/BackButton'
import { useServices, useServiceGroups } from '../../lib/queries'
import { tierBadgeKiosk } from '../../lib/tier'
import type { Service, ServiceGroup } from '../../types'
import { useKioskFlow } from './useKioskFlow'
import { useConfirmUnload } from './useConfirmUnload'

// Step 3: service selection (optional — SKIP or NEXT). For a known customer this
// is the first screen after phone entry, so we greet them. Rewards are offered
// on the SUCCESS screen after check-in (so redeeming sees today's +1 point).
export function ServiceSelection() {
  const navigate = useNavigate()
  const flow = useKioskFlow()
  const { data: services, isLoading } = useServices()
  const { data: groups } = useServiceGroups()

  // Group services by the group entity (falling back to "Other" for ungrouped).
  const grouped = useMemo(
    () => groupByServiceGroup(services ?? [], groups ?? []),
    [services, groups],
  )

  const customer = flow.customer
  const noServices = !isLoading && (services ?? []).length === 0

  // Kiosk guard: this step is only valid mid-flow. On a refresh or a direct/deep
  // link the in-memory flow is empty (no phone), so send them back to the start —
  // a shared tablet must not resume a stale half-entered flow.
  useEffect(() => {
    if (!flow.phone) navigate('/', { replace: true })
  }, [flow.phone, navigate])

  // Warn before a refresh/close would discard the in-progress flow.
  useConfirmUnload(Boolean(flow.phone))

  // Next is the payment step (cash / card amount). The check-in itself happens
  // on the success screen after it; rewards are offered there, against the
  // post-check-in balance.
  const goNext = () => navigate('/kiosk/payment')

  return (
    <KioskLayout>
      <div className="mx-auto flex h-full w-full max-w-6xl flex-col">
        {customer && (
          <div className="mb-6">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-2xl font-semibold text-white">
                Welcome back, {customer.name}! 👋
              </p>
              {(() => {
                const badge = tierBadgeKiosk(customer.tier)
                return (
                  <span
                    className={`rounded-full px-4 py-1.5 text-lg font-bold ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                )
              })()}
            </div>
            <p className="mt-1 text-lg text-white/70">
              You have{' '}
              <span className="font-bold text-brand-300">{customer.pointsBalance}</span>{' '}
              {customer.pointsBalance === 1 ? 'point' : 'points'}.
            </p>
          </div>
        )}

        <div className="flex items-center gap-4">
          <BackButton />
          <h1 className="text-3xl font-black tracking-wide text-white">
            What services do you want to choose?
          </h1>
        </div>

        {isLoading && <ServiceListSkeleton />}
        {noServices && (
          <p className="mt-8 text-white/50">
            No services to choose right now — tap NEXT to continue.
          </p>
        )}

        {/* Scrollable service list — only this region scrolls, so the title and
            SKIP/NEXT stay put on the long menu. Horizontal padding gives the
            selected chips' ring room so it isn't clipped by overflow. */}
        {!isLoading && (
          <div className="scrollbar-slim mt-6 min-h-0 flex-1 space-y-8 overflow-y-auto px-1 py-1">
            {grouped.map(({ groupName, items }) => (
              <div key={groupName}>
                <h2 className="mb-3 text-xl font-bold text-brand-300">{groupName}</h2>
                <div className="flex flex-wrap gap-3">
                  {items.map((svc) => (
                    <ServiceRow
                      key={svc.id}
                      service={svc}
                      checked={flow.selectedServiceIds.includes(svc.id)}
                      onToggle={() => flow.toggleService(svc.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* SKIP continues with no service; NEXT requires at least one selected. */}
        <div className="mt-6 flex gap-4">
          <NextButton variant="ghost" onClick={goNext} className="flex-1">
            SKIP
          </NextButton>
          <NextButton
            onClick={goNext}
            disabled={flow.selectedServiceIds.length === 0}
            className="flex-1"
          >
            NEXT
          </NextButton>
        </div>
      </div>
    </KioskLayout>
  )
}

// Group services by their service_group (via groupId), preserving the group
// order. Ungrouped services fall under "Other". Renaming a group in admin
// updates the kiosk heading automatically (single source of truth).
function groupByServiceGroup(
  services: Service[],
  groups: ServiceGroup[],
): { groupName: string; items: Service[] }[] {
  const nameById = new Map(groups.map((g) => [g.id, g.name]))
  const buckets = new Map<string, Service[]>()
  for (const svc of services) {
    const key = (svc.groupId && nameById.get(svc.groupId)) || svc.category || 'Other'
    const list = buckets.get(key) ?? []
    list.push(svc)
    buckets.set(key, list)
  }
  return Array.from(buckets, ([groupName, items]) => ({ groupName, items }))
}
