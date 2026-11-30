import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'

/** One factual line of reassurance next to the card form and the pay button. */
export default function SecurePaymentNote({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-center justify-center gap-2 text-xs text-muted-foreground', className)}>
      <Lock aria-hidden="true" className="size-3.5 shrink-0" />
      Paiement sécurisé par Stripe. Nous ne voyons jamais ta carte.
    </p>
  )
}
