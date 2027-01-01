import { Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Loader2, FolderOpen } from './ui/icons'
import { AuthGuard, SuperAdminGuard } from './components/AuthGuard'
import { ModuleRequis } from './ui/ModulePro'
import { Operations, PasPourComptable } from './ui/LectureSeule'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { AppShell } from './components/layout/AppShell'
import { DocumentTitle } from './lib/routeMeta'
import { PAGES } from './lib/pages'

// ── Pages chargées à la demande (un fichier chacune), préchargeables : voir lib/pages ──
const {
  home: HomePage, login: LoginPage, signup: SignupPage, verifyEmail: VerifyEmailPage,
  forgotPassword: ForgotPasswordPage, resetPassword: ResetPasswordPage, terms: TermsPage,
  privacy: PrivacyPage, suivi: SuiviPage, proposition: PropositionPage, installer: InstallerPage, demo: DemoPage, demoVideo: DemoVideoPage, dashboard: Dashboard, rappels: RappelsPage, taches: TachesPage, clients: ClientsPage,
  produits: ProduitsPage, reservations: ReservationsPage, reservationDetails: ReservationDetailsPage,
  visas: VisasPage, visaDetails: VisaDetailsPage, voyages: VoyagesPage, voyageDetails: VoyageDetailsPage,
  departs: DepartsPage, departDetails: DepartDetailsPage, inscriptions: InscriptionsPage,
  inscriptionDetails: InscriptionDetailsPage, dossiers: DossiersPage, dossierDetails: DossierDetailsPage,
  cotations: CotationsPage, cotationEditor: CotationEditorPage, factures: FacturesPage, tri: TriPage,
  paiements: PaiementsPage, fournisseurs: FournisseursPage, users: UsersPage, depenses: DepensesPage,
  resultat: ResultatPage, avoirs: AvoirsPage, activites: ActivitesPage, profile: ProfilePage, notifications: NotificationsPage,
  agencySettings: AgencySettingsPage, subscription: SubscriptionPage, paiementTest: PaiementTestPage,
  saAgencies: SuperAdminAgenciesPage, saDashboard: SuperAdminDashboardPage, saActivity: SuperAdminActivityPage,
  saRevenue: SuperAdminRevenuePage, saAnnouncements: SuperAdminAnnouncementsPage, notFound: NotFoundPage,
} = PAGES

// ── Fallback léger pendant le chargement d'un chunk ──
function PageLoader() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-gray-500 dark:text-gray-500 gap-2 text-sm">
      <Loader2 size={16} className="animate-spin" />
      Chargement…
    </div>
  )
}

// Helper : enveloppe ErrorBoundary + Suspense pour chaque route paresseuse.
// La clé = chemin : changer de page efface une éventuelle erreur de la page précédente
// (sinon React réutilise la même ErrorBoundary et l'erreur reste affichée partout).
function L({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </ErrorBoundary>
  )
}

// Dossiers client : formule Pro et plus (module « dossiers »).
function Dossiers({ children }: { children: React.ReactNode }) {
  return (
    <ModuleRequis module="dossiers" Icone={FolderOpen} titre="Les dossiers client sont dans la formule Pro"
      texte="Réunissez le billet, l'hôtel et le visa d'un même voyage, avec une seule facture pour le client.">
      {children}
    </ModuleRequis>
  )
}

// /cotations/12 → /devis/12, /cotations/nouvelle?voyage=3 → /devis/nouveau?voyage=3
function AncienDevis() {
  const { pathname, search } = useLocation()
  const suite = pathname.replace(/^\/cotations\/?/, '')
  return <Navigate to={`/devis/${suite === 'nouvelle' ? 'nouveau' : suite}${search}`} replace />
}

