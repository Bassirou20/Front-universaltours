// src/features/comptabilite/PrixAchatListe.tsx
// Les ventes dont on ne connaît pas le prix d'achat, à compléter l'une après l'autre : on tape
// le prix, Entrée, la vente quitte la liste.
import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { CheckCircle2, Search } from '../../ui/icons'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, PiedListe, VideListe } from '../../ui/Liste'
import { LoadError } from '../../ui/LoadError'
import { Montant } from '../../ui/Montant'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { useToast } from '../../ui/Toasts'
import { api } from '../../lib/axios'
import { toastErreur } from '../../lib/erreurs'
import { money } from '../../lib/helpers'
import { useUrlNumber } from '../../hooks/useUrlState'
import { jour } from '../factures/factureShared'
import { typeDe } from '../reservations/reservationShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { pluriel } from '../voyages/voyageShared'
import { NomMois, nomMois } from './comptaShared'
import { erreurAchat, PrixAchatModal, resteAgence, useEnregistrerPrixAchat, type VenteAchat } from './PrixAchat'

type Ligne = VenteAchat & { date: string; type: string; libelle: string }
type Reponse = { data: Ligne[]; current_page: number; last_page: number; total: number; mois_clos: number }

/** Le prix d'achat tapé dans la ligne, avec ce qu'il laisse à l'agence. */
function SaisieAchat({ l, onParPassager }: { l: Ligne; onParPassager: () => void }) {
  const [achat, setAchat] = useState<number | null>(null)
  const m = useEnregistrerPrixAchat()
  const toast = useToast()
  if (l.passagers.length) return <Button size="small" variant="outlined" onClick={onParPassager}>Prix de chaque passager</Button>

  const prixUn = l.prix / Math.max(1, l.nombre)
  const trop = achat !== null && !!erreurAchat(achat, prixUn)
  const calcul = resteAgence(l.prix, (achat ?? 0) * l.nombre, l.tva_taux)
  const enregistrer = () => {
    if (achat === null || trop || m.isPending) return
    m.mutate({ v: l, corps: { prix_achat: achat } }, { onError: (e) => toast.push(toastErreur("Le prix d'achat n'a pas pu être enregistré", e)) })
  }
  return (
    <form className="inline-flex flex-col items-end gap-1" noValidate onSubmit={(e) => { e.preventDefault(); enregistrer() }}>
      <span className="flex items-center gap-2">
        <Montant className="w-36" value={achat} onChange={setAchat} zeroVide={false} placeholder="Prix d'achat" disabled={m.isPending}
          aria-label={`Prix d'achat${l.nombre > 1 ? " d'un demandeur" : ''}, ${l.reference}`} aria-invalid={trop} />
        <Button type="submit" size="small" variant="contained" disabled={achat === null || trop || m.isPending} sx={{ minHeight: 38 }}
          startIcon={m.isPending ? <CircularProgress size={14} color="inherit" /> : undefined}>Enregistrer</Button>
      </span>
      {trop ? <span className="text-xs text-red-700 dark:text-red-400">Plus que ce que paie {l.nombre > 1 ? 'un demandeur' : 'le client'}</span>
        : achat !== null ? <span className="text-xs tabular-nums text-emerald-700 dark:text-emerald-300">Reste à l'agence : {money(calcul.reste)}{calcul.tva > 0 ? `, TVA ${money(calcul.tva)}` : ''}</span>
          : l.nombre > 1 ? <span className="text-xs text-gray-500 dark:text-gray-400">Pour un demandeur, il y en a {l.nombre}</span> : null}
    </form>
  )
}

