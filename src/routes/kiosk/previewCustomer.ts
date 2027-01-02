import type { Customer } from '../../types'
import type { FlowState } from './kioskFlowContext'

// The customer as they will be once this check-in is created (+1 visit, +1
// point, like create_checkin), so the payment step can offer rewards before the
// check-in exists: someone on 9 points can already use a 10-point reward. The
// tier is the stored one — only the server can recompute it.
export function previewCustomer(flow: FlowState): Customer {
  const { customer } = flow
  if (customer) {
    return {
      ...customer,
      visitCount: customer.visitCount + 1,
      pointsBalance: customer.pointsBalance + 1,
      lifetimePoints: customer.lifetimePoints + 1,
    }
  }
  // A new customer: their first visit and first point.
  return {
    id: '',
    phone: flow.phone,
    name: flow.name,
    visitCount: 1,
    pointsBalance: 1,
    lifetimePoints: 1,
    tier: 'new',
    tierLocked: false,
    lastVisitAt: null,
    lastVisitBranchName: null,
    birthday: flow.birthday,
    birthdayRedeemedYear: null,
    marketingConsent: flow.consent,
    notes: '',
  }
}
