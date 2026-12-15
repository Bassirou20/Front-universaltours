// src/features/cotations/PhotoProposition.tsx
// Photo ou affiche du voyage, en tête de la proposition PDF. Elle est rangée hors du
// dossier public : l'aperçu passe par l'API, avec la session de l'agent.
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { ImagePlus, Trash2 } from '../../ui/icons'
import { api } from '../../lib/axios'

export function PhotoProposition({ id, aPhoto, version, enCours, onChoisir, onRetirer }: {
  id?: number
  aPhoto: boolean
  /** Change à chaque nouvelle photo, pour recharger l'aperçu */
  version: number
  enCours: boolean
  onChoisir: (f: File) => void
  onRetirer: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const q = useQuery({
    queryKey: ['cotation-photo', id, version],
    queryFn: async () => (await api.get<Blob>(`/cotations/${id}/photo`, { responseType: 'blob' })).data,
    enabled: !!id && aPhoto,
    staleTime: Infinity,
  })
  useEffect(() => {
    if (!q.data || !aPhoto) { setUrl(null); return }
    const u = URL.createObjectURL(q.data)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [q.data, aPhoto])

  return (
    <div className="sm:col-span-2">
      <span className="label">Photo ou affiche</span>
      <div className="flex flex-wrap items-center gap-3">
        {aPhoto && (
          <div className="flex h-24 w-40 items-center justify-center overflow-hidden rounded-[10px] bg-[#F3F6FB] dark:bg-[#151f35]">
            {url ? <img src={url} alt="Photo de la proposition" className="h-full w-full object-cover" /> : <CircularProgress size={20} />}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outlined" disabled={enCours} onClick={() => input.current?.click()}
            startIcon={enCours ? <CircularProgress size={16} color="inherit" /> : <ImagePlus size={18} />}>
            {aPhoto ? 'Changer' : 'Ajouter une photo'}
          </Button>
          {aPhoto && <Button color="error" disabled={enCours} onClick={onRetirer} startIcon={<Trash2 size={18} />}>Retirer</Button>}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onChoisir(f) }} />
      </div>
      <p className="mt-1 text-[0.8rem] text-gray-500 dark:text-gray-400">En tête de la proposition PDF. JPG, PNG ou WebP, 8 Mo au plus.</p>
    </div>
  )
}
