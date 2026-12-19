// src/features/visas/DemandeurCard.tsx
// Carte d'un demandeur : photo, identité, passeport, pièces reçues et décision.
import React, { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import {
  Camera, Loader2, AlertTriangle, Phone, Mail, BookUser, CheckCircle2, XCircle, RotateCcw, Check, Circle, Pencil,
  Briefcase, Globe, Hash, Home, MapPin, StickyNote,
} from '../../ui/icons'
import { Champ, ChampListe, Depliant, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, formatDateShort, formatDateLong } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { uploadPhoto, visaKeys } from './visaApi'
import {
  DecisionBadge, CHECKLIST, DOC_TYPE_LABEL, fullName, 
  type DemandeVisa, type Demandeur, type DocType,
} from './visaShared'
import { toastErreur, toastTropLourd } from '../../lib/erreurs'
import { erreurEmail, erreurTelephone } from '../../lib/saisie'

function age(iso?: string | null): number | null {
  if (!iso) return null
  const b = new Date(iso)
  if (Number.isNaN(b.getTime())) return null
  const now = new Date()
  let a = now.getFullYear() - b.getFullYear()
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a--
  return a
}

function Photo({ demandeId, d }: { demandeId: number; d: Demandeur }) {
  const qc = useQueryClient()
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState<string | null>(null)

  const q = useQuery({
    queryKey: ['visa-photo', demandeId, d.id],
    queryFn: async () => (await api.get(`/demandes-visa/${demandeId}/demandeurs/${d.id}/photo`, { responseType: 'blob' })).data as Blob,
    enabled: !!d.has_photo,
    staleTime: 5 * 60_000,
  })
  useEffect(() => {
    if (!q.data || !d.has_photo) { setUrl(null); return }
    const u = URL.createObjectURL(q.data)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [q.data, d.has_photo])

  const mUpload = useMutation({
    mutationFn: (file: File) => uploadPhoto(demandeId, d.id!, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['visa-photo', demandeId, d.id] })
      qc.invalidateQueries({ queryKey: visaKeys.one(demandeId) })
      toast.push({ title: 'Photo enregistrée', tone: 'success' })
    },
    onError: (err) => toast.push(toastErreur("La photo n'a pas pu être envoyée", err)),
  })

  const initials = [d.prenom?.[0], d.nom?.[0]].filter(Boolean).join('').toUpperCase()
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        title={d.has_photo ? 'Remplacer la photo' : "Ajouter la photo d'identité"}
        aria-label={d.has_photo ? `Remplacer la photo de ${fullName(d)}` : `Ajouter la photo de ${fullName(d)}`}
        className="group relative w-[72px] h-[92px] rounded-lg overflow-hidden border border-black/[0.08] dark:border-white/[0.1] bg-gray-100 dark:bg-white/[0.06] flex items-center justify-center"
      >
        {url ? (
          <img src={url} alt={`Photo de ${fullName(d)}`} className="w-full h-full object-cover" />
        ) : (
          <span className="text-lg font-bold text-gray-500 dark:text-gray-500">{initials || '?'}</span>
        )}
        <span className={cx(
          'absolute inset-x-0 bottom-0 py-1 text-[12px] font-semibold flex items-center justify-center gap-1 transition-opacity',
          url ? 'bg-black/55 text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100' : 'bg-[#F07A1C]/15 text-[var(--ut-orange-texte)]'
        )}>
          {mUpload.isPending ? <Loader2 size={12} className="animate-spin" /> : <Camera size={12} />}
          {url ? 'Changer' : 'Photo'}
        </span>
      </button>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          if (f.size > 3 * 1024 * 1024) { toast.push(toastTropLourd(f, 3)); return }
          mUpload.mutate(f)
        }} />
    </div>
  )
}

const day10 = (v?: string | null) => (v ? String(v).slice(0, 10) : '')
const FIELDS_PLUS = ['sexe', 'lieu_naissance', 'profession', 'situation_familiale', 'passeport_delivrance', 'passeport_lieu', 'adresse', 'notes'] as const

