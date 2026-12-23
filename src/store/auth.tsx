import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, setImpersonatedAgency } from '../lib/axios'
import { causeErreur } from '../lib/erreurs'
import { oublierDocuments } from '../lib/pdfOnglet'
import { identifierPourSentry } from '../lib/sentry'

type Role = 'admin' | 'employee' | string
export type Utilisateur = {
  id: number
  nom?: string
  prenom?: string
  email: string
  /** Numéro WhatsApp */
  telephone?: string | null
  role?: Role
  actif?: number | boolean
  must_change_password?: boolean
  /** Un code est demandé après le mot de passe */
  double_verification?: boolean
  last_login_at?: string | null
  /** Photo de profil (null : les initiales s'affichent) */
  photo_url?: string | null
}

/**
 * Réponse de l'API quand une connexion s'ouvre (mot de passe, Google, inscription, code).
 * `cookie` : elle tient dans un cookie que le JavaScript ne peut pas lire ; sinon dans `token`.
 */
export type ReponseConnexion = { token?: string | null; cookie?: boolean; user?: Utilisateur | null }

/** `defi` : le mot de passe est juste, il reste à saisir le code de l'application. */
export type ResultatConnexion = { ok: true } | { ok: false; defi?: string; message?: string }

type AuthCtx = {
  user: Utilisateur | null
  connecte: boolean
  login: (email: string, password: string) => Promise<ResultatConnexion>
  /** Ouvre la session à partir de la réponse de l'API. Faux si la réponse n'en ouvre pas. */
  setSession: (r: ReponseConnexion) => boolean
  logout: () => Promise<void>
  refreshMe: () => Promise<Utilisateur | null>
}

const Ctx = createContext<AuthCtx | null>(null)
const STORAGE_KEY = 'ut_auth'

type Garde = { token?: string; cookie?: boolean; user: Utilisateur | null }

// Lu avant le premier rendu : l'AuthGuard sait tout de suite si une connexion est ouverte.
function lire(): Garde | null {
  try {
    const g = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return g?.cookie || g?.token ? g : null
  } catch {
    return null
  }
}

function garder(g: Garde) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(g)) } catch { /* stockage plein ou interdit */ }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [depart] = useState(lire)
  const [user, setUser] = useState<Utilisateur | null>(depart?.user ?? null)
  const [connecte, setConnecte] = useState(!!depart)
  // Les alertes d'erreur disent quel compte (son numéro seulement) a eu le problème
  useEffect(() => identifierPourSentry(user?.id), [user?.id])

  const oublier = () => {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem('auth_token')
    oublierDocuments()
    setImpersonatedAgency(null)
    setUser(null)
    setConnecte(false)
  }

  const refreshMe = async (): Promise<Utilisateur | null> => {
    try {
      const u = ((await api.get('/me')).data ?? null) as Utilisateur | null
      setUser(u)
      const g = lire()
      if (g) garder({ ...g, user: u })
      return u
    } catch {
      return null
    }
  }

  /**
   * Une connexion d'avant le cookie protégé garde son jeton dans le navigateur, à la portée
   * d'un script malveillant. On la fait passer dans le cookie, puis le jeton est effacé d'ici,
   * une fois vérifié que le cookie suffit.
   */
  const passerEnCookie = async () => {
    const g = lire()
    if (!g?.token || !navigator.cookieEnabled) return
    try {
      if (!(await api.post('/session/cookie')).data?.cookie) return
      const u = (await api.get('/me', { sansJeton: true })).data as Utilisateur
      setUser(u)
      garder({ cookie: true, user: u })
    } catch { /* API pas encore à jour : le jeton continue de servir */ }
  }

  useEffect(() => {
    if (depart) refreshMe().then((u) => { if (u) passerEnCookie() })
    // Déconnexion, ou autre compte, dans un autre onglet : celui-ci suit
    const suivre = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return
      const g = lire()
      if (!g) { setUser(null); setConnecte(false) }
      else if (e.oldValue && JSON.parse(e.oldValue)?.user?.id !== g.user?.id) window.location.reload()
    }
    window.addEventListener('storage', suivre)
    return () => window.removeEventListener('storage', suivre)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setSession = (r: ReponseConnexion): boolean => {
    if (!r.cookie && !r.token) return false
    const u = r.user ?? null
    garder(r.cookie ? { cookie: true, user: u } : { token: r.token!, user: u })
    setUser(u)
    setConnecte(true)
    return true
  }

  const login = async (email: string, password: string): Promise<ResultatConnexion> => {
    try {
      const { data } = await api.post('/login', { email, password })
      if (data?.double) return { ok: false, defi: data.defi }
      return setSession(data ?? {}) ? { ok: true } : { ok: false }
    } catch (e: any) {
      // 401 : la page dit elle-même quoi vérifier ; les autres refus (compte désactivé, trop d'essais) viennent du serveur
      return { ok: false, message: e?.response?.status === 401 ? undefined : causeErreur(e) }
    }
  }

  const logout = async (): Promise<void> => {
    try {
      await api.post('/logout')
    } catch {
      // ignore
    }
    oublier()
    window.location.href = '/login'
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => ({ user, connecte, login, setSession, logout, refreshMe }), [user, connecte])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = (): AuthCtx => {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
