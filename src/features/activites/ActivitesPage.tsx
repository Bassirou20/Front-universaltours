// src/features/activites/ActivitesPage.tsx — journal d'activité de l'agence, jour par jour
import { useMemo, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { api } from '../../lib/axios'
import { cx, normalizePaged } from '../../lib/helpers'
import { LoadError } from '../../ui/LoadError'
import { Activity, ArrowRight, Check, ChevronDown, CreditCard, Download, Eye, KeyRound, Link2, LogIn, LogOut, MessageSquare, Pencil, Plus, ShieldAlert, ShieldCheck, Trash2, Upload } from '../../ui/icons'
import { BarreListe, BoutonListe, CarteListe, DateFiltre, EnteteListe, dateCourte, OngletsListe, PiedListe, VideListe, type Onglet, type TonEtat } from '../../ui/Liste'
import { useUrlState, useUrlNumber } from '../../hooks/useUrlState'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { SkeletonListe } from '../voyages/voyageShared'
import { useFiltreCreateur } from '../../ui/Createur'

type ActivityLog = {
  id: number
  user_id: number | null
  action: string
  model_type: string | null
  model_id: number | null
  description: string
  changes: Record<string, { avant: unknown; apres: unknown }> | null
  ip_address: string | null
  created_at: string
  user?: { id: number; nom: string; prenom: string; email: string } | null
}

const PER_PAGE = 20

type Genre = 'm' | 'f'
/** Nom affiché de chaque fiche, et son genre pour accorder « créé / créée ». */
const MODELES: Record<string, [string, Genre]> = {
  Client: ['Client', 'm'],
  Facture: ['Facture', 'f'],
  Reservation: ['Réservation', 'f'],
  Dossier: ['Dossier', 'm'],
  Depense: ['Dépense', 'f'],
  Paiement: ['Paiement', 'm'],
  ClientAvoir: ['Avoir', 'm'],
  Forfait: ['Forfait', 'm'],
  Produit: ['Hôtel ou véhicule', 'm'],
  Voyage: ['Voyage', 'm'],
  VoyageTarif: ['Tarif de voyage', 'm'],
  VoyageDepart: ['Départ', 'm'],
  DepartPrestation: ['Prestation', 'f'],
  VoyageAffiche: ['Affiche', 'f'],
  Inscription: ['Inscription', 'f'],
  Cotation: ['Devis', 'm'],
  Tache: ['Tâche', 'f'],
  DemandeVisa: ['Demande de visa', 'f'],
  Fournisseur: ['Fournisseur', 'm'],
  User: ['Membre', 'm'],
}

const PARTICIPES: Record<string, string> = { created: 'créé', updated: 'modifié', deleted: 'supprimé' }

const ACTIONS: Record<string, { Icone: typeof Plus; ton: TonEtat }> = {
  created: { Icone: Plus, ton: 'vert' },
  updated: { Icone: Pencil, ton: 'ciel' },
  deleted: { Icone: Trash2, ton: 'rouge' },
  login: { Icone: LogIn, ton: 'marine' },
  logout: { Icone: LogOut, ton: 'gris' },
  login_echec: { Icone: ShieldAlert, ton: 'rouge' },
  password_change: { Icone: KeyRound, ton: 'marine' },
  double_activee: { Icone: ShieldCheck, ton: 'vert' },
  double_retiree: { Icone: ShieldAlert, ton: 'orange' },
  export: { Icone: Download, ton: 'marine' },
  document_ouvert: { Icone: Eye, ton: 'marine' },
  suivi_lien: { Icone: Link2, ton: 'orange' },
  suivi_desactive: { Icone: Link2, ton: 'gris' },
  suivi_ouvert: { Icone: Eye, ton: 'orange' },
  suivi_justificatif: { Icone: Upload, ton: 'orange' },
  suivi_piece: { Icone: Upload, ton: 'orange' },
  proposition_ouverte: { Icone: Eye, ton: 'orange' },
  proposition_question: { Icone: MessageSquare, ton: 'orange' },
  proposition_acceptee: { Icone: Check, ton: 'vert' },
  abonnement: { Icone: CreditCard, ton: 'orange' },
  acces_support: { Icone: ShieldCheck, ton: 'orange' },
}
const TEINTES: Record<TonEtat, string> = {
  vert: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  ciel: 'bg-[#265EF2]/10 text-[#265EF2] dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)]',
  rouge: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
  marine: 'bg-[#052468]/10 text-[var(--ut-navy)] dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)]',
  gris: 'bg-black/[0.05] text-gray-600 dark:bg-white/[0.06] dark:text-gray-300',
  orange: 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]',
  ambre: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
}

