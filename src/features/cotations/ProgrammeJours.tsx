// src/features/cotations/ProgrammeJours.tsx
// Programme jour par jour : un titre, quelques lignes et jusqu'à 4 photos par jour, montrés
// au client dans la proposition (page en ligne, PDF) ou son carnet. Les jours se préparent
// d'un clic à partir des dates, ou se reprennent d'un programme déjà écrit.
import { useState } from 'react'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { ArrowDown, ArrowUp, CalendarRange, Copy, Plus, X } from '../../ui/icons'
import { Champ } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { ReprendreProgramme, type SaufProgramme } from './ReprendreProgramme'
import { PhotosJour } from './PhotosJour'
import { dateDuJour } from './texte'
import type { JourProgramme } from './types'

const MAX_JOURS = 60

export function ProgrammeJours({ jours, debut, nbJours, onChange, ou = 'dans la proposition', sauf, onInclus }: {
  jours: JourProgramme[]
  debut?: string | null
  /** Durée du voyage d'après les dates (0 si inconnue) */
  nbJours: number
  onChange: (j: JourProgramme[]) => void
  /** Où le client le lit */
  ou?: string
  /** Fiche en cours : son propre programme n'est pas proposé */
  sauf?: SaufProgramme
  /** « Ce qui est inclus » du programme repris en entier, à garder si rien n'est encore écrit */
  onInclus?: (inclus: string) => void
}) {
  const [reprise, setReprise] = useState(false)
  const maj = (i: number, p: Partial<JourProgramme>) => onChange(jours.map((j, k) => (k === i ? { ...j, ...p } : j)))
  const ajouter = () => onChange([...jours, { titre: '', texte: '' }])
  const preparer = () => onChange(Array.from({ length: Math.min(MAX_JOURS, nbJours) }, () => ({ titre: '', texte: '' })))

  const deplacer = (i: number, vers: number) => {
    const n = [...jours]
    n.splice(vers, 0, ...n.splice(i, 1))
    onChange(n)
  }
  // Les jours encore vides (préparés d'après les dates) laissent la place à ceux qu'on reprend
  const ecrits = jours.filter((j) => j.titre.trim() || j.texte.trim() || j.photos?.length)
  const reprendre = <Button startIcon={<Copy size={17} />} onClick={() => setReprise(true)}>Reprendre un programme</Button>

  return (
    <SectionFiche titre="Programme jour par jour" Icone={CalendarRange}>
      {jours.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600 dark:text-gray-400">Facultatif : le déroulé du voyage, montré au client {ou}.</p>
          <div className="flex flex-wrap items-center gap-2">
            {reprendre}
            <Button variant="outlined" startIcon={<Plus size={18} />} onClick={nbJours > 1 ? preparer : ajouter}>
              {nbJours > 1 ? `Préparer les ${Math.min(MAX_JOURS, nbJours)} jours` : 'Ajouter un jour'}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <ol className="space-y-4">
            {jours.map((j, i) => (
              <li key={i} className="flex gap-3">
                <span aria-hidden className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#265EF2] text-xs font-bold text-white">J{i + 1}</span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start gap-2">
                    <Champ className="flex-1" label={`Jour ${i + 1}${debut ? `, ${dateDuJour(debut, i)}` : ''}`} maxLength={150}
                      placeholder={i === 0 ? 'Arrivée à Dakar, installation' : 'Excursion au lac Rose'} value={j.titre} onChange={(v) => maj(i, { titre: v })} />
                    <div className="mt-[26px] flex">
                      {jours.length > 1 && <>
                        <IconButton size="small" aria-label={`Avancer le jour ${i + 1}`} disabled={i === 0} onClick={() => deplacer(i, i - 1)}><ArrowUp size={18} /></IconButton>
                        <IconButton size="small" aria-label={`Reculer le jour ${i + 1}`} disabled={i === jours.length - 1} onClick={() => deplacer(i, i + 1)}><ArrowDown size={18} /></IconButton>
                      </>}
                      <IconButton size="small" aria-label={`Retirer le jour ${i + 1}`} onClick={() => onChange(jours.filter((_, k) => k !== i))}
                        sx={{ '&:hover': { color: 'error.main' } }}><X size={20} /></IconButton>
                    </div>
                  </div>
                  <Champ label={`Ce qui est prévu le jour ${i + 1}`} lignes={2} maxLength={3000} placeholder="Visites, repas, nuit à…"
                    value={j.texte} onChange={(v) => maj(i, { texte: v })} />
                  <PhotosJour jour={i + 1} photos={j.photos ?? []} onChange={(photos) => maj(i, { photos })} />
                </div>
              </li>
            ))}
          </ol>
          {jours.length < MAX_JOURS && (
            <div className="-ml-1 mt-3 flex flex-wrap gap-x-2">
              <Button startIcon={<Plus size={18} />} onClick={ajouter}>Ajouter un jour</Button>
              {reprendre}
            </div>
          )}
        </>
      )}
      {reprise && (
        <ReprendreProgramme sauf={sauf} dejaDesJours={ecrits.length > 0} onClose={() => setReprise(false)}
          onPrendre={(repris, inclus) => {
            onChange([...ecrits, ...repris].slice(0, MAX_JOURS))
            if (inclus && onInclus) onInclus(inclus)
            setReprise(false)
          }} />
      )}
    </SectionFiche>
  )
}
