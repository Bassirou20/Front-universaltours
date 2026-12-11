// src/features/avoirs/AvoirsPage.tsx
// Avoirs clients : l'argent qu'un client a d'avance chez l'agence (dépôts, reste d'une
// annulation), utilisé pour payer une facture ou rendu au client.
import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, keepPreviousData } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import {
  Wallet, Plus, Eye, FileDown, MessageCircle, ArrowDownToLine, ArrowUpFromLine, Undo2, History, FileText, Pencil, Trash2,
  Loader2, Check, ArrowRight, Hash, StickyNote,
} from '../../ui/icons'
import { Champ, ChampMontant, ErreurFormulaire, GrilleChamps, PiedFenetre, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money, normalizeList, normalizePaged, fetchAllPaged } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { BarreListe, BoutonListe, CarteListe, ChiffresListe, EnteteListe, JetonFiltre, OngletsListe, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { useRole } from '../../hooks/useRole'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { ClientPicker, type ClientSel } from '../visas/ClientPicker'
import { errorMessage, fullName } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { auj, pluriel, SkeletonListe, useAvoirClient } from '../voyages/voyageShared'
import { EncaisserForm, jour, useRafraichirArgent, type FactureLigne } from '../factures/factureShared'
import { AvoirDetailModal, AvoirEditModal, RemboursementModal, envoyerWhatsApp, estRemboursement, ouvrirRecu, type AvoirLigne } from './AvoirActions'
import { LogoExcel } from '../../ui/Logos'

const PER_PAGE = 15
type Client = NonNullable<AvoirLigne['client']>
const versSel = (c?: Client | null): ClientSel | null => (c ? { id: c.id, label: fullName(c) || c.email || `Client #${c.id}`, telephone: c.telephone } : null)

/** Ce que le mouvement représente, en mots simples. */
function nature(a: AvoirLigne) {
  if (a.type === 'depot') return { label: 'Dépôt', teinte: 'text-emerald-700 dark:text-emerald-300', signe: '+' }
  if (estRemboursement(a)) return { label: 'Rendu au client', teinte: 'text-amber-700 dark:text-amber-300', signe: '−' }
  return { label: a.facture?.numero ? `Facture ${a.facture.numero}` : 'Utilisé', teinte: 'text-gray-800 dark:text-gray-100', signe: '−' }
}

/** Nouveau dépôt : argent reçu d'avance, ajouté au solde du client. */
function DepotForm({ client: initial, onDone, onCancel }: { client: ClientSel | null; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [client, setClient] = useState<ClientSel | null>(initial)
  const [montant, setMontant] = useState<number | null>(null)
  const [date, setDate] = useState(auj())
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [erreur, setErreur] = useState('')
  const avoirClient = useAvoirClient(client?.id)
  const solde = avoirClient.solde
  const m = useMutation({
    mutationFn: () => api.post('/avoirs', { client_id: client!.id, type: 'depot', montant, date_avoir: date || null, reference: reference.trim() || null, notes: notes.trim() || null }),
    onSuccess: () => { rafraichir(); toast.push({ title: `Dépôt de ${money(montant)} enregistré`, tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "Le dépôt n'a pas pu être enregistré.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (client && montant && !m.isPending) { setErreur(''); m.mutate() } }}>
      <div className="space-y-4">
        <div>
          <ClientPicker value={client} newClient={null} onSelect={setClient} onNewClient={() => {}} sansCreation autoFocus={!initial} label="Client *" />
          {client && !avoirClient.chargement && <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Solde actuel : <strong className="text-gray-800 dark:text-gray-100">{money(solde)}</strong>{montant ? <>, après ce dépôt : <strong className="text-emerald-700 dark:text-emerald-300">{money(solde + montant)}</strong></> : null}</p>}
        </div>
        <GrilleChamps>
          <ChampMontant label="Montant reçu" requis value={montant} onChange={setMontant} autoFocus={!!initial} />
          <Champ label="Reçu le" type="date" max={auj()} value={date} onChange={setDate} />
          <Champ label="Référence" Icone={Hash} maxLength={100} placeholder="Facultatif" value={reference} onChange={setReference} />
          <Champ label="Note" Icone={StickyNote} maxLength={1000} placeholder="Par exemple : avance pour la Oumrah" value={notes} onChange={setNotes} />
        </GrilleChamps>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} desactive={!client || !montant} IconeAction={Check}
        libelle={montant ? `Enregistrer ${money(montant)}` : 'Enregistrer'} />
    </form>
  )
}

/** Utiliser le solde : choisir la facture du client à payer, puis l'encaisser « par avoir ». */
function UtiliserForm({ client: initial, onDone, onCancel, onRembourser }: { client: ClientSel | null; onDone: () => void; onCancel: () => void; onRembourser: (c: ClientSel, solde: number) => void }) {
  const [client, setClient] = useState<ClientSel | null>(initial)
  const [facture, setFacture] = useState<FactureLigne | null>(null)
  const avoirClient = useAvoirClient(client?.id)
  const solde = avoirClient.solde
  const q = useQuery({
    queryKey: ['factures', 'a-regler-client', client?.id],
    queryFn: async () => normalizeList((await api.get('/factures', { params: { client_id: client!.id, etat: 'a_regler', per_page: 30 } })).data) as FactureLigne[],
    enabled: !!client,
  })
  if (facture) {
    return <EncaisserForm facture={facture} modeInitial="avoir" onDone={onDone} onCancel={() => setFacture(null)} />
  }
  const factures = (q.data ?? []).filter((f) => Number(f.reste) > 0.5)
  return (
    <div className="space-y-3">
      <ClientPicker value={client} newClient={null} onSelect={(c) => { setClient(c); setFacture(null) }} onNewClient={() => {}} sansCreation autoFocus={!initial} label="Client *" />
      {client && (
        <>
          <p className="text-sm text-gray-600 dark:text-gray-300">Avoir disponible : {avoirClient.chargement ? 'recherche en cours…' : <strong className={solde > 0 ? 'text-emerald-700 dark:text-emerald-300' : ''}>{money(solde)}</strong>}</p>
          {avoirClient.chargement ? <SkeletonListe rows={2} /> : solde <= 0 ? <p className="text-sm text-gray-500 dark:text-gray-400">Ce client n'a pas d'avoir à utiliser.</p> : (
            <div>
              <p className="label">Facture à payer avec l'avoir</p>
              {q.isLoading ? <SkeletonListe rows={2} /> : factures.length ? (
                <ul className="divide-y divide-[#052468]/[0.07] overflow-hidden rounded-xl border border-[#052468]/[0.12] dark:divide-white/[0.06] dark:border-white/[0.1]">
                  {factures.map((f) => (
                    <li key={f.id}>
                      <button type="button" onClick={() => setFacture(f)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#052468]/[0.04] focus-visible:bg-[#052468]/[0.06] dark:hover:bg-white/[0.04]">
                        <span className="min-w-0"><span className="block text-sm font-semibold">{f.numero}</span><span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{f.dossier?.libelle ?? ''}</span></span>
                        <span className="shrink-0 text-sm tabular-nums">Reste <strong className="text-[var(--ut-orange-texte)]">{money(f.reste)}</strong> <ArrowRight size={13} className="inline" /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400">Aucune facture à régler pour ce client. L'avoir reste disponible pour une prochaine réservation, ou peut lui être rendu.</p>
              )}
            </div>
          )}
        </>
      )}
      <PiedFenetre>
        {client && solde > 0 && <Button variant="outlined" startIcon={<Undo2 size={18} />} sx={{ minHeight: 40 }} onClick={() => onRembourser(client, solde)}>Rendre au client</Button>}
        <Button variant="outlined" sx={{ minHeight: 40 }} onClick={onCancel}>Fermer</Button>
      </PiedFenetre>
    </div>
  )
}

export default function AvoirsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const { isAdmin } = useRole()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const r = useRecherche(setPage)
  const [type, setType] = useUrlState<'' | 'depot' | 'utilisation'>('type', '')
  const [clientId, setClientId] = useUrlState('client_id', '')
  const [clientLabel, setClientLabel] = useUrlState('client_label', '')

  const [modale, setModale] = useState<{ quoi: 'depot' | 'utiliser'; client: ClientSel | null } | null>(null)
  const [detail, setDetail] = useState<number | null>(null)
  const [corriger, setCorriger] = useState<AvoirLigne | null>(null)
  const [rendre, setRendre] = useState<{ client: Client; solde: number } | null>(null)
  const [supprimer, setSupprimer] = useState<AvoirLigne | null>(null)
  const [exporting, setExporting] = useState(false)

  const filtres = { search: r.search || undefined, type: type || undefined, client_id: clientId || undefined }
  const q = useQuery({
    queryKey: ['avoirs', 'liste', { page, parPage, ...filtres }],
    queryFn: async () => (await api.get('/avoirs', { params: { ...filtres, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const stats = useQuery({
    queryKey: ['avoirs', 'stats'],
    queryFn: async () => (await api.get('/avoirs/stats')).data as { total_depots: number; total_utilisations: number; solde_global: number; nb_clients: number },
    staleTime: 30_000,
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = (p.items ?? []) as AvoirLigne[]
  const actif = !!(r.search || type || clientId)

  const mSupprimer = useMutation({
    mutationFn: (id: number) => api.delete(`/avoirs/${id}`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Mouvement supprimé', tone: 'success' }) },
    onError: (e) => toast.push({ title: errorMessage(e, 'Suppression impossible.'), tone: 'error' }),
  })

  const err = (m: string) => toast.push({ title: m, tone: 'error' })
  const historique = (a: AvoirLigne) => { setClientId(String(a.client_id)); setClientLabel(fullName(a.client) || ''); setPage(1) }
  const ouvrirRendre = async (a: AvoirLigne) => {
    if (!a.client) return
    try {
      const solde = Number((await api.get(`/clients/${a.client_id}/solde-avoir`)).data?.solde ?? 0)
      if (solde <= 0) return toast.push({ title: `${fullName(a.client)} n'a plus d'avoir à rendre.`, tone: 'info' })
      setRendre({ client: a.client, solde })
    } catch { err('Solde indisponible.') }
  }

  const exporter = async () => {
    setExporting(true)
    try {
      const tout = await fetchAllPaged<AvoirLigne>('/avoirs', filtres)
      if (!tout.length) { toast.push({ title: 'Aucun mouvement à exporter.', tone: 'info' }); return }
      const esc = (v: unknown) => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
      const lignes = tout.map((a) => [a.date_avoir || a.created_at?.slice(0, 10) || '', fullName(a.client), nature(a).label, Number(a.montant), Number(a.solde_apres), a.reference || '', a.notes || ''].map(esc).join(';'))
      const csv = String.fromCharCode(0xFEFF) + [['Date', 'Client', 'Mouvement', 'Montant', 'Solde après', 'Référence', 'Notes'].join(';'), ...lignes].join('\r\n')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
      const lien = document.createElement('a'); lien.href = url; lien.download = `avoirs-${auj()}.csv`; lien.click(); URL.revokeObjectURL(url)
    } catch { err("L'export n'a pas abouti.") } finally { setExporting(false) }
  }

  const s = stats.data
  const vierge = !q.isLoading && !actif && rows.length === 0
  const onglets: Onglet[] = ([['', 'Tous'], ['depot', 'Dépôts'], ['utilisation', 'Utilisés et rendus']] as const)
    .map(([v, l]) => ({ cle: v || 'tous', label: l, actif: type === v, onClick: () => { setType(v); setPage(1) } }))
  const nom = (a: AvoirLigne) => fullName(a.client) || `Client #${a.client_id}`

  const colonnes: Colonne<AvoirLigne>[] = [
    {
      cle: 'client', titre: 'Client', align: 'left', mobile: 'titre',
      rendu: (a) => (
        <>
          <span className="block font-semibold text-gray-900 dark:text-gray-100">{nom(a)}</span>
          {a.reference && <span className="block max-w-[16rem] truncate text-xs text-gray-500 dark:text-gray-400">{a.reference}</span>}
        </>
      ),
    },
    { cle: 'date', titre: 'Date', rendu: (a) => <span className="whitespace-nowrap">{jour(a.date_avoir || a.created_at)}</span> },
    { cle: 'mouvement', titre: 'Mouvement', rendu: (a) => <span className="inline-block max-w-[14rem] truncate align-middle">{nature(a).label}</span> },
    {
      cle: 'montant', titre: 'Montant', mobile: 'droite',
      rendu: (a) => {
        const n = nature(a)
        return (
          <>
            <span className={cx('block whitespace-nowrap font-semibold tabular-nums', n.teinte)}>{n.signe}{money(a.montant)}</span>
            <span className="block whitespace-nowrap text-xs tabular-nums text-gray-500 dark:text-gray-400">Solde {money(a.solde_apres)}</span>
          </>
        )
      },
    },
  ]
  const actionsLigne = (a: AvoirLigne) => (
    <ActionsMenu label={`Actions pour ${a.reference ?? nom(a)}`} items={[
      { label: 'Voir le détail', icon: <Eye size={15} />, onClick: () => setDetail(a.id) },
      { label: 'Reçu (PDF)', icon: <FileDown size={15} />, onClick: () => ouvrirRecu(a, err) },
      ...(a.client?.telephone ? [{ label: 'WhatsApp au client', icon: <MessageCircle size={15} />, onClick: () => envoyerWhatsApp(a, err) }] : []),
      { label: 'Nouveau dépôt', icon: <ArrowDownToLine size={15} />, onClick: () => setModale({ quoi: 'depot', client: versSel(a.client) }) },
      { label: 'Payer une facture avec le solde', icon: <ArrowUpFromLine size={15} />, onClick: () => setModale({ quoi: 'utiliser', client: versSel(a.client) }) },
      { label: 'Rendre au client', icon: <Undo2 size={15} />, onClick: () => ouvrirRendre(a) },
      { label: 'Mouvements du client', icon: <History size={15} />, onClick: () => historique(a) },
      ...(a.facture_id ? [{ label: 'Voir la facture', icon: <FileText size={15} />, onClick: () => navigate(`/factures?voir=${a.facture_id}`) }] : []),
      ...(isAdmin ? [
        { label: 'Corriger', icon: <Pencil size={15} />, onClick: () => setCorriger(a) },
        ...(!a.paiement_id ? [{ label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setSupprimer(a) }] : []),
      ] : []),
    ]} />
  )

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Wallet} titre="Avoirs clients" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Avoirs' }]}
        resume={s && (s.solde_global > 0 || s.nb_clients > 0) ? <><strong className="font-semibold text-emerald-700 dark:text-emerald-300">{money(s.solde_global)}</strong> à utiliser, {pluriel(s.nb_clients, 'client')}</> : 'Argent que les clients ont d\'avance'} />

      {s && (s.total_depots > 0 || s.total_utilisations > 0) && (
        <ChiffresListe chiffres={[
          { label: 'Reçu d\'avance', valeur: money(s.total_depots), ton: 'text-emerald-700 dark:text-emerald-300' },
          { label: 'Utilisé ou rendu', valeur: money(s.total_utilisations) },
          { label: 'Reste à utiliser', valeur: money(s.solde_global), ton: 'text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]' },
        ]} />
      )}

      {q.isError ? <LoadError what="les avoirs" onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des mouvements" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<>
            <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exporter} disabled={exporting}>Exporter</BoutonListe>
            <BoutonListe Icone={ArrowUpFromLine} onClick={() => setModale({ quoi: 'utiliser', client: null })}>Utiliser un avoir</BoutonListe>
            <BoutonListe principal Icone={Plus} onClick={() => setModale({ quoi: 'depot', client: null })}>Nouveau dépôt</BoutonListe>
          </>}>
          {clientId && (
            <div className="mb-3 flex flex-wrap gap-2">
              <JetonFiltre labelRetirer="Voir tous les mouvements" onRetirer={() => { setClientId(''); setClientLabel(''); setPage(1) }}>Mouvements de {clientLabel || 'ce client'}</JetonFiltre>
            </div>
          )}
          {vierge ? (
            <VideListe Icone={Wallet} titre="Aucun avoir pour le moment." texte="Un avoir naît d'un dépôt d'avance ou de l'annulation d'une réservation payée."
              actions={<BoutonListe principal Icone={Plus} onClick={() => setModale({ quoi: 'depot', client: null })}>Nouveau dépôt</BoutonListe>} />
          ) : <>
            <OngletsListe label="Type de mouvement" onglets={onglets} />
            <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Nom ou email du client" />} />
            {!q.isLoading && rows.length === 0 ? (
              <VideListe Icone={Wallet} titre="Aucun mouvement ne correspond." texte="Essayez un autre nom, ou retirez des filtres."
                actions={<BoutonListe onClick={() => { r.effacer(); setType(''); setClientId(''); setClientLabel(''); setPage(1) }}>Effacer les filtres</BoutonListe>} />
            ) : (
              <Tableau label="Mouvements d'avoir" colonnes={colonnes} lignes={rows} cleLigne={(a) => a.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(a) => setDetail(a.id)} actions={actionsLigne} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>}
        </CarteListe>
      )}

      <Modal open={!!modale} onClose={() => setModale(null)} title={modale?.quoi === 'depot' ? 'Nouveau dépôt' : 'Utiliser un avoir'} widthClass="max-w-lg">
        {modale?.quoi === 'depot' && <DepotForm client={modale.client} onDone={() => setModale(null)} onCancel={() => setModale(null)} />}
        {modale?.quoi === 'utiliser' && (
          <UtiliserForm client={modale.client} onDone={() => setModale(null)} onCancel={() => setModale(null)}
            onRembourser={(c, solde) => { setModale(null); setRendre({ client: { id: c.id, nom: c.label, telephone: c.telephone }, solde }) }} />
        )}
      </Modal>

      <AvoirDetailModal
        id={detail}
        isAdmin={isAdmin}
        onClose={() => setDetail(null)}
        onEdit={setCorriger}
        onDelete={setSupprimer}
        onUse={(a) => setModale({ quoi: 'utiliser', client: versSel(a.client) })}
        onRefund={(a, solde) => a.client && setRendre({ client: a.client, solde })}
        onDeposit={(a) => setModale({ quoi: 'depot', client: versSel(a.client) })}
        onHistory={historique}
      />
      <AvoirEditModal avoir={corriger} onClose={() => setCorriger(null)} />
      <RemboursementModal cible={rendre} onClose={() => { setRendre(null); rafraichir() }} />
      <ConfirmDialog
        open={!!supprimer}
        title="Supprimer ce mouvement ?"
        message={supprimer ? `${nature(supprimer).label} de ${money(supprimer.montant)} pour ${fullName(supprimer.client)}. Le solde du client est recalculé ; refusé si une utilisation s'appuie dessus.` : ''}
        onCancel={() => setSupprimer(null)}
        onConfirm={() => { const id = supprimer?.id; setSupprimer(null); if (id) mSupprimer.mutate(id) }}
      />
    </div>
  )
}
