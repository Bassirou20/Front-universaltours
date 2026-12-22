// src/ui/Liste.tsx
// Modèle commun des listes, sur Material UI :
//   Titre de la page ........................ fil d'Ariane
//   ┌ Liste des réservations (24) ........ actions ┐
//   │ onglets de vue (Toutes, En attente…)          │
//   │ recherche, filtres à contour, Actualiser      │
//   │ tableau (voir Tableau.tsx)                    │
//   └ Lignes par page 15 · 1–15 sur 40 · |< < > >| ┘
import React, { createContext, useContext, useState } from 'react'
import { Link as LienRouteur } from 'react-router-dom'
import Breadcrumbs from '@mui/material/Breadcrumbs'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Link from '@mui/material/Link'
import Tab from '@mui/material/Tab'
import TablePagination from '@mui/material/TablePagination'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import { alpha } from '@mui/material/styles'
import { ChevronLeft, ChevronRight, RefreshCw, Search, SlidersHorizontal, X, type IconComponent } from './icons'
import { cx } from '../lib/helpers'
import { SaisieDate } from './DatePickerInput'
import { useLectureSeule } from './LectureSeule'

/** Vrai à l'intérieur d'une CarteListe : les blocs prennent la marge de la carte. */
const DansCarte = createContext(false)

/* ─── Classes partagées ─────────────────────────────────────────────── */

/** Le panneau. Pas d'overflow-hidden : l'en-tête des colonnes doit pouvoir rester collé en haut. */
export const panneau = 'rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-panel shadow-[0_1px_2px_rgba(5,36,104,0.04),0_10px_28px_-14px_rgba(5,36,104,0.16)]'

/** Une ligne de liste ; la grille des colonnes est ajoutée par la page. */
export const ligne = 'relative px-4 py-3 transition-colors hover:bg-[#052468]/[0.025] dark:hover:bg-white/[0.03]'

/** Le nom d'une ligne : un bouton dont la zone couvre toute la ligne. */
export const lienLigne = cx(
  'block max-w-full truncate text-left text-sm font-semibold text-gray-900 dark:text-gray-100',
  'after:absolute after:inset-0 after:content-[""] focus:outline-none',
  'focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[var(--ut-bleu)]',
)

/** Sélecteur de filtre natif (anciennes listes) ; les nouvelles utilisent ChampChoix. */
export const selectFiltre = 'input lg:w-auto lg:min-w-[10rem]'

/** Bouton « ⋮ » d'en-tête de page (à côté du bouton principal). */
export const menuEntete = 'btn px-2 border border-black/10 dark:border-white/10 bg-white dark:bg-transparent text-gray-700 dark:text-gray-200 hover:bg-black/[0.03] dark:hover:bg-white/[0.06]'

/** Bouton « ⋮ » à contour, à la hauteur des boutons Material d'une carte de liste. */
export const menuCarte = 'btn h-10 w-10 p-0 border border-[#052468]/20 dark:border-white/15 text-[var(--ut-navy)] dark:text-gray-200 hover:bg-[#052468]/[0.04] dark:hover:bg-white/[0.06]'

/* ─── En-tête de page ───────────────────────────────────────────────── */

export type Miette = { label: string; to?: string }

export function EnteteListe({ Icone, titre, resume, actions, fil }: {
  Icone: IconComponent
  titre: string
  resume?: React.ReactNode
  actions?: React.ReactNode
  /** Fil d'Ariane, à droite du titre ; les actions passent alors dans la carte de la liste. */
  fil?: Miette[]
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#265EF2]/10 text-[#265EF2] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]">
          <Icone size={20} />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">{titre}</h1>
          {resume != null && <p className="text-sm text-gray-500 dark:text-gray-400">{resume}</p>}
        </div>
      </div>
      {fil && (
        <Breadcrumbs separator="•" aria-label="Fil d'Ariane" sx={{ display: { xs: 'none', sm: 'block' }, fontSize: 14 }}>
          {fil.map((m, i) => (m.to && i < fil.length - 1
            ? <Link key={m.label} component={LienRouteur} to={m.to} underline="hover" color="text.secondary">{m.label}</Link>
            : <span key={m.label} className="font-semibold text-gray-900 dark:text-gray-100">{m.label}</span>))}
        </Breadcrumbs>
      )}
      {actions && (
        // Sur téléphone, les actions passent sous le titre et le bouton principal prend la place restante.
        <div className="flex w-full items-center gap-2 sm:w-auto [&>.btn-accent]:flex-1 sm:[&>.btn-accent]:flex-none">{actions}</div>
      )}
    </div>
  )
}

