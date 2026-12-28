// src/features/factures/factureShared.tsx
// Types, états et encaissement communs aux pages Factures et Paiements.
import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import { Check, CheckCircle2, FileDown, Hash, MessageCircle, StickyNote } from '../../ui/icons'
import { ActionLibelle, CaseACocher, Champ, ChampListe, ChampMontant, Depliant, ErreurFormulaire, GrilleChamps, Pastilles, PiedFenetre, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { useAgency } from '../../hooks/useAgency'
import { useToast } from '../../ui/Toasts'
import WhatsAppSendModal from '../../ui/WhatsAppSendModal'
import { errorMessage } from '../visas/visaShared'
import { auj, modeLabel, MODES, ouvrirPdf, useAvoirClient } from '../voyages/voyageShared'
import { Etat as EtatListe, type TonEtat } from '../../ui/Liste'
import { LogoMode } from '../../ui/Logos'
import type { Createur } from '../../ui/Createur'
import type { Echeance, ResumeEcheancier } from './echeancier'
import { LienPlusieursModes, PlusieursModes, usePlusieursModes } from './PlusieursModes'
import { toastErreur } from '../../lib/erreurs'

export type Etat = 'impayee' | 'partielle' | 'payee' | 'annulee' | 'brouillon'
export type FactureLigne = {
  createur?: Createur | null
  id: number; numero: string; statut: string; nature: string; date_facture: string | null; due_date: string | null
  montant_total: number | string; paye: number; reste: number; etat: Etat; motif_annulation: string | null; annulee_le: string | null
  /** TVA de l'agence sur ses frais, comprise dans le montant */
  montant_tva?: number | string | null; tva_taux?: number | null
  inscription_id: number | null; demande_visa_id: number | null; reservation_id: number | null
  client: { id: number; nom: string; prenom: string | null; telephone: string | null } | null
  dossier: { url: string; libelle: string | null; kind: 'reservation' | 'visa' | 'voyage' | 'dossier' | null; type: string | null; annule: boolean }
  paiements?: PaiementLigne[]
  /** Achat regroupé : la facture du dossier, celle que le client a reçue. */
  groupe?: { id: number; numero: string | null } | null
  echeancier?: ResumeEcheancier
  /** Fiche seulement. */
  echeances?: Echeance[]
  lignes?: LigneDossier[]
}
/** Une ligne de la facture d'un dossier : un achat et sa part de l'argent. */
export type LigneDossier = {
  facture_id: number; type: 'reservation' | 'visa' | 'inscription' | null; id: number | null; reference: string; libelle: string; lien: string | null
  penalite: boolean; annulee: boolean; montant: number; paye: number; reste: number
}
export type PaiementLigne = {
  id: number; facture_id: number; montant: number | string; mode_paiement: string; reference: string | null; statut: 'recu' | 'en_attente' | 'annule' | 'echoue'
  date_paiement: string; notes: string | null; motif_annulation: string | null; annule_le: string | null
  client?: string | null; dossier?: { url: string | null; libelle: string | null }; par?: string | null; rendu?: boolean
  user?: { prenom: string | null; nom: string } | null; facture?: { id: number; numero: string } | null
  /** Paiement réparti sur les achats d'un dossier : un seul versement, plusieurs parts. */
  lot?: string | null; parts?: number; telephone?: string | null
  /** Versement réglé en plusieurs modes : une ligne par mode, un seul reçu pour le total. */
  versement?: string | null; versement_total?: number; versement_modes?: number
}
/** « sur 450 000 XOF en 2 modes », pour relier les lignes d'un même versement. */
export const mentionVersement = (p: Pick<PaiementLigne, 'versement_total' | 'versement_modes'>) => p.versement_total ? `sur ${money(p.versement_total)} en ${p.versement_modes} modes` : ''
/** Ce qu'il faut savoir d'une facture pour encaisser. */
export type AEncaisser = Pick<FactureLigne, 'id' | 'numero' | 'reste' | 'client'>

const ETATS: Record<Etat, [string, string]> = {
  impayee: ['Impayée', 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'],
  partielle: ['Partielle', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'],
  payee: ['Payée', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'],
  annulee: ['Annulée', 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'],
  brouillon: ['Brouillon', 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'],
}
export const pastille = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap'
export const EtatBadge = ({ etat }: { etat: Etat }) => <span className={cx(pastille, ETATS[etat][1])}>{ETATS[etat][0]}</span>
const TONS_ETAT: Record<Etat, TonEtat> = { impayee: 'orange', partielle: 'ambre', payee: 'vert', annulee: 'gris', brouillon: 'gris' }
/** État d'une facture dans les listes : un point et un mot. */
export const EtatPoint = ({ etat, className }: { etat: Etat; className?: string }) => <EtatListe ton={TONS_ETAT[etat] ?? 'gris'} className={className}>{ETATS[etat]?.[0] ?? etat}</EtatListe>

/** « 12 déc. 2026 » */
export const jour = (iso?: string | null) => iso ? new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

/** Après un mouvement d'argent : tout ce qui montre un reste est relu. */
export function useRafraichirArgent() {
  const qc = useQueryClient()
  return () => {
    for (const k of ['factures', 'factures-light', 'paiements', 'clients', 'client-resume', 'client-reservations', 'client-solde-avoir', 'reservations', 'reservation',
      'demandes-visa', 'demande-visa', 'inscriptions', 'departs', 'voyages', 'avoirs', 'avoir-detail', 'depenses', 'dashboard', 'notifications', 'dossiers', 'rappels', 'rapports', 'taches']) qc.invalidateQueries({ queryKey: [k] })
  }
}

export type ModeleFacture = 'factureEnvoi' | 'invoiceReminder' | 'paymentReceived'

/**
 * Message au client à propos d'une facture, par WhatsApp ou par e-mail : la facture
 * elle-même, une relance, ou l'accusé d'un paiement. Par e-mail, la facture (et le reçu
 * du paiement) partent en PDF joint.
 */
export function MessageFacture({ facture, modele, paiement, onClose }: {
  /** reste inconnu (null) : le message n'annonce pas de solde */
  facture: { id: number; numero: string; reste: number | null; montant_total?: number | string; due_date?: string | null; paye?: number
    client: { id?: number | null; nom?: string | null; prenom?: string | null; telephone?: string | null } | null }
  modele: ModeleFacture
  paiement?: { id: number; montant: number }
  onClose: () => void
}) {
  const { agency } = useAgency()
  const reste = facture.reste == null ? null : Number(facture.reste)
  const modeles: ModeleFacture[] = paiement ? ['paymentReceived', 'factureEnvoi'] : (reste ?? 0) > 0.5 ? ['factureEnvoi', 'invoiceReminder'] : ['factureEnvoi', 'paymentReceived']
  return (
    <WhatsAppSendModal open onClose={onClose} defaultTemplate={modele} allowedTemplates={[...modeles, 'custom']}
      context={{
        client: { id: facture.client?.id ?? null, prenom: facture.client?.prenom ?? null, nom: facture.client?.nom ?? null, telephone: facture.client?.telephone ?? null },
        facture: { numero: facture.numero, montant_total: Number(facture.montant_total ?? 0), devise: 'XOF', remaining: reste ?? undefined, date_echeance: facture.due_date ?? null },
        montantRecu: paiement?.montant ?? facture.paye ?? 0,
        agencyName: agency?.name, agencyPhone: agency?.phone ?? undefined,
      }}
      dossier={{ type: 'facture', id: facture.id }}
      pieces={[
        ...(paiement ? [{ type: 'recu' as const, id: paiement.id, label: 'Reçu du paiement' }] : []),
        { type: 'facture' as const, id: facture.id, label: `Facture ${facture.numero}` },
      ]} />
  )
}

/**
 * Encaisser en une étape : le reste est déjà rempli, on choisit le mode et on valide.
 * Le client paie une partie par avoir, une en espèces, une par Wave ? Plusieurs modes, un seul reçu.
 */
export function EncaisserForm({ facture, onDone, onCancel, modeInitial = 'especes' }: { facture: AEncaisser; onDone: () => void; onCancel: () => void; modeInitial?: string }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const a = useAvoirClient(facture.client?.id)
  const avoir = a.solde
  const [montant, setMontant] = useState<number | null>(facture.reste)
  const [mode, setMode] = useState(modeInitial)
  // Payer par avoir : jamais plus que l'avoir disponible, ajusté dès que le solde est connu
  const [plafonne, setPlafonne] = useState(false)
  if (mode === 'avoir' && !plafonne && !a.chargement) {
    setPlafonne(true)
    if (avoir > 0) setMontant(Math.min(montant ?? facture.reste, facture.reste, avoir))
    else setMode('especes')
  }
  const avoirEnRoute = mode === 'avoir' && a.chargement
  const [date, setDate] = useState(auj())
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [attente, setAttente] = useState(false)
  const [plus, setPlus] = useState(false)
  const [erreur, setErreur] = useState('')
  const [fait, setFait] = useState<{ id: number; montant: number; modes: { mode: string; montant: number; attente: boolean }[]; reste: number; attente: boolean } | null>(null)
  const plusieurs = usePlusieursModes({ max: facture.reste, avoir: a })
  const [prevenir, setPrevenir] = useState(false)
  const max = mode === 'avoir' ? Math.min(facture.reste, avoir) : facture.reste
  const trop = !avoirEnRoute && (montant ?? 0) > max + 0.5
  const bloque = plusieurs.actif ? plusieurs.total <= 0 || !!plusieurs.erreur : !montant || trop || avoirEnRoute
  const aVerser = plusieurs.actif ? plusieurs.total : montant ?? 0

  const m = useMutation({
    mutationFn: async () => (await api.post(`/factures/${facture.id}/paiements`, {
      date_paiement: date || null, notes: notes.trim() || null,
      ...(plusieurs.actif ? { modes: plusieurs.corps() } : { montant, mode_paiement: mode, reference: reference.trim() || null, statut: attente ? 'en_attente' : 'recu' }),
    })).data,
    onSuccess: (d) => {
      const modes = plusieurs.actif
        ? plusieurs.corps().map((x) => ({ mode: x.mode_paiement, montant: x.montant, attente: x.statut === 'en_attente' }))
        : [{ mode, montant: montant ?? 0, attente }]
      const recus = modes.filter((x) => !x.attente)
      const total = (recus.length ? recus : modes).reduce((s, x) => s + x.montant, 0)
      rafraichir()
      toast.push({ title: recus.length ? `${money(total)} encaissés` : 'Paiement noté en attente', tone: 'success' })
      setFait({ id: d.paiement.id, montant: total, modes, reste: Number(d.remaining), attente: !recus.length })
    },
    onError: (e) => setErreur(errorMessage(e, "Le paiement n'a pas pu être enregistré.")),
  })

  if (fait) {
    return (
      <div>
        <div className="flex flex-col items-center gap-1 py-2 text-center">
          <span aria-hidden className="mb-2 inline-flex h-16 w-16 items-center justify-center rounded-full border-4 border-emerald-100 bg-emerald-50 text-emerald-600 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 size={30} />
          </span>
          <p className="text-xl font-bold tabular-nums text-gray-900 dark:text-gray-100">{money(fait.montant)}</p>
          <p className="text-sm text-gray-600 dark:text-gray-300">{facture.client?.nom ?? facture.numero}{fait.modes.length === 1 ? `, ${modeLabel(fait.modes[0].mode)}` : ''}</p>
          {fait.modes.length > 1 && (
            <ul className="my-2 w-full max-w-xs space-y-1 text-left text-sm">
              {fait.modes.map((x, i) => (
                <li key={i} className="flex items-center justify-between gap-3">
                  <span className="inline-flex min-w-0 items-center gap-2 text-gray-600 dark:text-gray-300"><LogoMode mode={x.mode} taille={18} />{modeLabel(x.mode)}{x.attente && !fait.attente ? ', à confirmer' : ''}</span>
                  <span className={cx('shrink-0 font-semibold tabular-nums', x.attente ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-gray-100')}>{money(x.montant)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className={cx('text-sm font-semibold', fait.reste > 0.5 ? 'text-[var(--ut-orange-texte)] dark:text-[#fdba74]' : 'text-emerald-700 dark:text-emerald-300')}>{fait.attente ? 'À confirmer quand l\'argent arrive' : fait.reste > 0.5 ? `Reste ${money(fait.reste)}` : 'Facture soldée'}</p>
        </div>
        <PiedFenetre>
          {!fait.attente && <Button variant="outlined" startIcon={<FileDown size={18} />} sx={{ minHeight: 40 }} onClick={() => ouvrirPdf(`/paiements/${fait.id}/recu`).catch((e) => toast.push(toastErreur("Le reçu n'a pas pu être ouvert", e)))}>Reçu</Button>}
          {!fait.attente && facture.client && <Button variant="outlined" startIcon={<MessageCircle size={18} />} sx={{ minHeight: 40 }} onClick={() => setPrevenir(true)}>Prévenir le client</Button>}
          <Button variant="contained" autoFocus onClick={onDone} sx={{ minHeight: 40, px: 2.5 }}>Terminer</Button>
        </PiedFenetre>
        {prevenir && <MessageFacture facture={{ ...facture, reste: fait.reste }} modele="paymentReceived" paiement={{ id: fait.id, montant: fait.montant }} onClose={() => setPrevenir(false)} />}
      </div>
    )
  }
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (bloque || m.isPending) return; setErreur(''); m.mutate() }}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F3F6FB] px-4 py-3 dark:bg-[#151f35]">
          <span className="min-w-0 text-sm text-gray-600 dark:text-gray-300"><span className="font-semibold text-gray-900 dark:text-gray-100">{facture.client?.nom ?? 'Facture'}</span>, {facture.numero}</span>
          <span className="text-sm text-gray-600 dark:text-gray-300">Reste <strong className="tabular-nums text-[var(--ut-orange-texte)] dark:text-[#fdba74]">{money(facture.reste)}</strong></span>
        </div>
        {plusieurs.actif ? <PlusieursModes p={plusieurs} avecAttente /> : <>
        <ChampMontant label="Montant" grand autoFocus value={montant} onChange={setMontant}
          actions={<>
            {facture.reste >= 2 && <ActionLibelle onClick={() => setMontant(Math.min(Math.round(facture.reste / 2), max))}>La moitié</ActionLibelle>}
            <ActionLibelle onClick={() => setMontant(max)}>Tout</ActionLibelle>
          </>}
          erreur={trop && (mode === 'avoir' ? `L'avoir disponible est de ${money(avoir)}.` : `Le reste à payer est de ${money(facture.reste)}.`)} />
        <Pastilles label="Mode de paiement" value={mode}
          options={a.options}
          onChange={(v) => { setMode(v); if (v === 'avoir') { setAttente(false); setPlafonne(false) } }}
          aide={avoirEnRoute ? "Recherche de l'avoir du client…"
            : avoir > 0 && mode !== 'avoir' ? <span className="text-emerald-700 dark:text-emerald-300">Ce client a {money(avoir)} d'avoir à utiliser.</span> : undefined} />
        <LienPlusieursModes p={plusieurs} montant={montant} mode={mode} />
        </>}
        <Depliant label={plusieurs.actif ? 'Date et note' : 'Date, référence et note'} ouvert={plus} onBasculer={() => setPlus(!plus)}>
          <div className="space-y-3">
            <GrilleChamps>
              <Champ label="Reçu le" type="date" max={auj()} value={date} onChange={setDate} />
              {!plusieurs.actif && <Champ label="Référence" Icone={Hash} maxLength={100} placeholder="N° de transaction, chèque…" value={reference} onChange={setReference} />}
              <Champ className={plusieurs.actif ? undefined : 'sm:col-span-2'} label="Note interne" Icone={StickyNote} maxLength={500} value={notes} onChange={setNotes} />
            </GrilleChamps>
            {mode !== 'avoir' && !plusieurs.actif && <CaseACocher label="Pas encore arrivé" aide="Virement ou chèque en attente : à confirmer quand l'argent arrive." checked={attente} onChange={setAttente} />}
          </div>
        </Depliant>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} desactive={bloque} orange IconeAction={Check}
        libelle={(plusieurs.actif ? aVerser > 0 && plusieurs.lignes.every((x) => x.attente || !x.montant) : attente) ? 'Noter en attente' : `Encaisser ${money(aVerser)}`} />
    </form>
  )
}

/** Annuler un paiement : il reste dans l'historique, avec la raison. */
export function AnnulerPaiementForm({ p, onDone, onCancel }: { p: Pick<PaiementLigne, 'id' | 'montant' | 'mode_paiement'>; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: () => api.post(`/paiements/${p.id}/annuler`, { motif: motif.trim() }),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Paiement annulé', tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "Le paiement n'a pas pu être annulé.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (motif.trim() && !m.isPending) m.mutate() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">{money(p.montant)} ({modeLabel(p.mode_paiement)}) ne sera plus compté. La ligne reste visible{p.mode_paiement === 'avoir' ? ", et l'avoir du client lui est rendu" : ''}.</p>
        <Champ label="Pourquoi ?" requis Icone={StickyNote} autoFocus maxLength={500} placeholder="Saisi deux fois, chèque refusé…" value={motif} onChange={setMotif} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} annuler="Retour" enCours={m.isPending} desactive={!motif.trim()} danger libelle="Annuler le paiement" />
    </form>
  )
}

/** Corriger un paiement saisi avec une erreur (responsables). */
export function ModifierPaiementForm({ p, onDone, onCancel }: { p: PaiementLigne; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [montant, setMontant] = useState<number | null>(Number(p.montant))
  const [mode, setMode] = useState(p.mode_paiement)
  const [date, setDate] = useState(String(p.date_paiement).slice(0, 10))
  const [reference, setReference] = useState(p.reference ?? '')
  const [notes, setNotes] = useState(p.notes ?? '')
  const [statut, setStatut] = useState(p.statut)
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: () => api.put(`/paiements/${p.id}`, { montant, mode_paiement: mode, date_paiement: date, reference: reference.trim() || null, notes: notes.trim() || null, statut }),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Paiement corrigé', tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "Le paiement n'a pas pu être corrigé.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (montant && !m.isPending) { setErreur(''); m.mutate() } }}>
      <div className="space-y-4">
        {p.lot && <p className="text-sm text-gray-600 dark:text-gray-300">Ce paiement est réparti sur les achats du dossier : son montant et son mode ne se corrigent pas. Pour les changer, annulez-le et encaissez-le de nouveau.</p>}
        <GrilleChamps>
          <ChampMontant label="Montant" value={montant} onChange={setMontant} disabled={!!p.lot} />
          <ChampListe label="Mode" options={MODES} value={mode} onChange={setMode} disabled={!!p.lot} />
          <Champ label="Reçu le" type="date" max={auj()} value={date} onChange={setDate} />
          <Champ label="Référence" Icone={Hash} maxLength={100} value={reference} onChange={setReference} />
          <ChampListe label="État" options={[{ value: 'recu', label: 'Reçu' }, { value: 'en_attente', label: 'En attente' }]} value={statut} onChange={(v) => setStatut(v as PaiementLigne['statut'])} />
          <Champ label="Note interne" Icone={StickyNote} maxLength={500} value={notes} onChange={setNotes} />
        </GrilleChamps>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} annuler="Retour" enCours={m.isPending} desactive={!montant} />
    </form>
  )
}
