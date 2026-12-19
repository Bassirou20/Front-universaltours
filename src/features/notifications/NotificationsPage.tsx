// src/features/notifications/NotificationsPage.tsx
// Boîte de réception des notifications : dossiers, liste, volet de lecture.
// Sur mobile, la liste puis la lecture en plein écran. La notification ouverte
// est dans l'adresse (?voir=ID) : lien partageable, retour arrière naturel.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import {
  Bell, CheckCheck, Trash2, Search, X, RefreshCw, Inbox, MailUnread, MailCheck, Star, Archive, ArchiveRestore,
  ChevronLeft, ChevronRight, CheckSquare, Square, Mail, type IconComponent,
} from '../../ui/icons'
import { useDebouncedValue, cx } from '../../lib/helpers'
import { useUrlState, useUrlNumber } from '../../hooks/useUrlState'
import { useRole } from '../../hooks/useRole'
import { LoadError } from '../../ui/LoadError'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { useToast } from '../../ui/Toasts'
import {
  useNotifications, useNotifCompteurs, useNotifLot, useMarkAllRead, useClearRead,
  type AppNotification, type NotifAction, type NotifDossier,
} from '../../hooks/useNotifications'
import { NOTIF_GROUPES, dayLabel } from './notifMeta'
import { NotificationLigne } from './NotificationLigne'
import { NotificationLecture } from './NotificationLecture'
import { toastErreur } from '../../lib/erreurs'

const PER_PAGE = 25
const DOSSIERS: { value: NotifDossier; label: string; Icon: IconComponent; vide: string }[] = [
  { value: 'reception', label: 'Boîte de réception', Icon: Inbox, vide: 'Réservations, paiements, visas et relances apparaîtront ici.' },
  { value: 'non_lues', label: 'Non lues', Icon: MailUnread, vide: 'Vous avez tout lu.' },
  { value: 'importantes', label: 'Importantes', Icon: Star, vide: "Cliquez sur l'étoile d'une notification pour la retrouver ici." },
  { value: 'archives', label: 'Archives', Icon: Archive, vide: 'Les notifications archivées sont rangées ici.' },
]
const FAIT: Record<NotifAction, (n: number) => string> = {
  lu: (n) => (n > 1 ? `${n} marquées comme lues` : 'Marquée comme lue'),
  non_lu: (n) => (n > 1 ? `${n} marquées comme non lues` : 'Marquée comme non lue'),
  important: (n) => (n > 1 ? `${n} ajoutées aux importantes` : 'Ajoutée aux importantes'),
  non_important: (n) => (n > 1 ? `${n} retirées des importantes` : 'Retirée des importantes'),
  archiver: (n) => (n > 1 ? `${n} archivées` : 'Archivée'),
  desarchiver: (n) => (n > 1 ? `${n} remises dans la boîte` : 'Remise dans la boîte'),
  supprimer: (n) => (n > 1 ? `${n} supprimées` : 'Supprimée'),
}
/** Vrai quand la liste et la lecture sont côte à côte. */
const grandEcran = () => window.matchMedia('(min-width: 1024px)').matches

