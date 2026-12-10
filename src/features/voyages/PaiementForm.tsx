// src/features/voyages/PaiementForm.tsx — encaisser une inscription, depuis sa fiche ou la liste d'un départ
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Check, Hash } from '../../ui/icons'
import { ActionLibelle, Champ, ChampMontant, ErreurFormulaire, Pastilles, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { money } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { errorMessage } from '../visas/visaShared'
import { useAvoirClient, useRafraichir, type Inscription } from './voyageShared'

type Props = { id: number; clientId?: number | null; reste: number; onDone: (i: Inscription) => void; onCancel: () => void; onErreur?: () => void }

export function PaiementForm({ id, clientId, reste, onDone, onCancel, onErreur }: Props) {
  const toast = useToast()
  const rafraichir = useRafraichir()
  const a = useAvoirClient(clientId)
  const avoir = a.solde
  const [montant, setMontant] = useState<number | null>(reste)
  const [mode, setMode] = useState('especes')
  const [reference, setReference] = useState('')
  const [erreur, setErreur] = useState('')
  // Payer par avoir : jamais plus que l'avoir disponible, ajusté dès que le solde est connu
  const [plafonne, setPlafonne] = useState(false)
  if (mode === 'avoir' && !plafonne && !a.chargement) {
    setPlafonne(true)
    if (avoir > 0) setMontant(Math.min(montant ?? reste, reste, avoir))
    else setMode('especes')
  }
  const avoirEnRoute = mode === 'avoir' && a.chargement
  const max = mode === 'avoir' ? Math.min(reste, avoir) : reste
  const trop = !avoirEnRoute && (montant ?? 0) > max

  const m = useMutation({
    mutationFn: async () => (await api.post(`/inscriptions/${id}/encaisser`, { montant, mode_paiement: mode, reference: reference.trim() || null })).data as Inscription,
    onSuccess: (i) => { rafraichir(); toast.push({ title: i.reste > 0 ? `${money(montant)} encaissés, reste ${money(i.reste)}` : 'Inscription entièrement payée', tone: 'success' }); onDone(i) },
    onError: (e) => { setErreur(errorMessage(e, "Le paiement n'a pas pu être enregistré.")); onErreur?.() },
  })
  const moitie = Math.round(reste / 2)

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!montant || trop || avoirEnRoute || m.isPending) return; setErreur(''); m.mutate() }}>
      <div className="space-y-4">
        <ChampMontant label="Montant" grand autoFocus value={montant} onChange={setMontant}
          actions={<>
            {reste >= 2 && <ActionLibelle onClick={() => setMontant(Math.min(moitie, max))}>La moitié</ActionLibelle>}
            <ActionLibelle onClick={() => setMontant(max)}>Tout</ActionLibelle>
          </>}
          erreur={trop && (mode === 'avoir' ? `L'avoir disponible est de ${money(avoir)}.` : `Le reste à payer est de ${money(reste)}.`)} />
        <Pastilles label="Mode de paiement" value={mode}
          options={a.options}
          onChange={(v) => { setMode(v); if (v === 'avoir') setPlafonne(false) }}
          aide={avoirEnRoute ? "Recherche de l'avoir du client…"
            : avoir > 0 && mode !== 'avoir' ? <span className="text-emerald-700 dark:text-emerald-300">Ce client a {money(avoir)} d'avoir à utiliser.</span> : undefined} />
        <Champ label="Référence" Icone={Hash} placeholder="Facultatif" maxLength={100} value={reference} onChange={setReference} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} annuler="Fermer" enCours={m.isPending} desactive={!montant || trop || avoirEnRoute} orange IconeAction={Check}
        libelle={`Encaisser ${money(montant ?? 0)}`} />
    </form>
  )
}
