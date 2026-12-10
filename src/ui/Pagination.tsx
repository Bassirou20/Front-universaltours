import React from 'react'
import TablePagination from '@mui/material/TablePagination'
import { BoutonsPages } from './Liste'

type Props = {
  page: number
  lastPage: number
  total?: number
  perPage?: number
  onPage: (p: number) => void
}

const NOMS = { first: 'Première page', last: 'Dernière page', next: 'Page suivante', previous: 'Page précédente' } as const

/** Pagination sous une liste ou une grille de cartes (les tableaux la mettent dans leur pied : voir PiedListe). */
export const Pagination: React.FC<Props> = ({ page, lastPage, total, perPage = 10, onPage }) => {
  if (total == null) return <div className="mt-3 flex justify-end"><BoutonsPages page={page} lastPage={lastPage} onPage={onPage} /></div>
  if (total === 0 || lastPage <= 1) return null
  return (
    <TablePagination component="div" className="mt-2" count={total} page={Math.max(0, Math.min(page, lastPage) - 1)} rowsPerPage={perPage}
      onPageChange={(_, p) => onPage(p + 1)} rowsPerPageOptions={[]}
      labelDisplayedRows={({ from, to, count }) => `${from}–${to} sur ${count}`}
      getItemAriaLabel={(type) => NOMS[type]} showFirstButton showLastButton />
  )
}