export default function NotificationsPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const { isSuperAdmin } = useRole()

  const [dossierUrl] = useUrlState<string>('dossier', 'reception')
  const dossier = (DOSSIERS.some((d) => d.value === dossierUrl) ? dossierUrl : 'reception') as NotifDossier
  const [groupe] = useUrlState('groupe', '')
  const [search, setSearch] = useUrlState('q', '')
  const [page, setPage] = useUrlNumber('page', 1)
  const [voirUrl] = useUrlState('voir', '')
  const voir = /^\d+$/.test(voirUrl) ? Number(voirUrl) : null

  const [searchInput, setSearchInput] = useState(search)
  const debounced = useDebouncedValue(searchInput, 300)
  useEffect(() => { if (debounced !== search) { setSearch(debounced); setPage(1) } }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps
  const searchRef = useRef<HTMLInputElement>(null)
  const [coches, setCoches] = useState<number[]>([])
  const [aSupprimer, setASupprimer] = useState<number[] | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const q = useNotifications({
    page, per_page: PER_PAGE, dossier, groupe: groupe || undefined, search: search || undefined,
    garder: dossier === 'non_lues' && voir ? String(voir) : undefined,
  })
  const compteurs = useNotifCompteurs().data
  const rows = useMemo(() => q.data?.data ?? [], [q.data])
  const total = q.data?.total ?? 0
  const lastPage = q.data?.last_page ?? 1
  const nonLues = compteurs?.non_lues ?? q.data?.unread_count ?? 0

  const lot = useNotifLot()
  const markAll = useMarkAllRead()
  const clearRead = useClearRead()

  /** Change l'adresse. `push` garde la liste dans l'historique (retour arrière). */
  const aller = useCallback((v: Record<string, string | null>, push = false) => {
    const p = new URLSearchParams(window.location.search)
    Object.entries(v).forEach(([k, val]) => (val ? p.set(k, val) : p.delete(k)))
    const s = p.toString()
    navigate({ search: s ? `?${s}` : '' }, { replace: !push })
  }, [navigate])
  const ouvrir = useCallback((id: number | null) => aller({ voir: id ? String(id) : null }, !!id && !voir), [aller, voir])
  const choisirDossier = (d: NotifDossier) => { setCoches([]); aller({ dossier: d === 'reception' ? null : d, page: null, voir: null }) }
  const choisirGroupe = (g: string) => { setCoches([]); aller({ groupe: g === groupe ? null : g, page: null, voir: null }) }

  useEffect(() => { setCoches([]) }, [page, search])
  // Dernière page vidée par une suppression ou un archivage
  useEffect(() => { if (q.data && !q.isPlaceholderData && page > Math.max(1, q.data.last_page)) setPage(Math.max(1, q.data.last_page)) }, [q.data, q.isPlaceholderData, page]) // eslint-disable-line react-hooks/exhaustive-deps

  // Précédente / suivante, en passant d'une page à l'autre
  const bord = useRef<'debut' | 'fin' | null>(null)
  useEffect(() => {
    if (!bord.current || q.isPlaceholderData || !rows.length) return
    const n = bord.current === 'debut' ? rows[0] : rows[rows.length - 1]
    bord.current = null
    ouvrir(n.id)
  }, [rows, q.isPlaceholderData]) // eslint-disable-line react-hooks/exhaustive-deps
  const index = voir ? rows.findIndex((n) => n.id === voir) : -1
  const precedente = index > 0 ? () => ouvrir(rows[index - 1].id) : index === 0 && page > 1 ? () => { bord.current = 'fin'; setPage(page - 1) } : undefined
  const suivante = index >= 0 && index < rows.length - 1 ? () => ouvrir(rows[index + 1].id) : index >= 0 && page < lastPage ? () => { bord.current = 'debut'; setPage(page + 1) } : undefined
  // La ligne ouverte reste visible dans la liste
  useEffect(() => { if (voir && grandEcran()) document.querySelector(`[data-notif="${voir}"]`)?.scrollIntoView({ block: 'nearest' }) }, [voir])

  const executer = (ids: number[], action: NotifAction) => {
    // La notification lue quitte l'écran : on passe à la suivante (ou on revient à la liste)
    if (voir && ids.includes(voir)) {
      if (action === 'non_lu') ouvrir(null)
      else if (action === 'supprimer' || action === 'archiver' || action === 'desarchiver') {
        const reste = rows.filter((n) => !ids.includes(n.id))
        const prochaine = index >= 0 ? reste.find((n) => rows.indexOf(n) > index) ?? reste[reste.length - 1] : undefined
        ouvrir(grandEcran() && prochaine ? prochaine.id : null)
      }
    }
    setCoches((c) => (action === 'supprimer' || action.includes('archiver') ? c.filter((i) => !ids.includes(i)) : c))
    lot.mutate({ ids, action }, {
      onSuccess: () => {
        if (action !== 'important' && action !== 'non_important') toast.push({ title: FAIT[action](ids.length), tone: action === 'lu' || action === 'non_lu' ? 'info' : 'success' })
      },
      onError: (e) => toast.push(toastErreur("Le changement sur la notification n'a pas été enregistré", e)),
    })
  }
  const agir = (ids: number[], action: NotifAction) => {
    if (!ids.length) return
    if (action === 'supprimer') setASupprimer(ids)
    else executer(ids, action)
  }

  // Raccourcis clavier (hors saisie et fenêtres ouvertes)
  const touches = useRef<(e: KeyboardEvent) => void>(() => undefined)
  touches.current = (e) => {
    const t = e.target as HTMLElement
    if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="menu"]') || document.querySelector('[aria-modal="true"]')) return
    const lecture = !!t.closest('[data-lecture]')
    if (e.key === '/') { e.preventDefault(); searchRef.current?.focus() }
    else if (e.key === 'ArrowDown' && !lecture) { const f = voir ? suivante : rows[0] && (() => ouvrir(rows[0].id)); if (f) { e.preventDefault(); f() } }
    else if (e.key === 'ArrowUp' && !lecture && precedente) { e.preventDefault(); precedente() }
    else if (!voir) return
    else if (e.key === 'Escape') ouvrir(null)
    else if (e.key === 'Delete') agir([voir], 'supprimer')
    else if (e.key.toLowerCase() === 'e') agir([voir], dossier === 'archives' ? 'desarchiver' : 'archiver')
    else if (e.key.toLowerCase() === 'u') agir([voir], 'non_lu')
    else if (e.key.toLowerCase() === 'i') { const n = rows[index]; if (n) agir([voir], n.important_at ? 'non_important' : 'important') }
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => touches.current(e)
    document.addEventListener('keydown', f)
    return () => document.removeEventListener('keydown', f)
  }, [])

  const jours = useMemo(() => {
    const out: { label: string; items: AppNotification[] }[] = []
    rows.forEach((n) => {
      const label = dayLabel(n.created_at)
      const last = out[out.length - 1]
      if (last && last.label === label) last.items.push(n)
      else out.push({ label, items: [n] })
    })
    return out
  }, [rows])

  const cocher = (id: number) => setCoches((c) => (c.includes(id) ? c.filter((i) => i !== id) : [...c, id]))
  const toutCoche = rows.length > 0 && rows.every((n) => coches.includes(n.id))
  const familles = NOTIF_GROUPES.filter((g) => !g.superAdmin || isSuperAdmin)
  const info = DOSSIERS.find((d) => d.value === dossier)!
  const filtre = !!(groupe || search)
  const nombre = (d: NotifDossier) => (d === 'reception' || d === 'archives' ? 0 : compteurs?.[d] ?? 0)

  const lien = (actif: boolean) => cx('w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-left transition-colors',
    actif ? 'bg-[#265EF2] text-white font-semibold dark:bg-[var(--ut-bleu)] dark:text-[#052468]' : 'text-gray-700 dark:text-gray-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]')
  const chip = (actif: boolean) => cx('shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors min-h-9 sm:min-h-0',
    actif ? 'bg-[#265EF2] text-white border-transparent dark:bg-[var(--ut-bleu)] dark:text-[#052468]'
      : 'border-black/[0.08] dark:border-white/[0.12] text-gray-600 dark:text-gray-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]')
  const outil = 'h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30'
  const carte = 'rounded-2xl border border-black/5 dark:border-white/10 bg-white dark:bg-[#0d1321] shadow-soft'
  // Sous 1024 px, la lecture remplace la liste
  const masque = voir ? 'hidden lg:flex' : 'flex'

  return (
    <div className="space-y-3 lg:space-y-4">
      {/* En-tête */}
      <div className={cx(masque, 'flex-wrap items-center justify-between gap-3')}>
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#F07A1C]/10 text-[var(--ut-orange-texte)] flex items-center justify-center"><Bell size={18} /></span>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">Notifications</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">{nonLues > 0 ? `${nonLues} non lue${nonLues > 1 ? 's' : ''}` : 'Tout est lu'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dossier !== 'archives' && (
            <Button variant="outlined" onClick={() => setConfirmClear(true)} startIcon={<Trash2 size={18} />} sx={{ minHeight: 40 }}>Supprimer les lues</Button>
          )}
          {nonLues > 0 && (
            <Button variant="contained" disabled={markAll.isPending} startIcon={<CheckCheck size={18} />} sx={{ minHeight: 40 }}
              onClick={() => markAll.mutate(groupe || undefined, { onSuccess: () => toast.push({ title: groupe ? 'La famille affichée est lue' : 'Toutes les notifications sont lues', tone: 'success' }) })}>
              Tout marquer comme lu
            </Button>
          )}
        </div>
      </div>

      {/* Dossiers et familles en pastilles (sans la colonne de gauche) */}
      <div className={cx(masque, 'xl:!hidden gap-1.5 overflow-x-auto pb-1 -mx-1 px-1')} role="group" aria-label="Dossiers et familles">
        {DOSSIERS.map((d) => (
          <button key={d.value} type="button" aria-pressed={dossier === d.value} onClick={() => choisirDossier(d.value)} className={chip(dossier === d.value)}>
            <d.Icon size={14} /> {d.label}{nombre(d.value) > 0 && <span className="tabular-nums opacity-80">{nombre(d.value)}</span>}
          </button>
        ))}
        <span className="shrink-0 w-px my-1 bg-black/10 dark:bg-white/10" aria-hidden="true" />
        {familles.map((g) => (
          <button key={g.value} type="button" aria-pressed={groupe === g.value} onClick={() => choisirGroupe(g.value)} className={chip(groupe === g.value)}>
            {g.label}{(compteurs?.groupes?.[g.value] ?? 0) > 0 && <span className="tabular-nums opacity-80">{compteurs!.groupes[g.value]}</span>}
          </button>
        ))}
      </div>

      <div className="lg:grid lg:gap-4 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] xl:grid-cols-[190px_minmax(320px,370px)_minmax(0,1fr)] lg:h-[calc(100dvh-14rem)] xl:h-[calc(100dvh-10.5rem)] lg:min-h-[460px]">
        {/* Dossiers */}
        <nav aria-label="Dossiers" className="hidden xl:block overflow-y-auto">
          <ul className="space-y-0.5">
            {DOSSIERS.map((d) => (
              <li key={d.value}>
                <button type="button" aria-current={dossier === d.value || undefined} onClick={() => choisirDossier(d.value)} className={lien(dossier === d.value)}>
                  <d.Icon size={17} /> <span className="flex-1">{d.label}</span>
                  {nombre(d.value) > 0 && <span className="text-xs tabular-nums font-semibold">{nombre(d.value)}</span>}
                </button>
              </li>
            ))}
          </ul>
          <h2 className="mt-5 mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Familles</h2>
          <ul className="space-y-0.5">
            {familles.map((g) => {
              const n = compteurs?.groupes?.[g.value] ?? 0
              return (
                <li key={g.value}>
                  <button type="button" aria-pressed={groupe === g.value} onClick={() => choisirGroupe(g.value)} className={lien(groupe === g.value)}>
                    <span className="flex-1">{g.label}</span>
                    {n > 0 && <span className="text-xs tabular-nums font-semibold" title={`${n} non lue(s)`}>{n}</span>}
                    {groupe === g.value && <X size={14} />}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Liste */}
        <section aria-label={info.label} className={cx(masque, carte, 'flex-col min-h-0 overflow-hidden')}>
          <div className="p-2.5 pb-2 border-b border-black/[0.06] dark:border-white/[0.08] space-y-1.5">
            <TextField size="small" fullWidth inputRef={searchRef} placeholder="Client, référence…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
              slotProps={{
                htmlInput: { 'aria-label': 'Rechercher une notification' },
                input: {
                  startAdornment: <InputAdornment position="start"><Search size={18} className="text-gray-500" /></InputAdornment>,
                  endAdornment: searchInput ? <InputAdornment position="end"><IconButton size="small" edge="end" aria-label="Effacer la recherche" onClick={() => setSearchInput('')}><X size={16} /></IconButton></InputAdornment> : undefined,
                },
              }} />
            <div className="flex items-center gap-0.5 min-h-[32px]">
              <button type="button" role="checkbox" aria-checked={toutCoche ? true : coches.length ? 'mixed' : false} aria-label="Tout sélectionner sur cette page" title="Tout sélectionner" disabled={!rows.length}
                onClick={() => setCoches(toutCoche ? [] : rows.map((n) => n.id))} className={outil}>
                {toutCoche ? <CheckSquare size={18} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" /> : <Square size={18} />}
              </button>
              {coches.length > 0 ? (
                <>
                  <span className="px-1 text-xs font-semibold text-gray-700 dark:text-gray-200 tabular-nums" role="status">{coches.length}</span>
                  <button type="button" className={outil} title="Marquer comme lues" aria-label="Marquer comme lues" onClick={() => agir(coches, 'lu')}><MailCheck size={18} /></button>
                  <button type="button" className={outil} title="Marquer comme non lues" aria-label="Marquer comme non lues" onClick={() => agir(coches, 'non_lu')}><MailUnread size={18} /></button>
                  <button type="button" className={outil} title="Marquer comme importantes" aria-label="Marquer comme importantes" onClick={() => agir(coches, dossier === 'importantes' ? 'non_important' : 'important')}><Star size={18} /></button>
                  {dossier === 'archives'
                    ? <button type="button" className={outil} title="Remettre dans la boîte" aria-label="Remettre dans la boîte" onClick={() => agir(coches, 'desarchiver')}><ArchiveRestore size={18} /></button>
                    : <button type="button" className={outil} title="Archiver" aria-label="Archiver" onClick={() => agir(coches, 'archiver')}><Archive size={18} /></button>}
                  <button type="button" className={cx(outil, 'hover:!text-red-600')} title="Supprimer" aria-label="Supprimer" onClick={() => agir(coches, 'supprimer')}><Trash2 size={18} /></button>
                  <span className="flex-1" />
                  <button type="button" className={outil} title="Annuler la sélection" aria-label="Annuler la sélection" onClick={() => setCoches([])}><X size={17} /></button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => q.refetch()} disabled={q.isFetching} className={outil} aria-label="Actualiser" title="Actualiser"><RefreshCw size={16} className={q.isFetching ? 'animate-spin' : ''} /></button>
                  <span className="flex-1" />
                  <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">{total > 0 && `${(page - 1) * PER_PAGE + 1} à ${Math.min(page * PER_PAGE, total)} sur ${total}`}</span>
                  <button type="button" className={outil} disabled={page <= 1} aria-label="Page précédente" title="Page précédente" onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
                  <button type="button" className={outil} disabled={page >= lastPage} aria-label="Page suivante" title="Page suivante" onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
                </>
              )}
            </div>
          </div>

          <div className={cx('flex-1 lg:overflow-y-auto [scrollbar-width:thin] dark:[color-scheme:dark]', q.isFetching && q.isPlaceholderData && 'opacity-60 transition-opacity')}>
            {q.isError ? (
              <LoadError what="les notifications" erreur={q.error} onRetry={() => q.refetch()} className="m-3" />
            ) : q.isLoading ? (
              <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {Array.from({ length: 7 }).map((_, i) => (
                  <li key={i} className="flex gap-3 px-4 py-3">
                    <div className="h-9 w-9 rounded-xl bg-black/[0.06] dark:bg-white/[0.06] animate-pulse" />
                    <div className="flex-1 space-y-2"><div className="h-3 w-2/3 rounded bg-black/[0.06] dark:bg-white/[0.06] animate-pulse" /><div className="h-2.5 w-1/3 rounded bg-black/[0.04] dark:bg-white/[0.04] animate-pulse" /></div>
                  </li>
                ))}
              </ul>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-5 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 dark:bg-white/[0.06] text-gray-500 mb-3"><info.Icon size={22} /></span>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{filtre ? 'Aucune notification ne correspond.' : 'Rien ici pour le moment.'}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{filtre ? 'Modifiez ou effacez les filtres.' : info.vide}</p>
                {filtre && (
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Button size="small" onClick={() => { setSearchInput(''); aller({ q: null, groupe: null, page: null }) }}>Effacer les filtres</Button>
                    {search && dossier !== 'archives' && <Button size="small" onClick={() => choisirDossier('archives')}>Chercher dans les archives</Button>}
                  </div>
                )}
              </div>
            ) : (
              jours.map((j) => (
                <section key={j.label}>
                  <h2 className="px-4 pt-2.5 pb-1 text-xs font-semibold text-gray-500 dark:text-gray-400">{j.label}</h2>
                  <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {j.items.map((n) => (
                      <NotificationLigne key={n.id} n={n} ouverte={n.id === voir} cochee={coches.includes(n.id)}
                        onOuvrir={() => ouvrir(n.id)} onCocher={() => cocher(n.id)}
                        onImportante={() => agir([n.id], n.important_at ? 'non_important' : 'important')} />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </section>

        {/* Lecture */}
        <section aria-label="Lecture" className={cx(carte, 'min-h-0', voir ? 'block' : 'hidden lg:block', 'lg:overflow-hidden')}>
          {voir ? (
            <NotificationLecture key={voir} id={voir} onRetour={() => ouvrir(null)} onPrecedente={precedente} onSuivante={suivante} onAction={(a) => agir([voir], a)} />
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 dark:bg-white/[0.06] text-gray-500 mb-3"><Mail size={26} /></span>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Choisissez une notification à lire</p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{nonLues > 0 ? `${nonLues} non lue${nonLues > 1 ? 's' : ''}` : 'Vous êtes à jour.'}</p>
              <p className="mt-5 text-xs text-gray-500 dark:text-gray-400 max-w-xs leading-relaxed">Au clavier : flèches haut et bas pour passer de l'une à l'autre, E pour archiver, U pour non lue, I pour importante, Suppr pour supprimer.</p>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={!!aSupprimer}
        title={aSupprimer && aSupprimer.length > 1 ? `Supprimer ${aSupprimer.length} notifications ?` : 'Supprimer cette notification ?'}
        message="Suppression définitive. Pour la garder sans encombrer la boîte, archivez-la plutôt."
        onCancel={() => setASupprimer(null)}
        onConfirm={() => { const ids = aSupprimer!; setASupprimer(null); executer(ids, 'supprimer') }}
      />
      <ConfirmDialog
        open={confirmClear}
        title="Supprimer les notifications lues ?"
        message="Les non lues, les importantes et les archives sont conservées."
        confirmLabel="Supprimer les lues"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false)
          ouvrir(null)
          clearRead.mutate(undefined, {
            onSuccess: (r: any) => toast.push({ title: `${r?.data?.count ?? 0} notification(s) supprimée(s)`, tone: 'success' }),
          })
        }}
      />
    </div>
  )
}
