// src/features/taches/TachesFiche.tsx
// Les tâches d'une fiche (cotation, départ, réservation…). Rien ne s'affiche tant qu'il n'y
// en a pas : on les ajoute depuis le menu de la fiche.
import { useState } from 'react'
import Button from '@mui/material/Button'
import { ListChecks, Plus } from '../../ui/icons'
import { SectionFiche } from '../../ui/Fiche'
import { LigneTache } from './LigneTache'
import { TacheForm, type SujetTache } from './TacheForm'
import { useTaches } from './tacheShared'

export function TachesFiche({ sujet, className }: { sujet: SujetTache; className?: string }) {
  const taches = useTaches({ sujet_type: sujet.type, sujet_id: sujet.id }).data?.data ?? []
  const ajout = useAjoutTache()
  if (taches.length === 0) return null
  return (
    <SectionFiche titre="À faire" Icone={ListChecks} sansMarge className={className}
      actions={<Button size="small" onClick={() => ajout.ouvrir(sujet)} startIcon={<Plus size={16} />}>Ajouter</Button>}>
      <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{taches.map((t) => <LigneTache key={t.id} t={t} sansSujet />)}</ul>
      {ajout.fenetre}
    </SectionFiche>
  )
}

/** Fenêtre « Nouvelle tâche » ouverte depuis le menu d'une fiche. */
export function useAjoutTache() {
  const [sujet, setSujet] = useState<SujetTache | null>(null)
  return { ouvrir: setSujet, fenetre: sujet && <TacheForm sujet={sujet} onClose={() => setSujet(null)} /> }
}
