// src/lib/installation.ts
// Appli installable : enregistrement du service worker et proposition d'installation.
//
// Chrome, Edge et Android envoient « beforeinstallprompt » une seule fois, tôt : on le
// garde ici (démarré depuis main.tsx) pour pouvoir proposer « Installer » plus tard en
// un clic. iPhone ne l'envoie jamais : il faut passer par Partager, puis « Sur l'écran
// d'accueil » (voir la page /installer).
import { useSyncExternalStore } from 'react'

type ChoixInstallation = { outcome: 'accepted' | 'dismissed' }
type EvenementInstallation = Event & { prompt: () => Promise<void>; userChoice: Promise<ChoixInstallation> }

export type Appareil = 'iphone' | 'android' | 'ordinateur'

let proposition: EvenementInstallation | null = null
let installee = false
const abonnes = new Set<() => void>()
const prevenir = () => abonnes.forEach((f) => f())

function ouverteCommeAppli() {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function appareil(): Appareil {
  if (typeof navigator === 'undefined') return 'ordinateur'
  const ua = navigator.userAgent
  // iPad récent : se présente comme un Mac, mais tactile
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone'
  if (/Android/i.test(ua)) return 'android'
  return 'ordinateur'
}

/** À appeler une fois au démarrage (main.tsx). */
export function demarrerInstallation() {
  if (typeof window === 'undefined') return
  installee = ouverteCommeAppli()

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // pas de bandeau automatique : on propose depuis le menu du compte
    proposition = e as EvenementInstallation
    prevenir()
  })
  window.addEventListener('appinstalled', () => {
    proposition = null
    installee = true
    prevenir()
  })

  // En développement, Vite recharge les fichiers lui-même : pas de service worker
  if ('serviceWorker' in navigator && (import.meta as any).env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* l'appli marche aussi sans */ })
    })
  }
}

/** Ouvre la fenêtre d'installation du navigateur. Renvoie false si le navigateur ne le permet pas. */
export async function installer(): Promise<boolean> {
  const p = proposition
  if (!p) return false
  await p.prompt()
  const { outcome } = await p.userChoice
  proposition = null // utilisable une seule fois
  prevenir()
  return outcome === 'accepted'
}

const lire = () => (installee ? 'installee' : proposition ? 'proposable' : 'manuelle') as 'installee' | 'proposable' | 'manuelle'

/**
 * « installee » : déjà ouverte comme une appli ;
 * « proposable » : le navigateur peut installer en un clic ;
 * « manuelle » : il faut suivre les étapes (iPhone, ou navigateur qui n'a rien proposé).
 */
export function useInstallation() {
  return useSyncExternalStore(
    (f) => { abonnes.add(f); return () => { abonnes.delete(f) } },
    lire,
    () => 'manuelle' as const,
  )
}
