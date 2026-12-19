// src/features/clients/clientShared.tsx — types et petits éléments communs des fiches client
import React, { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import TextField from '@mui/material/TextField'
import { AlertTriangle, Phone } from '../../ui/icons'
import { api } from '../../lib/axios'
import { telephoneValide } from '../../lib/saisie'
import { useDebouncedValue } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { errorMessage } from '../visas/visaShared'

export type Client = {
  id: number; nom: string; prenom: string | null; email: string | null; telephone: string | null
  adresse: string | null; pays: string | null; notes: string | null
  date_naissance: string | null; passeport_numero: string | null; passeport_expiration: string | null
  created_at?: string | null; updated_at?: string | null
}
export type ClientLigne = Client & { reste: number; prochain_depart: string | null; derniere_activite: string | null; dossiers: number }
export type Semblable = { id: number; nom: string; telephone: string | null; email: string | null; raison: 'telephone' | 'email' | 'nom' }
export type GroupeDoublons = {
  cle: string; raison: Semblable['raison']
  clients: { id: number; nom: string; telephone: string | null; email: string | null; dossiers: number; created_at: string | null }[]
}

export const RAISON: Record<Semblable['raison'], string> = { telephone: 'Même téléphone', email: 'Même email', nom: 'Même nom' }

/** Après une écriture sur un client : tout ce qui l'affiche est relu. */
export function useRafraichirClients() {
  const qc = useQueryClient()
  return () => {
    for (const k of ['clients', 'client-resume', 'client-reservations', 'client-solde-avoir', 'inscriptions']) qc.invalidateQueries({ queryKey: [k] })
  }
}

/** Fiches existantes qui ressemblent à celle qu'on est en train de saisir. */
export function useSemblables(d: { nom?: string | null; prenom?: string | null; telephone?: string | null; email?: string | null }, sauf?: number, actif = true) {
  const cle = useDebouncedValue(JSON.stringify([d.nom ?? '', d.prenom ?? '', d.telephone ?? '', d.email ?? ''].map((s) => s.trim())), 400)
  const [nom, prenom, telephone, email] = JSON.parse(cle) as string[]
  const utile = telephone.replace(/\D/g, '').length >= 7 || /.+@.+\..+/.test(email) || (!!nom && !!prenom)
  const q = useQuery({
    queryKey: ['clients', 'semblables', cle, sauf ?? 0],
    queryFn: async () => (await api.get('/clients/verifier', { params: { nom, prenom, telephone, email, sauf } })).data as Semblable[],
    enabled: actif && utile, staleTime: 30_000,
  })
  return actif && utile ? q.data ?? [] : []
}

export function AlerteSemblables({ liste, onChoisir, action }: { liste: Semblable[]; onChoisir?: (s: Semblable) => void; action: string }) {
  if (!liste.length) return null
  return (
    <div role="status" className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
      <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle size={15} className="shrink-0" /> {liste.length > 1 ? 'Ces clients existent déjà' : 'Ce client existe peut-être déjà'}</p>
      <ul className="mt-1 space-y-1">
        {liste.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium">{s.nom}</span>
            <span className="text-xs opacity-80">{RAISON[s.raison].toLowerCase()}{s.telephone ? `, ${s.telephone}` : ''}</span>
            {onChoisir && <button type="button" className="text-xs font-semibold underline" onClick={() => onChoisir(s)}>{action}</button>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs opacity-80">Un même numéro peut aussi être celui d'une famille : vous pouvez continuer.</p>
    </div>
  )
}

/**
 * Téléphone demandé au bon moment : quand un client sans numéro revient ou est contacté.
 * Placé dans des formulaires : un champ et un bouton, jamais un <form> imbriqué.
 */
export function TelephoneManquant({ clientId, onAjoute }: { clientId: number; onAjoute?: (tel: string) => void }) {
  const rafraichir = useRafraichirClients()
  const toast = useToast()
  const [tel, setTel] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const valable = telephoneValide(tel)
  const ajouter = async () => {
    if (!valable || envoi) return
    setEnvoi(true); setErreur('')
    try {
      await api.patch(`/clients/${clientId}`, { telephone: tel.trim() })
      toast.push({ title: 'Téléphone ajouté à sa fiche', tone: 'success' })
      rafraichir()
      onAjoute?.(tel.trim())
    } catch (e) { setErreur(errorMessage(e, "Le téléphone n'a pas pu être ajouté.")) } finally { setEnvoi(false) }
  }
  return (
    <div className="mt-2 rounded-xl border border-dashed border-[#052468]/20 px-3 py-2.5 dark:border-white/[0.16]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-300"><Phone size={16} /> Pas de téléphone sur sa fiche</span>
        <TextField inputMode="tel" placeholder="77 000 00 00" value={tel} sx={{ width: 170 }}
          onChange={(e) => setTel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter() } }}
          slotProps={{ htmlInput: { maxLength: 50, 'aria-label': 'Téléphone du client', inputMode: 'tel' } }} />
        <Button variant="outlined" disabled={!valable || envoi} onClick={ajouter} sx={{ minHeight: 40 }}
          startIcon={envoi ? <CircularProgress size={14} color="inherit" /> : undefined}>Ajouter</Button>
      </div>
      {erreur && <p role="alert" className="mt-1 text-[13px] text-red-700 dark:text-red-400">{erreur}</p>}
    </div>
  )
}

export const initiales = (c: { nom?: string | null; prenom?: string | null }) => {
  const p = `${c.prenom ?? ''} ${c.nom ?? ''}`.trim().split(/\s+/).filter(Boolean)
  return `${p[0]?.[0] ?? 'C'}${p[1]?.[0] ?? p[0]?.[1] ?? 'L'}`.toUpperCase()
}

/** Passeport expiré, ou qui expire dans les six mois (durée exigée par la plupart des pays). */
export function etatPasseport(expiration?: string | null): { texte: string; alerte: boolean } | null {
  if (!expiration) return null
  const fin = new Date(expiration.slice(0, 10) + 'T00:00:00')
  const limite = new Date(); limite.setMonth(limite.getMonth() + 6)
  const le = fin.toLocaleDateString('fr-FR')
  if (fin < new Date()) return { texte: `Expiré le ${le}`, alerte: true }
  return { texte: `Expire le ${le}`, alerte: fin < limite }
}
