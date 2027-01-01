import type { PaymentMethod } from '../types'
import { METHOD_LABEL } from '../lib/payment'

// The drawn icon for a payment method: a banknote for cash, a bank card for
// card. One component for the kiosk buttons and the admin tables, so the same
// picture means the same thing everywhere. Colour comes from `className`
// (currentColor); pass `labelled` where the icon stands in for the word, so it
// is announced and has a tooltip.
export function PaymentMethodIcon({
  method,
  className = 'h-5 w-5',
  labelled = false,
}: {
  method: PaymentMethod
  className?: string
  labelled?: boolean
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      {...(labelled ? { role: 'img', 'aria-label': METHOD_LABEL[method] } : { 'aria-hidden': true })}
    >
      {labelled && <title>{METHOD_LABEL[method]}</title>}
      {method === 'cash' ? (
        <>
          <rect x="2" y="6" width="20" height="12" rx="2" />
          <circle cx="12" cy="12" r="3" />
          <path d="M6 12h.01M18 12h.01" />
        </>
      ) : (
        <>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20M6 15h4" />
        </>
      )}
    </svg>
  )
}
