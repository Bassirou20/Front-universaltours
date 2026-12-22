// src/lib/navigation.ts
// Mémoire de la navigation, pour la barre de liens rapides et le bouton Retour :
// - la pile de l'onglet, rangée comme l'historique du navigateur (window.history.state.idx),
//   pour savoir où mène Retour et le dire ;
// - les pages ouvertes récemment et les pages épinglées, gardées par utilisateur (et par agence
//   quand le super-admin est entré dans une agence : une fiche d'une agence n'existe pas ailleurs).
// Le titre d'une fiche (nom du client, référence…) est lu dans son <h1> une fois chargé.
import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { getRouteBase, getRouteMeta } from './routeMeta'

export type PageVue = { chemin: string; titre: string | null }

type Etat = {
  cle: string
  /** Position dans l'historique de l'onglet → page vue à cette position */
  pile: Record<number, PageVue>
  idx: number
  recents: PageVue[]
  epingles: PageVue[]
}

const MAX_RECENTS = 10
export const MAX_EPINGLES = 8
/** Paramètres qui ouvrent une fiche ou un formulaire puis disparaissent de l'adresse */
const PARAMS_PASSAGERS = ['voir', 'nouveau']

let etat: Etat = { cle: '', pile: {}, idx: 0, recents: [], epingles: [] }
const abonnes = new Set<() => void>()

function changer(patch: Partial<Etat>, sauver: { pile?: boolean; liens?: boolean } = {}) {
  etat = { ...etat, ...patch }
  try {
    if (sauver.pile) sessionStorage.setItem(`nav-pile:${etat.cle}`, JSON.stringify(etat.pile))
    if (sauver.liens) localStorage.setItem(`liens-rapides:${etat.cle}`, JSON.stringify({ recents: etat.recents, epingles: etat.epingles }))
  } catch { /* stockage plein ou interdit : la barre marche quand même pour cette visite */ }
  abonnes.forEach((f) => f())
}

function lireJson<T>(stock: Storage, cle: string, defaut: T): T {
  try {
    const brut = stock.getItem(cle)
    return brut ? (JSON.parse(brut) as T) : defaut
  } catch {
    return defaut
  }
}

const pagesValides = (v: unknown): PageVue[] =>
  Array.isArray(v) ? v.filter((p) => p && typeof p.chemin === 'string' && p.chemin.startsWith('/')).map((p) => ({ chemin: p.chemin, titre: typeof p.titre === 'string' ? p.titre : null })) : []

function chargerCle(cle: string) {
  if (cle === etat.cle) return
  const liens = lireJson<{ recents?: unknown; epingles?: unknown }>(localStorage, `liens-rapides:${cle}`, {})
  changer({
    cle,
    pile: lireJson<Record<number, PageVue>>(sessionStorage, `nav-pile:${cle}`, {}),
    recents: pagesValides(liens.recents).slice(0, MAX_RECENTS),
    epingles: pagesValides(liens.epingles).slice(0, MAX_EPINGLES),
  })
}

/** Adresse gardée : sans les paramètres passagers (?voir=12 ouvre une fiche puis s'efface). */
export function cheminDe(pathname: string, search: string): string {
  const sp = new URLSearchParams(search)
  PARAMS_PASSAGERS.forEach((p) => sp.delete(p))
  const s = sp.toString()
  return s ? `${pathname}?${s}` : pathname
}

const pathnameDe = (chemin: string) => chemin.split('?')[0]

/** Pages de création ou d'aperçu : inutile d'y revenir par un lien rapide. */
function retenable(chemin: string): boolean {
  const p = pathnameDe(chemin)
  return !!getRouteBase(p) && !/\/(nouveau|nouvelle|new|edit)$/.test(p) && !p.includes('/paiement-test/')
}

function visiter(chemin: string, idx: number) {
  const avant = etat.pile[idx]
  const pile = { ...etat.pile, [idx]: { chemin, titre: avant?.chemin === chemin ? avant.titre : null } }
  changer({ pile, idx }, { pile: true })
}

function nommer(chemin: string, titre: string | null) {
  const maj = (l: PageVue[]) => (l.some((p) => p.chemin === chemin && p.titre !== titre) ? l.map((p) => (p.chemin === chemin ? { ...p, titre } : p)) : l)
  const pile = { ...etat.pile }
  let pileChangee = false
  for (const [k, p] of Object.entries(pile)) {
    if (p.chemin === chemin && p.titre !== titre) { pile[Number(k)] = { ...p, titre }; pileChangee = true }
  }
  const recents = maj(etat.recents)
  const epingles = maj(etat.epingles)
  if (!pileChangee && recents === etat.recents && epingles === etat.epingles) return
  changer({ pile, recents, epingles }, { pile: pileChangee, liens: recents !== etat.recents || epingles !== etat.epingles })
}

