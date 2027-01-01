// src/lib/pages.tsx
// Pages de l'application, chargées à la demande (un fichier par page), et préchargement.
//
// Chaque page n'est téléchargée qu'au premier passage. Pour que le menu réponde tout de suite,
// on la télécharge en avance : au survol (ou au toucher) d'un lien du menu, et pendant les
// temps morts après l'ouverture de l'application. Une page déjà téléchargée s'affiche
// directement, sans l'étape « Chargement… ».
import { lazy, useState, type ComponentType } from 'react'

type Module = { default: ComponentType<object> }
type Chargeur = () => Promise<Module>

export type Page = ComponentType<object> & { precharger: () => Promise<Module> }

/**
 * Après une mise en ligne, les fichiers de l'ancienne version n'existent plus : un onglet
 * ouvert avant ne trouve plus la page demandée. On recharge alors une fois pour prendre la
 * nouvelle version (l'adresse est déjà celle de la page voulue). Jamais deux fois de suite.
 */
function rechargerUneFois(): boolean {
  try {
    const derniere = Number(sessionStorage.getItem('ut_rechargement_version') || 0)
    if (Date.now() - derniere < 15_000) return false
    sessionStorage.setItem('ut_rechargement_version', String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}

/** Page chargée à la demande, préchargeable. */
function page(charger: Chargeur): Page {
  let composant: ComponentType<object> | null = null
  let enCours: Promise<Module> | null = null

  const precharger = () => {
    enCours ??= charger().then(
      (m) => { composant = m.default; return m },
      (e) => { enCours = null; throw e },
    )
    return enCours
  }
  // Ouverture demandée par la personne : en cas d'échec, rechargement unique (voir plus haut).
  // Le préchargement en fond, lui, échoue sans bruit.
  const Paresseuse = lazy(() => precharger().catch((e) => {
    if (rechargerUneFois()) return new Promise<Module>(() => {})
    throw e
  }))

  function PageChargee(props: object) {
    // Choisi une fois pour toutes à l'affichage : la page n'est jamais remontée en cours de route.
    const [Composant] = useState<ComponentType<object>>(() => composant ?? Paresseuse)
    return <Composant {...props} />
  }
  return Object.assign(PageChargee, { precharger })
}

export const PAGES = {
  home:                 page(() => import('../features/home/HomePage')),
  login:                page(() => import('../features/auth/LoginPage')),
  signup:               page(() => import('../features/auth/SignupPage')),
  verifyEmail:          page(() => import('../features/auth/VerifyEmailPage')),
  forgotPassword:       page(() => import('../features/auth/ForgotPasswordPage')),
  resetPassword:        page(() => import('../features/auth/ResetPasswordPage')),
  terms:                page(() => import('../features/legal/TermsPage')),
  privacy:              page(() => import('../features/legal/PrivacyPage')),
  suivi:                page(() => import('../features/suivi/SuiviPage')),
  proposition:          page(() => import('../features/cotations/PropositionPage')),
  installer:            page(() => import('../features/installer/InstallerPage')),
  demo:                 page(() => import('../features/demo/DemoPage')),
  demoVideo:            page(() => import('../features/demo/DemoVideoPage')),
  dashboard:            page(() => import('../features/dashboard/Dashboard')),
  rappels:              page(() => import('../features/rappels/RappelsPage')),
  taches:               page(() => import('../features/taches/TachesPage')),
  clients:            page(() => import('../features/clients/ClientsPage')),
  produits:             page(() => import('../features/produits/ProduitsPage')),
  reservations:         page(() => import('../features/reservations/ReservationsPage')),
  reservationDetails:   page(() => import('../features/reservations/ReservationDetailsPage')),
  visas:                page(() => import('../features/visas/VisasPage')),
  visaDetails:          page(() => import('../features/visas/VisaDetailsPage')),
  voyages:              page(() => import('../features/voyages/VoyagesPage')),
  voyageDetails:        page(() => import('../features/voyages/VoyageDetailsPage')),
  departs:              page(() => import('../features/voyages/DepartsPage')),
  departDetails:        page(() => import('../features/voyages/DepartDetailsPage')),
  inscriptions:         page(() => import('../features/voyages/InscriptionsPage')),
  inscriptionDetails:   page(() => import('../features/voyages/InscriptionDetailsPage')),
  dossiers:             page(() => import('../features/dossiers/DossiersPage')),
  dossierDetails:       page(() => import('../features/dossiers/DossierDetailsPage')),
  cotations:            page(() => import('../features/cotations/CotationsPage')),
  cotationEditor:       page(() => import('../features/cotations/CotationEditorPage')),
  factures:             page(() => import('../features/factures/FacturesPage')),
  tri:                  page(() => import('../features/factures/TriPage')),
  paiements:            page(() => import('../features/paiements/PaiementsPage')),
  fournisseurs:         page(() => import('../features/fournisseurs/FournisseursPage')),
  users:                page(() => import('../features/users/UsersPage')),
  depenses:             page(() => import('../features/depenses/DepensesPage')),
  resultat:             page(() => import('../features/comptabilite/ResultatPage')),
  avoirs:               page(() => import('../features/avoirs/AvoirsPage')),
  activites:            page(() => import('../features/activites/ActivitesPage')),
  profile:              page(() => import('../features/profile/ProfilePage')),
  notifications:        page(() => import('../features/notifications/NotificationsPage')),
  agencySettings:       page(() => import('../features/agency/AgencySettingsPage')),
  subscription:         page(() => import('../features/agency/SubscriptionPage')),
  paiementTest:         page(() => import('../features/agency/PaiementTestPage')),
  saAgencies:           page(() => import('../features/superadmin/SuperAdminAgenciesPage')),
  saDashboard:          page(() => import('../features/superadmin/SuperAdminDashboardPage')),
  saActivity:           page(() => import('../features/superadmin/SuperAdminActivityPage')),
  saRevenue:            page(() => import('../features/superadmin/SuperAdminRevenuePage')),
  saAnnouncements:      page(() => import('../features/superadmin/SuperAdminAnnouncementsPage')),
  notFound:             page(() => import('../features/home/NotFoundPage')),
} satisfies Record<string, Page>

/** Liens du menu : chemin, puis la page et, s'il y en a une, sa fiche détail. */
const PAR_CHEMIN: Record<string, Page[]> = {
  '/dashboard':               [PAGES.dashboard],
  '/rappels':                 [PAGES.rappels],
  '/taches':                  [PAGES.taches],
  '/clients':                 [PAGES.clients],
  '/dossiers':                [PAGES.dossiers, PAGES.dossierDetails],
  '/reservations':            [PAGES.reservations, PAGES.reservationDetails],
  '/voyages':                 [PAGES.voyages, PAGES.voyageDetails],
  '/departs':                 [PAGES.departs, PAGES.departDetails],
  '/inscriptions':            [PAGES.inscriptions, PAGES.inscriptionDetails],
  '/visas':                   [PAGES.visas, PAGES.visaDetails],
  '/devis':                   [PAGES.cotations, PAGES.cotationEditor],
  '/factures':                [PAGES.factures],
  '/paiements':               [PAGES.paiements],
  '/resultat':                [PAGES.resultat],
  '/avoirs':                  [PAGES.avoirs],
  '/depenses':                [PAGES.depenses],
  '/fournisseurs':            [PAGES.fournisseurs],
  '/hotels-vehicules':        [PAGES.produits],
  '/users':                   [PAGES.users],
  '/activites':               [PAGES.activites],
  '/profile':                 [PAGES.profile],
  '/notifications':           [PAGES.notifications],
  '/agency/settings':         [PAGES.agencySettings],
  '/agency/abonnement':       [PAGES.subscription],
  '/super-admin/dashboard':   [PAGES.saDashboard],
  '/super-admin/agencies':    [PAGES.saAgencies],
  '/super-admin/revenue':     [PAGES.saRevenue],
  '/super-admin/activity':    [PAGES.saActivity],
  '/super-admin/announcements': [PAGES.saAnnouncements],
}

/** Précharge la page d'un lien (survol, toucher, clavier). Sans effet si déjà fait. */
export function prechargerPage(chemin: string) {
  const liste = PAR_CHEMIN[chemin]
  if (!liste) return
  // La page tout de suite ; sa fiche détail juste après, sans gêner la première
  liste[0].precharger().then(() => liste.slice(1).forEach((p) => p.precharger().catch(() => {})), () => {})
}

/** Connexion lente ou « économie de données » demandée : on ne télécharge rien en avance. */
function connexionEconome(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !!c && (c.saveData === true || /(^|-)2g$/.test(c.effectiveType ?? ''))
}

const attendreTempsMort = () => new Promise<void>((ok) => {
  const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }
  if (w.requestIdleCallback) w.requestIdleCallback(() => ok(), { timeout: 3000 })
  else setTimeout(ok, 300)
})

/**
 * Pendant les temps morts, une page à la fois, télécharge les pages du menu
 * (dans l'ordre donné) pour que les premiers clics soient immédiats.
 * Commence après un délai, pour ne pas ralentir la page qui s'ouvre.
 * Renvoie une fonction qui arrête le préchargement.
 */
export function prechargerEnFond(chemins: string[], delaiMs = 2500): () => void {
  let arrete = false
  if (connexionEconome()) return () => {}
  const minuteur = setTimeout(async () => {
    for (const chemin of chemins) {
      for (const p of PAR_CHEMIN[chemin] ?? []) {
        if (arrete) return
        await attendreTempsMort()
        if (arrete) return
        try { await p.precharger() } catch { return }
      }
    }
  }, delaiMs)
  return () => { arrete = true; clearTimeout(minuteur) }
}
