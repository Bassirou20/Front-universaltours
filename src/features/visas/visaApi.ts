// src/features/visas/visaApi.ts
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/axios'
import type { DemandeVisa } from './visaShared'
import type { VisaFormSubmit } from './DemandeVisaForm'

export const visaKeys = {
  list: ['demandes-visa'] as const,
  one: (id: number | string) => ['demande-visa', String(id)] as const,
}

export async function uploadPhoto(demandeId: number, demandeurId: number, file: File) {
  const fd = new FormData()
  fd.append('photo', file)
  await api.post(`/demandes-visa/${demandeId}/demandeurs/${demandeurId}/photo`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

/**
 * Création ou mise à jour d'une demande : crée d'abord le client si besoin,
 * puis enregistre la demande.
 */
export function useSaveDemandeVisa(id?: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ payload, newClient }: VisaFormSubmit) => {
      const body = { ...payload }
      if (newClient) {
        const res = await api.post('/clients', {
          nom: newClient.nom.trim(),
          prenom: newClient.prenom.trim() || undefined,
          telephone: newClient.telephone.trim() || undefined,
        })
        const created = res.data?.data ?? res.data
        body.client_id = created?.id
      }
      const res = id ? await api.put(`/demandes-visa/${id}`, body) : await api.post('/demandes-visa', body)
      const demande = (res.data?.data ?? res.data) as DemandeVisa
      return { demande, clientCree: !!newClient }
    },
    onSuccess: ({ demande, clientCree }) => {
      qc.invalidateQueries({ queryKey: visaKeys.list })
      qc.setQueryData(visaKeys.one(demande.id), demande)
      if (clientCree) qc.invalidateQueries({ queryKey: ['clients'] })
    },
  })
}
