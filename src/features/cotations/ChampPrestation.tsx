// src/features/cotations/ChampPrestation.tsx
// Nom d'une prestation, avec les prestations déjà chiffrées par l'agence : un clic
// reprend le fournisseur, le dernier prix, l'unité et la façon de compter.
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Autocomplete from '@mui/material/Autocomplete'
import TextField from '@mui/material/TextField'
import { api } from '../../lib/axios'
import { libellePrix } from './texte'
import type { CotationLigne } from './types'

export type Suggestion = Pick<CotationLigne, 'prestation' | 'fournisseur' | 'categorie' | 'cout_unitaire' | 'devise' | 'type' | 'capacite' | 'unite' | 'cout_enfant' | 'cout_individuelle'>

export function ChampPrestation({ i, value, erreur, onChange, onChoisir, onSuivant }: {
  i: number
  value: string
  erreur?: boolean
  onChange: (v: string) => void
  onChoisir: (s: Suggestion) => void
  /** Entrée sans suggestion choisie : passer au coût */
  onSuivant: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [terme, setTerme] = useState(value.trim())
  useEffect(() => {
    const t = setTimeout(() => setTerme(value.trim()), 250)
    return () => clearTimeout(t)
  }, [value])

  const q = useQuery({
    queryKey: ['cotation-prestations', terme],
    queryFn: async () => (await api.get<{ data: Suggestion[] }>('/cotations/prestations', { params: { q: terme || undefined } })).data.data,
    enabled: ouvert,
    staleTime: 60_000,
  })
  // Rien à proposer si la saisie est déjà exactement une prestation connue
  const options = (q.data ?? []).filter((s) => s.prestation.trim().toLowerCase() !== value.trim().toLowerCase() || !value.trim())

  return (
    <Autocomplete<Suggestion, false, false, true>
      freeSolo
      fullWidth
      options={options}
      filterOptions={(x) => x}
      value={null}
      inputValue={value}
      open={ouvert && options.length > 0}
      onOpen={() => setOuvert(true)}
      onClose={() => setOuvert(false)}
      onInputChange={(_, v, reason) => { if (reason === 'input') onChange(v) }}
      onChange={(_, v, reason) => {
        if (reason === 'selectOption' && v && typeof v !== 'string') onChoisir(v)
        else if (reason === 'createOption') onSuivant()
      }}
      getOptionLabel={(o) => (typeof o === 'string' ? o : o.prestation)}
      renderOption={(props, o) => {
        const { key, ...rest } = props as typeof props & { key: string }
        return (
          <li key={key} {...rest}>
            <div className="min-w-0">
              <div className="truncate font-semibold text-gray-900 dark:text-gray-100">{o.prestation}</div>
              <div className="truncate text-xs text-gray-500 dark:text-gray-400">{[o.fournisseur, libellePrix(o)].filter(Boolean).join(', ')}</div>
            </div>
          </li>
        )
      }}
      renderInput={(params) => (
        <TextField {...params} placeholder="Hôtel, bus, guide, entrée…" error={erreur}
          slotProps={{
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, 'data-l': i, 'data-c': 'nom', maxLength: 255, 'aria-label': `Prestation ${i + 1}` },
          }} />
      )}
    />
  )
}
