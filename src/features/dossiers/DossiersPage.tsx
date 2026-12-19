// src/features/dossiers/DossiersPage.tsx
// Les dossiers clients : la liste, les regroupements proposés (achats d'un même client
// le même jour) et la création d'un dossier.
import React, { useState } from 'react'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { Check, FolderOpen, Merge, Plus, X } from '../../ui/icons'
import { Champ, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged } from '../../lib/helpers'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { Modal } from '../../ui/Modal'
import { BarreListe, BoutonListe, CarteListe, dateCourte, Echeance, EnteteListe, OngletsListe, PiedListe, texteReste, textePaye, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { useToast } from '../../ui/Toasts'
import { ClientPicker, type ClientSel } from '../visas/ClientPicker'
import { errorMessage } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { dateFr, pluriel, SkeletonListe } from '../voyages/voyageShared'
import { contenuTexte, dk, ElementLigne, IconeElement, nomClient, nomDossier, useRafraichirDossiers, type DossierDetail, type DossierResume, type Suggestion } from './dossierShared'
import { toastErreur } from '../../lib/erreurs'

const PER_PAGE = 20
/** Un regroupement proposé, dans le panneau de la liste. */
const encadre = 'rounded-xl border border-black/[0.07] dark:border-white/10'

/* ── Nouveau dossier ─────────────────────────────────────────────────────── */
function NouveauDossier({ onDone }: { onDone: (d: DossierDetail) => void }) {
  const [client, setClient] = useState<ClientSel | null>(null)
  const [titre, setTitre] = useState('')
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: async () => (await api.post('/dossiers', { client_id: client!.id, titre: titre.trim() || null })).data as DossierDetail,
    onSuccess: onDone,
    onError: (e) => setErreur(errorMessage(e, "Le dossier n'a pas pu être créé.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!client) setErreur('Choisissez le client du dossier.'); else m.mutate() }}>
      <div className="space-y-4">
        <ClientPicker value={client} newClient={null} onSelect={(c) => { setClient(c); setErreur('') }} onNewClient={() => {}} sansCreation autoFocus label="Client *" />
        <Champ label="Nom du dossier" Icone={FolderOpen} maxLength={150} placeholder="Par exemple « Famille Diop, Paris août »" value={titre} onChange={setTitre}
          aide="Vous ajouterez ensuite ses réservations, visas et inscriptions. Leurs factures ne changent pas." />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire enCours={m.isPending} IconeAction={Plus} libelle="Créer le dossier" />
    </form>
  )
}

/* ── Regroupements proposés ──────────────────────────────────────────────── */
function Propositions({ onOuvrir }: { onOuvrir: (id: number) => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirDossiers()
  const q = useQuery({ queryKey: dk.suggestions, queryFn: async () => (await api.get('/dossiers/suggestions')).data as { total: number; groupes: Suggestion[] } })
  const regrouper = useMutation({
    mutationFn: async (g: Suggestion) => (await api.post('/dossiers', { client_id: g.client!.id, elements: g.elements.map((e) => ({ type: e.type, id: e.id })) })).data as DossierDetail,
    onSuccess: (d) => { rafraichir(); toast.push({ title: `Dossier créé : ${nomDossier(d)}`, tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("Les achats n'ont pas pu être regroupés", e)),
  })
  const ignorer = useMutation({
    mutationFn: async (cle: string) => api.post('/dossiers/suggestions/ignorer', { cle }),
    onSuccess: () => rafraichir(),
    onError: (e) => toast.push(toastErreur("Votre choix n'a pas pu être enregistré", e)),
  })
  const occupe = regrouper.isPending || ignorer.isPending

  if (q.isError) return <LoadError what="les regroupements proposés" erreur={q.error} onRetry={() => q.refetch()} />
  if (q.isLoading) return <SkeletonListe rows={3} />
  const groupes = q.data?.groupes ?? []
  const lienCree = regrouper.data && (
    <button type="button" className="font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline" onClick={() => onOuvrir(regrouper.data!.id)}>
      Ouvrir le dossier {nomDossier(regrouper.data)}
    </button>
  )
  if (groupes.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-gray-600 dark:text-gray-300">
        Plus aucun regroupement à proposer.
        {lienCree && <div className="mt-2">{lienCree}</div>}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600 dark:text-gray-300">
        Achats d'un même client faits le même jour, souvent pour un seul voyage. Rien n'est regroupé sans vous ; les factures ne changent pas.
        {(q.data?.total ?? 0) > groupes.length && ` Les ${groupes.length} plus récents sont affichés.`}
      </p>
      {groupes.map((g) => (
        <section key={g.cle} className={cx(encadre, 'overflow-hidden')}>
          <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{nomClient(g.client)}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">Le {dateFr(g.jour)}, {pluriel(g.elements.length, 'achat')}, {money(g.montant)}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="small" startIcon={<X size={16} />} disabled={occupe} onClick={() => ignorer.mutate(g.cle)} sx={{ color: 'text.secondary' }}>Ignorer</Button>
              <Button size="small" variant="contained" disabled={occupe} onClick={() => regrouper.mutate(g)}
                startIcon={regrouper.isPending && regrouper.variables?.cle === g.cle ? <CircularProgress size={14} color="inherit" /> : <Check size={16} />}>Regrouper</Button>
            </div>
          </div>
          <ul className="mt-1 divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {g.elements.map((e) => <li key={e.type + e.id}><ElementLigne e={e} /></li>)}
          </ul>
        </section>
      ))}
      {lienCree && <p className="text-sm">{lienCree}</p>}
    </div>
  )
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function DossiersPage() {
  const navigate = useNavigate()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const [vue, setVue] = useUrlState('vue', '')
  const r = useRecherche(setPage)
  const [nouveau, setNouveau] = useState(false)

  const q = useQuery({
    queryKey: [...dk.tous, 'liste', r.search, page, parPage],
    queryFn: async () => (await api.get('/dossiers', { params: { search: r.search || undefined, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const p = normalizePaged(q.data)
  const rows = p.items as DossierResume[]
  const nbPropositions = Number(q.data?.suggestions ?? 0)
  const propositions = vue === 'propositions'

  const onglets: Onglet[] = [
    { cle: 'dossiers', label: 'Dossiers', n: p.total ?? 0, actif: !propositions, onClick: () => setVue('') },
    ...(nbPropositions > 0 || propositions ? [{ cle: 'propositions', label: <><Merge size={14} /> À regrouper</>, n: nbPropositions, actif: propositions, onClick: () => setVue(propositions ? '' : 'propositions') }] : []),
  ]

  const colonnes: Colonne<DossierResume>[] = [
    {
      cle: 'dossier', titre: 'Dossier', align: 'left', mobile: 'titre',
      rendu: (d) => (
        <>
          <span className="block max-w-[max(20rem,22vw)] truncate font-semibold text-gray-900 dark:text-gray-100">{nomDossier(d)}</span>
          <span className="block max-w-[max(20rem,22vw)] truncate text-xs text-gray-500 dark:text-gray-400">{nomClient(d.client)}, {d.reference}</span>
        </>
      ),
    },
    {
      cle: 'contenu', titre: 'Contenu',
      rendu: (d) => (
        <span className="inline-flex max-w-[22rem] items-center gap-1.5 align-middle">
          <span className="flex shrink-0 -space-x-1" aria-hidden="true">{Object.keys(d.contenu).slice(0, 4).map((k) => <span key={k} className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#052468]/[0.07] text-[var(--ut-navy)] dark:border-panel dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]"><IconeElement sousType={k} size={12} /></span>)}</span>
          <span className="truncate">{Object.keys(d.contenu).length ? contenuTexte(d.contenu) : 'Vide'}</span>
        </span>
      ),
    },
    {
      cle: 'depart', titre: 'Premier départ',
      rendu: (d) => d.totaux.premier_depart
        ? <><span className="block whitespace-nowrap text-gray-800 dark:text-gray-200">{dateCourte(d.totaux.premier_depart)}</span><Echeance iso={d.totaux.premier_depart} /></>
        : <span className="text-gray-500">—</span>,
    },
    {
      cle: 'montant', titre: 'Montant', mobile: 'droite',
      rendu: (d) => (
        <>
          <span className="block whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(d.totaux.facture > 0 ? d.totaux.facture : d.totaux.sans_facture.montant)}</span>
          {d.totaux.facture > 0 && (
            <span className={cx('block whitespace-nowrap text-xs tabular-nums', d.totaux.reste > 0.5 ? texteReste : textePaye)}>
              {d.totaux.reste > 0.5 ? `Reste ${money(d.totaux.reste)}` : 'Payé'}
            </span>
          )}
          {d.totaux.sans_facture.nombre > 0 && (
            <span className="block whitespace-nowrap text-xs tabular-nums text-amber-700 dark:text-amber-300">
              {d.totaux.facture > 0 ? `+ ${money(d.totaux.sans_facture.montant)} sans facture` : 'Sans facture'}
            </span>
          )}
        </>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <EnteteListe Icone={FolderOpen} titre="Dossiers" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Dossiers' }]}
        resume="Les achats d'un client pour un même voyage, réunis au même endroit" />

      <CarteListe titre="Liste des dossiers" n={q.isLoading ? undefined : p.total ?? 0}
        actions={<BoutonListe principal Icone={Plus} onClick={() => setNouveau(true)}>Nouveau dossier</BoutonListe>}>
        <OngletsListe label="Affichage" onglets={onglets} />
        {propositions ? <div className="pt-4"><Propositions onOuvrir={(id) => navigate(`/dossiers/${id}`)} /></div> : (
          <>
            <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Client, nom du dossier, référence" />} />
            {q.isError ? <LoadError what="les dossiers" erreur={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && rows.length === 0 ? (
              r.search ? (
                <VideListe Icone={FolderOpen} titre="Aucun dossier ne correspond." texte="Essayez le nom du client ou la référence."
                  actions={<BoutonListe onClick={r.effacer}>Effacer la recherche</BoutonListe>} />
              ) : (
                <VideListe Icone={FolderOpen} titre="Aucun dossier pour le moment." texte="Un dossier regroupe les billets, l'hôtel, le visa ou le voyage d'un même client."
                  actions={nbPropositions > 0
                    ? <BoutonListe Icone={Merge} onClick={() => setVue('propositions')}>{nbPropositions > 1 ? `Voir les ${nbPropositions} regroupements proposés` : 'Voir le regroupement proposé'}</BoutonListe>
                    : <BoutonListe principal Icone={Plus} onClick={() => setNouveau(true)}>Nouveau dossier</BoutonListe>} />
              )
            ) : (
              <Tableau label="Dossiers" colonnes={colonnes} lignes={rows} cleLigne={(d) => d.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(d) => navigate(`/dossiers/${d.id}`)} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>
        )}
      </CarteListe>

      <Modal open={nouveau} onClose={() => setNouveau(false)} title="Nouveau dossier" widthClass="max-w-lg">
        {nouveau && <NouveauDossier onDone={(d) => { setNouveau(false); navigate(`/dossiers/${d.id}`) }} />}
      </Modal>
    </div>
  )
}
