// src/features/factures/NonFacturees.tsx — réservations confirmées qui n'ont pas de facture
import React, { useState } from 'react'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { CheckCircle2, Receipt } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged, useDebouncedValue } from '../../lib/helpers'
import { LoadError } from '../../ui/LoadError'
import { Pagination } from '../../ui/Pagination'
import { useToast } from '../../ui/Toasts'
import { fullName } from '../visas/visaShared'
import { Recherche } from '../voyages/VoyagesPage'
import { pluriel } from '../voyages/voyageShared'
import { jour, useRafraichirArgent, type FactureLigne } from './factureShared'
import { toastErreur } from '../../lib/erreurs'

type Ligne = { id: number; reference: string; montant_total: string; created_at: string; client: { nom: string; prenom: string | null } | null }
export const useNonFacturees = (search = '', page = 1, perPage = 1) => useQuery({
  queryKey: ['factures', 'non-facturees', search, page, perPage],
  queryFn: async () => (await api.get('/factures/non-facturees', { params: { search: search || undefined, page, per_page: perPage } })).data,
  placeholderData: keepPreviousData, staleTime: 30_000,
})

export function NonFacturees({ onFacture, onClose }: { onFacture: (f: FactureLigne) => void; onClose: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [saisie, setSaisie] = useState('')
  const [page, setPage] = useState(1)
  const q = useNonFacturees(useDebouncedValue(saisie.trim(), 300), page, 10)
  const p = normalizePaged(q.data)
  const rows = p.items as Ligne[]
  const m = useMutation({
    mutationFn: async (id: number) => (await api.post('/factures', { reservation_id: id })).data as FactureLigne,
    onSuccess: (f) => { rafraichir(); toast.push({ title: `Facture ${f.numero} créée`, tone: 'success' }); onFacture(f) },
    onError: (e) => toast.push(toastErreur("La facture n'a pas pu être créée", e)),
  })
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600 dark:text-gray-300">Ces réservations sont confirmées mais n'ont pas de facture : elles ne comptent pas dans votre reste à encaisser. Créez la facture de celles que le client doit payer.</p>
      <Recherche value={saisie} onChange={(s) => { setSaisie(s); setPage(1) }} placeholder="Client ou référence" />
      {q.isError ? <LoadError what="les réservations" erreur={q.error} onRetry={() => q.refetch()} /> : q.isLoading ? <p className="py-6 text-center text-sm text-gray-500">Chargement…</p> : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-600 dark:text-gray-300"><CheckCircle2 size={22} className="mx-auto mb-2 text-emerald-600" />{saisie ? 'Aucune réservation ne correspond.' : 'Toutes vos réservations confirmées sont facturées.'}</p>
      ) : (
        <>
          <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">{pluriel(p.total, 'réservation')}, {money(q.data?.montant ?? 0)}</p>
          <ul className={cx('rounded-xl border border-black/[0.06] dark:border-white/[0.08] divide-y divide-black/[0.05] dark:divide-white/[0.06]', q.isPlaceholderData && 'opacity-60')}>
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                <div className="min-w-0 flex-1 basis-40"><Link to={`/reservations/${r.id}`} onClick={onClose} className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100 hover:underline">{fullName(r.client) || 'Sans client'}</Link><span className="text-xs text-gray-500 dark:text-gray-400">{r.reference}, {jour(r.created_at)}</span></div>
                <span className="text-sm font-semibold tabular-nums">{money(r.montant_total)}</span>
                <Button size="small" variant="outlined" disabled={m.isPending} onClick={() => m.mutate(r.id)} startIcon={m.isPending && m.variables === r.id ? <CircularProgress size={14} color="inherit" /> : <Receipt size={16} />}>Facturer</Button>
              </li>
            ))}
          </ul>
          {p.lastPage > 1 && <Pagination page={p.page} lastPage={p.lastPage} total={p.total} perPage={10} onPage={setPage} />}
        </>
      )}
    </div>
  )
}
