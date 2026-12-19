// src/features/demo/film.ts
// La démo vidéo : une visite commentée de toute l'application (agence, clients et montants fictifs).
// Le fichier est sur le serveur, ouvert seulement avec le lien reçu par e-mail (DemoController).
// Elle annonce 20 jours d'essai sans carte bancaire : à refaire si JOURS_ESSAI change.
// Sources et façon de la refaire : dossier Video-demo, à côté des deux dépôts.
export { default as IMAGE_FILM } from '../../assets/demo/visite-complete.webp'

/** À garder d'accord avec config/demo.php, qui l'écrit dans l'e-mail. Espaces insécables : jamais coupée en fin de ligne. */
export const DUREE_FILM = '3\u00a0min\u00a039'

/** Moments de la vidéo, en secondes : à revoir si elle est refaite. */
export const CHAPITRES: { nom: string; a: number }[] = [
  { nom: 'Connexion', a: 4 },
  { nom: 'Tableau de bord', a: 10 },
  { nom: 'Tâches', a: 21 },
  { nom: 'Clients', a: 27 },
  { nom: 'Dossiers', a: 34 },
  { nom: 'Réservations', a: 41 },
  { nom: 'Voyages et départs', a: 52 },
  { nom: 'Demandes de visa', a: 81 },
  { nom: 'Cotations', a: 91 },
  { nom: 'Côté client', a: 102 },
  { nom: 'Factures', a: 116 },
  { nom: 'Paiements', a: 133 },
  { nom: 'Fournisseurs', a: 151 },
  { nom: 'Utilisateurs', a: 155 },
  { nom: 'Paramètres', a: 170 },
  { nom: 'Recherche et rappels', a: 179 },
]
