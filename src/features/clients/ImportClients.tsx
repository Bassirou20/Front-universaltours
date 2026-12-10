// src/features/clients/ImportClients.tsx — import d'un fichier Excel ou CSV
import React, { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { useMutation } from '@tanstack/react-query'
import { ErreurFormulaire, PiedFenetre, ZoneFichier } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { errorMessage } from '../visas/visaShared'
import { pluriel } from '../voyages/voyageShared'
import { useRafraichirClients } from './clientShared'
import { LogoExcel } from '../../ui/Logos'

type Bilan = { inserted: number; updated: number; skipped: number; errors: { row: number; errors: string[] }[]; errors_count: number }

export function ImportClients({ onClose }: { onClose: () => void }) {
  const rafraichir = useRafraichirClients()
  const [bilan, setBilan] = useState<Bilan | null>(null)
  const m = useMutation({
    mutationFn: async (f: File) => {
      const d = new FormData(); d.append('file', f)
      return (await api.post('/clients/import-excel', d, { headers: { 'Content-Type': 'multipart/form-data' } })).data as Bilan
    },
    onSuccess: (b) => { setBilan(b); rafraichir() },
  })
  const dejaLa = bilan ? Math.max(0, bilan.skipped - bilan.errors_count) : 0
  return (
    <div className="space-y-3 text-sm">
      {!bilan ? (
        <>
          <p className="text-gray-700 dark:text-gray-300">La première ligne du fichier contient les titres : <strong>Nom</strong>, Prénom, Téléphone, Email, Adresse, Pays. Chaque client a un nom, et un téléphone ou un email.</p>
          <p className="text-gray-600 dark:text-gray-400">Un client déjà connu n'est pas doublé : sa fiche est complétée, rien n'est écrasé.</p>
          <ZoneFichier accept=".xlsx,.xls,.csv" Icone={LogoExcel} enCours={m.isPending} onFichier={(f) => m.mutate(f)}
            titre={m.isPending ? 'Import en cours…' : 'Choisir un fichier Excel ou CSV'} aide="Fichiers .xlsx, .xls ou .csv" />
          {m.isError && <ErreurFormulaire>{errorMessage(m.error, "Le fichier n'a pas pu être importé.")}</ErreurFormulaire>}
        </>
      ) : (
        <>
          <Alert severity="success" sx={{ borderRadius: '10px' }}>Import terminé</Alert>
          <ul className="space-y-1 text-gray-700 dark:text-gray-300">
            <li>{pluriel(bilan.inserted, 'client')} {bilan.inserted > 1 ? 'ajoutés' : 'ajouté'}</li>
            <li>{pluriel(bilan.updated, 'fiche')} {bilan.updated > 1 ? 'complétées' : 'complétée'}</li>
            {dejaLa > 0 && <li>{pluriel(dejaLa, 'client')} déjà à jour</li>}
            {bilan.errors_count > 0 && <li className="text-red-600 dark:text-red-400">{pluriel(bilan.errors_count, 'ligne')} non {bilan.errors_count > 1 ? 'importées' : 'importée'}</li>}
          </ul>
          {bilan.errors.length > 0 && (
            <ul className="max-h-48 overflow-y-auto rounded-xl border border-black/[0.07] dark:border-white/[0.1] divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {bilan.errors.map((e) => <li key={e.row} className="px-3 py-1.5 text-xs"><strong>Ligne {e.row}</strong> : {e.errors.join(' ')}</li>)}
            </ul>
          )}
        </>
      )}
      <PiedFenetre>
        {bilan && <Button variant="outlined" startIcon={<LogoExcel size={18} />} onClick={() => setBilan(null)} sx={{ minHeight: 40 }}>Autre fichier</Button>}
        <Button variant={bilan ? 'contained' : 'outlined'} onClick={onClose} sx={{ minHeight: 40, px: 2.5 }}>Fermer</Button>
      </PiedFenetre>
    </div>
  )
}
