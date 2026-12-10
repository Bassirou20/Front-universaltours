// src/ui/TrialBanner.tsx
import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { Clock, AlertTriangle, X, Crown } from './icons'
import { SX_BANDEAU } from './bandeau'
import { Link } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { useAgency } from '../hooks/useAgency'

/**
 * Bandeau d'essai gratuit.
 *
 * Deux états :
 *  1. Essai EN COURS → bandeau informatif "Il vous reste X jours" (dismissable).
 *     Devient orange/rouge à mesure que l'échéance approche (≤ 3 jours).
 *  2. Essai EXPIRÉ → bandeau bloquant rouge "Votre essai est terminé"
 *     (NON dismissable — l'app est en lecture seule, les mutations sont
 *     refusées côté backend par EnsureSubscriptionActive).
 *
 * Caché pour le super_admin (pas d'essai) et quand l'agence est déjà payante.
 */
export const TRIAL_BANNER_DISMISS_KEY = 'ut_trial_banner_dismissed'

export function TrialBanner({ onDismiss }: { onDismiss?: () => void } = {}) {
  const { user } = useAuth()
  const { agency } = useAgency()
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(TRIAL_BANNER_DISMISS_KEY) === '1'
  )

  if (!user || user.role === 'super_admin') return null
  if (!agency || !agency.is_trial) return null

  const expired = agency.is_trial_expired === true
  const days = agency.days_left_in_trial ?? null

  // ─── Essai expiré : bandeau bloquant, non masquable ───────────────────────
  if (expired) {
    return (
      <Alert severity="error" variant="filled" icon={<AlertTriangle size={20} />} sx={SX_BANDEAU}
        action={
          <Button component={Link} to="/agency/abonnement" size="small" variant="contained" startIcon={<Crown size={16} />}
            sx={{ minHeight: 32, bgcolor: '#fff', color: '#b91c1c', '&:hover': { bgcolor: '#fef2f2' } }}>
            Choisir une formule
          </Button>
        }>
        <span className="block truncate text-sm">
          <strong>Votre période d'essai gratuit est terminée.</strong>{' '}
          <span className="hidden sm:inline">
            L'application est en lecture seule. Choisissez une formule pour réactiver l'enregistrement de vos données.
          </span>
        </span>
      </Alert>
    )
  }

  // ─── Essai en cours : bandeau informatif (masquable) ──────────────────────
  if (dismissed) return null

  const urgent = days !== null && days <= 3
  const dismiss = () => {
    sessionStorage.setItem(TRIAL_BANNER_DISMISS_KEY, '1')
    setDismissed(true)
    onDismiss?.()
  }

  const label =
    days === null
      ? "Vous êtes en période d'essai gratuit."
      : days <= 0
      ? "Votre essai se termine aujourd'hui."
      : days === 1
      ? 'Il vous reste 1 jour d\'essai gratuit.'
      : `Il vous reste ${days} jours d'essai gratuit.`

  return (
    <Alert severity={urgent ? 'warning' : 'info'} icon={<Clock size={20} />} role="status" sx={SX_BANDEAU}
      action={
        <>
          <Button component={Link} to="/agency/abonnement" size="small" color="inherit" variant="outlined" startIcon={<Crown size={16} />} sx={{ minHeight: 32 }}>
            Voir les formules
          </Button>
          <IconButton size="small" color="inherit" onClick={dismiss} title="Masquer pour cette session" aria-label="Masquer ce message pour cette session">
            <X size={18} />
          </IconButton>
        </>
      }>
      <span className="block truncate text-sm">
        <strong>{label}</strong>{' '}
        <span className="hidden sm:inline">
          Passez à une formule payante pour ne rien perdre à la fin de l'essai.
        </span>
      </span>
    </Alert>
  )
}
