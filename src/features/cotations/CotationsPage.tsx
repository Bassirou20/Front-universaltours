// src/features/cotations/CotationsPage.tsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { Calculator, Plus, FileText, Copy, Trash2, Pencil } from '../../ui/icons'
import { api } from '../../lib/axios'
import { money, cx } from '../../lib/helpers'
import { BarreListe, BoutonListe, CarteListe, dateCourte, EnteteListe, Etat, OngletsListe, PiedListe, VideListe, type Onglet, type TonEtat } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { useToast } from '../../ui/Toasts'
import { useUrlState, useUrlNumber } from '../../hooks/useUrlState'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { pluriel } from '../voyages/voyageShared'
import { STATUT_LABELS, type Cotation, type CotationStatut } from './types'

const PER_PAGE = 20
const TONS_COTATION: Record<CotationStatut, TonEtat> = { brouillon: 'gris', envoyee: 'ciel', acceptee: 'vert', refusee: 'rouge', expiree: 'ambre' }

export async function openCotationPdf(id: number, onError: (msg: string) => void) {
  try {
    const res = await api.get(`/cotations/${id}/pdf`, { responseType: 'blob' })
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
    window.open(url, '_blank', 'noopener,noreferrer')
    setTimeout(() => window.URL.revokeObjectURL(url), 60_000)
  } catch (err: any) {
    onError(err?.response?.data?.message || 'Impossible de générer le PDF.')
  }
}

const clientName = (c?: Cotation['client']) => [c?.prenom, c?.nom].filter(Boolean).join(' ') || 'Sans client'

