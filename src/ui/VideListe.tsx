// src/ui/VideListe.tsx
// Liste vide : icône, titre, texte et boutons. Fichier à part et léger : l'enveloppe de l'appli
// (ModulePro) s'en sert sans charger le reste des listes (filtres, dates, pagination).
import React from 'react'
import type { IconComponent } from './icons'

export function VideListe({ Icone, titre, texte, actions }: { Icone: IconComponent; titre: string; texte?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <span aria-hidden className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]">
        <Icone size={22} />
      </span>
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{titre}</p>
      {texte && <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">{texte}</p>}
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}
