// src/features/visas/ClientPicker.tsx
// Choix du client payeur : recherche au clavier, ou création sur place d'un
// client absent de la base (enregistré en même temps que la demande).
import React, { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Avatar from '@mui/material/Avatar'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import { Search, UserPlus, X, Phone } from '../../ui/icons'
import { Champ, GrilleChamps } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, normalizeList, useDebouncedValue } from '../../lib/helpers'
import { erreurTelephone } from '../../lib/saisie'
import { fullName } from './visaShared'
import { AlerteSemblables, TelephoneManquant, useSemblables } from '../clients/clientShared'

export type ClientSel = { id: number; label: string; telephone?: string | null }
export type NewClient = { nom: string; prenom: string; telephone: string }

type Props = {
  value: ClientSel | null
  newClient: NewClient | null
  onSelect: (c: ClientSel | null) => void
  onNewClient: (c: NewClient | null) => void
  error?: string
  autoFocus?: boolean
  label?: string
  /** Choix parmi les clients existants seulement. */
  sansCreation?: boolean
}

const digits = (s: string) => s.replace(/\D/g, '')
const looksLikePhone = (s: string) => digits(s).length >= 6 && /^[\d\s+().-]+$/.test(s.trim())

/** Pré-remplit la création à partir de ce qui a été tapé (nom ou téléphone). */
function draftFrom(query: string): NewClient {
  const q = query.trim()
  if (!q) return { prenom: '', nom: '', telephone: '' }
  if (looksLikePhone(q)) return { prenom: '', nom: '', telephone: q }
  const parts = q.split(/\s+/)
  return parts.length > 1
    ? { prenom: parts.slice(0, -1).join(' '), nom: parts[parts.length - 1], telephone: '' }
    : { prenom: '', nom: q, telephone: '' }
}

const initiales = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]?.toUpperCase()).join('') || '?'
const toSel = (c: any): ClientSel => ({ id: Number(c.id), label: fullName(c) || c.email || `Client #${c.id}`, telephone: c.telephone })

