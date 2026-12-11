// src/ui/Tableau.tsx
// Tableau commun des listes (Material UI) : titres de colonnes sur fond teinté, cellules centrées,
// tri par clic sur le titre, ligne entière cliquable. Sur téléphone, chaque ligne devient une fiche.
import React from 'react'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TableSortLabel from '@mui/material/TableSortLabel'
import useMediaQuery from '@mui/material/useMediaQuery'
import { alpha, useTheme } from '@mui/material/styles'
import { cx } from '../lib/helpers'

export type Colonne<T> = {
  cle: string
  titre: React.ReactNode
  rendu: (ligne: T) => React.ReactNode
  /** Centré par défaut, comme le reste du tableau. */
  align?: 'left' | 'center' | 'right'
  largeur?: number | string
  /** Clé de tri envoyée à l'API : le titre devient cliquable. */
  tri?: string
  /** Sens du tri pour cette clé (l'API trie dans un seul sens). */
  sens?: 'asc' | 'desc'
  /** Sur téléphone : en haut à gauche (titre), en haut à droite (droite), ou cachée. Sinon : libellé et valeur. */
  mobile?: 'titre' | 'droite' | 'cache'
  /** Colonne affichée seulement à partir de cet écran. */
  des?: 'lg' | 'xl'
}

/** Un clic sur un bouton ou un lien de la ligne ne doit pas aussi ouvrir la ligne. */
function clicPropre(e: React.MouseEvent) {
  const cible = (e.target as HTMLElement).closest('button, a, input, select, textarea, label, [role="menu"], [role="menuitem"]')
  return !cible || cible === e.currentTarget
}

/** Intertitre à poser avant la ligne i quand son groupe change (mois, jour). */
function nouveauGroupe<T>(lignes: T[], i: number, groupe?: (l: T) => string) {
  if (!groupe) return null
  const g = groupe(lignes[i])
  return i === 0 || groupe(lignes[i - 1]) !== g ? g : null
}

