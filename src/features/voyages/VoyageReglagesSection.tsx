// src/features/voyages/VoyageReglagesSection.tsx — Paramètres de l'agence : Voyages
import React, { useState } from 'react'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import { Clock, Compass, Plus, X } from '../../ui/icons'
import { CaseACocher, Champ } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'

export type VoyageReglages = { categories: string[]; delai_heures: number; numero_agent?: boolean }

export function VoyageReglagesSection({ value: r, onChange }: { value: VoyageReglages; onChange: (r: VoyageReglages) => void }) {
  const [n, setN] = useState('')
  const ajouter = () => {
    const c = n.trim()
    if (c && !r.categories.some((x) => x.toLowerCase() === c.toLowerCase())) onChange({ ...r, categories: [...r.categories, c] })
    setN('')
  }
  return (
    <div id="voyages" className="scroll-mt-4">
      <SectionFiche titre="Voyages" Icone={Compass}>
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">Les catégories que vous vendez. En retirer une ne change pas les voyages déjà créés.</p>
        <div className="flex flex-wrap gap-2">
          {r.categories.map((c) => (
            <Chip key={c} label={c} variant="outlined" onDelete={r.categories.length === 1 ? undefined : () => onChange({ ...r, categories: r.categories.filter((x) => x !== c) })}
              deleteIcon={<X size={16} aria-label={`Retirer ${c}`} />} sx={{ height: 34, fontWeight: 500, borderColor: 'rgba(5,36,104,0.2)' }} />
          ))}
        </div>
        <div className="mt-3 max-w-sm">
          <Champ label={<span className="sr-only">Nouvelle catégorie</span>} maxLength={60} placeholder="Nouvelle catégorie" value={n} onChange={setN}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter() } }}
            fin={<Button size="small" startIcon={<Plus size={16} />} onClick={ajouter} disabled={!n.trim()} sx={{ mr: -0.5 }}>Ajouter</Button>} />
        </div>
        <div className="mt-5 space-y-5">
          <CaseACocher label="Les agents peuvent annoncer avec leur propre numéro WhatsApp" aide="Décoché : toutes les annonces proposent le numéro de l'agence."
            checked={r.numero_agent !== false} onChange={(c) => onChange({ ...r, numero_agent: c })} />
          <Champ label="Place gardée sans acompte" className="max-w-xs" Icone={Clock} inputMode="numeric" maxLength={3} fin={<span className="text-sm text-gray-500 dark:text-gray-400">heures</span>}
            aide="Passé ce délai, l'équipe est prévenue. La place n'est jamais libérée automatiquement. 0 : aucune alerte."
            value={String(r.delai_heures ?? 0)} onChange={(v) => onChange({ ...r, delai_heures: Math.min(720, Number(v.replace(/\D/g, '') || 0)) })} />
        </div>
      </SectionFiche>
    </div>
  )
}
