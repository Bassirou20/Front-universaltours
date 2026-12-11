// src/features/auth/SignupPage.tsx
// Inscription d'une agence : seulement ce qu'il faut pour ouvrir l'espace (nom de l'agence,
// prénom, nom, email, mot de passe). Le préfixe des références est créé par l'API à partir
// du nom ; préfixe, téléphone, adresse et logo se modifient ensuite dans les paramètres.
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormHelperText from '@mui/material/FormHelperText'
import IconButton from '@mui/material/IconButton'
import {
  Eye, EyeOff, CheckCircle2, AlertCircle, Building2, Lock, Mail, Plane, User,
} from '../../ui/icons'
import { Champ } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { JOURS_ESSAI } from '../../lib/essai'
import { useAuth } from '../../store/auth'
import { useToast } from '../../ui/Toasts'
import { PasswordStrength } from '../../ui/PasswordStrength'
import logo from '../../assets/brand/hironda-mark.png'
import { GoogleButton, SeparateurOu, googleActif } from './GoogleButton'
import { RetourAccueil } from './CadreAuth'
import ApercuInscription from './ApercuInscription'

type SignupForm = {
  agency_name: string
  owner_email: string
  owner_prenom: string
  owner_nom: string
  owner_password: string
  terms_accepted: boolean
  /** Honeypot anti-bot : doit rester vide (champ masqué, jamais rempli par un humain). */
  website: string
}
type FieldKey = Exclude<keyof SignupForm, 'website'>

// Politique alignée sur le backend (Password::defaults) : 8 caractères min,
// au moins une lettre ET un chiffre.
const passwordMeetsPolicy = (pwd: string): boolean =>
  pwd.length >= 8 && /[a-zA-Z]/.test(pwd) && /[0-9]/.test(pwd)
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Compte Google choisi : l'email vient de Google, pas de mot de passe à créer. */
type IdentiteGoogle = { credential: string; email: string; prenom: string; nom: string }

type SignupResponse = {
  message: string
  agency: { id: number; name: string; slug: string; ref_prefix: string }
  user: { id: number; email: string; prenom: string; nom: string; role: string }
  token: string
}

// Debounce générique
function useDebounced<T>(value: T, delay = 400): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}

