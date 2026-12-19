// src/features/taches/TachesPage.tsx
// Ce que l'équipe doit faire, du plus urgent au plus lointain. Cocher suffit ; les tâches
// qui se créent toutes seules se règlent dans les paramètres de l'agence.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { useRole } from '../../hooks/useRole'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { useEquipe } from '../../ui/Createur'
import { CheckCircle2, ListChecks, Plus } from '../../ui/icons'
import { BarreListe, BoutonListe, CarteListe, EnteteListe, OngletsListe, PiedListe, VideListe } from '../../ui/Liste'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { LigneTache } from './LigneTache'
import { TacheForm } from './TacheForm'
import { GROUPES, groupeDe, useTaches, type Tache } from './tacheShared'

type Vue = 'moi' | 'equipe' | 'faites'
type Faites = { data: Tache[]; page: number; derniere_page: number; total: number }
const PAR_PAGE = 30

export default function TachesPage() {
  const { isAdmin } = useRole()
  const [vue, setVue] = useUrlState<Vue>('vue', 'moi')
  const [page, setPage] = useUrlNumber('page', 1)
  const r = useRecherche(setPage)
  const [ajout, setAjout] = useState(false)
  const search = r.search || undefined
  const plusieurs = (useEquipe().data ?? []).length > 1
  const courante: Vue = vue === 'equipe' && !plusieurs ? 'moi' : vue

  const miennes = useTaches({ qui: 'moi', search })
  const equipe = useTaches({ qui: 'equipe', search }, plusieurs)
  const faites = useQuery({
    queryKey: ['taches', 'faites', search ?? '', page],
    queryFn: async () => (await api.get('/taches', { params: { vue: 'faites', search, page, per_page: PAR_PAGE } })).data as Faites,
    enabled: courante === 'faites',
    placeholderData: keepPreviousData,
  })
  const liste = courante === 'equipe' ? equipe : miennes
  const q = courante === 'faites' ? faites : liste
  const taches = q.data?.data ?? []
  const c = liste.data?.compteurs
  const changer = (v: Vue) => { setVue(v); setPage(1) }
  const nouvelle = <BoutonListe principal Icone={Plus} onClick={() => setAjout(true)}>Nouvelle tâche</BoutonListe>

  const resume = !c ? 'Ce que vous avez à faire, du plus urgent au plus lointain'
    : c.retard + c.aujourdhui === 0 ? "Rien à faire aujourd'hui"
      : [c.retard > 0 && `${c.retard} en retard`, c.aujourdhui > 0 && `${c.aujourdhui} pour aujourd'hui`].filter(Boolean).join(', ')

  return (
    <div className="space-y-4">
      <EnteteListe Icone={ListChecks} titre="Tâches" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Tâches' }]} resume={resume} />
      <CarteListe titre="À faire" n={courante === 'faites' ? undefined : c?.total} actions={nouvelle}>
        <OngletsListe label="Choisir les tâches" onglets={[
          { cle: 'moi', label: plusieurs ? 'Pour moi' : 'À faire', n: miennes.data?.compteurs.total ?? 0, actif: courante === 'moi', onClick: () => changer('moi') },
          ...(plusieurs ? [{ cle: 'equipe', label: "Toute l'équipe", n: equipe.data?.compteurs.total ?? 0, actif: courante === 'equipe', onClick: () => changer('equipe') }] : []),
          { cle: 'faites', label: 'Faites', n: (plusieurs ? equipe : miennes).data?.faites ?? 0, actif: courante === 'faites', onClick: () => changer('faites') },
        ]} />
        <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
          recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Tâche, note, client" />} />

        {q.isError ? <LoadError what="les tâches" erreur={q.error} onRetry={() => q.refetch()} />
          : q.isLoading ? <div className="space-y-2 pb-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}</div>
            : taches.length === 0 ? (
              r.search ? <VideListe Icone={ListChecks} titre="Aucune tâche ne correspond." texte="Essayez un autre mot." actions={<BoutonListe onClick={r.effacer}>Effacer la recherche</BoutonListe>} />
                : courante === 'faites' ? <VideListe Icone={ListChecks} titre="Aucune tâche faite pour le moment." />
                  : <VideListe Icone={CheckCircle2} titre="Tout est fait." texte="Ajoutez une tâche, ou laissez Hironda les créer : relance d'une proposition, carnet de voyage à envoyer, question d'un client." actions={nouvelle} />
            ) : courante === 'faites' ? (
              <>
                <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{taches.map((t) => <LigneTache key={t.id} t={t} />)}</ul>
                <PiedListe page={faites.data!.page} lastPage={faites.data!.derniere_page} total={faites.data!.total} perPage={PAR_PAGE} onPage={setPage} />
              </>
            ) : (
              <div className="space-y-4 pb-4">
                {GROUPES.map((g) => {
                  const items = taches.filter((t) => groupeDe(t.echeance) === g.cle)
                  if (items.length === 0) return null
                  return (
                    <section key={g.cle} aria-labelledby={`g-${g.cle}`} className="overflow-hidden rounded-xl border border-[#052468]/[0.1] dark:border-white/[0.1]">
                      <h3 id={`g-${g.cle}`} className={cx('border-b border-[#052468]/[0.08] bg-[#F3F6FB] px-4 py-2 text-[13px] font-bold dark:border-white/[0.08] dark:bg-[#151f35]',
                        g.cle === 'retard' ? 'text-red-700 dark:text-red-400' : 'text-[var(--ut-navy)] dark:text-white')}>
                        {g.titre} <span className="font-semibold tabular-nums text-gray-500 dark:text-gray-400">({items.length})</span>
                      </h3>
                      <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{items.map((t) => <LigneTache key={t.id} t={t} />)}</ul>
                    </section>
                  )
                })}
              </div>
            )}
      </CarteListe>
      {isAdmin && <p className="px-1 text-sm text-gray-500 dark:text-gray-400">Certaines tâches se créent toutes seules. <Link to="/agency/settings#taches" className="font-semibold text-[#265EF2] hover:underline dark:text-[var(--ut-bleu)]">Choisir lesquelles</Link></p>}
      {ajout && <TacheForm onClose={() => setAjout(false)} />}
    </div>
  )
}