export function ClientPicker({ value, newClient, onSelect, onNewClient, error, autoFocus, label = 'Client *', sansCreation }: Props) {
  const uid = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const debounced = useDebouncedValue(query.trim(), 250)

  const q = useQuery({
    queryKey: ['clients', 'picker', debounced],
    queryFn: async () => normalizeList((await api.get('/clients', { params: { per_page: 6, search: debounced } })).data),
    enabled: !value && !newClient && debounced.length >= 1,
    staleTime: 30_000,
  })
  const results = debounced.length >= 1 ? (q.data ?? []) : []
  const searching = query.trim().length > 0 && (q.isFetching || debounced !== query.trim())
  useEffect(() => setActive(0), [debounced])

  // Anti-doublon : un client au même téléphone ou au même nom existe-t-il déjà ?
  const semblables = useSemblables(newClient ?? {}, undefined, !!newClient)

  // Client sans numéro : on le demande à son retour. Venu d'un lien, son numéro n'est pas connu : on le lit.
  const [telAjoute, setTelAjoute] = useState<{ id: number; tel: string } | null>(null)
  const qTel = useQuery({
    queryKey: ['clients', 'picker-tel', value?.id],
    queryFn: async () => { const d = (await api.get(`/clients/${value!.id}`)).data; return String((d?.data ?? d)?.telephone ?? '') },
    enabled: !!value && value.telephone === undefined && !sansCreation, staleTime: 30_000,
  })
  const telConnu = value && telAjoute?.id === value.id ? telAjoute.tel : value?.telephone === undefined ? qTel.data : value.telephone ?? ''

  // À l'ouverture de la création : curseur sur le premier champ encore vide
  const refs = { prenom: useRef<HTMLInputElement>(null), nom: useRef<HTMLInputElement>(null), telephone: useRef<HTMLInputElement>(null) }
  const creating = !!newClient
  const [telQuitte, setTelQuitte] = useState(false)
  useEffect(() => {
    if (!creating || !newClient) return
    const target = !newClient.nom ? (newClient.prenom ? refs.nom : refs.prenom) : !newClient.telephone ? refs.telephone : refs.prenom
    const t = setTimeout(() => target.current?.focus(), 30)
    return () => clearTimeout(t)
  }, [creating]) // eslint-disable-line react-hooks/exhaustive-deps

  const startCreate = () => { onNewClient(draftFrom(query)); setQuery('') }

  // ── Client choisi ─────────────────────────────────────────────────────────
  if (value) {
    return (
      <div>
        <span className="label">{label}</span>
        <div className="flex min-h-[2.5rem] items-center gap-3 rounded-[10px] border border-[#052468]/[0.14] bg-[#F3F6FB] py-1.5 pl-2 pr-1.5 dark:border-white/[0.12] dark:bg-[#151f35]">
          <Avatar aria-hidden sx={{ width: 32, height: 32, fontSize: 13, fontWeight: 700, bgcolor: 'primary.main', color: 'primary.contrastText' }}>{initiales(value.label)}</Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{value.label}</div>
            {telConnu && <div className="text-xs tabular-nums text-gray-500 dark:text-gray-400">{telConnu}</div>}
          </div>
          <Button size="small" onClick={() => onSelect(null)}>Changer</Button>
        </div>
        {telConnu === '' && !sansCreation && <TelephoneManquant key={value.id} clientId={value.id} onAjoute={(tel) => setTelAjoute({ id: value.id, tel })} />}
      </div>
    )
  }

  // ── Nouveau client ────────────────────────────────────────────────────────
  if (newClient) {
    const set = (k: keyof NewClient) => (v: string) => onNewClient({ ...newClient, [k]: v })
    return (
      <div className="rounded-xl border border-[#F07A1C]/40 bg-[#FEF5EE] p-3.5 dark:border-[#F07A1C]/30 dark:bg-[#F07A1C]/[0.06]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-gray-100">
            <UserPlus size={18} className="text-[var(--ut-orange-texte)] dark:text-[#fdba74]" /> Nouveau client
          </span>
          <Button size="small" startIcon={<Search size={16} />} onClick={() => onNewClient(null)}>Chercher un client existant</Button>
        </div>
        <GrilleChamps cols={3}>
          <Champ label="Prénom" inputRef={refs.prenom} value={newClient.prenom} onChange={set('prenom')} />
          <Champ label="Nom" requis inputRef={refs.nom} value={newClient.nom} onChange={set('nom')} erreur={error} />
          <Champ label="Téléphone" Icone={Phone} type="tel" inputMode="tel" inputRef={refs.telephone} placeholder="77 000 00 00" value={newClient.telephone}
            onChange={(v) => { setTelQuitte(false); set('telephone')(v) }} onBlur={() => setTelQuitte(true)} erreur={telQuitte && erreurTelephone(newClient.telephone)} />
        </GrilleChamps>
        {semblables.length > 0 ? (
          <div className="mt-3"><AlerteSemblables liste={semblables} action="Utiliser ce client" onChoisir={(s) => { onNewClient(null); onSelect({ id: s.id, label: s.nom, telephone: s.telephone }) }} /></div>
        ) : (
          <p className="mt-3 text-xs text-gray-600 dark:text-gray-400">Le client sera ajouté à votre fichier à l’enregistrement.</p>
        )}
      </div>
    )
  }

  // ── Recherche ─────────────────────────────────────────────────────────────
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (active < results.length && results[active]) onSelect(toSel(results[active]))
      else if (query.trim() && !searching && !sansCreation) startCreate()
    } else if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') }
  }

  return (
    <div>
      <label className="label" htmlFor={`${uid}-q`}>{label}</label>
      <div className="flex gap-2">
        <TextField
          id={`${uid}-q`} fullWidth autoFocus={autoFocus} error={!!error}
          placeholder="Tapez un nom ou un téléphone…"
          value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown}
          sx={{ flex: 1, minWidth: 0 }}
          slotProps={{
            input: {
              startAdornment: <InputAdornment position="start"><Search size={18} /></InputAdornment>,
              endAdornment: searching
                ? <InputAdornment position="end"><CircularProgress size={16} aria-label="Recherche en cours" sx={{ color: 'text.secondary' }} /></InputAdornment>
                : query
                  ? <InputAdornment position="end"><IconButton size="small" edge="end" aria-label="Effacer" onClick={() => setQuery('')} sx={{ color: 'text.secondary' }}><X size={16} /></IconButton></InputAdornment>
                  : undefined,
            },
            htmlInput: { autoComplete: 'off', role: 'combobox', 'aria-expanded': query.trim().length > 0, 'aria-controls': `${uid}-list` },
          }}
        />
        {!sansCreation && <Button variant="outlined" color="primary" onClick={startCreate} startIcon={<UserPlus size={18} />} sx={{ flexShrink: 0, minHeight: 40 }}>
          <span className="hidden sm:inline">Nouveau client</span><span className="sm:hidden">Nouveau</span>
        </Button>}
      </div>

      {query.trim().length > 0 && (
        <div id={`${uid}-list`} role="listbox" className="mt-1.5 overflow-hidden rounded-[10px] border border-[#052468]/[0.12] bg-white shadow-[0_4px_14px_rgba(5,36,104,0.08)] dark:border-white/[0.1] dark:bg-[#111a2e]">
          {results.map((c: any, i: number) => (
            <button key={c.id} type="button" role="option" aria-selected={i === active}
              onMouseEnter={() => setActive(i)} onClick={() => onSelect(toSel(c))}
              className={cx('flex w-full items-center justify-between gap-3 border-b border-[#052468]/[0.06] px-3 py-2.5 text-left text-sm dark:border-white/[0.06]',
                i === active ? 'bg-[#052468]/[0.06] dark:bg-white/[0.06]' : '')}>
              <span className="truncate font-medium text-gray-900 dark:text-gray-100">{fullName(c) || `Client #${c.id}`}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-gray-500 dark:text-gray-400">
                {c.telephone ? <><Phone size={13} /> {c.telephone}</> : c.email || ''}
              </span>
            </button>
          ))}
          {!searching && results.length === 0 && (
            <div className="px-3 py-2.5 text-sm text-gray-500 dark:text-gray-400">Aucun client ne correspond à « {query.trim()} ».</div>
          )}
          {!sansCreation && <button type="button" role="option" aria-selected={active === results.length}
            onMouseEnter={() => setActive(results.length)} onClick={startCreate}
            className={cx('flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-[var(--ut-orange-texte)] dark:text-[#fdba74]',
              active === results.length ? 'bg-[#265EF2]/10' : '')}>
            <UserPlus size={16} /> Créer le client « {query.trim()} »
          </button>}
        </div>
      )}
      {error && <p role="alert" className="mx-0.5 mt-1 text-[13px] text-red-700 dark:text-red-400">{error}</p>}
    </div>
  )
}

export default ClientPicker