/** La carte d'une liste : « Liste des clients (24) » et ses boutons, puis onglets, filtres, tableau et pied. */
export function CarteListe({ titre, n, actions, label, children }: {
  titre: string
  n?: number
  actions?: React.ReactNode
  label?: string
  children: React.ReactNode
}) {
  return (
    <section className={cx(panneau, 'p-4 sm:p-6')} aria-label={label ?? titre}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
          {titre}{n != null && <span className="ml-1.5 font-semibold tabular-nums text-[#265EF2] dark:text-[var(--ut-bleu)]">({n})</span>}
        </h2>
        {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>*:last-child]:order-first [&>*:last-child]:basis-full sm:[&>*:last-child]:order-none sm:[&>*:last-child]:basis-auto">{actions}</div>}
      </div>
      <DansCarte.Provider value>{children}</DansCarte.Provider>
    </section>
  )
}

/** Bouton d'une carte de liste : orange plein pour l'action principale, contour marine pour les autres. */
export function BoutonListe({ Icone, children, onClick, principal, disabled }: {
  Icone?: IconComponent; children: React.ReactNode; onClick: () => void; principal?: boolean; disabled?: boolean
}) {
  // Page des opérations consultée par le comptable : pas de création
  if (useLectureSeule() && principal) return null
  return (
    <Button variant={principal ? 'contained' : 'outlined'} color="primary" onClick={onClick} disabled={disabled}
      startIcon={Icone ? <Icone size={18} /> : undefined} sx={{ minHeight: 40, px: 2 }}>
      {children}
    </Button>
  )
}

/* ─── Onglets de vue ────────────────────────────────────────────────── */

export type Onglet = { cle: string; label: React.ReactNode; n?: number; actif: boolean; onClick: () => void; titre?: string }

export function OngletsListe({ onglets, label }: { onglets: Onglet[]; label: string }) {
  const carte = useContext(DansCarte)
  if (onglets.length <= 1) return null // un onglet seul n'apporte rien
  const i = onglets.findIndex((o) => o.actif)
  return (
    <Tabs value={i >= 0 ? i : false} onChange={(_, v: number) => onglets[v]?.onClick()} aria-label={label}
      variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
      sx={{ borderBottom: 1, borderColor: 'divider', px: carte ? 0 : 1 }}>
      {onglets.map((o) => (
        <Tab key={o.cle} title={o.titre} label={(
          <span className="inline-flex items-center gap-1.5">
            {o.label}
            {o.n != null && (
              <span className={cx('rounded-full px-1.5 text-xs font-semibold leading-[18px] tabular-nums',
                o.actif ? 'bg-[#052468]/[0.08] text-[var(--ut-navy)] dark:bg-white/10 dark:text-white' : 'bg-black/[0.05] text-gray-600 dark:bg-white/[0.08] dark:text-gray-300')}>
                {o.n}
              </span>
            )}
          </span>
        )} />
      ))}
    </Tabs>
  )
}

/* ─── Chiffres de synthèse ──────────────────────────────────────────── */

export type Chiffre = { label: string; valeur: React.ReactNode; ton?: string }

/** Deux à quatre chiffres au-dessus d'une liste (facturé, payé, reste…). */
export function ChiffresListe({ chiffres }: { chiffres: Chiffre[] }) {
  const grille = chiffres.length >= 4 ? 'grid-cols-2 sm:grid-cols-4' : chiffres.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
  return (
    <dl className={cx('grid gap-2 sm:gap-3', grille)}>
      {chiffres.map((c) => (
        <div key={c.label} className={cx(panneau, 'min-w-0 px-3 py-2.5 sm:px-4 sm:py-3')}>
          <dt className="text-xs text-gray-500 dark:text-gray-400">{c.label}</dt>
          <dd className={cx('break-words text-sm font-bold leading-tight tabular-nums sm:text-lg', c.ton ?? 'text-gray-900 dark:text-gray-100')}>{c.valeur}</dd>
        </div>
      ))}
    </dl>
  )
}

