// src/features/factures/TriPage.tsx
// Ventes sans facture (réservations confirmées, visas importés) : dire lesquelles sont payées, dues ou payées en partie.
import React, { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import { ArrowLeft, CheckCircle2, ChevronDown, Loader2, Undo2 } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { useRole } from '../../hooks/useRole'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { useToast } from '../../ui/Toasts'
import { Montant } from '../cotations/Montant'
import { Recherche } from '../voyages/VoyagesPage'
import { carte, chip, MODES_SANS_AVOIR, modeLabel, pluriel, rangee, SkeletonListe } from '../voyages/voyageShared'
import { jour, useRafraichirArgent } from './factureShared'
import { LogoExcel } from '../../ui/Logos'
import { toastErreur } from '../../lib/erreurs'

type Etat = 'payee' | 'due' | 'partielle'
type Ligne = { kind: 'reservation' | 'visa'; id: number; reference: string; date: string | null; montant: number; type: string; voyageur: string | null; detail: string | null; indication: string | null }
type Groupe = { client: { id: number; nom: string }; montant: number; lignes: Ligne[] }
type Choix = Record<string, { etat: Etat; montant?: number | null }>
/** Une réservation et un visa peuvent porter le même numéro : la clé dit lequel. */
const cle = (l: Pick<Ligne, 'kind' | 'id'>) => `${l.kind ?? 'reservation'}-${l.id}`
const ETATS: { v: Etat; l: string }[] = [{ v: 'payee', l: 'Payée' }, { v: 'due', l: 'Due' }, { v: 'partielle', l: 'En partie' }]
const ACTIF: Record<Etat, string> = { payee: 'bg-emerald-600 text-white border-transparent', due: 'bg-red-600 text-white border-transparent', partielle: 'bg-amber-600 text-white border-transparent' }

export default function TriPage() {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  // Responsables et comptable : annulations, corrections, tri, chiffre d'affaires
  const { peutFinances: isAdmin } = useRole()
  const q = useQuery({ queryKey: ['factures', 'a-trier'], queryFn: async () => (await api.get('/factures/a-trier')).data as { groupes: Groupe[]; total: number; visas?: number; montant: number } })
  const [choix, setChoix] = useState<Choix>({})
  const [mode, setMode] = useState('especes')
  const [recherche, setRecherche] = useState('')
  const [vue, setVue] = useState<'toutes' | 'indication' | 'reste'>('toutes')
  const [fermes, setFermes] = useState<Record<number, boolean>>({})
  const [confirme, setConfirme] = useState(false)
  const [refus, setRefus] = useState<string[]>([])
  const [dernier, setDernier] = useState<{ factures: number[]; n: number } | null>(null)

  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const groupes = useMemo(() => {
    const mots = norm(recherche).split(/\s+/).filter(Boolean)
    return (q.data?.groupes ?? []).map((g) => ({
      ...g, lignes: g.lignes.filter((l) => (vue === 'toutes' || (vue === 'indication' ? !!l.indication : !choix[cle(l)]))
        && mots.every((m) => norm([g.client.nom, l.reference, l.voyageur, l.detail].join(' ')).includes(m))),
    })).filter((g) => g.lignes.length > 0)
  }, [q.data, recherche, vue, choix])
  const toutes = useMemo(() => (q.data?.groupes ?? []).flatMap((g) => g.lignes), [q.data])
  const parId = useMemo(() => new Map(toutes.map((l) => [cle(l), l])), [toutes])
  const choisies = Object.entries(choix).filter(([k]) => parId.has(k))
  const incomplete = choisies.some(([k, c]) => c.etat === 'partielle' && (!c.montant || c.montant >= (parId.get(k)?.montant ?? 0)))
  const somme = choisies.reduce((s, [k, c]) => {
    const t = parId.get(k)!.montant
    const p = c.etat === 'payee' ? t : c.etat === 'partielle' ? c.montant ?? 0 : 0
    return { paye: s.paye + p, du: s.du + t - p }
  }, { paye: 0, du: 0 })

  const mettre = (ids: string[], etat: Etat) => setChoix((c) => {
    const n = { ...c }
    // Un second clic sur le même état retire le choix
    const retirer = ids.every((id) => n[id]?.etat === etat)
    for (const id of ids) { if (retirer) delete n[id]; else n[id] = { etat, montant: etat === 'partielle' ? n[id]?.montant ?? null : undefined } }
    return n
  })

  const m = useMutation({
    mutationFn: async () => (await api.post('/factures/trier', { mode_paiement: mode, lignes: choisies.map(([k, c]) => ({ id: parId.get(k)!.id, kind: parId.get(k)!.kind, etat: c.etat, ...(c.etat === 'partielle' ? { montant: c.montant } : {}) })) })).data as { faites: { id: number; kind: Ligne['kind']; facture_id: number }[]; refusees: { id: number; message: string }[] },
    onSuccess: (r) => {
      setChoix((c) => { const n = { ...c }; for (const f of r.faites) delete n[cle(f)]; return n })
      setRefus(r.refusees.map((x) => x.message))
      setDernier(r.faites.length ? { factures: r.faites.map((f) => f.facture_id), n: r.faites.length } : null)
      rafraichir()
      toast.push({ title: `${pluriel(r.faites.length, 'vente')} ${r.faites.length > 1 ? 'enregistrées' : 'enregistrée'}`, tone: r.refusees.length ? 'warning' : 'success' })
    },
    onError: (e) => toast.push(toastErreur("Le tri n'a pas pu être enregistré", e)),
  })
  const defaire = useMutation({
    mutationFn: async () => (await api.post('/factures/trier/defaire', { factures: dernier!.factures })).data as { defaites: number },
    onSuccess: (r) => { setDernier(null); rafraichir(); toast.push({ title: `${pluriel(r.defaites, 'vente')} à trier de nouveau`, tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("Le tri n'a pas pu être défait", e)),
  })

  const total = q.data?.total ?? 0
  return (
    <div className="space-y-4 pb-28">
      <div>
        <Link to="/factures" className="inline-flex items-center gap-1 text-sm text-gray-600 dark:text-gray-300 hover:underline"><ArrowLeft size={14} /> Factures</Link>
        <h1 className="mt-1 text-lg font-bold text-gray-900 dark:text-gray-100">Ventes sans facture</h1>
        <p className="text-sm text-gray-600 dark:text-gray-300">{q.isLoading ? 'Chargement' : `${pluriel(total, 'vente')}${q.data?.visas ? ` dont ${pluriel(q.data.visas, 'visa')}` : ''}, ${money(q.data?.montant ?? 0)}. `}{total > 0 && 'Dites lesquelles sont payées : la facture et le paiement prennent la date de la vente.'}</p>
      </div>

      {dernier && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-sm text-emerald-900 dark:text-emerald-100">
          <CheckCircle2 size={16} /><span className="flex-1">{pluriel(dernier.n, 'vente')} {dernier.n > 1 ? 'enregistrées' : 'enregistrée'}.</span>
          <button type="button" disabled={defaire.isPending} onClick={() => defaire.mutate()} className="inline-flex items-center gap-1 font-semibold hover:underline min-h-9 sm:min-h-0">{defaire.isPending ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />} Défaire</button>
        </div>
      )}
      {refus.length > 0 && <ul role="alert" className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-red-800 dark:text-red-200">{refus.map((x, i) => <li key={i}>{x}</li>)}</ul>}

      {q.isError ? <LoadError what="les ventes" erreur={q.error} onRetry={() => q.refetch()} /> : q.isLoading ? <div className={carte}><SkeletonListe rows={8} /></div> : total === 0 ? (
        <div className={cx(carte, 'p-10 text-center')}><CheckCircle2 size={28} className="mx-auto mb-2 text-emerald-600" /><p className="text-sm font-medium text-gray-700 dark:text-gray-200">Toutes vos ventes confirmées ont une facture.</p></div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <Recherche value={recherche} onChange={setRecherche} placeholder="Client, voyageur ou référence" />
            <div className={cx(rangee, 'sm:ml-auto !pb-0')} role="group" aria-label="Afficher">
              {([['toutes', 'Toutes'], ['indication', 'Avec une indication'], ['reste', 'Pas encore triées']] as const).map(([v, l]) => <button key={v} type="button" className={chip(vue === v)} aria-pressed={vue === v} onClick={() => setVue(v)}>{l} <span className="tabular-nums opacity-80">{v === 'toutes' ? total : v === 'indication' ? toutes.filter((x) => x.indication).length : total - choisies.length}</span></button>)}
            </div>
          </div>
          {groupes.length === 0 && <p className={cx(carte, 'p-8 text-center text-sm text-gray-600 dark:text-gray-300')}>Aucune vente ne correspond.</p>}
          {groupes.map((g) => {
            const ids = g.lignes.map(cle)
            const ferme = !!fermes[g.client.id]
            const faits = ids.filter((id) => choix[id]).length
            return (
              <section key={g.client.id} className={cx(carte, 'overflow-hidden')} aria-label={g.client.nom}>
                <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 bg-black/[0.02] dark:bg-white/[0.03]">
                  <button type="button" aria-expanded={!ferme} onClick={() => setFermes((f) => ({ ...f, [g.client.id]: !ferme }))} className="min-w-0 flex-1 basis-48 flex items-center gap-2 text-left">
                    <ChevronDown size={17} className={cx('shrink-0 text-gray-500 transition-transform', ferme && '-rotate-90')} />
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{g.client.nom}</span><span className="text-xs text-gray-500 dark:text-gray-400">{pluriel(ids.length, 'vente')}, {money(g.lignes.reduce((s, l) => s + l.montant, 0))}{faits > 0 ? `, ${faits} ${faits > 1 ? 'triées' : 'triée'}` : ''}</span></span>
                  </button>
                  {isAdmin && ids.length > 1 && <span className="flex gap-1.5"><Button size="small" variant="outlined" onClick={() => mettre(ids, 'payee')}>Tout payé</Button><Button size="small" variant="outlined" onClick={() => mettre(ids, 'due')}>Tout dû</Button></span>}
                </header>
                {!ferme && (
                  <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {g.lignes.map((l) => {
                      const c = choix[cle(l)]
                      const faux = c?.etat === 'partielle' && !!c.montant && c.montant >= l.montant
                      return (
                        <li key={cle(l)} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
                          <div className="min-w-0 flex-1 basis-56">
                            <div className="text-sm text-gray-900 dark:text-gray-100"><span className="font-medium">{l.voyageur && norm(l.voyageur) !== norm(g.client.nom) ? l.voyageur : l.type}</span>{l.detail ? <span className="text-gray-500 dark:text-gray-400">, {l.detail}</span> : null}</div>
                            <div className="text-xs text-gray-500 dark:text-gray-400"><Link to={l.kind === 'visa' ? `/visas/${l.id}` : `/reservations/${l.id}`} className="hover:underline">{l.reference}</Link>, {jour(l.date)}</div>
                            {l.indication && <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]"><LogoExcel size={14} /> Fichier : {l.indication}</div>}
                          </div>
                          <div className="text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100 whitespace-nowrap">{money(l.montant)}</div>
                          {isAdmin && (
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="inline-flex rounded-lg border border-black/10 dark:border-white/15 overflow-hidden" role="group" aria-label={`Paiement de ${l.reference}`}>
                                {ETATS.map((e) => <button key={e.v} type="button" aria-pressed={c?.etat === e.v} onClick={() => mettre([cle(l)], e.v)} className={cx('px-2.5 py-1.5 text-xs font-semibold border-r last:border-r-0 border-black/10 dark:border-white/15', c?.etat === e.v ? ACTIF[e.v] : 'text-gray-700 dark:text-gray-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]')}>{e.l}</button>)}
                              </div>
                              {c?.etat === 'partielle' && <span className="inline-flex flex-col"><Montant autoFocus aria-label="Montant déjà payé" placeholder="Déjà payé" value={c.montant ?? null} onChange={(n) => setChoix((x) => ({ ...x, [cle(l)]: { etat: 'partielle', montant: n } }))} className="!w-32" aria-invalid={faux} />{faux && <span role="alert" className="text-xs text-red-600 dark:text-red-400">Moins que {money(l.montant)}</span>}</span>}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
        </>
      )}

      {isAdmin && choisies.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 dark:border-white/10 bg-white/95 dark:bg-panel/95 backdrop-blur px-4 py-3">
          <div className="mx-auto max-w-5xl flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="text-sm text-gray-800 dark:text-gray-100"><strong>{pluriel(choisies.length, 'vente')}</strong> : <span className="text-emerald-700 dark:text-emerald-300 tabular-nums">{money(somme.paye)} payés</span>, <span className="text-red-600 dark:text-red-400 tabular-nums">{money(somme.du)} dus</span></div>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              {somme.paye > 0 && (
                <TextField select size="small" label="Payées en" value={mode} onChange={(e) => setMode(e.target.value)} sx={{ minWidth: 190 }}>
                  {MODES_SANS_AVOIR.map((x) => <MenuItem key={x.value} value={x.value}><span className="inline-flex items-center gap-2">{x.logo}{x.label}</span></MenuItem>)}
                </TextField>
              )}
              <Button sx={{ minHeight: 40 }} onClick={() => setChoix({})}>Effacer</Button>
              <Button variant="contained" disabled={incomplete || m.isPending} onClick={() => setConfirme(true)} sx={{ minHeight: 40, px: 2.5 }}
                startIcon={m.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}>Enregistrer</Button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog open={confirme} tone="primary" title="Enregistrer ce tri ?" confirmLabel="Enregistrer"
        message={`${pluriel(choisies.length, 'facture')} à créer.${somme.paye > 0 ? ` ${money(somme.paye)} seront notés payés (${modeLabel(mode)}), à la date de chaque vente.` : ''}${somme.du > 0 ? ` ${money(somme.du)} s'ajoutent à votre reste à encaisser.` : ''}`}
        onCancel={() => setConfirme(false)} onConfirm={() => { setConfirme(false); m.mutate() }} />
    </div>
  )
}
