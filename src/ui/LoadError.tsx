// src/ui/LoadError.tsx
import React from 'react'
import Button from '@mui/material/Button'
import { AlertTriangle, Lock, WifiOff, RefreshCw } from './icons'
import { causeErreur, sansReponse } from '../lib/erreurs'

/**
 * État « le chargement a échoué » pour une liste ou un bloc de données : ce qui manque,
 * la vraie cause (réseau, droit, élément supprimé, panne), et quoi faire.
 * À afficher à la place d'un état vide quand la requête est en erreur :
 * une liste vide laisserait croire qu'il n'y a aucune donnée.
 */
export const LoadError: React.FC<{
  /** Ce qui n'a pas pu être chargé, ex. « les dépenses ». */
  what?: string
  /** L'erreur de la requête (`q.error`), pour dire la cause. */
  erreur?: unknown
  onRetry?: () => void
  className?: string
}> = ({ what = 'les données', erreur, onRetry, className = '' }) => {
  const statut = (erreur as any)?.response?.status as number | undefined
  const Icone = statut === 403 ? Lock : !erreur || sansReponse(erreur) ? WifiOff : AlertTriangle
  // Réessayer ne change rien à un droit manquant ni à un élément supprimé
  const utile = statut !== 403 && statut !== 404

  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/5 px-6 py-10 text-center ${className}`}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
        <Icone size={22} />
      </div>
      <div className="max-w-md">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {statut === 403 ? `Vous ne pouvez pas voir ${what}` : `Nous n'avons pas pu afficher ${what}`}
        </p>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {erreur ? causeErreur(erreur) : 'Vérifiez votre connexion, puis réessayez.'}
        </p>
      </div>
      {onRetry && utile && (
        <Button variant="contained" onClick={onRetry} startIcon={<RefreshCw size={18} />} sx={{ minHeight: 40, px: 2.5 }}>Réessayer</Button>
      )}
    </div>
  )
}

export default LoadError
