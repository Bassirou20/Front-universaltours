// src/features/demo/LecteurFilm.tsx
// Lecteur de la démo. Rien ne se télécharge avant le clic : seule l'image d'attente
// est chargée (beaucoup de visiteurs sont sur un forfait mobile).
import { useEffect, useRef, useState } from 'react'
import Button from '@mui/material/Button'
import { Play, RefreshCw } from '../../ui/icons'
import { DUREE_FILM, IMAGE_FILM } from './film'

/** Demande de lecture à un moment donné ; `cle` change à chaque demande, même au même endroit. */
export type Depart = { a: number; cle: number }

export function LecteurFilm({ src, depart }: { src: string; depart: Depart | null }) {
  const video = useRef<HTMLVideoElement>(null)
  const [ouvert, setOuvert] = useState(false)
  const [echec, setEchec] = useState(false)

  // Chapitre choisi : on s'y place et on lance la lecture. Tant que la vidéo n'est pas prête,
  // l'iPhone ignore le déplacement : on attend alors ses informations (durée, dimensions).
  useEffect(() => {
    const v = video.current
    if (!v || !depart) return
    const placer = () => { v.currentTime = depart.a }
    if (v.readyState >= 1) placer()
    else v.addEventListener('loadedmetadata', placer, { once: true })
    // Le navigateur peut refuser de lancer seul : les boutons de lecture restent là
    v.play().catch(() => {})
    return () => v.removeEventListener('loadedmetadata', placer)
  }, [depart, echec])

  const reessayer = () => { setEchec(false); setOuvert(true) }

  return (
    <div className={`relative aspect-video w-full overflow-hidden rounded-xl ${echec ? 'bg-[#052468]' : 'bg-[#E9F0FE]'}`}>
      {echec ? (
        <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center text-white">
          <p className="text-[15px] font-semibold">La vidéo ne s'est pas chargée.</p>
          <p className="text-sm text-white/85">Vérifiez votre connexion internet, puis réessayez.</p>
          <Button variant="contained" onClick={reessayer} startIcon={<RefreshCw size={18} />} sx={{ minHeight: 44 }}>Réessayer</Button>
        </div>
      ) : ouvert || depart ? (
        <video ref={video} className="h-full w-full" src={src} poster={IMAGE_FILM} title="Démo d'Hironda"
          controls autoPlay playsInline preload="metadata" onError={() => setEchec(true)} />
      ) : (
        <button type="button" onClick={() => setOuvert(true)} aria-label={`Lire la démo, ${DUREE_FILM}`}
          className="group absolute inset-0 h-full w-full focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-[#265EF2]">
          <img src={IMAGE_FILM} alt="" width={1280} height={720} className="h-full w-full object-cover" draggable={false} />
          <span className="absolute inset-0 bg-[#052468]/25 transition-colors group-hover:bg-[#052468]/35" />
          <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#265EF2] text-white shadow-[0_12px_32px_rgba(5,36,104,0.45)] transition-transform group-hover:scale-105 motion-reduce:transition-none sm:h-20 sm:w-20">
            <Play size={44} />
          </span>
          <span className="absolute bottom-3 right-3 rounded-md bg-[#052468] px-2 py-1 text-[13px] font-semibold text-white">{DUREE_FILM}</span>
        </button>
      )}
    </div>
  )
}
