// src/features/suivi/pagePublique.tsx
// Ce que partagent les pages ouvertes par le CLIENT d'une agence avec un lien secret
// (suivi de son dossier, proposition) : sobres, pensées pour le téléphone, toujours en
// clair, à la couleur de l'agence.
import React, { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { API_BASE } from '../../lib/axios'
import { normalizePhone } from '../../lib/whatsapp'
import logoHironda from '../../assets/brand/hironda-mark.png'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles'
import { Mail, MessageCircle, Phone, RefreshCw } from '../../ui/icons'
import { causeErreur, sansReponse } from '../../lib/erreurs'

export type AgencePublique = {
  nom: string; logo_url: string | null; couleur: string; telephone: string | null; email: string | null; adresse: string | null
  whatsapp: string | null
}

const DEFAUT = '#052468'

/** Client HTTP à part : ni jeton d'un agent, ni redirection vers la connexion. */
export const http = axios.create({ baseURL: API_BASE })

export const dateFr = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Lu par le client de l'agence, qui ne connaît pas Hironda : on le renvoie vers son agence. */
export function messageErreur(e: any, defaut: string): string {
  const quoi = defaut.replace(/\s*\.\s*$/, '')
  if (e?.response?.status === 413) return `${quoi}. Le fichier est trop lourd : 10 Mo au maximum.`
  if (e?.response?.status >= 500) return `${quoi}. Le problème ne vient pas de vous : réessayez dans quelques minutes, ou appelez votre agence.`
  if (sansReponse(e)) return `${quoi}. ${navigator.onLine === false ? "Vous n'êtes pas connecté à internet." : 'La connexion est trop faible ou a été coupée.'} Vérifiez votre réseau, puis réessayez.`
  return causeErreur(e, `${quoi}. Réessayez, ou appelez votre agence.`)
}

/** Couleur lisible en texte blanc ; sinon le marine par défaut. */
export function couleurSure(hex?: string | null): string {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return DEFAUT
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (l + 0.05) >= 4.5 ? hex : DEFAUT
}

/** Le cadre : fond clair, couleur de l'agence, page ni indexée ni transmise aux autres sites. */
export function CadrePublic({ agence, titre, chargement, large = false, children }: {
  agence: AgencePublique | null; titre?: string | null
  /** Texte lu pendant le chargement ; null quand la page est prête */
  chargement: string | null
  /** Page en cartes sur toute la largeur (suivi du dossier) plutôt qu'une colonne de téléphone */
  large?: boolean
  children: React.ReactNode
}) {
  const couleur = couleurSure(agence?.couleur)

  useEffect(() => {
    const metas = [['robots', 'noindex,nofollow'], ['referrer', 'no-referrer']].map(([name, content]) => {
      const m = document.createElement('meta')
      m.name = name; m.content = content
      document.head.appendChild(m)
      return m
    })
    const racine = document.documentElement
    const sombre = racine.classList.contains('dark')
    racine.classList.remove('dark')
    return () => { metas.forEach((m) => m.remove()); if (sombre) racine.classList.add('dark') }
  }, [])
  useEffect(() => {
    if (agence?.nom) document.title = titre ? `${titre} – ${agence.nom}` : agence.nom
  }, [agence?.nom, titre])

  // Boutons et champs Material à la couleur de l'agence, pas à celle d'Hironda
  const theme = useMemo(() => (outer: Theme) => createTheme({ ...outer, palette: { ...outer.palette, primary: { main: couleur, contrastText: '#fff' } } }), [couleur])

  return (
    <ThemeProvider theme={theme}>
      <div className={`min-h-screen text-[#111827] text-sm leading-relaxed ${large ? 'bg-[#f3f5f8]' : 'bg-[#f6f7f9]'}`} style={{ colorScheme: 'light' }}>
        <div className={large ? 'min-h-screen w-full flex flex-col' : 'mx-auto min-h-screen w-full max-w-lg bg-white sm:border-x border-[#eceef2] flex flex-col'}>
          {chargement ? (
            <div className="flex-1 flex items-center justify-center" role="status">
              <CircularProgress size={28} /><span className="sr-only">{chargement}</span>
            </div>
          ) : children}
        </div>
      </div>
    </ThemeProvider>
  )
}

export function EnTete({ agence, reference }: { agence: AgencePublique | null; reference?: string | null }) {
  const [casse, setCasse] = useState(false)
  return (
    <header className="flex items-center justify-between gap-3 border-b border-[#eceef2] px-5 py-3.5">
      <div className="flex items-center gap-2.5 min-w-0">
        {/* Tant que l'agence n'a pas mis son logo : celui de Hironda, à côté de son nom */}
        {agence && !casse
          ? <img src={agence.logo_url || logoHironda} alt="" onError={() => setCasse(true)} className="h-9 max-w-[7rem] object-contain" />
          : <span className="h-8 w-8 shrink-0 rounded-md flex items-center justify-center text-xs font-semibold text-white" style={{ background: couleurSure(agence?.couleur) }} aria-hidden="true">{(agence?.nom ?? '').split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase()}</span>}
        <span className="font-semibold truncate">{agence?.nom}</span>
      </div>
      {reference && <span className="shrink-0 text-xs text-[#6b7280]">{reference}</span>}
    </header>
  )
}

export function Section({ titre, droite, children }: { titre?: string; droite?: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-[#eceef2] px-5 py-4">
      {titre && (
        <div className="mb-2.5 flex items-baseline justify-between gap-3">
          <h2 className="text-[13px] font-semibold text-[#374151]">{titre}</h2>
          {droite && <span className="text-xs text-[#6b7280]">{droite}</span>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Contact({ agence, reference, quoi = 'mon dossier', principal = false }: {
  agence: AgencePublique | null; reference?: string | null; quoi?: string
  /** Bouton plein, à la couleur de l'agence */
  principal?: boolean
}) {
  const numero = agence?.whatsapp ? normalizePhone(agence.whatsapp) : ''
  const variant = principal ? 'contained' : 'outlined'
  const sx = principal ? { minHeight: 48 } : { minHeight: 48, color: '#111827', borderColor: '#d1d5db' }
  if (/^\d{8,15}$/.test(numero)) {
    const texte = reference ? `Bonjour, au sujet de ${quoi} ${reference} : ` : 'Bonjour, '
    return <Button component="a" variant={variant} fullWidth sx={sx} startIcon={<MessageCircle size={18} />} href={`https://wa.me/${numero}?text=${encodeURIComponent(texte)}`} target="_blank" rel="noopener noreferrer">Contacter l'agence sur WhatsApp</Button>
  }
  if (agence?.telephone) return <Button component="a" variant={variant} fullWidth sx={sx} startIcon={<Phone size={18} />} href={`tel:${agence.telephone.replace(/\s/g, '')}`}>Appeler l'agence</Button>
  if (agence?.email) return <Button component="a" variant={variant} fullWidth sx={sx} startIcon={<Mail size={18} />} href={`mailto:${agence.email}`}>Écrire à l'agence</Button>
  return null
}

/** Lien inconnu, fermé, ou page qui ne se charge pas. */
export function Indisponible({ erreur, agence, quoi, reessayer }: { erreur: any; agence: AgencePublique | null; quoi: string; reessayer: () => void }) {
  const reponse = erreur?.response
  const reseau = !reponse || reponse.status >= 500 || reponse.status === 429
  const titre = reseau ? `${quoi} ne se charge pas`
    : reponse.status === 404 ? 'Lien introuvable'
      : reponse.data?.code === 'brouillon' ? 'Proposition en cours de mise à jour' : "Ce lien n'est plus actif"
  return (
    <>
      {agence && <EnTete agence={agence} />}
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-2">
        <h1 className="text-lg font-semibold">{titre}</h1>
        <p className="text-[#4b5563] max-w-sm">{reseau ? 'Vérifiez votre connexion puis réessayez.' : reponse.data?.message}</p>
        {reseau && <Button variant="outlined" onClick={reessayer} startIcon={<RefreshCw size={18} />} sx={{ mt: 1, minHeight: 44 }}>Réessayer</Button>}
      </div>
      <div className="px-5 py-5"><Contact agence={agence} /></div>
    </>
  )
}
