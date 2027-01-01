
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/vite-plugin'

export default defineConfig(({ mode, command, isSsrBuild }) => {
  // En production, l'adresse de l'API doit être donnée (variable Vercel) : jamais de repli sur localhost
  if (mode === 'production' && !loadEnv(mode, process.cwd(), 'VITE_').VITE_API_BASE_URL && !process.env.VITE_API_BASE_URL) {
    throw new Error("VITE_API_BASE_URL manque : indiquez l'adresse https de l'API (ex. https://api.exemple.com/api).")
  }
  // Alertes d'erreur lisibles : les cartes du code partent chez Sentry puis sont effacées du site.
  // Seulement si SENTRY_AUTH_TOKEN est donné (variable Vercel) ; sinon rien ne change.
  const cartes = !!process.env.SENTRY_AUTH_TOKEN
  // Jour de la mise en ligne (à midi : le même jour partout), écrit dans les pages publiques (src/lib/aujourdhui.ts)
  const jour = `${new Date().toISOString().slice(0, 10)}T12:00:00Z`
  return {
  plugins: [
    react(),
    ...(cartes && !isSsrBuild
      ? [sentryVitePlugin({
          org: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
          authToken: process.env.SENTRY_AUTH_TOKEN,
          telemetry: false,
          sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
        })]
      : []),
  ],
  define: { 'import.meta.env.VITE_DATE_DU_SITE': JSON.stringify(command === 'build' ? jour : '') },
  // Port fixe : si 5173 est déjà pris (un autre projet), Vite s'arrête avec
  // « Port 5173 is already in use » au lieu de passer en douce sur 5174.
  server: { port: 5173, strictPort: true },
  optimizeDeps: {
    entries: ['index.html'],
    include: [
      'react','react-dom','react-router-dom',
      '@tanstack/react-query','axios','recharts',
      'react-hook-form','zod','@hookform/resolvers'
    ]
  },
  build: {
    chunkSizeWarningLimit: 800,
    // « hidden » : cartes faites pour Sentry seulement, jamais servies aux visiteurs
    sourcemap: cartes ? 'hidden' : false,
    // ⚠️ Pas de manualChunks personnalisés.
    //
    // Les anciens splits (vendor-react / vendor-misc / vendor-icons / ...) cassaient
    // l'ordre de chargement : certains chunks dépendaient de React mais Rollup ne
    // garantissait pas leur ordre dans le HTML, d'où des erreurs runtime du type :
    //   "Cannot read properties of undefined (reading 'createContext')"
    //   "Cannot read properties of undefined (reading '__SECRET_INTERNALS...')"
    //
    // On laisse Vite/Rollup gérer le code splitting tout seul à partir des
    // React.lazy() qui sont déjà en place sur toutes les routes. C'est moins
    // optimal pour le cache cross-deploy, mais c'est FIABLE.
  },
}
})
