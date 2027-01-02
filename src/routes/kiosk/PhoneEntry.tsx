import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Keypad } from '../../components/Keypad'
import { LoyaltyCarousel } from '../../components/LoyaltyCarousel'
import { ConsentCheckbox } from '../../components/ConsentCheckbox'
import { NextButton } from '../../components/NextButton'
import { KioskLayout } from '../../components/KioskLayout'
import {
  useCustomerLookup,
  useTodayStatusCheck,
  useActiveLoyaltyPrograms,
} from '../../lib/queries'
import {
  formatPhone,
  isComplete,
  isValidAuMobile,
  normalizePhone,
  phoneFromPasted,
} from '../../lib/phone'
import { useKioskFlow } from './useKioskFlow'

// Step 1: phone entry (Australian mobiles). Known number -> services (rewards are
// shown in-context there, no interrupting popup). Unknown -> capture the name.
// An invalid AU number warns but can be force-submitted ("Continue anyway").
export function PhoneEntry() {
  const navigate = useNavigate()
  const flow = useKioskFlow()
  const { data: activePrograms } = useActiveLoyaltyPrograms()
  const lookup = useCustomerLookup()
  const todayStatus = useTodayStatusCheck()

  // Show points programs first in the carousel (birthday/standing promos after),
  // keeping the query's name order within each group.
  const carouselPrograms = useMemo(
    () =>
      [...(activePrograms ?? [])].sort(
        (a, b) => Number(b.triggerType === 'points') - Number(a.triggerType === 'points'),
      ),
    [activePrograms],
  )
  // Set once the user has tried to submit an invalid number, so the button
  // switches to "Continue anyway" (force-process).
  const [forcePrompted, setForcePrompted] = useState(false)

  const digits = flow.phone
  const complete = isComplete(digits)
  const valid = isValidAuMobile(digits)

  const onDigit = (d: string) => {
    setForcePrompted(false)
    flow.setPhone((current) => normalizePhone(current + d))
  }
  const onDelete = () => {
    setForcePrompted(false)
    flow.setPhone((current) => current.slice(0, -1))
  }
  const onClear = () => {
    setForcePrompted(false)
    flow.setPhone('')
  }
  // A pasted number replaces whatever was typed (any formatting, +61 allowed).
  const onPasteText = (text: string) => {
    const pasted = phoneFromPasted(text)
    if (!pasted) return
    setForcePrompted(false)
    flow.setPhone(pasted)
  }

  const proceed = async () => {
    const customer = await lookup.mutateAsync(digits)
    flow.setCustomer(customer)
    // Unknown number -> capture the name. (A brand-new customer can't have a
    // visit today yet, so no need to check.)
    if (!customer) {
      navigate('/kiosk/name')
      return
    }
    // Known customer who already checked in today: one check-in per day, so no
    // second visit — show their points and any reward they can still take.
    const status = await todayStatus.mutateAsync(customer.id)
    if (status.checkedInAt != null) {
      navigate('/kiosk/welcome-back')
      return
    }
    // Otherwise on to services (rewards are shown inline there).
    navigate('/kiosk/services')
  }

  const onNext = async () => {
    if (!complete) return
    // Valid AU mobile -> proceed. Invalid -> first tap warns and arms the
    // override; second tap ("Continue anyway") force-processes.
    if (valid || forcePrompted) {
      await proceed()
    } else {
      setForcePrompted(true)
    }
  }

  // Physical keyboard support: number keys type digits, Backspace/Delete removes
  // the last one, Enter submits, Escape clears. Mirrors the on-screen Keypad so a
  // USB/Bluetooth keyboard works alongside the tablet's touch keypad.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return // typed on the calculator
      // Ignore when typing into another field or when a modifier is held. The
      // phone box itself is an input (so it can take a paste) but is driven
      // from here like the keypad.
      const target = e.target as HTMLElement | null
      const isPhoneBox = target?.dataset.phoneInput === 'true'
      if (target && !isPhoneBox && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault()
        onDigit(e.key)
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        onDelete()
      } else if (e.key === 'Enter') {
        e.preventDefault()
        void onNext()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onClear()
      }
    }
    // Paste anywhere on this screen (Ctrl/Cmd+V, or the phone box's right-click
    // / long-press menu, which bubbles up here) fills the number.
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      const isPhoneBox = target?.dataset.phoneInput === 'true'
      if (target && !isPhoneBox && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      e.preventDefault()
      onPasteText(e.clipboardData?.getData('text') ?? '')
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('paste', onPaste)
    }
    // Re-bind when the values the handlers close over change, so onNext sees the
    // current digits/valid/forcePrompted state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits, complete, valid, forcePrompted, lookup.isPending])

  const busy = lookup.isPending || todayStatus.isPending

  return (
    // First step: no back arrow, and it drives its own rewards prompt so the
    // shared header link/banner is suppressed here.
    <KioskLayout showStartOver={false}>
      <div className="mx-auto grid w-full max-w-6xl min-h-0 flex-1 grid-cols-1 items-start gap-4 overflow-y-auto overscroll-contain lg:grid-cols-2 lg:items-center lg:gap-10 lg:overflow-visible">
        {/* Left: loyalty program info card, always visible. */}
        <div className="order-2 lg:order-1">
          <LoyaltyCarousel programs={carouselPrograms} />
        </div>

        {/* Right: keypad + entry. */}
        <div className="order-1 lg:order-2">
          <h1 className="text-center text-2xl font-black tracking-wide text-white sm:text-3xl short-desktop:text-2xl">
            PLEASE ENTER YOUR PHONE NUMBER
          </h1>

          {/* An input rather than a plain box, so the browser's own Paste is on
              offer: right-click on a desktop, long-press on a tablet.
              inputMode="none" keeps the tablet's on-screen keyboard away — the
              keypad below is the way to type. Keys and pastes are handled by the
              window listeners above, so the value always stays formatted.
              select-text: the body turns text selection off for the kiosk,
              which on iPad Safari would also hide the long-press Paste menu. */}
          <input
            type="text"
            inputMode="none"
            autoComplete="off"
            data-phone-input="true"
            aria-label="Phone number"
            placeholder="0400 000 000"
            value={formatPhone(digits)}
            // Cut / drag-and-drop still edit the box: keep only the digits.
            onChange={(e) => {
              setForcePrompted(false)
              flow.setPhone(normalizePhone(e.target.value))
            }}
            className="my-4 block h-14 w-full select-text rounded-2xl bg-black/40 text-center text-3xl font-semibold tracking-wider text-white caret-transparent outline-none placeholder:text-white/30 focus:ring-2 focus:ring-brand-500/60 sm:my-6 sm:h-16 sm:text-4xl short-desktop:my-3 short-desktop:h-14"
          />

          <Keypad onDigit={onDigit} onDelete={onDelete} onClear={onClear} />

          {/* Warn on an invalid AU mobile once the user has tried to continue. */}
          {complete && !valid && (
            <p className="mt-4 text-center text-lg text-amber-300 short-desktop:mt-2 short-desktop:text-base">
              ⚠ That doesn't look like an Australian mobile (should start with 04).
            </p>
          )}

          <div className="mt-4 sm:mt-6 short-desktop:mt-3">
            <NextButton
              onClick={onNext}
              disabled={!complete || busy}
              className="w-full"
            >
              {busy
                ? 'Checking…'
                : !valid && forcePrompted
                  ? 'Continue anyway'
                  : 'NEXT'}
            </NextButton>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-4 w-full max-w-6xl lg:mt-8 short-desktop:mt-3">
        <ConsentCheckbox checked={flow.consent} onChange={flow.setConsent} />
      </div>
    </KioskLayout>
  )
}
