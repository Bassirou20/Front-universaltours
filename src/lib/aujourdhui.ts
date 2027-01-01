// src/lib/aujourdhui.ts
// La date du jour sur les pages publiques, déjà écrites en HTML à la mise en ligne.
import { useEffect, useState } from 'react'

const DATE_DU_SITE = String((import.meta as any).env.VITE_DATE_DU_SITE ?? '')

/**
 * D'abord la date de la mise en ligne, la même que dans le HTML reçu (sinon React devrait tout
 * réafficher), puis aussitôt la vraie date du jour.
 */
export function useAujourdhui(): Date {
  const [date, setDate] = useState(() => (DATE_DU_SITE ? new Date(DATE_DU_SITE) : new Date()))
  useEffect(() => setDate(new Date()), [])
  return date
}
