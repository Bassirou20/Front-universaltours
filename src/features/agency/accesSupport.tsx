// src/features/agency/accesSupport.tsx
// Accès du support Hironda à l'agence : personne de l'équipe Hironda n'ouvre l'agence sans
// l'accord du propriétaire, pour une durée qu'il voit et qu'il peut couper. Ici : les données
// et le bandeau visible sur toutes les pages. La section des paramètres (répondre, fermer,
// historique) est dans AccesSupportSection.tsx : l'enveloppe de l'appli ne la charge pas.
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { ShieldAlert, ShieldCheck } from '../../ui/icons'
import { api } from '../../lib/axios'
import { useToast } from '../../ui/Toasts'
import { useRole } from '../../hooks/useRole'
import { toastErreur } from '../../lib/erreurs'
import { SX_BANDEAU } from '../../ui/bandeau'

export type EtatAcces = 'en_attente' | 'accordee' | 'refusee' | 'terminee' | 'annulee' | 'expiree'

export type AccesSupport = {
  id: number
  motif: string
  duree_heures: number
  etat: EtatAcces
  demande_le: string | null
  demande_par: string | null
  decide_le: string | null
  decide_par: string | null
  reponse: string | null
  expire_le: string | null
  termine_le: string | null
}

/** « 1 heure », « 4 heures » */
export const dureeFr = (h: number) => (h === 1 ? '1 heure' : `${h} heures`)

/** « lundi 22 décembre à 15 h 30 », ou « aujourd'hui à 15 h 30 » */
export function momentFr(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  const h = `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, '0')}` : ''}`
  const auj = new Date()
  const demain = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() + 1)
  const memeJour = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  const jour = memeJour(d, auj) ? "aujourd'hui" : memeJour(d, demain) ? 'demain' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return `${jour} à ${h}`
}

/** Demandes de l'agence ; rien pour un agent, un comptable ou le super-admin. */
export function useAccesSupport() {
  const { role } = useRole()
  const voit = role === 'owner' || role === 'admin'
  const q = useQuery({
    queryKey: ['acces-support'],
    enabled: voit,
    staleTime: 30_000,
    refetchInterval: 120_000,
    queryFn: async () => (await api.get<{ data: AccesSupport[]; peut_repondre: boolean }>('/agency/acces-support')).data,
  })
  const demandes = q.data?.data ?? []
  return {
    voit,
    query: q,
    demandes,
    peutRepondre: !!q.data?.peut_repondre,
    enAttente: demandes.find((a) => a.etat === 'en_attente') ?? null,
    ouvert: demandes.find((a) => a.etat === 'accordee') ?? null,
  }
}

/** Accorder, refuser ou fermer un accès (bandeau et section des paramètres). */
export function useActionsAcces() {
  const qc = useQueryClient()
  const toast = useToast()
  const relire = () => qc.invalidateQueries({ queryKey: ['acces-support'] })
  const accorder = useMutation({
    mutationFn: async (id: number) => (await api.post(`/agency/acces-support/${id}/accorder`)).data,
    onSuccess: (d) => { relire(); toast.push({ tone: 'success', title: 'Accès accordé', description: `Jusqu'à ${momentFr(d.acces?.expire_le)}. Vous pouvez le fermer à tout moment.` }) },
    onError: (e) => { relire(); toast.push(toastErreur("L'accès n'a pas pu être accordé", e)) },
  })
  const refuser = useMutation({
    mutationFn: async ({ id, reponse }: { id: number; reponse: string }) => (await api.post(`/agency/acces-support/${id}/refuser`, { reponse: reponse.trim() || null })).data,
    onSuccess: () => { relire(); toast.push({ tone: 'success', title: 'Demande refusée', description: "L'équipe Hironda est prévenue." }) },
    onError: (e) => { relire(); toast.push(toastErreur("La demande n'a pas pu être refusée", e)) },
  })
  const terminer = useMutation({
    mutationFn: async (id: number) => (await api.post(`/agency/acces-support/${id}/terminer`)).data,
    onSuccess: () => { relire(); toast.push({ tone: 'success', title: 'Accès fermé', description: "L'équipe Hironda ne peut plus ouvrir votre agence." }) },
    onError: (e) => { relire(); toast.push(toastErreur("L'accès n'a pas pu être fermé", e)) },
  })
  return { accorder, refuser, terminer }
}

/** Bandeau du haut : une demande attend la réponse du propriétaire, ou un accès est ouvert. */
export function AccesSupportBandeau() {
  const { enAttente, ouvert, peutRepondre } = useAccesSupport()
  const { terminer } = useActionsAcces()
  if (enAttente && peutRepondre) {
    return (
      <Alert severity="warning" icon={<ShieldAlert size={20} />} role="status" sx={SX_BANDEAU}
        action={<Button size="small" color="inherit" variant="outlined" component={Link} to="/agency/settings#acces-support" sx={{ minHeight: 32, whiteSpace: 'nowrap' }}>Répondre</Button>}>
        <span className="block truncate text-sm">L'équipe Hironda demande l'accès à votre agence : {enAttente.motif}</span>
      </Alert>
    )
  }
  if (ouvert) {
    return (
      <Alert severity="info" icon={<ShieldCheck size={20} />} role="status" sx={SX_BANDEAU}
        action={<Button size="small" color="inherit" variant="outlined" disabled={terminer.isPending} onClick={() => terminer.mutate(ouvert.id)} sx={{ minHeight: 32, whiteSpace: 'nowrap' }}>Fermer l'accès</Button>}>
        <span className="block truncate text-sm">L'équipe Hironda a accès à votre agence jusqu'à {momentFr(ouvert.expire_le)}.</span>
      </Alert>
    )
  }
  return null
}
