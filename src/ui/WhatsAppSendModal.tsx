// src/ui/WhatsAppSendModal.tsx
import { useEffect, useMemo, useState } from 'react'
import type { LucideIcon } from './icons'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { Send, Edit3, CheckCircle2, ClipboardList, AlarmClock, Banknote, PenLine, Plane, BadgeAlert, Repeat, CalendarDays } from './icons'
import { CartesChoix, Champ, PiedFenetre } from './Champs'
import { Modal } from './Modal'
import { openWhatsApp, normalizePhone, templates, type WhatsAppContext } from '../lib/whatsapp'

export type Template = 'reservationConfirmed' | 'invoiceReminder' | 'paymentReceived' | 'devis' | 'departProche' | 'echeance' | 'passeport' | 'relanceAnnee' | 'custom'

const TEMPLATE_OPTIONS: Array<{ key: Template; label: string; hint: string; Icon: LucideIcon }> = [
  { key: 'reservationConfirmed', label: 'Confirmation de réservation', hint: 'Confirme une nouvelle résa au client', Icon: CheckCircle2 },
  { key: 'devis',                label: 'Envoyer un devis',            hint: 'Propose le devis avant confirmation', Icon: ClipboardList },
  { key: 'invoiceReminder',      label: 'Rappel facture impayée',      hint: 'Relance pour facture en attente', Icon: AlarmClock },
  { key: 'paymentReceived',      label: 'Confirmation de paiement',    hint: 'Accusé de réception d\'un paiement', Icon: Banknote },
  { key: 'departProche',         label: 'Reste à payer avant le départ', hint: 'Rappelle le solde avant le voyage', Icon: Plane },
  { key: 'echeance',             label: 'Échéance de paiement',        hint: 'Rappelle un versement prévu', Icon: CalendarDays },
  { key: 'passeport',            label: 'Passeport à renouveler',      hint: 'Prévient que le passeport sera trop court', Icon: BadgeAlert },
  { key: 'relanceAnnee',         label: 'Relance de l’an dernier',     hint: 'Propose un nouveau voyage', Icon: Repeat },
  { key: 'custom',               label: 'Message libre',               hint: 'Écrivez votre propre message', Icon: PenLine },
]

export default function WhatsAppSendModal({
  open,
  onClose,
  defaultTemplate = 'reservationConfirmed',
  context,
  allowedTemplates,
}: {
  open: boolean
  onClose: () => void
  defaultTemplate?: Template
  context: WhatsAppContext & { montantRecu?: number }
  /** Restreint la liste des templates affichés (par ex. ['invoiceReminder'] pour la page Factures) */
  allowedTemplates?: Template[]
}) {
  const [template, setTemplate] = useState<Template>(defaultTemplate)
  const [message, setMessage] = useState('')
  const phone = context.client?.telephone || ''
  const phoneOK = !!normalizePhone(phone)

  // Les modèles des rappels ont besoin de leur contexte (date, montant, passeport) :
  // seulement quand la page les demande.
  const visibleOptions = useMemo(
    () => allowedTemplates && allowedTemplates.length > 0
      ? TEMPLATE_OPTIONS.filter((o) => allowedTemplates.includes(o.key))
      : TEMPLATE_OPTIONS.filter((o) => !['departProche', 'echeance', 'passeport', 'relanceAnnee'].includes(o.key)),
    [allowedTemplates]
  )

  // Recalcule le message à chaque changement de template ou de contexte
  useEffect(() => {
    if (!open) return
    if (template === 'custom') return // ne touche pas au message libre
    const fn = (templates as any)[template]
    setMessage(fn ? fn(context) : '')
  }, [template, open, JSON.stringify(context)])

  // Reset à l'ouverture
  useEffect(() => {
    if (open) setTemplate(defaultTemplate)
  }, [open, defaultTemplate])

  const clientName = [context.client?.prenom, context.client?.nom].filter(Boolean).join(' ') || 'client sans nom'

  const handleSend = () => {
    if (!phoneOK || !message.trim()) return
    openWhatsApp(phone, message)
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Envoyer un message WhatsApp" widthClass="max-w-[560px]" guardUnsaved={false}>
      <div>
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            À : <strong className="text-gray-900 dark:text-gray-100">{clientName}</strong>{phone ? `, ${phone}` : ''}
          </p>
          {!phoneOK && (
            <Alert severity="warning" sx={{ borderRadius: '10px' }}>
              Aucun numéro de téléphone valide pour ce client. Ajoutez un numéro depuis sa fiche.
            </Alert>
          )}
          <CartesChoix label="Modèle de message" value={template} onChange={setTemplate}
            options={visibleOptions.map((o) => ({ value: o.key, label: o.label, aide: o.hint, Icone: o.Icon }))} />
          <Champ label="Message" Icone={Edit3} lignes={10} value={message} onChange={setMessage} placeholder="Écrivez votre message ici…"
            aide={`Astuce : *texte* pour mettre en gras, _texte_ pour l'italique. ${message.length} caractères.`} />
        </div>
        <PiedFenetre>
          <Button variant="outlined" onClick={onClose} sx={{ minHeight: 40 }}>Annuler</Button>
          <Button variant="contained" onClick={handleSend} disabled={!phoneOK || !message.trim()} startIcon={<Send size={18} />} sx={{ minHeight: 40, px: 2.5 }}>
            Ouvrir WhatsApp
          </Button>
        </PiedFenetre>
      </div>
    </Modal>
  )
}
