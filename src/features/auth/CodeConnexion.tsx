// src/features/auth/CodeConnexion.tsx — double vérification : le code demandé après le mot de passe
import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { ArrowLeft, KeyRound, LogIn, Smartphone } from '../../ui/icons'
import { api } from '../../lib/axios'
import type { ReponseConnexion } from '../../store/auth'
import { Champ } from '../../ui/Champs'
import { phraseErreur } from '../../lib/erreurs'

export function CodeConnexion({ defi, onConnecte, onRetour }: {
  /** Preuve, donnée par l'API, que le mot de passe est juste (valable 10 minutes). */
  defi: string
  onConnecte: (r: ReponseConnexion) => Promise<void>
  onRetour: (message?: string) => void
}) {
  const [secours, setSecours] = useState(false)
  const [code, setCode] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  const verifier = async (saisi: string) => {
    if (envoi || !saisi.trim()) return
    setErreur('')
    setEnvoi(true)
    try {
      await onConnecte((await api.post<ReponseConnexion>('/login/double', { defi, code: saisi.trim() })).data)
    } catch (e: any) {
      if (e?.response?.status === 410) { onRetour(e.response.data?.message); return }
      setErreur(phraseErreur(e, "Ce code n'a pas pu être vérifié."))
      setCode('')
    } finally {
      setEnvoi(false)
    }
  }
  const saisir = (v: string) => {
    if (secours) { setCode(v); return }
    const chiffres = v.replace(/\D/g, '').slice(0, 6)
    setCode(chiffres)
    // Le sixième chiffre suffit : pas besoin de chercher le bouton
    if (chiffres.length === 6) verifier(chiffres)
  }

  return (
    <>
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#052468] text-white dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)]">
        {secours ? <KeyRound size={24} /> : <Smartphone size={24} />}
      </span>
      <h1 className="mb-2 text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-gray-900 dark:text-white">{secours ? 'Votre code de secours' : 'Votre code de connexion'}</h1>
      <p className="mb-6 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
        {secours ? "L'un des codes gardés quand vous avez activé la double vérification. Chaque code ne sert qu'une fois."
          : 'Ouvrez votre application de codes (Google Authenticator, Microsoft Authenticator…) et saisissez les 6 chiffres affichés pour Hironda.'}
      </p>
      {erreur && <Alert severity="error" role="alert" sx={{ borderRadius: '10px', mb: 2 }}>{erreur}</Alert>}
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); verifier(code) }}>
        <Champ key={secours ? 'secours' : 'app'} label={secours ? 'Code de secours' : 'Code à 6 chiffres'} Icone={KeyRound} autoFocus value={code} onChange={saisir}
          inputMode={secours ? 'text' : 'numeric'} autoComplete={secours ? 'off' : 'one-time-code'} maxLength={secours ? 20 : 7} placeholder={secours ? 'abcde-fghjk' : '123456'} />
        <Button type="submit" fullWidth variant="contained" disabled={envoi || !code.trim()} sx={{ minHeight: 46 }}
          startIcon={envoi ? <CircularProgress size={16} color="inherit" /> : <LogIn size={18} />}>
          {envoi ? 'Vérification…' : 'Se connecter'}
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button size="small" startIcon={<ArrowLeft size={18} />} onClick={() => onRetour()} sx={{ fontWeight: 600 }}>Revenir</Button>
        <Button size="small" onClick={() => { setSecours(!secours); setCode(''); setErreur('') }} sx={{ fontWeight: 600 }}>
          {secours ? "Utiliser mon application" : "Je n'ai pas mon téléphone"}
        </Button>
      </div>
    </>
  )
}
