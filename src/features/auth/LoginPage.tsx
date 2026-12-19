// src/features/auth/LoginPage.tsx — connexion : formulaire Material à gauche, aperçu de l'application à droite
import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import {
  Eye, EyeOff, LogIn, Mail, Lock, CalendarCheck, Check, CreditCard, FileText, LayoutGrid, Search, Users,
} from '../../ui/icons'
import { useAuth, type ReponseConnexion } from '../../store/auth'
import { api } from '../../lib/axios'
import { prechargerEnFond } from '../../lib/pages'
import { JOURS_ESSAI } from '../../lib/essai'
import { Champ } from '../../ui/Champs'
import logo from '../../assets/brand/hironda-mark.png'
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
            Bon retour parmi nous.
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed mb-7">
            Connectez-vous pour retrouver votre tableau de bord et vos opérations.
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

          <div className="mt-6 rounded-xl border border-[#052468]/[0.12] bg-[#052468]/[0.03] p-4 text-center dark:border-white/[0.1] dark:bg-white/[0.03]">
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

      {/* ═══════════════════ DROITE : APERÇU (exemples, pas de vraies données) ═══════════════════ */}
      <div
        aria-hidden="true"
        className="hidden lg:flex w-[58%] min-h-screen flex-col justify-center px-10 py-10 relative overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse 1000px 500px at top right, rgba(240,122,28,0.06), transparent 50%), radial-gradient(ellipse 1000px 500px at bottom left, rgba(5,36,104,0.06), transparent 50%), var(--ut-bg)',
        }}
      >
        <div className="text-[13px] text-[#1E4FD8] font-semibold mb-2.5 dark:text-[#7D9CF7]">Aperçu</div>
        <h2 className="text-[28px] font-light tracking-[-0.02em] leading-[1.15] mb-2 max-w-[460px] text-gray-900 dark:text-white">
          Votre <strong className="font-semibold">tableau de bord</strong>, à jour à chaque opération.
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed mb-7 max-w-[460px]">
          Réservations, factures, paiements et clients, au même endroit pour gagner du temps au quotidien.
        </p>

        <div className="bg-white border border-black/[0.08] rounded-[14px] overflow-hidden max-w-[580px]"
          style={{ boxShadow: '0 4px 12px rgba(0,0,0,0.03), 0 30px 80px rgba(5,36,104,0.12)' }}
        >
          <div className="flex items-center gap-1.5 px-3 py-2.5 bg-[#f5f5f4] border-b border-black/[0.08]">
            <div className="flex gap-1">
              <span className="w-2 h-2 rounded-full bg-[#ff5f56]" />
              <span className="w-2 h-2 rounded-full bg-[#ffbd2e]" />
              <span className="w-2 h-2 rounded-full bg-[#27c93f]" />
            </div>
            <div className="flex-1 bg-white border border-black/[0.08] rounded-md px-2.5 py-0.5 text-center text-[10px] text-gray-500 mx-2">
              Tableau de bord
            </div>
          </div>

          <div className="grid grid-cols-[60px_1fr] min-h-[320px]">
            <div className="bg-[#fafafa] border-r border-black/[0.08] py-3 px-1.5 flex flex-col items-center gap-1.5">
              <img src={logo} alt="" className="w-7 h-7 mb-2 object-contain" />
              <div className="w-[30px] h-[30px] rounded-[7px] bg-[#052468] text-white flex items-center justify-center">
                <LayoutGrid size={14} />
              </div>
              {[
                <CalendarCheck key="r" size={14} />,
                <FileText key="f" size={14} />,
                <CreditCard key="p" size={14} />,
                <Users key="c" size={14} />,
              ].map((icon, i) => (
                <div key={i} className="w-[30px] h-[30px] rounded-[7px] flex items-center justify-center text-gray-500">{icon}</div>
              ))}
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="text-[13px] font-bold text-gray-900">Tableau de bord</div>
                <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#f5f5f4] rounded-md text-[10px] text-gray-500">
                  <Search size={11} />
                  Rechercher
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-3">
                <KpiMock label="Réservations" value="128" />
                <KpiMock label="Encaissé" value="12,4 M" />
                <KpiMock label="Clients" value="86" />
              </div>

              <div className="border border-black/[0.08] rounded-lg overflow-hidden bg-white">
                <div className="grid grid-cols-[1.5fr_1fr_1fr_0.8fr] gap-1.5 px-2.5 py-1.5 bg-[#fafafa] border-b border-black/[0.08] text-[9.5px] text-gray-500 font-semibold">
                  <span>Client</span>
                  <span>Référence</span>
                  <span>Montant</span>
                  <span>État</span>
                </div>
                <TableRow avatar="AD" color="bg-[#052468]" name="Amadou Diallo" reference="VAG-AV-0516" amount="450 000" tone="ok" status="Payée" delay={700} />
                <TableRow avatar="FN" color="bg-emerald-600" name="Fatou Ndiaye" reference="VAG-HOT-0517" amount="120 000" tone="warn" status="À relancer" delay={900} />
                <TableRow avatar="MS" color="bg-[#B9540D]" name="Moussa Sarr" reference="VAG-VIS-0518" amount="85 000" tone="info" status="Émise" delay={1100} />
              </div>
            </div>
          </div>
        </div>

        <FloatingToast className="absolute top-[8%] right-[3%]" icon={<Check size={15} />} tone="emerald"
          title="Paiement Wave reçu" sub="450 000 XOF, Amadou Diallo" delay={1300} />
        <FloatingToast className="absolute bottom-[12%] right-[5%]" icon={<CalendarCheck size={15} />} tone="sky"
          title="Nouvelle réservation" sub="Dakar – Paris, 3 passagers" delay={1600} />
      </div>

      <style>{`
        @keyframes countUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeInRow { from { opacity: 0; transform: translateX(-8px); } to { opacity: 1; transform: translateX(0); } }
        @keyframes floatIn { from { opacity: 0; transform: translateY(10px) scale(0.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @media (prefers-reduced-motion: reduce) { .ut-anim { animation: none !important; } }
      `}</style>
    </div>
  )
}

