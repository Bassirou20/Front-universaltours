// src/lib/formules.ts
// Les trois formules d'Hironda depuis le 2026-12-09 (Starter retirée).
// Mêmes montants que config/billing.php côté API (BILLING_PRICE_*) : à garder alignés.
// Utilisé par la page d'accueil, la page Abonnement et l'espace super-admin.

export type CleFormule = 'standard' | 'pro' | 'enterprise'

export type Formule = {
  cle: CleFormule
  nom: string
  /** Prix mensuel en XOF, null = sur devis. */
  prix: number | null
  accroche: string
  points: string[]
  miseEnAvant?: boolean
}

export const FORMULES: Formule[] = [
  {
    cle: 'standard',
    nom: 'Standard',
    prix: 17800,
    accroche: 'Tout pour démarrer, seul ou en petite équipe.',
    points: [
      "Jusqu'à 3 utilisateurs",
      'Réservations, voyages, visas et cotations',
      'Factures, devis, paiements et avoirs',
      'Fournisseurs et dépenses',
      'PDF à votre logo et vos couleurs',
      'Support prioritaire',
    ],
    miseEnAvant: true,
  },
  {
    cle: 'pro',
    nom: 'Pro',
    prix: 31200,
    accroche: 'Pour les agences établies et multi-sites.',
    points: ['Utilisateurs illimités', 'Tout le plan Standard', 'Dossiers client et lien de suivi', 'Support WhatsApp prioritaire'],
  },
  {
    cle: 'enterprise',
    nom: 'Entreprise',
    prix: null,
    accroche: 'Besoins spécifiques, intégrations, volumes.',
    points: ['Tout le plan Pro', 'Accompagnement dédié', 'Intégrations sur mesure', 'Formation de vos équipes'],
  },
]

/** Nom affiché de toute formule, y compris l'essai et l'ancienne Starter (historique des paiements). */
export const NOM_FORMULE: Record<string, string> = {
  trial: 'Essai gratuit',
  starter: 'Starter (ancienne)',
  ...Object.fromEntries(FORMULES.map((f) => [f.cle, f.nom])),
}

export const nomFormule = (cle?: string | null) => (cle ? NOM_FORMULE[cle] ?? cle : '')

/** Prix mensuel par formule (null = sur devis). */
export const PRIX_FORMULE: Record<string, number | null> = Object.fromEntries(FORMULES.map((f) => [f.cle, f.prix]))

/** « 17 800 » (espaces simples), ou « Sur devis ». */
export const prixFormule = (prix: number | null) =>
  prix == null ? 'Sur devis' : prix.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')
