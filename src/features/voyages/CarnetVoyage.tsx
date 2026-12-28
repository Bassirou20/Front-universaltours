// src/features/voyages/CarnetVoyage.tsx
// Carnet de voyage du client : ouvrir le PDF, l'envoyer. Refait à chaque ouverture, donc toujours à jour.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { AlertTriangle, BookOpen, Mail } from '../../ui/icons'
import { useAgency } from '../../hooks/useAgency'
import { SectionFiche } from '../../ui/Fiche'
import { useToast } from '../../ui/Toasts'
import WhatsAppSendModal from '../../ui/WhatsAppSendModal'
import { ouvrirPdf, type Inscription } from './voyageShared'
import { toastErreur } from '../../lib/erreurs'

type Destinataire = { id: number; nom: string; prenom: string | null; telephone: string | null; email?: string | null } | null | undefined

/** Fenêtre d'envoi du carnet : joint en PDF par e-mail, à glisser soi-même dans la conversation WhatsApp. */
export function EnvoyerCarnet({ open, onClose, client, type, id, reference, voyage, date }: {
  open: boolean; onClose: () => void; client: Destinataire; type: 'carnet' | 'carnet_dossier'; id: number; reference: string; voyage?: string | null; date?: string | null
}) {
  const { agency } = useAgency()
  if (!open) return null
  return (
    <WhatsAppSendModal open onClose={onClose} defaultCanal="email" defaultTemplate="carnet" allowedTemplates={['carnet', 'custom']}
      context={{
        client: { id: client?.id ?? null, prenom: client?.prenom ?? null, nom: client?.nom ?? null, telephone: client?.telephone ?? null, email: client?.email },
        rappel: { detail: voyage ?? null, date: date ?? null }, agencyName: agency?.name, agencyPhone: agency?.phone ?? undefined,
      }}
      dossier={{ type: type === 'carnet' ? 'inscription' : 'dossier', id }}
      pieces={[{ type, id, label: `Carnet de voyage ${reference}` }]} />
  )
}

/** Sur la page d'une inscription confirmée. */
export function CarnetSection({ i }: { i: Inscription }) {
  const toast = useToast()
  const [pdf, setPdf] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const manque = i.carnet?.a_reserver ?? []
  const ouvrir = async () => {
    setPdf(true)
    try { await ouvrirPdf(`/inscriptions/${i.id}/carnet`) } catch (e) { toast.push(toastErreur("Le carnet de voyage n'a pas pu être ouvert", e)) }
    setPdf(false)
  }
  return (
    <SectionFiche titre="Carnet de voyage" Icone={BookOpen}>
      <div className="space-y-3">
        <p className="text-sm text-gray-600 dark:text-gray-300">Rendez-vous, programme, réservations et contacts du client, toujours à jour. Aucun prix n'y figure.</p>
        {manque.length > 0 && (
          <p className="flex items-start gap-2 text-[13px] text-[var(--ut-orange-texte)] dark:text-[#fdba74]">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>Pas encore réservé, donc absent du carnet : {manque.join(', ')}. <Link to={`/departs/${i.depart!.id}?onglet=prestations`} className="font-semibold underline">Voir les prestations</Link></span>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outlined" disabled={pdf} onClick={ouvrir} startIcon={pdf ? <CircularProgress size={16} color="inherit" /> : <BookOpen size={18} />}>Ouvrir</Button>
          <Button variant="outlined" onClick={() => setEnvoi(true)} startIcon={<Mail size={18} />}>Envoyer</Button>
        </div>
      </div>
      <EnvoyerCarnet open={envoi} onClose={() => setEnvoi(false)} client={i.client} type="carnet" id={i.id} reference={i.reference} voyage={i.depart?.voyage?.nom} date={i.depart?.date_depart} />
    </SectionFiche>
  )
}
