// src/features/superadmin/SuperAdminActivityPage.tsx
// Journal d'activité de toutes les agences (filtres dans l'adresse).
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Activity } from '../../ui/icons'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, ChampRecherche, EnteteListe, OngletsListe, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { api } from '../../lib/axios'
import { cx, normalizePaged, useDebouncedValue } from '../../lib/helpers'
import { useUrlState, useUrlNumber } from '../../hooks/useUrlState'
import { LoadError } from '../../ui/LoadError'
import { timeAgo } from '../notifications/notifMeta'
import { AgencyLogo, descriptionLisible, useQuitterAgence } from './saShared'

type Log = {
  id: number
  agency_id: number | null
  action: string
  description: string
  created_at: string
  user: { id: number; nom: string; prenom: string; email: string } | null
  agency: { id: number; name: string; ref_prefix: string; logo_url: string | null } | null
}

const ACTIONS: { value: string; label: string; tone: string }[] = [
  { value: 'created', label: 'Création', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' },
  { value: 'updated', label: 'Modification', tone: 'bg-[#265EF2]/15 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]' },
  { value: 'deleted', label: 'Suppression', tone: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300' },
  { value: 'login', label: 'Connexion', tone: 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-gray-200' },
  { value: 'logout', label: 'Déconnexion', tone: 'bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300' },
  { value: 'profile_update', label: 'Profil', tone: 'bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300' },
  { value: 'agency_update', label: 'Réglages agence', tone: 'bg-[#F07A1C]/10 text-[#b45309] dark:text-[#fdba74]' },
  { value: 'agency_logo_upload', label: 'Logo', tone: 'bg-[#F07A1C]/10 text-[#b45309] dark:text-[#fdba74]' },
  { value: 'abonnement', label: 'Abonnement', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' },
]
const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.value, a]))

const PERIODES = [
  { value: '', label: 'Tout' },
  { value: '1', label: "Aujourd'hui" },
  { value: '7', label: '7 derniers jours' },
  { value: '30', label: '30 derniers jours' },
]

const ActionBadge = ({ action }: { action: string }) => {
  const a = ACTION[action]
  return (
    <span className={cx('inline-flex px-2 py-0.5 rounded-full text-[12px] font-semibold whitespace-nowrap', a?.tone ?? 'bg-gray-100 text-gray-600 dark:bg-white/[0.06] dark:text-gray-300')}>
      {a?.label ?? action}
    </span>
  )
}

export default function SuperAdminActivityPage() {
  useQuitterAgence()
  const [search, setSearch] = useUrlState('q', '')
  const [agence, setAgence] = useUrlState('agence', '')
  const [action, setAction] = useUrlState('action', '')
  const [periode, setPeriode] = useUrlState('periode', '')
  const [page, setPage] = useUrlNumber('page', 1)

  const [searchInput, setSearchInput] = useState(search)
  const debounced = useDebouncedValue(searchInput, 300)
  useEffect(() => {
    if (debounced !== search) { setSearch(debounced); setPage(1) }
  }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps

  const agencesQ = useQuery<{ data: { id: number; name: string; ref_prefix: string }[] }>({
    queryKey: ['super-admin', 'agencies', 'minimal'],
    queryFn: async () => (await api.get('/super-admin/agencies', { params: { per_page: 100, tri: 'nom' } })).data,
    staleTime: 5 * 60_000,
  })
  const agences = agencesQ.data?.data ?? []

  const params = useMemo(() => {
    const p: Record<string, string | number> = { page }
    if (search) p.search = search
    if (agence) p.agency_id = agence
    if (action) p.action = action
    if (periode) {
      const d = new Date()
      d.setDate(d.getDate() - (Number(periode) - 1))
      p.date_from = d.toISOString().slice(0, 10)
    }
    return p
  }, [page, search, agence, action, periode])

  const q = useQuery({
    queryKey: ['super-admin', 'activity', params],
    queryFn: async () => (await api.get('/activity-logs', { params })).data,
    placeholderData: keepPreviousData,
  })
  const paged = useMemo(() => normalizePaged(q.data), [q.data])
  const logs = paged.items as Log[]
  const filtered = !!(search || agence || action || periode)
  const reset = () => { setSearchInput(''); setSearch(''); setAgence(''); setAction(''); setPeriode(''); setPage(1) }

  const onglets: Onglet[] = PERIODES.map((x) => ({ cle: x.value || 'tout', label: x.label, actif: periode === x.value, onClick: () => { setPeriode(x.value); setPage(1) } }))
  const nbFiltres = (agence ? 1 : 0) + (action ? 1 : 0)

  const colonnes: Colonne<Log>[] = [
    {
      cle: 'quand', titre: 'Quand', align: 'left', mobile: 'droite',
      rendu: (log) => <span className="whitespace-nowrap text-xs text-gray-600 dark:text-gray-300" title={new Date(log.created_at).toLocaleString('fr-FR')}>{timeAgo(log.created_at)}</span>,
    },
    {
      cle: 'description', titre: "Ce qui s'est passé", align: 'left', mobile: 'titre',
      rendu: (log) => (
        <span className="flex min-w-0 flex-col items-start gap-1">
          <ActionBadge action={log.action} />
          <span className="max-w-[max(28rem,31vw)] text-sm text-gray-800 dark:text-gray-200 md:truncate" title={log.description}>{descriptionLisible(log.description)}</span>
        </span>
      ),
    },
    {
      cle: 'agence', titre: 'Agence',
      rendu: (log) => log.agency ? (
        <Link to={`/super-admin/agencies?agence=${log.agency.id}`} className="inline-flex max-w-[14rem] items-center gap-2 hover:underline">
          <AgencyLogo agency={log.agency} size={24} />
          <span className="truncate text-xs font-medium text-gray-800 dark:text-gray-200">{log.agency.name}</span>
        </Link>
      ) : <span className="text-xs text-gray-500 dark:text-gray-400">Plateforme</span>,
    },
    {
      cle: 'qui', titre: 'Par', des: 'lg',
      rendu: (log) => <span className="block max-w-[max(12rem,13vw)] truncate text-xs text-gray-700 dark:text-gray-300">{log.user ? `${log.user.prenom} ${log.user.nom}` : 'Système'}</span>,
    },
  ]

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Activity} titre="Journal d'activité" fil={[{ label: "Vue d'ensemble", to: '/super-admin/dashboard' }, { label: "Journal d'activité" }]}
        resume="Ce qui se passe dans toutes les agences" />

      {q.isError ? <LoadError what="le journal d'activité" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Évènements" n={q.isLoading ? undefined : paged.total}>
          <OngletsListe label="Période" onglets={onglets} />
          <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading} nbFiltres={nbFiltres}
            recherche={<ChampRecherche label="Rechercher dans le journal" placeholder="Description, nom de l'utilisateur" value={searchInput} onChange={setSearchInput} />}
            filtres={<>
              <ChampChoix label="Agence" value={agence} onChange={(e) => { setAgence(e.target.value); setPage(1) }} largeur={240}>
                <option value="">Toutes les agences</option>
                {agences.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.ref_prefix})</option>)}
              </ChampChoix>
              <ChampChoix label="Action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1) }}>
                <option value="">Toutes</option>
                {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </ChampChoix>
            </>} />
          {!q.isLoading && logs.length === 0 ? (
            <VideListe Icone={Activity} titre={filtered ? 'Aucun évènement pour ces critères.' : 'Aucune activité enregistrée.'}
              actions={filtered ? <BoutonListe onClick={reset}>Effacer les filtres</BoutonListe> : undefined} />
          ) : (
            <Tableau label="Journal d'activité" colonnes={colonnes} lignes={logs} cleLigne={(l) => l.id} chargement={q.isLoading}
              attente={q.isFetching && q.isPlaceholderData} nbSquelette={8} />
          )}
          <PiedListe page={paged.page} lastPage={paged.lastPage} total={paged.total ?? 0} perPage={25} onPage={setPage} />
        </CarteListe>
      )}
    </div>
  )
}
