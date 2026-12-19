// src/features/clients/ClientsForm.tsx — l'essentiel d'abord ; le reste peut attendre.
import React, { useState } from 'react'
import { BookUser, Globe, Mail, MapPin, Phone, StickyNote, User } from '../../ui/icons'
import { Champ, ChampListe, Depliant, ErreurFormulaire, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { erreurEmail, erreurTelephone } from '../../lib/saisie'
import { AlerteSemblables, useSemblables, type Client } from './clientShared'

const COUNTRIES = [
  'Sénégal', 'France', 'Mali', "Côte d'Ivoire", 'Guinée', 'Mauritanie',
  'Maroc', 'Algérie', 'Tunisie', 'Cameroun', 'Gabon', 'Congo', 'Niger',
  'Burkina Faso', 'Togo', 'Bénin', 'Ghana', 'Nigeria', 'Espagne', 'Italie',
  'Portugal', 'Belgique', 'Suisse', 'États-Unis', 'Canada', 'Autre',
]
const CHAMPS = ['prenom', 'nom', 'telephone', 'email', 'date_naissance', 'passeport_numero', 'passeport_expiration', 'pays', 'adresse', 'notes'] as const
type Cle = (typeof CHAMPS)[number]
export type ClientInput = Partial<Record<Cle, string | null>>

type Props = {
  defaultValues?: Partial<Client>
  onSubmit: (vals: ClientInput) => void
  onCancel: () => void
  /** Ouvre une fiche déjà existante au lieu d'en créer une seconde. */
  onOuvrir?: (id: number) => void
  submitting?: boolean
  erreur?: string
}

export function ClientsForm({ defaultValues: dv, onSubmit, onCancel, onOuvrir, submitting, erreur }: Props) {
  const [initial] = useState<Record<Cle, string>>(() => Object.fromEntries(CHAMPS.map((k) => {
    const s = String(dv?.[k] ?? '')
    return [k, k.startsWith('date') || k.endsWith('expiration') ? s.slice(0, 10) : s || (k === 'pays' && !dv?.id ? 'Sénégal' : '')]
  })) as Record<Cle, string>)
  const [v, setV] = useState(initial)
  const [tente, setTente] = useState(false)
  const [plus, setPlus] = useState(!!(dv?.date_naissance || dv?.passeport_numero || dv?.passeport_expiration || dv?.adresse || dv?.notes))
  const set = (k: Cle) => (valeur: string) => setV((x) => ({ ...x, [k]: valeur }))
  const semblables = useSemblables(v, dv?.id)
  const errNom = !v.nom.trim() ? 'Le nom est requis.' : ''
  const errEmail = erreurEmail(v.email)
  const errTel = erreurTelephone(v.telephone)
  const pays = v.pays && !COUNTRIES.includes(v.pays) ? [v.pays, ...COUNTRIES] : COUNTRIES

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTente(true)
    if (errNom || errEmail || errTel || submitting) return
    // En modification, seuls les champs modifiés partent : rien n'efface ce qui a changé entre-temps
    onSubmit(Object.fromEntries(CHAMPS.filter((k) => !dv?.id || v[k] !== initial[k]).map((k) => [k, v[k].trim() || null])))
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-4">
        <GrilleChamps>
          <Champ label="Prénom" Icone={User} autoFocus={!dv?.id} maxLength={100} autoComplete="off" value={v.prenom} onChange={set('prenom')} />
          <Champ label="Nom" requis Icone={User} maxLength={100} autoComplete="off" value={v.nom} onChange={set('nom')} erreur={tente && errNom} />
          <Champ label="Téléphone" Icone={Phone} type="tel" inputMode="tel" maxLength={50} placeholder="77 000 00 00" autoComplete="off" value={v.telephone} onChange={set('telephone')} erreur={tente && errTel} />
          <Champ label="Email" Icone={Mail} type="email" maxLength={150} placeholder="nom@exemple.com" autoComplete="off" value={v.email} onChange={set('email')} erreur={tente && errEmail} />
        </GrilleChamps>
        <AlerteSemblables liste={semblables} action="Ouvrir sa fiche" onChoisir={onOuvrir ? (s) => onOuvrir(s.id) : undefined} />

        <Depliant label="Passeport, adresse et notes" ouvert={plus} onBasculer={() => setPlus(!plus)}>
          <div className="space-y-4">
            <div>
              <GrilleChamps cols={3}>
                <Champ label="Né(e) le" type="date" value={v.date_naissance} onChange={set('date_naissance')} />
                <Champ label="N° de passeport" Icone={BookUser} maxLength={40} autoComplete="off" value={v.passeport_numero} onChange={set('passeport_numero')} />
                <Champ label="Expire le" type="date" value={v.passeport_expiration} onChange={set('passeport_expiration')} />
              </GrilleChamps>
              <p className="mt-2 text-[13px] text-gray-500 dark:text-gray-400">Saisis une fois : proposés ensuite dans ses voyages et ses visas.</p>
            </div>
            <GrilleChamps>
              <ChampListe label="Pays" Icone={Globe} vide="Non précisé" options={pays} value={v.pays} onChange={set('pays')} />
              <Champ label="Adresse" Icone={MapPin} maxLength={255} value={v.adresse} onChange={set('adresse')} />
            </GrilleChamps>
            <Champ label="Notes internes" Icone={StickyNote} lignes={3} value={v.notes} onChange={set('notes')} aide="Visibles seulement par votre équipe." />
          </div>
        </Depliant>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={submitting} />
    </form>
  )
}

export default ClientsForm
