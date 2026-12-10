// src/ui/SubscriptionExpiredBanner.tsx
import { AlertTriangle, Repeat } from './icons'
import { Link } from 'react-router-dom'
import { formatDateLong } from '../lib/helpers'

/**
 * Bandeau bloquant (non masquable) quand l'abonnement PAYANT de l'agence est
 * échu au-delà de la période de grâce. L'application passe alors en lecture
 * seule : le backend refuse toute création ou modification (403
 * subscription_expired). Prévenir dès l'arrivée évite de remplir un
 * formulaire pour rien.
 */
export function SubscriptionExpiredBanner({ since }: { since?: string | null }) {
  return (
    <div role="alert" className="bg-red-600 text-white text-xs sm:text-sm px-4 py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle size={16} className="shrink-0" />
        <span className="truncate">
          <strong>Votre abonnement a expiré{since ? ` (échéance du ${formatDateLong(since)})` : ''}.</strong>{' '}
          <span className="hidden sm:inline">
            L'application est en lecture seule : vous pouvez consulter vos données, mais plus en enregistrer.
          </span>
        </span>
      </div>
      <Link
        to="/agency/abonnement"
        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white text-red-700 font-semibold hover:bg-red-50 shrink-0 transition-colors"
      >
        <Repeat size={13} /> Renouveler
      </Link>
    </div>
  )
}

export default SubscriptionExpiredBanner
