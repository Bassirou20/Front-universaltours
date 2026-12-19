// src/features/clients/Doublons.tsx — fiches semblables : fusionner, ou dire que ce sont deux personnes
import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import { CheckCircle2 } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { LoadError } from '../../ui/LoadError'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { type ClientLite } from '../visas/visaShared'
import { ClientPicker, type ClientSel } from '../visas/ClientPicker'
import { pluriel } from '../voyages/voyageShared'
import { RAISON, useRafraichirClients, type GroupeDoublons } from './clientShared'
import { toastErreur } from '../../lib/erreurs'

export const useDoublons = (actif: boolean) => useQuery({
  queryKey: ['clients', 'doublons'],
  queryFn: async () => (await api.get('/clients/doublons')).data as GroupeDoublons[],
  enabled: actif, staleTime: 60_000,
})

type Fiche = { id: number; nom: string; telephone: string | null; email: string | null; dossiers?: number }

/** « Awa DIOP » et « Diop awa » : même clé. */
const cleNom = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ')

/**
 * Choix de la fiche gardée et de celles qui la rejoignent.
 * `prudent` : seules les fiches au même nom sont cochées d'avance (un numéro peut être celui d'une famille).
 */
function Fusion({ fiches, prudent, onFait, autres }: { fiches: Fiche[]; prudent?: boolean; onFait: () => void; autres?: React.ReactNode }) {
  const toast = useToast()
  const rafraichir = useRafraichirClients()
  const depart = [...fiches].sort((a, b) => (b.dossiers ?? 0) - (a.dossiers ?? 0))[0]
  const [garde, setGarde] = useState(depart.id)
  const proposees = (g: number) => { const n = cleNom(fiches.find((f) => f.id === g)?.nom ?? ''); return fiches.filter((f) => !prudent || cleNom(f.nom) === n).map((f) => f.id) }
  const [sel, setSel] = useState<number[]>(() => proposees(depart.id))
  const [confirme, setConfirme] = useState(false)
  const aFusionner = fiches.filter((f) => f.id !== garde && sel.includes(f.id))
  const gardee = fiches.find((f) => f.id === garde) ?? depart
  const m = useMutation({
    mutationFn: async () => { for (const f of aFusionner) await api.post(`/clients/${garde}/fusionner`, { absorber: f.id }) },
    onSuccess: () => { toast.push({ title: 'Fiches fusionnées', tone: 'success' }); onFait() },
    onError: (e) => toast.push(toastErreur("Les fiches n'ont pas pu être fusionnées", e)),
    onSettled: () => rafraichir(),
  })
  return (
    <div>
      <ul className="space-y-1.5">
        {fiches.map((f) => {
          const on = f.id === garde
          return (
            <li key={f.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2', on ? 'border-[#265EF2]/70 bg-[#265EF2]/[0.06]' : 'border-black/[0.07] dark:border-white/[0.1]')}>
              <div className="min-w-0 flex-1 basis-40">
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100 break-words">{f.nom}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400">{[f.telephone, f.email, f.dossiers !== undefined ? (f.dossiers ? pluriel(f.dossiers, 'dossier') : 'aucun dossier') : null].filter(Boolean).join(', ') || 'Aucune coordonnée'}</div>
              </div>
              <FormControlLabel label="Garder" sx={{ mr: 0, '& .MuiFormControlLabel-label': { fontSize: 13, fontWeight: 600 } }}
                control={<Radio size="small" checked={on} onChange={() => { setGarde(f.id); setSel(proposees(f.id)) }} slotProps={{ input: { 'aria-label': `Garder la fiche de ${f.nom}` } }} />} />
              <FormControlLabel label="Fusionner" className={cx(on && 'invisible')} sx={{ mr: 0, '& .MuiFormControlLabel-label': { fontSize: 13, fontWeight: 600 } }}
                control={<Checkbox size="small" checked={!on && sel.includes(f.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, f.id] : s.filter((x) => x !== f.id)))} slotProps={{ input: { 'aria-label': `Fusionner ${f.nom}` } }} />} />
            </li>
          )
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        {autres}
        <Button variant="contained" disabled={!aFusionner.length || m.isPending} onClick={() => setConfirme(true)}
          startIcon={m.isPending ? <CircularProgress size={14} color="inherit" /> : undefined}>Fusionner</Button>
      </div>
      <ConfirmDialog open={confirme} tone="primary" title="Fusionner ces fiches ?" confirmLabel="Fusionner"
        message={`Les réservations, visas, voyages, cotations et avoirs de ${aFusionner.map((f) => f.nom).join(', ')} passeront sur la fiche de ${gardee.nom}, qui gardera ses coordonnées et prendra celles qui lui manquent. Cette opération ne s'annule pas.`}
        onCancel={() => setConfirme(false)} onConfirm={() => { setConfirme(false); m.mutate() }} />
    </div>
  )
}

export function DoublonsListe() {
  const q = useDoublons(true)
  const toast = useToast()
  const rafraichir = useRafraichirClients()
  const ignorer = useMutation({
    mutationFn: (cle: string) => api.post('/clients/doublons/ignorer', { cle }),
    onSuccess: () => rafraichir(),
    onError: (e) => toast.push(toastErreur("Votre choix n'a pas pu être enregistré", e)),
  })
  if (q.isError) return <LoadError what="les fiches semblables" erreur={q.error} onRetry={() => q.refetch()} />
  if (q.isLoading) return <p className="py-8 text-center text-sm text-gray-500">Chargement…</p>
  if (!q.data?.length) return <p className="py-10 text-center text-sm text-gray-600 dark:text-gray-300"><CheckCircle2 size={22} className="mx-auto mb-2 text-emerald-600" />Aucune fiche en double.</p>
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-300">Rien n'est fusionné sans vous : un même numéro peut être celui d'une famille.</p>
      {q.data.map((g) => (
        <section key={g.cle} aria-label={RAISON[g.raison]}>
          <h3 className="mb-2 text-[14px] font-bold text-[var(--ut-navy)] dark:text-white">{RAISON[g.raison]}</h3>
          <Fusion key={g.clients.map((c) => c.id).join()} fiches={g.clients} onFait={() => {}}
            prudent={g.raison === 'telephone'}
            autres={<Button variant="outlined" disabled={ignorer.isPending} onClick={() => ignorer.mutate(g.cle)}>Ce sont des personnes différentes</Button>} />
        </section>
      ))}
    </div>
  )
}

/** Depuis une fiche : choisir l'autre fiche du même client. */
export function FusionDepuis({ client, onFait, onCancel }: { client: ClientLite & { dossiers?: number }; onFait: () => void; onCancel: () => void }) {
  const [autre, setAutre] = useState<ClientSel | null>(null)
  const moi: Fiche = { id: client.id, nom: [client.prenom, client.nom].filter(Boolean).join(' '), telephone: client.telephone ?? null, email: client.email ?? null, dossiers: client.dossiers }
  const meme = autre?.id === client.id
  return (
    <div className="space-y-3">
      <ClientPicker label="L'autre fiche du même client" sansCreation autoFocus value={autre} newClient={null} onSelect={setAutre} onNewClient={() => {}} />
      {meme && <p role="alert" className="text-sm text-red-600 dark:text-red-400">C'est la même fiche : choisissez l'autre.</p>}
      {autre && !meme
        ? <Fusion key={autre.id} fiches={[moi, { id: autre.id, nom: autre.label, telephone: autre.telephone ?? null, email: null }]} onFait={onFait} autres={<Button variant="outlined" onClick={onCancel}>Annuler</Button>} />
        : <div className="flex justify-end"><Button variant="outlined" onClick={onCancel}>Annuler</Button></div>}
    </div>
  )
}
