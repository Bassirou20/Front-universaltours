// src/features/superadmin/CreateAgencyModal.tsx
// Création d'une agence et de son propriétaire. Les accès générés sont
// remis au parent (onCreated) qui les affiche une seule fois.
import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Building2, Crown, Hash, Mail, MapPin, Phone } from '../../ui/icons'
import { Modal } from '../../ui/Modal'
import { api } from '../../lib/axios'
import { JOURS_ESSAI } from '../../lib/essai'
import { useToast } from '../../ui/Toasts'
import { Champ, ChampListe, Depliant, GrilleChamps, GroupeChamps, PiedFormulaire } from '../../ui/Champs'
import { PLANS } from './saShared'
import type { Secret } from './AgencyModals'
import { toastErreur } from '../../lib/erreurs'
import { erreurEmail, erreurTelephone } from '../../lib/saisie'

type Props = {
  open: boolean
  onClose: () => void
  onCreated: (secret: Secret, agencyId: number) => void
}

const VIDE = {
  name: '', ref_prefix: '', plan: 'trial',
  email_contact: '', phone: '', address: '',
  owner_prenom: '', owner_nom: '', owner_email: '',
}

/** Préfixe proposé à partir du nom : initiales, ou 3 premières lettres. */
function prefixeDe(nom: string): string {
  const mots = nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean)
  if (mots.length === 0) return ''
  const initiales = mots.map((m) => m[0]).join('')
  return (initiales.length >= 3 ? initiales : (mots[0] + (mots[1] ?? '') + 'XXX')).slice(0, 3)
}

export function CreateAgencyModal({ open, onClose, onCreated }: Props) {
  const toast = useToast()
  const qc = useQueryClient()
  const [f, setF] = useState(VIDE)
  const [prefixeManuel, setPrefixeManuel] = useState(false)
  const [plus, setPlus] = useState(false)
  const [tente, setTente] = useState(false)

  useEffect(() => {
    if (open) { setF(VIDE); setPrefixeManuel(false); setPlus(false); setTente(false) }
  }, [open])

  const set = (k: keyof typeof VIDE) => (v: string) => {
    setF((p) => ({ ...p, [k]: v, ...(k === 'name' && !prefixeManuel ? { ref_prefix: prefixeDe(v) } : {}) }))
  }

  const erreurs: Partial<Record<keyof typeof VIDE, string>> = {}
  if (!f.name.trim()) erreurs.name = "Indiquez le nom de l'agence."
  if (f.ref_prefix.length !== 3) erreurs.ref_prefix = 'Trois lettres.'
  if (!f.owner_prenom.trim()) erreurs.owner_prenom = 'Indiquez le prénom.'
  if (!f.owner_nom.trim()) erreurs.owner_nom = 'Indiquez le nom.'
  const errConnexion = erreurEmail(f.owner_email, "Indiquez l'adresse e-mail de connexion.")
  const errContact = erreurEmail(f.email_contact)
  const errTel = erreurTelephone(f.phone)
  if (errConnexion) erreurs.owner_email = errConnexion
  if (errContact) erreurs.email_contact = errContact
  if (errTel) erreurs.phone = errTel
  const montre = (k: keyof typeof VIDE) => (tente ? erreurs[k] : undefined)

  const m = useMutation({
    mutationFn: async () => (await api.post('/super-admin/agencies', {
      ...f,
      name: f.name.trim(),
      email_contact: f.email_contact.trim() || null,
      phone: f.phone.trim() || null,
      address: f.address.trim() || null,
    })).data,
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['super-admin'] })
      toast.push({ tone: 'success', title: d.message || 'Agence créée.' })
      onCreated({
        titre: `Accès de ${d.agency?.name ?? 'la nouvelle agence'}`,
        nom: d.owner ? `${d.owner.prenom ?? ''} ${d.owner.nom ?? ''}`.trim() : undefined,
        email: d.owner?.email ?? f.owner_email,
        password: d.temp_password,
      }, d.agency?.id)
    },
    onError: (e) => toast.push(toastErreur("L'agence n'a pas pu être créée", e)),
  })

  const envoyer = () => {
    setTente(true)
    if (erreurs.email_contact) setPlus(true)
    if (Object.keys(erreurs).length === 0) m.mutate()
  }

  return (
    <Modal open={open} onClose={onClose} title="Nouvelle agence" widthClass="max-w-lg">
      <form noValidate onSubmit={(e) => { e.preventDefault(); envoyer() }}>
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <Champ className="col-span-2" label="Nom de l'agence" requis Icone={Building2} autoFocus placeholder="Ex. Atlantique Voyages"
              value={f.name} onChange={set('name')} erreur={montre('name')} />
            <Champ label="Préfixe" requis Icone={Hash} maxLength={3} placeholder="ATV" erreur={montre('ref_prefix')}
              value={f.ref_prefix} onChange={(v) => { setPrefixeManuel(true); setF((p) => ({ ...p, ref_prefix: v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) })) }} />
            <p className="col-span-3 -mt-2 text-[13px] text-gray-500 dark:text-gray-400">
              Le préfixe (3 lettres) figure dans les références des factures et réservations ; il ne pourra plus être modifié.
            </p>
            <ChampListe className="col-span-3 sm:col-span-2" label="Formule" Icone={Crown} value={f.plan} onChange={set('plan')}
              options={PLANS.map((p) => ({ value: p.value, label: p.value === 'trial' ? `Essai (${JOURS_ESSAI} jours)` : p.label }))} />
          </div>

          <GroupeChamps titre="Propriétaire du compte" aide="Un mot de passe temporaire est généré ; il s'affiche une seule fois après la création.">
            <GrilleChamps>
              <Champ label="Prénom" requis autoComplete="off" value={f.owner_prenom} onChange={set('owner_prenom')} erreur={montre('owner_prenom')} />
              <Champ label="Nom" requis autoComplete="off" value={f.owner_nom} onChange={set('owner_nom')} erreur={montre('owner_nom')} />
              <Champ className="sm:col-span-2" label="Email de connexion" requis type="email" Icone={Mail} autoComplete="off" placeholder="prenom@agence.com"
                value={f.owner_email} onChange={set('owner_email')} erreur={montre('owner_email')} />
            </GrilleChamps>
          </GroupeChamps>

          <Depliant label="Coordonnées de l'agence (facultatif)" ouvert={plus} onBasculer={() => setPlus((v) => !v)}>
            <GrilleChamps>
              <Champ label="Email de contact" type="email" Icone={Mail} value={f.email_contact} onChange={set('email_contact')} erreur={montre('email_contact')} />
              <Champ label="Téléphone" type="tel" Icone={Phone} inputMode="tel" placeholder="+221 77 …" value={f.phone} onChange={set('phone')} erreur={montre('phone')} />
              <Champ className="sm:col-span-2" label="Adresse" Icone={MapPin} value={f.address} onChange={set('address')} />
            </GrilleChamps>
          </Depliant>
        </div>
        <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} libelle="Créer l'agence" IconeAction={Building2} orange />
      </form>
    </Modal>
  )
}
