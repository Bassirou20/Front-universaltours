// src/features/voyages/affiches.tsx
// Affiches créées par l'agence : envoi, aperçus, gestion depuis la fiche du voyage.
import React, { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { CalendarDays, Download, Image as ImageIcon, ImagePlus, Trash2 } from '../../ui/icons'
import { ChampListe, PiedFenetre } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { downloadBlob } from '../visas/visaShared'
import { SectionFiche } from '../../ui/Fiche'
import { dateFr, useRafraichir, type Affiche, type Voyage } from './voyageShared'
import { toastErreur, toastTropLourd } from '../../lib/erreurs'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX = 10

/** Fichier d'une affiche (privé : lu avec la session). */
export function useAffiche(id: number | null | undefined, apercu = false) {
  return useQuery({
    queryKey: ['affiche', id, apercu],
    queryFn: async () => (await api.get(`/affiches/${id}/fichier`, { params: apercu ? { apercu: 1 } : {}, responseType: 'blob' })).data as Blob,
    enabled: !!id, staleTime: Infinity, retry: 1,
  })
}

export function AfficheImage({ id, apercu = true, alt, className }: { id: number; apercu?: boolean; alt: string; className?: string }) {
  const q = useAffiche(id, apercu)
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!q.data) return
    const u = URL.createObjectURL(q.data)
    setSrc(u)
    return () => URL.revokeObjectURL(u)
  }, [q.data])
  if (q.isError) return <span className={cx('flex items-center justify-center bg-black/[0.05] dark:bg-white/[0.06] text-gray-500', className)} role="img" aria-label="Affiche illisible"><ImageIcon size={20} /></span>
  return src ? <img src={src} alt={alt} className={className} draggable={false} /> : <span className={cx('block bg-black/[0.06] dark:bg-white/[0.07] animate-pulse', className)} />
}

export const nomFichier = (v: { nom: string }) => `${v.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'affiche'}.jpg`

/** Envoi d'une ou plusieurs affiches, l'une après l'autre. */
export function useAjouterAffiches(voyageId: number, departId?: number | null) {
  const toast = useToast()
  const rafraichir = useRafraichir()
  return useMutation({
    mutationFn: async (fichiers: File[]) => {
      const faites: Affiche[] = []
      for (const f of fichiers) {
        if (!TYPES.includes(f.type)) { toast.push({ title: "Ce fichier n'est pas une photo acceptée", description: `« ${f.name} » : choisissez une image JPG, PNG ou WebP.`, tone: 'warning' }); continue }
        if (f.size > 15 * 1024 * 1024) { toast.push(toastTropLourd(f, 15)); continue }
        const fd = new FormData()
        fd.append('fichier', f)
        if (departId) fd.append('depart_id', String(departId))
        try { faites.push((await api.post(`/voyages/${voyageId}/affiches`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data as Affiche) }
        catch (e) { toast.push(toastErreur(`${f.name} n'a pas pu être envoyée`, e)) }
      }
      return faites
    },
    onSuccess: (f) => { rafraichir(); if (f.length) toast.push({ title: f.length > 1 ? `${f.length} affiches ajoutées` : 'Affiche ajoutée', tone: 'success' }) },
  })
}

/** Bouton d'envoi, qui accepte aussi le glisser-déposer. */
export function AjouterAffiche({ onFichiers, pending, className, children }: { onFichiers: (f: File[]) => void; pending: boolean; className?: string; children?: React.ReactNode }) {
  const ref = useRef<HTMLInputElement>(null)
  const [survol, setSurvol] = useState(false)
  return (
    <>
      <input ref={ref} type="file" accept={TYPES.join(',')} multiple className="hidden" aria-label="Choisir une affiche" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFichiers(f) }} />
      <button type="button" disabled={pending} onClick={() => ref.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setSurvol(true) }} onDragLeave={() => setSurvol(false)}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); const f = [...e.dataTransfer.files]; if (f.length && !pending) onFichiers(f) }}
        className={cx('flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-xs font-semibold transition-colors disabled:opacity-60',
          survol ? 'border-[#265EF2] bg-[#265EF2]/10 text-[#265EF2] dark:border-[#7D9CF7] dark:text-[var(--ut-bleu)]' : 'border-[#052468]/25 text-[var(--ut-navy)] hover:bg-[#052468]/[0.04] dark:border-white/20 dark:text-[var(--ut-bleu)] dark:hover:bg-white/[0.05]', className)}>
        {pending ? <CircularProgress size={20} color="inherit" /> : <ImagePlus size={20} />}{children ?? (pending ? 'Envoi…' : 'Ajouter')}
      </button>
    </>
  )
}