/* ─── Champs des filtres (Material, à contour) ──────────────────────── */

/** Champ de date d'un filtre, avec son libellé (« Du », « Au »). */
export function DateFiltre({ label, value, onChange, min, max }: { label: string; value: string; onChange: (v: string) => void; min?: string; max?: string }) {
  return (
    <SaisieDate label={label} value={value} onChange={onChange} min={min} max={max} className="w-full lg:w-auto" sx={{ minWidth: { lg: 176 } }} />
  )
}

/** Liste de choix d'un filtre, avec son libellé ; les options restent des <option>. */
export function ChampChoix({ label, value, onChange, children, largeur = 176 }: {
  label: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  children: React.ReactNode
  largeur?: number
}) {
  return (
    <TextField select label={label} value={value} onChange={onChange} className="w-full lg:w-auto" sx={{ minWidth: { lg: largeur } }}
      slotProps={{ inputLabel: { shrink: true }, select: { native: true } }}>
      {children}
    </TextField>
  )
}

/** Recherche avec loupe et bouton pour effacer. */
export function ChampRecherche({ value, onChange, placeholder, label = 'Rechercher', autoFocus }: { value: string; onChange: (s: string) => void; placeholder: string; label?: string; autoFocus?: boolean }) {
  return (
    <TextField fullWidth autoFocus={autoFocus} label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)}
      slotProps={{
        inputLabel: { shrink: true },
        input: {
          startAdornment: <InputAdornment position="start"><Search size={18} className="text-gray-500" /></InputAdornment>,
          endAdornment: value ? (
            <InputAdornment position="end">
              <IconButton size="small" edge="end" aria-label="Effacer la recherche" onClick={() => onChange('')}><X size={16} /></IconButton>
            </InputAdornment>
          ) : undefined,
        },
      }} />
  )
}

/* ─── Recherche, filtres et tri ─────────────────────────────────────── */

/**
 * Sur ordinateur, la recherche à gauche et les filtres à droite sur une ligne.
 * Sur téléphone et tablette, les filtres se rangent derrière un bouton.
 */
export function BarreListe({ recherche, filtres, nbFiltres = 0, libelleFiltres = 'Filtres', IconeFiltres = SlidersHorizontal, onActualiser, actualisation }: {
  recherche: React.ReactNode
  filtres?: React.ReactNode
  /** Filtres choisis (hors tri), affichés sur le bouton du téléphone. */
  nbFiltres?: number
  libelleFiltres?: string
  IconeFiltres?: IconComponent
  /** Bouton « Actualiser » : recharge la liste. */
  onActualiser?: () => void
  actualisation?: boolean
}) {
  const [ouvert, setOuvert] = useState(false)
  const carte = useContext(DansCarte)
  const actualiser = onActualiser && (
    <Button variant="outlined" onClick={onActualiser} disabled={actualisation} aria-label="Actualiser la liste" title="Actualiser la liste"
      sx={{ minHeight: 40, minWidth: 40, px: { xs: 1, lg: 2 }, gap: 1 }}>
      <RefreshCw size={18} className={actualisation ? 'animate-spin' : undefined} />
      <span className="hidden lg:inline">Actualiser</span>
    </Button>
  )
  const actifMobile = ouvert || nbFiltres > 0
  return (
    <div className={carte ? 'py-4' : 'px-3 py-3 sm:px-4'}>
      {/* Sur ordinateur, la recherche garde une largeur lisible : s'il y a trop de filtres, ils passent à la ligne. */}
      <div className="flex items-center gap-2 lg:flex-wrap lg:gap-3">
        <div className="min-w-0 flex-1 lg:min-w-[16rem] lg:max-w-[max(28rem,30vw)]">{recherche}</div>
        {filtres && (
          <Button variant="outlined" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} startIcon={<IconeFiltres size={17} />}
            sx={(t) => ({
              display: { lg: 'none' }, minHeight: 40,
              ...(actifMobile ? { bgcolor: alpha(t.palette.primary.main, 0.08) } : null),
            })}>
            {libelleFiltres}
            {nbFiltres > 0 && <span className="ml-1.5 rounded-full bg-[#265EF2] px-1.5 text-xs font-semibold leading-[18px] text-white dark:bg-[var(--ut-bleu)] dark:text-[#052468]">{nbFiltres}</span>}
          </Button>
        )}
        {/* Filtres et « Actualiser » forment un seul bloc : s'il manque de place, ils passent à la ligne ensemble. */}
        {(filtres || actualiser) && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            {filtres && <div className="hidden lg:contents">{filtres}</div>}
            {actualiser}
          </div>
        )}
      </div>
      {filtres && ouvert && <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:hidden">{filtres}</div>}
    </div>
  )
}

