// src/features/auth/ResetPasswordPage.tsx — choisir un nouveau mot de passe depuis le lien reçu par email
import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, LogIn } from '../../ui/icons'
import { api } from '../../lib/axios'
import { Champ, ErreurFormulaire } from '../../ui/Champs'
import { PasswordStrength } from '../../ui/PasswordStrength'
import { CadreAuth, TitreAuth } from './CadreAuth'

function MotDePasse({ label, value, onChange, erreur, aide, autoFocus, children }: {
  label: string; value: string; onChange: (v: string) => void; erreur?: string | false; aide?: string; autoFocus?: boolean; children?: React.ReactNode
}) {
  const [voir, setVoir] = useState(false)
  return (
    <div>
      <Champ label={label} type={voir ? 'text' : 'password'} Icone={Lock} autoComplete="new-password" autoFocus={autoFocus} maxLength={190}
        value={value} onChange={onChange} erreur={erreur} aide={aide}
        fin={(
          <IconButton edge="end" aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={voir} onClick={() => setVoir(!voir)}>
            {voir ? <EyeOff size={18} /> : <Eye size={18} />}
          </IconButton>
        )} />
      {children}
    </div>
  )
}

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') ?? ''
  const email = params.get('email') ?? ''
  const lienValide = !!token && !!email
  // Lien d'invitation d'un nouveau membre de l'équipe (ou mot de passe réinitialisé par un responsable)
  const invitation = params.get('cas') === 'invitation'
  const refaire = invitation ? null : <Link to="/forgot-password" className="font-semibold underline">Refaire une demande</Link>

  const [mdp, setMdp] = useState('')
  const [mdp2, setMdp2] = useState('')
  const [tente, setTente] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [fait, setFait] = useState(false)
  const [erreur, setErreur] = useState('')
  const erreurMdp = mdp.length < 8 ? '8 caractères ou plus.' : ''
  const erreurMdp2 = mdp2 !== mdp ? 'Les deux mots de passe ne sont pas les mêmes.' : ''

  useEffect(() => {
    if (!fait) return
    const t = setTimeout(() => navigate('/login'), 3000)
    return () => clearTimeout(t)
  }, [fait, navigate])

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault()
    setTente(true)
    if (erreurMdp || erreurMdp2 || !lienValide) return
    setErreur('')
    setEnvoi(true)
    try {
      await api.post('/password/reset', { email, token, password: mdp, password_confirmation: mdp2 })
      setFait(true)
    } catch (err: any) {
      setErreur(err?.response?.data?.message || (invitation
        ? 'Cette invitation ne marche plus : elle a expiré ou a déjà servi. Demandez au responsable de votre agence de vous renvoyer un lien.'
        : 'Ce lien ne marche plus : il a expiré ou a déjà servi.'))
    } finally {
      setEnvoi(false)
    }
  }

  if (fait) return (
    <CadreAuth retour={false}>
      <TitreAuth Icone={CheckCircle2} titre={invitation ? 'Votre compte est prêt' : 'Mot de passe modifié'} ton="vert">
        Vous allez arriver sur la page de connexion dans 3 secondes.
      </TitreAuth>
      <Button component={Link} to="/login" fullWidth variant="contained" startIcon={<LogIn size={18} />} sx={{ minHeight: 44 }}>Se connecter maintenant</Button>
    </CadreAuth>
  )

  return (
    <CadreAuth>
      <TitreAuth Icone={KeyRound} titre={invitation ? 'Bienvenue dans l’équipe' : 'Nouveau mot de passe'}>
        {invitation
          ? <>Choisissez votre mot de passe pour vous connecter avec <strong>{email}</strong> : au moins 8 caractères, que vous n'utilisez pas ailleurs.</>
          : <>Choisissez un mot de passe d'au moins 8 caractères, que vous n'utilisez pas ailleurs.</>}
      </TitreAuth>
      {!lienValide && (
        <Alert severity="warning" sx={{ borderRadius: '10px', mb: 2 }}>
          Ce lien est incomplet. {refaire ?? 'Ouvrez le lien complet reçu par e-mail.'}
        </Alert>
      )}
      <form noValidate onSubmit={envoyer} className="space-y-4">
        <MotDePasse label={invitation ? 'Mot de passe' : 'Nouveau mot de passe'} autoFocus value={mdp} onChange={setMdp} erreur={tente && erreurMdp} aide="8 caractères ou plus.">
          <PasswordStrength password={mdp} />
        </MotDePasse>
        <MotDePasse label="Le même, une seconde fois" value={mdp2} onChange={setMdp2} erreur={tente && erreurMdp2} />
        <ErreurFormulaire>
          {erreur && <>{erreur} {refaire}</>}
        </ErreurFormulaire>
        <Button type="submit" fullWidth variant="contained" disabled={envoi || !lienValide} sx={{ minHeight: 44 }}
          startIcon={envoi ? <CircularProgress size={16} color="inherit" /> : <KeyRound size={18} />}>
          {envoi ? 'Enregistrement…' : invitation ? 'Créer mon mot de passe' : 'Enregistrer le mot de passe'}
        </Button>
      </form>
    </CadreAuth>
  )
}
