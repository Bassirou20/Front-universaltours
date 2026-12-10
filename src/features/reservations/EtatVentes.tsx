// src/features/reservations/EtatVentes.tsx
// L'état des ventes du mois, au format du fichier Excel tenu jusqu'ici par l'agence :
// une ligne par vente (billets, hôtels, voitures, visas, voyages), prix d'achat, frais,
// et ce qui a été encaissé, par moyen de paiement. Réservé aux responsables.
import React, { useState } from 'react'
import Alert from '@mui/material/Alert'
import { CalendarDays } from '../../ui/icons'
import { ChampListe, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { errorMessage, downloadBlob } from '../visas/visaShared'
import { LogoExcel } from '../../ui/Logos'

export function EtatVentes({ listeMois, moisInitial, onClose }: {
  listeMois: { value: string; label: string }[]; moisInitial?: string; onClose: () => void
}) {
  const [mois, setMois] = useState(moisInitial || listeMois[0]?.value || '')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  const telecharger = async () => {
    setEnCours(true); setErreur('')
    try {
      const res = await api.get('/rapports/etat-ventes', { params: { mois }, responseType: 'blob' })
      downloadBlob(res.data, `etat-des-ventes-${mois}.xlsx`)
      onClose()
    } catch (e) {
      setErreur(errorMessage(e, "L'état des ventes n'a pas pu être préparé."))
    } finally { setEnCours(false) }
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (mois && !enCours) void telecharger() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-200">
          Une ligne par vente du mois, avec le prix d'achat, les frais de l'agence, le prix de vente et ce qui a été encaissé
          (espèces, chèque, Wave ou Orange Money, virement, avoir). Les totaux sont calculés en bas du fichier.
        </p>
        <ChampListe label="Mois" Icone={CalendarDays} className="sm:max-w-xs" value={mois} onChange={setMois} disabled={enCours} options={listeMois} />
        <Alert severity="info" sx={{ borderRadius: '10px' }}>Ce fichier contient vos prix d'achat : il est à garder au sein de l'agence, jamais à envoyer à un client.</Alert>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onClose} annuler="Fermer" enCours={enCours} desactive={!mois} IconeAction={LogoExcel} libelle="Télécharger" />
    </form>
  )
}

export default EtatVentes
