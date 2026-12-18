// src/features/visas/visaShared.tsx
// Référentiel partagé des demandes de visa (aligné avec App\Models\DemandeVisa côté API).
import React from 'react'
import { CheckCircle2, Clock, XCircle } from '../../ui/icons'
import { cx } from '../../lib/helpers'
import { Etat, type TonEtat } from '../../ui/Liste'
import type { DossierLien } from '../dossiers/dossierShared'
import type { Createur } from '../../ui/Createur'

export type VisaStatut = 'constitution' | 'depose' | 'en_traitement' | 'decide' | 'restitue' | 'annule'
export type Decision = 'en_attente' | 'accorde' | 'refuse'
export type DocType = 'passeport' | 'photo_identite' | 'justificatif_voyage' | 'formulaire' | 'autre'
export type DocStatut = 'en_attente' | 'recu' | 'valide' | 'rejete'

export type Demandeur = {
  id?: number
  position?: number
  nom: string
  prenom?: string | null
  sexe?: 'M' | 'F' | null
  date_naissance?: string | null
  lieu_naissance?: string | null
  nationalite?: string | null
  profession?: string | null
  situation_familiale?: string | null
  telephone?: string | null
  email?: string | null
  adresse?: string | null
  passeport_numero?: string | null
  passeport_delivrance?: string | null
  passeport_expiration?: string | null
  passeport_lieu?: string | null
  decision?: Decision
  visa_numero?: string | null
  visa_debut?: string | null
  visa_fin?: string | null
  motif_refus?: string | null
  notes?: string | null
  has_photo?: boolean
}

export type VisaDoc = {
  id: number
  demande_visa_id: number | null
  demandeur_id: number | null
  client_id: number | null
  type: DocType
  label: string | null
  statut: DocStatut
  original_name: string | null
  mime_type: string | null
  size: number | null
  notes: string | null
  depose_par_client?: boolean
  motif_rejet?: string | null
  created_at: string | null
}

export type ClientLite = { id: number; nom?: string | null; prenom?: string | null; telephone?: string | null; email?: string | null }

export type DemandeVisa = {
  id: number
  createur?: Createur | null
  reference: string | null
  client_id: number | null
  dossier?: DossierLien
  client: ClientLite | null
  pays_destination: string
  type_visa: string | null
  date_voyage: string | null
  date_retour: string | null
  duree_sejour: string | null
  statut: VisaStatut
  date_depot: string | null
  date_decision: string | null
  date_restitution: string | null
  frais_consulaires: number
  frais_service: number
  montant_total: number
  /** TVA de l'agence sur ses frais de service, comprise dans le total */
  montant_tva?: number | null
  tva_taux?: number | null
  /** Interne : jamais montré au client */
  fournisseur_id?: number | null
  fournisseur_nom?: string | null
  notes: string | null
  demandeurs: Demandeur[]
  demandeurs_count?: number
  documents_count?: number
  documents?: VisaDoc[]
  facture?: { id: number; numero: string; statut: string; montant_total: number; date_facture: string | null } | null
  paiements?: Array<{ id: number; montant: number; mode_paiement: string; reference: string | null; date_paiement: string | null; statut: string }>
  paye?: number
  reste?: number
  alertes?: Array<{ demandeur_id: number; message: string }>
  pieces?: Record<string, { requises: DocType[]; presentes: DocType[] }>
  created_at?: string | null
}

/** Étapes du dossier, dans l'ordre (annulée à part). */
export const STATUTS: { value: VisaStatut; label: string }[] = [
  { value: 'constitution', label: 'Constitution' },
  { value: 'depose', label: 'Déposé' },
  { value: 'en_traitement', label: 'En traitement' },
  { value: 'decide', label: 'Décision rendue' },
  { value: 'restitue', label: 'Restitué' },
  { value: 'annule', label: 'Annulé' },
]
export const STATUT_LABEL = Object.fromEntries(STATUTS.map((s) => [s.value, s.label])) as Record<VisaStatut, string>

export const STATUT_TONE: Record<VisaStatut, string> = {
  constitution: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-200',
  depose: 'bg-[#265EF2]/15 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]',
  en_traitement: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  decide: 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]',
  restitue: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  annule: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
}

