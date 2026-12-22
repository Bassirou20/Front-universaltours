// src/features/dashboard/Dashboard.tsx
// Tableau de bord volontairement court : 4 chiffres justes, les dernières ventes,
// ce qu'il faut faire (relances, visas), ce que fait chaque membre (responsables)
// et un seul graphique d'encaissements.
import React, { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { BarresMois } from '../../ui/BarresMois'
import { Link, useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import {
  Wallet, Hourglass, CalendarCheck, Stamp, Plus, ChevronRight,
  AlertTriangle, ArrowUpRight, ArrowDownRight, RefreshCw, CheckCircle2, TrendingUp, AlarmClock, Users, Receipt,
} from '../../ui/icons'
import { typeDe } from '../reservations/reservationShared'
import { textePaye, texteReste } from '../../ui/Liste'
import { Portrait, nomMembre, type Createur } from '../../ui/Createur'
import { resumeRappels, useRappels } from '../rappels/useRappels'
import { LigneTache } from '../taches/LigneTache'
import { useTaches } from '../taches/tacheShared'
import { Compass } from '../../ui/icons/Compass'
import { api, getImpersonatedAgency } from '../../lib/axios'
import { useAuth } from '../../store/auth'
import { useRole } from '../../hooks/useRole'
import { money, cx } from '../../lib/helpers'
import { Skeleton } from '../../ui/Skeleton'
import { LoadError } from '../../ui/LoadError'
import { OnboardingChecklist } from './OnboardingChecklist'

// ─── Données ─────────────────────────────────────────────────────────────────

/** Une vente récente : réservation, demande de visa ou inscription à un voyage. reste null : pas encore de facture. */
type Vente = {
  kind: 'reservation' | 'visa' | 'inscription'; id: number; reference?: string | null; type: string; date: string
  client?: string | null; libelle?: string | null; total: number; paye: number; reste: number | null
}
type Relance = { id: number; numero?: string | null; client?: string | null; total: number; reste: number; jours: number }
type DashboardPayload = {
  kpis: {
    encaisse_mois: number
    encaisse_mois_precedent: number
    reste_a_encaisser: number
    factures_non_soldees: number
    sans_facture?: { nombre: number; montant: number }
    reservations_mois: number
    inscriptions_mois?: number
    visas_en_cours: number
    /** Responsables seulement : ventes du mois et frais de l'agence gagnés. */
    marge_mois?: { nombre: number; ventes: number; marge: number; sans_marge: number } | null
    clients_total: number
    has_reservations: boolean
  }
  a_faire: { ventes?: Vente[]; relances: Relance[]; visas_a_deposer: number; visas_decision: number }
  series: { encaissements_12_mois: Array<{ mois: string; value: number }> }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'
}

/** Date d'une vente : « Aujourd'hui », « Hier », sinon « 14 déc. » (avec l'année si ce n'est pas celle-ci). */
function venduLe(iso: string) {
  const d = new Date(iso + 'T00:00:00')
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((today.getTime() - d.getTime()) / 86_400_000)
  if (diff === 0) return "Aujourd'hui"
  if (diff === 1) return 'Hier'
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) })
}

const LIEN_VENTE: Record<Vente['kind'], string> = { reservation: '/reservations', visa: '/visas', inscription: '/inscriptions' }

