// src/features/depenses/DepensesPage.tsx
// Dépenses de l'agence : achats des réservations (automatiques), achats ailleurs, frais de fonctionnement.
import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, keepPreviousData } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Info, ExternalLink, TrendingDown, ReceiptText, Truck, Hash, Wallet, StickyNote } from '../../ui/icons'
import { Champ, ChampListe, ChampMontant, ErreurFormulaire, GrilleChamps, Pastilles, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money, normalizeList, normalizePaged } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ChampVente, type VenteLiee } from './ChampVente'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, DateFiltre, EnteteListe, Etat, OngletsListe, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { errorMessage } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { auj, pluriel } from '../voyages/voyageShared'
import { jour, useRafraichirArgent } from '../factures/factureShared'
import { CATEGORIES, CATEGORIES_SAISIE, MODES_DEPENSE, categorieDe, estAutomatique, modeDepense, type Depense, type DepenseCategorie } from './depenseShared'
import { LigneCreateur } from '../../ui/Createur'
import { toastErreur } from '../../lib/erreurs'

const PER_PAGE = 20

/** Saisir ou corriger une dépense. Le prix d'achat d'une réservation ne se règle que côté paiement. */
function DepenseForm({ depense, onDone, onCancel }: { depense: Depense | null; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const auto = estAutomatique(depense)
  const [categorie, setCategorie] = useState<DepenseCategorie>(depense?.categorie ?? 'bureau')
  const [libelle, setLibelle] = useState(depense?.libelle ?? '')
  const [montant, setMontant] = useState<number | null>(depense ? Number(depense.montant) : null)
  const [date, setDate] = useState((depense?.date_depense ?? auj()).slice(0, 10))
  const [fournisseur, setFournisseur] = useState(depense?.fournisseur_nom ?? '')
  const [reference, setReference] = useState(depense?.reference ?? '')
  const [statut, setStatut] = useState<Depense['statut']>(depense?.statut ?? 'paye')
  const [mode, setMode] = useState(depense?.mode_paiement ?? '')
  const [notes, setNotes] = useState(depense?.notes ?? '')
  const [essai, setEssai] = useState(false)
  const [erreur, setErreur] = useState('')

  const fournisseurs = useQuery({
    queryKey: ['fournisseurs', 'noms'],
    queryFn: async () => normalizeList((await api.get('/fournisseurs', { params: { per_page: 200 } })).data).map((f: any) => String(f.nom ?? '')).filter(Boolean),
    staleTime: 60_000,
    enabled: !auto,
  })

  const externe = categorie === 'billet_externe' || categorie === 'hotel_externe'
  // Un achat fait ailleurs se relie à la vente : il devient son coût
  const [vente, setVente] = useState<VenteLiee | null>(depense?.reservation ?? null)
  const avecVente = externe || !!depense?.reservation_id
  const e: Record<string, string> = {}
  if (!auto) {
    if (!libelle.trim()) e.libelle = 'Indiquez ce qui a été payé.'
    if (montant === null || montant < 0) e.montant = 'Indiquez le montant.'
    if (externe && !fournisseur.trim()) e.fournisseur = 'Indiquez chez qui il a été acheté.'
    if (categorie === 'billet_externe' && !reference.trim()) e.reference = 'Indiquez le numéro du billet ou de la facture.'
    if (categorie === 'salaires' && !notes.trim()) e.notes = "Indiquez l'employé et le mois."
  }
  if (!date) e.date = 'Date requise.'

  const m = useMutation({
    mutationFn: async () => {
      const corps = auto
        ? { statut, mode_paiement: mode || null, date_depense: date, notes: notes.trim() || null }
        : { categorie, libelle: libelle.trim(), montant, date_depense: date, fournisseur_nom: fournisseur.trim() || null, reference: reference.trim() || null, statut, mode_paiement: mode || null, notes: notes.trim() || null, reservation_id: avecVente ? vente?.id ?? null : null }
      return depense ? api.put(`/depenses/${depense.id}`, corps) : api.post('/depenses', corps)
    },
    onSuccess: () => { rafraichir(); toast.push({ title: depense ? 'Dépense enregistrée' : 'Dépense ajoutée', tone: 'success' }); onDone() },
    onError: (x) => setErreur(errorMessage(x, "La dépense n'a pas pu être enregistrée.")),
  })

  return (
    <form noValidate onSubmit={(ev) => { ev.preventDefault(); setEssai(true); if (Object.keys(e).length || m.isPending) return; setErreur(''); m.mutate() }}>
      <div className="space-y-4">
        {auto ? (
          <div className="rounded-xl bg-[#052468]/[0.04] dark:bg-white/[0.05] px-3 py-2.5 text-sm">
            <p className="font-semibold text-gray-900 dark:text-gray-100">{depense!.libelle} : {money(depense!.montant)}</p>
            <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-300 flex gap-1.5"><Info size={13} className="shrink-0 mt-0.5" />
              {depense!.source === 'tva' ? (
                <span>TVA facturée au client{depense!.reservation ? <> pour <Link to={`/reservations/${depense!.reservation.id}`} className="font-semibold hover:underline">{depense!.reservation.reference}</Link></>
                  : depense!.demande_visa_id ? <> pour <Link to={`/visas/${depense!.demande_visa_id}`} className="font-semibold hover:underline">{depense!.reference ?? 'la demande de visa'}</Link></> : ''}, à reverser à l'État : le montant suit la vente. Une fois la TVA déclarée, passez-la « Payée ».</span>
              ) : (
                <span>Prix d'achat de la réservation{depense!.reservation ? <> <Link to={`/reservations/${depense!.reservation.id}`} className="font-semibold hover:underline">{depense!.reservation.reference}</Link></> : ''} : le montant se corrige sur la réservation. Ici, notez seulement le règlement au fournisseur.</span>
              )}
            </p>
          </div>
        ) : (
          <>
            <Pastilles label="Catégorie" options={CATEGORIES_SAISIE.map((c) => ({ value: c, label: CATEGORIES[c].label }))} value={categorie} onChange={setCategorie} />
            <GrilleChamps>
              <Champ className="sm:col-span-2" label="Ce qui a été payé" requis Icone={ReceiptText} maxLength={190} autoFocus={!depense}
                placeholder={categorie === 'salaires' ? 'ex : Salaire de novembre' : categorie === 'billet_externe' ? 'ex : Billet Dakar - Paris' : 'ex : Loyer du bureau'}
                value={libelle} onChange={setLibelle} erreur={essai && e.libelle} />
              <ChampMontant label="Montant" requis value={montant} onChange={setMontant} erreur={essai && e.montant} />
              <Champ label="Date" type="date" value={date} onChange={setDate} erreur={essai && e.date} />
              <Champ label="Fournisseur" requis={externe} Icone={Truck} maxLength={190} placeholder={externe ? 'ex : Agence partenaire' : 'Facultatif'}
                suggestions={fournisseurs.data ?? []} value={fournisseur} onChange={setFournisseur} erreur={essai && e.fournisseur} />
              <Champ label="Référence" requis={categorie === 'billet_externe'} Icone={Hash} maxLength={190} placeholder="N° de billet, de facture…"
                value={reference} onChange={setReference} erreur={essai && e.reference} />
              {avecVente && <ChampVente className="sm:col-span-2" value={vente} onChange={setVente} />}
            </GrilleChamps>
          </>
        )}
        <GrilleChamps>
          <Pastilles label="Règlement" options={[{ value: 'paye', label: 'Payée' }, { value: 'en_attente', label: 'À régler' }]} value={statut} onChange={setStatut} />
          <ChampListe label="Payée en" Icone={Wallet} vide="Non précisé" options={MODES_DEPENSE} value={mode} onChange={setMode} />
          {auto && <Champ label="Date" type="date" value={date} onChange={setDate} />}
          <Champ className="sm:col-span-2" label={categorie === 'salaires' && !auto ? 'Employé et mois' : 'Note'} requis={categorie === 'salaires' && !auto}
            Icone={StickyNote} lignes={2} value={notes} onChange={setNotes} erreur={essai && e.notes} />
        </GrilleChamps>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} />
    </form>
  )
}

