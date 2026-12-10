// src/features/voyages/ReportGroupeModal.tsx — départ annulé : reporter tout le monde d'un coup
import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { CalendarDays, CheckCircle2, XCircle } from '../../ui/icons'
import { ChampListe, PiedFenetre, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { normalizeList } from '../../lib/helpers'
import { Modal } from '../../ui/Modal'
import { errorMessage } from '../visas/visaShared'
import { dateFr, pluriel, useRafraichir, vk, type Depart, type InscriptionLigne } from './voyageShared'

type Resultat = { i: InscriptionLigne; erreur: string | null }

export function ReportGroupeModal({ open, onClose, inscriptions, departId, voyageId }: { open: boolean; onClose: () => void; inscriptions: InscriptionLigne[]; departId: number; voyageId: number }) {
  const rafraichir = useRafraichir()
  const [choix, setChoix] = useState('')
  const [liste, setListe] = useState<InscriptionLigne[]>([])
  const [res, setRes] = useState<Resultat[]>([])
  const [etat, setEtat] = useState<'choix' | 'cours' | 'fini'>('choix')
  useEffect(() => { if (open) { setChoix(''); setRes([]); setEtat('choix'); setListe(inscriptions) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const q = useQuery({ queryKey: [...vk.departs, 'choix', 0], queryFn: async () => normalizeList((await api.get('/departs', { params: { per_page: 100 } })).data) as Depart[], enabled: open })
  const departs = (q.data ?? []).filter((d) => d.id !== departId && d.statut !== 'annule' && !d.voyage?.sur_mesure).sort((a, b) => Number(b.voyage_id === voyageId) - Number(a.voyage_id === voyageId))
  const cible = departs.find((d) => String(d.id) === choix)
  const besoin = liste.filter((i) => i.statut === 'inscrit').reduce((s, i) => s + i.nb_places, 0)

  // Un par un, dans l'ordre d'inscription : chaque report garde ses propres contrôles de places
  const lancer = async () => {
    setEtat('cours')
    const out: Resultat[] = []
    for (const i of liste) {
      try { await api.post(`/inscriptions/${i.id}/deplacer`, { depart_id: Number(choix) }); out.push({ i, erreur: null }) }
      catch (e) { out.push({ i, erreur: errorMessage(e, 'Non reportée') }) }
      setRes([...out])
    }
    rafraichir()
    setEtat('fini')
  }
  const ok = res.filter((r) => !r.erreur).length
  return (
    <Modal open={open} onClose={() => { if (etat !== 'cours') onClose() }} title="Reporter tout le monde" widthClass="max-w-lg" guardUnsaved={false}>
      {etat === 'choix' ? (
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (choix) lancer() }}>
          <div className="space-y-4">
            <p className="text-sm text-gray-700 dark:text-gray-300">{pluriel(liste.length, 'inscription')} ({pluriel(besoin, 'place')}). Le prix convenu et les paiements suivent chaque client.</p>
            <ChampListe label="Nouveau départ" Icone={CalendarDays} value={choix} onChange={setChoix} vide={q.isLoading ? 'Chargement…' : 'Choisir un départ'}
              options={departs.map((d) => ({ value: String(d.id), label: `${d.voyage?.nom}, ${dateFr(d.date_depart)}${d.restantes !== null ? ` (${pluriel(d.restantes, 'place')})` : ''}` }))} />
            {cible && cible.restantes !== null && cible.restantes < besoin && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Il n'y a que {pluriel(cible.restantes, 'place')}. Les premiers inscrits passent d'abord, les autres restent ici.</Alert>}
          </div>
          <PiedFormulaire onAnnuler={onClose} annuler="Fermer" desactive={!choix} orange libelle="Reporter" />
        </form>
      ) : (
        <div className="space-y-3">
          <p role="status" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">{etat === 'cours' && <CircularProgress size={16} color="inherit" />} {etat === 'cours' ? `${res.length} sur ${liste.length}` : `${pluriel(ok, 'inscription')} reportée${ok > 1 ? 's' : ''}${ok < liste.length ? `, ${liste.length - ok} à traiter` : ''}`}</p>
          <ul className="max-h-72 divide-y divide-[#052468]/[0.07] overflow-y-auto rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
            {res.map((r) => <li key={r.i.id} className="flex items-start gap-2 px-3 py-2 text-sm">{r.erreur ? <XCircle size={18} className="mt-0.5 shrink-0 text-red-700 dark:text-red-400" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300" />}<span className="min-w-0 text-gray-900 dark:text-gray-100">{r.i.client?.nom ?? r.i.reference}{r.erreur && <span className="block text-xs text-gray-500 dark:text-gray-400">{r.erreur}</span>}</span></li>)}
          </ul>
          {etat === 'fini' && <PiedFenetre><Button variant="contained" onClick={onClose} sx={{ minHeight: 40, px: 2.5 }}>Terminer</Button></PiedFenetre>}
        </div>
      )}
    </Modal>
  )
}
