// src/features/home/NotFoundPage.tsx
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Button from '@mui/material/Button'
import { Compass, ArrowLeft } from '../../ui/icons'
import { useAuth } from '../../store/auth'
import { APP_NAME } from '../../lib/routeMeta'

/**
 * Page 404 : affichée pour toute adresse inconnue.
 * Propose un retour adapté : tableau de bord si connecté, accueil sinon.
 */
export default function NotFoundPage() {
  const { connecte } = useAuth()
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = `Page introuvable – ${APP_NAME}`
  }, [])

  const home = connecte
    ? { to: '/dashboard', label: 'Retour au tableau de bord' }
    : { to: '/', label: "Retour à l'accueil" }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 bg-[var(--ut-bg)] text-gray-900 dark:text-gray-100">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F07A1C]/10 dark:bg-[#F07A1C]/15 text-[var(--ut-orange)]">
          <Compass size={26} />
        </div>
        <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">Erreur 404</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Cette page n'existe pas</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          L'adresse <span className="font-mono break-all">{pathname}</span> ne correspond à aucune page.
          Le lien est peut-être incomplet ou la page a été déplacée.
        </p>
        <Button component={Link} to={home.to} variant="contained" startIcon={<ArrowLeft size={18} />} sx={{ mt: 3, minHeight: 44, px: 2.5 }}>
          {home.label}
        </Button>
      </div>
    </div>
  )
}
