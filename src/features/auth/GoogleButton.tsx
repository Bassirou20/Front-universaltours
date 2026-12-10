// src/features/auth/GoogleButton.tsx
// Bouton officiel « Continuer avec Google » (Google Identity Services).
// Google renvoie un jeton d'identité signé ; c'est l'API qui le vérifie
// (POST /auth/google ou /signup/google). Rien n'est stocké ici.
import { useEffect, useRef, useState } from 'react'

const CLIENT_ID = String((import.meta as any).env.VITE_GOOGLE_CLIENT_ID ?? '').trim()

/** Les boutons Google n'apparaissent que si l'identifiant du client est configuré. */
export const googleActif = CLIENT_ID !== ''

type GoogleId = {
  initialize: (o: {
    client_id: string
    callback: (r: { credential?: string }) => void
    ux_mode?: 'popup' | 'redirect'
    context?: 'signin' | 'signup' | 'use'
    auto_select?: boolean
    cancel_on_tap_outside?: boolean
  }) => void
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void
}
declare global {
  interface Window { google?: { accounts?: { id?: GoogleId } } }
}

let chargement: Promise<GoogleId> | null = null
function chargerGoogle(): Promise<GoogleId> {
  const deja = window.google?.accounts?.id
  if (deja) return Promise.resolve(deja)
  if (!chargement) {
    chargement = new Promise<GoogleId>((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.async = true
      s.onload = () => {
        const id = window.google?.accounts?.id
        if (id) resolve(id)
        else reject(new Error('Google indisponible'))
      }
      s.onerror = () => reject(new Error('Google indisponible'))
      document.head.appendChild(s)
    }).catch((e) => {
      chargement = null // un nouvel essai pourra recharger le script
      throw e
    })
  }
  return chargement
}

export function GoogleButton({
  texte = 'continue_with',
  contexte = 'signin',
  onCredential,
  disabled,
}: {
  texte?: 'signin_with' | 'signup_with' | 'continue_with'
  contexte?: 'signin' | 'signup'
  onCredential: (credential: string) => void
  disabled?: boolean
}) {
  const zone = useRef<HTMLDivElement>(null)
  const rappel = useRef(onCredential)
  rappel.current = onCredential
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'erreur'>('chargement')

  useEffect(() => {
    if (!googleActif) return
    let annule = false
    chargerGoogle()
      .then((gid) => {
        if (annule || !zone.current) return
        gid.initialize({
          client_id: CLIENT_ID,
          callback: (r) => { if (r.credential) rappel.current(r.credential) },
          ux_mode: 'popup',
          context: contexte,
          auto_select: false,
          cancel_on_tap_outside: true,
        })
        const largeur = Math.max(200, Math.min(400, Math.round(zone.current.getBoundingClientRect().width || 320)))
        zone.current.innerHTML = ''
        gid.renderButton(zone.current, {
          type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular',
          text: texte, logo_alignment: 'center', width: largeur, locale: 'fr',
        })
        setEtat('pret')
      })
      .catch(() => { if (!annule) setEtat('erreur') })
    return () => { annule = true }
  }, [texte, contexte])

  if (!googleActif) return null

  return (
    <div className="w-full">
      <div className={`relative w-full min-h-[44px] ${disabled ? 'pointer-events-none opacity-60' : ''}`} aria-busy={etat === 'chargement'}>
        {etat === 'chargement' && <div className="absolute inset-0 rounded-[4px] border border-gray-200 bg-gray-50 animate-pulse" aria-hidden="true" />}
        <div ref={zone} className="flex w-full justify-center" />
      </div>
      {etat === 'erreur' && (
        <p className="mt-1.5 text-center text-xs text-gray-600">
          Le bouton Google n'a pas pu se charger. Vérifiez votre connexion internet, ou utilisez votre email.
        </p>
      )}
    </div>
  )
}

/** Trait « ou » entre le bouton Google et le formulaire. */
export function SeparateurOu({ texte = 'ou' }: { texte?: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-gray-500" role="separator">
      <span className="h-px flex-1 bg-black/[0.10]" />
      <span>{texte}</span>
      <span className="h-px flex-1 bg-black/[0.10]" />
    </div>
  )
}
