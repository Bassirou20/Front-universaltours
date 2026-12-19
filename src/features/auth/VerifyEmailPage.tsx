// src/features/auth/VerifyEmailPage.tsx — confirmation de l'adresse email depuis le lien reçu
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { CheckCircle2, LayoutGrid, LogIn, UserPlus, XCircle } from '../../ui/icons'
import { api } from '../../lib/axios'
import { useAuth } from '../../store/auth'
import { CadreAuth, TitreAuth } from './CadreAuth'
import { causeErreur } from '../../lib/erreurs'

type Status = 'verifying' | 'success' | 'error'

export default function VerifyEmailPage() {
  const { token } = useParams<{ token: string }>()
  const { connecte, refreshMe } = useAuth()
  const [status, setStatus] = useState<Status>('verifying')
  const [message, setMessage] = useState('')
  // Le lien ne sert qu'une fois : en développement (React.StrictMode) l'effet se lance
  // deux fois, le second appel échouerait. On ne vérifie donc qu'une fois.
  const verifiedOnce = useRef(false)

  useEffect(() => {
    if (!token) {
      setStatus('error')
      setMessage('Ce lien de confirmation est incomplet.')
      return
    }
    if (verifiedOnce.current) return
    verifiedOnce.current = true
    api.get(`/verify-email/${token}`)
      .then((r) => {
        setStatus('success')
        setMessage(r.data.message || 'Votre adresse email est confirmée.')
        if (connecte) refreshMe()
      })
      .catch((e) => {
        setStatus('error')
        setMessage(causeErreur(e, 'Ce lien ne marche plus : il a expiré ou a déjà servi.'))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (status === 'verifying') return (
    <CadreAuth retour={false}>
      <div className="flex flex-col items-center py-6 text-center" role="status">
        <CircularProgress size={40} />
        <h1 className="mt-5 text-xl font-bold text-gray-900 dark:text-white">Confirmation en cours…</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Cela prend quelques secondes.</p>
      </div>
    </CadreAuth>
  )

  if (status === 'success') return (
    <CadreAuth retour={false}>
      <TitreAuth Icone={CheckCircle2} titre="Email confirmé" ton="vert">{message}</TitreAuth>
      {connecte
        ? <Button component={Link} to="/dashboard" fullWidth variant="contained" startIcon={<LayoutGrid size={18} />} sx={{ minHeight: 44 }}>Ouvrir le tableau de bord</Button>
        : <Button component={Link} to="/login" fullWidth variant="contained" startIcon={<LogIn size={18} />} sx={{ minHeight: 44 }}>Se connecter</Button>}
    </CadreAuth>
  )

  return (
    <CadreAuth retour={false}>
      <TitreAuth Icone={XCircle} titre="Confirmation impossible" ton="rouge">{message}</TitreAuth>
      <div className="space-y-2">
        <Button component={Link} to="/login" fullWidth variant="contained" startIcon={<LogIn size={18} />} sx={{ minHeight: 44 }}>Se connecter</Button>
        <Button component={Link} to="/signup" fullWidth variant="outlined" startIcon={<UserPlus size={18} />} sx={{ minHeight: 44 }}>Créer un compte</Button>
      </div>
      <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">Une fois connecté, le bandeau en haut de l'application permet de recevoir un nouveau lien.</p>
    </CadreAuth>
  )
}
