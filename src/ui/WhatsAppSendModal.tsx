// src/ui/WhatsAppSendModal.tsx — fenêtre « Envoyer un message » : WhatsApp ou e-mail
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { LucideIcon } from './icons'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { Send, Edit3, CheckCircle2, ClipboardList, AlarmClock, Banknote, BookOpen, PenLine, Plane, BadgeAlert, Repeat, CalendarDays, FileText, Mail, MessageCircle, Paperclip, Tag } from './icons'
import { CaseACocher, CartesChoix, Champ, PiedFenetre } from './Champs'
import { Modal } from './Modal'
import { useToast } from './Toasts'
import { api } from '../lib/axios'
import { openWhatsApp, normalizePhone, sujets, templates, type WhatsAppContext } from '../lib/whatsapp'
import { phraseErreur } from '../lib/erreurs'

export type Template = 'reservationConfirmed' | 'invoiceReminder' | 'factureEnvoi' | 'paymentReceived' | 'devis' | 'departProche' | 'echeance' | 'passeport' | 'relanceAnnee' | 'relanceCotation' | 'proposition' | 'carnet' | 'custom'

export type Canal = 'whatsapp' | 'email'

/** Document joint en PDF quand le message part par e-mail. */
export type PieceJointe = { type: 'facture' | 'recu' | 'devis' | 'cotation' | 'carnet' | 'carnet_dossier' | 'bon_reservation'; id: number; label: string }

const TEMPLATE_OPTIONS: Array<{ key: Template; label: string; hint: string; Icon: LucideIcon }> = [
  { key: 'reservationConfirmed', label: 'Confirmation de réservation', hint: 'Confirme une nouvelle résa au client', Icon: CheckCircle2 },
  { key: 'devis',                label: 'Envoyer un devis',            hint: 'Propose le devis avant confirmation', Icon: ClipboardList },
  { key: 'factureEnvoi',         label: 'Envoyer la facture',          hint: 'La facture, son montant et le reste à payer', Icon: FileText },
  { key: 'invoiceReminder',      label: 'Rappel facture impayée',      hint: 'Relance pour facture en attente', Icon: AlarmClock },
  { key: 'paymentReceived',      label: 'Confirmation de paiement',    hint: 'Accusé de réception d\'un paiement', Icon: Banknote },
  { key: 'departProche',         label: 'Reste à payer avant le départ', hint: 'Rappelle le solde avant le voyage', Icon: Plane },
  { key: 'echeance',             label: 'Échéance de paiement',        hint: 'Rappelle un versement prévu', Icon: CalendarDays },
  { key: 'passeport',            label: 'Passeport à renouveler',      hint: 'Prévient que le passeport sera trop court', Icon: BadgeAlert },
  { key: 'relanceAnnee',         label: 'Relance de l’an dernier',     hint: 'Propose un nouveau voyage', Icon: Repeat },
  { key: 'proposition',          label: 'Envoyer la proposition',      hint: 'Le prix total et le lien vers sa page', Icon: ClipboardList },
  { key: 'relanceCotation',      label: 'Relance d’une proposition',   hint: 'Demande si la proposition convient', Icon: ClipboardList },
  { key: 'carnet',               label: 'Carnet de voyage',            hint: 'Programme, réservations et contacts', Icon: BookOpen },
  { key: 'custom',               label: 'Message libre',               hint: 'Écrivez votre propre message', Icon: PenLine },
]

const emailValide = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim())
const cle = (p: PieceJointe) => `${p.type}-${p.id}`