/** Fiche d'un demandeur : l'essentiel pour le consulat d'abord, le reste replié. */
function DemandeurForm({ demandeId, d, onDone }: { demandeId: number; d: Demandeur; onDone: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [v, setV] = useState<Record<string, string>>(() => ({
    prenom: d.prenom ?? '', nom: d.nom ?? '',
    passeport_numero: d.passeport_numero ?? '', passeport_expiration: day10(d.passeport_expiration),
    date_naissance: day10(d.date_naissance), nationalite: d.nationalite ?? '',
    telephone: d.telephone ?? '', email: d.email ?? '',
    sexe: d.sexe ?? '', lieu_naissance: d.lieu_naissance ?? '', profession: d.profession ?? '',
    situation_familiale: d.situation_familiale ?? '', passeport_delivrance: day10(d.passeport_delivrance),
    passeport_lieu: d.passeport_lieu ?? '', adresse: d.adresse ?? '', notes: d.notes ?? '',
  }))
  const [essai, setEssai] = useState(false)
  const errEmail = erreurEmail(v.email)
  const errTel = erreurTelephone(v.telephone)
  const [plus, setPlus] = useState(() => FIELDS_PLUS.some((k) => !!(d as Record<string, unknown>)[k]))
  const set = (k: string) => (val: string) =>
    setV((s) => ({ ...s, [k]: k === 'passeport_numero' ? val.toUpperCase() : val }))

  const m = useMutation({
    mutationFn: async () => {
      const body: Record<string, string | null> = {}
      Object.entries(v).forEach(([k, val]) => { body[k] = val.trim() === '' ? null : val.trim() })
      body.nom = v.nom.trim()
      return (await api.patch(`/demandes-visa/${demandeId}/demandeurs/${d.id}`, body)).data as DemandeVisa
    },
    onSuccess: (next) => {
      qc.setQueryData(visaKeys.one(demandeId), next)
      qc.invalidateQueries({ queryKey: visaKeys.list })
      toast.push({ title: 'Fiche du demandeur enregistrée', tone: 'success' })
      onDone()
    },
    onError: (err) => toast.push(toastErreur("La fiche n'a pas pu être enregistrée", err)),
  })

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setEssai(true); if (v.nom.trim() && !errEmail && !errTel) m.mutate() }}>
      <div className="space-y-4">
        <GrilleChamps>
          <Champ label="Prénom" value={v.prenom} onChange={set('prenom')} />
          <Champ label="Nom" requis value={v.nom} onChange={set('nom')} />
          <Champ label="N° de passeport" Icone={BookUser} value={v.passeport_numero} onChange={set('passeport_numero')} />
          <Champ label="Expire le" type="date" value={v.passeport_expiration} onChange={set('passeport_expiration')} />
          <Champ label="Date de naissance" type="date" value={v.date_naissance} onChange={set('date_naissance')} />
          <Champ label="Nationalité" Icone={Globe} value={v.nationalite} onChange={set('nationalite')} />
          <Champ label="Téléphone" Icone={Phone} type="tel" inputMode="tel" value={v.telephone} onChange={set('telephone')} erreur={essai && errTel} />
          <Champ label="Email" Icone={Mail} type="email" value={v.email} onChange={set('email')} erreur={essai && errEmail} />
        </GrilleChamps>

        <Depliant label={plus ? 'Moins de détails' : 'Plus de détails (profession, adresse, délivrance du passeport…)'} ouvert={plus} onBasculer={() => setPlus((p) => !p)}>
          <GrilleChamps>
            <ChampListe label="Sexe" vide="Non précisé" value={v.sexe} onChange={set('sexe')} options={[{ value: 'F', label: 'Femme' }, { value: 'M', label: 'Homme' }]} />
            <Champ label="Lieu de naissance" Icone={MapPin} value={v.lieu_naissance} onChange={set('lieu_naissance')} />
            <Champ label="Profession" Icone={Briefcase} value={v.profession} onChange={set('profession')} />
            <ChampListe label="Situation familiale" vide="Non précisée" value={v.situation_familiale} onChange={set('situation_familiale')}
              options={['Célibataire', 'Marié(e)', 'Divorcé(e)', 'Veuf(ve)', 'Mineur']} />
            <Champ label="Passeport délivré le" type="date" value={v.passeport_delivrance} onChange={set('passeport_delivrance')} />
            <Champ label="Lieu de délivrance" Icone={MapPin} value={v.passeport_lieu} onChange={set('passeport_lieu')} />
            <Champ className="sm:col-span-2" label="Adresse" Icone={Home} value={v.adresse} onChange={set('adresse')} />
            <Champ className="sm:col-span-2" label="Notes" Icone={StickyNote} value={v.notes} onChange={set('notes')} />
          </GrilleChamps>
        </Depliant>
      </div>
      <PiedFormulaire onAnnuler={onDone} enCours={m.isPending} desactive={!v.nom.trim()} IconeAction={Check} />
    </form>
  )
}

