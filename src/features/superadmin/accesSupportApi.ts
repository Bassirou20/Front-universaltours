// src/features/superadmin/accesSupportApi.ts
// Lecture de l'accès du support à une agence. À part des fenêtres (AccesSupportModals.tsx) :
// le bandeau de l'enveloppe s'en sert sans charger les formulaires.
import { api } from '../../lib/axios'
import type { AccesSupport } from '../agency/accesSupport'

export const cleAcces = (id: number) => ['super-admin', 'acces', id] as const

/** Accès en cours (demande en attente ou accès ouvert) du super-admin à une agence. */
export async function lireAcces(id: number): Promise<AccesSupport | null> {
  return (await api.get<{ acces: AccesSupport | null }>(`/super-admin/agencies/${id}/acces`)).data.acces
}
