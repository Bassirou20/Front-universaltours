// src/ui/WhatsAppSendModal.tsx — fenêtre « Envoyer un message » : WhatsApp ou e-mail
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { LucideIcon } from './icons'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { Send, Edit3, CheckCircle2, ClipboardList, AlarmClock, Banknote, BookOpen, PenLine, Plane, BadgeAlert, Repeat, CalendarDays, FileText, Mail, MessageCircle, Paperclip, Tag } from './icons'
import { CaseACocher, CartesChoix, Champ, PiedFenetre } from './Champs'
import { Modal } from './Modal'
import { useToast } from './Toasts'
import { api } from '../lib/axios'
import { openWhatsApp, normalizePhone, signature, sujets, templates, type WhatsAppContext } from '../lib/whatsapp'
import { messageAvecLiens, partageFichiersPossible, partagerFichiers, preparerDocuments, surTelephone, type DocumentClient } from '../lib/partageDocuments'
import { phraseErreur } from '../lib/erreurs'
import { ERREUR_EMAIL, emailValide } from '../lib/saisie'
import { useAuth } from '../store/auth'
import { nomMembre } from './Createur'

export type Template = 'reservationConfirmed' | 'invoiceReminder' | 'factureEnvoi' | 'paymentReceived' | 'devis' | 'departProche' | 'echeance' | 'passeport' | 'relanceAnnee' | 'relanceCotation' | 'proposition' | 'carnet' | 'custom'

export type Canal = 'whatsapp' | 'email'

/** Document envoyé avec le message : PDF joint à l'e-mail, ou joint / mis en lien sur WhatsApp. */
export type PieceJointe = DocumentClient

/** Le dossier dont parle le message : l'e-mail part au nom du membre qui le suit. */
export type DossierMessage = { type: 'reservation' | 'visa' | 'inscription' | 'dossier' | 'facture' | 'cotation'; id: number }
type Signataire = { id: number; prenom: string | null; nom: string | null; recoit: boolean } | null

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

const cle = (p: PieceJointe) => `${p.type}-${p.id}`

