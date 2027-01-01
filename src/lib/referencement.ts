// src/lib/referencement.ts
// Ce que les moteurs de recherche lisent : titre, description et adresse officielle de chaque
// page publique. Source unique, utilisée par l'onglet du navigateur (routeMeta) et par
// scripts/pages-publiques.mjs, qui écrit ces pages en HTML à chaque mise en ligne.
//
// Toute page absente de cette liste (application, liens de suivi, propositions) part avec
// « noindex » : elle n'apparaît jamais dans Google.
// Une page ajoutée ici s'ajoute aussi dans vercel.json (rewrites) et public/sitemap.xml :
// referencement.test.ts le vérifie.
import { AGENCY } from './agencyConfig'
import { JOURS_ESSAI } from './essai'
import { FORMULES } from './formules'
import type { PAGES } from './pages'

export const SITE = 'https://hironda.com'

export type PagePublique = {
  chemin: string
  titre: string
  description: string
  /** Page écrite en entier dans le HTML. Sans elle (formulaires) : seulement le titre et la description. */
  page?: keyof typeof PAGES
}

export const PAGES_PUBLIQUES: PagePublique[] = [
  {
    chemin: '/',
    page: 'home',
    titre: 'Logiciel de gestion pour agence de voyage au Sénégal – Hironda',
    description: `Billets, circuits, visas, devis, factures, paiements Wave et Orange Money : gérez votre agence de voyage au même endroit. ${JOURS_ESSAI} jours d'essai gratuit.`,
  },
  {
    chemin: '/demo',
    page: 'demo',
    titre: 'Démo vidéo du logiciel pour agence de voyage – Hironda',
    description: "Recevez par e-mail la vidéo de démonstration d'Hironda : réservations, voyages de groupe, visas, devis, paiements et chiffre d'affaires d'une agence de voyage.",
  },
  {
    chemin: '/signup',
    titre: 'Créer le compte de votre agence de voyage – Hironda',
    description: `Ouvrez l'espace de votre agence de voyage sur Hironda : ${JOURS_ESSAI} jours d'essai gratuit avec toutes les fonctions, sans carte bancaire ni engagement.`,
  },
  {
    chemin: '/login',
    titre: 'Connexion à votre espace agence – Hironda',
    description: 'Connectez-vous à Hironda pour retrouver les réservations, les factures, les paiements et les clients de votre agence de voyage.',
  },
  {
    chemin: '/cgu',
    page: 'terms',
    titre: "Conditions d'utilisation – Hironda",
    description: "Les conditions d'utilisation d'Hironda, le logiciel de gestion pour agences de voyage : compte, essai gratuit, abonnement, données et responsabilités.",
  },
  {
    chemin: '/confidentialite',
    page: 'privacy',
    titre: 'Politique de confidentialité – Hironda',
    description: 'Quelles données Hironda enregistre pour votre agence de voyage et vos clients, pourquoi, pendant combien de temps, et comment exercer vos droits.',
  },
]

export const pagePublique = (chemin: string) => PAGES_PUBLIQUES.find((p) => p.chemin === chemin)

export const adresse = (p: PagePublique) => SITE + p.chemin

/** Fiche d'Hironda pour Google (schema.org). Seulement des faits affichés sur le site : ni note ni avis. */
export function ficheHironda() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE}/#organisation`,
        name: AGENCY.name,
        url: `${SITE}/`,
        logo: `${SITE}/icons/icon-512.png`,
        email: AGENCY.email,
        telephone: AGENCY.whatsappAffiche,
        address: { '@type': 'PostalAddress', addressLocality: 'Dakar', addressCountry: 'SN' },
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE}/#site`,
        name: AGENCY.name,
        url: `${SITE}/`,
        inLanguage: 'fr',
        publisher: { '@id': `${SITE}/#organisation` },
      },
      {
        '@type': 'SoftwareApplication',
        name: AGENCY.name,
        url: `${SITE}/`,
        image: `${SITE}/partage.jpg`,
        description: PAGES_PUBLIQUES[0].description,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Navigateur web, sur ordinateur et téléphone',
        inLanguage: 'fr',
        publisher: { '@id': `${SITE}/#organisation` },
        offers: FORMULES.filter((f) => f.prix != null).map((f) => ({
          '@type': 'Offer',
          name: f.nom,
          description: f.accroche,
          price: f.prix,
          priceCurrency: 'XOF',
          priceSpecification: { '@type': 'UnitPriceSpecification', price: f.prix, priceCurrency: 'XOF', unitText: 'par mois' },
        })),
      },
    ],
  }
}

const texte = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** Les balises propres à une page, à placer dans <head>. L'aperçu partagé de l'accueil garde sa phrase. */
export function balises(p: PagePublique, apercu?: { titre: string; description: string }): string {
  const url = texte(adresse(p))
  const lignes = [
    `<title>${texte(p.titre)}</title>`,
    `<meta name="description" content="${texte(p.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${texte(apercu?.titre ?? p.titre)}" />`,
    `<meta property="og:description" content="${texte(apercu?.description ?? p.description)}" />`,
  ]
  // « < » écrit autrement : aucun texte ne peut refermer la balise script
  if (p.chemin === '/') lignes.push(`<script type="application/ld+json">${JSON.stringify(ficheHironda()).replace(/</g, '\\u003c')}</script>`)
  return lignes.join('\n    ')
}
