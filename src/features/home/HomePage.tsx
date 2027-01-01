// src/features/home/HomePage.tsx
// Page d'accueil publique. Reprend la version d'origine (titre « La gestion de votre agence,
// enfin simplifiée. » entouré de cartes flottantes), améliorée le 2026-12-04 :
// - les cartes montrent de vraies fonctions d'Hironda avec des données d'exemple :
//   aucune note, aucun pourcentage ni chiffre présenté comme un résultat réel ;
// - suivi client, tarifs (mêmes montants que config/billing.php), questions fréquentes à jour ;
// - photos Unsplash (licence gratuite, usage commercial) dans « Pour qui ? », copiées dans src/assets/accueil ;
// - boutons Material à l'orange foncé de la charte, menu sur téléphone.
// Les versions précédentes sont dans Frontend/sauvegardes (accueil-ancienne-retrouvee,
// accueil-photos-avant-retour-2026-12-04).
import { useState, useEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import type { SxProps, Theme } from '@mui/material/styles'
import {
  AlarmClock, Archive, ArrowRight, Banknote, BarChart3, Briefcase, Building, Calculator, CalendarCheck,
  Check, CheckCircle2, ChevronRight, Clock, CreditCard, FileText, FolderOpen, Gift, Globe2, HelpCircle,
  KeyRound, LayoutGrid, Link2, ListChecks, Lock, Mail, MailCheck, Menu, MessageCircle, Phone, Plane, Play,
  Route, ShieldCheck, Smartphone, Stamp, Ticket, TrendingUp, Truck, Upload, UserCheck, Users, X, Zap,
} from '../../ui/icons'
import AccessRequestModal from './AccessRequestModal'
import DemoFenetre from '../demo/DemoFenetre'
import { AGENCY, agencyWhatsAppUrl } from '../../lib/agencyConfig'
import { JOURS_ESSAI } from '../../lib/essai'
import { useAujourdhui } from '../../lib/aujourdhui'
import { FORMULES, prixFormule } from '../../lib/formules'
import { googleActif } from '../auth/GoogleButton'
import logoMark from '../../assets/brand/hironda-mark.png'
import photoAgentIndependant from '../../assets/accueil/agent-independant.webp' // photo-1758876202167-f81c995c3fdc
import photoAgenceEquipe from '../../assets/accueil/agence-equipe.webp' // photo-1573164574397-dd250bc8a598
import photoEquipe from '../../assets/accueil/equipe.webp' // photo-1573497701240-345a300b8d36
import photoOumrah from '../../assets/accueil/oumrah.webp' // photo-1693590614566-1d3ea9ef32f7

// ─── Couleurs (charte Hironda) ───────────────────────────────────────────────
// Texte #1a1916, texte courant #555450, petit texte #6f6e69 (lisible sur blanc).
// Couleur principale : le bleu de l'oiseau du logo #265EF2 (boutons, icônes, titres en couleur),
// #1E4FD8 pour un petit texte bleu. Marine #052468 pour le foncé. L'orange #F07A1C ne reste
// que pour de petits signaux (pastille de compte, mois en cours des graphiques).
const BLEU_TEXTE = 'text-[#1E4FD8]'

const sxPrincipal: SxProps<Theme> = {
  borderRadius: 999, fontWeight: 700, textTransform: 'none', color: '#fff', whiteSpace: 'nowrap',
  background: 'linear-gradient(135deg, #265EF2 0%, #1E4FD8 100%)',
  boxShadow: '0 10px 28px -8px rgba(38,94,242,0.55)',
  '&:hover': { background: 'linear-gradient(135deg, #1E4FD8 0%, #1A44BD 100%)', boxShadow: '0 14px 34px -8px rgba(38,94,242,0.7)' },
}
const sxContour: SxProps<Theme> = {
  borderRadius: 999, fontWeight: 600, textTransform: 'none', color: '#1a1916', bgcolor: '#fff', whiteSpace: 'nowrap',
  borderColor: 'rgba(0,0,0,0.16)', boxShadow: '0 4px 12px rgba(0,0,0,0.04)',
  '&:hover': { borderColor: '#1a1916', bgcolor: '#fff' },
}
const sxMarine: SxProps<Theme> = {
  borderRadius: '12px', fontWeight: 600, textTransform: 'none', color: '#052468', borderColor: 'rgba(5,36,104,0.25)',
  '&:hover': { borderColor: '#052468', bgcolor: 'rgba(5,36,104,0.04)' },
}

const LIENS = [
  { href: '#features', label: 'Fonctionnalités' },
  { href: '#suivi', label: 'Suivi client' },
  { href: '#securite', label: 'Sécurité' },
  { href: '#audience', label: 'Pour qui ?' },
  { href: '#pricing', label: 'Tarifs' },
  { href: '#help', label: 'Aide' },
]

// ─── Formules (src/lib/formules.ts, mêmes montants que config/billing.php) ──
const PRICING_PLANS = FORMULES.map((f) => ({
  cle: f.cle, name: f.nom, price: prixFormule(f.prix), period: f.prix == null ? '' : 'XOF / mois',
  tagline: f.accroche, features: f.points, highlighted: f.miseEnAvant,
}))

const FONCTIONS: { icon: ReactNode; titre: string; texte: string; nouveau?: boolean }[] = [
  { icon: <Plane size={20} />, titre: 'Réservations', texte: "Billets d'avion, hôtels, locations de voiture et assurances, avec les voyageurs et le fournisseur." },
  { icon: <Route size={20} />, titre: 'Voyages organisés', texte: 'Excursions, circuits, Oumrah : départs datés, places, inscriptions et bénéfice par départ.' },
  { icon: <Ticket size={20} />, titre: 'Production et groupes', texte: "Pour chaque départ : les prestations à réserver, la liste des voyageurs, les bons d'échange et les carnets de voyage.", nouveau: true },
  { icon: <Stamp size={20} />, titre: 'Demandes de visa', texte: 'Chaque demande avec ses pièces, son avancement et sa facture.' },
  { icon: <Calculator size={20} />, titre: 'Devis', texte: 'Coûts ligne par ligne, prix par personne calculé tout seul, programme jour par jour.' },
  { icon: <Globe2 size={20} />, titre: 'Proposition en ligne', texte: 'Votre client ouvre un lien, voit le programme et le prix, puis donne son accord ou pose sa question.', nouveau: true },
  { icon: <ListChecks size={20} />, titre: "Tâches de l'équipe", texte: "Qui fait quoi, et pour quand. Hironda crée les tâches répétitives à votre place, selon vos réglages.", nouveau: true },
  { icon: <AlarmClock size={20} />, titre: 'Rappels avant les départs', texte: 'Passeport bientôt expiré, solde à encaisser, visa pas encore obtenu : signalés à temps.', nouveau: true },
  { icon: <FolderOpen size={20} />, titre: 'Dossiers client', texte: "Billet, hôtel et visa d'un même voyage réunis : facturé, payé et reste à payer d'un coup d'œil. Dès la formule Pro." },
  { icon: <FileText size={20} />, titre: 'Factures et devis', texte: "En PDF à votre logo et à vos couleurs, avec un avoir en cas d'annulation." },
  { icon: <Banknote size={20} />, titre: 'Paiements', texte: 'Un paiement peut mêler avoir, espèces, Wave, Orange Money ou carte. Échéancier et reçu à votre cachet.' },
  { icon: <MessageCircle size={20} />, titre: 'Relances WhatsApp', texte: 'La liste des factures à relancer et un message prêt avec le reste à payer.' },
  { icon: <Truck size={20} />, titre: 'Fournisseurs', texte: 'Compagnies, hôtels, assurances, loueurs : classés par type et par ville, importés depuis Excel.' },
  { icon: <BarChart3 size={20} />, titre: "Chiffre d'affaires", texte: "Par mois et par année, avec les ventes, les encaissements et le reste à encaisser.", nouveau: true },
  { icon: <Smartphone size={20} />, titre: 'Sur ordinateur et téléphone', texte: "Hironda s'installe comme une application, sans passer par un magasin d'applications.", nouveau: true },
]

// ─── Sécurité : seulement ce que l'application fait vraiment (pas de certification, pas de « 100 % ») ──
const PROTECTIONS: { icon: ReactNode; titre: string; texte: string }[] = [
  { icon: <Lock size={20} />, titre: 'Passeports et pièces chiffrés', texte: 'Les numéros de passeport et les documents de vos clients sont enregistrés sous une forme illisible sans la clé.' },
  { icon: <Smartphone size={20} />, titre: 'Double vérification', texte: "En plus du mot de passe, un code affiché sur votre téléphone. Un mot de passe volé ne suffit plus pour entrer." },
  { icon: <MailCheck size={20} />, titre: 'Alerte de connexion', texte: "Compte ouvert sur un nouvel appareil ? Vous recevez un e-mail et pouvez fermer cette session à distance." },
  { icon: <Building size={20} />, titre: 'Chaque agence chez elle', texte: "Vos clients, vos ventes et vos factures ne sont jamais visibles par une autre agence." },
  { icon: <KeyRound size={20} />, titre: 'Chacun ses accès', texte: "Propriétaire, administrateur ou agent : chaque rôle a ses droits. Le journal garde qui a fait quoi, et quand." },
  { icon: <Archive size={20} />, titre: 'Sauvegarde chaque nuit', texte: "Toutes les données sont copiées automatiquement, et la copie est chiffrée elle aussi." },
]

const PUBLICS: { icon: ReactNode; photo: string; titre: string; texte: string }[] = [
  { icon: <UserCheck size={20} />, photo: photoAgentIndependant, titre: 'Agents indépendants', texte: "Un outil pro dès le premier client, sans frais d'installation." },
  { icon: <Building size={20} />, photo: photoAgenceEquipe, titre: 'Petites agences', texte: "Les ventes et les paiements de toute l'équipe, au même endroit." },
  { icon: <Briefcase size={20} />, photo: photoEquipe, titre: 'Agences établies', texte: 'Plusieurs agents, chacun son rôle et ses accès, et un journal de chaque action.' },
  { icon: <Globe2 size={20} />, photo: photoOumrah, titre: 'Voyages de groupe', texte: 'Excursions, circuits, Oumrah : départs, places, inscriptions et bénéfice par départ.' },
]

// Les 7 derniers mois, pour l'exemple de graphique des encaissements (« Juil », « Août », « Déc »…)
function derniersMois(n: number, auj: Date) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(auj.getFullYear(), auj.getMonth() - (n - 1 - i), 1)
    const m = d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')
    return m.charAt(0).toUpperCase() + m.slice(1)
  })
}

