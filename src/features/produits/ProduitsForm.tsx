// src/features/produits/ProduitsForm.tsx
// Formulaire court : type, nom, prix ; description facultative repliée.
import React, { useState } from 'react'
import { Plane, Hotel, Car, CalendarDays, StickyNote, type IconComponent } from '../../ui/icons'
import { Champ, ChampMontant, Depliant, Pastilles, PiedFormulaire } from '../../ui/Champs'

export type ProduitType = 'billet_avion' | 'hotel' | 'voiture' | 'evenement'
export type ProduitInput = { type: ProduitType; nom: string; description?: string | null; prix_base: number; actif?: boolean }

export const PRODUIT_TYPES: { value: ProduitType; label: string; pluriel: string; icon: React.ReactNode; Icone: IconComponent; exemple: string }[] = [
  { value: 'billet_avion', label: "Billet d'avion", pluriel: 'Billets', icon: <Plane size={15} />, Icone: Plane, exemple: 'ex : Dakar - Paris' },
  { value: 'hotel', label: 'Hôtel', pluriel: 'Hôtels', icon: <Hotel size={15} />, Icone: Hotel, exemple: 'ex : Hôtel Terrou-Bi' },
  { value: 'voiture', label: 'Voiture', pluriel: 'Voitures', icon: <Car size={15} />, Icone: Car, exemple: 'ex : Toyota Prado avec chauffeur' },
  { value: 'evenement', label: 'Événement', pluriel: 'Événements', icon: <CalendarDays size={15} />, Icone: CalendarDays, exemple: 'ex : Festival Dakar Vibes 2026' },
]

/** Ce que l'agence garde en mémoire pour ses réservations (les voyages ont leur module). */
export const CATALOGUE = PRODUIT_TYPES.filter((t) => t.value === 'hotel' || t.value === 'voiture')

type Props = {
  defaultValues?: Partial<ProduitInput>
  isEdit?: boolean
  submitting?: boolean
  onSubmit: (vals: ProduitInput) => void
  onCancel: () => void
}

export function ProduitsForm({ defaultValues: dv, isEdit, submitting, onSubmit, onCancel }: Props) {
  const [type, setType] = useState<ProduitType>(dv?.type ?? 'hotel')
  const [nom, setNom] = useState(dv?.nom ?? '')
  const [prix, setPrix] = useState<number>(Number(dv?.prix_base ?? 0) || 0)
  const [description, setDescription] = useState(dv?.description ?? '')
  const [descOpen, setDescOpen] = useState(!!dv?.description)
  const [tried, setTried] = useState(false)
  const exemple = PRODUIT_TYPES.find((t) => t.value === type)?.exemple
  const erreurNom = tried && !nom.trim() ? 'Indiquez le nom.' : undefined

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!nom.trim()) return
    // Le statut actif/inactif se change depuis la liste : on ne le renvoie pas ici
    onSubmit({ type, nom: nom.trim(), prix_base: prix, description: description.trim() || null })
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-4">
        <Pastilles label="Type" value={type} onChange={setType}
          options={CATALOGUE.map((t) => ({ value: t.value, label: t.label, Icone: t.Icone }))} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_12rem]">
          <Champ label="Nom" requis Icone={type === 'voiture' ? Car : Hotel} autoFocus placeholder={exemple} value={nom} onChange={setNom} erreur={erreurNom} />
          <ChampMontant label="Prix de base" value={prix} onChange={(n) => setPrix(n ?? 0)} zeroVide />
        </div>
        <Depliant label="Description (conditions, inclusions…)" ouvert={descOpen} onBasculer={() => setDescOpen((o) => !o)}>
          <Champ label="Description" Icone={StickyNote} lignes={3} value={description} onChange={setDescription} />
        </Depliant>
        {type === 'evenement' && (
          <p className="text-[0.8rem] text-gray-500 dark:text-gray-400">Les forfaits (solo, couple, famille) se rattachent ensuite à cet événement, depuis la page Forfaits.</p>
        )}
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={submitting} libelle={isEdit ? 'Enregistrer' : 'Ajouter'} />
    </form>
  )
}

export default ProduitsForm
