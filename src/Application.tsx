// src/Application.tsx
// L'application complète, sans son routeur : la même dans le navigateur (main.tsx) et au moment
// de la mise en ligne, quand les pages publiques sont écrites en HTML (entree-serveur.tsx).
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { AuthProvider } from './store/auth'
import { ToastProvider } from './ui/Toasts'
import { PlanErrorListener } from './ui/PlanErrorListener'
import { ThemeMui } from './ui/mui/ThemeMui'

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

export function Application({ routeur: Routeur }: { routeur: React.ComponentType<{ children: React.ReactNode }> }) {
  return (
    <React.StrictMode>
      <QueryClientProvider client={qc}>
        <ThemeMui>
          <AuthProvider>
            <ToastProvider>
              <PlanErrorListener />
              <Routeur>
                <App />
              </Routeur>
            </ToastProvider>
          </AuthProvider>
        </ThemeMui>
      </QueryClientProvider>
    </React.StrictMode>
  )
}