// ─── Apparition au défilement ───────────────────────────────────────────────
function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true)
          obs.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -60px 0px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return { ref, visible }
}

function RevealSection({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  const { ref, visible } = useReveal<HTMLElement>()
  return (
    <section
      ref={ref}
      id={id}
      className={['scroll-mt-20 transition-all duration-700 ease-out motion-reduce:transition-none', visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8 motion-reduce:opacity-100 motion-reduce:translate-y-0', className].join(' ')}
    >
      {children}
    </section>
  )
}

// Petit titre au-dessus des grands titres de section (en minuscules, orange lisible)
function Surtitre({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className={`inline-flex items-center gap-1.5 text-[13px] font-semibold mb-3 ${BLEU_TEXTE}`}>
      {icon}
      {children}
    </div>
  )
}

function EnTete({ icon, surtitre, titre, texte }: { icon: ReactNode; surtitre: string; titre: ReactNode; texte?: ReactNode }) {
  return (
    <div className="text-center mb-12 sm:mb-14">
      <Surtitre icon={icon}>{surtitre}</Surtitre>
      <h2 className="text-[30px] sm:text-[42px] font-light tracking-[-0.025em] leading-[1.1] text-[#1a1916] max-w-[700px] mx-auto mb-4">{titre}</h2>
      {texte && <p className="text-[15px] text-[#555450] max-w-[580px] mx-auto leading-relaxed">{texte}</p>}
    </div>
  )
}

// ─── Cartes ─────────────────────────────────────────────────────────────────
function Fonction({ icon, titre, texte, nouveau, idx }: { icon: ReactNode; titre: string; texte: string; nouveau?: boolean; idx: number }) {
  const { ref, visible } = useReveal()
  return (
    <div
      ref={ref}
      className={[
        'group relative overflow-hidden bg-white border border-black/[0.08] rounded-2xl p-6 transition-all duration-500 motion-reduce:transition-none',
        'hover:border-[#265EF2]/40 hover:-translate-y-1 hover:shadow-[0_20px_40px_-12px_rgba(38,94,242,0.18)]',
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 motion-reduce:opacity-100 motion-reduce:translate-y-0',
      ].join(' ')}
      style={{ transitionDelay: visible ? `${(idx % 3) * 80}ms` : '0ms' }}
    >
      <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-[#265EF2]/0 group-hover:bg-[#265EF2]/10 blur-2xl transition-colors duration-700" aria-hidden="true" />
      <div className="relative">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#265EF2]/15 to-[#265EF2]/5 text-[#265EF2] flex items-center justify-center mb-4 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
          {icon}
        </div>
        <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15.5px] font-semibold text-[#1a1916] mb-1.5 tracking-[-0.005em]">
          {titre}
          {nouveau && <span className={`rounded-full bg-[#265EF2]/10 px-2 py-0.5 text-[12px] font-semibold tracking-normal ${BLEU_TEXTE}`}>Nouveau</span>}
        </h3>
        <p className="text-[13.5px] text-[#555450] leading-relaxed">{texte}</p>
      </div>
    </div>
  )
}

function Public({ icon, photo, titre, texte, idx }: { icon: ReactNode; photo: string; titre: string; texte: string; idx: number }) {
  const { ref, visible } = useReveal()
  return (
    <div
      ref={ref}
      className={[
        'group bg-white border border-black/[0.08] rounded-2xl overflow-hidden transition-all duration-500 motion-reduce:transition-none',
        'hover:border-[#265EF2]/40 hover:-translate-y-1 hover:shadow-[0_20px_40px_-12px_rgba(38,94,242,0.18)]',
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 motion-reduce:opacity-100 motion-reduce:translate-y-0',
      ].join(' ')}
      style={{ transitionDelay: visible ? `${idx * 100}ms` : '0ms' }}
    >
      <div className="relative h-40 bg-[#e8edf5] overflow-hidden">
        <img src={photo} alt="" loading="lazy" decoding="async" draggable={false}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
      </div>
      <div className="relative px-5 pb-6 pt-8">
        <span className="absolute -top-6 left-5 w-12 h-12 rounded-full bg-white text-[#265EF2] ring-4 ring-white shadow-[0_8px_20px_-8px_rgba(5,36,104,0.35)] flex items-center justify-center">
          {icon}
        </span>
        <h3 className="text-[15px] font-semibold text-[#1a1916] mb-1.5">{titre}</h3>
        <p className="text-[13px] text-[#555450] leading-relaxed">{texte}</p>
      </div>
    </div>
  )
}

function Faq({ icon, question, answer }: { icon: ReactNode; question: string; answer: ReactNode }) {
  return (
    <details className="group bg-white border border-black/[0.08] rounded-xl overflow-hidden transition-colors hover:border-[#265EF2]/40 open:border-[#265EF2]/40">
      <summary className="flex items-center gap-3 px-5 py-4 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
        <span className="w-8 h-8 rounded-lg bg-[#265EF2]/10 text-[#265EF2] flex items-center justify-center shrink-0 group-open:bg-[#265EF2] group-open:text-white transition-colors">
          {icon}
        </span>
        <span className="flex-1 text-[14.5px] font-semibold text-[#1a1916]">{question}</span>
        <ChevronRight size={16} className="text-[#6f6e69] shrink-0 transition-transform duration-300 group-open:rotate-90 group-open:text-[#265EF2]" />
      </summary>
      <div className="px-5 pb-4 sm:pl-[60px] text-[13.5px] text-[#555450] leading-relaxed">{answer}</div>
    </details>
  )
}

// Carte flottante du haut de page : entrée en douceur, puis léger flottement.
// L'enveloppe porte la position et l'entrée, l'intérieur le flottement.
function FloatCard({ children, className = '', style, floatDelay = '0s', delay = 0, lente = false }: {
  children: ReactNode; className?: string; style?: CSSProperties; floatDelay?: string; delay?: number; lente?: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className={`opacity-0 animate-scale-in ${className}`}
      style={{ animationDelay: `${delay}ms`, filter: 'drop-shadow(0 18px 35px rgba(5,36,104,0.10)) drop-shadow(0 6px 14px rgba(0,0,0,0.04))', ...style }}
    >
      <div className={`inline-block transition-transform duration-300 hover:scale-105 ${lente ? 'animate-float-slow' : 'animate-float'}`} style={{ animationDelay: floatDelay }}>
        {children}
      </div>
    </div>
  )
}

function ToastMobile({ icon, ton, titre, sous, delay }: { icon: ReactNode; ton: 'vert' | 'ciel'; titre: string; sous: string; delay: number }) {
  return (
    <div
      aria-hidden="true"
      className="flex items-center gap-2.5 bg-white border border-black/[0.08] rounded-xl px-3 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.10)] opacity-0 animate-fade-in-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${ton === 'vert' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>{icon}</span>
      <span className="leading-tight min-w-0">
        <span className="block text-[12.5px] font-semibold text-[#1a1916]">{titre}</span>
        <span className="block text-[12px] text-[#6f6e69] mt-px truncate">{sous}</span>
      </span>
    </div>
  )
}

// ─── Illustration : la page de suivi que reçoit le client ───────────────────
function MockSuivi() {
  return (
    <div className="w-[250px] sm:w-[270px] rounded-[2.4rem] bg-[#020c24] p-2.5 shadow-[0_40px_80px_-30px_rgba(5,36,104,0.7)]" aria-hidden="true">
      <div className="rounded-[1.9rem] bg-white overflow-hidden">
        <div className="flex justify-center pt-2.5"><span className="h-1.5 w-16 rounded-full bg-black/10" /></div>
        <div className="px-5 pt-4 pb-5">
          <div className="text-[12px] font-semibold text-[#052468]">Teranga Voyages</div>
          <div className="mt-3 text-[17px] font-bold text-[#1a1916] leading-snug">Bonjour Fatou,</div>
          <div className="text-[12px] text-[#555450]">Voici où en est votre Oumrah de mars.</div>
          <ul className="mt-4 space-y-2.5">
            {[
              { t: 'Billet émis', fait: true },
              { t: 'Hôtel réservé', fait: true },
              { t: 'Visa : pièces reçues', fait: false },
            ].map((e) => (
              <li key={e.t} className="flex items-center gap-2.5 text-[13px] text-[#1a1916]">
                {e.fait ? <CheckCircle2 size={17} className="text-emerald-600 shrink-0" /> : <Clock size={17} className="text-amber-600 shrink-0" />}
                {e.t}
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-black/[0.08] pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] text-[#555450]">Reste à régler</span>
              <span className="text-[16px] font-bold tabular-nums text-[#1a1916]">550 000 XOF</span>
            </div>
            <div className="mt-3 rounded-lg bg-[#265EF2] text-white text-[13px] font-semibold text-center py-2.5">Envoyer mon justificatif</div>
            <div className="mt-2 text-[12px] text-[#6f6e69] text-center leading-snug">Capture Wave ou Orange Money</div>
          </div>
        </div>
      </div>
    </div>
  )
}

const WHATSAPP_PATH =
  'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413'

// ─── Page ────────────────────────────────────────────────────────────────────
export default function HomePage() {
  const [accessOpen, setAccessOpen] = useState(false)
  const [demo, setDemo] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [menu, setMenu] = useState(false)
  const auj = useAujourdhui()
  const mois = derniersMois(7, auj)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Menu du téléphone : Échap le referme
  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu])

  const contact = () => { setMenu(false); setAccessOpen(true) }

  // overflow-x-clip (et non hidden) : la barre de navigation reste collée en haut
  return (
    <div className="min-h-screen bg-[#fafaf9] text-[#1a1916] overflow-x-clip">

      {/* ═══════════════════ FOND DÉCORATIF ═══════════════════ */}
      <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 -right-20 w-[500px] h-[500px] rounded-full opacity-30 animate-float-slow"
          style={{ background: 'radial-gradient(circle, #265EF2 0%, transparent 65%)' }} />
        <div className="absolute bottom-[20%] -left-32 w-[600px] h-[600px] rounded-full opacity-20 animate-float"
          style={{ background: 'radial-gradient(circle, #052468 0%, transparent 65%)', animationDelay: '2s' }} />
      </div>

      {/* ═══════════════════ NAVIGATION ═══════════════════ */}
      <nav
        aria-label="Navigation principale"
        className={[
          'sticky top-0 z-50 px-4 sm:px-10 transition-all duration-300',
          scrolled || menu ? 'py-2.5 bg-white/95 backdrop-blur-md border-b border-black/[0.08] shadow-[0_4px_20px_-8px_rgba(0,0,0,0.08)]' : 'py-4 bg-white/80 backdrop-blur-sm',
        ].join(' ')}
      >
        <div className="flex items-center justify-between gap-3 max-w-[1200px] mx-auto">
          <a href="#top" className="flex items-center gap-2.5 min-w-0 animate-fade-in-down" onClick={() => setMenu(false)}>
            <img src={logoMark} alt="" className="h-9 w-auto" draggable={false} />
            <span className="leading-tight">
              <span className="block text-[15px] font-bold text-[#1a1916] tracking-[-0.015em]">Hironda</span>
              <span className="hidden sm:block text-[12px] text-[#6f6e69] mt-px whitespace-nowrap">Logiciel pour agences de voyage</span>
            </span>
          </a>

          <div className="hidden xl:flex items-center gap-1 whitespace-nowrap animate-fade-in-down" style={{ animationDelay: '100ms' }}>
            {LIENS.map((l) => (
              <a key={l.href} href={l.href} className="text-[14px] text-[#555450] hover:text-[#1a1916] font-medium transition-colors px-3 py-2 rounded-lg hover:bg-black/[0.04]">
                {l.label}
              </a>
            ))}
            <button type="button" onClick={contact} className="text-[14px] text-[#555450] hover:text-[#1a1916] font-medium transition-colors px-3 py-2 rounded-lg hover:bg-black/[0.04]">
              Contact
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 animate-fade-in-down" style={{ animationDelay: '200ms' }}>
            <Link to="/login" className="hidden sm:inline-flex items-center px-3 py-2 text-[14px] text-[#555450] hover:text-[#1a1916] font-medium transition-colors rounded-lg hover:bg-black/[0.04] whitespace-nowrap">
              Se connecter
            </Link>
            <Button component={Link} to="/signup" variant="contained" disableElevation endIcon={<ChevronRight size={16} />} sx={{ ...sxPrincipal, px: 2.25, minHeight: 40, fontSize: 14, borderRadius: '12px' }}>
              Essai gratuit<span className="hidden sm:inline">&nbsp;{JOURS_ESSAI} jours</span>
            </Button>
            <button
              type="button"
              className="xl:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl text-[#1a1916] hover:bg-black/[0.05]"
              aria-expanded={menu}
              aria-controls="menu-accueil"
              aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'}
              onClick={() => setMenu((m) => !m)}
            >
              {menu ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {menu && (
          <div id="menu-accueil" className="xl:hidden max-w-[1200px] mx-auto pt-3 pb-2 animate-fade-in-down">
            <div className="flex flex-col">
              {LIENS.map((l) => (
                <a key={l.href} href={l.href} onClick={() => setMenu(false)} className="px-2 py-3 text-[16px] font-medium text-[#1a1916] border-b border-black/[0.06]">{l.label}</a>
              ))}
              <button type="button" onClick={contact} className="text-left px-2 py-3 text-[16px] font-medium text-[#1a1916] border-b border-black/[0.06]">Contact</button>
              <Button component={Link} to="/login" variant="outlined" sx={{ ...sxMarine, mt: 1.5, minHeight: 48, fontSize: 15 }}>Se connecter</Button>
            </div>
          </div>
        )}
      </nav>

      {/* ═══════════════════ EN-TÊTE : titre entouré de cartes ═══════════════════ */}
      <section id="top" className="relative px-5 sm:px-10 pt-10 sm:pt-16 pb-16 sm:pb-28"
        style={{ background: 'radial-gradient(ellipse 1100px 600px at center top, rgba(38,94,242,0.07), transparent 60%)' }}
      >
        <div className="relative max-w-[1280px] mx-auto lg:min-h-[780px] xl:min-h-[840px]">

          {/* ─── Contenu central ─── */}
          <div className="relative z-10 max-w-[760px] mx-auto text-center pt-6 sm:pt-12">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-black/[0.08] mb-7 shadow-[0_4px_12px_rgba(0,0,0,0.04)] text-[13px] font-semibold text-[#1a1916] opacity-0 animate-fade-in-up">
              <Gift size={14} className="text-[#265EF2]" aria-hidden="true" />
              {JOURS_ESSAI} jours d'essai gratuit, sans carte bancaire
            </div>

            <h1 className="text-[40px] sm:text-[60px] lg:text-[72px] font-bold leading-[1.03] tracking-[-0.035em] text-[#1a1916] mb-5 opacity-0 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
              La gestion de votre agence,<br />
              <span
                className="inline-block bg-clip-text text-transparent animate-gradient-pan pb-1"
                style={{ backgroundImage: 'linear-gradient(110deg, #265EF2 0%, #1E4FD8 25%, #052468 60%, #265EF2 100%)', backgroundSize: '300% 100%' }}
              >
                enfin simplifiée.
              </span>
            </h1>

            <p className="text-[15px] sm:text-[17px] text-[#555450] leading-relaxed max-w-[580px] mx-auto mb-9 opacity-0 animate-fade-in-up" style={{ animationDelay: '200ms' }}>
              Réservations, voyages organisés, visas, factures et paiements Wave ou Orange Money :
              tout est réuni dans une seule application, pensée pour faire gagner du temps à votre équipe.
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 opacity-0 animate-fade-in-up" style={{ animationDelay: '300ms' }}>
              <Button component={Link} to="/signup" variant="contained" disableElevation endIcon={<ArrowRight size={18} />} sx={{ ...sxPrincipal, px: 3.5, minHeight: 52, fontSize: 15.5 }}>
                Essai gratuit {JOURS_ESSAI} jours
              </Button>
              <Button variant="outlined" onClick={() => setDemo(true)} startIcon={<Play size={22} />} sx={{ ...sxContour, px: 3, minHeight: 52, fontSize: 15.5 }}>
                Demander une démo
              </Button>
              <Button component={Link} to="/login" variant="outlined" sx={{ ...sxContour, px: 3.5, minHeight: 52, fontSize: 15.5 }}>
                Se connecter
              </Button>
            </div>

            <ul className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-[#6f6e69] opacity-0 animate-fade-in-up" style={{ animationDelay: '400ms' }}>
              <li className="inline-flex items-center gap-1.5"><Lock size={14} aria-hidden="true" />Passeports et documents chiffrés</li>
              <li className="inline-flex"><a href="#securite" className="inline-flex items-center gap-1.5 underline-offset-2 hover:text-[#1a1916] hover:underline"><ShieldCheck size={14} aria-hidden="true" />Vos données protégées</a></li>
              <li className="inline-flex items-center gap-1.5"><Check size={14} aria-hidden="true" />Sans engagement</li>
            </ul>
          </div>

          {/* ─── Cartes flottantes : des exemples de ce que l'application affiche ─── */}

          {/* En haut à gauche : un dossier client */}
          <FloatCard className="hidden lg:block absolute top-[160px] left-[2%] xl:left-[8%]" floatDelay="0.8s" delay={600}>
            <div className="flex items-center gap-2.5 bg-gradient-to-br from-[#e6f7fe] to-[#fff1e6] rounded-2xl pl-3 pr-4 py-2.5 border border-white">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#265EF2] to-[#052468] flex items-center justify-center text-white font-bold text-sm">FD</div>
              <div className="leading-tight">
                <div className="text-[12.5px] font-bold text-[#1a1916]">Fatou Diop</div>
                <div className="mt-1 text-[11px] text-[#555450] flex items-center gap-1.5">
                  <span className="inline-block px-1.5 py-px rounded-full bg-[#265EF2] text-white text-[10px] font-semibold">Dossier</span>
                  Oumrah de mars
                </div>
              </div>
            </div>
          </FloatCard>

          {/* En haut à droite : l'équipe et ses rôles */}
          <FloatCard className="hidden lg:block absolute top-[140px] right-[2%] xl:right-[8%]" lente floatDelay="1.2s" delay={750}>
            <div className="bg-white rounded-2xl px-4 py-3 border border-black/[0.06]">
              <div className="text-[11.5px] font-semibold text-[#555450] mb-2">Votre équipe</div>
              <div className="flex items-center -space-x-2 mb-2">
                {[
                  { bg: 'bg-[#265EF2]', t: 'AD' },
                  { bg: 'bg-blue-600', t: 'FN' },
                  { bg: 'bg-[#B9540D]', t: 'MS' },
                  { bg: 'bg-emerald-600', t: 'AS' },
                ].map((a) => (
                  <div key={a.t} className={`w-7 h-7 rounded-full ${a.bg} ring-2 ring-white text-white text-[9px] font-bold flex items-center justify-center`}>{a.t}</div>
                ))}
                <div className="w-7 h-7 rounded-full bg-gray-100 ring-2 ring-white text-[#555450] text-[9px] font-bold flex items-center justify-center ml-1">+3</div>
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <ShieldCheck size={12} />
                Chacun ses accès
              </div>
            </div>
          </FloatCard>

          {/* Au milieu à gauche : ventes du mois, par type */}
          <FloatCard className="hidden lg:block absolute top-[340px] left-[2%] xl:left-[5%]" floatDelay="0.4s" delay={900}>
            <div className="bg-white rounded-2xl p-4 border border-black/[0.06] w-[230px]">
              <div className="flex items-center gap-1.5 mb-2">
                <CalendarCheck size={13} className="text-blue-600" />
                <span className="text-[11.5px] font-semibold text-[#1a1916]">Ventes du mois</span>
              </div>
              <div className="flex items-baseline gap-1.5 mb-2.5">
                <span className="text-[26px] font-bold text-[#1a1916] tabular-nums">38</span>
                <span className="text-[11px] text-[#6f6e69]">ventes</span>
              </div>
              <div className="relative w-[120px] h-[60px] mx-auto">
                <svg viewBox="0 0 120 60" className="w-full h-full">
                  <path d="M 10 55 A 50 50 0 0 1 110 55" fill="none" stroke="#f1f5f9" strokeWidth="10" strokeLinecap="round" />
                  <path d="M 10 55 A 50 50 0 0 1 73 11" fill="none" stroke="#F07A1C" strokeWidth="10" strokeLinecap="round" />
                  <path d="M 73 11 A 50 50 0 0 1 95 22" fill="none" stroke="#fbbf24" strokeWidth="10" strokeLinecap="round" />
                  <path d="M 95 22 A 50 50 0 0 1 110 55" fill="none" stroke="#265EF2" strokeWidth="10" strokeLinecap="round" />
                  <text x="60" y="47" textAnchor="middle" className="font-bold fill-[#1a1916]" style={{ fontSize: '15px' }}>21</text>
                  <text x="60" y="57" textAnchor="middle" className="fill-[#6f6e69]" style={{ fontSize: '7px' }}>billets d'avion</text>
                </svg>
              </div>
              <div className="flex items-center justify-center gap-3 mt-1 text-[9.5px] text-[#555450]">
                <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#F07A1C]" />Avion</span>
                <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" />Hôtel</span>
                <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[#265EF2]" />Voyage</span>
              </div>
            </div>
          </FloatCard>

          {/* Au milieu à droite : une relance WhatsApp */}
          <FloatCard className="hidden lg:block absolute top-[400px] right-[2%] xl:right-[5%]" lente floatDelay="0.6s" delay={1050}>
            <div className="flex items-center gap-3 bg-white rounded-2xl px-4 py-3 border border-black/[0.06]">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white font-bold text-sm">AS</div>
              <div className="leading-tight">
                <div className="text-[12.5px] font-bold text-[#1a1916]">Aminata Sarr</div>
                <div className="text-[11px] text-[#6f6e69]">Reste 150 000 XOF</div>
              </div>
              <div className="flex items-center gap-1 ml-1">
                <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center">
                  <svg viewBox="0 0 24 24" width="13" height="13" className="fill-emerald-700"><path d={WHATSAPP_PATH} /></svg>
                </div>
                <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center"><Phone size={12} className="text-blue-700" /></div>
              </div>
            </div>
          </FloatCard>

          {/* En bas à gauche : la liste des clients */}
          <FloatCard className="hidden xl:block absolute bottom-[40px] left-[2%]" floatDelay="1s" delay={1200}>
            <div className="bg-white rounded-2xl p-3 border border-black/[0.06] w-[250px]">
              <div className="flex items-center gap-3 mb-2 px-1">
                <span className="text-[11px] font-bold text-[#1a1916] inline-flex items-center gap-1">
                  Clients
                  <span className="text-[10px] text-[#555450] bg-gray-100 rounded-full px-1.5 py-px">28</span>
                </span>
                <span className="text-[11px] font-medium text-[#6f6e69] inline-flex items-center gap-1">
                  À relancer
                  <span className="text-[10px] text-white bg-[#B9540D] rounded-full px-1.5 py-px">3</span>
                </span>
              </div>
              <div className="space-y-1">
                {[
                  { name: 'Mamadou Sow', ville: 'Dakar', coche: false },
                  { name: 'Khadija Ba', ville: 'Thiès', coche: true },
                  { name: 'Ibrahima Ndiaye', ville: 'Saly', coche: true },
                  { name: 'Awa Fall', ville: 'Ziguinchor', coche: false, alerte: 'Passeport expiré' },
                  { name: 'Fatou Diop', ville: 'Dakar', coche: true },
                ].map((c) => (
                  <div key={c.name} className="flex items-center gap-2 px-1 py-1 rounded">
                    <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${c.coche ? 'bg-[#265EF2] border-[#265EF2]' : 'bg-white border-gray-300'}`}>
                      {c.coche && <Check size={10} className="text-white" />}
                    </span>
                    <span className="text-[11px] font-medium text-[#1a1916] truncate flex-1">{c.name}</span>
                    {c.alerte
                      ? <span className="text-[9.5px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-px rounded">{c.alerte}</span>
                      : <span className="text-[10px] text-[#6f6e69] truncate">{c.ville}</span>}
                  </div>
                ))}
              </div>
            </div>
          </FloatCard>

          {/* En bas à droite : les encaissements */}
          <FloatCard className="hidden xl:block absolute bottom-[40px] right-[2%]" lente floatDelay="0.2s" delay={1350}>
            <div className="bg-white rounded-2xl p-4 border border-black/[0.06] w-[240px]">
              <div className="flex items-center gap-1.5 mb-1.5">
                <TrendingUp size={13} className="text-[#B9540D]" />
                <span className="text-[11.5px] font-semibold text-[#1a1916]">Encaissé ce mois</span>
              </div>
              <div className="text-[21px] font-bold text-[#1a1916] tabular-nums mb-0.5">4 250 000 XOF</div>
              <div className="text-[10px] text-[#6f6e69] mb-2">Wave, Orange Money, espèces</div>
              <div className="flex items-end gap-1.5 h-[56px]">
                {[40, 30, 50, 75, 60, 55, 90].map((h, i) => (
                  <div key={i} className={`flex-1 rounded-t ${i === 6 ? 'bg-[#F07A1C]' : 'bg-gray-200'}`} style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="flex items-center justify-between gap-1 mt-1.5 text-[9px] text-[#6f6e69]">
                {mois.map((m, i) => <span key={m} className={i === 6 ? 'text-[#A84B0B] font-bold' : ''}>{m}</span>)}
              </div>
            </div>
          </FloatCard>

          {/* Sur téléphone et tablette : deux notifications à la place des cartes */}
          <div className="lg:hidden mt-12 flex flex-col gap-3 max-w-[420px] mx-auto">
            <ToastMobile icon={<Check size={15} />} ton="vert" titre="Paiement Wave reçu" sous="450 000 XOF, Amadou Diallo" delay={600} />
            <ToastMobile icon={<Plane size={15} />} ton="ciel" titre="Nouvelle réservation" sous="Dakar – Paris, 3 passagers" delay={750} />
          </div>
        </div>
      </section>

      {/* ═══════════════════ FONCTIONNALITÉS ═══════════════════ */}
      <RevealSection id="features" className="relative px-5 sm:px-10 py-20 sm:py-24 bg-white border-t border-black/[0.06]">
        <div className="max-w-[1120px] mx-auto">
          <EnTete
            icon={<LayoutGrid size={14} />}
            surtitre="Fonctionnalités"
            titre={<>Tout ce dont votre agence a besoin,<br className="hidden sm:block" /> <strong className="font-semibold">dans une seule application.</strong></>}
            texte="De la première réservation au dernier paiement, toute votre activité au même endroit."
          />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FONCTIONS.map((f, i) => <Fonction key={f.titre} idx={i} {...f} />)}
          </div>
        </div>
      </RevealSection>

      {/* ═══════════════════ SUIVI CLIENT ═══════════════════ */}
      <RevealSection id="suivi" className="px-5 sm:px-10 py-20 sm:py-24 bg-[#fafaf9] border-t border-black/[0.06]">
        <div className="max-w-[1120px] mx-auto grid lg:grid-cols-2 gap-14 items-center">
          <div className="relative flex justify-center lg:justify-start py-6">
            <div className="absolute inset-y-0 left-1/2 lg:left-20 -translate-x-1/2 lg:translate-x-0 w-[300px] sm:w-[340px] rounded-[2.5rem] bg-[#265EF2]/[0.08] -z-10" aria-hidden="true" />
            <div className="lg:ml-10">
              <MockSuivi />
            </div>
            <div className="hidden sm:block absolute top-6 right-0 lg:right-2 w-[230px] rounded-2xl bg-white ring-1 ring-black/[0.06] p-3.5 shadow-[0_18px_40px_-18px_rgba(5,36,104,0.45)]" aria-hidden="true">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-emerald-700">
                <svg viewBox="0 0 24 24" width="14" height="14" className="fill-current"><path d={WHATSAPP_PATH} /></svg>
                WhatsApp
              </div>
              <div className="mt-2 rounded-xl rounded-tl-sm bg-[#e8f8ee] px-3 py-2 text-[12.5px] text-[#1a1916] leading-snug">
                Bonjour Fatou, voici le lien pour suivre votre dossier.
                <span className="block mt-1 font-semibold text-[#052468] underline">Ouvrir mon suivi</span>
              </div>
            </div>
            <div className="hidden sm:block absolute bottom-10 right-0 lg:right-6 w-[240px] rounded-2xl bg-white ring-1 ring-black/[0.06] p-3.5 shadow-[0_18px_40px_-18px_rgba(5,36,104,0.45)]" aria-hidden="true">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center"><Clock size={15} /></span>
                <span className="leading-tight">
                  <span className="block text-[12.5px] font-semibold text-[#1a1916]">Justificatif reçu</span>
                  <span className="block text-[12px] text-[#6f6e69]">200 000 XOF, à valider</span>
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[12px] font-semibold text-center">
                <span className="rounded-lg bg-[#265EF2] text-white py-1.5">Valider</span>
                <span className="rounded-lg ring-1 ring-black/10 text-[#555450] py-1.5">Refuser</span>
              </div>
            </div>
          </div>

          <div>
            <Surtitre icon={<Link2 size={14} />}>Suivi client</Surtitre>
            <h2 className="text-[30px] sm:text-[42px] font-light tracking-[-0.025em] leading-[1.1] text-[#1a1916]">
              Vos clients suivent leur dossier <strong className="font-semibold">depuis leur téléphone.</strong>
            </h2>
            <p className="mt-4 text-[15px] sm:text-[16px] text-[#555450] leading-relaxed">
              Moins d'appels pour demander « où en est mon visa ? », et des justificatifs qui arrivent au bon endroit. Inclus dès la formule Pro.
            </p>
            <ul className="mt-8 space-y-5">
              {[
                { icon: <Link2 size={18} />, t: 'Un lien, sans compte ni application', d: 'Envoyé par WhatsApp depuis la réservation ou la demande de visa.' },
                { icon: <Banknote size={18} />, t: 'Le reste à payer, toujours à jour', d: 'Le client envoie sa capture Wave ou Orange Money ; un agent valide avant tout encaissement.' },
                { icon: <Lock size={18} />, t: 'Vos informations internes restent internes', d: "Jamais de prix d'achat, de frais ni de notes de l'agence." },
              ].map((x) => (
                <li key={x.t} className="flex gap-4">
                  <span className="w-11 h-11 rounded-xl bg-[#265EF2]/10 text-[#265EF2] flex items-center justify-center shrink-0">{x.icon}</span>
                  <span>
                    <span className="block text-[15.5px] font-semibold text-[#1a1916]">{x.t}</span>
                    <span className="block mt-1 text-[14px] text-[#555450] leading-relaxed">{x.d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </RevealSection>

      {/* ═══════════════════ SÉCURITÉ ═══════════════════ */}
      <RevealSection id="securite" className="relative overflow-hidden px-5 sm:px-10 py-20 sm:py-24 bg-[#052468] text-white">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
          style={{ background: 'radial-gradient(ellipse 700px 420px at 12% 0%, rgba(38,94,242,0.45), transparent 70%)' }} />
        <div className="relative max-w-[1120px] mx-auto grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] gap-12 lg:gap-16">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold mb-3 text-[#A9C0FF]"><ShieldCheck size={14} />Sécurité</div>
            <h2 className="text-[30px] sm:text-[42px] font-light tracking-[-0.025em] leading-[1.1]">
              Vos clients vous confient leur passeport. <strong className="font-semibold">Nous le protégeons.</strong>
            </h2>
            <p className="mt-4 text-[15px] sm:text-[16px] text-white/80 leading-relaxed">
              Une agence garde des identités, des documents et de l'argent. Voici ce qu'Hironda fait pour que tout cela reste chez vous.
            </p>
            <ul className="mt-7 space-y-3 text-[14.5px] text-white/90">
              {[
                'Vos données vous appartiennent : nous ne les vendons pas et ne les louons pas.',
                "Vos clients ne voient jamais vos prix d'achat ni vos notes internes.",
                'Toutes les connexions passent par une liaison chiffrée (https).',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5 leading-relaxed"><Check size={18} className="mt-0.5 shrink-0 text-[#A9C0FF]" />{t}</li>
              ))}
            </ul>
            <Link to="/confidentialite" className="mt-7 inline-flex min-h-11 items-center gap-1.5 text-[14.5px] font-semibold text-white underline underline-offset-4 decoration-white/40 hover:decoration-white">
              Lire notre politique de confidentialité<ChevronRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 gap-x-8 gap-y-8 lg:pt-2">
            {PROTECTIONS.map((p) => (
              <div key={p.titre} className="border-t border-white/15 pt-5">
                <h3 className="flex items-center gap-2.5 text-[16px] font-semibold"><span className="text-[#A9C0FF]" aria-hidden="true">{p.icon}</span>{p.titre}</h3>
                <p className="mt-2 text-[14px] text-white/75 leading-relaxed">{p.texte}</p>
              </div>
            ))}
          </div>
        </div>
      </RevealSection>

      {/* ═══════════════════ POUR QUI ? ═══════════════════ */}
      <RevealSection id="audience" className="px-5 sm:px-10 py-20 sm:py-24 bg-white border-t border-black/[0.06]">
        <div className="max-w-[1120px] mx-auto">
          <EnTete
            icon={<Briefcase size={14} />}
            surtitre="Pour qui ?"
            titre={<>Conçue pour <strong className="font-semibold">les professionnels du voyage</strong></>}
            texte="Agent indépendant ou agence avec plusieurs collaborateurs, Hironda s'adapte à votre façon de travailler."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PUBLICS.map((p, i) => <Public key={p.titre} idx={i} {...p} />)}
          </div>
        </div>
      </RevealSection>

      {/* ═══════════════════ TARIFS ═══════════════════ */}
      <RevealSection id="pricing" className="px-5 sm:px-10 py-20 sm:py-24 bg-[#fafaf9] border-t border-black/[0.06]">
        <div className="max-w-[1120px] mx-auto">
          <EnTete
            icon={<CreditCard size={14} />}
            surtitre="Tarifs"
            titre={<>Une formule pour <strong className="font-semibold">chaque taille d'agence</strong></>}
            texte={`Commencez avec ${JOURS_ESSAI} jours d'essai gratuit, sans carte bancaire. Changez ou arrêtez à tout moment.`}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3">
            {PRICING_PLANS.map((plan) => (
              <div
                key={plan.name}
                className={[
                  'relative flex flex-col rounded-2xl border p-6 bg-white transition-all hover:-translate-y-1 motion-reduce:hover:translate-y-0',
                  plan.highlighted ? 'border-[#265EF2] shadow-[0_12px_40px_-12px_rgba(38,94,242,0.45)]' : 'border-black/[0.10] hover:shadow-[0_12px_40px_-16px_rgba(5,36,104,0.25)]',
                ].join(' ')}
              >
                {plan.highlighted && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[12px] font-bold text-white px-3 py-1 rounded-full bg-gradient-to-br from-[#265EF2] to-[#1E4FD8] shadow-md whitespace-nowrap">
                    Recommandé
                  </span>
                )}
                <h3 className="text-[17px] font-bold text-[#1a1916]">{plan.name}</h3>
                <p className="text-[13px] text-[#6f6e69] mt-1 min-h-[2.5rem] leading-snug">{plan.tagline}</p>
                <div className="mt-4 mb-5">
                  <span className="text-[28px] font-extrabold text-[#1a1916] tracking-tight">{plan.price}</span>
                  {plan.period && <span className="text-[13px] text-[#6f6e69] ml-1.5">{plan.period}</span>}
                </div>
                <ul className="space-y-2.5 flex-1 mb-6">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-[13.5px] text-[#3a3935] leading-snug">
                      <Check size={16} className="shrink-0 mt-px text-emerald-600" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {plan.cle === 'enterprise' ? (
                  <Button variant="outlined" fullWidth onClick={() => setAccessOpen(true)} sx={{ ...sxMarine, minHeight: 44, fontSize: 14 }}>
                    Demander un devis
                  </Button>
                ) : plan.highlighted ? (
                  <Button component={Link} to="/signup" variant="contained" fullWidth disableElevation endIcon={<ChevronRight size={16} />} sx={{ ...sxPrincipal, minHeight: 44, fontSize: 14, borderRadius: '12px' }}>
                    Démarrer l'essai
                  </Button>
                ) : (
                  <Button component={Link} to="/signup" variant="outlined" fullWidth endIcon={<ChevronRight size={16} />} sx={{ ...sxMarine, minHeight: 44, fontSize: 14 }}>
                    Démarrer l'essai
                  </Button>
                )}
              </div>
            ))}
          </div>
          <p className="text-center text-[13px] text-[#6f6e69] mt-8">
            Tous les prix sont en francs CFA (XOF), hors taxes. Une question sur les formules ?{' '}
            <button type="button" onClick={() => setAccessOpen(true)} className="text-[#052468] underline underline-offset-2 font-semibold">Écrivez-nous</button>
          </p>
        </div>
      </RevealSection>

      {/* ═══════════════════ AIDE ═══════════════════ */}
      <RevealSection id="help" className="px-5 sm:px-10 py-20 sm:py-24 bg-white border-t border-black/[0.06]">
        <div className="max-w-[920px] mx-auto">
          <EnTete
            icon={<HelpCircle size={14} />}
            surtitre="Questions fréquentes"
            titre={<>Tout ce qu'il faut savoir <strong className="font-semibold">avant de commencer.</strong></>}
          />
          <div className="space-y-3 mb-10">
            <Faq icon={<Zap size={16} />} question="Comment créer mon compte agence ?"
              answer={googleActif
                ? "Cliquez sur « Essai gratuit », choisissez « S'inscrire avec Google » ou remplissez le formulaire, puis indiquez le nom de votre agence. Votre espace est prêt tout de suite, sans carte bancaire ni validation manuelle."
                : "Cliquez sur « Essai gratuit », remplissez le formulaire (nom de l'agence, votre email, un mot de passe) : votre espace est prêt tout de suite, sans carte bancaire ni validation manuelle."} />
            <Faq icon={<CreditCard size={16} />} question="L'essai est-il vraiment gratuit ?"
              answer={`Oui : ${JOURS_ESSAI} jours avec toutes les fonctions et jusqu'à 10 utilisateurs, sans carte bancaire ni engagement. À la fin de l'essai, vous choisissez une formule ou vous arrêtez ; rien n'est prélevé automatiquement.`} />
            <Faq icon={<Upload size={16} />} question="Puis-je reprendre mes clients et mes ventes existants ?"
              answer="Oui. Vos clients et vos ventes s'importent depuis Excel : votre état des ventes actuel est reconnu tel quel, et un modèle est proposé sinon. L'état des ventes s'exporte aussi en Excel pour votre comptable." />
            <Faq icon={<Link2 size={16} />} question="Comment mes clients suivent-ils leur dossier ?"
              answer="Dès la formule Pro, vous envoyez au client un lien par WhatsApp depuis sa réservation ou sa demande de visa. Il y voit l'avancement, ce qui est payé et ce qui reste à régler, et peut envoyer son reçu de paiement ou ses pièces. Un agent valide chaque justificatif avant qu'il soit encaissé. Le client ne voit jamais vos prix d'achat ni vos notes internes." />
            <Faq icon={<Banknote size={16} />} question="Quels modes de paiement sont pris en charge ?"
              answer="Espèces, Wave, Orange Money, virement, carte et avoir. Un même paiement peut mêler plusieurs modes, et le client peut payer en plusieurs fois, aux dates que vous fixez. La facture passe d'elle-même de « non payée » à « payée en partie » puis « payée », et le reste à payer est toujours à jour." />
            <Faq icon={<Lock size={16} />} question="Mes données sont-elles isolées des autres agences ?"
              answer="Oui. Chaque agence a son propre espace : vos clients, ventes et factures ne sont jamais visibles par une autre agence. Au sein de la vôtre, chaque collaborateur ne voit que ce que son rôle permet, et le journal d'activité garde les actions importantes." />
            <Faq icon={<KeyRound size={16} />} question="Que se passe-t-il si quelqu'un trouve mon mot de passe ?"
              answer="Activez la double vérification depuis votre profil : il faudra aussi le code affiché sur votre téléphone pour entrer. Même sans elle, vous recevez un e-mail dès que votre compte s'ouvre sur un nouvel appareil, et vous pouvez fermer cette session à distance. Votre mot de passe n'est jamais enregistré en clair : nous ne le voyons pas." />
            <Faq icon={<Archive size={16} />} question="Et si mon ordinateur ou mon téléphone tombe en panne ?"
              answer="Vos données ne sont pas sur votre appareil : connectez-vous depuis un autre et vous retrouvez tout. De notre côté, une copie chiffrée de toutes les données est faite chaque nuit." />
            {googleActif && (
              <Faq icon={<ShieldCheck size={16} />} question="Puis-je me connecter avec mon compte Google ?"
                answer="Oui. Si votre compte Hironda utilise la même adresse que votre compte Google, le bouton « Continuer avec Google » vous connecte directement, sans mot de passe à retenir. Chaque collaborateur peut faire de même avec sa propre adresse." />
            )}
            <Faq icon={<Users size={16} />} question="Combien d'utilisateurs puis-je créer ?"
              answer="Un seul en Basic, jusqu'à 5 en Pro, jusqu'à 10 en Premium, sans limite en Entreprise (10 pendant l'essai). Vous invitez vos collaborateurs, leur donnez un rôle (propriétaire, administrateur, agent) et pouvez désactiver un compte à tout moment." />
          </div>

          <div className="rounded-2xl border border-black/[0.08] bg-gradient-to-br from-[#fafaf9] via-white to-[#fafaf9] p-7 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#265EF2]/15 to-[#265EF2]/5 text-[#265EF2] flex items-center justify-center mb-4">
              <MessageCircle size={24} />
            </div>
            <h3 className="text-[17px] font-semibold text-[#1a1916] mb-1.5">Une autre question ?</h3>
            <p className="text-[14px] text-[#555450] mb-5 max-w-[440px] mx-auto leading-relaxed">
              Écrivez-nous : nous répondons à toute demande sur la plateforme, les formules ou la reprise de vos données.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <Button component="a" href={agencyWhatsAppUrl("Bonjour, j'ai une question sur Hironda.")} target="_blank" rel="noopener noreferrer"
                variant="outlined" startIcon={<svg viewBox="0 0 24 24" width="16" height="16" className="fill-current" aria-hidden="true"><path d={WHATSAPP_PATH} /></svg>} sx={{ ...sxContour, borderRadius: '12px', px: 2.5, minHeight: 44 }}>
                WhatsApp {AGENCY.whatsappAffiche}
              </Button>
              <Button variant="outlined" onClick={() => setAccessOpen(true)} startIcon={<Mail size={16} />} sx={{ ...sxContour, borderRadius: '12px', px: 2.5, minHeight: 44 }}>
                Contacter l'équipe
              </Button>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* ═══════════════════ DERNIER APPEL ═══════════════════ */}
      <RevealSection className="relative isolate px-5 sm:px-10 py-20 sm:py-24 text-center text-white overflow-hidden">
        <div className="absolute inset-0 -z-10 animate-gradient-pan" aria-hidden="true"
          style={{ backgroundImage: 'linear-gradient(135deg, #052468 0%, #0b3aa3 35%, #1a3a8c 60%, #052468 100%)', backgroundSize: '200% 200%' }} />
        <div className="absolute top-1/4 left-[10%] w-64 h-64 rounded-full bg-[#265EF2]/20 blur-3xl animate-float-slow -z-10" aria-hidden="true" />
        <div className="absolute bottom-1/4 right-[10%] w-72 h-72 rounded-full bg-[#265EF2]/15 blur-3xl animate-float -z-10" style={{ animationDelay: '3s' }} aria-hidden="true" />

        <div className="max-w-[1120px] mx-auto relative">
          <h2 className="text-[30px] sm:text-[44px] font-light tracking-[-0.025em] leading-[1.1] text-white max-w-[660px] mx-auto mb-4">
            Prêt à <strong className="font-semibold">simplifier la gestion de votre agence</strong> ?
          </h2>
          <p className="text-[15px] sm:text-[16px] text-white/85 max-w-[520px] mx-auto mb-9 leading-relaxed">
            Votre espace est prêt en 2 minutes. {JOURS_ESSAI} jours d'essai gratuit, sans carte bancaire, et vous gardez tout ce que vous avez saisi si vous continuez.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Button component={Link} to="/signup" variant="contained" disableElevation endIcon={<ArrowRight size={18} />} sx={{ ...sxPrincipal, borderRadius: '14px', px: 4, minHeight: 54, fontSize: 15.5 }}>
              Démarrer l'essai gratuit
            </Button>
            <Button component={Link} to="/login" variant="outlined"
              sx={{ borderRadius: '14px', px: 4, minHeight: 54, fontSize: 15.5, fontWeight: 600, textTransform: 'none', color: '#fff', borderColor: 'rgba(255,255,255,0.35)', bgcolor: 'rgba(255,255,255,0.08)', '&:hover': { borderColor: '#fff', bgcolor: 'rgba(255,255,255,0.14)' } }}>
              J'ai déjà un compte
            </Button>
          </div>
        </div>
      </RevealSection>

      {/* ═══════════════════ PIED DE PAGE ═══════════════════ */}
      <footer className="px-5 sm:px-10 pt-10 pb-24 sm:pb-10 bg-white border-t border-black/[0.08] text-center text-[13px] text-[#6f6e69]">
        <div className="flex items-center justify-center gap-2.5 mb-5">
          <img src={logoMark} alt="" className="h-8 w-auto" draggable={false} />
          <span className="text-[15px] font-bold text-[#1a1916]">Hironda</span>
        </div>
        <nav aria-label="Liens du pied de page" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 mb-4">
          <Link to="/demo" className="inline-block py-1.5 text-[#555450] hover:text-[#1a1916] font-medium">Démo vidéo</Link>
          <Link to="/cgu" className="inline-block py-1.5 text-[#555450] hover:text-[#1a1916] font-medium">Conditions d'utilisation</Link>
          <Link to="/confidentialite" className="inline-block py-1.5 text-[#555450] hover:text-[#1a1916] font-medium">Confidentialité</Link>
          <a href="#securite" className="inline-block py-1.5 text-[#555450] hover:text-[#1a1916] font-medium">Sécurité</a>
          <a href="#help" className="inline-block py-1.5 text-[#555450] hover:text-[#1a1916] font-medium">Aide</a>
          <button type="button" onClick={() => setAccessOpen(true)} className="inline-block py-1.5 text-[#555450] hover:text-[#1a1916] font-medium">Contact</button>
          <a href={`mailto:${AGENCY.email}`} className="inline-flex items-center gap-1.5 py-1.5 text-[#555450] hover:text-[#1a1916] font-medium"><Mail size={15} />{AGENCY.email}</a>
          <a href={agencyWhatsAppUrl()} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 py-1.5 text-[#555450] hover:text-[#1a1916] font-medium"><svg viewBox="0 0 24 24" width="15" height="15" className="fill-current" aria-hidden="true"><path d={WHATSAPP_PATH} /></svg>WhatsApp {AGENCY.whatsappAffiche}</a>
        </nav>
        <p className="inline-flex flex-wrap items-center justify-center gap-x-1.5">
          <ShieldCheck size={14} aria-hidden="true" />
          © {auj.getFullYear()} Hironda. Tous droits réservés. Fait à Dakar pour les agences de voyage. Photos{' '}
          <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[#1a1916]">Unsplash</a>
        </p>
      </footer>

      <AccessRequestModal open={accessOpen} onClose={() => setAccessOpen(false)} />
      <DemoFenetre open={demo} onClose={() => setDemo(false)} />

      {/* ═══════════════════ BOUTON WHATSAPP ═══════════════════ */}
      <div className="fixed bottom-5 right-5 z-40 group">
        <div className="absolute bottom-full right-0 mb-3 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200 pointer-events-none">
          <div className="relative bg-white rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.18)] border border-black/[0.06] px-4 py-3 w-[240px]">
            <div className="text-[13px] font-bold text-[#1a1916]">{AGENCY.name}</div>
            <div className="text-[12.5px] text-[#555450] mt-0.5 leading-snug">Une question sur la plateforme ? Écrivez-nous sur WhatsApp au {AGENCY.whatsappAffiche}.</div>
            <div className="absolute -bottom-1.5 right-6 w-3 h-3 bg-white rotate-45 border-r border-b border-black/[0.06]" />
          </div>
        </div>
        <a
          href={agencyWhatsAppUrl("Bonjour, je gère une agence de voyage et j'aimerais en savoir plus sur Hironda.")}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Écrire à l'équipe Hironda sur WhatsApp (${AGENCY.whatsappAffiche})`}
          className="relative block"
        >
          <span className="absolute inset-0 rounded-full bg-emerald-500 motion-safe:animate-ping opacity-25" aria-hidden="true" />
          <span className="relative inline-flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-[0_10px_30px_rgba(16,185,129,0.5)] group-hover:shadow-[0_16px_44px_rgba(16,185,129,0.7)] group-hover:scale-110 group-hover:-translate-y-1 motion-reduce:group-hover:scale-100 motion-reduce:group-hover:translate-y-0 transition-all duration-300">
            <svg viewBox="0 0 24 24" width="26" height="26" className="fill-current" aria-hidden="true"><path d={WHATSAPP_PATH} /></svg>
          </span>
        </a>
      </div>
    </div>
  )
}
