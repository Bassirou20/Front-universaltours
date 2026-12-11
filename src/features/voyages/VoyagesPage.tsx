// src/features/voyages/VoyagesPage.tsx — programmes vendus par l'agence
import React, { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Compass, Plus } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged, useDebouncedValue } from '../../lib/helpers'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { Modal } from '../../ui/Modal'
import { LoadError } from '../../ui/LoadError'
import { SkeletonCards } from '../../ui/Skeleton'
import { Categorie, Places, VoyagesEntete, vk, type Voyage } from './voyageShared'
import { BarreListe, BoutonListe, CarteListe, ChampRecherche, dateCourte, Echeance, OngletsListe, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { VoyageForm } from './VoyageForm'
import { AfficheImage } from './affiches'

const PER_PAGE = 24

/** Recherche des listes (champ Material à contour) ; gardé ici pour les pages qui l'importent d'ici. */
export function Recherche({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return <ChampRecherche value={value} onChange={onChange} placeholder={placeholder} />
}

/** Recherche tapée, puis conservée dans l'adresse. */
export function useRecherche(setPage: (n: number) => void) {
  const [search, setSearch] = useUrlState('q', '')
  const [saisie, setSaisie] = useState(search)
  const d = useDebouncedValue(saisie, 300)
  useEffect(() => { if (d !== search) { setSearch(d); setPage(1) } }, [d]) // eslint-disable-line react-hooks/exhaustive-deps
  return { search, saisie, setSaisie, effacer: () => { setSaisie(''); setSearch('') } }
}

export default function VoyagesPage() {
  const navigate = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useUrlNumber('page', 1)
  const [categorie, setCategorie] = useUrlState('categorie', '')
  const r = useRecherche(setPage)
  const [form, setForm] = useState(false)
  useEffect(() => {
    if (sp.get('nouveau') === '1') { setForm(true); const n = new URLSearchParams(sp); n.delete('nouveau'); setSp(n, { replace: true }) }
  }, [sp, setSp])

  const q = useQuery({
    queryKey: [...vk.voyages, 'liste', r.search, categorie, page],
    queryFn: async () => (await api.get('/voyages', { params: { search: r.search || undefined, categorie: categorie || undefined, page, per_page: PER_PAGE } })).data,
    placeholderData: keepPreviousData,
  })
  const p = normalizePaged(q.data)
  const rows = p.items as Voyage[]
  const counts = (q.data?.counts ?? {}) as Record<string, number>
  const total = Object.values(counts).reduce((a, b) => a + Number(b), 0)
  const filtre = !!(r.search || categorie)

  const vierge = !q.isLoading && total === 0 && !filtre
  const onglets: Onglet[] = Object.keys(counts).length > 1 ? [
    { cle: 'toutes', label: 'Toutes', n: total, actif: !categorie, onClick: () => { setCategorie(''); setPage(1) } },
    ...Object.entries(counts).sort().map(([c, n]) => ({ cle: c, label: c, n, actif: categorie === c, onClick: () => { setCategorie(categorie === c ? '' : c); setPage(1) } })),
  ] : []

  return (
    <div className="space-y-4">
      <VoyagesEntete sousTitre="Excursions, circuits, Oumrah : vos programmes et leurs dates" />

      {q.isError ? <LoadError what="les voyages" onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des programmes" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<BoutonListe principal Icone={Plus} onClick={() => setForm(true)}>Nouveau voyage</BoutonListe>}>
          {vierge ? (
            <div className="py-6 text-center">
              <span aria-hidden className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]"><Compass size={22} /></span>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Aucun voyage pour le moment.</p>
              <ol className="mx-auto mt-5 grid max-w-2xl gap-3 text-left sm:grid-cols-3">
                {[['1', 'Créez le voyage', 'Son nom, ses tarifs et ce qui est inclus.'], ['2', 'Ajoutez les dates', 'Avec le nombre de places, une fois ou chaque semaine.'], ['3', 'Inscrivez vos clients', 'La place, la facture et le reste à payer se suivent seuls.']].map(([n, t, d]) => (
                  <li key={n} className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-3"><span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ut-navy)] text-white dark:bg-[var(--ut-bleu)] dark:text-[#052468] text-xs font-bold">{n}</span><span className="mt-2 block text-sm font-semibold text-gray-900 dark:text-gray-100">{t}</span><span className="block text-xs text-gray-500 dark:text-gray-400">{d}</span></li>
                ))}
              </ol>
              <div className="mt-5"><BoutonListe principal Icone={Plus} onClick={() => setForm(true)}>Créer le premier voyage</BoutonListe></div>
            </div>
          ) : <>
            <OngletsListe label="Catégories" onglets={onglets} />
            <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Rechercher un voyage, une destination" />} />
            {q.isLoading ? <SkeletonCards count={6} /> : rows.length === 0 ? (
              <VideListe Icone={Compass} titre="Aucun voyage ne correspond." texte="Essayez un autre mot, ou une autre catégorie."
                actions={<BoutonListe onClick={() => { r.effacer(); setCategorie(''); setPage(1) }}>Effacer les filtres</BoutonListe>} />
            ) : (
              <div className={cx('grid gap-3 sm:grid-cols-2 xl:grid-cols-3 transition-opacity', q.isFetching && q.isPlaceholderData && 'opacity-60')}>
                {rows.map((v) => (
                  <button key={v.id} type="button" onClick={() => navigate(`/voyages/${v.id}`)}
                    className={cx('flex flex-col gap-3 rounded-xl border border-black/[0.08] bg-white p-4 text-left transition-colors hover:border-[#265EF2]/70 hover:bg-[#052468]/[0.015] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-bleu)] dark:border-white/10 dark:bg-white/[0.02] dark:hover:bg-white/[0.04]', !v.actif && 'opacity-60')}>
                    <div className="flex items-start gap-3">
                      {v.affiche_id && <AfficheImage id={v.affiche_id} alt="" className="w-14 h-[70px] shrink-0 object-cover rounded-lg border border-black/[0.06] dark:border-white/[0.1]" />}
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-gray-900 dark:text-gray-100 break-words">{v.nom}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{[v.duree, v.destination].filter(Boolean).join(', ') || 'Durée non précisée'}</div>
                      </div>
                      <Categorie nom={v.categorie} />
                    </div>
                    <div className="mt-auto flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {!v.actif ? <span className="text-xs text-gray-500">Retiré de la vente</span> : v.prochain_depart ? (
                          <>
                            <div className="text-sm text-gray-800 dark:text-gray-200">{dateCourte(v.prochain_depart.date_depart)}, <Echeance iso={v.prochain_depart.date_depart} />{(v.departs_a_venir ?? 0) > 1 && <span className="text-xs text-gray-500 dark:text-gray-400">, et {(v.departs_a_venir ?? 1) - 1} autre{(v.departs_a_venir ?? 0) > 2 ? 's' : ''}</span>}</div>
                            <Places d={v.prochain_depart} className="mt-0.5 max-w-[180px]" />
                          </>
                        ) : <span className="text-xs text-gray-500 dark:text-gray-400">Sur demande, aucune date</span>}
                      </div>
                      {v.prix_min !== null && v.prix_min !== undefined && <div className="text-right shrink-0"><div className="text-xs text-gray-500">dès</div><div className="font-bold tabular-nums text-gray-900 dark:text-gray-100">{money(v.prix_min)}</div></div>}
                    </div>
                  </button>
                ))}
              </div>
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={PER_PAGE} onPage={setPage} />
          </>}
        </CarteListe>
      )}

      <Modal open={form} onClose={() => setForm(false)} title="Nouveau voyage" widthClass="max-w-2xl">
        <VoyageForm onCancel={() => setForm(false)} onDone={(v) => { setForm(false); navigate(`/voyages/${v.id}`) }} />
      </Modal>
    </div>
  )
}
