// src/features/voyages/prestationShared.ts
// Production d'un départ : prestations à réserver chez les fournisseurs, voyageurs et leurs papiers.
import {
  Bus, Car, Compass, Hotel, Package, ShieldCheck, Stamp, Tag, UserCheck, Utensils, type IconComponent,
} from '../../ui/icons'
import type { TonEtat } from '../../ui/Liste'

export type StatutPrestation = 'a_reserver' | 'en_attente' | 'option' | 'reservee'
export type Prestation = {
  id: number; depart_id: number; inscription_id: number | null
  categorie: string; libelle: string; detail: string | null
  date_debut: string | null; date_fin: string | null; heure: string | null; lieu: string | null
  fournisseur_id: number | null; fournisseur_nom: string | null
  statut: StatutPrestation; option_jusqu_au: string | null; numero_confirmation: string | null; remarques: string | null
  bon_numero: string | null; bon_destinataire: string | null
  /** Prix d'achat, seulement avec le module Dépenses. */
  cout: number | null; cout_paye: boolean
  inscription: { id: number; reference: string; statut: string; client: string | null } | null
}

export type EtatPasseport = 'valide' | 'a_verifier' | 'trop_court' | 'manquant'
export type GroupeVoyageurs = {
  inscription_id: number; reference: string; statut: 'inscrit' | 'attente'; client: string
  attendus: number; manquants: number
  voyageurs: {
    id: number; nom: string; date_naissance: string | null; nationalite: string | null; remarques: string | null
    /** null : ce voyage ne demande pas de passeport. */
    passeport: EtatPasseport | null; passeport_expiration: string | null
  }[]
}

/** Du moins avancé au plus avancé. */
export const STATUTS: { value: StatutPrestation; label: string; pluriel: string; ton: TonEtat }[] = [
  { value: 'a_reserver', label: 'À réserver', pluriel: 'à réserver', ton: 'gris' },
  { value: 'en_attente', label: 'En attente', pluriel: 'en attente', ton: 'ambre' },
  { value: 'option', label: 'En option', pluriel: 'en option', ton: 'ciel' },
  { value: 'reservee', label: 'Réservée', pluriel: 'réservées', ton: 'vert' },
]
export const statutDe = (s: StatutPrestation) => STATUTS.find((x) => x.value === s) ?? STATUTS[0]

/** Les mêmes catégories que les cotations, dans le même ordre. */
export const CATEGORIES_PRESTATION: Record<string, IconComponent> = {
  Transport: Bus, Transfert: Car, 'Hébergement': Hotel, Repas: Utensils, Excursion: Compass,
  Guide: UserCheck, Logistique: Package, Visa: Stamp, Assurance: ShieldCheck, Autre: Tag,
}

export const PASSEPORTS: Record<EtatPasseport, { label: string; ton: TonEtat }> = {
  valide: { label: 'Valide', ton: 'vert' },
  a_verifier: { label: 'À vérifier', ton: 'ambre' },
  trop_court: { label: 'Trop court', ton: 'rouge' },
  manquant: { label: 'Manquant', ton: 'orange' },
}

/** Celles d'une inscription annulée ne sont plus à réserver : elles ne comptent pas. */
export const actives = (liste: Prestation[]) => liste.filter((p) => p.inscription?.statut !== 'annulee')

export type GroupePrestations = { cle: string; nom: string | null; prestations: Prestation[] }

/** Une carte par fournisseur : on l'appelle une fois pour tout. « Sans fournisseur » reste en premier, c'est à compléter. */
export function parFournisseur(liste: Prestation[]): GroupePrestations[] {
  const groupes = new Map<string, GroupePrestations>()
  for (const p of liste) {
    const nom = p.fournisseur_nom?.trim() || null
    const cle = nom ? nom.toLowerCase() : ''
    const g = groupes.get(cle)
    if (g) g.prestations.push(p)
    else groupes.set(cle, { cle, nom, prestations: [p] })
  }
  return [...groupes.values()].sort((a, b) => (a.nom ? 1 : 0) - (b.nom ? 1 : 0) || (a.nom ?? '').localeCompare(b.nom ?? '', 'fr'))
}

/** Jours avant la fin d'une option (négatif si elle est passée), null sans option en cours. */
export function joursOption(p: Pick<Prestation, 'statut' | 'option_jusqu_au'>, aujourdhui: string): number | null {
  if (p.statut !== 'option' || !p.option_jusqu_au) return null
  return Math.round((Date.parse(p.option_jusqu_au) - Date.parse(aujourdhui)) / 86_400_000)
}
