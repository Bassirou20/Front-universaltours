// src/features/reservations/PenaltyModal.tsx
// Annuler une réservation (pénalité et argent rendu), ou facturer une pénalité sans l'annuler.
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { StickyNote } from '../../ui/icons'
import { Champ, ChampListe, ChampMontant, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { errorMessage } from '../visas/visaShared'
import { AnnulationDossier } from '../factures/AnnulationDossier'
import { payeDe } from '../factures/argent'
import { useRafraichirArgent } from '../factures/factureShared'

type Props = {
  open: boolean; onClose: () => void
  reservation: { id: number; reference?: string | null; montant_total?: number | string | null; factures?: any } | null
  /** Vrai : annuler la réservation. Faux : pénalité facturée, la réservation continue. */
  withCancel?: boolean
  onSuccess?: () => void
}

export default function PenaltyModal({ open, onClose, reservation: r, withCancel = true, onSuccess }: Props) {
  const fini = () => { onClose(); onSuccess?.() }
  const factures: any[] = Array.isArray(r?.factures) ? r!.factures : []
  const paye = factures.filter((f) => f.statut !== 'annule' && f.nature !== 'penalite').reduce((s, f) => s + payeDe(f), 0)
  return (
    <Modal open={open && !!r} onClose={onClose} title={withCancel ? `Annuler ${r?.reference ?? 'la réservation'} ?` : 'Facturer une pénalité'} widthClass="max-w-md">
      {open && r && (withCancel
        ? <AnnulationDossier prix={Number(r.montant_total) || 0} paye={paye} quoi="La réservation passe en « Annulée » et sa dépense d'achat est retirée." envoyer={(b) => api.post(`/reservations/${r.id}/annuler`, b)} onDone={fini} onCancel={onClose} />
        : <Penalite id={r.id} onDone={fini} onCancel={onClose} />)}
    </Modal>
  )
}

function Penalite({ id, onDone, onCancel }: { id: number; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [type, setType] = useState('modification')
  const [montant, setMontant] = useState<number | null>(null)
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: () => api.post(`/reservations/${id}/penalize`, { type, montant, motif: motif.trim() || null, traitement: 'facture_separee', cancel: false }),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Pénalité facturée', tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "La pénalité n'a pas pu être enregistrée.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (montant && !m.isPending) { setErreur(''); m.mutate() } }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">La réservation continue. Une facture de pénalité est créée, à payer sous 15 jours.</p>
        <ChampListe label="Raison" value={type} onChange={setType} options={[
          { value: 'modification', label: 'Modification (date, nom, vol)' },
          { value: 'no_show', label: 'Client absent au départ' },
          { value: 'autre', label: 'Autre' },
        ]} />
        <ChampMontant label="Montant" requis className="sm:max-w-[260px]" autoFocus value={montant} onChange={setMontant} zeroVide />
        <Champ label="Précision" Icone={StickyNote} maxLength={500} value={motif} onChange={setMotif} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} annuler="Retour" enCours={m.isPending} desactive={!montant} libelle="Facturer la pénalité" />
    </form>
  )
}
