// src/features/fournisseurs/ImportFournisseurs.tsx
// Importer des fournisseurs depuis Excel ou CSV : les nouveaux sont ajoutés, ceux déjà
// enregistrés (même nom) sont complétés, rien n'est écrasé.
import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ActionLibelle, ErreurFormulaire, PiedFenetre, ZoneFichier } from '../../ui/Champs'
import { LogoExcel } from '../../ui/Logos'
import { api } from '../../lib/axios'
import { downloadBlob, errorMessage } from '../visas/visaShared'
import { pluriel } from '../voyages/voyageShared'

type Remarque = { ligne: number; message: string }
type Bilan = { ajoutes: number; completes: number; inchanges: number; erreurs: Remarque[]; nb_erreurs: number; remarques: Remarque[] }

function Lignes({ titre, lignes }: { titre: string; lignes: Remarque[] }) {
  return (
    <div>
      <p className="mb-1 font-semibold text-gray-800 dark:text-gray-200">{titre}</p>
      <ul className="max-h-40 divide-y divide-black/[0.05] overflow-y-auto rounded-xl border border-black/[0.07] dark:divide-white/[0.06] dark:border-white/[0.1]">
        {lignes.map((e) => <li key={e.ligne} className="px-3 py-1.5 text-xs"><strong>Ligne {e.ligne}</strong> : {e.message}</li>)}
      </ul>
    </div>
  )
}

export function ImportFournisseurs({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [bilan, setBilan] = useState<Bilan | null>(null)
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: async (f: File) => {
      const d = new FormData(); d.append('fichier', f)
      return (await api.post('/fournisseurs/import', d, { headers: { 'Content-Type': 'multipart/form-data' } })).data as Bilan
    },
    onMutate: () => setErreur(''),
    onSuccess: (b) => {
      setBilan(b)
      qc.invalidateQueries({ queryKey: ['fournisseurs'] })
      qc.invalidateQueries({ queryKey: ['reservations', 'fournisseurs'] })
    },
    onError: (e) => setErreur(errorMessage(e, "Le fichier n'a pas pu être importé. Rien n'a été écrit.")),
  })
  const mModele = useMutation({
    mutationFn: async () => downloadBlob((await api.get('/fournisseurs/import/modele', { responseType: 'blob' })).data, 'modele-import-fournisseurs.xlsx'),
    onError: (e) => setErreur(errorMessage(e, "Le modèle n'a pas pu être téléchargé.")),
  })
  const rien = bilan && !bilan.ajoutes && !bilan.completes

  return (
    <div className="space-y-4 text-sm">
      {!bilan ? (
        <>
          <div className="space-y-1.5">
            <p className="text-gray-700 dark:text-gray-300">La première ligne du fichier contient les titres : <strong>Nom</strong>, Type, Téléphone, Email, Site web, Note. Seul le nom est obligatoire.</p>
            <p className="text-gray-600 dark:text-gray-400">Un fournisseur déjà enregistré n'est pas doublé : sa fiche est complétée, rien n'est écrasé.</p>
          </div>
          <ActionLibelle onClick={() => { if (!mModele.isPending) mModele.mutate() }}>Télécharger le modèle à remplir</ActionLibelle>
          <ZoneFichier accept=".xlsx,.xls,.csv" Icone={LogoExcel} enCours={m.isPending} onFichier={(f) => m.mutate(f)}
            titre={m.isPending ? 'Import en cours…' : 'Choisir un fichier Excel ou CSV'} aide="Fichiers .xlsx, .xls ou .csv, 5 Mo au plus" />
          <ErreurFormulaire>{erreur}</ErreurFormulaire>
        </>
      ) : (
        <>
          <Alert severity={rien ? 'info' : 'success'} sx={{ borderRadius: '10px' }}>{rien ? 'Rien de nouveau dans ce fichier' : 'Import terminé'}</Alert>
          <ul className="space-y-1 text-gray-700 dark:text-gray-300">
            {bilan.ajoutes > 0 && <li>{pluriel(bilan.ajoutes, 'fournisseur')} {bilan.ajoutes > 1 ? 'ajoutés' : 'ajouté'}</li>}
            {bilan.completes > 0 && <li>{pluriel(bilan.completes, 'fiche')} {bilan.completes > 1 ? 'complétées' : 'complétée'}</li>}
            {bilan.inchanges > 0 && <li>{pluriel(bilan.inchanges, 'fournisseur')} déjà à jour</li>}
          </ul>
          {bilan.erreurs.length > 0 && <Lignes titre={`${pluriel(bilan.nb_erreurs, 'ligne')} non ${bilan.nb_erreurs > 1 ? 'importées' : 'importée'}`} lignes={bilan.erreurs} />}
          {bilan.remarques.length > 0 && <Lignes titre="Types à préciser" lignes={bilan.remarques} />}
        </>
      )}
      <PiedFenetre>
        {bilan && <Button variant="outlined" startIcon={<LogoExcel size={18} />} onClick={() => setBilan(null)} sx={{ minHeight: 40 }}>Autre fichier</Button>}
        <Button variant={bilan ? 'contained' : 'outlined'} onClick={onClose} sx={{ minHeight: 40, px: 2.5 }}>Fermer</Button>
      </PiedFenetre>
    </div>
  )
}