export function PrixAchatListe({ annee, annees, setAnnee, mois, setMois }: {
  annee: number; annees: number[]; setAnnee: (a: string) => void; mois: string; setMois: (m: string) => void
}) {
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', 20)
  const r = useRecherche(setPage)
  const [modale, setModale] = useState<Ligne | null>(null)
  const params = { ...(mois ? { mois } : { annee }), search: r.search || undefined, page, per_page: parPage }
  const q = useQuery({
    queryKey: ['rapports', 'prix-achat', params],
    queryFn: async () => (await api.get('/rapports/prix-achat', { params })).data as Reponse,
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  const d = q.data
  useEffect(() => { if (d && !q.isFetching && page > d.last_page) setPage(d.last_page) }, [d, q.isFetching]) // eslint-disable-line react-hooks/exhaustive-deps

  const listeMoisAnnee = useMemo(() => {
    const n = new Date()
    const dernier = annee === n.getFullYear() ? n.getMonth() + 1 : 12
    return Array.from({ length: dernier }, (_, i) => `${annee}-${String(dernier - i).padStart(2, '0')}`)
  }, [annee])

  const colonnes: Colonne<Ligne>[] = [
    {
      cle: 'vente', titre: 'Vente', align: 'left', mobile: 'titre',
      rendu: (l) => (
        <>
          <span className="block font-semibold text-gray-900 dark:text-gray-100">{l.client || 'Client supprimé'}</span>
          <span className="block max-w-[max(18rem,24vw)] truncate text-xs text-gray-500 dark:text-gray-400">
            {l.kind === 'visa' ? 'Visa' : typeDe(l.type).label}{l.libelle ? `, ${l.libelle}` : ''}
          </span>
        </>
      ),
    },
    {
      cle: 'reference', titre: 'Référence',
      rendu: (l) => <Link to={l.kind === 'visa' ? `/visas/${l.id}` : `/reservations/${l.id}`} className="whitespace-nowrap font-medium text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">{l.reference}</Link>,
    },
    { cle: 'date', titre: 'Date', rendu: (l) => <span className="whitespace-nowrap">{jour(l.date)}</span> },
    { cle: 'prix', titre: 'Prix du client', align: 'right', mobile: 'droite', rendu: (l) => <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(l.prix)}</span> },
    { cle: 'achat', titre: "Prix d'achat", align: 'right', largeur: 300, rendu: (l) => <SaisieAchat key={`${l.kind}-${l.id}`} l={l} onParPassager={() => setModale(l)} /> },
  ]

  const vide = !q.isLoading && (d?.data.length ?? 0) === 0
  return (
    <>
      {q.isError ? <LoadError what="les prix d'achat à compléter" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Ventes sans prix d'achat" n={q.isLoading ? undefined : d?.total ?? 0}>
          <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">
            Tant qu'il manque, le bénéfice de la vente est compté à zéro. Le prix payé par le client ne change pas{d?.data.some((l) => l.tva_taux > 0) ? ' ; sur sa facture, seule la TVA est recalculée.' : ', sa facture non plus.'}
          </p>
          <BarreListe nbFiltres={mois ? 1 : 0} libelleFiltres="Période" onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
            recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Client ou référence" />}
            filtres={<>
              {annees.length > 1 && (
                <ChampChoix label="Année" value={String(annee)} largeur={120} onChange={(e) => { setAnnee(e.target.value); setMois(''); setPage(1) }}>
                  {annees.map((a) => <option key={a} value={a}>{a}</option>)}
                </ChampChoix>
              )}
              <ChampChoix label="Mois" value={mois} onChange={(e) => { setMois(e.target.value); setPage(1) }}>
                <option value="">Toute l'année</option>
                {listeMoisAnnee.map((m) => <option key={m} value={m}>{NomMois(m)}</option>)}
              </ChampChoix>
            </>} />
          {vide ? (r.search ? (
            <VideListe Icone={Search} titre="Aucune vente ne correspond." texte="Essayez un autre mot."
              actions={<BoutonListe onClick={() => { r.effacer(); setPage(1) }}>Effacer la recherche</BoutonListe>} />
          ) : (
            <VideListe Icone={CheckCircle2} titre="Rien à compléter." texte={(d?.mois_clos ?? 0) > 0 ? 'Aucune vente à compléter dans les mois encore ouverts.' : `Toutes les ventes ${mois ? `de ${nomMois(mois)}`.replace(/^de ([aeiouyàâéèêîôû])/i, "d'$1") : `de ${annee}`} ont leur prix d'achat.`} />
          )) : (
            <Tableau label="Ventes sans prix d'achat" colonnes={colonnes} lignes={d?.data ?? []} cleLigne={(l) => `${l.kind}-${l.id}`}
              chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData} />
          )}
          {(d?.mois_clos ?? 0) > 0 && (
            <p className="px-1 pt-3 text-[13px] text-gray-500 dark:text-gray-400">
              {pluriel(d!.mois_clos, 'autre vente').replace('autre ventes', 'autres ventes')} sans prix d'achat dans des mois clôturés : il faut rouvrir le mois pour les compléter.
            </p>
          )}
          <PiedListe page={d?.current_page ?? page} lastPage={d?.last_page ?? 1} total={d?.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
        </CarteListe>
      )}
      <PrixAchatModal vente={modale} onClose={() => setModale(null)} />
    </>
  )
}