type DecisionDraft = { decision: 'accorde' | 'refuse'; visa_numero: string; visa_debut: string; visa_fin: string; motif_refus: string }

export function DemandeurCard({ demande, d, index, alerte }: { demande: DemandeVisa; d: Demandeur; index: number; alerte?: string }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [draft, setDraft] = useState<DecisionDraft | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const aCompleter = !d.passeport_numero || !d.passeport_expiration || !d.date_naissance
  const pieces = demande.pieces?.[String(d.id)]
  const presentes = new Set<DocType>(pieces?.presentes ?? [])
  const a = age(d.date_naissance)
  const decision = d.decision ?? 'en_attente'
  const ferme = demande.statut === 'annule'

  const mDecision = useMutation({
    mutationFn: async (body: Record<string, any>) =>
      (await api.patch(`/demandes-visa/${demande.id}/demandeurs/${d.id}/decision`, body)).data as DemandeVisa,
    onSuccess: (next) => {
      qc.setQueryData(visaKeys.one(demande.id), next)
      qc.invalidateQueries({ queryKey: visaKeys.list })
      setDraft(null)
      toast.push({ title: 'Décision enregistrée', tone: 'success' })
    },
    onError: (err) => toast.push(toastErreur("La décision n'a pas pu être enregistrée", err)),
  })

  const open = (dec: DecisionDraft['decision']) => setDraft({
    decision: dec,
    visa_numero: d.visa_numero ?? '',
    visa_debut: (d.visa_debut ?? demande.date_voyage ?? '').slice(0, 10),
    visa_fin: (d.visa_fin ?? '').slice(0, 10),
    motif_refus: d.motif_refus ?? '',
  })

  return (
    <article className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-panel p-3.5">
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={fullName(d) || d.nom} widthClass="max-w-xl">
        <DemandeurForm demandeId={demande.id} d={d} onDone={() => setEditOpen(false)} />
      </Modal>
      <div className="flex gap-3">
        <Photo demandeId={demande.id} d={d} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400">Demandeur {index + 1}</div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">{fullName(d) || d.nom}</h3>
              <button type="button" onClick={() => setEditOpen(true)}
                className={cx('mt-0.5 inline-flex items-center gap-1 text-xs font-semibold hover:underline',
                  aCompleter ? 'text-[var(--ut-orange-texte)]' : 'text-gray-500 dark:text-gray-400')}>
                <Pencil size={11} /> {aCompleter ? 'Compléter la fiche' : 'Modifier la fiche'}
              </button>
            </div>
            <DecisionBadge decision={decision} />
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-300">
            {[
              d.date_naissance && `Né${d.sexe === 'F' ? 'e' : ''} le ${formatDateLong(d.date_naissance)}${a !== null ? ` (${a} ans)` : ''}`,
              d.lieu_naissance && `à ${d.lieu_naissance}`,
              d.nationalite,
            ].filter(Boolean).join(', ') || <span className="text-gray-500">Identité à compléter</span>}
          </div>
          {d.profession && <div className="text-xs text-gray-500 dark:text-gray-400">{d.profession}{d.situation_familiale ? `, ${d.situation_familiale}` : ''}</div>}
          <div className={cx('text-xs flex items-center gap-1.5', alerte ? 'text-amber-700 dark:text-amber-300 font-semibold' : 'text-gray-600 dark:text-gray-300')}>
            <BookUser size={12} className="shrink-0" />
            {d.passeport_numero ? <span className="font-mono">{d.passeport_numero}</span> : <span className="text-gray-500 dark:text-gray-400 font-normal">Passeport non renseigné</span>}
            {d.passeport_expiration && <span>(expire le {formatDateLong(d.passeport_expiration)})</span>}
            {alerte && <AlertTriangle size={12} className="shrink-0" aria-label={alerte} />}
          </div>
          {(d.telephone || d.email) && (
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-600 dark:text-gray-300">
              {d.telephone && <a href={`tel:${d.telephone}`} className="inline-flex items-center gap-1 hover:underline"><Phone size={11} /> {d.telephone}</a>}
              {d.email && <a href={`mailto:${d.email}`} className="inline-flex items-center gap-1 hover:underline truncate"><Mail size={11} /> {d.email}</a>}
            </div>
          )}
        </div>
      </div>

      {/* Pièces reçues pour ce demandeur */}
      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Pièces du demandeur">
        {CHECKLIST.map((t) => {
          const ok = presentes.has(t)
          return (
            <li key={t} className={cx(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border',
              ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
                 : 'border-black/[0.08] text-gray-500 dark:border-white/[0.1] dark:text-gray-400'
            )}>
              {ok ? <Check size={11} /> : <Circle size={9} />} {DOC_TYPE_LABEL[t]}
            </li>
          )
        })}
      </ul>

      {/* Décision */}
      {decision === 'accorde' && (d.visa_numero || d.visa_debut) && !draft && (
        <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">
          Visa {d.visa_numero ? <span className="font-mono font-semibold">{d.visa_numero}</span> : ''}
          {d.visa_debut && ` valable du ${formatDateShort(d.visa_debut)}`}{d.visa_fin && ` au ${formatDateShort(d.visa_fin)}`}
        </p>
      )}
      {decision === 'refuse' && d.motif_refus && !draft && (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">Motif : {d.motif_refus}</p>
      )}

      {draft ? (
        <form
          className="mt-3 space-y-3 rounded-xl border border-[#052468]/[0.12] bg-[#F8FAFD] p-3 dark:border-white/[0.1] dark:bg-white/[0.02]"
          onSubmit={(e) => {
            e.preventDefault()
            mDecision.mutate(draft.decision === 'accorde'
              ? { decision: 'accorde', visa_numero: draft.visa_numero.trim() || null, visa_debut: draft.visa_debut || null, visa_fin: draft.visa_fin || null }
              : { decision: 'refuse', motif_refus: draft.motif_refus.trim() || null })
          }}
        >
          <div className="text-sm font-bold text-gray-900 dark:text-gray-100">
            {draft.decision === 'accorde' ? 'Visa accordé' : 'Visa refusé'}
          </div>
          {draft.decision === 'accorde' ? (
            <GrilleChamps cols={3}>
              <Champ label="N° de visa" Icone={Hash} value={draft.visa_numero} onChange={(x) => setDraft({ ...draft, visa_numero: x })} />
              <Champ label="Valable du" type="date" value={draft.visa_debut} onChange={(x) => setDraft({ ...draft, visa_debut: x })} />
              <Champ label="Au" type="date" min={draft.visa_debut || undefined} value={draft.visa_fin} onChange={(x) => setDraft({ ...draft, visa_fin: x })} />
            </GrilleChamps>
          ) : (
            <Champ label="Motif du refus" Icone={StickyNote} placeholder="Par exemple : justificatifs financiers insuffisants" value={draft.motif_refus}
              onChange={(x) => setDraft({ ...draft, motif_refus: x })} />
          )}
          <div className="flex justify-end gap-2">
            <Button size="small" onClick={() => setDraft(null)}>Annuler</Button>
            <Button size="small" type="submit" variant="contained" disabled={mDecision.isPending}
              startIcon={mDecision.isPending ? <CircularProgress size={14} color="inherit" /> : <Check size={16} />}>Enregistrer</Button>
          </div>
        </form>
      ) : !ferme && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button size="small" variant="outlined" color="success" startIcon={<CheckCircle2 size={16} />} onClick={() => open('accorde')}>
            {decision === 'accorde' ? 'Modifier le visa' : 'Accordé'}
          </Button>
          <Button size="small" variant="outlined" color="error" startIcon={<XCircle size={16} />} onClick={() => open('refuse')}>
            {decision === 'refuse' ? 'Modifier le motif' : 'Refusé'}
          </Button>
          {decision !== 'en_attente' && (
            <Button size="small" disabled={mDecision.isPending} startIcon={<RotateCcw size={15} />} onClick={() => mDecision.mutate({ decision: 'en_attente' })} sx={{ color: 'text.secondary' }}>
              Remettre en attente
            </Button>
          )}
        </div>
      )}
    </article>
  )
}

export default DemandeurCard
