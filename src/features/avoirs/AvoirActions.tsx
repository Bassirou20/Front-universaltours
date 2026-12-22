// src/features/avoirs/AvoirActions.tsx
// Actions sur un mouvement d'avoir : détail, correction, annulation, remboursement, reçu PDF,
// envoi WhatsApp. Utilisées par la page Avoirs clients.
import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import {
  ArrowDownToLine, ArrowUpFromLine, FileDown, MessageCircle, Pencil, Ban, History, Save,
  Receipt, Undo2, ExternalLink, Hash, StickyNote,
} from '../../ui/icons'
import { ActionLibelle, Champ, ChampListe, ChampMontant, ErreurFormulaire, GrilleChamps, PiedFenetre, PiedFormulaire } from '../../ui/Champs'
import { LigneInfo, LignesInfos } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { money, cx } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { messageAvecLiens, preparerDocuments, type DocumentPartage } from '../../lib/partageDocuments'
import Modal from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { useRafraichirArgent } from '../factures/factureShared'
import { errorMessage } from '../visas/visaShared'
import { MODES_SANS_AVOIR } from '../voyages/voyageShared'
import { TOAST_NUMERO_INVALIDE, TOAST_SANS_TELEPHONE, toastErreur, type ToastErreur } from '../../lib/erreurs'

export type AvoirLigne = {
  id: number
  client_id: number
  facture_id?: number | null
  paiement_id?: number | null
  type: 'depot' | 'utilisation'
  montant: number | string
  solde_apres: number | string
  reference?: string | null
  notes?: string | null
  date_avoir?: string | null
  created_at?: string
  annule_le?: string | null
  motif_annulation?: string | null
  client?: { id: number; prenom?: string | null; nom?: string | null; email?: string | null; telephone?: string | null }
  user?: { id: number; prenom?: string | null; nom?: string | null }
  facture?: { id: number; numero?: string | null }
}

type Detail = { avoir: AvoirLigne; solde_actuel: number; remboursement: boolean; annulable: boolean; annule_par: string | null }

const nomClient = (c?: AvoirLigne['client']) => (c ? [c.prenom, c.nom].filter(Boolean).join(' ') || c.email || `Client #${c.id}` : '—')
const dateFr = (d?: string | null) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—')
export const estRemboursement = (a: Pick<AvoirLigne, 'type' | 'reference'>) => a.type === 'utilisation' && String(a.reference ?? '').startsWith('AV-RMB')
/** Un avoir né d'une vente annulée ne s'annule pas seul : il se rend au client. */
export const estAnnulable = (a: Pick<AvoirLigne, 'type' | 'paiement_id' | 'annule_le'>) => !a.annule_le && !(a.type === 'depot' && a.paiement_id)

