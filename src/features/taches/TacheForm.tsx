// src/features/taches/TacheForm.tsx
// Écrire une tâche en une phrase ; la date se choisit d'un clic ou dans le calendrier, l'heure
// si elle compte (un e-mail la rappelle 30 minutes avant). Le reste est facultatif, fichiers
// joints compris : ils partent un par un une fois la tâche enregistrée.
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '../../lib/axios'
import { useAuth } from '../../store/auth'
import { Champ, ChampPlusieurs, Pastilles, PiedFormulaire } from '../../ui/Champs'
import { nomMembre, useEquipe } from '../../ui/Createur'
import { CalendarDays, Check, Clock, StickyNote, Users } from '../../ui/icons'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { ClientPicker } from '../visas/ClientPicker'
import { errorMessage } from '../visas/visaShared'
import { ChoixFichiers } from './FichiersTache'
import { aidePersonnes, dansJours, useActionsTache, type FichierTache, type SujetType, type Tache } from './tacheShared'

/** La fiche depuis laquelle on ajoute la tâche : elle et son client sont repris. */
export type SujetTache = { type: SujetType; id: number; client?: { id: number; label: string } | null }

type Quand = 'aucune' | 'jour' | 'demain' | 'trois' | 'semaine' | 'autre'
const JOURS: Partial<Record<Quand, number>> = { jour: 0, demain: 1, trois: 3, semaine: 7 }
const quandDe = (iso: string): Quand => (!iso ? 'aucune' : (Object.keys(JOURS) as Quand[]).find((k) => dansJours(JOURS[k]!) === iso) ?? 'autre')

