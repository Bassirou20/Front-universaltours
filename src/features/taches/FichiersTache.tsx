// src/features/taches/FichiersTache.tsx
// Fichiers joints à une tâche : choisis dans le formulaire (envoyés après l'enregistrement,
// un par un), puis listés sous la tâche ; un clic les télécharge sous leur nom.
import React, { useRef, useState } from 'react'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { api } from '../../lib/axios'
import { toastErreur } from '../../lib/erreurs'
import { cx } from '../../lib/helpers'
import { FileText, Image, Paperclip, X } from '../../ui/icons'
import { useToast } from '../../ui/Toasts'
import { downloadBlob } from '../visas/visaShared'
import { FICHIERS_ACCEPTES, FICHIERS_MAX, refusFichier, type FichierTache } from './tacheShared'

/** « 850 Ko », « 2,4 Mo » */
export function tailleFichier(octets: number) {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`
  return `${(octets / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
}

const estImage = (nom: string, type?: string | null) => (type ?? '').startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(nom)

/** Télécharge un fichier joint sous son vrai nom. */
export function useOuvrirFichier() {
  const toast = useToast()
  const [enCours, setEnCours] = useState<number | null>(null)
  const ouvrir = async (tacheId: number, f: FichierTache) => {
    setEnCours(f.id)
    try {
      const { data } = await api.get(`/taches/${tacheId}/fichiers/${f.id}`, { responseType: 'blob' })
      downloadBlob(data, f.nom)
    } catch (e) {
      toast.push(toastErreur(`« ${f.nom} » n'a pas pu être téléchargé`, e))
    } finally {
      setEnCours(null)
    }
  }
  return { ouvrir, enCours }
}

/** Sous une tâche : les fichiers joints, chacun téléchargeable. */
export function ListeFichiers({ tacheId, fichiers, compacte }: { tacheId: number; fichiers: FichierTache[]; compacte?: boolean }) {
  const { ouvrir, enCours } = useOuvrirFichier()
  if (!fichiers.length) return null
  if (compacte) {
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-gray-500 dark:text-gray-400">
        <Paperclip size={13} aria-hidden /> {fichiers.length} fichier{fichiers.length > 1 ? 's' : ''}
      </span>
    )
  }
  return (
    <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Fichiers joints">
      {fichiers.map((f) => {
        const Icone = estImage(f.nom, f.type) ? Image : FileText
        return (
          <li key={f.id} className="min-w-0 max-w-full">
            <button type="button" onClick={() => ouvrir(tacheId, f)} disabled={enCours === f.id} title={`Télécharger ${f.nom}`}
              className={cx('inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-lg border border-[#052468]/[0.12] px-2 py-1 text-xs font-medium text-[var(--ut-navy)]',
                'hover:bg-[#052468]/[0.04] dark:border-white/[0.14] dark:text-[var(--ut-bleu)] dark:hover:bg-white/[0.06]', enCours === f.id && 'opacity-60')}>
              <Icone size={14} aria-hidden className="shrink-0" />
              <span className="truncate">{f.nom}</span>
              <span className="shrink-0 font-normal text-gray-500 dark:text-gray-400">{tailleFichier(f.taille)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Dans le formulaire : les fichiers gardés, ceux à ajouter, et le bouton pour en choisir. */
export function ChoixFichiers({ existants, nouveaux, onRetirerExistant, onNouveaux, onRetirerNouveau }: {
  existants: FichierTache[]
  nouveaux: File[]
  onRetirerExistant: (id: number) => void
  onNouveaux: (files: File[]) => void
  onRetirerNouveau: (index: number) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [erreur, setErreur] = useState('')
  const total = existants.length + nouveaux.length
  const ajouter = (liste: FileList | null) => {
    const choisis = Array.from(liste ?? [])
    if (!choisis.length) return
    const refus = choisis.map(refusFichier).filter(Boolean) as string[]
    const bons = choisis.filter((f) => !refusFichier(f))
    const place = Math.max(0, FICHIERS_MAX - total)
    if (bons.length > place) refus.push(`Une tâche garde au plus ${FICHIERS_MAX} fichiers : ${bons.length - place} n'ont pas été ajoutés.`)
    setErreur(refus.join(' '))
    if (place > 0 && bons.length) onNouveaux(bons.slice(0, place))
  }
  const ligne = (nom: string, taille: number, type: string | null | undefined, retirer: () => void, cle: string) => {
    const Icone = estImage(nom, type) ? Image : FileText
    return (
      <li key={cle} className="flex min-h-10 items-center gap-2 rounded-lg border border-[#052468]/[0.1] py-1 pl-2.5 pr-1 dark:border-white/[0.12]">
        <Icone size={16} aria-hidden className="shrink-0 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />
        <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-gray-100">{nom}</span>
        <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{tailleFichier(taille)}</span>
        <IconButton size="small" onClick={() => { setErreur(''); retirer() }} aria-label={`Retirer ${nom}`}><X size={16} /></IconButton>
      </li>
    )
  }

  return (
    <fieldset className="min-w-0">
      <legend className="label">Fichiers joints (facultatif)</legend>
      {total > 0 && (
        <ul className="mb-2 space-y-1.5">
          {existants.map((f) => ligne(f.nom, f.taille, f.type, () => onRetirerExistant(f.id), `e${f.id}`))}
          {nouveaux.map((f, i) => ligne(f.name, f.size, f.type, () => onRetirerNouveau(i), `n${i}-${f.name}`))}
        </ul>
      )}
      <input ref={ref} type="file" multiple accept={FICHIERS_ACCEPTES} className="hidden" aria-label="Choisir des fichiers à joindre"
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => { ajouter(e.target.files); e.target.value = '' }} />
      <Button variant="outlined" size="small" startIcon={<Paperclip size={16} />} onClick={() => ref.current?.click()} disabled={total >= FICHIERS_MAX} sx={{ minHeight: 36 }}>
        Joindre un fichier
      </Button>
      <p className={cx('mx-0.5 mt-1 text-[13px]', erreur ? 'text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400')}>
        {erreur || `PDF, photo, Word ou Excel, 10 Mo au plus par fichier (${FICHIERS_MAX} au plus).`}
      </p>
    </fieldset>
  )
}
