// src/ui/EmailVerificationBanner.tsx
import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import { Mail, X, CheckCircle2 } from './icons'
import { SX_BANDEAU } from './bandeau'
import { useAuth } from '../store/auth'
import { api } from '../lib/axios'
import { useToast } from './Toasts'

/**
 * Banner affiché en haut de l'app quand le user n'a pas encore vérifié son email.
 * Disparaît une fois l'email vérifié (email_verified_at != null).
 * Permet de renvoyer l'email de vérification (rate-limité côté backend).
 */
export const EMAIL_BANNER_DISMISS_KEY = 'ut_email_banner_dismissed'

/**
 * blocking = le backend a refusé un enregistrement (403 email_not_verified) :
 * le bandeau devient non masquable et dit clairement que les enregistrements
 * sont bloqués tant que l'email n'est pas confirmé.
 */
export function EmailVerificationBanner({ onDismiss, blocking = false }: { onDismiss?: () => void; blocking?: boolean } = {}) {
  const { user } = useAuth()
  const toast = useToast()
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(EMAIL_BANNER_DISMISS_KEY) === '1'
  )
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  // Caché si :
  // - pas de user (logout)
  // - email déjà vérifié
  // - super_admin (pas de vérif requise pour le super-admin)
  // - dismissed cette session
  if (!user) return null
  if ((user as any).email_verified_at) return null
  if (user.role === 'super_admin') return null
  if (dismissed && !blocking) return null

  const dismiss = () => {
    sessionStorage.setItem(EMAIL_BANNER_DISMISS_KEY, '1')
    setDismissed(true)
    onDismiss?.()
  }

  const resend = async () => {
    if (sending) return
    setSending(true)
    try {
      const r = await api.post('/email/resend-verification')
      toast.push({ tone: 'success', title: r.data?.message || 'Email de vérification renvoyé.' })
      setSent(true)
    } catch (e: any) {
      const status = e?.response?.status
      const msg = status === 429
        ? 'Trop de tentatives. Patientez une minute avant de réessayer.'
        : (e?.response?.data?.message || "Échec de l'envoi. Réessayez plus tard.")
      toast.push({ tone: 'error', title: msg })
    } finally {
      setSending(false)
    }
  }

  return (
    <Alert
      severity="warning"
      icon={<Mail size={20} />}
      role={blocking ? 'alert' : 'status'}
      sx={SX_BANDEAU}
      action={
        <>
          {sent ? (
            <span className="inline-flex items-center gap-1 px-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 size={16} /> Email renvoyé
            </span>
          ) : (
            <Button size="small" color="inherit" variant="outlined" onClick={resend} disabled={sending}
              startIcon={sending ? <CircularProgress size={14} color="inherit" /> : <Mail size={16} />} sx={{ minHeight: 32 }}>
              {sending ? 'Envoi…' : "Renvoyer l'email"}
            </Button>
          )}
          {!blocking && (
            <IconButton size="small" color="inherit" onClick={dismiss} title="Masquer pour cette session" aria-label="Masquer ce message pour cette session">
              <X size={18} />
            </IconButton>
          )}
        </>
      }
    >
      <span className="block truncate text-sm">
        {blocking ? (
          <><strong>Confirmez votre email pour pouvoir enregistrer.</strong> Les créations et modifications attendent cette confirmation. Lien envoyé à <strong>{user.email}</strong>, pensez aux spams.</>
        ) : (
          <><strong>Confirmez votre email.</strong> Un lien a été envoyé à <strong>{user.email}</strong>, pensez à regarder dans les spams.</>
        )}
      </span>
    </Alert>
  )
}