export default function WhatsAppSendModal({
  open,
  onClose,
  defaultTemplate = 'reservationConfirmed',
  defaultCanal,
  context,
  allowedTemplates,
  pieces = [],
  onEnvoye,
}: {
  open: boolean
  onClose: () => void
  /** Appelé quand le message part (WhatsApp ouvert, ou e-mail envoyé) */
  onEnvoye?: (canal: Canal, modele: Template) => void
  defaultTemplate?: Template
  /** Canal proposé à l'ouverture ; sinon WhatsApp quand le client a un numéro, e-mail sinon */
  defaultCanal?: Canal
  context: WhatsAppContext & { montantRecu?: number }
  /** Restreint la liste des templates affichés (par ex. ['invoiceReminder'] pour la page Factures) */
  allowedTemplates?: Template[]
  /** Documents que l'e-mail peut joindre en PDF (facture, reçu, devis, proposition) */
  pieces?: PieceJointe[]
}) {
  const toast = useToast()
  const qc = useQueryClient()
  const [template, setTemplate] = useState<Template>(defaultTemplate)
  const [message, setMessage] = useState('')
  const phone = context.client?.telephone || ''
  const phoneOK = !!normalizePhone(phone)
  const clientId = context.client?.id ?? null

  // L'adresse e-mail du client : celle du contexte, sinon celle de sa fiche
  const fiche = useQuery({
    queryKey: ['client', clientId, 'email'],
    queryFn: async () => (await api.get(`/clients/${clientId}`)).data as { email?: string | null },
    enabled: open && !!clientId && context.client?.email === undefined,
    staleTime: 60_000,
  })
  const emailFiche = (context.client?.email ?? fiche.data?.email ?? '') || ''

  const [canal, setCanal] = useState<Canal>(defaultCanal ?? (phoneOK || !clientId ? 'whatsapp' : 'email'))
  const [email, setEmail] = useState('')
  const [enregistrer, setEnregistrer] = useState(true)
  const [sujet, setSujet] = useState('')
  const [joints, setJoints] = useState<string[]>(pieces.map(cle))
  const [erreur, setErreur] = useState('')

  // Les modèles des rappels ont besoin de leur contexte (date, montant, passeport) :
  // seulement quand la page les demande.
  const visibleOptions = useMemo(
    () => allowedTemplates && allowedTemplates.length > 0
      ? TEMPLATE_OPTIONS.filter((o) => allowedTemplates.includes(o.key))
      : TEMPLATE_OPTIONS.filter((o) => !['departProche', 'echeance', 'passeport', 'relanceAnnee', 'factureEnvoi', 'proposition', 'carnet'].includes(o.key)),
    [allowedTemplates]
  )

  // Recalcule le message et l'objet à chaque changement de template ou de contexte
  useEffect(() => {
    if (!open) return
    const s = sujets[template]
    setSujet(s ? s(context) : '')
    if (template === 'custom') return // ne touche pas au message libre
    const fn = (templates as any)[template]
    setMessage(fn ? fn(context) : '')
  }, [template, open, JSON.stringify(context)])

  // Reset à l'ouverture
  useEffect(() => {
    if (!open) return
    setTemplate(defaultTemplate)
    setCanal(defaultCanal ?? (phoneOK || !clientId ? 'whatsapp' : 'email'))
    setJoints(pieces.map(cle))
    setErreur('')
  }, [open, defaultTemplate])

  // L'adresse de la fiche arrive après l'ouverture : on la reprend tant que rien n'a été saisi
  useEffect(() => { if (open) setEmail((e) => e || emailFiche) }, [open, emailFiche])

  // Certaines pages donnent déjà le nom complet dans « nom » : on ne répète pas le prénom
  const prenomC = context.client?.prenom?.trim() ?? ''
  const nomC = context.client?.nom?.trim() ?? ''
  const clientName = (prenomC && nomC.toLowerCase().startsWith(prenomC.toLowerCase()) ? nomC : [prenomC, nomC].filter(Boolean).join(' ')) || 'client sans nom'
  const nouvelleAdresse = email.trim() !== '' && email.trim().toLowerCase() !== emailFiche.trim().toLowerCase()

  const envoi = useMutation({
    mutationFn: async () => (await api.post(`/clients/${clientId}/email`, {
      email: email.trim(),
      enregistrer: nouvelleAdresse && enregistrer,
      sujet: sujet.trim(),
      message,
      pieces: pieces.filter((p) => joints.includes(cle(p))).map(({ type, id }) => ({ type, id })),
    })).data as { message: string },
    onSuccess: (d) => {
      if (nouvelleAdresse && enregistrer) qc.invalidateQueries({ queryKey: ['client', clientId] })
      toast.push({ title: d.message || 'E-mail envoyé', tone: 'success' })
      onEnvoye?.('email', template)
      onClose()
    },
    onError: (x: any) => setErreur(phraseErreur(x, "L'e-mail n'est pas parti.")),
  })

  const emailOK = emailValide(email)
  const pret = canal === 'whatsapp' ? phoneOK && !!message.trim() : !!clientId && emailOK && !!sujet.trim() && !!message.trim()

  const handleSend = () => {
    if (!pret) return
    if (canal === 'email') { setErreur(''); envoi.mutate(); return }
    openWhatsApp(phone, message)
    onEnvoye?.('whatsapp', template)
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Envoyer un message" widthClass="max-w-[600px]" guardUnsaved={false}>
      <div>
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            À : <strong className="text-gray-900 dark:text-gray-100">{clientName}</strong>
          </p>

          <CartesChoix label="Envoyer par" value={canal} onChange={(c) => { setCanal(c); setErreur('') }} options={[
            { value: 'whatsapp', label: 'WhatsApp', aide: phoneOK ? phone : 'Pas de numéro sur la fiche', Icone: MessageCircle },
            { value: 'email', label: 'E-mail', aide: !clientId ? 'Fiche client introuvable' : emailFiche || 'Adresse à saisir', Icone: Mail, disabled: !clientId },
          ]} />

          {canal === 'whatsapp' && !phoneOK && (
            <Alert severity="warning" sx={{ borderRadius: '10px' }}>
              Aucun numéro de téléphone valide pour ce client. Ajoutez un numéro depuis sa fiche, ou envoyez le message par e-mail.
            </Alert>
          )}

          {canal === 'email' && (
            <>
              <Champ label="Adresse e-mail du client" Icone={Mail} type="email" requis value={email} onChange={setEmail} placeholder="client@exemple.com"
                erreur={email.trim() && !emailOK ? "Cette adresse n'est pas valide." : undefined}
                aide={fiche.isLoading ? 'Recherche de l’adresse sur la fiche…' : !emailFiche ? 'Aucune adresse sur la fiche de ce client.' : undefined} />
              {nouvelleAdresse && emailOK && (
                <CaseACocher label={emailFiche ? 'Remplacer l’adresse de la fiche par celle-ci' : 'Enregistrer cette adresse sur la fiche du client'}
                  checked={enregistrer} onChange={setEnregistrer} />
              )}
            </>
          )}

          <CartesChoix label="Modèle de message" value={template} onChange={setTemplate}
            options={visibleOptions.map((o) => ({ value: o.key, label: o.label, aide: o.hint, Icone: o.Icon }))} />

          {canal === 'email' && <Champ label="Objet" Icone={Tag} requis value={sujet} onChange={setSujet} maxLength={150} />}

          <Champ label="Message" Icone={Edit3} lignes={10} value={message} onChange={setMessage} placeholder="Écrivez votre message ici…"
            aide={canal === 'email'
              ? 'Astuce : *texte* pour mettre en gras. Les coordonnées de l’agence sont ajoutées en bas de l’e-mail, et les réponses arrivent chez vous.'
              : `Astuce : *texte* pour mettre en gras, _texte_ pour l'italique. ${message.length} caractères.`} />

          {canal === 'whatsapp' && template === 'carnet' && (
            <Alert severity="info" sx={{ borderRadius: '10px' }}>WhatsApp n'envoie que le texte : ouvrez le carnet, puis joignez le PDF dans la conversation.</Alert>
          )}

          {canal === 'email' && pieces.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="label flex items-center gap-1.5"><Paperclip size={16} /> Pièces jointes</legend>
              {pieces.map((p) => (
                <CaseACocher key={cle(p)} label={`${p.label} (PDF)`} checked={joints.includes(cle(p))}
                  onChange={(oui) => setJoints((j) => oui ? [...j, cle(p)] : j.filter((k) => k !== cle(p)))} />
              ))}
            </fieldset>
          )}

          {erreur && <Alert severity="error" sx={{ borderRadius: '10px' }}>{erreur}</Alert>}
        </div>
        <PiedFenetre>
          <Button variant="outlined" onClick={onClose} sx={{ minHeight: 40 }}>Annuler</Button>
          <Button variant="contained" onClick={handleSend} disabled={!pret || envoi.isPending} startIcon={canal === 'email' ? <Mail size={18} /> : <Send size={18} />} sx={{ minHeight: 40, px: 2.5 }}>
            {canal === 'email' ? (envoi.isPending ? 'Envoi…' : 'Envoyer l’e-mail') : 'Ouvrir WhatsApp'}
          </Button>
        </PiedFenetre>
      </div>
    </Modal>
  )
}
