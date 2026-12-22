// src/features/cotations/types.ts
import type { Createur } from '../../ui/Createur'
import type { TonEtat } from '../../ui/Liste'

/** variable = par personne ; chambre / véhicule = de « capacite » personnes ; fixe = pour le groupe */
export type LigneType = 'variable' | 'chambre' | 'vehicule' | 'fixe'
export type Unite = 'nuit' | 'jour' | 'repas' | 'trajet' | 'heure'
export type Devise = 'XOF' | 'EUR'
export type CotationStatut = 'brouillon' | 'envoyee' | 'acceptee' | 'refusee' | 'expiree'
export type GainMode = 'pct' | 'personne' | 'groupe'

export type CotationLigne = {
  id?: number
  categorie?: string | null
  prestation: string
  fournisseur?: string | null
  quantite: number
  /** Unité de la quantité ; null = « fois » */
  unite?: Unite | null
  cout_unitaire: number
  devise?: Devise
  type: LigneType
  /** Personnes par chambre, places par véhicule (vide = un seul véhicule) */
  capacite?: number | null
  /** Coût d'un enfant ; null = comme un adulte (ou sa part de chambre) */
  cout_enfant?: number | null
  /** Coût en individuelle (chambre entière, ou par personne) ; null = même coût */
  cout_individuelle?: number | null
  /** Formule de la ligne ; null = toutes */
  formule?: string | null
  note?: string | null
}

export type Formule = { cle: string; nom: string; prix_impose: number | null }
/** Un jour du programme ; `photos` : noms des images rangées par l'API (4 au plus). */
export type JourProgramme = { titre: string; texte: string; photos?: string[] }

export type CotationParams = {
  /** Adultes payants */
  pax_payants: number
  enfants: number
  /** Adultes en chambre individuelle (parmi les adultes payants) */
  individuelles: number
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
  /** Deux formules ou plus ; sinon null (un seul prix, prix_impose) */
  formules: Formule[] | null
  formule_choisie?: string | null
}

/** Page du client (lien secret) : créée au premier envoi. */
export type LienProposition = { url: string; ouvertures: number; premiere_ouverture: string | null; derniere_ouverture: string | null; expire_le: string }
/** Ce que le client a répondu sur sa page. */
export type ReponseClient = {
  id: number; type: 'accord' | 'question'; nom: string; message: string | null
  formule: string | null; formule_nom: string | null; montant: number | string | null; created_at: string
}
/** Autre version du même devis (autres dates, autre nombre de voyageurs). */
export type VersionCotation = {
  id: number; reference: string | null; titre: string; statut: CotationStatut; date_debut: string | null; date_fin: string | null
  pax_payants: number; enfants: number; prix_total: number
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
  programme?: JourProgramme[] | null
  a_photo?: boolean
  envoyee_le?: string | null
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
  lien?: LienProposition | null
  reponses?: ReponseClient[]
  versions?: VersionCotation[]
  updated_at?: string
}

/** Ce que chaque agence règle une fois (Paramètres de l'agence > Cotations). */
export type OptionCotation = 'frais_dossier' | 'imprevus' | 'commission' | 'gratuites' | 'arrondi' | 'euros' | 'enfants' | 'individuelles'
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
  options: { frais_dossier: false, imprevus: false, commission: false, gratuites: false, arrondi: true, euros: false, enfants: true, individuelles: true },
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
  brouillon: 'Brouillon', envoyee: 'Envoyé', acceptee: 'Accepté', refusee: 'Refusé', expiree: 'Expiré',
}

export const TONS_COTATION: Record<CotationStatut, TonEtat> = { brouillon: 'gris', envoyee: 'ciel', acceptee: 'vert', refusee: 'rouge', expiree: 'ambre' }

/** « Pour » d'une ligne : type et, pour les chambres, le nombre de personnes. */
export const POUR: { value: string; label: string; type: LigneType; capacite?: number }[] = [
  { value: 'variable', label: 'Par personne', type: 'variable' },
  { value: 'chambre:1', label: 'Par chambre single', type: 'chambre', capacite: 1 },
  { value: 'chambre:2', label: 'Par chambre double', type: 'chambre', capacite: 2 },
  { value: 'chambre:3', label: 'Par chambre triple', type: 'chambre', capacite: 3 },
  { value: 'chambre:4', label: 'Par chambre quadruple', type: 'chambre', capacite: 4 },
  { value: 'vehicule', label: 'Par véhicule', type: 'vehicule' },
  { value: 'fixe', label: 'Pour le groupe', type: 'fixe' },
]

export function pourDe(l: Pick<CotationLigne, 'type' | 'capacite'>): string {
  if (l.type !== 'chambre') return l.type
  const c = Number(l.capacite) || 2
  return POUR.some((p) => p.value === `chambre:${c}`) ? `chambre:${c}` : 'chambre:2'
}

export const UNITES: { value: Unite | ''; un: string; plusieurs: string }[] = [
  { value: '', un: 'fois', plusieurs: 'fois' },
  { value: 'nuit', un: 'nuit', plusieurs: 'nuits' },
  { value: 'jour', un: 'jour', plusieurs: 'jours' },
  { value: 'repas', un: 'repas', plusieurs: 'repas' },
  { value: 'trajet', un: 'trajet', plusieurs: 'trajets' },
  { value: 'heure', un: 'heure', plusieurs: 'heures' },
]

export const emptyLigne = (type: LigneType = 'variable', formule: string | null = null): CotationLigne => ({
  categorie: '', prestation: '', fournisseur: '', quantite: 1, unite: null, cout_unitaire: 0, devise: 'XOF', type,
  capacite: type === 'chambre' ? 2 : null, cout_enfant: null, cout_individuelle: null, formule, note: '',
})

const jourLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Nouvelle cotation, à partir des réglages de l'agence. */
export function nouvelleCotation(r: CotationReglages): Cotation {
  const validite = r.validite_jours ? new Date(Date.now() + r.validite_jours * 86_400_000) : null
  return {
    titre: '', destination: '', date_debut: '', date_fin: '', statut: 'brouillon', inclus: '', notes: '',
    client_id: null, client: null, pax_payants: 0, enfants: 0, individuelles: 0, gratuites: 0, prix_impose: null, formules: null, programme: [],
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
