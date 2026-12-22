// src/features/cotations/PhotosJour.tsx
// Photos d'un jour du programme (« Jour 1, Gorée » et quelques images de Gorée). Elles sont
// rangées hors du dossier public : l'aperçu passe par l'API, avec la session de l'agent.
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import { ImagePlus, X } from '../../ui/icons'
import { api } from '../../lib/axios'
import { useToast } from '../../ui/Toasts'
import { toastErreur } from '../../lib/erreurs'

export const MAX_PHOTOS_JOUR = 4

/** Vignette d'une photo de programme (chargée avec la session). */
export function VignetteProgramme({ nom, alt, className }: { nom: string; alt: string; className?: string }) {
  const q = useQuery({
    queryKey: ['programme-photo', nom],
    queryFn: async () => (await api.get<Blob>(`/programme-photos/${nom}`, { params: { vignette: 1 }, responseType: 'blob' })).data,
    staleTime: Infinity,
    retry: false,
  })
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!q.data) { setUrl(null); return }
    const u = URL.createObjectURL(q.data)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [q.data])

  return (
    <span className={`flex items-center justify-center overflow-hidden rounded-[10px] bg-[#F3F6FB] dark:bg-[#151f35] ${className ?? 'h-16 w-24'}`}>
      {url ? <img src={url} alt={alt} className="h-full w-full object-cover" />
        : q.isError ? <span className="px-1 text-center text-[11px] text-gray-500">Photo introuvable</span>
          : <CircularProgress size={16} />}
    </span>
  )
}

/** Photos d'un jour : vignettes, retrait, ajout (plusieurs à la fois). */
export function PhotosJour({ jour, photos, onChange }: { jour: number; photos: string[]; onChange: (p: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const [envoi, setEnvoi] = useState(0)
  const place = MAX_PHOTOS_JOUR - photos.length

  const ajouter = async (fichiers: File[]) => {
    const pris = fichiers.slice(0, place)
    if (fichiers.length > place) {
      toast.push({ title: `${MAX_PHOTOS_JOUR} photos au plus par jour : ${pris.length === 0 ? 'aucune ajoutée' : `les ${pris.length} premières sont ajoutées`}.`, tone: 'warning' })
    }
    const noms: string[] = []
    setEnvoi(pris.length)
    for (const f of pris) {
      try {
        const corps = new FormData()
        corps.append('photo', f)
        const { data } = await api.post<{ nom: string }>('/programme-photos', corps, { headers: { 'Content-Type': 'multipart/form-data' } })
        noms.push(data.nom)
      } catch (e) {
        toast.push(toastErreur(`La photo « ${f.name} » n'a pas été ajoutée`, e))
      }
      setEnvoi((n) => n - 1)
    }
    if (noms.length) onChange([...photos, ...noms])
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {photos.map((nom, k) => (
        <span key={nom} className="relative">
          <VignetteProgramme nom={nom} alt={`Photo ${k + 1} du jour ${jour}`} />
          <IconButton size="small" aria-label={`Retirer la photo ${k + 1} du jour ${jour}`} onClick={() => onChange(photos.filter((p) => p !== nom))}
            sx={{ position: 'absolute', top: 2, right: 2, p: '2px', bgcolor: 'rgba(255,255,255,.9)', '&:hover': { bgcolor: '#fff', color: 'error.main' } }}>
            <X size={14} />
          </IconButton>
        </span>
      ))}
      {Array.from({ length: envoi }, (_, k) => (
        <span key={`envoi-${k}`} className="flex h-16 w-24 items-center justify-center rounded-[10px] bg-[#F3F6FB] dark:bg-[#151f35]"><CircularProgress size={16} /></span>
      ))}
      {place > 0 && (
        <Button size="small" disabled={envoi > 0} onClick={() => input.current?.click()} startIcon={<ImagePlus size={17} />}>
          {photos.length ? 'Ajouter' : 'Ajouter des photos'}
        </Button>
      )}
      <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={`Photos du jour ${jour}`}
        onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) void ajouter(f) }} />
    </div>
  )
}
