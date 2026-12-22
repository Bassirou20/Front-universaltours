// src/lib/formules.ts
// Les quatre formules d'Hironda depuis le 2026-12-18 : Basic, Pro, Premium, Entreprise.
// Basic garde la clé « standard » (agences et paiements déjà enregistrés).
// Mêmes montants et mêmes limites que config/billing.php côté API : à garder alignés.
// Utilisé par la page d'accueil, la page Abonnement et l'espace super-admin.

export type CleFormule = 'standard' | 'pro' | 'premium' | 'enterprise'

export type Formule = {
  cle: CleFormule
  nom: string
  /** Prix mensuel en XOF, null = sur devis. */
  prix: number | null
  /** Utilisateurs actifs permis, null = illimité. */
  utilisateurs: number | null
  accroche: string
  points: string[]
  miseEnAvant?: boolean
}

export const FORMULES: Formule[] = [
  {
    cle: 'standard',
    nom: 'Basic',
    prix: 15800,
    utilisateurs: 1,
    accroche: 'Pour un agent qui travaille seul.',
    // Tout ce que le serveur ouvre à la formule (config/billing.php) : rien de plus
    points: [
      '1 utilisateur',
      'Réservations, visas et voyages organisés',
      'Devis et circuits jour par jour, acceptés en ligne',
      'Factures, reçus, paiements en plusieurs fois et avoirs',
      "Fournisseurs, dépenses et chiffre d'affaires",
      'Tâches et rappels par e-mail',
      'Envoi par WhatsApp et e-mail, PDF à votre logo et vos couleurs',
      'Import et export Excel',
      'Support',
    ],
  },
  {
    cle: 'pro',
    nom: 'Pro',
    prix: 28950,
    utilisateurs: 5,
    accroche: 'Pour une agence avec une petite équipe.',
    points: ["Jusqu'à 5 utilisateurs", 'Tout le plan Basic', 'Dossiers client et lien de suivi', 'Profils agent, comptable et administrateur', 'Support WhatsApp prioritaire'],
    miseEnAvant: true,
  },
  {
    cle: 'premium',
    nom: 'Premium',
    prix: 45900,
    utilisateurs: 10,
    accroche: 'Pour les agences établies et multi-sites.',
    points: ["Jusqu'à 10 utilisateurs", 'Tout le plan Pro'],
  },
  {
    cle: 'enterprise',
    nom: 'Entreprise',
    prix: null,
    utilisateurs: null,
    accroche: 'Besoins spécifiques, intégrations, volumes.',
    points: ['Utilisateurs illimités', 'Tout le plan Premium', 'Accompagnement dédié', 'Intégrations sur mesure', 'Formation de vos équipes'],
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

/** « 15 800 » (espaces simples), ou « Sur devis ». */
export const prixFormule = (prix: number | null) =>
  prix == null ? 'Sur devis' : prix.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')