function KpiMock({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#fcfcfc] border border-black/[0.08] rounded-lg p-2.5">
      <div className="text-[10px] text-gray-500 font-semibold">{label}</div>
      <div className="ut-anim text-[17px] font-semibold tracking-[-0.02em] mt-1 tabular-nums text-gray-900" style={{ animation: 'countUp 1.5s ease-out 0.5s both' }}>
        {value}
      </div>
    </div>
  )
}

function TableRow({ avatar, color, name, reference, amount, tone, status, delay }: {
  avatar: string; color: string; name: string; reference: string; amount: string; tone: 'ok' | 'warn' | 'info'; status: string; delay: number
}) {
  const pillCls = {
    ok: 'bg-emerald-500/15 text-emerald-700',
    warn: 'bg-amber-500/20 text-amber-800',
    info: 'bg-sky-500/15 text-sky-700',
  }[tone]
  return (
    <div
      className="ut-anim grid grid-cols-[1.5fr_1fr_1fr_0.8fr] gap-1.5 px-2.5 py-1.5 border-b border-black/[0.08] last:border-b-0 text-[10.5px] items-center text-gray-900"
      style={{ animation: `fadeInRow 0.4s ease-out ${delay}ms both` }}
    >
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <span className={`w-5 h-5 rounded-full ${color} text-white flex items-center justify-center text-[9px] font-bold flex-shrink-0`}>{avatar}</span>
        <span className="truncate">{name}</span>
      </span>
      <span className="text-[9.5px] text-gray-500 truncate">{reference}</span>
      <span className="text-[10px] font-semibold tabular-nums">{amount}</span>
      <span><span className={`inline-block px-1.5 py-px rounded-full text-[9px] font-semibold ${pillCls}`}>{status}</span></span>
    </div>
  )
}

function FloatingToast({ className, icon, tone, title, sub, delay }: {
  className: string; icon: React.ReactNode; tone: 'emerald' | 'sky'; title: string; sub: string; delay: number
}) {
  const toneCls = tone === 'emerald' ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'
  return (
    <div
      className={`ut-anim ${className} bg-white border border-black/[0.08] rounded-xl px-3 py-2.5 flex items-center gap-2.5`}
      style={{ boxShadow: '0 8px 24px rgba(5,36,104,0.10)', animation: `floatIn 0.6s ease-out ${delay}ms both` }}
    >
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${toneCls}`}>{icon}</div>
      <div className="leading-tight">
        <div className="text-[12px] font-semibold text-gray-900">{title}</div>
        <div className="text-[11px] text-gray-500 mt-px">{sub}</div>
      </div>
    </div>
  )
}