/* ─── Colonnes et lignes (listes en grille, avant Tableau) ──────────── */

/** En-tête des colonnes, collé en haut pendant le défilement (ordinateur seulement). */
export function ColonnesListe({ cols, children, large }: { cols: string; children: React.ReactNode; /** Colonnes à partir de l'écran large (lg) seulement. */ large?: boolean }) {
  return (
    <div className={cx('sticky top-0 z-[5] hidden items-center gap-4 border-y border-black/[0.06] bg-[#F3F6FB] px-4 py-2.5 text-[13px] font-semibold text-[#1f2a44] dark:border-white/[0.08] dark:bg-[#151f35] dark:text-gray-200', large ? 'lg:grid' : 'md:grid', cols)}>
      {children}
    </div>
  )
}

/** Les lignes. `fin` : rien dessous (pas de pied), le bas suit l'arrondi du panneau. */
export function LignesListe({ children, fin, attente }: { children: React.ReactNode; fin?: boolean; attente?: boolean }) {
  return (
    <ul className={cx('divide-y divide-black/[0.05] transition-opacity dark:divide-white/[0.06]', fin && 'overflow-hidden rounded-b-2xl', attente && 'opacity-60')}>
      {children}
    </ul>
  )
}

/* ─── États ─────────────────────────────────────────────────────────── */

/** Couleur du texte de chaque ton, en clair puis en sombre. */
const COULEURS = {
  vert: ['#047857', '#34d399'],
  ambre: ['#b45309', '#fbbf24'],
  rouge: ['#b91c1c', '#f87171'],
  gris: ['#4b5563', '#9ca3af'],
  ciel: ['#265EF2', '#7D9CF7'], // bleu du logo (le nom « ciel » est resté)
  orange: ['#A84B0B', '#F07A1C'],
  marine: ['#052468', '#7D9CF7'],
} as const
export type TonEtat = keyof typeof COULEURS

/** État d'une ligne : une pastille teintée (vert réglé, ambre en attente, gris annulé…). */
export function Etat({ ton, children, className }: { ton: TonEtat; children: React.ReactNode; className?: string }) {
  return (
    <Chip size="small" label={children} className={className}
      sx={(t) => {
        const c = COULEURS[ton][t.palette.mode === 'dark' ? 1 : 0]
        return {
          height: 24, borderRadius: '7px', fontSize: 13, color: c,
          bgcolor: alpha(c, t.palette.mode === 'dark' ? 0.16 : 0.1),
          '& .MuiChip-label': { px: 1.1 },
        }
      }} />
  )
}

/** Jours d'aujourd'hui à la date (négatif si passée). */
export function joursAvant(iso: string) {
  const t = new Date(); t.setHours(0, 0, 0, 0)
  return Math.round((new Date(iso.slice(0, 10) + 'T00:00:00').getTime() - t.getTime()) / 86_400_000)
}