function retenir(chemin: string) {
  if (!retenable(chemin)) return
  const titre = etat.pile[etat.idx]?.chemin === chemin ? etat.pile[etat.idx].titre : null
  // Une liste ne compte qu'une fois, avec ses derniers filtres
  const p = pathnameDe(chemin)
  const recents = [{ chemin, titre }, ...etat.recents.filter((r) => pathnameDe(r.chemin) !== p)].slice(0, MAX_RECENTS)
  changer({ recents }, { liens: true })
}

export function epingler(page: PageVue) {
  if (etat.epingles.some((e) => e.chemin === page.chemin)) return
  changer({ epingles: [...etat.epingles, page].slice(-MAX_EPINGLES) }, { liens: true })
}

export function desepingler(chemin: string) {
  changer({ epingles: etat.epingles.filter((e) => e.chemin !== chemin) }, { liens: true })
}

/**
 * Titre d'une fiche (/reservations/12) : son <h1>, s'il dit autre chose que le nom de la rubrique.
 * Une liste ou le tableau de bord garde le nom de la rubrique (« Bonjour Awa » n'en est pas un).
 */
function lireTitre(pathname: string): string | null | undefined {
  if (getRouteBase(pathname) === pathname) return null
  const h1 = document.querySelector('main h1')
  if (!h1) return undefined
  // Le premier morceau de texte seulement : « VAG-AV-261222-001 », sans la pastille « Confirmée » qui suit
  const parcours = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT)
  let parent: Node | null = null
  const morceaux: string[] = []
  for (let n = parcours.nextNode(); n; n = parcours.nextNode()) {
    if (!(n.textContent ?? '').trim()) continue
    if (parent && n.parentNode !== parent) break
    parent = n.parentNode
    morceaux.push(n.textContent ?? '')
  }
  const t = morceaux.join('').replace(/\s+/g, ' ').trim().slice(0, 80)
  const libelle = getRouteMeta(pathname)?.label ?? ''
  return !t || t.toLowerCase() === libelle.toLowerCase() ? null : t
}

const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f) } }
const lire = () => etat

export function useNavigation(): Etat {
  return useSyncExternalStore(abonner, lire, lire)
}

/**
 * Suit chaque page ouverte. Monté une fois dans la coque de l'application.
 * `cle` : l'utilisateur (et l'agence où le super-admin est entré).
 */
export function useSuiviNavigation(cle: string) {
  const loc = useLocation()
  useEffect(() => { if (cle) chargerCle(cle) }, [cle])

  useEffect(() => {
    if (!cle) return
    const chemin = cheminDe(loc.pathname, loc.search)
    visiter(chemin, Number(window.history.state?.idx ?? 0))
    // Le titre arrive avec les données ; la page n'entre dans les récents que si on y reste
    // (une redirection ou un ?voir= effacé aussitôt ne compte pas)
    const minuteurs = [200, 600, 1500, 3000].map((ms) => window.setTimeout(() => {
      const t = lireTitre(loc.pathname)
      if (t !== undefined) nommer(chemin, t)
      if (ms === 600) retenir(chemin)
    }, ms))
    return () => minuteurs.forEach((m) => window.clearTimeout(m))
  }, [cle, loc.pathname, loc.search, loc.key])
}

/**
 * Où mène Retour : la page précédente de l'onglet si c'est une page de l'application (pas la
 * connexion ni l'accueil public), sinon la liste d'une fiche ouverte par un lien.
 */
export function destinationRetour(e: Etat, pathname: string): { precedente: boolean; page: PageVue } | null {
  const avant = e.idx > 0 ? e.pile[e.idx - 1] : undefined
  if (avant) return { precedente: true, page: avant }
  const base = getRouteBase(pathname)
  return base && base !== pathname ? { precedente: false, page: { chemin: base, titre: null } } : null
}

/** Ce qu'on lit sur un lien : le titre de la fiche, sinon le nom de la rubrique. */
export function nomDe(page: PageVue): string {
  return page.titre || getRouteMeta(pathnameDe(page.chemin))?.label || 'Page précédente'
}
