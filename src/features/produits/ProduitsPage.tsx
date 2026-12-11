// src/features/produits/ProduitsPage.tsx
// Hôtels et véhicules proposés dans les réservations (la liste se remplit toute
// seule) : nom, prix, utilisation, actif. Un clic sur la ligne la modifie.
import React, { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import { Package, Plus, Trash2, CalendarDays } from '../../ui/icons'
import { BoutonListe, ChampRecherche } from '../../ui/Liste'
import { api } from '../../lib/axios'
import { useDebouncedValue, fetchAllPaged, money, cx } from '../../lib/helpers'
import type { Produit } from '../../types/models'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Pagination } from '../../ui/Pagination'
import { LoadError } from '../../ui/LoadError'
import { SkeletonTable } from '../../ui/Skeleton'
import { useToast } from '../../ui/Toasts'
import { useRole } from '../../hooks/useRole'
import { useUrlState, useUrlNumber } from '../../hooks/useUrlState'
import { ProduitsForm, CATALOGUE, type ProduitInput, type ProduitType } from './ProduitsForm'
import { LigneCreateur } from '../../ui/Createur'

const PER_PAGE = 20
const isActif = (p: Produit) => p.actif === true || p.actif === 1
const errMsg = (e: any, fallback: string) => e?.response?.data?.message || fallback

function Interrupteur({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={(e) => { e.stopPropagation(); onChange() }}
      className={cx('relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
        on ? 'bg-[var(--ut-navy)] dark:bg-[var(--ut-bleu)]' : 'bg-gray-300 dark:bg-white/20')}>
      <span className={cx('inline-block h-4 w-4 rounded-full bg-white shadow transition-transform', on ? 'translate-x-[18px]' : 'translate-x-0.5')} />
    </button>
  )
}

