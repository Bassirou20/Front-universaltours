// src/features/superadmin/saShared.tsx
// Éléments communs aux pages super-admin : libellés, badges, cartes, graphe.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { BarresMois } from '../../ui/BarresMois'
import { AlertTriangle, Clock, Hourglass } from '../../ui/icons'
import { getImpersonatedAgency, setImpersonatedAgency } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { FORMULES, NOM_FORMULE, PRIX_FORMULE } from '../../lib/formules'
import { Skeleton } from '../../ui/Skeleton'
import { panneau } from '../../ui/Liste'

// ─── Types ───────────────────────────────────────────────────────────────────

export type AgencyStatus = 'trial' | 'active' | 'past_due' | 'suspended' | 'canceled'
export type AlerteCode = 'essai_expire' | 'essai_fin' | 'sans_echeance' | 'echeance_depassee' | 'echeance_proche' | 'inactive'
export type Alerte = { code: AlerteCode; tone: 'danger' | 'warning' | 'neutral'; label: string }

export type AgencyStats = {
  users_count: number
  clients_count: number
  reservations_count: number
  reservations_30j: number
  factures_count: number
  /** Encaissé par l'agence auprès de ses clients (pas le revenu de la plateforme) */
  revenue: number
  last_user_login: string | null
}

export type Agency = {
  id: number
  name: string
  slug: string
  ref_prefix: string
  email_contact: string | null
  phone: string | null
  address?: string | null
  logo_url: string | null
  plan: string
  status: AgencyStatus | string
  trial_ends_at: string | null
  subscribed_at: string | null
  next_billing_at: string | null
  created_at: string
  deleted_at: string | null
  stats: AgencyStats
  alertes: Alerte[]
  owner: { id: number; nom: string; prenom: string; email: string; last_login_at?: string | null } | null
}

// ─── Libellés ────────────────────────────────────────────────────────────────

export const STATUTS: { value: AgencyStatus; label: string }[] = [
  { value: 'active', label: 'Actives' },
  { value: 'trial', label: 'En essai' },
  { value: 'past_due', label: 'En retard' },
  { value: 'suspended', label: 'Suspendues' },
  { value: 'canceled', label: 'Résiliées' },
]

export const STATUS_LABEL: Record<string, string> = {
  trial: 'Essai', active: 'Active', past_due: 'En retard', suspended: 'Suspendue', canceled: 'Résiliée',
}

const STATUS_TONE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  trial: 'bg-[#265EF2]/15 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]',
  past_due: 'bg-[#F07A1C]/10 text-[#b45309] dark:text-[#fdba74]',
  suspended: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
  canceled: 'bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300',
}

/** Formules qu'on peut attribuer (src/lib/formules.ts) ; Starter n'en fait plus partie. */
export const PLANS = [
  { value: 'trial', label: 'Essai' },
  ...FORMULES.map((f) => ({ value: f.cle as string, label: f.nom })),
]
/** Noms affichés, y compris l'ancienne Starter pour l'historique des paiements. */
export const PLAN_LABEL: Record<string, string> = { ...NOM_FORMULE, trial: 'Essai' }

/** Tarifs mensuels affichés (alignés sur config/billing.php ; Entreprise sur devis). */
export const PLAN_PRICE: Record<string, number | null> = PRIX_FORMULE

export const PAY_STATUS_LABEL: Record<string, string> = {
  paid: 'Payé', pending: 'En attente', failed: 'Échoué', canceled: 'Annulé',
}
const PAY_STATUS_TONE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  pending: 'bg-[#F07A1C]/10 text-[#b45309] dark:text-[#fdba74]',
  failed: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
  canceled: 'bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300',
}
export const PROVIDER_LABEL = (p: string) => (p === 'manual' ? 'Manuel' : p === 'paydunya' ? 'PayDunya' : p === 'fake' ? 'Paiement de test' : p)

const ALERTE_TONE: Record<Alerte['tone'], string> = {
  danger: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
  warning: 'bg-[#F07A1C]/10 text-[#b45309] dark:text-[#fdba74]',
  neutral: 'bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300',
}
const ALERTE_ICON: Record<Alerte['tone'], React.ReactNode> = {
  danger: <AlertTriangle size={12} />,
  warning: <Hourglass size={12} />,
  neutral: <Clock size={12} />,
}

// ─── Badges ──────────────────────────────────────────────────────────────────

const pill = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-semibold whitespace-nowrap'

export const StatusBadge = ({ status, trashed }: { status: string; trashed?: boolean }) =>
  trashed
    ? <span className={cx(pill, 'bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300')}>Corbeille</span>
    : <span className={cx(pill, STATUS_TONE[status] ?? STATUS_TONE.canceled)}>{STATUS_LABEL[status] ?? status}</span>

