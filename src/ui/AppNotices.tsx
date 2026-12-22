// src/ui/AppNotices.tsx
import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../store/auth'
import { useRole } from '../hooks/useRole'
import { useAgency } from '../hooks/useAgency'
import { EmailVerificationBanner, EMAIL_BANNER_DISMISS_KEY } from './EmailVerificationBanner'
import { TrialBanner, TRIAL_BANNER_DISMISS_KEY } from './TrialBanner'
import { SubscriptionExpiredBanner } from './SubscriptionExpiredBanner'
import { AccesSupportBandeau, useAccesSupport } from '../features/agency/accesSupport'

const isDismissed = (key: string) => {
  try {
    return sessionStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

/**
 * Affiche AU PLUS UN bandeau d'information au-dessus de la barre supérieure,
 * pour ne pas repousser le contenu de la page. Ordre de priorité :
 *
 *  1. abonnement payant expiré, essai expiré, ou email non confirmé alors
 *     qu'un enregistrement vient d'être refusé (bloquants, non masquables)
 *  2. le support Hironda demande l'accès à l'agence, ou l'a en ce moment
 *  3. essai qui se termine dans 3 jours ou moins
 *  3. email à vérifier
 *  4. essai en cours (simple information)
 *
 * Quand l'utilisateur masque un bandeau, le suivant dans l'ordre prend sa place.
 */
export function AppNotices() {
  const { user } = useAuth()
  const { isSuperAdmin } = useRole()
  const { agency } = useAgency()
  const qc = useQueryClient()
  const support = useAccesSupport()

  // Incrémenté quand un bandeau est masqué, pour relire sessionStorage.
  const [, setTick] = useState(0)
  const refresh = () => setTick((t) => t + 1)

  // Si une mutation est refusée (essai expiré), on resynchronise l'agence pour
  // faire apparaître le bandeau bloquant immédiatement. Écouté ici, et non dans
  // TrialBanner, car ce dernier n'est pas toujours monté.
  useEffect(() => {
    const onExpired = () => qc.invalidateQueries({ queryKey: ['agency', 'me'] })
    window.addEventListener('ut:trial-expired', onExpired)
    return () => window.removeEventListener('ut:trial-expired', onExpired)
  }, [qc])

  // Enregistrement refusé faute d'email confirmé → bandeau email non masquable
  const [emailBlocking, setEmailBlocking] = useState(false)
  useEffect(() => {
    const onEmail = () => setEmailBlocking(true)
    window.addEventListener('ut:email-not-verified', onEmail)
    return () => window.removeEventListener('ut:email-not-verified', onEmail)
  }, [])

  if (!user || isSuperAdmin) return null

  const emailPending =
    !(user as any).email_verified_at && !isDismissed(EMAIL_BANNER_DISMISS_KEY)

  const inTrial = !!agency?.is_trial
  const trialExpired = inTrial && agency?.is_trial_expired === true
  const days = agency?.days_left_in_trial ?? null
  const trialInfoVisible = inTrial && !trialExpired && !isDismissed(TRIAL_BANNER_DISMISS_KEY)
  const trialUrgent = trialInfoVisible && days !== null && days <= 3

  if (agency?.is_subscription_expired) return <SubscriptionExpiredBanner since={agency.next_billing_at} />
  if (trialExpired) return <TrialBanner />
  if (emailBlocking && !(user as any).email_verified_at) return <EmailVerificationBanner blocking />
  if ((support.enAttente && support.peutRepondre) || support.ouvert) return <AccesSupportBandeau />
  if (trialUrgent) return <TrialBanner onDismiss={refresh} />
  if (emailPending) return <EmailVerificationBanner onDismiss={refresh} />
  if (trialInfoVisible) return <TrialBanner onDismiss={refresh} />
  return null
}

export default AppNotices
