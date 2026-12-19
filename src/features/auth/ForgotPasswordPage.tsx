// src/features/auth/ForgotPasswordPage.tsx — demander un lien pour choisir un nouveau mot de passe
import { useState } from 'react'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { CheckCircle2, KeyRound, Mail, Send } from '../../ui/icons'
import { api } from '../../lib/axios'
import { Champ, ErreurFormulaire } from '../../ui/Champs'
import { CadreAuth, TitreAuth } from './CadreAuth'
import { phraseErreur } from '../../lib/erreurs'

const emailValide = (v: string) => /^\S+@\S+\.\S+$/.test(v)

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [tente, setTente] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [envoye, setEnvoye] = useState('')
  const [erreur, setErreur] = useState('')
  const erreurEmail = !email.trim() ? 'Indiquez votre email.' : !emailValide(email.trim()) ? "Cet email n'est pas valide." : ''

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault()
    setTente(true)
    if (erreurEmail) return
    setErreur('')
    setEnvoi(true)
    try {
      await api.post('/password/forget', { email: email.trim() })
      setEnvoye(email.trim())
    } catch (err: any) {
      setErreur(phraseErreur(err, "La demande n'a pas pu être envoyée."))
    } finally {
      setEnvoi(false)
    }
  }

  if (envoye) return (
    <CadreAuth>
      <TitreAuth Icone={CheckCircle2} titre="Email envoyé" ton="vert">
        Si un compte existe pour <span className="font-semibold text-gray-800 dark:text-gray-200">{envoye}</span>, un lien pour choisir un nouveau mot de passe arrive dans quelques minutes.
      </TitreAuth>
      <p className="text-sm text-gray-500 dark:text-gray-400">Rien reçu ? Regardez dans les courriers indésirables, ou refaites la demande.</p>
      <Button fullWidth variant="outlined" sx={{ mt: 3, minHeight: 44 }} onClick={() => { setEnvoye(''); setTente(false) }}>Refaire la demande</Button>
    </CadreAuth>
  )

  return (
    <CadreAuth>
      <TitreAuth Icone={KeyRound} titre="Mot de passe oublié">
        Indiquez l'email de votre compte : vous recevrez un lien pour choisir un nouveau mot de passe.
      </TitreAuth>
      <form noValidate onSubmit={envoyer} className="space-y-4">
        <Champ label="Email" type="email" Icone={Mail} autoComplete="email" autoFocus placeholder="vous@agence.com" maxLength={190}
          value={email} onChange={setEmail} erreur={tente && erreurEmail} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
        <Button type="submit" fullWidth variant="contained" disabled={envoi} sx={{ minHeight: 44 }}
          startIcon={envoi ? <CircularProgress size={16} color="inherit" /> : <Send size={18} />}>
          {envoi ? 'Envoi en cours…' : 'Envoyer le lien'}
        </Button>
      </form>
    </CadreAuth>
  )
}