export default function SignupPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const { setSession } = useAuth()
  // Arrivée depuis « Se connecter avec Google » sans compte : le profil Google est déjà là
  const [google, setGoogle] = useState<IdentiteGoogle | null>(
    () => (location.state as { google?: IdentiteGoogle } | null)?.google ?? null,
  )
  const [googleEnCours, setGoogleEnCours] = useState(false)
  const uid = useId()
  const fid = (k: string) => `${uid}-${k}`
  const formRef = useRef<HTMLFormElement>(null)

  const [showPwd, setShowPwd] = useState(false)
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [form, setForm] = useState<SignupForm>({
    agency_name: '',
    owner_email: '',
    owner_prenom: google?.prenom ?? '',
    owner_nom: google?.nom ?? '',
    owner_password: '',
    terms_accepted: false,
    website: '',
  })

  const set = <K extends keyof SignupForm>(k: K, v: SignupForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setServerErrors((e) => ({ ...e, [k]: undefined }))
  }

  // ── Vérif en temps réel : email déjà utilisé ? ──
  const debouncedEmail = useDebounced(form.owner_email)
  const [emailAvailable, setEmailAvailable] = useState<boolean | null>(null)

  useEffect(() => {
    if (!debouncedEmail || !EMAIL_RE.test(debouncedEmail)) { setEmailAvailable(null); return }
    let cancelled = false
    api.post('/signup/check-email', { email: debouncedEmail })
      .then((r) => { if (!cancelled) setEmailAvailable(r.data.available) })
      .catch(() => { if (!cancelled) setEmailAvailable(null) })
    return () => { cancelled = true }
  }, [debouncedEmail])

  // ── Validation (affichée après la première tentative d'envoi) ──
  const clientErrors: Partial<Record<FieldKey, string>> = {}
  if (form.agency_name.trim().length < 2) clientErrors.agency_name = "Indiquez le nom de votre agence."
  if (!form.owner_prenom.trim()) clientErrors.owner_prenom = 'Indiquez votre prénom.'
  if (!form.owner_nom.trim()) clientErrors.owner_nom = 'Indiquez votre nom.'
  if (!google) {
    if (!EMAIL_RE.test(form.owner_email.trim())) clientErrors.owner_email = 'Indiquez une adresse email valide.'
    else if (emailAvailable === false) clientErrors.owner_email = 'Un compte existe déjà avec cet email.'
    if (!passwordMeetsPolicy(form.owner_password)) clientErrors.owner_password = 'Au moins 8 caractères, dont une lettre et un chiffre.'
  }
  if (!form.terms_accepted) clientErrors.terms_accepted = "Acceptez les conditions d'utilisation pour continuer."

  const errorOf = (k: FieldKey): string | undefined => {
    // Utile dès la saisie, sans attendre l'envoi
    if (k === 'owner_email' && emailAvailable === false && !google) return clientErrors.owner_email
    return serverErrors[k] ?? (tried ? clientErrors[k] : undefined)
  }

  // ── Mutation signup ──
  const signupMut = useMutation({
    mutationFn: async (payload: SignupForm) => {
      if (!google) {
        // L'API attend encore une confirmation du mot de passe : un seul champ, avec le bouton
        // « afficher », suffit ; on lui renvoie donc le même mot de passe.
        return (await api.post<SignupResponse>('/signup', { ...payload, owner_password_confirmation: payload.owner_password })).data
      }
      const { agency_name, owner_prenom, owner_nom, terms_accepted, website } = payload
      return (await api.post<SignupResponse>('/signup/google', {
        credential: google.credential, agency_name, owner_prenom, owner_nom, terms_accepted, website,
      })).data
    },
    onSuccess: (data) => {
      // Session établie côté client (comme le login) puis navigation sans rechargement.
      setSession(data.token, data.user as any)
      toast.push({ tone: 'success', title: data.message })
      navigate('/dashboard', { replace: true })
    },
    onError: (e: any) => {
      // Jeton Google expiré (valable une heure) ou compte déjà créé
      if (google && (e?.response?.status === 401 || e?.response?.status === 409)) {
        toast.push({ tone: 'error', title: e?.response?.data?.message || 'La connexion avec Google a expiré. Cliquez de nouveau sur le bouton Google.' })
        setGoogle(null)
        return
      }
      const errs = e?.response?.data?.errors as Record<string, string[]> | undefined
      if (errs) {
        const mapped: Partial<Record<FieldKey, string>> = {}
        for (const [k, v] of Object.entries(errs)) mapped[k as FieldKey] = v[0]
        setServerErrors(mapped)
        const firstKey = Object.keys(mapped)[0]
        setTimeout(() => document.getElementById(fid(firstKey))?.focus(), 0)
        if (!Object.keys(mapped).some((k) => document.getElementById(fid(k)))) {
          toast.push({ tone: 'error', title: Object.values(mapped)[0] || 'Vérifiez les informations saisies.' })
        }
      } else {
        toast.push({ tone: 'error', title: e?.response?.data?.message || "La création de l'agence a échoué. Réessayez." })
      }
    },
  })

  // « S'inscrire avec Google » : compte existant → connexion directe ; sinon on garde le profil Google
  const onGoogle = async (credential: string) => {
    setGoogleEnCours(true)
    try {
      const { data } = await api.post<{ token?: string; user?: SignupResponse['user']; nouveau?: boolean; profil?: Omit<IdentiteGoogle, 'credential'> }>('/auth/google', { credential })
      if (data.token) {
        setSession(data.token, data.user as any)
        toast.push({ tone: 'success', title: 'Vous aviez déjà un compte : vous êtes connecté.' })
        navigate('/dashboard', { replace: true })
        return
      }
      const profil = data.profil
      if (profil) {
        setGoogle({ credential, ...profil })
        setForm((f) => ({ ...f, owner_prenom: f.owner_prenom || profil.prenom, owner_nom: f.owner_nom || profil.nom }))
        setServerErrors({})
      }
    } catch (e: any) {
      toast.push({ tone: 'error', title: e?.response?.data?.message || 'La connexion avec Google a échoué. Réessayez.' })
    } finally {
      setGoogleEnCours(false)
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    const firstInvalid = (Object.keys(clientErrors) as FieldKey[])[0]
    if (firstInvalid) {
      document.getElementById(fid(firstInvalid))?.focus()
      return
    }
    signupMut.mutate({ ...form, agency_name: form.agency_name.trim(), owner_email: form.owner_email.trim(), owner_prenom: form.owner_prenom.trim(), owner_nom: form.owner_nom.trim() })
  }

  const nbErrors = Object.keys(clientErrors).length
  const availability = (ok: boolean | null) =>
    ok === null ? null : ok
      ? <CheckCircle2 size={18} className="text-emerald-600" aria-label="Email disponible" />
      : <AlertCircle size={18} className="text-rose-600" aria-label="Email déjà utilisé" />

  return (
    <div className="min-h-screen flex bg-[var(--ut-bg)]">

      {/* ═══════════════════ GAUCHE : FORMULAIRE ═══════════════════ */}
      <main className="w-full lg:w-[55%] min-h-screen bg-white lg:border-r border-black/[0.08] flex flex-col justify-center px-5 sm:px-10 py-10 dark:bg-panel dark:border-white/[0.08]">
        <div className="w-full max-w-[480px] mx-auto">

          <RetourAccueil />

          <Link to="/" className="flex items-center gap-2.5 mb-8 w-fit">
            <img src={logo} alt="" className="h-9 w-auto" />
            <span className="text-[15px] font-bold text-gray-900 dark:text-white">Hironda</span>
          </Link>

          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">Créez votre agence</h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">{JOURS_ESSAI} jours d'essai gratuit, sans carte bancaire et sans engagement.</p>

          {googleActif && !google && (
            <>
              <GoogleButton texte="signup_with" contexte="signup" onCredential={onGoogle} disabled={googleEnCours} />
              {googleEnCours && (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-gray-600" role="status">
                  <CircularProgress size={12} /> Connexion avec Google…
                </p>
              )}
              <SeparateurOu texte="ou remplissez le formulaire" />
            </>
          )}

          <form ref={formRef} onSubmit={submit} noValidate className="space-y-4">

            {/* Champ piège pour les robots : hors écran, ignoré des lecteurs d'écran et du clavier */}
            <div aria-hidden="true" className="absolute -left-[9999px] top-0 h-0 w-0 overflow-hidden" tabIndex={-1}>
              <label htmlFor="website">Ne pas remplir ce champ</label>
              <input id="website" type="text" name="website" tabIndex={-1} autoComplete="off"
                value={form.website} onChange={(e) => set('website', e.target.value)} />
            </div>

            {tried && nbErrors > 0 && (
              <Alert severity="error" role="alert" sx={{ borderRadius: '10px' }}>
                {nbErrors === 1 ? 'Un champ est à corriger' : `${nbErrors} champs sont à corriger`} avant de créer votre agence.
              </Alert>
            )}

            <Champ id={fid('agency_name')} label="Nom de l'agence" requis Icone={Building2} autoComplete="organization" placeholder="Atlantique Voyages" maxLength={150}
              value={form.agency_name} onChange={(v) => set('agency_name', v)} erreur={errorOf('agency_name')}
              aide="Logo, téléphone et adresse se complètent ensuite dans les paramètres." />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Champ id={fid('owner_prenom')} label="Prénom" requis Icone={User} autoComplete="given-name" maxLength={100}
                value={form.owner_prenom} onChange={(v) => set('owner_prenom', v)} erreur={errorOf('owner_prenom')} />
              <Champ id={fid('owner_nom')} label="Nom" requis autoComplete="family-name" maxLength={100}
                value={form.owner_nom} onChange={(v) => set('owner_nom', v)} erreur={errorOf('owner_nom')} />
            </div>

            {google ? (
              <Alert severity="success" icon={<CheckCircle2 size={20} />} sx={{ borderRadius: '10px', alignItems: 'center' }}
                action={<Button size="small" onClick={() => setGoogle(null)} sx={{ fontWeight: 700 }}>Changer</Button>}>
                <span className="block font-semibold">Compte Google</span>
                <span className="block break-all">{google.email}</span>
                <span className="block text-xs">Vous vous connecterez avec Google : pas de mot de passe à créer.</span>
              </Alert>
            ) : (
              <>
                <div>
                  <Champ id={fid('owner_email')} label="Email" requis type="email" Icone={Mail} autoComplete="email" inputMode="email" placeholder="vous@agence.com" maxLength={190}
                    value={form.owner_email} onChange={(v) => set('owner_email', v)} erreur={errorOf('owner_email')}
                    aide="Il servira à vous connecter."
                    fin={EMAIL_RE.test(form.owner_email) ? availability(emailAvailable) : undefined} />
                  {emailAvailable === false && (
                    <p className="mt-1.5 text-xs text-gray-600 dark:text-gray-300">
                      C'est votre compte ? <Link to="/login" className="font-semibold text-[#052468] underline dark:text-[var(--ut-bleu)]">Connectez-vous</Link>
                      {' '}ou <Link to="/forgot-password" className="font-semibold text-[#052468] underline dark:text-[var(--ut-bleu)]">choisissez un nouveau mot de passe</Link>.
                    </p>
                  )}
                </div>

                <div>
                  <Champ id={fid('owner_password')} label="Mot de passe" requis type={showPwd ? 'text' : 'password'} Icone={Lock} autoComplete="new-password" maxLength={190}
                    value={form.owner_password} onChange={(v) => set('owner_password', v)} erreur={errorOf('owner_password')}
                    aide="8 caractères ou plus, dont une lettre et un chiffre."
                    fin={(
                      <IconButton edge="end" onClick={() => setShowPwd((v) => !v)} aria-pressed={showPwd}
                        aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
                        {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                      </IconButton>
                    )} />
                  <PasswordStrength password={form.owner_password} />
                </div>
              </>
            )}

            {/* ── Conditions ── */}
            <div>
              <FormControlLabel
                sx={{ alignItems: 'flex-start', ml: -0.75, mr: 0 }}
                control={(
                  <Checkbox size="small" checked={form.terms_accepted} onChange={(e) => set('terms_accepted', e.target.checked)} sx={{ mt: -0.5 }}
                    slotProps={{ input: { id: fid('terms_accepted'), 'aria-invalid': errorOf('terms_accepted') ? true : undefined, 'aria-describedby': errorOf('terms_accepted') ? `${fid('terms_accepted')}-error` : undefined } as React.InputHTMLAttributes<HTMLInputElement> }} />
                )}
                label={(
                  <span className="block pt-0.5 text-sm text-gray-700 dark:text-gray-200">
                    J'accepte les <a href="/cgu" target="_blank" rel="noopener noreferrer" className="text-[#052468] underline dark:text-[var(--ut-bleu)]">conditions d'utilisation</a> et
                    la <a href="/confidentialite" target="_blank" rel="noopener noreferrer" className="text-[#052468] underline dark:text-[var(--ut-bleu)]">politique de confidentialité</a>.
                  </span>
                )} />
              {errorOf('terms_accepted') && (
                <FormHelperText error id={`${fid('terms_accepted')}-error`} sx={{ mx: 0 }}>{errorOf('terms_accepted')}</FormHelperText>
              )}
            </div>

            <Button type="submit" fullWidth variant="contained" color="secondary" disabled={signupMut.isPending} sx={{ minHeight: 48 }}
              startIcon={signupMut.isPending ? <CircularProgress size={16} color="inherit" /> : <Plane size={18} />}>
              {signupMut.isPending ? 'Création de votre agence…' : 'Créer mon agence'}
            </Button>

            <p className="text-center text-sm text-gray-600 dark:text-gray-300">
              Déjà un compte ? <Link to="/login" className="font-semibold text-[#052468] underline dark:text-[var(--ut-bleu)]">Se connecter</Link>
            </p>
          </form>
        </div>
      </main>

      {/* ═══════════════════ DROITE : APERÇU DE LA FACTURE ═══════════════════ */}
      <ApercuInscription nomAgence={form.agency_name} />
    </div>
  )
}
