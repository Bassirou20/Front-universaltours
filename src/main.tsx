import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// Police servie par notre site : les visites ne sont pas connues de Google
import '@fontsource-variable/figtree/wght.css'
import '@fontsource-variable/figtree/wght-italic.css'
import './index.css'
import { Application } from './Application'
import { PAGES } from './lib/pages'
import { pagePublique } from './lib/referencement'
import { demarrerInstallation } from './lib/installation'
import { demarrerSentry } from './lib/sentry'

// Appli installable : service worker et proposition d'installation (à capter tôt)
demarrerInstallation()
// Alertes d'erreur (Sentry), chargées après l'affichage ; rien sans VITE_SENTRY_DSN
demarrerSentry()

// NB : pas de réécriture d'URL avant le montage de React.
// La protection des routes est gérée par <AuthGuard> (qui lit le token de
// façon synchrone et redirige vers /login sans flash de contenu protégé).
// Réécrire l'URL ici cassait : le rechargement d'une page authentifiée
// (renvoyé à tort sur la landing), le lien de vérification d'email
// (/verify-email/:token) et les pages publiques /signup, /cgu, /confidentialite.

const racine = document.getElementById('root')!
const application = <Application routeur={BrowserRouter} />

function afficher() {
  racine.replaceChildren()
  ReactDOM.createRoot(racine).render(application)
}

// Accueil, démo et pages légales arrivent déjà écrites dans le HTML (scripts/pages-publiques.mjs) :
// React reprend la page telle quelle, une fois son code chargé. Partout ailleurs, il l'affiche lui-même.
const ecrite = racine.dataset.page
const page = ecrite && ecrite === window.location.pathname ? pagePublique(ecrite)?.page : undefined
if (page) {
  PAGES[page].precharger().then(
    () => ReactDOM.hydrateRoot(racine, application, {
      // Un écart entre le HTML et l'affichage est corrigé par React : ce n'est pas une panne à signaler
      onRecoverableError: (e) => { if ((import.meta as any).env.DEV) console.error(e) },
    }),
    afficher,
  )
} else {
  afficher()
}
