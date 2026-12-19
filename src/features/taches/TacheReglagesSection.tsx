// src/features/taches/TacheReglagesSection.tsx
// Paramètres de l'agence : les tâches que Hironda crée toutes seules, et quand.
import { useEffect, useRef } from 'react'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import { CaseACocher } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { ListChecks } from '../../ui/icons'
import type { AutoType } from './tacheShared'

/** Toujours complet : l'API ajoute les valeurs par défaut (App\Support\TacheReglages). */
export type TacheReglages = Record<AutoType, { actif: boolean; jours: number }>

const LIGNES: { type: AutoType; label: string; aide: string; delai?: string }[] = [
  { type: 'cotation_a_envoyer', label: 'Terminer une cotation', aide: 'Une cotation est restée en brouillon', delai: 'après sa création' },
  { type: 'relance_cotation', label: 'Relancer un client', aide: "Une proposition envoyée n'a pas de réponse", delai: "après l'envoi" },
  { type: 'cotation_question', label: 'Répondre à une question', aide: 'Un client pose une question sur sa page, à traiter le jour même' },
  { type: 'cotation_acceptee', label: "Créer l'inscription", aide: 'Un client accepte sa proposition en ligne, à traiter le jour même' },
  { type: 'carnet_voyage', label: 'Envoyer les carnets de voyage', aide: 'Un départ approche et des clients sont inscrits', delai: 'avant le départ' },
  { type: 'retour_voyage', label: 'Prendre des nouvelles', aide: 'Les voyageurs sont rentrés', delai: 'après le retour' },
]

export function TacheReglagesSection({ value, onChange }: { value: TacheReglages; onChange: (r: TacheReglages) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const maj = (type: AutoType, p: Partial<TacheReglages[AutoType]>) => onChange({ ...value, [type]: { ...value[type], ...p } })

  // Lien direct depuis la page Tâches : /agency/settings#taches
  useEffect(() => {
    if (window.location.hash === '#taches') ref.current?.scrollIntoView({ block: 'start' })
  }, [])

  return (
    <div ref={ref} id="taches" className="scroll-mt-4">
      <SectionFiche titre="Tâches automatiques" Icone={ListChecks}>
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">Elles s'ajoutent à la page Tâches de la personne qui suit le dossier, et disparaissent quand elles n'ont plus lieu d'être.</p>
        <ul className="divide-y divide-[#052468]/[0.07] rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
          {LIGNES.map((l) => (
            <li key={l.type} className="flex min-h-[60px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
              <CaseACocher label={l.label} aide={l.aide} checked={value[l.type].actif} onChange={(actif) => maj(l.type, { actif })} />
              {value[l.type].actif && l.delai && (
                <TextField size="small" value={String(value[l.type].jours)} onChange={(e) => maj(l.type, { jours: Math.min(60, Number(e.target.value.replace(/\D/g, '')) || 0) })} sx={{ width: 240 }}
                  slotProps={{
                    htmlInput: { inputMode: 'numeric', 'aria-label': `${l.label} : nombre de jours ${l.delai}`, className: 'text-right font-semibold tabular-nums' },
                    input: { endAdornment: <InputAdornment position="end"><span className="text-[13px] font-semibold">jours {l.delai}</span></InputAdornment> },
                  }} />
              )}
            </li>
          ))}
        </ul>
      </SectionFiche>
    </div>
  )
}