export function TacheForm({ tache, sujet, onClose }: { tache?: Tache; sujet?: SujetTache; onClose: () => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const { relire } = useActionsTache()
  const membres = (useEquipe().data ?? []).filter((m) => m.actif || tache?.assignes.some((a) => a.id === m.id))
  const [titre, setTitre] = useState(tache?.titre ?? '')
  const [echeance, setEcheance] = useState(tache ? tache.echeance ?? '' : dansJours(0))
  const [quand, setQuand] = useState<Quand>(quandDe(echeance))
  const [heure, setHeure] = useState(tache?.heure ?? '')
  const [assignes, setAssignes] = useState<string[]>(tache ? tache.assignes.map((a) => String(a.id)) : user ? [String(user.id)] : [])
  const jeLaConfie = !tache || tache.createur?.id === user?.id
  const [note, setNote] = useState(tache?.note ?? '')
  const clientDe = tache?.client ? { id: tache.client.id, label: nomMembre(tache.client) } : null
  const [client, setClient] = useState<{ id: number; label: string; telephone?: string | null } | null>(clientDe)
  const [erreur, setErreur] = useState('')
  const [existants, setExistants] = useState<FichierTache[]>(tache?.fichiers ?? [])
  const [nouveaux, setNouveaux] = useState<File[]>([])

  const m = useMutation({
    mutationFn: async () => {
      const corps = {
        titre: titre.trim(), echeance: echeance || null, heure: echeance && heure ? heure : null, assignes: assignes.map(Number), note: note.trim() || null,
        ...(sujet ? { sujet_type: sujet.type, sujet_id: sujet.id } : { client_id: client?.id ?? null }),
      }
      const { data } = tache ? await api.put(`/taches/${tache.id}`, corps) : await api.post('/taches', corps)
      const id = (data as Tache).id ?? tache?.id
      // La tâche est enregistrée : un fichier refusé ne la fait pas perdre, il est signalé
      const rates: string[] = []
      for (const f of (tache?.fichiers ?? []).filter((x) => !existants.some((e) => e.id === x.id))) {
        try { await api.delete(`/taches/${id}/fichiers/${f.id}`) } catch (e) { rates.push(`« ${f.nom} » n'a pas pu être retiré : ${errorMessage(e, 'réessayez')}`) }
      }
      for (const f of nouveaux) {
        const fd = new FormData()
        fd.append('fichier', f)
        try { await api.post(`/taches/${id}/fichiers`, fd) } catch (e) { rates.push(`« ${f.name} » : ${errorMessage(e, "l'envoi n'a pas abouti")}`) }
      }
      return rates
    },
    onSuccess: (rates) => {
      relire()
      toast.push(rates.length
        ? { tone: 'error', title: `${tache ? 'Tâche modifiée' : 'Tâche ajoutée'}, mais ${rates.length > 1 ? 'des fichiers posent' : 'un fichier pose'} problème`, description: rates.join(' ') }
        : { tone: 'success', title: tache ? 'Tâche modifiée' : 'Tâche ajoutée' })
      onClose()
    },
    onError: (e) => setErreur(errorMessage(e, "La tâche n'a pas pu être enregistrée.")),
  })
  const choisirQuand = (q: Quand) => {
    setQuand(q)
    if (q === 'aucune') { setEcheance(''); setHeure('') }
    else if (q !== 'autre') setEcheance(dansJours(JOURS[q]!))
  }
  const choisirDate = (iso: string) => { setEcheance(iso); setQuand(iso ? quandDe(iso) : 'autre') }
  // Heure déjà passée aujourd'hui : dit tout de suite, pour corriger avant d'enregistrer
  const maintenant = new Date()
  const heurePassee = !!heure && echeance === dansJours(0) && heure < `${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes()).padStart(2, '0')}`

  return (
    <Modal open onClose={onClose} title={tache ? 'Modifier la tâche' : 'Nouvelle tâche'} widthClass="max-w-xl">
      <form noValidate onSubmit={(e: React.FormEvent) => { e.preventDefault(); if (!titre.trim()) { setErreur("Écrivez ce qu'il faut faire."); return } m.mutate() }}>
        <div className="space-y-4">
          <Champ label="À faire" requis autoFocus maxLength={190} placeholder="Confirmer l'option de l'hôtel" value={titre} onChange={(v) => { setTitre(v); setErreur('') }} erreur={erreur} />
          <div>
            <Pastilles label="Pour quand" value={quand} onChange={choisirQuand} options={[
              { value: 'jour', label: "Aujourd'hui" }, { value: 'demain', label: 'Demain' }, { value: 'trois', label: 'Dans 3 jours' },
              { value: 'semaine', label: 'Dans une semaine' }, { value: 'autre', label: 'Autre date' }, { value: 'aucune', label: 'Sans date' },
            ]} />
            {quand !== 'aucune' && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Champ label="Date" Icone={CalendarDays} type="date" value={echeance} onChange={choisirDate} />
                <Champ label="Heure (facultatif)" Icone={Clock} type="time" value={heure} onChange={setHeure}
                  aide={heurePassee ? 'Cette heure est déjà passée aujourd’hui.' : heure ? 'Un e-mail la rappelle 30 minutes avant.' : 'Si elle compte : un rendez-vous, un appel.'} />
              </div>
            )}
          </div>
          {membres.length > 1 && (
            <ChampPlusieurs label="Pour qui" Icone={Users} values={assignes} onChange={setAssignes} vide="Toute l'équipe"
              aide={aidePersonnes(assignes.map(Number), user?.id, jeLaConfie)}
              options={membres.map((x) => ({ value: String(x.id), label: x.id === user?.id ? `Moi (${nomMembre(x)})` : nomMembre(x) || 'Sans nom' }))} />
          )}
          {sujet ? sujet.client && <p className="text-sm text-gray-600 dark:text-gray-400">Client : <span className="font-medium text-gray-900 dark:text-gray-100">{sujet.client.label}</span></p>
            : !tache?.sujet && <ClientPicker label="Client (facultatif)" sansCreation value={client} newClient={null} onNewClient={() => {}}
              onSelect={(c) => setClient(c ? { id: c.id, label: c.label, telephone: c.telephone } : null)} />}
          <Champ label="Note" Icone={StickyNote} lignes={2} maxLength={2000} placeholder="Numéro, détails, ce qui a été dit…" value={note} onChange={setNote} />
          <ChoixFichiers existants={existants} nouveaux={nouveaux}
            onRetirerExistant={(id) => setExistants((l) => l.filter((f) => f.id !== id))}
            onNouveaux={(files) => setNouveaux((l) => [...l, ...files])}
            onRetirerNouveau={(i) => setNouveaux((l) => l.filter((_, k) => k !== i))} />
        </div>
        <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} libelle={tache ? 'Enregistrer' : 'Ajouter'} IconeAction={Check} />
      </form>
    </Modal>
  )
}