export const TYPES_VISA: { value: string; label: string }[] = [
  { value: 'tourisme', label: 'Tourisme' },
  { value: 'affaires', label: 'Affaires' },
  { value: 'visite_familiale', label: 'Visite familiale' },
  { value: 'etudes', label: 'Études' },
  { value: 'travail', label: 'Travail' },
  { value: 'transit', label: 'Transit' },
  { value: 'religieux', label: 'Religieux' },
  { value: 'medical', label: 'Médical' },
  { value: 'autre', label: 'Autre' },
]
export const typeVisaLabel = (v?: string | null) => TYPES_VISA.find((t) => t.value === v)?.label ?? (v || '')

export const DECISION_LABEL: Record<Decision, string> = { en_attente: 'En attente', accorde: 'Accordé', refuse: 'Refusé' }

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  passeport: 'Passeport',
  photo_identite: "Photo d'identité",
  justificatif_voyage: 'Justificatif de voyage',
  formulaire: 'Formulaire',
  autre: 'Autre',
}
export const CHECKLIST: DocType[] = ['passeport', 'photo_identite', 'justificatif_voyage', 'formulaire']

export const DOC_STATUT_LABEL: Record<DocStatut, string> = { en_attente: 'En attente', recu: 'Reçu', valide: 'Validé', rejete: 'Rejeté' }
export const DOC_STATUT_TONE: Record<DocStatut, string> = {
  en_attente: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  recu: 'bg-[#265EF2]/15 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]',
  valide: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  rejete: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
}

export const fullName = (p?: { nom?: string | null; prenom?: string | null } | null) =>
  [p?.prenom, p?.nom].filter(Boolean).join(' ').trim()

const TONS_VISA: Record<VisaStatut, TonEtat> = { constitution: 'ambre', depose: 'ciel', en_traitement: 'marine', decide: 'orange', restitue: 'vert', annule: 'gris' }

/** L'étape du dossier dans les listes et les fiches : une pastille Material. */
export function EtapeVisa({ statut, className }: { statut: VisaStatut; className?: string }) {
  return <Etat ton={TONS_VISA[statut] ?? 'gris'} className={className}>{STATUT_LABEL[statut] ?? statut}</Etat>
}

export function StatutBadge({ statut, className }: { statut: VisaStatut; className?: string }) {
  return (
    <span className={cx('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap', STATUT_TONE[statut] ?? STATUT_TONE.constitution, className)}>
      {STATUT_LABEL[statut] ?? statut}
    </span>
  )
}

export function DecisionBadge({ decision }: { decision: Decision }) {
  const map = {
    en_attente: { icon: <Clock size={12} />, tone: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300' },
    accorde: { icon: <CheckCircle2 size={12} />, tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
    refuse: { icon: <XCircle size={12} />, tone: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' },
  }[decision] ?? { icon: null, tone: '' }
  return (
    <span className={cx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap', map.tone)}>
      {map.icon} {DECISION_LABEL[decision] ?? decision}
    </span>
  )
}

/** Résumé des décisions : « 2 accordés, 1 refusé, 1 en attente ». */
export function decisionsSummary(list: Pick<Demandeur, 'decision'>[]): string {
  const c = { accorde: 0, refuse: 0, en_attente: 0 }
  list.forEach((d) => { c[(d.decision ?? 'en_attente') as Decision]++ })
  return [
    c.accorde && `${c.accorde} accordé${c.accorde > 1 ? 's' : ''}`,
    c.refuse && `${c.refuse} refusé${c.refuse > 1 ? 's' : ''}`,
    c.en_attente && `${c.en_attente} en attente`,
  ].filter(Boolean).join(', ')
}

export function formatBytes(bytes?: number | null) {
  if (!bytes || bytes <= 0) return '—'
  const units = ['o', 'Ko', 'Mo', 'Go']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  window.URL.revokeObjectURL(url)
}

export function errorMessage(err: any, fallback: string): string {
  const errors = err?.response?.data?.errors
  if (errors && typeof errors === 'object') {
    const first = Object.values(errors).flat()[0]
    if (first) return String(first)
  }
  return err?.response?.data?.message || fallback
}
