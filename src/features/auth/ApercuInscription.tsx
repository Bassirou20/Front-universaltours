// src/features/auth/ApercuInscription.tsx — panneau de droite de l'inscription : une facture
// d'exemple qui prend le nom de l'agence pendant qu'on le tape, puis les trois étapes suivantes.
// Tout ce qui est affiché est un exemple : aucun vrai client, aucun chiffre de la plateforme.
import { useId } from 'react'
import { JOURS_ESSAI } from '../../lib/essai'

/** Même règle que l'API (SignupService::generateUniquePrefix), pour l'aperçu seulement. */
function prefixe(nom: string): string {
  const mots = nom.toUpperCase().split(/[\s\-_]+/).filter((m) => /^[A-Z]/.test(m))
  const brut = mots.length >= 3 ? mots[0][0] + mots[1][0] + mots[2][0]
    : mots.length === 2 ? mots[0][0] + mots[1].slice(0, 2)
      : mots.length === 1 ? mots[0].slice(0, 3) : 'AGN'
  return brut.replace(/[^A-Z]/g, '').padEnd(3, 'X').slice(0, 3)
}

function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean)
  if (!mots.length) return 'VA'
  return (mots.length === 1 ? mots[0].slice(0, 2) : mots[0][0] + mots[1][0]).toUpperCase()
}

const ETAPES = [
  ['Ajoutez votre logo et votre cachet', 'Ils apparaissent sur vos factures et vos devis.'],
  ['Invitez votre équipe', 'Chaque agent a son accès, vous gardez la main.'],
  ['Enregistrez votre première vente', 'Billet, hôtel, visa ou voyage de groupe.'],
] as const

export default function ApercuInscription({ nomAgence }: { nomAgence: string }) {
  const nom = nomAgence.trim()
  const affiche = nom || 'Votre agence'
  const maintenant = new Date()
  const numero = `${prefixe(affiche)}-FAC-${maintenant.toISOString().slice(2, 10).replace(/-/g, '')}-001`
  const date = maintenant.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div aria-hidden="true"
      className="relative hidden w-[45%] flex-col justify-center overflow-hidden bg-[#052468] px-12 py-10 text-white lg:flex"
      style={{ background: 'radial-gradient(ellipse 900px 600px at 85% 0%, rgba(125,156,247,0.16), transparent 60%), #052468' }}>

      {/* Trajet d'avion en pointillés, seul décor du panneau */}
      <svg className="pointer-events-none absolute -right-10 top-10 h-48 w-[110%] text-[#7D9CF7]/25" viewBox="0 0 600 200" fill="none" preserveAspectRatio="none">
        <path d="M0 170 C 180 20, 420 20, 600 120" stroke="currentColor" strokeWidth="2" strokeDasharray="6 10" />
      </svg>

      <div className="relative mx-auto w-full max-w-[440px]">
        <h2 className="text-[28px] font-bold leading-tight tracking-[-0.02em]">Vos factures, à votre nom.</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/75">
          Tapez le nom de votre agence : l'aperçu ci-dessous suit votre saisie.
        </p>

        <Facture nom={affiche} vide={!nom} numero={numero} date={date} initiales={initiales(nom)} />

        <ol className="mt-9 space-y-4">
          {ETAPES.map(([titre, texte], i) => (
            <li key={titre} className="flex items-start gap-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#7D9CF7]/50 text-[13px] font-bold text-[#7D9CF7]">{i + 1}</span>
              <span>
                <span className="block text-sm font-semibold">{titre}</span>
                <span className="block text-[13px] text-white/70">{texte}</span>
              </span>
            </li>
          ))}
        </ol>

        <p className="mt-9 border-t border-white/15 pt-5 text-[13px] leading-relaxed text-white/75">
          Essai complet de {JOURS_ESSAI} jours, sans carte bancaire. À la fin, vous choisissez une formule ou vous arrêtez, sans frais.
        </p>
      </div>

      <style>{`
        @keyframes apercuEntre { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @media (prefers-reduced-motion: reduce) { .apercu-facture { animation: none !important; } }
      `}</style>
    </div>
  )
}

function Facture({ nom, vide, numero, date, initiales }: { nom: string; vide: boolean; numero: string; date: string; initiales: string }) {
  return (
    <div className="apercu-facture relative mt-7 rounded-2xl bg-white p-5 text-gray-900 shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
      style={{ animation: 'apercuEntre 0.6s ease-out 0.15s both' }}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#052468] text-[15px] font-bold text-white">{initiales}</span>
          <span className="min-w-0">
            <span className={`block truncate text-[15px] font-bold ${vide ? 'text-gray-400' : ''}`}>{nom}</span>
            <span className="block text-xs text-gray-500">Dakar, Sénégal</span>
          </span>
        </div>
        <span className="shrink-0 text-right">
          <span className="block text-[13px] font-bold">Facture</span>
          <span className="block text-[11px] tabular-nums text-gray-500">{numero}</span>
        </span>
      </div>

      <div className="mt-4 flex justify-between border-t border-gray-100 pt-3 text-xs text-gray-500">
        <span>Client : <span className="font-semibold text-gray-800">Awa Ndiaye</span></span>
        <span>{date}</span>
      </div>

      <div className="mt-3 space-y-2 text-[13px]">
        <div className="flex justify-between gap-3"><span>Billet Dakar Paris, aller-retour</span><span className="tabular-nums">450 000</span></div>
        <div className="flex justify-between gap-3"><span>Hôtel à Paris, 4 nuits</span><span className="tabular-nums">280 000</span></div>
      </div>

      <div className="mt-3 flex items-end justify-between border-t border-gray-100 pt-3">
        <span className="text-xs text-gray-500">Payé par Wave</span>
        <span className="text-right">
          <span className="block text-xs text-gray-500">Total</span>
          <span className="block text-lg font-bold tabular-nums text-[#052468]">730 000 XOF</span>
        </span>
      </div>

      <Cachet nom={nom} />
    </div>
  )
}

/** Cachet rond : le nom de l'agence tourne sur le bord, comme un vrai tampon. */
function Cachet({ nom }: { nom: string }) {
  const id = `cachet-${useId().replace(/:/g, '')}`
  const texte = nom.length > 30 ? `${nom.slice(0, 29)}…` : nom
  const taille = Math.min(11, 200 / Math.max(10, texte.length * 0.62))
  return (
    <svg viewBox="0 0 100 100" className="absolute -bottom-8 left-[36%] h-24 w-24 -rotate-12 text-[#052468]/70" fill="none">
      <defs><path id={id} d="M 18 50 A 32 32 0 1 1 82 50 A 32 32 0 1 1 18 50" /></defs>
      <circle cx="50" cy="50" r="45" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="24" stroke="currentColor" strokeWidth="1.5" />
      <text fill="currentColor" fontSize={taille} fontWeight="700" letterSpacing="0.5">
        <textPath href={`#${id}`} startOffset="25%" textAnchor="middle">{texte}</textPath>
      </text>
      <text x="50" y="54" fill="currentColor" fontSize="12" fontWeight="800" textAnchor="middle">Payé</text>
    </svg>
  )
}
