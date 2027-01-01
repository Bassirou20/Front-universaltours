// src/ui/LectureSeule.tsx
// Profil Comptable (2026-12-22) : il gère l'argent et consulte les opérations sans les
// modifier ; les devis restent à l'équipe commerciale. L'API refuse le reste de toute façon :
// ici, on retire seulement les boutons qui ne serviraient qu'à essuyer un refus.
import React, { createContext, useContext } from 'react'
import Alert from '@mui/material/Alert'
import { useRole } from '../hooks/useRole'
import { Calculator } from './icons'

// Même cadre que les cartes des listes (ui/Liste importe ce fichier : pas d'import en retour)
const panneau = 'rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-panel shadow-[0_1px_2px_rgba(5,36,104,0.04),0_10px_28px_-14px_rgba(5,36,104,0.16)]'

const LectureSeuleCtx = createContext(false)

/** Vrai sur une page des opérations ouverte par le comptable. */
export const useLectureSeule = () => useContext(LectureSeuleCtx)

/** Pages des opérations (clients, réservations, visas, voyages…) : consultation pour le comptable. */
export function Operations({ children }: { children: React.ReactNode }) {
  const { isComptable } = useRole()
  if (!isComptable) return <>{children}</>
  return (
    <LectureSeuleCtx.Provider value>
      <div className="space-y-4">
        <Alert severity="info" role="status" sx={{ borderRadius: '10px', py: 0 }}>
          Profil Comptable : vous consultez cette page. Encaisser, renseigner un prix d'achat et envoyer une facture ou un reçu restent possibles.
        </Alert>
        {children}
      </div>
    </LectureSeuleCtx.Provider>
  )
}

/** Devis : préparés par l'équipe commerciale, fermés au profil Comptable. */
export function PasPourComptable({ children }: { children: React.ReactNode }) {
  const { isComptable } = useRole()
  if (!isComptable) return <>{children}</>
  return (
    <div className={`${panneau} px-6 py-14 text-center`}>
      <span aria-hidden className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]">
        <Calculator size={22} />
      </span>
      <h1 className="text-base font-bold text-gray-900 dark:text-white">Les devis sont réservés à l'équipe commerciale</h1>
      <p className="mx-auto mt-1 max-w-md text-sm text-gray-600 dark:text-gray-400">
        Votre profil Comptable n'y a pas accès. Un devis accepté devient une inscription : sa facture et ses paiements apparaissent dans Factures et Paiements.
      </p>
    </div>
  )
}