export default function App() {
  return (
    <>
    <DocumentTitle />
    <Routes>
      {/* ── Public ── */}
      <Route path="/"                element={<L><HomePage /></L>} />
      <Route path="/login"             element={<L><LoginPage /></L>} />
      <Route path="/signup"            element={<L><SignupPage /></L>} />
      <Route path="/verify-email/:token" element={<L><VerifyEmailPage /></L>} />
      <Route path="/forgot-password"   element={<L><ForgotPasswordPage /></L>} />
      <Route path="/reset-password"    element={<L><ResetPasswordPage /></L>} />
      <Route path="/cgu"               element={<L><TermsPage /></L>} />
      <Route path="/confidentialite"   element={<L><PrivacyPage /></L>} />
      {/* Suivi d'un dossier par le client de l'agence (lien secret, sans compte) */}
      <Route path="/suivi/:token"      element={<L><SuiviPage /></L>} />
      {/* Proposition (cotation) lue et acceptée par le client (lien secret, sans compte) */}
      <Route path="/proposition/:token" element={<L><PropositionPage /></L>} />
      {/* Installer Hironda comme une application (lien envoyé à l'équipe) */}
      <Route path="/installer"         element={<L><InstallerPage /></L>} />
      {/* Démo vidéo : demandée sur /demo, ouverte par le lien personnel reçu par e-mail */}
      <Route path="/demo"              element={<L><DemoPage /></L>} />
      <Route path="/demo/:token"       element={<L><DemoVideoPage /></L>} />

      {/* ── Authenticated (AppShell layout) ── */}
      <Route element={<AuthGuard><AppShell /></AuthGuard>}>
        <Route path="/dashboard"            element={<L><Dashboard /></L>} />
        <Route path="/rappels"              element={<L><RappelsPage /></L>} />
        <Route path="/clients"              element={<L><Operations><ClientsPage /></Operations></L>} />
        <Route path="/hotels-vehicules"     element={<L><Operations><ProduitsPage /></Operations></L>} />
        {/* Anciens menus : liens et favoris toujours valables */}
        <Route path="/produits"             element={<Navigate to="/hotels-vehicules" replace />} />
        <Route path="/forfaits"             element={<Navigate to="/voyages" replace />} />
        <Route path="/dossiers"             element={<L><Dossiers><Operations><DossiersPage /></Operations></Dossiers></L>} />
        <Route path="/dossiers/:id"         element={<L><Dossiers><Operations><DossierDetailsPage /></Operations></Dossiers></L>} />
        <Route path="/reservations"         element={<L><Operations><ReservationsPage /></Operations></L>} />
        <Route path="/reservations/:id"     element={<L><Operations><ReservationDetailsPage /></Operations></L>} />
        <Route path="/visas"                element={<L><Operations><VisasPage /></Operations></L>} />
        <Route path="/visas/:id"            element={<L><Operations><VisaDetailsPage /></Operations></L>} />
        <Route path="/evisa-dossiers"       element={<Navigate to="/visas" replace />} />
        <Route path="/voyages"              element={<L><Operations><VoyagesPage /></Operations></L>} />
        <Route path="/voyages/:id"          element={<L><Operations><VoyageDetailsPage /></Operations></L>} />
        <Route path="/departs"              element={<L><Operations><DepartsPage /></Operations></L>} />
        <Route path="/departs/:id"          element={<L><Operations><DepartDetailsPage /></Operations></L>} />
        <Route path="/inscriptions"         element={<L><Operations><InscriptionsPage /></Operations></L>} />
        <Route path="/inscriptions/:id"     element={<L><Operations><InscriptionDetailsPage /></Operations></L>} />
        <Route path="/taches"               element={<L><TachesPage /></L>} />
        <Route path="/devis"                element={<L><PasPourComptable><CotationsPage /></PasPourComptable></L>} />
        <Route path="/devis/nouveau"        element={<L><PasPourComptable><CotationEditorPage /></PasPourComptable></L>} />
        <Route path="/devis/:id"            element={<L><PasPourComptable><CotationEditorPage /></PasPourComptable></L>} />
        {/* Ancien nom « Cotations » : liens, favoris et notifications toujours valables */}
        <Route path="/cotations"            element={<Navigate to="/devis" replace />} />
        <Route path="/cotations/nouvelle"   element={<AncienDevis />} />
        <Route path="/cotations/:id"        element={<AncienDevis />} />
        <Route path="/depenses"             element={<L><DepensesPage /></L>} />
        <Route path="/avoirs"               element={<L><AvoirsPage /></L>} />
        <Route path="/factures"             element={<L><FacturesPage /></L>} />
        <Route path="/factures/tri"         element={<L><TriPage /></L>} />
        <Route path="/paiements"            element={<L><PaiementsPage /></L>} />
        <Route path="/resultat"             element={<L><ResultatPage /></L>} />
        <Route path="/fournisseurs"         element={<L><FournisseursPage /></L>} />
        <Route path="/users"                element={<L><UsersPage /></L>} />
        <Route path="/activites"            element={<L><ActivitesPage /></L>} />
        <Route path="/profile"              element={<L><ProfilePage /></L>} />
        <Route path="/notifications"        element={<L><NotificationsPage /></L>} />
        <Route path="/agency/settings"      element={<L><AgencySettingsPage /></L>} />
        <Route path="/agency/abonnement"    element={<L><SubscriptionPage /></L>} />
        {/* Paiement de test (local seulement : l'API répond 404 en ligne) */}
        <Route path="/agency/abonnement/paiement-test/:reference" element={<L><PaiementTestPage /></L>} />

        {/* ── Plateforme : rôle super_admin uniquement ── */}
        <Route element={<SuperAdminGuard />}>
          <Route path="/super-admin/dashboard" element={<L><SuperAdminDashboardPage /></L>} />
          <Route path="/super-admin/agencies"  element={<L><SuperAdminAgenciesPage /></L>} />
          <Route path="/super-admin/revenue"   element={<L><SuperAdminRevenuePage /></L>} />
          <Route path="/super-admin/activity"  element={<L><SuperAdminActivityPage /></L>} />
          <Route path="/super-admin/announcements" element={<L><SuperAdminAnnouncementsPage /></L>} />
        </Route>
      </Route>

      {/* ── 404 : page dédiée (retour au dashboard si connecté, à l'accueil sinon) ── */}
      <Route path="*" element={<L><NotFoundPage /></L>} />
    </Routes>
    </>
  )
}
