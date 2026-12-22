// src/features/depenses/depenseShared.tsx — catégories, modes de règlement et types des dépenses.
import { Plane, ShieldCheck, Building2, Car, Briefcase, BarChart2, Users, Layers, Landmark, type IconComponent } from '../../ui/icons'
import type { Createur } from '../../ui/Createur'
import { LogoMode } from '../../ui/Logos'

export type DepenseCategorie = 'achat_billet' | 'achat_assurance' | 'tva' | 'billet_externe' | 'hotel_externe' | 'transport' | 'bureau' | 'marketing' | 'salaires' | 'autre'

export type Depense = {
  id: number
  date_depense: string
  categorie: DepenseCategorie
  libelle: string
  fournisseur_nom?: string | null
  reference?: string | null
  montant: number | string
  mode_paiement?: string | null
  statut: 'paye' | 'en_attente'
  /** 'reservation' : prix d'achat d'une réservation ; 'tva' : TVA d'une vente à reverser. Tenus à jour par l'application */
  source?: string | null
  reservation_id?: number | null
  demande_visa_id?: number | null
  reservation?: { id: number; reference?: string | null } | null
  depart_id?: number | null
  depart?: { id: number; date_depart?: string | null; voyage?: { nom?: string | null } | null } | null
  notes?: string | null
  created_at?: string
  /** Le membre qui l'a ajoutée (null quand on ne le sait pas). */
  createur?: Createur | null
}

export const CATEGORIES: Record<DepenseCategorie, { label: string; Icone: IconComponent; teinte: string }> = {
  achat_billet: { label: 'Achat de billets', Icone: Plane, teinte: 'bg-[#052468]/10 text-[var(--ut-navy)] dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)]' },
  achat_assurance: { label: "Achat d'assurances", Icone: ShieldCheck, teinte: 'bg-[#265EF2]/15 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]' },
  tva: { label: 'TVA à reverser', Icone: Landmark, teinte: 'bg-[#052468]/10 text-[var(--ut-navy)] dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)]' },
  billet_externe: { label: 'Billet acheté ailleurs', Icone: Plane, teinte: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200' },
  hotel_externe: { label: 'Hôtel acheté ailleurs', Icone: Building2, teinte: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  transport: { label: 'Transport', Icone: Car, teinte: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  bureau: { label: 'Bureau', Icone: Briefcase, teinte: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-200' },
  marketing: { label: 'Publicité', Icone: BarChart2, teinte: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  salaires: { label: 'Salaires', Icone: Users, teinte: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  autre: { label: 'Autre', Icone: Layers, teinte: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300' },
}
export const categorieDe = (c: unknown) => CATEGORIES[c as DepenseCategorie] ?? CATEGORIES.autre

/** Catégories tenues par l'application (prix d'achat des réservations, TVA des ventes) : jamais saisies à la main. */
export const CATEGORIES_AUTO: DepenseCategorie[] = ['achat_billet', 'achat_assurance', 'tva']
export const CATEGORIES_SAISIE = (Object.keys(CATEGORIES) as DepenseCategorie[]).filter((c) => !CATEGORIES_AUTO.includes(c))

export const MODES_DEPENSE = ([
  ['cash', 'Espèces'], ['wave', 'Wave'], ['orange_money', 'Orange Money'], ['free_money', 'Mixx by Yas'],
  ['virement', 'Virement'], ['carte', 'Carte'], ['cheque', 'Chèque'], ['autre', 'Autre'],
] as const).map(([value, label]) => ({ value: value as string, label: label as string, logo: <LogoMode mode={value} taille={18} /> }))
export const modeDepense = (m?: string | null) => MODES_DEPENSE.find((x) => x.value === m)?.label ?? m ?? ''

/** Prix d'achat d'une réservation ou TVA d'une vente : le montant suit la vente. */
export const estAutomatique = (d?: Pick<Depense, 'source'> | null) => d?.source === 'reservation' || d?.source === 'tva'