/** « Lun. 28 déc. » (ou « 28 déc. » sans le jour), avec l'année seulement si ce n'est pas l'année en cours. */
export function dateCourte(iso: string, avecJour = true) {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00')
  const s = d.toLocaleDateString('fr-FR', { weekday: avecJour ? 'short' : undefined, day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** « dans 6 jours », mis en avant quand le départ tombe dans la semaine. */
export function Echeance({ iso, className }: { iso: string; className?: string }) {
  const j = joursAvant(iso)
  const texte = j === 0 ? "aujourd'hui" : j === 1 ? 'demain' : j === -1 ? 'hier' : j > 0 ? `dans ${j} jours` : `il y a ${-j} jours`
  return <span className={cx('text-xs', j >= 0 && j <= 7 ? 'font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]' : 'text-gray-500 dark:text-gray-400', className)}>{texte}</span>
}

/** Couleur d'un reste à payer : orange foncé de la charte (le rouge reste pour les vraies erreurs). */
export const texteReste = 'font-medium text-[var(--ut-orange-texte)]'
/** Couleur de « Payé ». */
export const textePaye = 'text-emerald-700 dark:text-emerald-300'

/** Filtre venu d'un lien (un client, une date), retirable d'un clic. */
export function JetonFiltre({ children, onRetirer, labelRetirer }: { children: React.ReactNode; onRetirer: () => void; labelRetirer: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#052468]/15 bg-[#052468]/[0.04] py-0.5 pl-3 pr-0.5 text-sm text-[var(--ut-navy)] dark:border-white/15 dark:bg-white/[0.06] dark:text-gray-100">
      {children}
      <button type="button" aria-label={labelRetirer} title={labelRetirer} onClick={onRetirer}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-gray-500 hover:bg-[#052468]/10 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white">
        <X size={14} />
      </button>
    </span>
  )
}

/** Liste vide : ce qui manque, et quoi faire. */
export function VideListe({ Icone, titre, texte, actions }: { Icone: IconComponent; titre: string; texte?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <span aria-hidden className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]">
        <Icone size={22} />
      </span>
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{titre}</p>
      {texte && <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">{texte}</p>}
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}

/* ─── Pied : pagination ─────────────────────────────────────────────── */

const boutonPage = 'btn h-11 w-11 p-0 border border-black/10 text-gray-700 hover:bg-black/[0.04] dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/[0.06] sm:h-8 sm:w-8'

/** Page précédente, « Page 2 sur 5 », page suivante. */
export function BoutonsPages({ page, lastPage, onPage }: { page: number; lastPage: number; onPage: (p: number) => void }) {
  return (
    <nav aria-label="Pages" className="flex items-center gap-1">
      <button type="button" className={boutonPage} aria-label="Page précédente" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} /></button>
      <span className="px-2 text-sm tabular-nums text-gray-600 dark:text-gray-300">Page {page} sur {lastPage || 1}</span>
      <button type="button" className={boutonPage} aria-label="Page suivante" disabled={page >= lastPage} onClick={() => onPage(page + 1)}><ChevronRight size={18} /></button>
    </nav>
  )
}

const NOMS_BOUTONS = { first: 'Première page', last: 'Dernière page', next: 'Page suivante', previous: 'Page précédente' } as const
/** Choix proposés pour « Lignes par page ». */
export const TAILLES_PAGE = [10, 15, 20, 50]

/** Pied Material : « Lignes par page », « 1–15 sur 40 », première, précédente, suivante, dernière page. */
export function PiedListe({ page, lastPage, total, perPage, onPage, onParPage }: {
  page: number; lastPage: number; total: number; perPage: number
  onPage: (p: number) => void
  /** Laisse choisir le nombre de lignes par page. */
  onParPage?: (n: number) => void
}) {
  const carte = useContext(DansCarte)
  if (!total || (lastPage <= 1 && !onParPage)) return null
  const tailles = onParPage ? Array.from(new Set([...TAILLES_PAGE, perPage])).sort((x, y) => x - y) : []
  return (
    <div className={carte ? 'mt-1 border-t border-black/[0.06] dark:border-white/[0.08]' : 'border-t border-black/[0.06] px-2 dark:border-white/[0.08] sm:px-4'}>
      <TablePagination component="div" count={total} page={Math.max(0, Math.min(page, lastPage || 1) - 1)} rowsPerPage={perPage}
        onPageChange={(_, p) => onPage(p + 1)}
        onRowsPerPageChange={onParPage ? (e) => onParPage(Number(e.target.value)) : undefined}
        rowsPerPageOptions={tailles}
        labelRowsPerPage="Lignes par page"
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} sur ${count}`}
        getItemAriaLabel={(type) => NOMS_BOUTONS[type]}
        showFirstButton showLastButton />
    </div>
  )
}