export function Tableau<T>({ colonnes, lignes, cleLigne, onLigne, actions, chargement, attente, tri, onTri, label, nbSquelette = 8, attenuee, groupe }: {
  colonnes: Colonne<T>[]
  lignes: T[]
  cleLigne: (l: T) => React.Key
  onLigne?: (l: T) => void
  actions?: (l: T) => React.ReactNode
  chargement?: boolean
  /** Page suivante en cours de chargement : les lignes actuelles pâlissent. */
  attente?: boolean
  tri?: string
  onTri?: (cle: string) => void
  label: string
  nbSquelette?: number
  /** Ligne pâlie (annulée, désactivée). */
  attenuee?: (l: T) => boolean
  /** Regroupe les lignes qui se suivent (par mois, par jour) sous un intertitre. */
  groupe?: (l: T) => string
}) {
  const theme = useTheme()
  const ordinateur = useMediaQuery(theme.breakpoints.up('md'), { noSsr: true })
  const affichage = (c: Colonne<T>) => (c.des ? { display: { xs: 'none', [c.des]: 'table-cell' } } : null)

  if (!ordinateur) return <Fiches colonnes={colonnes} lignes={lignes} cleLigne={cleLigne} onLigne={onLigne} actions={actions} chargement={chargement} attente={attente} label={label} attenuee={attenuee} groupe={groupe} />

  return (
    <TableContainer>
      <Table aria-label={label} sx={{ borderCollapse: 'separate', borderSpacing: 0 }}>
        <TableHead>
          <TableRow>
            {colonnes.map((c) => {
              const actif = !!c.tri && tri === c.tri
              return (
                <TableCell key={c.cle} align={c.align ?? 'center'} sx={{ width: c.largeur, ...affichage(c) }} sortDirection={actif ? c.sens ?? 'asc' : false}>
                  {c.tri && onTri ? (
                    <TableSortLabel active={actif} direction={c.sens ?? 'asc'} onClick={() => onTri(c.tri!)}>{c.titre}</TableSortLabel>
                  ) : c.titre}
                </TableCell>
              )
            })}
            {actions && <TableCell align="center" sx={{ width: 72 }}>Actions</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody aria-busy={chargement || undefined} sx={{ opacity: attente ? 0.55 : 1, transition: 'opacity .15s' }}>
          {chargement ? Array.from({ length: nbSquelette }).map((_, i) => (
            <TableRow key={i}>
              {colonnes.map((c) => (
                <TableCell key={c.cle} align={c.align ?? 'center'} sx={affichage(c)}>
                  <Skeleton variant="text" width={c === colonnes[0] ? '70%' : '55%'} sx={{ mx: (c.align ?? 'center') === 'center' ? 'auto' : 0 }} />
                </TableCell>
              ))}
              {actions && <TableCell align="center"><Skeleton variant="circular" width={24} height={24} sx={{ mx: 'auto' }} /></TableCell>}
            </TableRow>
          )) : lignes.map((l, i) => {
            const intertitre = nouveauGroupe(lignes, i, groupe)
            return (
            <React.Fragment key={cleLigne(l)}>
            {intertitre && (
              <TableRow>
                <TableCell component="th" scope="colgroup" colSpan={colonnes.length + (actions ? 1 : 0)}
                  sx={{ py: 1, fontSize: '0.8rem', fontWeight: 700, color: 'primary.main', backgroundColor: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.06 : 0.03) }}>
                  {intertitre}
                </TableCell>
              </TableRow>
            )}
            <TableRow hover
              tabIndex={onLigne ? 0 : undefined}
              onClick={onLigne ? (e) => { if (clicPropre(e)) onLigne(l) } : undefined}
              onKeyDown={onLigne ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onLigne(l) } : undefined}
              sx={{
                cursor: onLigne ? 'pointer' : undefined,
                ...(attenuee?.(l) ? { opacity: 0.6 } : null),
                '&:last-child td': { borderBottom: 0 },
                '&:focus-visible': { outline: `2px solid ${theme.palette.info.main}`, outlineOffset: -2 },
              }}>
              {colonnes.map((c) => <TableCell key={c.cle} align={c.align ?? 'center'} sx={affichage(c)}>{c.rendu(l)}</TableCell>)}
              {actions && <TableCell align="center" sx={{ py: 0.5 }}>{actions(l)}</TableCell>}
            </TableRow>
            </React.Fragment>
            )
          })}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

/** Téléphone : une fiche par ligne, le titre et le montant en haut, le reste en libellé et valeur. */
function Fiches<T>({ colonnes, lignes, cleLigne, onLigne, actions, chargement, attente, label, attenuee, groupe }: {
  colonnes: Colonne<T>[]; lignes: T[]; cleLigne: (l: T) => React.Key; onLigne?: (l: T) => void
  actions?: (l: T) => React.ReactNode; chargement?: boolean; attente?: boolean; label: string; attenuee?: (l: T) => boolean
  groupe?: (l: T) => string
}) {
  const titre = colonnes.find((c) => c.mobile === 'titre') ?? colonnes[0]
  const droite = colonnes.find((c) => c.mobile === 'droite')
  const autres = colonnes.filter((c) => c !== titre && c !== droite && c.mobile !== 'cache')
  if (chargement) {
    return (
      <ul aria-label="Chargement" aria-busy="true" className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        {Array.from({ length: 5 }).map((_, i) => (
          <li key={i} className="py-3"><Skeleton variant="text" width="60%" /><Skeleton variant="text" width="40%" /></li>
        ))}
      </ul>
    )
  }
  return (
    <ul aria-label={label} className={cx('-mx-1 divide-y divide-black/[0.06] transition-opacity dark:divide-white/[0.08]', attente && 'opacity-55')}>
      {lignes.map((l, i) => {
        const intertitre = nouveauGroupe(lignes, i, groupe)
        return (
        <React.Fragment key={cleLigne(l)}>
        {intertitre && <li role="presentation" className="px-1 pb-1 pt-4 text-xs font-bold text-[var(--ut-navy)] first:pt-1 dark:text-[var(--ut-bleu)]">{intertitre}</li>}
        <li
          tabIndex={onLigne ? 0 : undefined}
          role={onLigne ? 'button' : undefined}
          onClick={onLigne ? (e) => { if (clicPropre(e)) onLigne(l) } : undefined}
          onKeyDown={onLigne ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onLigne(l) } : undefined}
          className={cx('rounded-lg px-1 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ut-bleu)]', onLigne && 'cursor-pointer active:bg-black/[0.02] dark:active:bg-white/[0.03]', attenuee?.(l) && 'opacity-60')}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">{titre.rendu(l)}</div>
            {droite && <div className="shrink-0 text-right">{droite.rendu(l)}</div>}
            {actions && <div className="-mr-1 -mt-1 shrink-0">{actions(l)}</div>}
          </div>
          {autres.length > 0 && (
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
              {autres.map((c) => (
                <div key={c.cle} className="min-w-0">
                  <dt className="text-xs text-gray-500 dark:text-gray-400">{c.titre}</dt>
                  <dd className="mt-0.5 min-w-0 text-sm text-gray-800 dark:text-gray-200">{c.rendu(l)}</dd>
                </div>
              ))}
            </dl>
          )}
        </li>
        </React.Fragment>
        )
      })}
    </ul>
  )
}
