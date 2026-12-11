// src/ui/Fiche.tsx
// Pages et fenêtres de détail, au style Material : en-tête avec avatar, chiffres clés,
// sections à barre de titre teintée, informations « libellé / valeur » avec icône.
import React, { useState } from 'react'
import Avatar from '@mui/material/Avatar'
import IconButton from '@mui/material/IconButton'
import Skeleton from '@mui/material/Skeleton'
import Tooltip from '@mui/material/Tooltip'
import { Check, Copy, type IconComponent } from './icons'
import { cx } from '../lib/helpers'

/* ─── En-tête ───────────────────────────────────────────────────────── */

/** Bouton « Plus d'actions » d'un en-tête de fiche, accordé aux boutons à contour Material. */
export const menuFiche = 'inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#052468]/25 text-[var(--ut-navy)] hover:bg-[#052468]/[0.04] dark:border-white/20 dark:text-[var(--ut-bleu)] dark:hover:bg-white/[0.05]'

/** Avatar (initiales ou icône), nom, une ligne de contexte, et les boutons à droite. */
export function EnteteFiche({ initiales, Icone, titre, sousTitre, actions, niveau = 3 }: {
  initiales?: string
  Icone?: IconComponent
  titre: React.ReactNode
  sousTitre?: React.ReactNode
  actions?: React.ReactNode
  /** 1 sur une page entière (titre principal), 3 dans une fenêtre. */
  niveau?: 1 | 3
}) {
  const Titre = niveau === 1 ? 'h1' : 'h3'
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Avatar variant="rounded" aria-hidden
        sx={{ width: 56, height: 56, borderRadius: '16px', bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700, fontSize: '1.15rem' }}>
        {Icone ? <Icone size={26} /> : initiales}
      </Avatar>
      {/* basis-48 : sur téléphone, les boutons passent sous le nom au lieu de l'écraser */}
      <div className="min-w-0 flex-1 basis-48">
        {/* Sur une page, un long nom passe à la ligne plutôt que d'être coupé. */}
        <Titre className={cx(niveau === 1 ? 'break-words' : 'truncate', 'text-xl font-bold text-gray-900 dark:text-white')}>{titre}</Titre>
        {sousTitre && <div className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{sousTitre}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

/* ─── Chiffres clés ─────────────────────────────────────────────────── */

const TONS = {
  neutre: { valeur: 'text-gray-900 dark:text-gray-100', icone: 'bg-[#052468]/[0.07] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]' },
  alerte: { valeur: 'text-[var(--ut-orange-texte)] dark:text-[#fdba74]', icone: 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)] dark:text-[#fdba74]' },
  ok: { valeur: 'text-emerald-700 dark:text-emerald-300', icone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' },
} as const

/** Un chiffre clé : libellé, valeur, précision dessous, icône teintée à droite. */
export function TuileFiche({ Icone, label, valeur, sous, ton = 'neutre', chargement, className }: {
  className?: string
  Icone?: IconComponent
  label: string
  valeur: React.ReactNode
  sous?: React.ReactNode
  ton?: keyof typeof TONS
  chargement?: boolean
}) {
  const t = TONS[ton]
  return (
    <div className={cx('min-w-0 rounded-xl border border-[#052468]/[0.09] bg-white p-3.5 dark:border-white/[0.09] dark:bg-white/[0.02]', className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[0.8rem] font-medium text-gray-500 dark:text-gray-400">{label}</span>
        {Icone && <span aria-hidden className={cx('-mr-0.5 -mt-0.5 hidden h-8 w-8 shrink-0 sm:inline-flex items-center justify-center rounded-full', t.icone)}><Icone size={17} /></span>}
      </div>
      {chargement ? <Skeleton width="70%" height={28} /> : (
        <div className={cx('-mt-1 truncate text-lg font-bold tabular-nums', t.valeur)}>{valeur}</div>
      )}
      {sous && !chargement && <div className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{sous}</div>}
    </div>
  )
}

/* ─── Sections ──────────────────────────────────────────────────────── */

/** Bloc de détail : barre de titre teintée (titre, boutons), puis son contenu. */
export function SectionFiche({ titre, Icone, actions, children, sansMarge, className }: {
  titre: string
  Icone?: IconComponent
  actions?: React.ReactNode
  children: React.ReactNode
  /** Contenu collé aux bords (tableau, liste). */
  sansMarge?: boolean
  className?: string
}) {
  return (
    <section className={cx('min-w-0 overflow-hidden rounded-xl border border-[#052468]/[0.1] bg-white dark:border-white/[0.1] dark:bg-transparent', className)} aria-label={titre}>
      <header className="flex min-h-[48px] items-center gap-2 border-b border-[#052468]/[0.08] bg-[#F3F6FB] px-4 py-2 dark:border-white/[0.08] dark:bg-[#151f35]">
        {Icone && <Icone size={18} className="shrink-0 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />}
        <h3 className="min-w-0 flex-1 truncate text-[0.95rem] font-bold text-[var(--ut-navy)] dark:text-white">{titre}</h3>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </header>
      <div className={sansMarge ? '' : 'p-4'}>{children}</div>
    </section>
  )
}

/* ─── Informations ──────────────────────────────────────────────────── */

/** Grille « libellé / valeur » : une colonne sur téléphone, deux ensuite. */
export function InfosFiche({ children, cols = 2 }: { children: React.ReactNode; cols?: 1 | 2 | 3 }) {
  return <dl className={cx('grid grid-cols-1 gap-x-6 gap-y-5', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-2 lg:grid-cols-3')}>{children}</dl>
}

/** Une information : icône dans un carré teinté, libellé gris, valeur, bouton pour copier. */
export function Info({ Icone, label, valeur, copier, note, alerte, className }: {
  Icone?: IconComponent
  label: string
  valeur?: React.ReactNode
  /** Texte à copier (par défaut la valeur, si c'est du texte). */
  copier?: boolean | string
  /** Précision sous la valeur (« expire dans 3 mois »). */
  note?: React.ReactNode
  alerte?: boolean
  className?: string
}) {
  const vide = valeur == null || valeur === ''
  const aCopier = copier === true && typeof valeur === 'string' ? valeur : typeof copier === 'string' ? copier : ''
  return (
    <div className={cx('relative min-w-0', Icone && 'pl-12', className)}>
      <dt className="text-[0.8rem] font-medium text-gray-500 dark:text-gray-400">
        {Icone && (
          <span aria-hidden className="absolute left-0 top-0.5 inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.07] dark:text-[var(--ut-bleu)]">
            <Icone size={18} />
          </span>
        )}
        {label}
      </dt>
      <dd className="flex min-w-0 items-center gap-1">
        <span className={cx('min-w-0 break-words text-[0.93rem]', vide ? 'text-gray-500 dark:text-gray-400' : 'font-medium text-gray-900 dark:text-gray-100')}>
          {vide ? 'Non renseigné' : valeur}
        </span>
        {!vide && aCopier && <BoutonCopier texte={aCopier} quoi={label.toLowerCase()} />}
      </dd>
      {note && <dd className={cx('text-xs', alerte ? 'font-medium text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400')}>{note}</dd>}
    </div>
  )
}

/** Lignes « libellé à gauche, valeur à droite » dans un cadre (détail d'un paiement, d'un avoir). */
export function LignesInfos({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <dl className={cx('divide-y divide-[#052468]/[0.07] rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]', className)}>
      {children}
    </dl>
  )
}

export function LigneInfo({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
      <dt className="shrink-0 text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className={cx('min-w-0 break-words text-right font-medium text-gray-900 dark:text-gray-100', className)}>{children}</dd>
    </div>
  )
}

/** Petit bouton « Copier » ; l'icône devient une coche une seconde. */
export function BoutonCopier({ texte, quoi }: { texte: string; quoi: string }) {
  const [fait, setFait] = useState(false)
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(texte)
      setFait(true)
      setTimeout(() => setFait(false), 1200)
    } catch { /* presse-papiers indisponible */ }
  }
  return (
    <Tooltip title={fait ? 'Copié' : 'Copier'}>
      <IconButton size="small" onClick={copier} aria-label={fait ? `${quoi} copié` : `Copier ${quoi}`} sx={{ my: -0.5, color: fait ? 'success.main' : 'text.secondary' }}>
        {fait ? <Check size={16} /> : <Copy size={16} />}
      </IconButton>
    </Tooltip>
  )
}