/** Section « Affiches » de la fiche du voyage. */
export function AffichesSection({ voyage }: { voyage: Voyage }) {
  const toast = useToast()
  const rafraichir = useRafraichir()
  const ajout = useAjouterAffiches(voyage.id)
  const [ouverte, setOuverte] = useState<number | null>(null)
  const [supprimer, setSupprimer] = useState<Affiche | null>(null)
  const affiches = voyage.affiches ?? []
  const a = affiches.find((x) => x.id === ouverte) ?? null
  const entiere = useAffiche(a?.id)
  const departs = (voyage.departs ?? []).filter((d) => d.statut !== 'annule')
  const m = useMutation({
    mutationFn: async (x: { id: number; depart_id?: number | null; supprimer?: boolean }) => (x.supprimer ? api.delete(`/affiches/${x.id}`) : api.patch(`/affiches/${x.id}`, { depart_id: x.depart_id ?? null })),
    onSuccess: (_, x) => { rafraichir(); if (x.supprimer) { setOuverte(null); toast.push({ title: 'Affiche supprimée', tone: 'success' }) } },
    onError: (e) => toast.push(toastErreur("Les photos du voyage n'ont pas pu être modifiées", e)),
  })
  const pour = (x: Affiche) => { const d = departs.find((y) => y.id === x.depart_id); return d ? dateFr(d.date_depart, false) : 'Toutes les dates' }

  return (
    <SectionFiche titre={`Affiches${affiches.length ? ` (${affiches.length})` : ''}`} Icone={ImageIcon}>
      {affiches.length === 0 && <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">Ajoutez vos affiches : elles seront proposées dans l'annonce.</p>}
      <ul className="grid grid-cols-3 gap-2">
        {affiches.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => setOuverte(x.id)} className="block w-full text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-bleu)]" aria-label={`Voir l'affiche ${x.nom}`}>
              <AfficheImage id={x.id} alt="" className="w-full aspect-[4/5] object-cover rounded-xl border border-black/[0.06] dark:border-white/[0.1]" />
              <span className="mt-1 block truncate text-[13px] text-gray-600 dark:text-gray-300">{pour(x)}</span>
            </button>
          </li>
        ))}
        {affiches.length < MAX && <li><AjouterAffiche pending={ajout.isPending} onFichiers={(f) => ajout.mutate(f.slice(0, MAX - affiches.length))} className="w-full aspect-[4/5]" /></li>}
      </ul>

      <Modal open={!!a} onClose={() => setOuverte(null)} title={a?.nom ?? 'Affiche'} widthClass="max-w-lg" guardUnsaved={false}>
        {a && (
          <div>
            <div className="space-y-4">
              <AfficheImage id={a.id} apercu={false} alt={`Affiche ${a.nom}`} className="mx-auto max-h-[60vh] min-h-[200px] w-auto max-w-full rounded-xl object-contain" />
              <ChampListe label="Cette affiche annonce" Icone={CalendarDays} disabled={m.isPending} vide="Toutes les dates du voyage"
                value={departs.some((d) => d.id === a.depart_id) ? String(a.depart_id ?? '') : ''}
                onChange={(v) => m.mutate({ id: a.id, depart_id: Number(v) || null })}
                options={departs.map((d) => ({ value: String(d.id), label: `Le départ du ${dateFr(d.date_depart)}` }))} />
            </div>
            <PiedFenetre>
              <Button color="error" startIcon={<Trash2 size={18} />} onClick={() => setSupprimer(a)} sx={{ minHeight: 40, mr: 'auto' }}>Supprimer</Button>
              <Button variant="contained" startIcon={<Download size={18} />} disabled={!entiere.data} onClick={() => entiere.data && downloadBlob(entiere.data, nomFichier(voyage))} sx={{ minHeight: 40, px: 2.5 }}>Télécharger</Button>
            </PiedFenetre>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!supprimer} title="Supprimer cette affiche ?" message="Elle ne sera plus proposée dans les annonces. Celles déjà envoyées ne changent pas." onCancel={() => setSupprimer(null)} onConfirm={() => { const x = supprimer!; setSupprimer(null); m.mutate({ id: x.id, supprimer: true }) }} />
    </SectionFiche>
  )
}
