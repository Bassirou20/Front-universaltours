// src/features/factures/AnnulationDossier.tsx
// Annuler une réservation ou une demande de visa, et rendre l'argent au client.
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import { StickyNote, Wallet } from '../../ui/icons'
import { ActionLibelle, Champ, ChampListe, ChampMontant, ChoixRadio, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { money } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { errorMessage } from '../visas/visaShared'
import { MODES_SANS_AVOIR } from '../voyages/voyageShared'
import { useRafraichirArgent } from './factureShared'

type Corps = { penalite: number; motif: string | null; retour?: 'avoir' | 'remboursement'; mode_remboursement?: string }
type Props = { prix: number; paye: number; quoi: string; envoyer: (body: Corps) => Promise<unknown>; onDone: () => void; onCancel: () => void }

export function AnnulationDossier({ prix, paye, quoi, envoyer, onDone, onCancel }: Props) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [motif, setMotif] = useState('')
  const [penalite, setPenalite] = useState<number | null>(null)
  const [retour, setRetour] = useState<'avoir' | 'remboursement'>('avoir')
  const [mode, setMode] = useState('especes')
  const [erreur, setErreur] = useState('')
  const p = penalite ?? 0
  const trop = p > prix
  const aRendre = Math.max(0, paye - p)
  const resteDu = Math.max(0, p - paye)
  const m = useMutation({
    mutationFn: () => envoyer({ penalite: p, motif: motif.trim() || null, ...(aRendre > 0.5 ? { retour, ...(retour === 'remboursement' ? { mode_remboursement: mode } : {}) } : {}) }),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Annulation enregistrée', tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "L'annulation n'a pas pu être enregistrée.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!trop && !m.isPending) { setErreur(''); m.mutate() } }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">{quoi} Le client a payé <strong className="tabular-nums">{money(paye)}</strong> sur {money(prix)}.</p>
        <Champ label="Motif" Icone={StickyNote} maxLength={500} autoFocus value={motif} onChange={setMotif} />
        {prix > 0 && (
          <ChampMontant label="Pénalité gardée" className="sm:max-w-[260px]" value={penalite} onChange={setPenalite} zeroVide
            actions={[25, 50, 100].map((x) => <ActionLibelle key={x} onClick={() => setPenalite(Math.round((prix * x) / 100))}>{x} %</ActionLibelle>)}
            erreur={trop && `La pénalité ne peut pas dépasser ${money(prix)}.`} />
        )}
        {!trop && aRendre > 0.5 && (
          <SectionFiche titre={`À rendre au client : ${money(aRendre)}`} Icone={Wallet}>
            <div className="space-y-3">
              <ChoixRadio value={retour} onChange={setRetour} options={[
                { value: 'avoir', label: 'En avoir', aide: 'Utilisable sur une prochaine facture.' },
                { value: 'remboursement', label: 'Remboursement', aide: "L'argent sort de la caisse." },
              ]} />
              {retour === 'remboursement' && <ChampListe label="Mode de remboursement" options={MODES_SANS_AVOIR} value={mode} onChange={setMode} />}
            </div>
          </SectionFiche>
        )}
        {!trop && resteDu > 0.5 && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Le client devra encore {money(resteDu)} de pénalité.</Alert>}
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} annuler="Retour" enCours={m.isPending} desactive={trop} danger libelle="Confirmer l'annulation" />
    </form>
  )
}
