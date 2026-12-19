// src/features/voyages/InscriptionModal.tsx
// Inscrire, puis la suite sans quitter la page : confirmer sur WhatsApp, facture,
// client suivant ou fiche de l'inscription.
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import { ArrowRight, CheckCircle2, FileDown, MessageCircle, UserPlus } from '../../ui/icons'
import { money } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import type { ClientSel } from '../visas/ClientPicker'
import { dateFr, messageClient, ouvrirPdf, type Inscription } from './voyageShared'
import { InscriptionForm } from './InscriptionForm'
import { toastErreur, TOAST_NUMERO_INVALIDE } from '../../lib/erreurs'

type Props = { open: boolean; onClose: () => void; departId?: number; voyageId?: number; client?: ClientSel | null }

export function InscriptionModal({ open, onClose, departId, voyageId, client }: Props) {
  const navigate = useNavigate()
  const toast = useToast()
  const [fait, setFait] = useState<Inscription | null>(null)
  const [tour, setTour] = useState(0)
  const [dernierDepart, setDernierDepart] = useState<number | undefined>()
  useEffect(() => { if (open) { setFait(null); setDernierDepart(undefined); setTour((t) => t + 1) } }, [open])

  const taille = { minHeight: { xs: 44, sm: 40 } }
  const nom = fait ? [fait.client?.prenom, fait.client?.nom].filter(Boolean).join(' ') : ''
  return (
    <Modal open={open} onClose={onClose} title={fait ? (fait.statut === 'attente' ? "En liste d'attente" : 'Inscription enregistrée') : 'Inscrire un client'} widthClass="max-w-lg" guardUnsaved={!fait}>
      {!fait ? (
        <InscriptionForm key={tour} departId={departId} voyageId={voyageId} choixInitial={dernierDepart} client={tour > 1 && dernierDepart !== undefined ? null : client} onCancel={onClose} onDone={setFait} />
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="h-11 w-11 shrink-0 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center"><CheckCircle2 size={24} /></span>
            <div className="min-w-0">
              <div className="font-semibold text-gray-900 dark:text-gray-100">{nom}</div>
              <div className="text-sm text-gray-600 dark:text-gray-300">{fait.depart?.voyage?.nom}, {dateFr(fait.depart?.date_depart)}</div>
              <div className="text-[13px] text-gray-500 dark:text-gray-400">{fait.reference}, {fait.lignes.map((l) => `${l.libelle} (${l.quantite})`).join(', ')}</div>
            </div>
          </div>
          {fait.statut === 'inscrit' ? (
            <dl className="grid grid-cols-3 gap-2 text-center">
              {([['Total', fait.montant_total, ''], ['Encaissé', fait.paye, 'text-emerald-700 dark:text-emerald-300'], ['Reste', fait.reste, fait.reste > 0 ? 'text-red-700 dark:text-red-400' : '']] as const).map(([l, n, c]) => (
                <div key={l} className="rounded-[10px] bg-[#F3F6FB] px-2 py-2.5 dark:bg-[#151f35]"><dt className="text-[13px] text-gray-500 dark:text-gray-400">{l}</dt><dd className={`text-sm font-bold tabular-nums ${c}`}>{money(n)}</dd></div>
              ))}
            </dl>
          ) : <p className="text-sm text-gray-600 dark:text-gray-300">Vous serez prévenu dès qu'une place se libère.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {fait.client?.telephone && <Button variant="outlined" sx={taille} startIcon={<MessageCircle size={18} className="text-emerald-700 dark:text-emerald-300" />} onClick={() => { if (!openWhatsApp(fait.client!.telephone!, messageClient(fait))) toast.push(TOAST_NUMERO_INVALIDE) }}>Confirmer sur WhatsApp</Button>}
            {fait.facture && <Button variant="outlined" sx={taille} startIcon={<FileDown size={18} />} onClick={async () => { try { await ouvrirPdf(`/factures/${fait.facture!.id}/pdf`) } catch (e) { toast.push(toastErreur("La facture PDF n'a pas pu être ouverte", e)) } }}>Facture PDF</Button>}
            <Button variant="outlined" sx={taille} startIcon={<UserPlus size={18} />} onClick={() => { setDernierDepart(fait.depart?.id); setFait(null); setTour((t) => t + 1) }}>Inscrire un autre client</Button>
            <Button variant="contained" sx={taille} endIcon={<ArrowRight size={18} />} onClick={() => { onClose(); navigate(`/inscriptions/${fait.id}`) }}>Ouvrir l'inscription</Button>
          </div>
          <div className="text-right"><Button onClick={onClose}>Terminer</Button></div>
        </div>
      )}
    </Modal>
  )
}
