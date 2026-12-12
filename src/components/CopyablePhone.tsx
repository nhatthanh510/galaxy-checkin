import { useEffect, useState } from 'react'
import { formatPhone, normalizePhone } from '../lib/phone'

interface CopyablePhoneProps {
  phone: string
  // Classes for the number text (size/colour vary per admin table).
  className?: string
}

// Copy text to the clipboard. The async Clipboard API needs a secure context
// (https or localhost); fall back to a hidden textarea otherwise.
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the legacy path
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(ta)
  return ok
}

// A customer's phone number (formatted 0412 345 678) with a small copy button.
// Copies the plain digits ("0412345678") so it pastes cleanly into a dialer,
// an SMS tool, or the kiosk keypad.
export function CopyablePhone({ phone, className = '' }: CopyablePhoneProps) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])

  const onCopy = async (e: React.MouseEvent) => {
    // Rows are often links/clickable — don't navigate when copying.
    e.preventDefault()
    e.stopPropagation()
    if (await copyText(normalizePhone(phone))) setCopied(true)
  }

  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      <span className="tabular-nums">{formatPhone(phone)}</span>
      <button
        type="button"
        onClick={(e) => void onCopy(e)}
        title={copied ? 'Copied' : 'Copy phone number'}
        aria-label={copied ? 'Copied' : `Copy phone number ${formatPhone(phone)}`}
        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
          copied
            ? 'text-emerald-600'
            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
        }`}
      >
        {copied ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </svg>
        )}
      </button>
      {/* Announce the result to screen readers. */}
      <span className="sr-only" aria-live="polite">
        {copied ? 'Phone number copied' : ''}
      </span>
    </span>
  )
}