export const PlanBadge = ({ plan }: { plan: string }) => (
  <span className={cx(pill, 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-gray-200')}>
    {PLAN_LABEL[plan] ?? plan}
  </span>
)

export const PayStatusBadge = ({ status }: { status: string }) => (
  <span className={cx(pill, PAY_STATUS_TONE[status] ?? PAY_STATUS_TONE.canceled)}>{PAY_STATUS_LABEL[status] ?? status}</span>
)

export function AlerteBadge({ alerte }: { alerte: Alerte }) {
  return <span className={cx(pill, ALERTE_TONE[alerte.tone])}>{ALERTE_ICON[alerte.tone]}{alerte.label}</span>
}

export function AgencyLogo({ agency, size = 40 }: { agency: { name: string; ref_prefix: string; logo_url?: string | null }; size?: number }) {
  return (
    <span
      className="shrink-0 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#052468]/[0.04] dark:bg-white/[0.04] flex items-center justify-center overflow-hidden"
      style={{ width: size, height: size }}
    >
      {agency.logo_url
        ? <img src={agency.logo_url} alt="" className="w-full h-full object-contain" />
        : <span className="font-bold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" style={{ fontSize: Math.max(10, size / 3.4) }}>{agency.ref_prefix}</span>}
    </span>
  )
}

// ─── Mise en page ────────────────────────────────────────────────────────────

export function Kpi({ to, icon, label, value, sub, tone = 'default', loading }: {
  to?: string; icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode
  tone?: 'default' | 'alert'; loading?: boolean
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-gray-600 dark:text-gray-300">{label}</span>
        <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg',
          tone === 'alert' ? 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]' : 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.06] dark:text-[var(--ut-bleu)]')}>
          {icon}
        </span>
      </div>
      {loading
        ? <Skeleton className="h-7 w-32 mt-2" />
        : <div className="mt-1.5 text-2xl font-bold tracking-tight text-gray-900 dark:text-white tabular-nums truncate">{value}</div>}
      {sub && <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">{loading ? <Skeleton className="h-3 w-24" /> : sub}</div>}
    </>
  )
  const cls = cx(panneau, 'p-4')
  return to
    ? <Link to={to} className={cx(cls, 'block hover:border-black/[0.12] dark:hover:border-white/[0.16] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-orange-fonce)]')}>{body}</Link>
    : <div className={cls}>{body}</div>
}

export function Card({ title, sub, action, children, className }: { title: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx(panneau, 'overflow-hidden flex flex-col', className)}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">{title}</h2>
          {sub && <p className="text-xs text-gray-500 dark:text-gray-400">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

export const Empty = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <div className="flex items-center justify-center gap-2 py-10 px-4 text-sm text-gray-500 dark:text-gray-400 text-center">{icon}{text}</div>
)

// ─── Graphe mensuel ──────────────────────────────────────────────────────────

export function MonthlyBars({ data, format, name }: {
  data: { month: string; label: string; value: number }[]
  format: (v: number) => string
  name: string
}) {
  return <BarresMois data={data.map((d) => ({ mois: d.month, label: d.label, value: d.value }))} format={format} nom={name} />
}

// ─── Divers ──────────────────────────────────────────────────────────────────

/** Sur les pages plateforme, on sort du mode « Entrer dans une agence » (et de son cache). */
export function useQuitterAgence() {
  const qc = useQueryClient()
  useEffect(() => {
    if (getImpersonatedAgency()) {
      setImpersonatedAgency(null)
      qc.clear()
    }
  }, [qc])
}

/** Noms des fiches dans le journal (« DemandeVisa #708 supprimé ») : nom en français et accord. */
const FICHES: Record<string, [string, 'm' | 'f']> = {
  Client: ['Client', 'm'], ClientAvoir: ['Avoir', 'm'], Cotation: ['Cotation', 'f'], DepartPrestation: ['Prestation', 'f'], DemandeVisa: ['Demande de visa', 'f'],
  Depense: ['Dépense', 'f'], Dossier: ['Dossier', 'm'], Facture: ['Facture', 'f'], Forfait: ['Forfait', 'm'],
  Fournisseur: ['Fournisseur', 'm'], Inscription: ['Inscription', 'f'], Paiement: ['Paiement', 'm'], Produit: ['Produit', 'm'],
  Reservation: ['Réservation', 'f'], Voyage: ['Voyage', 'm'], VoyageAffiche: ['Affiche de voyage', 'f'], VoyageDepart: ['Départ', 'm'],
  VoyageTarif: ['Tarif de voyage', 'm'],
}
/** « Demande de visa supprimée, VAG-VIS-261201-002 » ; les autres textes restent tels quels. */
export function descriptionLisible(d: string) {
  const m = d.match(/^([A-Za-z]+) #\d+ (créé|modifié|supprimé)(?: \((.+)\))?$/)
  const fiche = m && FICHES[m[1]]
  if (!m || !fiche) return d
  return `${fiche[0]} ${m[2]}${fiche[1] === 'f' ? 'e' : ''}${m[3] ? `, ${m[3]}` : ''}`
}

export const dateCourte = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'date non précisée'

export const errMessage = (e: any, fallback: string) => {
  const errs = e?.response?.data?.errors
  const first = errs ? (Object.values(errs).flat()[0] as string) : null
  return first || e?.response?.data?.message || fallback
}
