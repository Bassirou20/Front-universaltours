
import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
// Police servie par notre site : les visites ne sont pas connues de Google
import '@fontsource-variable/figtree/wght.css'
import '@fontsource-variable/figtree/wght-italic.css'
import './index.css'
import { AuthProvider } from './store/auth'
import { ToastProvider } from './ui/Toasts'
import { PlanErrorListener } from './ui/PlanErrorListener'
import { ThemeMui } from './ui/mui/ThemeMui'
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

const qc = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      // Refus ou fiche supprimée (4xx) : réessayer ne change rien, on dit tout de suite pourquoi
      retry: (n, e: any) => n < 1 && !(e?.response?.status >= 400 && e?.response?.status < 500),
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
    mutations: {
      retry: 0,
    },
  },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}>
      <ThemeMui>
        <AuthProvider>
          <ToastProvider>
            <PlanErrorListener />
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </ToastProvider>
        </AuthProvider>
      </ThemeMui>
    </QueryClientProvider>
  </React.StrictMode>
)
