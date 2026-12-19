// src/features/voyages/DepartsPage.tsx — tous les départs, par mois
import React, { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Check, Plus } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money, normalizeList, normalizePaged } from '../../lib/helpers'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { BarreListe, BoutonListe, CarteListe, dateCourte, Echeance, OngletsListe, PiedListe, texteReste, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { EtatDepart, Places, pluriel, VoyagesEntete, vk, type Depart, type Voyage } from './voyageShared'
import { Recherche, useRecherche } from './VoyagesPage'
import { DepartForm } from './DepartForm'
import { ChampListe } from '../../ui/Champs'
import { Compass } from '../../ui/icons'

const PER_PAGE = 20
const PERIODES = [['a_venir', 'À venir'], ['passes', 'Passés'], ['annules', 'Annulés']] as const

function NouveauDepart({ onDone, onCancel }: { onDone: (id: number) => void; onCancel: () => void }) {
  const [vid, setVid] = useState<number | null>(null)
  const q = useQuery({ queryKey: [...vk.voyages, 'choix'], queryFn: async () => normalizeList((await api.get('/voyages', { params: { per_page: 100, actif: 1 } })).data) as Voyage[] })
  const v = q.data?.find((x) => x.id === vid)
  return (
    <div className="space-y-5">
      <ChampListe label="Voyage" requis Icone={Compass} value={vid ? String(vid) : ''} onChange={(x) => setVid(Number(x) || null)}
        vide={q.isLoading ? 'Chargement…' : q.data?.length ? 'Choisir un voyage' : 'Aucun voyage en vente'}
        options={(q.data ?? []).map((x) => ({ value: String(x.id), label: x.nom }))} />
      {v && <DepartForm key={v.id} voyageId={v.id} tarifs={v.tarifs} onCancel={onCancel} onDone={(d) => onDone(d.id)} />}
    </div>
  )
}

export default function DepartsPage() {
  const navigate = useNavigate()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const [periode, setPeriode] = useUrlState<string>('periode', 'a_venir')
  const [form, setForm] = useState(false)
  const r = useRecherche(setPage)
  const q = useQuery({
    queryKey: [...vk.departs, 'liste', r.search, periode, page, parPage],
    queryFn: async () => (await api.get('/departs', { params: { search: r.search || undefined, periode, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const p = normalizePaged(q.data)
  const counts = (q.data?.counts ?? {}) as Record<string, number>
  const rows = p.items as Depart[]
  const moisDe = (d: Depart) => {
    const l = new Date(d.date_depart + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    return l.charAt(0).toUpperCase() + l.slice(1)
  }
  const onglets: Onglet[] = PERIODES.map(([v, l]) => ({ cle: v, label: l, n: counts[v] ?? 0, actif: periode === v, onClick: () => { setPeriode(v); setPage(1) } }))

  const colonnes: Colonne<Depart>[] = [
    {
      cle: 'date', titre: 'Date', align: 'left', mobile: 'cache',
      rendu: (d) => (
        <>
          <span className="block whitespace-nowrap font-semibold text-gray-900 dark:text-gray-100">{dateCourte(d.date_depart)}</span>
          <Echeance iso={d.date_depart} />
        </>
      ),
    },
    {
      cle: 'voyage', titre: 'Voyage', mobile: 'titre',
      rendu: (d) => (
        <>
          <span className="block max-w-[max(18rem,20vw)] truncate font-semibold text-gray-900 dark:text-gray-100 md:mx-auto md:font-medium">{d.voyage?.nom}</span>
          <span className="block text-xs text-gray-500 dark:text-gray-400">
            <span className="md:hidden">{dateCourte(d.date_depart)}, <Echeance iso={d.date_depart} />{d.voyage?.categorie ? `, ${d.voyage.categorie}` : ''}</span>
            <span className="hidden md:inline">{d.voyage?.categorie}</span>
          </span>
        </>
      ),
    },
    { cle: 'places', titre: 'Places', rendu: (d) => <Places d={d} className="max-w-[200px] md:mx-auto" /> },
    {
      cle: 'prestations', titre: 'Prestations',
      rendu: (d) => {
        const p = d.production
        if (!p?.total) return <span className="text-gray-400 dark:text-gray-500" aria-label="Aucune prestation">-</span>
        const fini = p.reservees >= p.total
        return (
          <span title={`${p.reservees} réservée${p.reservees > 1 ? 's' : ''} sur ${p.total}`} className={cx('inline-flex items-center gap-1 whitespace-nowrap text-sm tabular-nums', fini ? 'text-emerald-700 dark:text-emerald-300' : 'text-gray-700 dark:text-gray-200')}>
            {fini && <Check size={16} />}{p.reservees} sur {p.total}
          </span>
        )
      },
    },
    { cle: 'etat', titre: 'État', rendu: (d) => <EtatDepart d={d} /> },
    {
      cle: 'vendu', titre: 'Vendu', mobile: 'droite',
      rendu: (d) => (
        <>
          <span className="block whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(d.vendu)}</span>
          {(d.reste ?? 0) > 0 && <span className={cx('block whitespace-nowrap text-xs tabular-nums', texteReste)}>Reste {money(d.reste)}</span>}
        </>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <VoyagesEntete sousTitre={counts.a_venir ? `${pluriel(counts.a_venir, 'départ')} à venir` : 'Les dates de vos voyages'} />
      <CarteListe titre="Liste des départs" n={q.isLoading ? undefined : p.total ?? 0}
        actions={<BoutonListe principal Icone={Plus} onClick={() => setForm(true)}>Nouveau départ</BoutonListe>}>
        <OngletsListe label="Période" onglets={onglets} />
        <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
          recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Rechercher un voyage" />} />
        {q.isError ? <LoadError what="les départs" erreur={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && rows.length === 0 ? (
          r.search ? (
            <VideListe Icone={CalendarDays} titre="Aucun départ ne correspond." texte="Essayez le nom du voyage."
              actions={<BoutonListe onClick={r.effacer}>Effacer la recherche</BoutonListe>} />
          ) : (
            <VideListe Icone={CalendarDays} titre={periode === 'a_venir' ? 'Aucun départ à venir.' : 'Aucun départ ici.'}
              texte={periode === 'a_venir' ? 'Ajoutez une date à un voyage pour y inscrire vos clients.' : undefined}
              actions={periode === 'a_venir' ? <BoutonListe principal Icone={Plus} onClick={() => setForm(true)}>Ajouter une date</BoutonListe> : undefined} />
          )
        ) : (
          <Tableau label="Départs" colonnes={colonnes} lignes={rows} cleLigne={(d) => d.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
            onLigne={(d) => navigate(`/departs/${d.id}`)} groupe={moisDe} attenuee={(d) => d.statut === 'annule'} />
        )}
        <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
      </CarteListe>
      <Modal open={form} onClose={() => setForm(false)} title="Nouveau départ" widthClass="max-w-lg"><NouveauDepart onCancel={() => setForm(false)} onDone={(id) => { setForm(false); navigate(`/departs/${id}`) }} /></Modal>
    </div>
  )
}