export default function DepensesPage() {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const r = useRecherche(setPage)
  const [categorie, setCategorie] = useUrlState('categorie', '')
  const [statut, setStatut] = useUrlState('statut', '')
  const [du, setDu] = useUrlState('du', '')
  const [au, setAu] = useUrlState('au', '')
  const [form, setForm] = useState<{ depense: Depense | null } | null>(null)
  const [supprimer, setSupprimer] = useState<Depense | null>(null)

  const filtres = { q: r.search || undefined, categorie: categorie || undefined, statut: statut || undefined, date_from: du || undefined, date_to: au || undefined }
  const q = useQuery({
    queryKey: ['depenses', { page, parPage, ...filtres }],
    queryFn: async () => (await api.get('/depenses', { params: { ...filtres, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = (p.items ?? []) as Depense[]
  const t = (q.data?.totaux ?? { nombre: 0, total: 0, a_regler: 0 }) as { nombre: number; total: number; a_regler: number }
  const parCategorie = (q.data?.categories ?? {}) as Record<string, number>
  const actif = !!(r.search || categorie || statut || du || au)

  const mSupprimer = useMutation({
    mutationFn: (id: number) => api.delete(`/depenses/${id}`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Dépense supprimée', tone: 'success' }) },
    onError: (x) => toast.push(toastErreur("La dépense n'a pas pu être supprimée", x)),
  })

  const nbFiltres = (categorie ? 1 : 0) + (du ? 1 : 0) + (au ? 1 : 0)
  const vierge = !q.isLoading && !actif && rows.length === 0
  const onglets: Onglet[] = ([['', 'Toutes'], ['en_attente', 'À régler'], ['paye', 'Payées']] as const)
    .map(([v, l]) => ({ cle: v || 'toutes', label: l, actif: statut === v, onClick: () => { setStatut(v); setPage(1) } }))
  const categoriesVues = (Object.keys(CATEGORIES) as DepenseCategorie[]).filter((c) => parCategorie[c] || categorie === c)

  const colonnes: Colonne<Depense>[] = [
    {
      cle: 'depense', titre: 'Dépense', align: 'left', mobile: 'titre',
      rendu: (d) => {
        const c = categorieDe(d.categorie)
        const lien = d.reservation ? { to: `/reservations/${d.reservation.id}`, l: d.reservation.reference ?? 'Réservation' } : d.depart?.voyage ? { to: `/departs/${d.depart.id}`, l: d.depart.voyage.nom ?? 'Départ' } : null
        return (
          <span className="flex min-w-0 items-center gap-3">
            <span className={cx('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full', c.teinte)} title={c.label}><c.Icone size={16} /></span>
            <span className="min-w-0">
              <span className="block max-w-[max(20rem,22vw)] truncate font-semibold text-gray-900 dark:text-gray-100" title={d.libelle}>{d.libelle}</span>
              <span className="block max-w-[max(20rem,22vw)] truncate text-xs text-gray-500 dark:text-gray-400">
                {c.label}{lien && <>, <Link to={lien.to} className="inline-flex items-center gap-0.5 hover:underline">{lien.l}<ExternalLink size={11} /></Link></>}
              </span>
            </span>
          </span>
        )
      },
    },
    { cle: 'date', titre: 'Date', rendu: (d) => <span className="whitespace-nowrap">{jour(d.date_depense)}</span> },
    { cle: 'fournisseur', titre: 'Fournisseur', rendu: (d) => d.fournisseur_nom ? <span className="inline-block max-w-[max(12rem,13vw)] truncate align-middle">{d.fournisseur_nom}</span> : <span className="text-gray-500">—</span> },
    {
      cle: 'montant', titre: 'Montant', mobile: 'droite',
      rendu: (d) => (
        <>
          <span className="block whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(d.montant)}</span>
          {d.statut === 'en_attente'
            ? <Etat ton="ambre" className="mt-1 text-xs">À régler</Etat>
            : <span className="block text-xs text-gray-500 dark:text-gray-400">{modeDepense(d.mode_paiement) || 'Payée'}</span>}
        </>
      ),
    },
  ]
  const actionsLigne = (d: Depense) => (
    <ActionsMenu label={`Actions pour ${d.libelle}`} items={[
      { label: estAutomatique(d) ? 'Noter le règlement' : 'Modifier', icon: <Pencil size={15} />, onClick: () => setForm({ depense: d }) },
      ...(!estAutomatique(d) ? [{ label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setSupprimer(d), disabled: mSupprimer.isPending }] : []),
    ]} />
  )

  return (
    <div className="space-y-4">
      <EnteteListe Icone={TrendingDown} titre="Dépenses" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Dépenses' }]}
        resume={q.isLoading ? 'Chargement' : <>
          {pluriel(t.nombre, 'dépense')}, <strong className="font-semibold text-gray-800 dark:text-gray-100">{money(t.total)}</strong>
          {t.a_regler > 0 && <>, <span className="font-semibold text-[var(--ut-orange-texte)]">{money(t.a_regler)} à régler</span></>}
        </>} />

      {q.isError ? <LoadError what="les dépenses" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des dépenses" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<BoutonListe principal Icone={Plus} onClick={() => setForm({ depense: null })}>Nouvelle dépense</BoutonListe>}>
          {vierge ? (
            <VideListe Icone={TrendingDown} titre="Aucune dépense pour le moment." texte="Le prix d'achat des billets et assurances s'ajoute tout seul. Notez ici le loyer, les salaires et les autres frais."
              actions={<BoutonListe principal Icone={Plus} onClick={() => setForm({ depense: null })}>Nouvelle dépense</BoutonListe>} />
          ) : <>
            <OngletsListe label="Règlement" onglets={onglets} />
            <BarreListe nbFiltres={nbFiltres} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Libellé, fournisseur ou référence" />}
              filtres={<>
                <ChampChoix label="Catégorie" value={categorie} onChange={(x) => { setCategorie(x.target.value); setPage(1) }}>
                  <option value="">Toutes les catégories</option>
                  {categoriesVues.map((c) => <option key={c} value={c}>{CATEGORIES[c].label} ({parCategorie[c] ?? 0})</option>)}
                </ChampChoix>
                <DateFiltre label="Du" value={du} max={au || undefined} onChange={(v) => { setDu(v); setPage(1) }} />
                <DateFiltre label="Au" value={au} min={du || undefined} onChange={(v) => { setAu(v); setPage(1) }} />
              </>} />
            {!q.isLoading && rows.length === 0 ? (
              <VideListe Icone={TrendingDown} titre="Aucune dépense ne correspond." texte="Essayez un autre mot, ou retirez des filtres."
                actions={<BoutonListe onClick={() => { r.effacer(); setCategorie(''); setStatut(''); setDu(''); setAu(''); setPage(1) }}>Effacer les filtres</BoutonListe>} />
            ) : (
              <Tableau label="Dépenses" colonnes={colonnes} lignes={rows} cleLigne={(d) => d.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(d) => setForm({ depense: d })} actions={actionsLigne} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>}
        </CarteListe>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.depense ? (estAutomatique(form.depense) ? (form.depense.source === 'tva' ? 'Déclaration de la TVA' : "Règlement de l'achat") : 'Modifier la dépense') : 'Nouvelle dépense'} widthClass="max-w-xl">
        {form?.depense?.createur && <div className="mb-4"><LigneCreateur createur={form.depense.createur} le={form.depense.created_at} verbe="Ajoutée" /></div>}
        {form && <DepenseForm key={form.depense?.id ?? 'nouvelle'} depense={form.depense} onDone={() => setForm(null)} onCancel={() => setForm(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!supprimer}
        title="Supprimer cette dépense ?"
        message={supprimer ? `${supprimer.libelle} : ${money(supprimer.montant)}.` : ''}
        onCancel={() => setSupprimer(null)}
        onConfirm={() => { const id = supprimer?.id; setSupprimer(null); if (id) mSupprimer.mutate(id) }}
      />
    </div>
  )
}
