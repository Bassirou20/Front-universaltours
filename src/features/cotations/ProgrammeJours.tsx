// src/features/cotations/ProgrammeJours.tsx
// Programme jour par jour : un titre et quelques lignes par jour, montrés au client
// dans la proposition (PDF et WhatsApp). Les jours se préparent d'un clic à partir des dates.
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { CalendarRange, Plus, X } from '../../ui/icons'
import { Champ } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { dateDuJour } from './texte'
import type { JourProgramme } from './types'

const MAX_JOURS = 60

export function ProgrammeJours({ jours, debut, nbJours, onChange }: {
  jours: JourProgramme[]
  debut?: string | null
  /** Durée du voyage d'après les dates (0 si inconnue) */
  nbJours: number
  onChange: (j: JourProgramme[]) => void
}) {
  const maj = (i: number, p: Partial<JourProgramme>) => onChange(jours.map((j, k) => (k === i ? { ...j, ...p } : j)))
  const ajouter = () => onChange([...jours, { titre: '', texte: '' }])
  const preparer = () => onChange(Array.from({ length: Math.min(MAX_JOURS, nbJours) }, () => ({ titre: '', texte: '' })))

  return (
    <SectionFiche titre="Programme jour par jour" Icone={CalendarRange}>
      {jours.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600 dark:text-gray-400">Facultatif : le déroulé du voyage, montré au client dans la proposition.</p>
          <Button variant="outlined" startIcon={<Plus size={18} />} onClick={nbJours > 1 ? preparer : ajouter}>
            {nbJours > 1 ? `Préparer les ${Math.min(MAX_JOURS, nbJours)} jours` : 'Ajouter un jour'}
          </Button>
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
                    <IconButton aria-label={`Retirer le jour ${i + 1}`} onClick={() => onChange(jours.filter((_, k) => k !== i))}
                      sx={{ mt: 3.25, '&:hover': { color: 'error.main' } }}><X size={20} /></IconButton>
                  </div>
                  <Champ label={`Ce qui est prévu le jour ${i + 1}`} lignes={2} maxLength={3000} placeholder="Visites, repas, nuit à…"
                    value={j.texte} onChange={(v) => maj(i, { texte: v })} />
                </div>
              </li>
            ))}
          </ol>
          {jours.length < MAX_JOURS && <Button startIcon={<Plus size={18} />} onClick={ajouter} sx={{ mt: 1.5, ml: -1 }}>Ajouter un jour</Button>}
        </>
      )}
    </SectionFiche>
  )
}
