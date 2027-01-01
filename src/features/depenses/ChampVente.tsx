// src/features/depenses/ChampVente.tsx
// La réservation pour laquelle un billet ou un hôtel a été acheté ailleurs : reliée, la dépense
// devient le coût de cette vente et ne compte pas deux fois dans le compte de résultat.
import React, { useId, useState } from 'react'
import Autocomplete from '@mui/material/Autocomplete'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CalendarCheck } from '../../ui/icons'
import { ChampLibre } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { money, useDebouncedValue } from '../../lib/helpers'
import { estAnnulee } from '../reservations/reservationShared'

export type VenteLiee = { id: number; reference?: string | null; client?: string | null; montant_total?: number; statut?: string }

const nom = (v: VenteLiee) => [v.client, v.reference ?? `Réservation ${v.id}`].filter(Boolean).join(', ')

export function ChampVente({ value, onChange, className }: { value: VenteLiee | null; onChange: (v: VenteLiee | null) => void; className?: string }) {
  const id = useId()
  const [saisie, setSaisie] = useState('')
  const cherche = useDebouncedValue(saisie.trim(), 300)
  const actif = cherche.length >= 2 && (!value || cherche !== nom(value))
  const q = useQuery({
    queryKey: ['global-search', cherche],
    queryFn: async () => (await api.get('/search', { params: { q: cherche } })).data as { reservations: VenteLiee[] },
    enabled: actif, staleTime: 15_000, placeholderData: keepPreviousData,
  })
  const options = actif ? (q.data?.reservations ?? []).filter((r) => !estAnnulee(r.statut)) : []
  return (
    <ChampLibre label="Vente concernée" htmlFor={id} className={className}
      aide="La réservation pour laquelle vous l'avez acheté. Sans elle, cet achat peut compter deux fois dans le compte de résultat.">
      <Autocomplete id={id} fullWidth value={value} onChange={(_, v) => onChange(v)} inputValue={saisie} onInputChange={(_, v) => setSaisie(v)}
        options={options} filterOptions={(x) => x} loading={q.isFetching} getOptionLabel={nom} getOptionKey={(v) => v.id} isOptionEqualToValue={(a, b) => a.id === b.id}
        noOptionsText={actif ? 'Aucune réservation à ce nom.' : 'Tapez le nom du client ou la référence.'} loadingText="Recherche en cours"
        openText="Ouvrir" closeText="Fermer" clearText="Retirer la vente"
        renderOption={({ key, ...props }, v) => (
          <li key={key} {...props}>
            <span className="min-w-0">
              <span className="block truncate font-medium">{v.client || 'Client supprimé'}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">{v.reference}{v.montant_total ? `, ${money(v.montant_total)}` : ''}</span>
            </span>
          </li>
        )}
        renderInput={(params) => (
          <TextField {...params} placeholder="Facultatif : client ou référence"
            slotProps={{ ...params.slotProps, input: { ...params.slotProps.input, startAdornment: <InputAdornment position="start"><CalendarCheck size={18} /></InputAdornment> } }} />
        )} />
    </ChampLibre>
  )
}
