// src/features/auth/LoginPage.tsx — connexion : formulaire Material à gauche, écran de l'application à droite
import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import {
  Eye, EyeOff, LogIn, Mail, Lock,
} from '../../ui/icons'
import { useAuth, type ReponseConnexion } from '../../store/auth'
import { api } from '../../lib/axios'
import { prechargerEnFond } from '../../lib/pages'
import { JOURS_ESSAI } from '../../lib/essai'
import { Champ } from '../../ui/Champs'
import logo from '../../assets/brand/hironda-mark.png'
import ecranTableauDeBord from '../../assets/accueil/ecran-tableau-de-bord.webp'
import { GoogleButton, SeparateurOu, googleActif } from './GoogleButton'
import { RetourAccueil } from './CadreAuth'
import { CodeConnexion } from './CodeConnexion'
import { phraseErreur } from '../../lib/erreurs'

const emailValide = (email: string) => /^\S+@\S+\.\S+$/.test(email)

type ReponseGoogle = ReponseConnexion & {
  double?: boolean
  defi?: string
  nouveau?: boolean
  message?: string
  profil?: { email: string; prenom: string; nom: string }
}

export default function LoginPage() {
  const { login, setSession, refreshMe } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [voir, setVoir] = useState(false)
  const [tente, setTente] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [googleEnCours, setGoogleEnCours] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Mot de passe accepté, code de l'application attendu (double vérification)
  const [defi, setDefi] = useState<string | null>(() => (location.state as { defi?: string } | null)?.defi ?? null)

  // Pendant la saisie, le tableau de bord se télécharge : il s'ouvre aussitôt après la connexion
  useEffect(() => prechargerEnFond(['/dashboard'], 800), [])

  const erreurEmail = !email.trim() ? 'Indiquez votre email.' : !emailValide(email.trim()) ? "Cet email n'est pas valide." : ''
  const erreurMdp = !mdp ? 'Indiquez votre mot de passe.' : mdp.length < 4 ? 'Ce mot de passe est trop court.' : ''

  // Le profil complet (photo, email confirmé…) remplace celui de la réponse de connexion,
  // qui n'a que l'essentiel : sans ça, la photo n'apparaissait qu'après un rechargement.
  // Mot de passe provisoire : page Profil. Super-admin : page Plateforme.
  const apresConnexion = async () => {
    const me = await refreshMe()
    if (me?.must_change_password) {
      navigate('/profile?force_pwd=1', { replace: true })
      return
    }
    if (me?.role === 'super_admin') {
      navigate('/super-admin/dashboard', { replace: true })
      return
    }
    navigate('/dashboard')
  }

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault()
    setTente(true)
    if (erreurEmail || erreurMdp) return
    setError(null)
    setEnvoi(true)
    try {
      const r = await login(email.trim(), mdp)
      if (!r.ok) {
        if (r.defi) setDefi(r.defi)
        else setError(r.message ?? "L'adresse e-mail ou le mot de passe n'est pas le bon. Vérifiez les deux, ou cliquez sur « Mot de passe oublié ? ».")
        return
      }
      await apresConnexion()
    } finally {
      setEnvoi(false)
    }
  }

  // Connexion avec Google : l'API vérifie le jeton. Pas de compte : on propose l'inscription.
  const onGoogle = async (credential: string) => {
    setError(null)
    setGoogleEnCours(true)
    try {
      const { data } = await api.post<ReponseGoogle>('/auth/google', { credential })
      if (data.double && data.defi) {
        setDefi(data.defi)
        return
      }
      if (setSession(data)) {
        await apresConnexion()
        return
      }
      if (data.nouveau && data.profil) {
        navigate('/signup', { state: { google: { credential, ...data.profil } } })
        return
      }
      setError("Google n'a pas confirmé votre compte. Réessayez, ou connectez-vous avec votre e-mail et votre mot de passe.")
    } catch (e: any) {
      setError(phraseErreur(e, "La connexion avec Google n'a pas marché."))
    } finally {
      setGoogleEnCours(false)
    }
  }

  return (
    <div className="min-h-screen flex bg-[var(--ut-bg)]">

      {/* ═══════════════════ GAUCHE : FORMULAIRE ═══════════════════ */}
      <main className="w-full lg:w-[42%] min-h-screen bg-white lg:border-r border-black/[0.08] flex flex-col justify-center px-6 sm:px-10 py-10 dark:bg-panel dark:border-white/[0.08]">
        <div className="w-full max-w-[380px] mx-auto">

          <RetourAccueil />

          <Link to="/" className="flex items-center gap-2.5 mb-10 w-fit">
            <img src={logo} alt="" className="h-9 w-auto" />
            <span className="leading-tight">
              <span className="block text-[15px] font-bold text-gray-900 dark:text-white">Hironda</span>
              <span className="block text-[12px] text-gray-500 dark:text-gray-400 mt-px">Gestion d'agence de voyage</span>
            </span>
          </Link>

          {defi ? (
            <CodeConnexion defi={defi}
              onConnecte={async (r) => { if (setSession(r)) await apresConnexion() }}
              onRetour={(message) => { setDefi(null); setMdp(''); setTente(false); setError(message ?? null) }} />
          ) : (<>
          <h1 className="text-[26px] font-bold tracking-[-0.02em] leading-[1.15] mb-2 text-gray-900 dark:text-white">
            Connexion à Hironda
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed mb-7">
            Retrouvez votre tableau de bord, vos ventes et vos factures.
          </p>

          {error && (
            <Alert severity="error" role="alert" sx={{ borderRadius: '10px', mb: 2 }}>
              <AlertTitle sx={{ fontWeight: 700, mb: 0.25 }}>Connexion impossible</AlertTitle>
              {error}
            </Alert>
          )}

          {googleActif && (
            <>
              <GoogleButton texte="signin_with" contexte="signin" onCredential={onGoogle} disabled={googleEnCours || envoi} />
              {googleEnCours && (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-gray-500" role="status">
                  <CircularProgress size={12} /> Connexion avec Google…
                </p>
              )}
              <SeparateurOu texte="ou avec votre email" />
            </>
          )}

          <form noValidate onSubmit={envoyer} className="space-y-4">
            <Champ id="connexion-email" label="Email" type="email" Icone={Mail} autoComplete="email" placeholder="vous@agence.com" maxLength={190}
              value={email} onChange={setEmail} erreur={tente && erreurEmail} />

            <div>
              <Champ id="connexion-mdp" label="Mot de passe" type={voir ? 'text' : 'password'} Icone={Lock} autoComplete="current-password" maxLength={190}
                value={mdp} onChange={setMdp} erreur={tente && erreurMdp}
                fin={(
                  <IconButton edge="end" aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={voir} onClick={() => setVoir(!voir)}>
                    {voir ? <EyeOff size={18} /> : <Eye size={18} />}
                  </IconButton>
                )} />
              <div className="mt-1 flex justify-end">
                <Button component={Link} to="/forgot-password" size="small" sx={{ fontWeight: 600 }}>Mot de passe oublié ?</Button>
              </div>
            </div>

            <Button type="submit" fullWidth variant="contained" disabled={envoi} sx={{ minHeight: 46 }}
              startIcon={envoi ? <CircularProgress size={16} color="inherit" /> : <LogIn size={18} />}>
              {envoi ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>

          <div className="mt-6 border-t border-[#052468]/[0.12] pt-5 text-center dark:border-white/[0.1]">
            <p className="text-sm text-gray-600 dark:text-gray-300">Pas encore de compte ?</p>
            <Button component={Link} to="/signup" color="primary" variant="text" sx={{ mt: 0.5, fontWeight: 700 }}>
              Créer mon agence : {JOURS_ESSAI} jours gratuits
            </Button>
          </div>
          </>)}

          <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <Lock size={13} aria-hidden="true" />
            © {new Date().getFullYear()} Hironda, connexion sécurisée
          </p>
        </div>
      </main>

      {/* ═══════════════════ DROITE : UN ÉCRAN RÉEL (agence fictive de la vidéo de démo) ═══════════════════ */}
      <div className="hidden min-h-screen w-[58%] flex-col justify-center bg-[#F3F6FC] px-10 py-10 lg:flex xl:px-14 dark:bg-[var(--ut-bg)]">
        <h2 className="max-w-[520px] text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-[#052468] dark:text-white">
          Le tableau de bord vous dit ce qui est payé, ce qui reste dû et ce qu'il y a à faire
        </h2>
        <figure className="mt-7 max-w-[900px]">
          <img src={ecranTableauDeBord} width={1800} height={1120} loading="lazy" decoding="async" draggable={false}
            alt="Le tableau de bord d'Hironda, avec une agence de démonstration."
            className="block h-auto w-full rounded-lg border border-[#052468]/15 bg-white" />
          <figcaption className="mt-3 text-[13px] text-gray-600 dark:text-gray-400">Agence de démonstration : les noms et les montants sont fictifs.</figcaption>
        </figure>
      </div>
    </div>
  )
}