export default function ProduitsPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const { isAdmin } = useRole()

  const [search, setSearch] = useUrlState('q', '')
  const [fType, setFType] = useUrlState<ProduitType | ''>('type', '')
  const [inactifs, setInactifs] = useUrlState<'' | '1'>('inactifs', '')
  const [page, setPage] = useUrlNumber('page', 1)
  const [searchInput, setSearchInput] = useState(search)
  const debounced = useDebouncedValue(searchInput, 250)
  useEffect(() => { if (debounced !== search) { setSearch(debounced); setPage(1) } }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps

  const [form, setForm] = useState<{ open: boolean; produit?: Produit }>({ open: false })
  const [toDelete, setToDelete] = useState<Produit | null>(null)

  const q = useQuery({
    queryKey: ['produits-all'],
    queryFn: () => fetchAllPaged<Produit>('/produits'),
    staleTime: 60_000,
  })
  const all = useMemo(() => (q.data ?? []).filter((p) => CATALOGUE.some((t) => t.value === p.type)), [q.data])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    all.filter(isActif).forEach((p) => { c[p.type] = (c[p.type] ?? 0) + 1 })
    return c
  }, [all])
  const nbInactifs = all.filter((p) => !isActif(p)).length

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase()
    return all
      .filter((p) => (inactifs ? !isActif(p) : isActif(p)))
      .filter((p) => !fType || p.type === fType)
      .filter((p) => !s || `${p.nom} ${p.description ?? ''}`.toLowerCase().includes(s))
  }, [all, search, fType, inactifs])
  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  useEffect(() => { if (page > lastPage) setPage(lastPage) }, [page, lastPage, setPage])
  const rows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['produits-all'] })
    qc.invalidateQueries({ queryKey: ['produits'] })
  }

  const mSave = useMutation({
    mutationFn: async (vals: ProduitInput) => form.produit
      ? api.put(`/produits/${form.produit.id}`, vals)
      : api.post('/produits', { ...vals, actif: true, devise: 'XOF' }),
    onSuccess: () => {
      refresh()
      toast.push({ title: form.produit ? 'Enregistré' : 'Ajouté à la liste', tone: 'success' })
      setForm({ open: false })
    },
    onError: (e) => toast.push({ title: errMsg(e, "L'enregistrement a échoué."), tone: 'error' }),
  })

  const mActif = useMutation({
    mutationFn: async (p: Produit) => api.patch(`/produits/${p.id}`, { actif: !isActif(p) }),
    onMutate: async (p) => {
      // Bascule immédiate dans la liste
      qc.setQueryData<Produit[]>(['produits-all'], (old) => old?.map((x) => (x.id === p.id ? { ...x, actif: !isActif(p) } : x)))
    },
    onSuccess: (_r, p) => {
      refresh()
      toast.push({ title: isActif(p) ? `« ${p.nom} » désactivé : il n'est plus proposé dans les réservations` : `« ${p.nom} » réactivé`, tone: 'success' })
    },
    onError: (e) => { refresh(); toast.push({ title: errMsg(e, 'Statut non modifié.'), tone: 'error' }) },
  })

  const mDelete = useMutation({
    mutationFn: async (id: number) => api.delete(`/produits/${id}`),
    onSuccess: () => { refresh(); toast.push({ title: 'Supprimé de la liste', tone: 'success' }) },
    onError: (e) => toast.push({ title: errMsg(e, 'Suppression impossible.'), tone: 'error' }),
  })

  const chip = (active: boolean) => cx(
    'shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors min-h-9 sm:min-h-0',
    active
      ? 'bg-[var(--ut-navy)] text-white border-transparent dark:bg-[var(--ut-bleu)] dark:text-[#052468]'
      : 'border-black/[0.08] dark:border-white/[0.12] text-gray-600 dark:text-gray-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
  )
  const nb = (n: number, active: boolean) => <span className={cx('tabular-nums', active ? 'opacity-80' : 'text-gray-500 dark:text-gray-500')}>{n}</span>
  const totalActifs = all.length - nbInactifs
  const filtre = !!(search || fType)

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F07A1C]/10 text-[var(--ut-orange-texte)] flex items-center justify-center"><Package size={18} /></span>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">Hôtels et véhicules</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Proposés dans vos réservations ; la liste se remplit toute seule
            </p>
          </div>
        </div>
        <BoutonListe principal Icone={Plus} onClick={() => setForm({ open: true })}>Ajouter</BoutonListe>
      </div>

      {/* Recherche + filtres */}
      <div className="flex flex-col gap-2.5">
        <div className="w-full sm:max-w-sm">
          <ChampRecherche label="Rechercher" placeholder="Un hôtel ou un véhicule" value={searchInput} onChange={setSearchInput} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" role="group" aria-label="Filtrer par type">
          <button type="button" aria-pressed={!fType} onClick={() => { setFType(''); setPage(1) }} className={chip(!fType)}>
            Tous {nb(inactifs ? nbInactifs : totalActifs, !fType)}
          </button>
          {CATALOGUE.map((t) => {
            const active = fType === t.value
            return (
              <button key={t.value} type="button" aria-pressed={active} onClick={() => { setFType(active ? '' : t.value); setPage(1) }} className={chip(active)}>
                {t.icon} {t.pluriel} {!inactifs && nb(counts[t.value] ?? 0, active)}
              </button>
            )
          })}
          {(nbInactifs > 0 || inactifs) && (
            <>
              <span className="shrink-0 w-px my-1 bg-black/10 dark:bg-white/10" aria-hidden="true" />
              <button type="button" aria-pressed={!!inactifs} onClick={() => { setInactifs(inactifs ? '' : '1'); setPage(1) }} className={chip(!!inactifs)}>
                Inactifs {nb(nbInactifs, !!inactifs)}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Liste */}
      <div className="rounded-2xl border border-black/5 dark:border-white/10 bg-white dark:bg-panel shadow-soft overflow-hidden">
        {q.isError ? (
          <LoadError what="la liste" onRetry={() => q.refetch()} />
        ) : q.isLoading ? (
          <SkeletonTable rows={5} cols={4} />
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <Package size={28} className="mx-auto mb-2 text-gray-300 dark:text-gray-600" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
              {filtre ? 'Rien ne correspond.' : inactifs ? 'Rien d\'inactif.' : 'Les hôtels et véhicules de vos réservations apparaîtront ici.'}
            </p>
            {!filtre && !inactifs && (
              <Button variant="contained" color="secondary" onClick={() => setForm({ open: true })} startIcon={<Plus size={18} />} sx={{ mt: 2, minHeight: 40 }}>En ajouter un</Button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {rows.map((p) => {
              const t = CATALOGUE.find((x) => x.value === p.type)
              const usage = Number(p.utilisations ?? 0)
              const actif = isActif(p)
              return (
                <li key={p.id}
                  className={cx('flex items-center gap-3 px-4 py-3', isAdmin && 'cursor-pointer hover:bg-gray-50 dark:hover:bg-white/[0.03]', !actif && 'opacity-70')}
                  onClick={() => isAdmin && setForm({ open: true, produit: p })}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.06] dark:text-[var(--ut-bleu)]">
                    {t?.icon ?? <CalendarDays size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    {isAdmin ? (
                      <button type="button" className="block max-w-full text-left text-sm font-semibold text-gray-900 dark:text-gray-100 truncate hover:underline"
                        onClick={(e) => { e.stopPropagation(); setForm({ open: true, produit: p }) }}>
                        {p.nom}
                      </button>
                    ) : <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{p.nom}</span>}
                    <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                      {[t?.label, usage > 0 ? `utilisé ${usage} fois` : 'jamais utilisé', p.description].filter(Boolean).join(', ')}
                    </span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100 whitespace-nowrap">
                    {Number(p.prix_base) > 0 ? money(p.prix_base) : <span className="text-gray-500 font-normal">Prix libre</span>}
                  </span>
                  <Interrupteur on={actif} disabled={!isAdmin || mActif.isPending} onChange={() => mActif.mutate(p)}
                    label={actif ? `Désactiver ${p.nom}` : `Réactiver ${p.nom}`} />
                  {isAdmin && (
                    <button type="button" aria-label={`Supprimer ${p.nom}`}
                      title={usage > 0 ? 'Déjà utilisé : désactivez-le plutôt' : 'Supprimer'}
                      disabled={usage > 0}
                      onClick={(e) => { e.stopPropagation(); setToDelete(p) }}
                      className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-400 disabled:cursor-not-allowed">
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {lastPage > 1 && <Pagination page={page} lastPage={lastPage} total={filtered.length} perPage={PER_PAGE} onPage={setPage} />}

      <Modal open={form.open} onClose={() => setForm({ open: false })} title={form.produit ? 'Modifier' : 'Ajouter un hôtel ou un véhicule'} widthClass="max-w-xl">
        {form.produit?.createur && <div className="mb-4"><LigneCreateur createur={form.produit.createur} le={form.produit.created_at} verbe="Ajouté" /></div>}
        {form.open && (
          <ProduitsForm
            key={form.produit?.id ?? 'new'}
            isEdit={!!form.produit}
            defaultValues={form.produit ? {
              type: form.produit.type, nom: form.produit.nom,
              description: form.produit.description ?? '', prix_base: Number(form.produit.prix_base ?? 0),
            } : (fType ? { type: fType } : undefined)}
            submitting={mSave.isPending}
            onCancel={() => setForm({ open: false })}
            onSubmit={(vals) => mSave.mutate(vals)}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        itemName={toDelete?.nom}
        message="Jamais utilisé dans une réservation : il sera supprimé définitivement."
        onCancel={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) mDelete.mutate(toDelete.id); setToDelete(null) }}
      />
    </div>
  )
}
