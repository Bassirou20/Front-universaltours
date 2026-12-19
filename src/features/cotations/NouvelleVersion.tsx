// src/features/cotations/NouvelleVersion.tsx
// Repartir d'un devis : autres dates, autre nombre de voyageurs, ou un autre client. Les
// coûts, le programme et le gain sont repris ; l'API recalcule le prix.
import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import { api } from '../../lib/axios'
import { Champ, PiedFormulaire } from '../../ui/Champs'
import { CalendarDays, Copy, User, Users } from '../../ui/icons'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { ClientPicker, type NewClient } from '../visas/ClientPicker'
import { errorMessage } from '../visas/visaShared'
import { duree, dureeTexte } from './texte'
import type { Cotation } from './types'

const jour = (v?: string | null) => (v ? v.slice(0, 10) : '')

export function NouvelleVersion({ cotation: c, onClose, onCreee }: { cotation: Cotation; onClose: () => void; onCreee: (c: Cotation) => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const nom = [c.client?.prenom, c.client?.nom].filter(Boolean).join(' ')
  const [client, setClient] = useState(c.client ? { id: c.client.id, label: nom || `Client ${c.client.id}`, telephone: c.client.telephone } : null)
  const [nouveau, setNouveau] = useState<NewClient | null>(null)
  const [debut, setDebut] = useState(jour(c.date_debut))
  const [fin, setFin] = useState(jour(c.date_fin))
  const [adultes, setAdultes] = useState(String(c.pax_payants || ''))
  const [enfants, setEnfants] = useState(c.enfants ? String(c.enfants) : '')
  const [tente, setTente] = useState(false)
  const avecEnfants = Number(c.enfants) > 0
  const d = duree(debut, fin)
  const memeClient = !!client && client.id === c.client?.id

  const erreurs = {
    fin: debut && fin && fin < debut ? 'Le retour précède le départ.' : undefined,
    adultes: Number(adultes) >= 1 ? undefined : 'Indiquez le nombre de voyageurs.',
    client: nouveau && !nouveau.nom.trim() ? 'Indiquez le nom du client.' : undefined,
  }
  const m = useMutation({
    mutationFn: async () => {
      let clientId = client?.id ?? null
      if (nouveau) {
        const r = (await api.post('/clients', { nom: nouveau.nom.trim(), prenom: nouveau.prenom.trim() || undefined, telephone: nouveau.telephone.trim() || undefined })).data
        const cree = r?.data ?? r
        clientId = Number(cree.id)
        // Retenu : si la suite échoue, la fiche n'est pas créée deux fois
        setClient({ id: clientId, label: [cree.prenom, cree.nom].filter(Boolean).join(' '), telephone: cree.telephone })
        setNouveau(null)
        qc.invalidateQueries({ queryKey: ['clients'] })
      }
      return (await api.post(`/cotations/${c.id}/dupliquer`, {
        client_id: clientId, date_debut: debut || null, date_fin: fin || null, pax_payants: Number(adultes), enfants: Number(enfants) || 0,
      })).data as Cotation
    },
    onSuccess: (n) => {
      for (const k of ['cotations', 'cotation', 'taches']) qc.invalidateQueries({ queryKey: [k] })
      toast.push({ tone: 'success', title: 'Nouvelle version prête, prix recalculé' })
      onCreee(n)
    },
    onError: (e) => toast.push({ tone: 'error', title: errorMessage(e, "La nouvelle version n'a pas pu être créée.") }),
  })
  const envoyer = (e: React.FormEvent) => {
    e.preventDefault()
    setTente(true)
    if (!Object.values(erreurs).some(Boolean)) m.mutate()
  }
  const entier = (v: string) => v.replace(/\D/g, '').slice(0, 4)

  return (
    <Modal open onClose={onClose} title="Préparer une autre version" widthClass="max-w-xl">
      <form onSubmit={envoyer} noValidate>
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">Les coûts, le programme et votre gain sont repris. Changez ce qui diffère : le prix est recalculé, l'original ne bouge pas.</p>
        <div className="space-y-4">
          <ClientPicker label="Client (facultatif pour chiffrer)" value={client} newClient={nouveau} error={tente ? erreurs.client : undefined}
            onSelect={(x) => setClient(x ? { id: x.id, label: x.label, telephone: x.telephone } : null)} onNewClient={setNouveau} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Champ label="Départ" type="date" Icone={CalendarDays} value={debut} onChange={setDebut} />
            <Champ label="Retour" type="date" Icone={CalendarDays} min={debut || undefined} value={fin} onChange={setFin} erreur={tente && erreurs.fin} aide={d ? dureeTexte(d) : undefined} />
            <Champ label={avecEnfants ? 'Adultes' : 'Voyageurs'} requis Icone={Users} inputMode="numeric" value={adultes} onChange={(v) => setAdultes(entier(v))} erreur={tente && erreurs.adultes} />
            <Champ label="Enfants" Icone={User} inputMode="numeric" placeholder="0" value={enfants} onChange={(v) => setEnfants(entier(v))} />
          </div>
          {c.client && !memeClient && (client || nouveau) && <Alert severity="info" sx={{ borderRadius: '10px' }}>Autre client : ce sera un devis à part, sans lien avec celui de {nom}.</Alert>}
        </div>
        <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} libelle="Créer la version" IconeAction={Copy} />
      </form>
    </Modal>
  )
}