export default function CotationsPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()

  const [statut, setStatut] = useUrlState<string>('statut', '')
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const r = useRecherche(setPage)
  const search = r.search
  const [toDelete, setToDelete] = useState<Cotation | null>(null)

  const q = useQuery({
    queryKey: ['cotations', { search, statut, page, parPage }],
    queryFn: async () => (await api.get('/cotations', { params: { search: search || undefined, statut: statut || undefined, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const rows: Cotation[] = q.data?.data ?? []
  const counts: Record<string, number> = q.data?.counts ?? {}
  const total = Object.values(counts).reduce((a, b) => a + Number(b || 0), 0)

  const mDupliquer = useMutation({
    mutationFn: async (id: number) => (await api.post(`/cotations/${id}/dupliquer`)).data as Cotation,
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['cotations'] })
      toast.push({ tone: 'success', title: 'Copie créée : ajustez le client, les dates et les prix' })
      navigate(`/cotations/${c.id}`)
    },
    onError: (err: any) => toast.push({ tone: 'error', title: err?.response?.data?.message || 'Duplication impossible.' }),
  })
  const mDelete = useMutation({
    mutationFn: async (id: number) => api.delete(`/cotations/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cotations'] }); toast.push({ tone: 'success', title: 'Cotation supprimée' }) },
    onError: (err: any) => toast.push({ tone: 'error', title: err?.response?.data?.message || 'Suppression impossible.' }),
  })

  const actions = (c: Cotation) => [
    { label: 'Proposition client', icon: <FileText size={15} />, onClick: () => openCotationPdf(c.id!, (m) => toast.push({ tone: 'error', title: m })) },
    { label: 'Modifier', icon: <Pencil size={15} />, onClick: () => navigate(`/cotations/${c.id}`) },
    { label: 'Dupliquer', icon: <Copy size={15} />, onClick: () => mDupliquer.mutate(c.id!) },
    { label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setToDelete(c) },
  ]
  const voyageurs = (c: Cotation) => (c.enfants
    ? `${pluriel(c.pax_payants, 'adulte')}, ${pluriel(c.enfants, 'enfant')}`
    : pluriel(c.pax_payants, 'voyageur')) + (c.gratuites ? `, ${pluriel(c.gratuites, 'gratuité')}` : '') + (c.formules && c.formules.length > 1 ? `, ${c.formules.length} formules` : '')

  const p = { page: q.data?.current_page ?? 1, lastPage: q.data?.last_page ?? 1, total: q.data?.total ?? 0 }
  const vierge = !q.isLoading && total === 0 && !statut && !r.search
  const effacer = () => { r.effacer(); setStatut(''); setPage(1) }
  const onglets: Onglet[] = [
    { cle: 'toutes', label: 'Toutes', n: total, actif: !statut, onClick: () => { setStatut(''); setPage(1) } },
    ...(Object.keys(STATUT_LABELS) as CotationStatut[]).filter((s) => (counts[s] ?? 0) > 0 || statut === s)
      .map((s) => ({ cle: s, label: STATUT_LABELS[s], n: counts[s] ?? 0, actif: statut === s, onClick: () => { setStatut(statut === s ? '' : s); setPage(1) } })),
  ]
  const nouvelle = () => navigate('/cotations/nouvelle')

  const colonnes: Colonne<Cotation>[] = [
    {
      cle: 'voyage', titre: 'Voyage', align: 'left', mobile: 'titre',
      rendu: (c) => (
        <>
          <span className="block max-w-[20rem] truncate font-semibold text-gray-900 dark:text-gray-100" title={c.titre}>{c.titre}</span>
          <span className="block max-w-[20rem] truncate text-xs text-gray-500 dark:text-gray-400">{[c.reference, c.destination].filter(Boolean).join(', ')}</span>
        </>
      ),
    },
    {
      cle: 'client', titre: 'Client',
      rendu: (c) => (
        <>
          <span className={cx('block max-w-[14rem] truncate md:mx-auto', c.client ? 'text-gray-800 dark:text-gray-200' : 'text-gray-500 dark:text-gray-400')}>{clientName(c.client)}</span>
          <span className="block text-xs text-gray-500 dark:text-gray-400">{voyageurs(c)}</span>
        </>
      ),
    },
    { cle: 'depart', titre: 'Départ', rendu: (c) => c.date_debut ? <span className="whitespace-nowrap">{dateCourte(c.date_debut)}</span> : <span className="text-gray-500">À fixer</span> },
    { cle: 'statut', titre: 'Statut', rendu: (c) => <Etat ton={TONS_COTATION[c.statut]}>{STATUT_LABELS[c.statut]}</Etat> },
    {
      cle: 'prix', titre: 'Prix', mobile: 'droite',
      rendu: (c) => (
        <>
          <span className="block whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(c.prix_total)}</span>
          <span className="block whitespace-nowrap text-xs tabular-nums text-gray-500 dark:text-gray-400">{money(c.prix_par_pax)} / {c.enfants ? 'adulte' : 'pers.'}</span>
        </>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Calculator} titre="Cotations" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Cotations' }]}
        resume="Vos calculs restent internes : le client ne reçoit que le service et son prix total" />

      {q.isError ? <LoadError what="les cotations" onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des cotations" n={q.isLoading ? undefined : p.total}
          actions={<BoutonListe principal Icone={Plus} onClick={nouvelle}>Nouvelle cotation</BoutonListe>}>
          {vierge ? (
            <VideListe Icone={Calculator} titre="Aucune cotation pour le moment." texte="Calculez le prix d'un voyage de groupe ou sur mesure : coûts, marge et prix par personne. Le client reçoit une proposition claire, sans vos prix d'achat."
              actions={<BoutonListe principal Icone={Plus} onClick={nouvelle}>Créer la première cotation</BoutonListe>} />
          ) : <>
            <OngletsListe label="Filtrer par statut" onglets={onglets} />
            <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Voyage, client, référence, destination" />} />
            {!q.isLoading && rows.length === 0 ? (
              <VideListe Icone={Calculator} titre="Aucune cotation ne correspond." texte="Essayez un autre mot, ou retirez des filtres."
                actions={<BoutonListe onClick={effacer}>Effacer les filtres</BoutonListe>} />
            ) : (
              <Tableau label="Cotations" colonnes={colonnes} lignes={rows} cleLigne={(c) => c.id!} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(c) => navigate(`/cotations/${c.id}`)} actions={(c) => <ActionsMenu label={`Actions pour ${c.titre}`} items={actions(c)} />} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>}
        </CarteListe>
      )}

      <ConfirmDialog open={!!toDelete} itemName={toDelete?.titre} message="La cotation sera supprimée. Une réservation déjà créée à partir d'elle n'est pas touchée."
        onCancel={() => setToDelete(null)} onConfirm={() => { if (toDelete?.id) mDelete.mutate(toDelete.id); setToDelete(null) }} />
    </div>
  )
}