function LigneVente({ v }: { v: Vente }) {
  const t = v.kind === 'inscription'
    ? { label: 'Voyage', Icone: Compass, teinte: 'bg-[#265EF2]/10 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]' }
    : typeDe(v.type)
  const paye = v.reste !== null && v.reste <= 0.5
  return (
    <Link to={`${LIEN_VENTE[v.kind]}/${v.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-white/[0.03]">
      {/* Sur téléphone, la date passe sous le nom pour laisser la place au client */}
      <span className="hidden w-[4.5rem] shrink-0 text-xs font-semibold text-gray-700 dark:text-gray-200 first-letter:uppercase sm:block">{venduLe(v.date)}</span>
      <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', t.teinte)} title={t.label}><t.Icone size={15} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{v.client || v.reference}</span>
        <span className="block truncate text-xs text-gray-500 dark:text-gray-400"><span className="sm:hidden">{venduLe(v.date)}, </span>{v.libelle || t.label}</span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block whitespace-nowrap text-sm font-semibold text-gray-900 dark:text-gray-100">{money(Math.round(v.total))}</span>
        <span className={cx('block whitespace-nowrap text-xs', v.reste === null ? 'text-gray-500 dark:text-gray-400' : paye ? textePaye : texteReste)}>
          {v.reste === null ? 'Sans facture' : paye ? 'Payé' : `Reste ${money(Math.round(v.reste))}`}
        </span>
      </span>
    </Link>
  )
}

// ─── Blocs ───────────────────────────────────────────────────────────────────

function Kpi({ to, icon, label, value, sub, tone = 'default', loading }: {
  to: string; icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode
  tone?: 'default' | 'alert'; loading?: boolean
}) {
  return (
    <Link to={to}
      className="group rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-panel p-4 shadow-sm hover:border-black/[0.12] dark:hover:border-white/[0.16] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-orange-fonce)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-gray-600 dark:text-gray-300">{label}</span>
        <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg',
          tone === 'alert' ? 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]' : 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.06] dark:text-[var(--ut-bleu)]')}>
          {icon}
        </span>
      </div>
      {loading
        ? <Skeleton className="h-7 w-32 mt-2" />
        : <div className="mt-1.5 text-2xl font-bold tracking-tight text-gray-900 dark:text-white tabular-nums">{value}</div>}
      {sub && <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">{loading ? <Skeleton className="h-3 w-24" /> : sub}</div>}
    </Link>
  )
}

function Card({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-panel shadow-sm overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-black/[0.05] dark:border-white/[0.06]">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
          {sub && <p className="text-xs text-gray-500 dark:text-gray-400">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

const Empty = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <div className="flex items-center justify-center gap-2 py-10 px-4 text-sm text-gray-500 dark:text-gray-400">{icon}{text}</div>
)

const ListSkeleton = () => (
  <div className="p-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
)

// ─── Équipe (responsables) ───────────────────────────────────────────────────

type ChiffresMembre = { ventes: number; vendu: number; encaisse: number; clients: number }
type EquipePayload = {
  mois: string; du: string; au: string
  membres: (Createur & ChiffresMembre & { actif: boolean })[]
  /** Fiches d'avant le suivi des auteurs, imports, anciens membres */
  sans_auteur: ChiffresMembre | null
  total: ChiffresMembre
}

/** Colonnes sur ordinateur : membre, ventes, vendu, encaissé, clients ajoutés. Sur téléphone, une phrase sous le nom. */
const GRILLE_EQUIPE = 'sm:grid sm:grid-cols-[minmax(0,1fr)_4.5rem_8rem_8rem_6.5rem] sm:items-center sm:gap-3'

function moisPrecedent() {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const nb = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const enPhrase = (c: ChiffresMembre) =>
  [nb(c.ventes, 'vente'), `${money(Math.round(c.vendu))} vendu`, `${money(Math.round(c.encaisse))} encaissé`,
    `${nb(c.clients, 'client')} ajouté${c.clients > 1 ? 's' : ''}`].join(', ')

function CellulesEquipe({ c, fort }: { c: ChiffresMembre; fort?: boolean }) {
  const ton = (v: number) => cx('text-right text-sm tabular-nums',
    v === 0 ? 'text-gray-400 dark:text-gray-500' : fort ? 'font-semibold text-gray-900 dark:text-white' : 'text-gray-800 dark:text-gray-100')
  return (
    <span className="hidden sm:contents">
      <span className={ton(c.ventes)}>{c.ventes}</span>
      <span className={ton(c.vendu)}>{money(Math.round(c.vendu))}</span>
      <span className={ton(c.encaisse)}>{money(Math.round(c.encaisse))}</span>
      <span className={ton(c.clients)}>{c.clients}</span>
    </span>
  )
}

/** Ce que chaque membre a vendu, encaissé et ajouté dans le mois. Caché pour une agence d'une seule personne. */
function EquipeDuMois() {
  const [dernier, setDernier] = useState(false)
  const mois = dernier ? moisPrecedent() : undefined
  const q = useQuery({
    queryKey: ['dashboard-equipe', mois ?? 'courant'],
    queryFn: async () => (await api.get<EquipePayload>('/dashboard/equipe', { params: { mois } })).data,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })
  const e = q.data
  if (!e || e.membres.length < 2) return null

  const nomMois = new Date(e.du + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  const sous = `${nomMois.charAt(0).toUpperCase()}${nomMois.slice(1)}, ${dernier ? 'mois entier' : "du 1er à aujourd'hui"}`
  // Le journal du membre sur la même période
  const journal = (id: number) => `/activites?membre=${id}&du=${e.du}&au=${e.au}`

  const periode = (
    <div role="group" aria-label="Période" className="inline-flex shrink-0 rounded-lg border border-black/[0.08] p-0.5 dark:border-white/[0.1]">
      {[{ v: false, l: 'Ce mois-ci' }, { v: true, l: 'Mois dernier' }].map((o) => (
        <button key={o.l} type="button" aria-pressed={dernier === o.v} onClick={() => setDernier(o.v)}
          className={cx('min-h-9 rounded-md px-2.5 text-xs font-semibold sm:min-h-7',
            dernier === o.v
              ? 'bg-[#265EF2] text-white dark:bg-[var(--ut-bleu)] dark:text-[#052468]'
              : 'text-gray-600 hover:bg-black/[0.04] dark:text-gray-300 dark:hover:bg-white/[0.06]')}>
          {o.l}
        </button>
      ))}
    </div>
  )

  return (
    <Card title="Équipe" sub={sous} action={periode}>
      <div className={cx('transition-opacity', q.isPlaceholderData && 'opacity-60')} aria-busy={q.isPlaceholderData}>
        <div className={cx('hidden border-b border-black/[0.05] px-4 py-2 text-xs font-medium text-gray-500 dark:border-white/[0.06] dark:text-gray-400', GRILLE_EQUIPE)}>
          <span>Membre</span>
          <span className="text-right" title="Réservations confirmées, visas et inscriptions enregistrés par le membre">Ventes</span>
          <span className="text-right">Vendu</span>
          <span className="text-right" title="Paiements reçus que le membre a enregistrés">Encaissé</span>
          <span className="text-right">Clients ajoutés</span>
        </div>
        <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {e.membres.map((m) => (
            <li key={m.id}>
              <Link to={journal(m.id)} title={`Voir le journal de ${nomMembre(m) || 'ce membre'}`}
                className={cx('block px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-white/[0.03]', GRILLE_EQUIPE)}>
                <span className="flex min-w-0 items-center gap-2.5">
                  <Portrait membre={m} taille={28} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                      {nomMembre(m) || 'Sans nom'}{!m.actif && <span className="font-normal text-gray-500 dark:text-gray-400">, désactivé</span>}
                    </span>
                    <span className="block text-xs text-gray-500 dark:text-gray-400 sm:hidden">{enPhrase(m)}</span>
                  </span>
                </span>
                <CellulesEquipe c={m} />
              </Link>
            </li>
          ))}
          {e.sans_auteur && (
            <li className={cx('block px-4 py-2.5', GRILLE_EQUIPE)} title="Enregistré avant le suivi des auteurs, par import, ou par un ancien membre">
              <span className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-gray-500 dark:bg-white/[0.06] dark:text-gray-400"><Users size={15} /></span>
                <span className="min-w-0">
                  <span className="block text-sm text-gray-600 dark:text-gray-300">Sans auteur connu</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400 sm:hidden">{enPhrase(e.sans_auteur)}</span>
                </span>
              </span>
              <CellulesEquipe c={e.sans_auteur} />
            </li>
          )}
        </ul>
        <div className={cx('block border-t border-black/[0.08] bg-black/[0.015] px-4 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.02]', GRILLE_EQUIPE)}>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-gray-900 dark:text-white">Toute l'équipe</span>
            <span className="block text-xs text-gray-500 dark:text-gray-400 sm:hidden">{enPhrase(e.total)}</span>
          </span>
          <CellulesEquipe c={e.total} fort />
        </div>
      </div>
    </Card>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { user } = useAuth()
  const { peutFinances: isAdmin, isComptable } = useRole()
  const navigate = useNavigate()
  const superAdminSansAgence = user?.role === 'super_admin' && !getImpersonatedAgency()

  // Super-admin sans agence sélectionnée → vue Plateforme
  useEffect(() => {
    if (superAdminSansAgence) navigate('/super-admin/dashboard', { replace: true })
  }, [superAdminSansAgence, navigate])

  const q = useQuery({
    queryKey: ['dashboard-v2'],
    queryFn: async () => (await api.get<DashboardPayload>('/dashboard')).data,
    staleTime: 30_000,
    enabled: !superAdminSansAgence,
  })
  const rappels = useRappels(!superAdminSansAgence)
  const nbRappels = rappels.data?.urgents ?? 0
  const taches = useTaches({ qui: 'moi', limite: 5 }, !superAdminSansAgence)
  const ct = taches.data?.compteurs
  const d = q.data
  const k = d?.kpis
  const loading = q.isLoading
  const mm = k?.marge_mois

  const evolution = useMemo(() => {
    if (!k) return null
    const prev = Number(k.encaisse_mois_precedent || 0)
    if (prev <= 0) return null
    return Math.round(((Number(k.encaisse_mois) - prev) / prev) * 100)
  }, [k])

  const serie = useMemo(() => (d?.series?.encaissements_12_mois ?? []).map((p) => ({
    ...p,
    label: new Date(p.mois + '-01T00:00:00').toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
  })), [d])
  const total12 = serie.reduce((s, p) => s + p.value, 0)

  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const ventes = d?.a_faire?.ventes ?? []
  const relances = d?.a_faire?.relances ?? []
  const visasADeposer = d?.a_faire?.visas_a_deposer ?? 0

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">
            {greeting()}{user?.prenom ? `, ${user.prenom}` : ''}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 first-letter:uppercase">{today}</p>
        </div>
        <div className="flex items-center gap-2">
          {q.isFetching && !loading && <RefreshCw size={14} className="animate-spin text-gray-500" aria-label="Actualisation" />}
          {/* Le comptable consulte les ventes sans en créer */}
          {!isComptable && <>
            <Button component={Link} to="/inscriptions?nouveau=1" variant="outlined" startIcon={<Compass size={18} />} sx={{ minHeight: 40, px: 2, display: { xs: 'none', sm: 'inline-flex' } }}>
              Inscrire à un voyage
            </Button>
            <Button component={Link} to="/reservations?nouveau=1" variant="contained" color="primary" startIcon={<Plus size={18} />} sx={{ minHeight: 40, px: 2 }}>
              Nouvelle réservation
            </Button>
          </>}
        </div>
      </div>

      {!loading && k && <OnboardingChecklist clientsTotal={k.clients_total} hasReservation={k.has_reservations} />}

      {q.isError && <LoadError what="le tableau de bord" erreur={q.error} onRetry={() => q.refetch()} />}

      {/* 4 chiffres */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi to="/paiements" icon={<Wallet size={16} />} label="Encaissé ce mois" loading={loading}
          value={money(Math.round(k?.encaisse_mois ?? 0))}
          sub={evolution === null ? 'Paiements reçus depuis le 1er' : (
            <span title="Comparé au même nombre de jours du mois précédent"
              className={cx('inline-flex items-center gap-0.5 font-medium', evolution >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-400')}>
              {evolution >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {evolution >= 0 ? '+' : ''}{evolution} % vs mois dernier
            </span>
          )} />
        <Kpi to="/factures?etat=a_regler" icon={<Hourglass size={16} />} label="Reste à encaisser" loading={loading}
          tone={(k?.reste_a_encaisser ?? 0) > 0 ? 'alert' : 'default'}
          value={money(Math.round(k?.reste_a_encaisser ?? 0))}
          sub={`${k?.factures_non_soldees ?? 0} facture${(k?.factures_non_soldees ?? 0) > 1 ? 's' : ''} non soldée${(k?.factures_non_soldees ?? 0) > 1 ? 's' : ''}${(k?.sans_facture?.nombre ?? 0) > 0 ? `, ${k?.sans_facture?.nombre} réservations sans facture` : ''}`} />
        {/* Responsables : ce qui est vendu et gagné ; agents : le nombre de réservations */}
        {isAdmin && k?.marge_mois !== null ? (
          <Kpi to="/reservations" icon={<TrendingUp size={16} />} label="Vendu ce mois" loading={loading}
            value={money(Math.round(mm?.ventes ?? 0))}
            sub={mm ? <span title={mm.sans_marge > 0 ? `${mm.sans_marge} vente(s) sans prix d'achat distinct (hôtel, voiture, voyage) ne comptent pas dans la marge` : undefined}>
              {mm.nombre > 0 && mm.sans_marge >= mm.nombre
                ? 'Prix d’achat non saisis'
                : <>Marge <strong className="font-semibold text-emerald-700 dark:text-emerald-300">{money(Math.round(mm.marge))}</strong></>}
              {', '}{mm.nombre} vente{mm.nombre > 1 ? 's' : ''}
            </span> : 'Marge du mois'} />
        ) : (
          <Kpi to="/reservations" icon={<CalendarCheck size={16} />} label="Réservations ce mois" loading={loading}
            value={k?.reservations_mois ?? 0} sub={(k?.inscriptions_mois ?? 0) > 0 ? `Et ${k?.inscriptions_mois} inscription${(k?.inscriptions_mois ?? 0) > 1 ? 's' : ''} à un voyage` : 'Hors annulées'} />
        )}
        <Kpi to="/visas" icon={<Stamp size={16} />} label="Visas en cours" loading={loading}
          value={k?.visas_en_cours ?? 0}
          sub={(d?.a_faire?.visas_decision ?? 0) > 0 ? `${d?.a_faire?.visas_decision} en attente de décision` : 'Dossiers non clôturés'} />
      </div>

      {/* Rappels avant les départs */}
      {nbRappels > 0 && rappels.data && (
        <Link to="/rappels"
          className="flex items-center gap-3 rounded-2xl border border-[#F07A1C]/25 bg-[#F07A1C]/[0.06] px-4 py-3 text-sm text-gray-800 hover:bg-[#F07A1C]/10 dark:text-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-orange-fonce)]">
          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]"><AlarmClock size={16} /></span>
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">{nbRappels} rappel{nbRappels > 1 ? 's' : ''} avant les départs</strong>
            <span className="hidden sm:inline"> : </span>
            <span className="block text-gray-600 dark:text-gray-300 sm:inline">{resumeRappels(rappels.data.rappels)}</span>
          </span>
          <ChevronRight size={16} className="shrink-0 text-gray-500" />
        </Link>
      )}

      {/* Visas à déposer avant un départ proche */}
      {visasADeposer > 0 && (
        <Link to="/visas?statut=constitution&tri=depart"
          className="flex items-center gap-3 rounded-2xl border border-[#F07A1C]/25 bg-[#F07A1C]/[0.06] px-4 py-3 text-sm text-gray-800 hover:bg-[#F07A1C]/10 dark:text-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-orange-fonce)]">
          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]"><AlertTriangle size={16} /></span>
          <span className="min-w-0 flex-1"><strong className="font-semibold">{visasADeposer} visa{visasADeposer > 1 ? 's' : ''} à déposer</strong>, départ dans moins de 3 semaines</span>
          <ChevronRight size={16} className="shrink-0 text-gray-500" />
        </Link>
      )}

      {/* Mes tâches : rien à l'écran tant qu'il n'y en a pas */}
      {!!ct?.total && (
        <Card title="Mes tâches" sub={[ct.retard > 0 && `${ct.retard} en retard`, ct.aujourdhui > 0 && `${ct.aujourdhui} pour aujourd'hui`].filter(Boolean).join(', ') || "Rien d'urgent aujourd'hui"}
          action={<Link to="/taches" className="text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline">Tout voir ({ct.total})</Link>}>
          <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">{taches.data!.data.map((t) => <LigneTache key={t.id} t={t} compacte />)}</ul>
        </Card>
      )}

      {/* Dernières ventes et relances */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Dernières ventes" sub="Réservations, visas et voyages, les plus récents d'abord"
          action={<Link to="/reservations" className="text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline">Réservations</Link>}>
          {loading ? <ListSkeleton /> : ventes.length === 0 ? (
            <Empty icon={<Receipt size={16} className="text-gray-400" />} text="Aucune vente pour l'instant." />
          ) : (
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {ventes.map((v) => <li key={`${v.kind}-${v.id}`}><LigneVente v={v} /></li>)}
            </ul>
          )}
        </Card>

        <Card title="À relancer" sub="Factures non soldées, les plus anciennes d'abord"
          action={<Link to="/factures?etat=a_relancer" className="text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline">
            Tout voir{k ? ` (${k.factures_non_soldees})` : ''}</Link>}>
          {loading ? <ListSkeleton /> : relances.length === 0 ? (
            <Empty icon={<CheckCircle2 size={16} className="text-emerald-500" />} text="Tout est encaissé." />
          ) : (
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {relances.map((f) => (
                <li key={f.id}>
                  <Link to={`/factures?voir=${f.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-white/[0.03]">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{f.client || f.numero || `Facture #${f.id}`}</span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                        {f.numero}, <span className={cx(f.jours > 30 && 'font-semibold text-red-600 dark:text-red-400')}>il y a {f.jours} j</span>
                      </span>
                    </span>
                    <span className="text-right shrink-0">
                      <span className="block text-sm font-semibold tabular-nums text-red-600 dark:text-red-400">{money(f.reste)}</span>
                      {f.reste < f.total && <span className="block text-xs text-gray-500 dark:text-gray-400 tabular-nums">sur {money(f.total)}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Ce que fait chaque membre : responsables seulement */}
      {isAdmin && !superAdminSansAgence && <EquipeDuMois />}

      {/* Un seul graphique */}
      <Card title="Encaissements" sub={`12 derniers mois, ${money(total12)}`}>
        {loading ? <div className="h-56 px-2 py-3"><Skeleton className="h-full w-full" /></div> : (
          <BarresMois data={serie} format={(v) => money(v)} nom="Encaissé" />
        )}
      </Card>
    </div>
  )
}
