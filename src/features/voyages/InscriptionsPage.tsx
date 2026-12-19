// src/features/voyages/InscriptionsPage.tsx — toutes les inscriptions
import React, { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Plus, Ticket } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged } from '../../lib/helpers'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { BarreListe, BoutonListe, CarteListe, dateCourte, Echeance, OngletsListe, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { EtatInscription, placeEnRetard, Reglement, VoyagesEntete, vk, type InscriptionLigne } from './voyageShared'
import { Recherche, useRecherche } from './VoyagesPage'
import { InscriptionModal } from './InscriptionModal'

const PER_PAGE = 20
const STATUTS = [['inscrit', 'Inscrits'], ['attente', "Liste d'attente"], ['annulee', 'Annulées']] as const

export default function InscriptionsPage() {
  const navigate = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const [statut, setStatut] = useUrlState('statut', '')
  const [impaye, setImpaye] = useUrlState('impaye', '')
  const [traiter, setTraiter] = useUrlState('a_traiter', '')
  const r = useRecherche(setPage)
  const [form, setForm] = useState(false)
  // Depuis une fiche client : ?nouveau=1&client_id=…&client_label=…
  const [client, setClient] = useState<{ id: number; label: string } | null>(null)
  useEffect(() => {
    if (sp.get('nouveau') === '1') {
      const cid = Number(sp.get('client_id'))
      setClient(cid > 0 ? { id: cid, label: sp.get('client_label') || `Client n° ${cid}` } : null)
      setForm(true)
      const n = new URLSearchParams(sp); ['nouveau', 'client_id', 'client_label'].forEach((k) => n.delete(k)); setSp(n, { replace: true })
    }
  }, [sp, setSp])

  const q = useQuery({
    queryKey: [...vk.inscriptions, 'liste', r.search, statut, impaye, traiter, page, parPage],
    queryFn: async () => (await api.get('/inscriptions', { params: { search: r.search || undefined, statut: statut || undefined, impaye: impaye || undefined, a_traiter: traiter || undefined, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const p = normalizePaged(q.data)
  const rows = p.items as InscriptionLigne[]
  const counts = (q.data?.counts ?? {}) as Record<string, number>
  const total = Object.values(counts).reduce((a, b) => a + Number(b), 0)
  const imp = q.data?.impayes as { nombre: number; reste: number } | undefined
  const tout = !statut && !impaye && !traiter
  const nTraiter = Number(q.data?.a_traiter ?? 0)

  const vierge = !q.isLoading && total === 0 && tout && !r.search
  const effacer = () => { r.effacer(); setStatut(''); setImpaye(''); setTraiter(''); setPage(1) }
  const nouvelle = () => { setClient(null); setForm(true) }
  const onglets: Onglet[] = [
    { cle: 'toutes', label: 'Toutes', n: total, actif: tout, onClick: () => { setStatut(''); setImpaye(''); setTraiter(''); setPage(1) } },
    ...(nTraiter > 0 || traiter ? [{ cle: 'a_traiter', label: <><AlertTriangle size={13} className="text-[var(--ut-orange-texte)]" /> À traiter</>, n: nTraiter, actif: traiter === '1', onClick: () => { setTraiter(traiter ? '' : '1'); setStatut(''); setImpaye(''); setPage(1) } }] : []),
    ...STATUTS.filter(([v]) => (counts[v] ?? 0) > 0 || statut === v).map(([v, l]) => ({ cle: v, label: l, n: counts[v] ?? 0, actif: statut === v, onClick: () => { setStatut(statut === v ? '' : v); setImpaye(''); setTraiter(''); setPage(1) } })),
    ...((imp?.nombre ?? 0) > 0 || impaye ? [{ cle: 'impaye', label: 'À encaisser', n: imp?.nombre ?? 0, actif: impaye === '1', onClick: () => { setImpaye(impaye ? '' : '1'); setStatut(''); setTraiter(''); setPage(1) } }] : []),
  ]

  const colonnes: Colonne<InscriptionLigne>[] = [
    {
      cle: 'client', titre: 'Client', align: 'left', mobile: 'titre',
      rendu: (i) => (
        <>
          <span className="block max-w-[max(16rem,18vw)] truncate font-semibold text-gray-900 dark:text-gray-100">{i.client?.nom ?? 'Client supprimé'}</span>
          <span className="block text-xs text-gray-500 dark:text-gray-400">{i.reference}{placeEnRetard(i) && <span className="font-semibold text-amber-700 dark:text-amber-300">, sans acompte</span>}</span>
        </>
      ),
    },
    {
      cle: 'voyage', titre: 'Voyage',
      rendu: (i) => {
        const departAnnule = i.depart?.statut === 'annule' && i.statut !== 'annulee'
        return (
          <>
            <span className="block max-w-[max(18rem,20vw)] truncate text-gray-800 dark:text-gray-200 md:mx-auto">{i.depart?.voyage?.nom}</span>
            <span className={cx('block text-xs', departAnnule ? 'font-semibold text-[var(--ut-orange-texte)]' : 'text-gray-500 dark:text-gray-400')}>
              {i.depart?.date_depart && <>{dateCourte(i.depart.date_depart)}{!departAnnule && i.statut !== 'annulee' && <>, <Echeance iso={i.depart.date_depart} /></>}</>}{departAnnule && ', départ annulé, à traiter'}
            </span>
          </>
        )
      },
    },
    { cle: 'places', titre: 'Places', rendu: (i) => <span className="inline-block max-w-[max(14rem,15vw)] truncate align-middle text-gray-600 dark:text-gray-300">{i.detail}</span> },
    { cle: 'statut', titre: 'Statut', rendu: (i) => <EtatInscription statut={i.statut} /> },
    {
      cle: 'montant', titre: 'Montant', mobile: 'droite',
      rendu: (i) => (
        <>
          <span className="block whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(i.statut === 'annulee' ? i.montant_du : i.montant_total)}</span>
          <Reglement i={i} />
        </>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <VoyagesEntete sousTitre={<>Les clients inscrits à vos voyages{imp && imp.nombre > 0 && <>, <span className="font-semibold text-[var(--ut-orange-texte)]">{money(imp.reste)} à encaisser</span></>}</>} />
      <CarteListe titre="Liste des inscriptions" n={q.isLoading ? undefined : p.total ?? 0}
        actions={<BoutonListe principal Icone={Plus} onClick={nouvelle}>Inscrire un client</BoutonListe>}>
        {vierge ? (
          <VideListe Icone={Ticket} titre="Aucune inscription pour le moment." texte="Inscrivez un client à une date de voyage : sa place, sa facture et son reste à payer se suivent ici."
            actions={<BoutonListe principal Icone={Plus} onClick={nouvelle}>Inscrire un client</BoutonListe>} />
        ) : <>
          <OngletsListe label="Filtrer les inscriptions" onglets={onglets} />
          <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
            recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Client, voyageur, référence, voyage" />} />
          {q.isError ? <LoadError what="les inscriptions" erreur={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && rows.length === 0 ? (
            <VideListe Icone={Ticket} titre="Aucune inscription ne correspond." texte="Essayez un autre mot, ou retirez des filtres."
              actions={<BoutonListe onClick={effacer}>Effacer les filtres</BoutonListe>} />
          ) : (
            <Tableau label="Inscriptions" colonnes={colonnes} lignes={rows} cleLigne={(i) => i.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
              onLigne={(i) => navigate(`/inscriptions/${i.id}`)} attenuee={(i) => i.statut === 'annulee'} />
          )}
          <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
        </>}
      </CarteListe>
      <InscriptionModal open={form} onClose={() => { setForm(false); setClient(null) }} client={client} />
    </div>
  )
}