export default function WhatsAppSendModal({
  open,
  onClose,
  defaultTemplate = 'reservationConfirmed',
  defaultCanal,
  context,
  allowedTemplates,
  pieces = [],
  dossier,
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
  dossier?: DossierMessage | null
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

  // Qui signe : sur WhatsApp, celui qui écrit (le message part de son téléphone) ; par e-mail,
  // celui qui suit le dossier. Le support Hironda ne signe jamais à la place de l'agence.
  const { user } = useAuth()
  const moi = user && user.role !== 'super_admin' ? nomMembre(user) || null : null
  const qui = useQuery({
    queryKey: ['signataire', clientId, dossier?.type ?? null, dossier?.id ?? null],
    queryFn: async () => (await api.get(`/clients/${clientId}/signataire`, { params: dossier ? { type: dossier.type, id: dossier.id } : {} })).data as { membre: Signataire },
    enabled: open && canal === 'email' && !!clientId,
    staleTime: 60_000,
  })
  const membre = qui.data?.membre
  const agent = canal === 'email' && qui.data ? (membre ? nomMembre(membre) || null : null) : moi
  const signe = useRef(agent)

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
    setMessage(fn ? fn({ ...context, agent }) : '')
  }, [template, open, JSON.stringify(context)])

  // Le signataire change avec le canal : seules les dernières lignes changent, le texte corrigé reste
  useEffect(() => {
    const avant = signature({ ...context, agent: signe.current })
    const apres = signature({ ...context, agent })
    signe.current = agent
    if (avant !== apres) setMessage((m) => m.endsWith(avant) ? m.slice(0, m.length - avant.length) + apres : m)
  }, [agent])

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
      dossier: dossier ? { type: dossier.type, id: dossier.id } : null,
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

  // WhatsApp : le document part avec le message. Le PDF est préparé dès l'ouverture, car la
  // fenêtre de partage du système ne s'ouvre qu'au moment même du clic.
  const choisis = pieces.filter((p) => joints.includes(cle(p)))
  // Lu à chaque ouverture : la fenêtre reste montée dans sa page
  const partage = useMemo(() => open && partageFichiersPossible(), [open])
  const telephone = useMemo(() => open && surTelephone(), [open])
  const parPartage = partage && telephone
  const docs = useQuery({
    queryKey: ['documents-partage', choisis.map(cle).join(','), partage],
    queryFn: () => preparerDocuments(choisis, partage),
    enabled: open && canal === 'whatsapp' && choisis.length > 0,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const docsPrets = choisis.length === 0 || !!docs.data
  const jours = docs.data?.[0]?.jours ?? 30

  const emailOK = emailValide(email)
  const pret = canal === 'whatsapp' ? phoneOK && !!message.trim() && docsPrets : !!clientId && !qui.isLoading && emailOK && !!sujet.trim() && !!message.trim()

  const parti = () => { onEnvoye?.('whatsapp', template); onClose() }
  const avecLien = () => { openWhatsApp(phone, messageAvecLiens(message, docs.data ?? [])); parti() }

  // Fenêtre de partage : le PDF et le message ensemble (téléphone, ou appli WhatsApp de l'ordinateur)
  const joindreFichier = async () => {
    try {
      if (await partagerFichiers(docs.data ?? [], message) === 'annule') return
      toast.push({ title: 'Document partagé', description: 'Le message est aussi copié : collez-le dans la conversation s’il n’apparaît pas sous le fichier.', tone: 'success' })
      parti()
    } catch {
      // Partage refusé par le navigateur : le lien vers le PDF fait le même travail
      toast.push({ title: 'Le fichier n’a pas pu être joint', description: 'Le message part avec un lien vers le document.', tone: 'info' })
      avecLien()
    }
  }

  const handleSend = () => {
    if (!pret) return
    if (canal === 'email') { setErreur(''); envoi.mutate(); return }
    if (choisis.length === 0) { openWhatsApp(phone, message); parti(); return }
    if (parPartage) { void joindreFichier(); return }
    avecLien()
  }

  return (
    <Modal open={open} onClose={onClose} title="Envoyer un message" widthClass="max-w-[600px]" guardUnsaved={false}>
      <div>
        <div className="space-y-4">
          <div className="space-y-1 text-sm text-gray-600 dark:text-gray-300">
            <p>À : <strong className="text-gray-900 dark:text-gray-100">{clientName}</strong></p>
            {canal === 'email' && qui.data && (
              <p>
                De : <strong className="text-gray-900 dark:text-gray-100">{[agent, context.agencyName].filter(Boolean).join(', ')}</strong>.{' '}
                {!membre || membre.id === user?.id
                  ? membre?.recoit ? "Les réponses vous arrivent, ainsi qu'à l'agence." : "Les réponses arrivent à l'agence."
                  : `${agent} suit ce dossier : les réponses ${membre.recoit ? "lui arrivent, ainsi qu'à l'agence" : "arrivent à l'agence"}.`}
              </p>
            )}
          </div>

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
                erreur={email.trim() && !emailOK ? ERREUR_EMAIL : undefined}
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
              ? 'Astuce : *texte* pour mettre en gras. Les coordonnées de l’agence sont ajoutées en bas de l’e-mail.'
              : `Astuce : *texte* pour mettre en gras, _texte_ pour l'italique. ${message.length} caractères.`} />

          {pieces.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="label flex items-center gap-1.5"><Paperclip size={16} /> {canal === 'email' ? 'Pièces jointes' : 'Documents envoyés avec le message'}</legend>
              {pieces.map((p) => (
                <CaseACocher key={cle(p)} label={`${p.label} (PDF)`} checked={joints.includes(cle(p))}
                  onChange={(oui) => setJoints((j) => oui ? [...j, cle(p)] : j.filter((k) => k !== cle(p)))} />
              ))}
              {canal === 'whatsapp' && choisis.length > 0 && (
                <p className="mt-1 text-[13px] leading-snug text-gray-600 dark:text-gray-300">
                  {docs.isFetching && !docs.data ? 'Préparation du document…'
                    : parPartage ? `Le PDF part avec le message : choisissez WhatsApp, puis la conversation de ${clientName}.`
                    : `WhatsApp Web ne reçoit pas de fichier venant d'un site : le message contient un lien vers le PDF, que le client ouvre d'un geste (lien valable ${jours} jours).`}
                </p>
              )}
            </fieldset>
          )}

          {canal === 'whatsapp' && docs.isError && (
            <Alert severity="error" sx={{ borderRadius: '10px' }}
              action={<Button color="inherit" size="small" onClick={() => docs.refetch()}>Réessayer</Button>}>
              {phraseErreur(docs.error, 'Le document n’a pas pu être préparé.')}
            </Alert>
          )}

          {erreur && <Alert severity="error" sx={{ borderRadius: '10px' }}>{erreur}</Alert>}
        </div>
        <PiedFenetre>
          <Button variant="outlined" onClick={onClose} sx={{ minHeight: 40 }}>Annuler</Button>
          {/* Ordinateur avec l'appli WhatsApp : le PDF lui-même, par la fenêtre de partage */}
          {canal === 'whatsapp' && choisis.length > 0 && partage && !parPartage && (
            <Button variant="outlined" onClick={() => void joindreFichier()} disabled={!pret} startIcon={<Paperclip size={18} />} sx={{ minHeight: 40 }}>
              Joindre le PDF (appli WhatsApp)
            </Button>
          )}
          <Button variant="contained" onClick={handleSend} disabled={!pret || envoi.isPending} startIcon={canal === 'email' ? <Mail size={18} /> : <Send size={18} />} sx={{ minHeight: 40, px: 2.5 }}>
            {canal === 'email' ? (envoi.isPending ? 'Envoi…' : 'Envoyer l’e-mail')
              : choisis.length > 0 && !docsPrets ? 'Préparation…'
              : parPartage && choisis.length > 0 ? 'Envoyer sur WhatsApp' : 'Ouvrir WhatsApp'}
          </Button>
        </PiedFenetre>
      </div>
    </Modal>
  )
}
