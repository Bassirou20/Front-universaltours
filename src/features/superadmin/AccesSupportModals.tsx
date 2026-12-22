// src/features/superadmin/AccesSupportModals.tsx
// Super-admin : demander au propriétaire d'entrer dans son agence (motif et durée), suivre
// la réponse, rendre l'accès ; et écrire un e-mail au propriétaire.
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { Hourglass, LogIn, Mail, Send, ShieldCheck, StickyNote } from '../../ui/icons'
import { Modal } from '../../ui/Modal'
import { Champ, Pastilles, PiedFenetre, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { useToast } from '../../ui/Toasts'
import { toastErreur } from '../../lib/erreurs'
import { dureeFr, momentFr, type AccesSupport } from '../agency/accesSupport'
import type { Agency } from './saShared'

export const cleAcces = (id: number) => ['super-admin', 'acces', id] as const

/** Accès en cours (demande en attente ou accès ouvert) du super-admin à une agence. */
export async function lireAcces(id: number): Promise<AccesSupport | null> {
  return (await api.get<{ acces: AccesSupport | null }>(`/super-admin/agencies/${id}/acces`)).data.acces
}

type Duree = '1' | '4' | '24'

export function DemandeAccesModal({ agency, onClose, onEntrer }: { agency: Agency | null; onClose: () => void; onEntrer: (a: Agency) => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [motif, setMotif] = useState('')
  const [duree, setDuree] = useState<Duree>('4')
  const [essai, setEssai] = useState(false)

  useEffect(() => { if (agency) { setMotif(''); setDuree('4'); setEssai(false) } }, [agency])

  const q = useQuery({
    queryKey: cleAcces(agency?.id ?? 0),
    enabled: !!agency,
    refetchInterval: 20_000,
    queryFn: () => lireAcces(agency!.id),
  })
  const acces = q.data ?? null
  const relire = () => qc.invalidateQueries({ queryKey: cleAcces(agency?.id ?? 0) })

  const demander = useMutation({
    mutationFn: async () => (await api.post(`/super-admin/agencies/${agency!.id}/acces`, { motif: motif.trim(), duree_heures: Number(duree) })).data,
    onSuccess: (d) => {
      relire()
      const qui = (d.destinataires as string[] | undefined)?.join(', ')
      toast.push({ tone: 'success', title: 'Demande envoyée', description: qui ? `${qui} est prévenu par e-mail et dans l'application.` : undefined })
    },
    onError: (e) => { relire(); toast.push(toastErreur("La demande n'a pas pu être envoyée", e)) },
  })
  const retirer = useMutation({
    mutationFn: async () => (await api.delete(`/super-admin/agencies/${agency!.id}/acces`)).data,
    onSuccess: (d) => { relire(); toast.push({ tone: 'success', title: d.message ?? 'Fait' }) },
    onError: (e) => toast.push(toastErreur("Ce n'est pas passé", e)),
  })

  const erreurMotif = essai && motif.trim().length < 5 ? 'Dites au propriétaire quel problème vous voulez régler.' : undefined

  return (
    <Modal open={!!agency} onClose={onClose} title={agency ? `Entrer dans « ${agency.name} »` : ''} widthClass="max-w-lg" guardUnsaved={!acces}>
      {q.isLoading ? (
        <div className="flex justify-center py-8"><CircularProgress size={28} /></div>
      ) : acces?.etat === 'accordee' ? (
        <div className="space-y-4">
          <Alert severity="success" icon={<ShieldCheck size={20} />}>
            Le propriétaire vous a ouvert l'agence jusqu'à <strong>{momentFr(acces.expire_le)}</strong>{acces.decide_par ? ` (accord de ${acces.decide_par})` : ''}.
          </Alert>
          <PiedFenetre>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outlined" color="error" disabled={retirer.isPending} onClick={() => retirer.mutate()} sx={{ minHeight: 40 }}>Rendre l'accès</Button>
              <Button variant="contained" startIcon={<LogIn size={18} />} onClick={() => agency && onEntrer(agency)} sx={{ minHeight: 40 }}>Entrer maintenant</Button>
            </div>
          </PiedFenetre>
        </div>
      ) : acces?.etat === 'en_attente' ? (
        <div className="space-y-4">
          <Alert severity="info" icon={<Hourglass size={20} />}>
            Demande envoyée {momentFr(acces.demande_le)}, pour {dureeFr(acces.duree_heures)}. Le propriétaire a reçu un e-mail ; dès qu'il accepte, vous pourrez entrer.
          </Alert>
          <p className="text-sm text-gray-700 dark:text-gray-300"><span className="font-medium">Motif :</span> {acces.motif}</p>
          <PiedFenetre>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outlined" disabled={retirer.isPending} onClick={() => retirer.mutate()} sx={{ minHeight: 40 }}>Retirer la demande</Button>
              <Button variant="contained" onClick={onClose} sx={{ minHeight: 40 }}>Fermer</Button>
            </div>
          </PiedFenetre>
        </div>
      ) : (
        <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); setEssai(true); if (motif.trim().length >= 5) demander.mutate() }}>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Pour entrer dans une agence, il faut l'accord de son propriétaire. Il reçoit votre demande par e-mail et dans l'application, et peut fermer l'accès à tout moment.
          </p>
          <Champ label="Pourquoi voulez-vous entrer ?" requis Icone={StickyNote} lignes={3} maxLength={500} autoFocus value={motif} onChange={setMotif}
            placeholder="Par exemple : vos factures ne sortent plus en PDF, je dois voir vos réglages." erreur={erreurMotif} />
          <Pastilles label="Pendant combien de temps" value={duree} onChange={setDuree}
            options={[{ value: '1', label: '1 heure' }, { value: '4', label: '4 heures' }, { value: '24', label: '24 heures' }]} />
          <PiedFormulaire onAnnuler={onClose} enCours={demander.isPending} libelle="Envoyer la demande" IconeAction={Send} />
        </form>
      )}
    </Modal>
  )
}