const FILTRES: [string, string][] = [
  ['created', 'Créations'],
  ['updated', 'Modifications'],
  ['deleted', 'Suppressions'],
  ['login', 'Connexions'],
  ['export', 'Téléchargements'],
  ['acces_support', 'Support Hironda'],
]

type Phrase = { avant: string; objet?: string; apres?: string }
/** « Facture #165 créé (VAG-FAC-…) » devient « Facture VAG-FAC-… créée », la référence en gras. */
function phrase(log: ActivityLog): Phrase {
  if (log.action === 'login') {
    const via = log.description.match(/\(via ([^)]+)\)\s*$/)?.[1]
    return { avant: via ? `Connexion avec ${via.charAt(0).toUpperCase()}${via.slice(1)}` : 'Connexion' }
  }
  if (log.action === 'logout') return { avant: 'Déconnexion' }
  const m = log.description.match(/^(\w+) #\d+ (créé|modifié|supprimé)(?: \((.*)\))?$/s)
  const participe = PARTICIPES[log.action]
  if (!m || !participe) return { avant: log.description }
  const [nom, genre] = MODELES[m[1]] ?? [m[1], 'm' as Genre]
  const verbe = m[1] === 'Paiement' && log.action === 'created' ? 'enregistré' : genre === 'f' ? `${participe}e` : participe
  return m[3] ? { avant: `${nom} `, objet: m[3], apres: ` ${verbe}` } : { avant: `${nom} ${verbe}` }
}

function acteur(log: ActivityLog): string {
  // Le compte visé est connu, pas la personne qui a essayé
  if (log.action === 'login_echec') return 'Essai de connexion'
  if (log.user) return [log.user.prenom, log.user.nom].filter(Boolean).join(' ') || log.user.email
  return log.action.startsWith('suivi_') ? 'Le client, depuis son lien de suivi' : 'Automatique'
}

