// src/hooks/useUrlState.ts
// Filtres de liste conservés dans l'adresse (?q=…&page=2) : retrouvés après un
// retour arrière, un rechargement, ou un lien partagé à un collègue.
import { useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

type Updater<T> = T | ((prev: T) => T)

/**
 * Variante « texte ». La valeur par défaut n'apparaît pas dans l'adresse.
 * L'écriture lit window.location au moment de l'appel : plusieurs mises à jour
 * dans le même événement (ex. recherche + retour page 1) se cumulent.
 */
export function useUrlState<T extends string = string>(key: string, def: NoInfer<T>): [T, (v: Updater<T>) => void] {
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const value = (sp.get(key) ?? def) as T

  const set = useCallback((v: Updater<T>) => {
    const params = new URLSearchParams(window.location.search)
    const prev = (params.get(key) ?? def) as T
    const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v
    if (next === def || next === '') params.delete(key)
    else params.set(key, next)
    const search = params.toString()
    navigate({ search: search ? `?${search}` : '' }, { replace: true })
  }, [key, def, navigate])

  return [value, set]
}

/** Variante numérique (ex. numéro de page). */
export function useUrlNumber(key: string, def: number): [number, (v: Updater<number>) => void] {
  const [raw, setRaw] = useUrlState<string>(key, String(def))
  const n = Number(raw)
  const value = Number.isFinite(n) && n > 0 ? n : def
  const set = useCallback((v: Updater<number>) => {
    setRaw((prev) => {
      const p = Number(prev)
      const next = typeof v === 'function' ? v(Number.isFinite(p) && p > 0 ? p : def) : v
      return String(next)
    })
  }, [setRaw, def])
  return [value, set]
}