export function EcrireProprietaireModal({ agency, onClose }: { agency: Agency | null; onClose: () => void }) {
  const toast = useToast()
  const [sujet, setSujet] = useState('')
  const [message, setMessage] = useState('')
  const [essai, setEssai] = useState(false)
  useEffect(() => { if (agency) { setSujet(''); setMessage(''); setEssai(false) } }, [agency])

  const envoyer = useMutation({
    mutationFn: async () => (await api.post(`/super-admin/agencies/${agency!.id}/ecrire`, { sujet: sujet.trim(), message: message.trim() })).data,
    onSuccess: (d) => { toast.push({ tone: 'success', title: d.message ?? 'Message envoyé' }); onClose() },
    onError: (e) => toast.push(toastErreur("Le message n'est pas parti", e)),
  })
  const proprio = agency?.owner ? `${agency.owner.prenom ?? ''} ${agency.owner.nom ?? ''}`.trim() || agency.owner.email : null

  return (
    <Modal open={!!agency} onClose={onClose} title="Écrire au propriétaire" widthClass="max-w-xl">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); setEssai(true); if (sujet.trim() && message.trim()) envoyer.mutate() }}>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {proprio ? <>Le message part par e-mail à <strong>{proprio}</strong> ({agency?.owner?.email}), propriétaire de {agency?.name}.</> : <>Le message part par e-mail au propriétaire de {agency?.name}.</>}
        </p>
        <Champ label="Sujet" requis Icone={Mail} maxLength={150} autoFocus value={sujet} onChange={setSujet} erreur={essai && !sujet.trim() ? 'Écrivez le sujet du message.' : undefined} />
        <Champ label="Message" requis lignes={7} maxLength={5000} value={message} onChange={setMessage} erreur={essai && !message.trim() ? 'Écrivez le message.' : undefined} />
        <PiedFormulaire onAnnuler={onClose} enCours={envoyer.isPending} libelle="Envoyer l'e-mail" IconeAction={Send} />
      </form>
    </Modal>
  )
}
