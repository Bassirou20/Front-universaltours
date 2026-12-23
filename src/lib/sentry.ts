/**
 * Alertes d'erreur du site (Sentry) : seulement en production, et si VITE_SENTRY_DSN est donné.
 *
 * Chargé à part, une fois la page affichée : le site n'est pas ralenti. Les erreurs survenues
 * avant sont gardées puis envoyées. Les données des clients ne partent jamais : ni formulaires,
 * ni cookies, ni en-têtes, ni valeurs des paramètres d'adresse ; e-mails, numéros (téléphone,
 * passeport) et jetons des liens sont masqués dans les messages, les adresses et le fil des actions.
 */
import type { Breadcrumb, ErrorEvent as EvenementSentry } from '@sentry/react'

type ModuleSentry = typeof import('./sentryModule')

// Même lecture que les autres réglages Vite du site
const ENV = (import.meta as any).env
const DSN = String(ENV.VITE_SENTRY_DSN ?? '').trim()
const ACTIF = !!DSN && !!ENV.PROD
const MAX_EN_ATTENTE = 20

let sentry: ModuleSentry | null = null
let compte: string | null = null
const enAttente: Array<{ erreur: unknown; pile?: string }> = []

/** Masque ce qui ressemble à une donnée personnelle dans un texte libre. */
export function masquer(texte: string): string {
  return texte
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[e-mail]')
    // Jetons des liens clients : lettres ET chiffres, 24 signes ou plus
    .replace(/(?<![A-Za-z0-9_-])(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{24,}(?![A-Za-z0-9_-])/g, '[jeton]')
    // Téléphones et numéros de passeport : 6 chiffres ou plus, espaces et tirets compris
    .replace(/\+?\d(?:[\s.-]?\d){5,}/g, '[numéro]')
}

/** Adresse sans les valeurs des paramètres, sans ancre, sans le nom des PDF ouverts (« Facture … - client.pdf »). */
export function masquerAdresse(url: string): string {
  const ancre = url.indexOf('#')
  const sansAncre = ancre === -1 ? url : url.slice(0, ancre)
  const q = sansAncre.indexOf('?')
  const chemin = masquer(q === -1 ? sansAncre : sansAncre.slice(0, q)).replace(/\/document\/[^/]+\/[^/]+$/, '/document/[id]/[nom].pdf')
  if (q === -1) return chemin
  const noms = sansAncre.slice(q + 1).split('&').filter(Boolean).map((p) => `${p.split('=')[0]}=…`)
  return `${chemin}?${noms.join('&')}`
}

/** Fil des actions avant l'erreur : pas de console (elle peut contenir des fiches), adresses masquées. */
export function filtrerFilAriane(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console') return null
  const data = b.data ? { ...b.data } : undefined
  if (data) {
    for (const cle of ['url', 'from', 'to']) {
      if (typeof data[cle] === 'string') data[cle] = masquerAdresse(data[cle] as string)
    }
  }
  // Clics : le chemin de l'élément, sans le texte des attributs (un nom de client peut s'y trouver)
  let message = b.message
  if (message && b.category?.startsWith('ui.')) message = message.replace(/\[[^\]]*\]/g, '')
  return { ...b, data, message: message ? masquer(message) : message }
}

/** Dernier contrôle avant l'envoi. */
export function filtrerEvenement(e: EvenementSentry): EvenementSentry {
  e.message = e.message ? masquer(e.message) : e.message
  for (const x of e.exception?.values ?? []) {
    if (x.value) x.value = masquer(x.value)
  }
  if (e.request) {
    e.request = { url: e.request.url ? masquerAdresse(e.request.url) : undefined }
  }
  e.breadcrumbs = e.breadcrumbs?.map((b) => filtrerFilAriane(b)).filter((b): b is Breadcrumb => b !== null)
  e.user = compte ? { id: compte } : undefined
  return e
}

function retenir(ev: Event) {
  if (enAttente.length >= MAX_EN_ATTENTE) return
  if (ev instanceof PromiseRejectionEvent) enAttente.push({ erreur: ev.reason })
  else if (ev instanceof ErrorEvent) enAttente.push({ erreur: ev.error ?? ev.message })
}

export function demarrerSentry() {
  if (!ACTIF) return
  window.addEventListener('error', retenir)
  window.addEventListener('unhandledrejection', retenir)

  const charger = () => {
    import('./sentryModule')
      .then((S) => {
        S.init({
          dsn: DSN,
          environment: 'production',
          // Rien de ce que tape ou voit l'utilisateur
          dataCollection: {
            userInfo: false,
            cookies: false,
            httpHeaders: false,
            httpBodies: [],
            urlQueryParams: false,
            databaseQueryData: false,
            queues: false,
            stackFrameVariables: false,
            graphQL: { document: false, variables: false },
            genAI: { inputs: false, outputs: false },
            mcp: { inputs: false, outputs: false },
          },
          beforeBreadcrumb: (b) => filtrerFilAriane(b),
          beforeSend: (e) => filtrerEvenement(e),
          // Bruit sans conséquence, ou connexion coupée (déjà dite à l'utilisateur)
          ignoreErrors: ['ResizeObserver loop', 'Network Error', 'Failed to fetch', 'Load failed', 'AbortError', 'canceled'],
        })
        sentry = S
        window.removeEventListener('error', retenir)
        window.removeEventListener('unhandledrejection', retenir)
        for (const { erreur, pile } of enAttente.splice(0)) envoyer(erreur, pile)
      })
      // Bloqué (bloqueur de publicité, réseau) : le site marche sans
      .catch(() => {})
  }
  if (document.readyState === 'complete') setTimeout(charger, 0)
  else window.addEventListener('load', () => setTimeout(charger, 0), { once: true })
}

function envoyer(erreur: unknown, pile?: string) {
  sentry?.captureException(erreur, pile ? { contexts: { react: { componentStack: pile } } } : undefined)
}

/** Une page n'a pas pu s'afficher : Sentry est prévenu (si branché). */
export function signalerErreur(erreur: unknown, pile?: string) {
  if (!ACTIF) return
  if (sentry) envoyer(erreur, pile)
  else if (enAttente.length < MAX_EN_ATTENTE) enAttente.push({ erreur, pile })
}

/** Numéro du compte connecté (jamais son nom ni son e-mail), pour savoir qui a eu l'erreur. */
export function identifierPourSentry(id: number | string | null | undefined) {
  compte = id == null ? null : String(id)
}
