// src/features/agency/accesSupport.tsx
// Accès du support Hironda à l'agence : personne de l'équipe Hironda n'ouvre l'agence sans
// l'accord du propriétaire, pour une durée qu'il voit et qu'il peut couper. Ici : la section
// des paramètres (répondre, fermer, historique) et le bandeau visible sur toutes les pages.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { Check, Lock, ShieldAlert, ShieldCheck, X } from '../../ui/icons'
import { SectionFiche } from '../../ui/Fiche'
import { Champ } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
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

const LIBELLES: Record<EtatAcces, { texte: string; ton: string }> = {
  en_attente: { texte: 'En attente de votre réponse', ton: 'bg-[#F97316]/10 text-[var(--ut-orange-texte)]' },
  accordee: { texte: 'Accès ouvert', ton: 'bg-[#265EF2]/10 text-[#1d4ed8] dark:text-[#93b4ff]' },
  refusee: { texte: 'Refusée', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
  terminee: { texte: 'Terminé', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
  annulee: { texte: 'Retirée par le support', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
  expiree: { texte: 'Expirée', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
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

function useActions() {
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

/** Section des paramètres de l'agence (ancre #acces-support, lien de l'e-mail). */
export function AccesSupportSection() {
  const { voit, demandes, peutRepondre, enAttente, ouvert, query } = useAccesSupport()
  const { accorder, refuser, terminer } = useActions()
  const [refus, setRefus] = useState<string | null>(null)

  // Arrivée depuis l'e-mail ou la notification : la section vient sous les yeux
  useEffect(() => {
    if (query.isSuccess && window.location.hash === '#acces-support') {
      document.getElementById('acces-support')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [query.isSuccess])

  if (!voit) return null
  const passees = demandes.filter((a) => a !== enAttente && a !== ouvert).slice(0, 5)

  return (
    <div id="acces-support" className="scroll-mt-24">
      <SectionFiche titre="Accès du support Hironda" Icone={ShieldCheck}>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Personne de l'équipe Hironda ne peut ouvrir votre agence sans votre accord. Quand le support doit régler un problème chez vous, il vous le demande ici et par e-mail, pour une durée limitée. Ce qu'il fait pendant l'accès reste dans le journal d'activité.
        </p>

        {enAttente && (
          <div className="mt-4 rounded-xl border border-[#F97316]/40 bg-[#F97316]/[0.06] p-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {enAttente.demande_par ? `${enAttente.demande_par}, de l'équipe Hironda,` : "L'équipe Hironda"} demande l'accès pendant {dureeFr(enAttente.duree_heures)}
            </p>
            <p className="mt-1 text-sm text-gray-700 dark:text-gray-300"><span className="font-medium">Pourquoi :</span> {enAttente.motif}</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Demandé {momentFr(enAttente.demande_le)}</p>
            {peutRepondre ? (
              refus === null ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="contained" startIcon={accorder.isPending ? <CircularProgress size={16} color="inherit" /> : <Check size={18} />} disabled={accorder.isPending}
                    onClick={() => accorder.mutate(enAttente.id)} sx={{ minHeight: 40 }}>Autoriser {dureeFr(enAttente.duree_heures)}</Button>
                  <Button variant="outlined" startIcon={<X size={18} />} onClick={() => setRefus('')} sx={{ minHeight: 40 }}>Refuser</Button>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <Champ label="Un mot pour le support (facultatif)" lignes={2} maxLength={500} value={refus} onChange={setRefus} placeholder="Par exemple : appelez-moi d'abord au 77 …" />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="contained" color="error" disabled={refuser.isPending} onClick={() => refuser.mutate({ id: enAttente.id, reponse: refus }, { onSuccess: () => setRefus(null) })} sx={{ minHeight: 40 }}>Refuser la demande</Button>
                    <Button variant="text" onClick={() => setRefus(null)} sx={{ minHeight: 40 }}>Retour</Button>
                  </div>
                </div>
              )
            ) : (
              <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">Seul le propriétaire de l'agence peut répondre à cette demande.</p>
            )}
          </div>
        )}

        {ouvert && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#265EF2]/30 bg-[#265EF2]/[0.05] p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">L'équipe Hironda a accès à votre agence jusqu'à {momentFr(ouvert.expire_le)}</p>
              <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">{ouvert.motif}{ouvert.decide_par ? ` · Accordé par ${ouvert.decide_par}` : ''}</p>
            </div>
            <Button variant="outlined" color="error" startIcon={<Lock size={18} />} disabled={terminer.isPending} onClick={() => terminer.mutate(ouvert.id)} sx={{ minHeight: 40 }}>Fermer l'accès</Button>
          </div>
        )}

        {!enAttente && !ouvert && query.isSuccess && (
          <p className="mt-4 flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-200"><Lock size={16} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" /> Votre agence est fermée au support.</p>
        )}

        {passees.length > 0 && (
          <div className="mt-4">
            <p className="label">Dernières demandes</p>
            <ul className="divide-y divide-[#052468]/[0.08] dark:divide-white/[0.08]">
              {passees.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 text-gray-700 dark:text-gray-300">{a.motif}<span className="text-gray-500 dark:text-gray-400"> · {momentFr(a.demande_le)}</span></span>
                  <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', LIBELLES[a.etat].ton)}>{LIBELLES[a.etat].texte}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </SectionFiche>
    </div>
  )
}

/** Bandeau du haut : une demande attend la réponse du propriétaire, ou un accès est ouvert. */
export function AccesSupportBandeau() {
  const { enAttente, ouvert, peutRepondre } = useAccesSupport()
  const { terminer } = useActions()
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
