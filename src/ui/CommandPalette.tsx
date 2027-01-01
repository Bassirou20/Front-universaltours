// src/ui/CommandPalette.tsx
// Recherche globale (Ctrl+K / Cmd+K) : pages, actions rapides, et données de
// l'agence (clients, réservations, visas, factures, cotations) en une seule recherche.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Search, Users, CalendarCheck, FileText, Calculator, CornerDownLeft, ArrowUp, ArrowDown,
  Plus, Loader2, X, Stamp, Compass, Ticket,
} from './icons'
import { api } from '../lib/axios'
import { money, useDebouncedValue } from '../lib/helpers'
import { ROUTE_META } from '../lib/routeMeta'
import { useRole } from '../hooks/useRole'
import { useAgency } from '../hooks/useAgency'
import { phraseErreur } from '../lib/erreurs'

/** Ouvre la palette depuis n'importe où (ex. bouton de la barre du haut). */
export const openCommandPalette = () => window.dispatchEvent(new Event('ut:open-search'))

type Item = {
  key: string
  group: string
  label: string
  hint?: string
  icon: React.ReactNode
  to: string
}

type SearchResults = {
  clients: Array<{ id: number; nom: string; telephone?: string | null; email?: string | null }>
  reservations: Array<{ id: number; reference?: string | null; type?: string; statut?: string; montant_total: number; client?: string | null }>
  visas?: Array<{ id: number; reference?: string | null; pays?: string | null; statut?: string; demandeurs?: number; montant_total: number; client?: string | null }>
  factures: Array<{ id: number; numero?: string | null; statut?: string; montant_total: number; client?: string | null }>
  voyages?: Array<{ id: number; nom: string; categorie: string }>
  inscriptions?: Array<{ id: number; reference?: string | null; voyage?: string | null; client?: string | null }>
  cotations: Array<{ id: number; reference?: string | null; titre: string; statut?: string; prix_par_pax?: number; client?: string | null }>
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export function CommandPalette() {
  const navigate = useNavigate()
  const { isAdmin, isSuperAdmin, isComptable, peutFinances } = useRole()
  const { hasModule } = useAgency()
  const uid = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const debounced = useDebouncedValue(query.trim(), 200)

  // Raccourci clavier + ouverture depuis un bouton
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('ut:open-search', onOpen)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('ut:open-search', onOpen) }
  }, [])

  // Ouverture : saisie vide, focus dans le champ, focus rendu à la fermeture
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    setQuery(''); setActive(0)
    setTimeout(() => inputRef.current?.focus(), 0)
    return () => prev?.focus?.()
  }, [open])

  const q = useQuery<SearchResults>({
    queryKey: ['global-search', debounced],
    queryFn: async () => (await api.get('/search', { params: { q: debounced } })).data,
    enabled: open && debounced.length >= 2 && !isSuperAdmin,
    staleTime: 15_000,
  })

  // Pages accessibles à l'utilisateur (même règles que le menu)
  const pages = useMemo<Item[]>(() =>
    Object.entries(ROUTE_META)
      .filter(([path, m]) => !!m.parent || path === '/dashboard')
      .filter(([path, m]) => {
        if (m.parent === 'Plateforme') return isSuperAdmin
        if (isSuperAdmin && path !== '/profile' && path !== '/notifications') return false
        if (m.parent === 'Administration') return isAdmin
        if (path === '/depenses' || path === '/fournisseurs') return hasModule('suppliers_expenses')
        if (path === '/dossiers') return hasModule('dossiers')
        if (path === '/devis') return !isComptable
        if (path === '/resultat') return peutFinances
        return true
      })
      .map(([path, m]) => ({
        key: `page:${path}`, group: 'Pages', label: m.label, hint: m.parent, icon: m.icon ?? <Search size={14} />, to: path,
      })),
  [isAdmin, isSuperAdmin, isComptable, peutFinances, hasModule])

  // Le comptable consulte les opérations : pas de création depuis la palette
  const actions: Item[] = isSuperAdmin || isComptable ? [] : [
    { key: 'a:res', group: 'Actions', label: 'Nouvelle réservation', icon: <Plus size={14} />, to: '/reservations?nouveau=1' },
    { key: 'a:ins', group: 'Actions', label: 'Inscrire un client à un voyage', icon: <Plus size={14} />, to: '/inscriptions?nouveau=1' },
    { key: 'a:voy', group: 'Actions', label: 'Nouveau voyage', icon: <Plus size={14} />, to: '/voyages?nouveau=1' },
    { key: 'a:cot', group: 'Actions', label: 'Nouveau devis', icon: <Plus size={14} />, to: '/devis/nouveau' },
    { key: 'a:vis', group: 'Actions', label: 'Nouvelle demande de visa', icon: <Plus size={14} />, to: '/visas?nouveau=1' },
    { key: 'a:cli', group: 'Actions', label: 'Nouveau client', icon: <Plus size={14} />, to: '/clients?nouveau=1' },
  ]

  const items = useMemo<Item[]>(() => {
    const t = norm(query.trim())
    const match = (i: Item) => !t || norm(`${i.label} ${i.hint ?? ''}`).includes(t)
    const r = q.data
    const data: Item[] = r && debounced.length >= 2 ? [
      ...r.clients.map((c) => ({
        key: `c:${c.id}`, group: 'Clients', label: c.nom || `Client #${c.id}`, hint: c.telephone || c.email || undefined,
        icon: <Users size={14} />, to: `/clients?voir=${c.id}`,
      })),
      ...r.reservations.map((x) => ({
        key: `r:${x.id}`, group: 'Réservations', label: x.reference || `Réservation #${x.id}`,
        hint: [x.client, money(x.montant_total)].filter(Boolean).join(', '), icon: <CalendarCheck size={14} />, to: `/reservations/${x.id}`,
      })),
      ...(r.inscriptions ?? []).map((x) => ({
        key: `i:${x.id}`, group: 'Inscriptions', label: x.client || x.reference || `Inscription #${x.id}`,
        hint: [x.voyage, x.reference].filter(Boolean).join(', '), icon: <Ticket size={14} />, to: `/inscriptions/${x.id}`,
      })),
      ...(r.voyages ?? []).map((x) => ({
        key: `y:${x.id}`, group: 'Voyages', label: x.nom, hint: x.categorie, icon: <Compass size={14} />, to: `/voyages/${x.id}`,
      })),
      ...(r.visas ?? []).map((v) => ({
        key: `v:${v.id}`, group: 'Demandes de visa', label: v.reference || `Visa #${v.id}`,
        hint: [v.client, v.pays, v.demandeurs ? `${v.demandeurs} demandeur${v.demandeurs > 1 ? 's' : ''}` : null].filter(Boolean).join(', '),
        icon: <Stamp size={14} />, to: `/visas/${v.id}`,
      })),
      ...r.factures.map((f) => ({
        key: `f:${f.id}`, group: 'Factures', label: f.numero || `Facture #${f.id}`,
        hint: [f.client, money(f.montant_total)].filter(Boolean).join(', '), icon: <FileText size={14} />, to: `/factures?voir=${f.id}`,
      })),
      ...r.cotations.map((c) => ({
        key: `q:${c.id}`, group: 'Devis', label: c.titre,
        hint: [c.reference, c.client].filter(Boolean).join(', ') || undefined,
        icon: <Calculator size={14} />, to: `/devis/${c.id}`,
      })),
    ] : []
    // Saisie vide : actions puis pages. Avec saisie : données d'abord, puis pages et actions correspondantes.
    return t ? [...data, ...pages.filter(match), ...actions.filter(match)] : [...actions, ...pages]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, debounced, q.data, pages, isSuperAdmin])

  useEffect(() => { setActive(0) }, [query])
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const go = (item?: Item) => {
    if (!item) return
    setOpen(false)
    navigate(item.to)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, items.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); go(items[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    else if (e.key === 'Tab') { e.preventDefault() } // le focus reste dans le champ
  }

  if (!open) return null

  const searching = debounced.length >= 2 && (q.isFetching || query.trim() !== debounced)
  const noData = debounced.length >= 2 && !searching && q.data
    && !q.data.clients.length && !q.data.reservations.length && !(q.data.visas ?? []).length && !(q.data.voyages ?? []).length && !(q.data.inscriptions ?? []).length && !q.data.factures.length && !q.data.cotations.length

  let lastGroup = ''
  return createPortal(
    <div className="fixed inset-0 z-[10001] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Recherche globale"
      onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
      <div className="absolute inset-0 bg-black/40" aria-hidden="true" />
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#151d2e] shadow-2xl">
        <div className="flex items-center gap-2 border-b border-black/[0.06] dark:border-white/[0.08] px-4">
          {searching ? <Loader2 size={16} className="shrink-0 animate-spin text-gray-500" /> : <Search size={16} className="shrink-0 text-gray-500" />}
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${uid}-list`}
            aria-activedescendant={items[active] ? `${uid}-opt-${active}` : undefined}
            aria-autocomplete="list"
            className="h-12 flex-1 bg-transparent text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none"
            placeholder="Rechercher un client, une réservation, une facture, une page…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-gray-500 hover:text-gray-700 dark:hover:text-gray-200" aria-label="Fermer la recherche">
            <X size={16} />
          </button>
        </div>

        <div ref={listRef} id={`${uid}-list`} role="listbox" aria-label="Résultats" className="max-h-[52vh] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-gray-500">
              {searching ? 'Recherche…' : noData || debounced.length >= 2 ? `Aucun résultat pour « ${query.trim()} »` : 'Tapez au moins 2 caractères.'}
            </p>
          ) : items.map((it, i) => {
            const header = it.group !== lastGroup ? it.group : null
            lastGroup = it.group
            return (
              <React.Fragment key={it.key}>
                {header && <div className="px-3 pb-1 pt-2.5 text-[13px] font-semibold text-gray-500 dark:text-gray-400" aria-hidden="true">{header}</div>}
                <div
                  id={`${uid}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  data-index={i}
                  onMouseMove={() => setActive(i)}
                  onMouseDown={(e) => { e.preventDefault(); go(it) }}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${i === active ? 'bg-[#265EF2]/10 dark:bg-[#7D9CF7]/15' : ''}`}
                >
                  <span className={`shrink-0 ${i === active ? 'text-[var(--ut-orange-texte)]' : 'text-gray-500'}`}>{it.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-gray-900 dark:text-gray-100">{it.label}</span>
                    {it.hint && <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{it.hint}</span>}
                  </span>
                  {i === active && <CornerDownLeft size={13} className="shrink-0 text-gray-500" aria-hidden="true" />}
                </div>
              </React.Fragment>
            )
          })}
          {q.isError && <p className="px-3 py-2 text-xs text-red-600">{phraseErreur(q.error, "La recherche n'a pas marché")}</p>}
        </div>

        <div className="flex items-center gap-3 border-t border-black/[0.06] dark:border-white/[0.08] px-4 py-2 text-xs text-gray-500">
          <span className="inline-flex items-center gap-1"><ArrowUp size={12} /><ArrowDown size={12} /> naviguer</span>
          <span className="inline-flex items-center gap-1"><CornerDownLeft size={12} /> ouvrir</span>
          <span>Échap pour fermer</span>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default CommandPalette
