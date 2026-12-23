// src/lib/axios.ts
import axios from "axios"
import { oublierDocuments } from "./pdfOnglet"

// En production, la compilation exige VITE_API_BASE_URL (vite.config.ts) : le repli ne sert qu'en local
export const API_BASE =
  (import.meta as any).env.VITE_API_BASE_URL || ((import.meta as any).env.DEV ? "http://127.0.0.1:8000/api" : "/api")

declare module "axios" {
  interface AxiosRequestConfig {
    /** Demande faite avec le seul cookie de connexion, sans le jeton gardé dans le navigateur. */
    sansJeton?: boolean
  }
}

export const api = axios.create({
  baseURL: API_BASE,
  // La connexion voyage dans un cookie que le JavaScript ne peut pas lire (hironda.com → api.hironda.com)
  withCredentials: true,
})

const STORAGE_KEY = "ut_auth"

// Adresses où un refus (401) se dit dans la page : mauvais mot de passe, compte Google refusé…
const SANS_RENVOI = ["/login", "/login/double", "/auth/google", "/signup", "/signup/google"]

/** Jeton gardé dans le navigateur : seulement quand le cookie protégé n'est pas possible (ancienne adresse, essais). */
function readToken(): string | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      const token = parsed?.token
      if (typeof token === "string" && token.length > 0) return token
    } catch {
      // ignore JSON parse errors
    }
  }

  // Fallback (ancienne clé si jamais tu l’avais utilisée)
  const legacy = localStorage.getItem("auth_token")
  if (legacy && legacy.length > 0) return legacy

  return null
}

// ── Impersonation super_admin ────────────────────────────────────────────────
// Quand un super_admin « entre » dans une agence, on mémorise son id et on
// l'envoie dans l'en-tête X-Agency-Id (lu par le middleware SetTenantContext
// du backend, qui l'ignore pour les utilisateurs normaux).
const IMPERSONATE_KEY = "ut_impersonate_agency_id"

export function getImpersonatedAgency(): number | null {
  try {
    const raw = localStorage.getItem(IMPERSONATE_KEY)
    if (!raw) return null
    const id = Number(raw)
    return Number.isInteger(id) && id > 0 ? id : null
  } catch {
    return null
  }
}

export function setImpersonatedAgency(agencyId: number | null): void {
  try {
    if (agencyId == null) localStorage.removeItem(IMPERSONATE_KEY)
    else localStorage.setItem(IMPERSONATE_KEY, String(agencyId))
  } catch {
    // stockage indisponible : on ignore
  }
}

// Codes 403 liés à la formule (cf EnsurePlanFeature / UserController côté API)
const PLAN_ERROR_CODES = ["feature_not_in_plan", "user_limit_reached"]

// Intercepteur pour mettre le Bearer (+ X-Agency-Id en mode impersonate)
api.interceptors.request.use((config) => {
  config.headers = config.headers ?? {}
  // Réservé à ce site : un autre site ne peut pas envoyer cet en-tête, donc pas se servir du cookie
  if (navigator.cookieEnabled) (config.headers as any)["X-Hironda"] = "1"
  const token = config.sansJeton ? null : readToken()
  if (token) {
    ;(config.headers as any).Authorization = `Bearer ${token}`
  }
  const agencyId = getImpersonatedAgency()
  if (agencyId) {
    ;(config.headers as any)["X-Agency-Id"] = String(agencyId)
  }
  return config
})

// 401 -> logout + redirection login ; 403 « formule » -> event ut:plan-error
api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const status = err?.response?.status
    // Un PDF ou un Excel refusé arrive sous forme de fichier : on y lit la raison
    if (err?.response?.data instanceof Blob && err.response.data.type.includes('json')) {
      try { err.response.data = JSON.parse(await err.response.data.text()) } catch { /* illisible : le statut suffit */ }
    }
    if (status === 401) {
      if (err.config?.sansJeton || SANS_RENVOI.includes(err.config?.url)) return Promise.reject(err)
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem("auth_token") // nettoyage legacy
      oublierDocuments()
      setImpersonatedAgency(null)
      location.href = "/login"
    } else if (status === 403) {
      const data = err.response?.data
      if (data?.code === 'trial_expired' || data?.code === 'subscription_expired') {
        // Accès échu : AppNotices recharge l'agence et affiche le bandeau bloquant.
        window.dispatchEvent(new CustomEvent('ut:trial-expired', { detail: { code: data.code } }))
      }
      if (data?.code === 'mot_de_passe_provisoire' && location.pathname !== '/profile') {
        // Mot de passe remis par un responsable : à remplacer avant d'ouvrir les données
        location.href = '/profile?force_pwd=1'
      }
      if (data?.code === 'acces_support_requis' && getImpersonatedAgency()) {
        // Super-admin : le propriétaire n'a pas ouvert son agence, ou l'accès a pris fin
        setImpersonatedAgency(null)
        try { sessionStorage.setItem('ut_acces_fini', data.message ?? "L'accès à cette agence a pris fin.") } catch { /* stockage indisponible */ }
        location.href = '/super-admin/agencies'
      }
      if (data?.code === 'email_not_verified') {
        // Enregistrement refusé faute d'email confirmé : AppNotices l'explique.
        window.dispatchEvent(new CustomEvent('ut:email-not-verified'))
      }
      if (PLAN_ERROR_CODES.includes(data?.code)) {
        // Écouté par <PlanErrorListener /> qui affiche le toast.
        window.dispatchEvent(
          new CustomEvent("ut:plan-error", {
            detail: { code: data.code, message: data.message ?? null },
          })
        )
      }
    }
    return Promise.reject(err)
  }
)
