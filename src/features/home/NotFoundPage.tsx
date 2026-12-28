// src/features/home/NotFoundPage.tsx
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Button from '@mui/material/Button'
import { ArrowLeft } from '../../ui/icons'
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
        <h1 className="text-2xl font-bold tracking-tight">Cette page n'existe pas</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          L'adresse <span className="font-mono break-all">{pathname}</span> ne correspond à aucune page (erreur 404).
          Le lien est peut-être incomplet ou la page a été déplacée.
        </p>
        <Button component={Link} to={home.to} variant="contained" startIcon={<ArrowLeft size={18} />} sx={{ mt: 3, minHeight: 44, px: 2.5 }}>
          {home.label}
        </Button>
      </div>
    </div>
  )
}
