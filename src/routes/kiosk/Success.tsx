import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { NextButton } from '../../components/NextButton'
import {
  useCreateCheckin,
  useDeviceBranch,
  useRecordCheckinPayments,
  useRedeemPoints,
  useTodayStatusCheck,
  AlreadyCheckedInTodayError,
} from '../../lib/queries'
import type { Promotion } from '../../lib/useEligiblePromotions'
import type { Customer } from '../../types'
import { useKioskFlow } from './useKioskFlow'
import { useConfirmUnload } from './useConfirmUnload'
import { PointsProgressCard } from './PointsProgressCard'
import { RedeemedReward } from '../../components/RedeemedReward'
import { greetingName } from '../../lib/name'

type Status = 'submitting' | 'success' | 'already' | 'error'

// Step 5: confirmation. Creates the checkin (status `waiting`, +1 point) on
// mount, then redeems the reward picked on the payment step and saves the
// payment. Redeeming after the check-in sees today's point (a customer who
// arrives at 9 can use a 10-point reward right away). No rewards are offered
// here: the amount is already recorded, so a discount now would make it wrong.
// Stays until Done (no countdown of its own): the kiosk-wide idle timeout, with
// its "Still there?" warning, takes it back to the start if it's left.
export function Success() {
  const navigate = useNavigate()
  const flow = useKioskFlow()
  const createCheckin = useCreateCheckin()
  // This tablet's assigned branch (null when unassigned — check-in stays branchless).
  const { branch: deviceBranch } = useDeviceBranch()
  const [status, setStatus] = useState<Status>('submitting')
  // The customer as of after check-in, with the balance after any redeem.
  const [customer, setCustomer] = useState<Customer | null>(null)
  // The reward picked on the payment step is redeemed here, once the check-in
  // (and its +1 point) exists. The payment already has the discount taken off, so
  // a failure shows a notice with a retry and never undoes the check-in.
  const redeem = useRedeemPoints()
  const todayStatus = useTodayStatusCheck()
  const [redeemed, setRedeemed] = useState<Promotion | null>(null)
  const [redeemFailed, setRedeemFailed] = useState(false)
  const [redeeming, setRedeeming] = useState(false)
  const submitted = useRef(false)
  // Saving the cash / card amounts typed on the payment step, once the check-in
  // exists. A failure here never undoes the check-in — it shows a notice with a
  // retry, and an admin can still add the payment later.
  const recordPayments = useRecordCheckinPayments()
  const checkinId = useRef<string | null>(null)
  const [paymentFailed, setPaymentFailed] = useState(false)

  const savePayments = () => {
    if (!checkinId.current || flow.payments.length === 0) return
    setPaymentFailed(false)
    recordPayments
      .mutateAsync({ checkinId: checkinId.current, payments: flow.payments })
      .catch(() => setPaymentFailed(true))
  }

  const name = customer?.name ?? flow.customer?.name ?? flow.name

  // Warn before a refresh/close while the check-in is still being created — a
  // reload here would abandon it mid-request (the flow resets to the start and
  // never retries). Once it's resolved, a refresh is harmless.
  useConfirmUnload(status === 'submitting')

  const redeemReward = async (customerId: string, isRetry: boolean) => {
    const reward = flow.reward
    if (!reward) return
    setRedeeming(true)
    setRedeemFailed(false)
    try {
      // A failed call may still have gone through (lost response), so a retry
      // first asks whether today's reward is already recorded: never spend twice.
      const done = isRetry && (await todayStatus.mutateAsync(customerId)).rewardUsedToday
      if (done) {
        const cost = reward.pointsCost
        setCustomer((c) => c && { ...c, pointsBalance: c.pointsBalance - cost })
      } else {
        const result = await redeem.mutateAsync({ customerId, programId: reward.programId })
        setCustomer((c) => c && { ...c, pointsBalance: result.pointsBalance })
      }
      setRedeemed(reward)
    } catch {
      setRedeemFailed(true)
    } finally {
      setRedeeming(false)
    }
  }

  const runCheckin = () => {
    createCheckin
      .mutateAsync({
        phone: flow.phone,
        name: flow.customer?.name ?? flow.name,
        customerId: flow.customer?.id ?? null,
        serviceIds: flow.selectedServiceIds,
        birthday: flow.birthday,
        consent: flow.consent,
        // Every check-in earns +1 — including visits where a reward is redeemed.
        awardPoint: true,
        // Stamp the visit with this tablet's branch (null when unassigned).
        branchId: deviceBranch?.id ?? null,
      })
      .then(async (result) => {
        // Build the post-check-in customer. For a KNOWN customer, keep their
        // stored birthday + birthdayRedeemedYear (create_checkin doesn't return
        // them) and overlay the fresh balances so birthday eligibility is right.
        const merged: Customer = flow.customer
          ? {
              ...flow.customer,
              name: result.customer.name,
              pointsBalance: result.customer.pointsBalance,
              lifetimePoints: result.customer.lifetimePoints,
              visitCount: result.customer.visitCount,
              // Recomputed at check-in — overlay so the reward/badge use the
              // fresh tier, not the pre-check-in one.
              tier: result.customer.tier,
            }
          : result.customer
        setCustomer(merged)
        checkinId.current = result.checkin.id
        savePayments()
        await redeemReward(merged.id, false)
        setStatus('success')
      })
      .catch((err) => {
        if (err instanceof AlreadyCheckedInTodayError) {
          // Already visited today (e.g. checked in on another tablet meanwhile):
          // a known customer gets the "welcome back" screen with their points.
          if (flow.customer) {
            navigate('/kiosk/welcome-back', { replace: true })
            return
          }
          setStatus('already')
          return
        }
        setStatus('error')
      })
  }

  // Create the checkin exactly once on mount.
  useEffect(() => {
    if (submitted.current) return
    submitted.current = true
    // No phone means the flow was entered out of order — bail to the start.
    if (!flow.phone) {
      navigate('/', { replace: true })
      return
    }
    runCheckin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Retry from the error screen: reset to submitting, then re-run.
  const retry = () => {
    setStatus('submitting')
    runCheckin()
  }

  const startOver = () => {
    flow.reset()
    navigate('/', { replace: true })
  }


  return (
    <div className="flex h-full flex-col items-center justify-center-safe overflow-y-auto bg-[#0b0b12] px-8 py-8 text-center text-white *:shrink-0">
      {status === 'submitting' && (
        <>
          <div className="h-20 w-20 animate-spin rounded-full border-4 border-white/20 border-t-white/70" />
          <p className="mt-8 text-2xl text-white/70">Checking you in…</p>
        </>
      )}

      {status === 'success' && (
        <>
          <div className="flex h-32 w-32 items-center justify-center rounded-full bg-emerald-500/20">
            <span className="text-7xl text-emerald-400">✓</span>
          </div>
          <h1 className="mt-8 text-4xl font-black tracking-wide">
            {redeemed
              ? 'Reward redeemed — enjoy!'
              : name
                ? `You're checked in, ${greetingName(name)}!`
                : "You're checked in!"}
          </h1>

          {/* Same points card as the welcome-back screen: the balance and what
              the points mean. */}
          {customer && (
            <PointsProgressCard
              customer={customer}
              // Nothing more to take on this screen: a reward they could have
              // used shows as saved for next time.
              redeemToday={redeemFailed ? 'available' : 'used'}
              rewardsBelow={redeemed != null}
            />
          )}

          {/* The reward used on this payment, for the front desk. None are
              offered here: the payment is already recorded. */}
          {redeemed && <RedeemedReward promo={redeemed} />}

          {redeemFailed && customer && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-amber-500/15 px-5 py-3 text-lg text-amber-200">
              <span>⚠ Your reward wasn't recorded — please tell our staff.</span>
              <button
                type="button"
                onClick={() => void redeemReward(customer.id, true)}
                className="rounded-xl bg-amber-400/20 px-4 py-2 font-semibold text-amber-100 hover:bg-amber-400/30"
              >
                Try again
              </button>
            </div>
          )}

          {paymentFailed && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-amber-500/15 px-5 py-3 text-lg text-amber-200">
              <span>⚠ Your payment amount wasn't saved — please tell our staff.</span>
              <button
                type="button"
                onClick={savePayments}
                className="rounded-xl bg-amber-400/20 px-4 py-2 font-semibold text-amber-100 hover:bg-amber-400/30"
              >
                Try again
              </button>
            </div>
          )}

          <div className="mt-8 flex flex-col items-center gap-3">
            <NextButton
              onClick={startOver}
              disabled={redeeming}
              className="min-w-64"
            >
              Done
            </NextButton>
          </div>
        </>
      )}

      {status === 'already' && (
        <>
          <div className="flex h-32 w-32 items-center justify-center rounded-full bg-amber-500/20">
            <span className="text-7xl text-amber-300">✓</span>
          </div>
          <h1 className="mt-8 text-4xl font-black tracking-wide">
            {name ? `You're already checked in today, ${name}!` : "You're already checked in today!"}
          </h1>
          <p className="mt-4 text-xl text-white/60">
            You can only check in once a day. Please see our staff if you need help.
          </p>
          <div className="mt-10">
            <NextButton onClick={startOver} className="min-w-64">
              Done
            </NextButton>
          </div>
        </>
      )}

      {status === 'error' && (
        <>
          <div className="flex h-32 w-32 items-center justify-center rounded-full bg-red-500/20">
            <span className="text-7xl text-red-400">✕</span>
          </div>
          <h1 className="mt-8 text-4xl font-black tracking-wide">Something went wrong</h1>
          <p className="mt-4 text-xl text-white/60">
            We couldn't complete your check-in. Please try again or ask our staff.
          </p>
          <div className="mt-10 flex gap-4">
            <NextButton variant="ghost" onClick={startOver}>
              Start over
            </NextButton>
            <NextButton onClick={retry}>Try again</NextButton>
          </div>
        </>
      )}
    </div>
  )
}