function jourLocal(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function libelleJour(cle: string) {
  const auj = jourLocal(new Date().toISOString())
  const hier = jourLocal(new Date(Date.now() - 86_400_000).toISOString())
  if (cle === auj) return "Aujourd'hui"
  if (cle === hier) return 'Hier'
  return dateCourte(cle)
}

function heure(iso: string) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (min < 1) return "À l'instant"
  if (min < 60) return `Il y a ${min} min`
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

const dateComplete = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function valeur(v: unknown) {
  if (v == null || v === '') return <em className="not-italic text-gray-500">vide</em>
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

function Changements({ changes }: { changes: Record<string, { avant: unknown; apres: unknown }> }) {
  return (
    <dl className="mt-2 divide-y divide-black/[0.05] overflow-hidden rounded-xl border border-black/[0.06] bg-[#F6F8FB] text-xs dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-white/[0.03]">
      {Object.entries(changes).map(([champ, { avant, apres }]) => (
        <div key={champ} className="grid gap-1 px-3 py-2 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
          <dt className="truncate font-medium text-gray-600 dark:text-gray-300">{champ.charAt(0).toUpperCase() + champ.slice(1).replace(/_/g, ' ')}</dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="max-w-full truncate text-gray-500 line-through decoration-gray-400 dark:text-gray-400">{valeur(avant)}</span>
            <ArrowRight size={12} className="shrink-0 text-gray-500" />
            <span className="max-w-full truncate font-medium text-gray-900 dark:text-gray-100">{valeur(apres)}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Ligne({ log }: { log: ActivityLog }) {
  const [ouvert, setOuvert] = useState(false)
  const a = ACTIONS[log.action] ?? ACTIONS.updated
  const p = phrase(log)
  const nb = log.changes ? Object.keys(log.changes).length : 0
  const connexion = ['login', 'logout', 'login_echec', 'export', 'document_ouvert'].includes(log.action)
  return (
    <li className="relative flex items-start gap-3 px-3 py-3 transition-colors hover:bg-[#052468]/[0.025] dark:hover:bg-white/[0.03]">
      <span className={cx('mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full', TEINTES[a.ton])}><a.Icone size={16} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-sm text-gray-800 dark:text-gray-200">
            <span className="[overflow-wrap:anywhere]">{p.avant}{p.objet && <span className="font-semibold text-gray-900 dark:text-gray-100">{p.objet}</span>}{p.apres}</span>
          </p>
          <time dateTime={log.created_at} title={dateComplete(log.created_at)} className="shrink-0 pt-0.5 text-xs tabular-nums text-gray-500 dark:text-gray-400">{heure(log.created_at)}</time>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
          <span className={cx(log.user && 'font-medium text-gray-600 dark:text-gray-300')}>{acteur(log)}</span>
          {connexion && log.ip_address && <span className="tabular-nums">, adresse {log.ip_address}</span>}
          {nb > 0 && (
            <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}
              className="inline-flex items-center gap-0.5 rounded font-medium text-[var(--ut-navy)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-bleu)] dark:text-[var(--ut-bleu)]">
              <ChevronDown size={14} className={cx('transition-transform', ouvert && 'rotate-180')} />
              {ouvert ? 'Masquer le détail' : nb > 1 ? `Voir les ${nb} changements` : 'Voir le changement'}
            </button>
          )}
        </p>
        {ouvert && log.changes && <Changements changes={log.changes} />}
      </div>
    </li>
  )
}

export default function ActivitesPage() {
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const [action, setAction] = useUrlState('action', '')
  const [du, setDu] = useUrlState('du', '')
  const [au, setAu] = useUrlState('au', '')
  const r = useRecherche(setPage)
  const membre = useFiltreCreateur(() => setPage(1), 'Membre')

  const params = {
    page,
    per_page: parPage,
    ...(r.search && { search: r.search }),
    ...(action && { action }),
    ...(du && { date_from: du }),
    ...(au && { date_to: au }),
    ...(membre.param && { user_id: membre.param }),
  }
  const q = useQuery({
    queryKey: ['activity-logs', params],
    queryFn: () => api.get('/activity-logs', { params }).then((x) => x.data),
    placeholderData: keepPreviousData,
  })
  const p = normalizePaged(q.data)
  const jours = useMemo(() => {
    const out: { cle: string; items: ActivityLog[] }[] = []
    ;(p.items as ActivityLog[]).forEach((l) => {
      const cle = jourLocal(l.created_at)
      if (out[out.length - 1]?.cle === cle) out[out.length - 1].items.push(l)
      else out.push({ cle, items: [l] })
    })
    return out
  }, [q.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtre = !!(r.search || action || du || au || membre.par)
  const nbFiltres = (du ? 1 : 0) + (au ? 1 : 0) + membre.n
  const effacer = () => { r.effacer(); setAction(''); setDu(''); setAu(''); membre.effacer(); setPage(1) }
  const onglets: Onglet[] = [
    { cle: 'tout', label: 'Tout', actif: !action, onClick: () => { setAction(''); setPage(1) } },
    ...FILTRES.map(([v, l]) => ({ cle: v, label: l, actif: action === v, onClick: () => { setAction(action === v ? '' : v); setPage(1) } })),
  ]

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Activity} titre="Journal d'activité" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: "Journal d'activité" }]}
        resume="Ce que votre équipe a fait dans l'application, et quand" />

      {q.isError ? <LoadError what="le journal d'activité" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des actions" n={q.isLoading ? undefined : p.total ?? 0}>
          <OngletsListe label="Type d'action" onglets={onglets} />
          <BarreListe nbFiltres={nbFiltres} libelleFiltres={membre.champ ? 'Filtres' : 'Dates'} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
            recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Une fiche, une référence, un membre" />}
            filtres={<>
              {membre.champ}
              <DateFiltre label="Du" value={du} max={au || undefined} onChange={(v) => { setDu(v); setPage(1) }} />
              <DateFiltre label="Au" value={au} min={du || undefined} onChange={(v) => { setAu(v); setPage(1) }} />
            </>} />
          {q.isLoading ? <SkeletonListe rows={8} /> : jours.length === 0 ? (
            filtre ? (
              <VideListe Icone={Activity} titre="Aucune action ne correspond." texte="Essayez un autre mot, une autre période, ou retirez des filtres."
                actions={<BoutonListe onClick={effacer}>Effacer les filtres</BoutonListe>} />
            ) : (
              <VideListe Icone={Activity} titre="Rien d'enregistré pour le moment." texte="Chaque création, modification ou suppression faite par votre équipe apparaîtra ici." />
            )
          ) : (
            <div className={cx('space-y-1 transition-opacity', q.isFetching && q.isPlaceholderData && 'opacity-60')}>
              {jours.map((j) => (
                <section key={j.cle} aria-label={libelleJour(j.cle)}>
                  <h2 className="rounded-lg bg-[#052468]/[0.03] px-3 py-2 text-[13px] font-bold text-[var(--ut-navy)] dark:bg-[#7D9CF7]/[0.06] dark:text-[var(--ut-bleu)]">{libelleJour(j.cle)}</h2>
                  <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {j.items.map((l) => <Ligne key={l.id} log={l} />)}
                  </ul>
                </section>
              ))}
            </div>
          )}
          <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
        </CarteListe>
      )}
    </div>
  )
}
