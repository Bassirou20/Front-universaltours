// src/features/profile/PhotoProfil.tsx
// Photo de profil de la personne connectée : choisir, remplacer, retirer.
// La photo est recadrée en carré (au centre) et réduite à 512 px avant l'envoi :
// l'envoi reste rapide même depuis un téléphone, et le serveur ne garde qu'un petit fichier.
import React, { useRef, useState } from 'react'
import Avatar from '@mui/material/Avatar'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { Camera, ImagePlus, Trash2 } from '../../ui/icons'
import { api } from '../../lib/axios'
import { useAuth } from '../../store/auth'
import { useToast } from '../../ui/Toasts'
import { toastErreur } from '../../lib/erreurs'

const FORMATS = 'image/jpeg,image/png,image/webp'
const MAX_OCTETS = 15 * 1024 * 1024
const COTE = 512

/** Problème repéré avant l'envoi (format, poids, image illisible) : message déjà rédigé. */
class ErreurPhoto extends Error {}

/** Recadre au centre en carré, réduit à 512 px, fond blanc sous la transparence, JPEG. */
async function preparerPhoto(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw new ErreurPhoto('Formats acceptés : JPG, PNG ou WebP.')
  if (f.size > MAX_OCTETS) throw new ErreurPhoto('Cette photo est trop lourde : 15 Mo au plus.')
  const url = URL.createObjectURL(f)
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => ko(new ErreurPhoto("Cette image ne s'ouvre pas. Essayez une autre photo."))
      i.src = url
    })
    const cote = Math.min(img.naturalWidth, img.naturalHeight)
    const taille = Math.min(COTE, cote)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = taille
    const ctx = canvas.getContext('2d')
    if (!ctx) return f
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, taille, taille)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (img.naturalWidth - cote) / 2, (img.naturalHeight - cote) / 2, cote, cote, 0, 0, taille, taille)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.88))
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : f
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * En-tête de « Mon profil » : la photo (ou les initiales) avec un bouton appareil photo,
 * le texte passé en enfant, puis « Changer la photo » et « Retirer ».
 */
export function PhotoProfil({ initiales, children }: { initiales: string; children: React.ReactNode }) {
  const { user, refreshMe } = useAuth()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [action, setAction] = useState<'envoi' | 'retrait' | null>(null)
  const photo = user?.photo_url ?? null
  const occupe = action !== null

  const choisir = () => input.current?.click()

  const envoyer = async (f: File) => {
    setAction('envoi')
    try {
      const fichier = await preparerPhoto(f)
      const fd = new FormData()
      fd.append('photo', fichier)
      await api.post('/me/photo', fd)
      await refreshMe()
      toast.push({ title: 'Photo de profil enregistrée', tone: 'success' })
    } catch (e) {
      toast.push(e instanceof ErreurPhoto ? { title: "Cette photo ne peut pas servir", description: e.message, tone: 'warning' } : toastErreur("La photo n'a pas pu être enregistrée", e))
    } finally {
      setAction(null)
    }
  }

  const retirer = async () => {
    setAction('retrait')
    try {
      await api.delete('/me/photo')
      await refreshMe()
      toast.push({ title: 'Photo de profil retirée', tone: 'success' })
    } catch (e) {
      toast.push(toastErreur("La photo n'a pas pu être retirée", e))
    } finally {
      setAction(null)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
      <input ref={input} type="file" accept={FORMATS} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) envoyer(f) }} />

      <div className="relative shrink-0">
        <Avatar src={photo ?? undefined} alt={photo ? 'Votre photo de profil' : undefined}
          sx={{ width: 88, height: 88, bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700, fontSize: '1.6rem' }}>
          {initiales}
        </Avatar>
        {occupe && (
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45" role="status">
            <CircularProgress size={28} sx={{ color: '#fff' }} />
            <span className="sr-only">{action === 'envoi' ? 'Envoi de la photo' : 'Retrait de la photo'}</span>
          </span>
        )}
        <Tooltip title={photo ? 'Changer la photo' : 'Ajouter une photo'}>
          <span className="absolute -bottom-1 -right-1">
            <IconButton size="small" onClick={choisir} disabled={occupe} aria-label={photo ? 'Changer la photo de profil' : 'Ajouter une photo de profil'}
              sx={(t) => ({
                width: 34, height: 34, bgcolor: 'background.paper', color: 'primary.main', border: 2, borderColor: 'background.paper',
                boxShadow: t.palette.mode === 'dark' ? '0 0 0 1px rgba(255,255,255,0.16)' : '0 1px 4px rgba(5,36,104,0.25)',
                '&:hover': { bgcolor: t.palette.mode === 'dark' ? '#1e293b' : '#EEF2F8' },
              })}>
              <Camera size={18} />
            </IconButton>
          </span>
        </Tooltip>
      </div>

      <div className="min-w-0 flex-1 basis-48">{children}</div>

      <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        <Button variant="outlined" onClick={choisir} disabled={occupe} startIcon={<ImagePlus size={18} />} sx={{ minHeight: 40 }}>
          {photo ? 'Changer la photo' : 'Ajouter une photo'}
        </Button>
        {photo && (
          <Button variant="text" color="error" onClick={retirer} disabled={occupe} startIcon={<Trash2 size={18} />} sx={{ minHeight: 40 }}>
            Retirer
          </Button>
        )}
      </div>
    </div>
  )
}
