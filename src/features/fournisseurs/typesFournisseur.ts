// src/features/fournisseurs/typesFournisseur.ts
// Types de fournisseur : les mêmes que l'API (Fournisseur::TYPES), dans le même ordre.
import { Car, Hotel, Landmark, Plane, ShieldCheck, Stamp, Tag, type IconComponent } from '../../ui/icons'

export type TypeFournisseur = 'billets' | 'assurances' | 'hotels' | 'voitures' | 'visas' | 'impots' | 'autre'

export const TYPES_FOURNISSEUR: Record<TypeFournisseur, { label: string; Icone: IconComponent }> = {
  billets: { label: "Billets d'avion", Icone: Plane },
  assurances: { label: 'Assurances', Icone: ShieldCheck },
  hotels: { label: 'Hôtels', Icone: Hotel },
  voitures: { label: 'Location de voitures', Icone: Car },
  visas: { label: 'Visas', Icone: Stamp },
  impots: { label: 'Impôts et taxes', Icone: Landmark },
  autre: { label: 'Autre', Icone: Tag },
}

export const LISTE_TYPES_FOURNISSEUR = Object.keys(TYPES_FOURNISSEUR) as TypeFournisseur[]

export const typeFournisseurDe = (t: unknown) => TYPES_FOURNISSEUR[t as TypeFournisseur]