/** Ouvre le reçu PDF (dépôt, utilisation ou remboursement) dans un nouvel onglet. */
export async function ouvrirRecu(avoir: Pick<AvoirLigne, 'id' | 'reference'>, onError: (t: ToastErreur) => void) {
  const fenetre = window.open('', '_blank')
  try {
    const res = await api.get(`/avoirs/${avoir.id}/recu`, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
    if (fenetre) fenetre.location.href = url
    else window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (e) {
    fenetre?.close()
    onError(toastErreur("Le reçu n'a pas pu être ouvert", e))
  }
}

/** Message WhatsApp prérempli au client (confirmation de dépôt, d'utilisation ou de remboursement), avec le lien de son reçu. */
export async function envoyerWhatsApp(avoir: AvoirLigne, onError: (t: ToastErreur) => void) {
  const tel = avoir.client?.telephone
  if (!tel) { onError(TOAST_SANS_TELEPHONE); return }
  let solde: number | null = null
  try { solde = Number((await api.get(`/clients/${avoir.client_id}/solde-avoir`)).data?.solde ?? 0) } catch { /* message sans solde */ }
  const prenom = avoir.client?.prenom || ''
  const montant = money(avoir.montant)
  const corps = avoir.type === 'depot'
    ? `nous confirmons la réception de votre dépôt de ${montant} (réf. ${avoir.reference}).`
    : estRemboursement(avoir)
      ? `nous vous confirmons le remboursement de ${montant} de votre avoir (réf. ${avoir.reference}).`
      : `${montant} de votre avoir ont été utilisés${avoir.facture?.numero ? ` pour régler la facture ${avoir.facture.numero}` : ''}.`
  const message = `Bonjour${prenom ? ' ' + prenom : ''}, ${corps}${solde !== null ? ` Votre solde d'avoir disponible est de ${money(solde)}.` : ''} Merci de votre confiance.`
  // Le reçu accompagne le message (lien vers le PDF) ; sans lien, le message part quand même
  let recu: DocumentPartage[] = []
  if (!avoir.annule_le) {
    try { recu = await preparerDocuments([{ type: 'avoir', id: avoir.id, label: `Reçu ${avoir.reference}` }], false) } catch { /* message sans reçu */ }
  }
  if (!openWhatsApp(tel, messageAvecLiens(message, recu))) onError(TOAST_NUMERO_INVALIDE)
}

// ─── Détail ─────────────────────────────────────────────────────────────────

export function AvoirDetailModal({ id, isAdmin, onClose, onEdit, onCancel, onUse, onRefund, onDeposit, onHistory }: {
  id: number | null
  isAdmin: boolean
  onClose: () => void
  onEdit: (a: AvoirLigne) => void
  onCancel: (a: AvoirLigne) => void
  onUse: (a: AvoirLigne) => void
  onRefund: (a: AvoirLigne, solde: number) => void
  onDeposit: (a: AvoirLigne) => void
  onHistory: (a: AvoirLigne) => void
}) {
  const toast = useToast()
  const navigate = useNavigate()
  const q = useQuery({
    queryKey: ['avoir-detail', id],
    queryFn: async () => (await api.get(`/avoirs/${id}`)).data as Detail,
    enabled: !!id,
  })
  const d = q.data
  const a = d?.avoir
  const depot = a?.type === 'depot'
  const rmb = d?.remboursement
  const annule = !!a?.annule_le
  const err = toast.push


  return (
    <Modal open={!!id} onClose={onClose} title={a ? (depot ? 'Dépôt d’avoir' : rmb ? 'Remboursement' : 'Utilisation d’avoir') : 'Mouvement d’avoir'} widthClass="max-w-lg">
      {q.isLoading || !a || !d ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500"><CircularProgress size={18} color="inherit" /> Chargement…</div>
      ) : (
        <div className="space-y-4">
          <div className={cx('rounded-xl px-4 py-4 text-center', annule ? 'bg-gray-100 dark:bg-white/[0.05]' : depot ? 'bg-emerald-50 dark:bg-emerald-500/10' : 'bg-amber-50 dark:bg-amber-500/10')}>
            <div className="text-sm font-semibold text-gray-700 dark:text-gray-200">{nomClient(a.client)}</div>
            <div className={cx('text-2xl font-bold tabular-nums', annule ? 'text-gray-500 line-through dark:text-gray-400' : depot ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>
              {depot ? '+' : '−'}{money(a.montant)}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400">Solde d’avoir actuel du client : <strong className="text-gray-800 dark:text-gray-100">{money(d.solde_actuel)}</strong></div>
          </div>

          {annule && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              <strong>Annulé le {dateFr(a.annule_le)}{d.annule_par ? ` par ${d.annule_par}` : ''}.</strong> Ce mouvement ne compte plus dans le solde.
              {a.motif_annulation && <span className="mt-0.5 block">Motif : {a.motif_annulation}</span>}
            </div>
          )}

          <LignesInfos>
            <LigneInfo label="Référence"><span className="font-mono">{a.reference || '—'}</span></LigneInfo>
            <LigneInfo label="Date">{dateFr(a.date_avoir || a.created_at)}</LigneInfo>
            {!annule && <LigneInfo label="Solde après l’opération"><span className="tabular-nums">{money(a.solde_apres)}</span></LigneInfo>}
            {a.facture && (
              <LigneInfo label="Facture réglée">
                <button type="button" className="inline-flex min-h-9 items-center gap-1 font-semibold text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)] sm:min-h-0"
                  onClick={() => { onClose(); navigate(`/factures?voir=${a.facture!.id}`) }}>
                  {a.facture.numero || `#${a.facture.id}`} <ExternalLink size={14} />
                </button>
              </LigneInfo>
            )}
            {a.paiement_id && <LigneInfo label="Origine">{depot ? 'Vente annulée ou prix baissé' : 'Paiement par avoir d’une facture'}</LigneInfo>}
            {a.user && <LigneInfo label="Enregistré par">{[a.user.prenom, a.user.nom].filter(Boolean).join(' ')}</LigneInfo>}
            {a.client?.telephone && <LigneInfo label="Téléphone">{a.client.telephone}</LigneInfo>}
            {a.notes && <LigneInfo label="Notes"><span className="whitespace-pre-line font-normal">{a.notes}</span></LigneInfo>}
          </LignesInfos>

          {!d.annulable && !annule && (
            <p className="text-xs text-gray-500 dark:text-gray-400">Cet avoir vient d’une vente annulée ou baissée : il ne s’annule pas seul. Pour donner l’argent au client, utilisez « Rembourser ».</p>
          )}

          <div className="grid grid-cols-2 gap-2">
            {!annule && <><Button variant="outlined" startIcon={<FileDown size={18} />} sx={{ minHeight: { xs: 44, sm: 40 }, justifyContent: 'flex-start' }} onClick={() => ouvrirRecu(a, err)}>Reçu PDF</Button>
            <Button variant="outlined" startIcon={<MessageCircle size={18} />} sx={{ minHeight: { xs: 44, sm: 40 }, justifyContent: 'flex-start' }} disabled={!a.client?.telephone} title={a.client?.telephone ? undefined : 'Pas de numéro'}
              onClick={() => envoyerWhatsApp(a, err)}>WhatsApp</Button></>}
            <Button variant="outlined" startIcon={<ArrowDownToLine size={18} />} sx={{ minHeight: { xs: 44, sm: 40 }, justifyContent: 'flex-start' }} onClick={() => { onClose(); onDeposit(a) }}>Nouveau dépôt</Button>
            <Button variant="outlined" startIcon={<ArrowUpFromLine size={18} />} sx={{ minHeight: { xs: 44, sm: 40 }, justifyContent: 'flex-start' }} disabled={d.solde_actuel <= 0} onClick={() => { onClose(); onUse(a) }}>Utiliser le solde</Button>
            <Button variant="outlined" startIcon={<Undo2 size={18} />} sx={{ minHeight: { xs: 44, sm: 40 }, justifyContent: 'flex-start' }} disabled={d.solde_actuel <= 0} onClick={() => { onClose(); onRefund(a, d.solde_actuel) }}>Rembourser</Button>
            <Button variant="outlined" startIcon={<History size={18} />} sx={{ minHeight: { xs: 44, sm: 40 }, justifyContent: 'flex-start' }} onClick={() => { onClose(); onHistory(a) }}>Historique client</Button>
          </div>

          {isAdmin && !annule && (
            <PiedFenetre>
              {d.annulable && (
                <div className="mr-auto">
                  <Button color="error" startIcon={<Ban size={18} />} onClick={() => { onClose(); onCancel(a) }}>Annuler l’opération</Button>
                </div>
              )}
              <Button variant="outlined" startIcon={<Pencil size={18} />} onClick={() => { onClose(); onEdit(a) }}>Corriger</Button>
            </PiedFenetre>
          )}
        </div>
      )}
    </Modal>
  )
}

// ─── Correction (référence, date, notes) ────────────────────────────────────

export function AvoirEditModal({ avoir, onClose }: { avoir: AvoirLigne | null; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [reference, setReference] = useState('')
  const [date, setDate] = useState('')
  const [notes, setNotes] = useState('')
  useEffect(() => {
    if (avoir) {
      setReference(avoir.reference ?? '')
      setDate((avoir.date_avoir || avoir.created_at || '').slice(0, 10))
      setNotes(avoir.notes ?? '')
    }
  }, [avoir])
  const m = useMutation({
    mutationFn: async () => api.patch(`/avoirs/${avoir!.id}`, { reference: reference.trim() || null, date_avoir: date || null, notes: notes.trim() || null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['avoirs'] })
      qc.invalidateQueries({ queryKey: ['avoir-detail'] })
      toast.push({ title: 'Mouvement corrigé', tone: 'success' })
      onClose()
    },
    onError: (e: any) => toast.push(toastErreur("Le mouvement d'avoir n'a pas pu être corrigé", e)),
  })
  return (
    <Modal open={!!avoir} onClose={onClose} title="Corriger le mouvement" widthClass="max-w-md">
      {avoir && (
        <form noValidate onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
          <div className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {nomClient(avoir.client)}, {avoir.type === 'depot' ? 'dépôt' : 'utilisation'} de {money(avoir.montant)}.
              Le montant ne se modifie pas : pour le corriger, annulez ce mouvement et saisissez-en un nouveau.
            </p>
            <GrilleChamps>
              <Champ label="Référence" Icone={Hash} value={reference} onChange={setReference} />
              <Champ label="Date" type="date" value={date} onChange={setDate} />
            </GrilleChamps>
            <Champ label="Notes" Icone={StickyNote} lignes={3} value={notes} onChange={setNotes} />
          </div>
          <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} IconeAction={Save} />
        </form>
      )}
    </Modal>
  )
}

// ─── Annulation (dépôt, utilisation ou remboursement saisi par erreur) ───────

/** Ce que l'annulation change, dit avant de valider. */
function effetAnnulation(a: AvoirLigne) {
  if (a.type === 'depot') return <>Le dépôt de <strong>{money(a.montant)}</strong> sera retiré du solde du client. Si l’argent a été reçu, pensez à le lui rendre.</>
  if (estRemboursement(a)) return <>Les <strong>{money(a.montant)}</strong> rendus au client reviennent dans son avoir.</>
  if (a.paiement_id) return <>Les <strong>{money(a.montant)}</strong> reviennent dans l’avoir du client, et la facture {a.facture?.numero ?? ''} redevient à payer du même montant.</>
  return <>Les <strong>{money(a.montant)}</strong> reviennent dans l’avoir du client.</>
}

export function AnnulerAvoirModal({ avoir, onClose }: { avoir: AvoirLigne | null; onClose: () => void }) {
  return (
    <Modal open={!!avoir} onClose={onClose} title="Annuler cette opération ?" widthClass="max-w-md">
      {avoir && <AnnulerAvoirForm key={avoir.id} avoir={avoir} onClose={onClose} />}
    </Modal>
  )
}

function AnnulerAvoirForm({ avoir, onClose }: { avoir: AvoirLigne; onClose: () => void }) {
  const rafraichir = useRafraichirArgent()
  const qc = useQueryClient()
  const toast = useToast()
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: async () => (await api.post(`/avoirs/${avoir.id}/annuler`, { motif: motif.trim() })).data as { solde_actuel: number },
    onSuccess: (r) => {
      rafraichir()
      qc.invalidateQueries({ queryKey: ['avoir-detail'] })
      toast.push({ title: 'Opération annulée', description: `Avoir de ${nomClient(avoir.client)} : ${money(r.solde_actuel)}.`, tone: 'success' })
      onClose()
    },
    onError: (e) => setErreur(errorMessage(e, "L'opération n'a pas pu être annulée.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (motif.trim() && !m.isPending) { setErreur(''); m.mutate() } }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">{effetAnnulation(avoir)} La ligne reste visible dans la liste, barrée.</p>
        <Champ label="Pourquoi ?" requis Icone={StickyNote} autoFocus maxLength={500} placeholder="Saisi deux fois, mauvais client…" value={motif} onChange={setMotif} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onClose} annuler="Retour" enCours={m.isPending} desactive={!motif.trim()} danger libelle="Annuler l'opération" />
    </form>
  )
}

// ─── Remboursement au client ────────────────────────────────────────────────

/** Un avoir se rend en espèces, mobile money, virement ou chèque (pas en carte). */
const MODES_REMBOURSEMENT = MODES_SANS_AVOIR.filter((x) => x.value !== 'carte')

export function RemboursementModal({ cible, onClose }: { cible: { client: NonNullable<AvoirLigne['client']>; solde: number } | null; onClose: () => void }) {
  const rafraichir = useRafraichirArgent()
  const toast = useToast()
  const [montant, setMontant] = useState(0)
  const [mode, setMode] = useState('especes')
  const [notes, setNotes] = useState('')
  useEffect(() => { if (cible) { setMontant(Math.round(cible.solde)); setMode('especes'); setNotes('') } }, [cible])
  const trop = !!cible && montant > cible.solde
  const m = useMutation({
    mutationFn: async () => (await api.post('/avoirs', {
      client_id: cible!.client.id, type: 'utilisation', montant, remboursement: true, mode_remboursement: mode, notes: notes.trim() || undefined,
    })).data,
    onSuccess: (r: any) => {
      rafraichir()
      toast.push({ title: `Remboursement de ${money(montant)} enregistré`, description: 'Le reçu de remboursement est disponible dans le détail.', tone: 'success' })
      onClose()
      if (r?.avoir) ouvrirRecu(r.avoir, () => undefined)
    },
    onError: (e: any) => toast.push(toastErreur("Le remboursement n'a pas pu être enregistré", e)),
  })
  return (
    <Modal open={!!cible} onClose={onClose} title="Rembourser le client" widthClass="max-w-md">
      {cible && (
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (montant > 0 && !trop) m.mutate() }}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F3F6FB] px-4 py-3 text-sm dark:bg-[#151f35]">
              <span className="font-semibold text-gray-900 dark:text-gray-100">{nomClient(cible.client)}</span>
              <span className="text-gray-600 dark:text-gray-300">Avoir disponible <strong className="tabular-nums text-gray-900 dark:text-gray-100">{money(cible.solde)}</strong></span>
            </div>
            <GrilleChamps>
              <ChampMontant label="Montant" autoFocus value={montant || null} onChange={(n) => setMontant(n ?? 0)}
                actions={<ActionLibelle onClick={() => setMontant(Math.round(cible.solde))}>Tout</ActionLibelle>}
                erreur={trop && 'Le montant dépasse le solde disponible.'} />
              <ChampListe label="Remboursé en" value={mode} onChange={setMode} options={MODES_REMBOURSEMENT} />
            </GrilleChamps>
            <Champ label="Motif" Icone={StickyNote} placeholder="ex : voyage annulé" value={notes} onChange={setNotes} aide="Facultatif." />
            <p className="text-[13px] text-gray-500 dark:text-gray-400">
              Solde après remboursement : <strong className="tabular-nums">{money(Math.max(0, cible.solde - montant))}</strong>. Un reçu à faire signer par le client s’ouvrira.
            </p>
          </div>
          <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} desactive={montant <= 0 || trop} orange IconeAction={Receipt}
            libelle={`Rembourser ${montant > 0 ? money(montant) : ''}`.trim()} />
        </form>
      )}
    </Modal>
  )
}
