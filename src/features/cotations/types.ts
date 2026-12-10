// src/features/cotations/types.ts
import type { Createur } from '../../ui/Createur'

export type LigneType = 'fixe' | 'variable'
export type CotationStatut = 'brouillon' | 'envoyee' | 'acceptee' | 'refusee' | 'expiree'
export type GainMode = 'pct' | 'personne' | 'groupe'

export type CotationLigne = {
  id?: number
  categorie?: string | null
  prestation: string
  fournisseur?: string | null
  quantite: number
  cout_unitaire: number
  /** variable = par voyageur ; fixe = pour le groupe */
  type: LigneType
  note?: string | null
}

export type CotationParams = {
  pax_payants: number
  gratuites: number
  gain_mode: GainMode
  /** Gain en % du coût (mode pct) */
  marge_pct: number
  /** Gain en XOF (modes personne / groupe) */
  gain_montant: number
  /** Prix par personne choisi par l'agent ; null = prix calculé */
  prix_impose: number | null
  commission_pct: number
  frais_dossier: number
  imprevus: number
  arrondi: number
  /** 0 = pas de prix en euros */
  taux_eur: number
}

export type Cotation = CotationParams & {
  id?: number
  createur?: Createur | null
  reference?: string | null
  titre: string
  destination?: string | null
  date_debut?: string | null
  date_fin?: string | null
  valide_jusqu_au?: string | null
  statut: CotationStatut
  /** Description montrée au client (aucun lien avec les lignes de coût) */
  inclus?: string | null
  conditions?: string | null
  notes?: string | null
  client_id?: number | null
  client?: { id: number; nom?: string | null; prenom?: string | null; telephone?: string | null } | null
  reservation_id?: number | null
  reservation?: { id: number; reference?: string | null } | null
  /** Inscription créée quand le client a accepté (reservation : anciennes cotations) */
  inscription_id?: number | null
  inscription?: { id: number; reference?: string | null } | null
  prix_par_pax?: number
  prix_total?: number
  lignes: CotationLigne[]
  lignes_count?: number
  updated_at?: string
}

/** Ce que chaque agence règle une fois (Paramètres de l'agence > Cotations). */
export type OptionCotation = 'frais_dossier' | 'imprevus' | 'commission' | 'gratuites' | 'arrondi' | 'euros'
export type CotationReglages = {
  gain_mode: GainMode
  gain_valeur: number
  options: Record<OptionCotation, boolean>
  frais_dossier: number
  imprevus: number
  commission_pct: number
  arrondi: number
  taux_eur: number
  validite_jours: number | null
  conditions: string | null
}

/** Aligné avec App\Support\CotationReglages::DEFAUT. */
export const REGLAGES_DEFAUT: CotationReglages = {
  gain_mode: 'pct', gain_valeur: 0,
  options: { frais_dossier: false, imprevus: false, commission: false, gratuites: false, arrondi: true, euros: false },
  frais_dossier: 0, imprevus: 0, commission_pct: 0, arrondi: 500, taux_eur: 655.957, validite_jours: null, conditions: null,
}

export const GAIN_MODES: { value: GainMode; label: string; champ: string }[] = [
  { value: 'pct', label: 'Pourcentage sur le coût', champ: 'Pourcentage' },
  { value: 'personne', label: 'Montant par personne', champ: 'Montant par personne' },
  { value: 'groupe', label: 'Montant pour le groupe', champ: 'Montant pour le groupe' },
]

export const CATEGORIES = [
  'Transport', 'Transfert', 'Hébergement', 'Repas', 'Excursion',
  'Guide', 'Logistique', 'Visa', 'Assurance', 'Autre',
]

export const STATUT_LABELS: Record<CotationStatut, string> = {
  brouillon: 'Brouillon', envoyee: 'Envoyée', acceptee: 'Acceptée', refusee: 'Refusée', expiree: 'Expirée',
}

export const STATUT_TONES: Record<CotationStatut, 'gray' | 'blue' | 'green' | 'red' | 'amber'> = {
  brouillon: 'gray', envoyee: 'blue', acceptee: 'green', refusee: 'red', expiree: 'amber',
}

export const emptyLigne = (type: LigneType = 'variable'): CotationLigne => ({
  categorie: '', prestation: '', fournisseur: '', quantite: 1, cout_unitaire: 0, type, note: '',
})

const jourLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Nouvelle cotation, à partir des réglages de l'agence. */
export function nouvelleCotation(r: CotationReglages): Cotation {
  const validite = r.validite_jours ? new Date(Date.now() + r.validite_jours * 86_400_000) : null
  return {
    titre: '', destination: '', date_debut: '', date_fin: '', statut: 'brouillon', inclus: '', notes: '',
    client_id: null, client: null, pax_payants: 0, gratuites: 0, prix_impose: null,
    gain_mode: r.gain_mode,
    marge_pct: r.gain_mode === 'pct' ? r.gain_valeur : 0,
    gain_montant: r.gain_mode === 'pct' ? 0 : r.gain_valeur,
    frais_dossier: r.options.frais_dossier ? r.frais_dossier : 0,
    imprevus: r.options.imprevus ? r.imprevus : 0,
    commission_pct: r.options.commission ? r.commission_pct : 0,
    arrondi: r.options.arrondi ? r.arrondi : 0,
    taux_eur: r.options.euros ? r.taux_eur : 0,
    valide_jusqu_au: validite ? jourLocal(validite) : '',
    conditions: r.conditions ?? '',
    lignes: [emptyLigne()],
  }
}
