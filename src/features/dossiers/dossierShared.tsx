// src/features/dossiers/dossierShared.tsx
// Dossiers clients : regrouper les achats d'un client pour un même voyage.
// Chaque élément garde sa facture et le dossier additionne ; l'agence peut aussi les
// réunir en une seule facture, que le client reçoit et règle.
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import CircularProgress from '@mui/material/CircularProgress'
import { Car, Compass, FileText, FolderOpen, Hotel, Plane, Plus, Shield, Stamp, X } from '../../ui/icons'
import { Champ, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged } from '../../lib/helpers'
import type { ResumeEcheancier } from '../factures/echeancier'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { useAgency } from '../../hooks/useAgency'
import type { IconComponent } from '../../ui/icons/make'
import { errorMessage } from '../visas/visaShared'
import { dateFr } from '../voyages/voyageShared'
import type { Createur } from '../../ui/Createur'
import { toastErreur } from '../../lib/erreurs'

export type TypeElement = 'reservation' | 'visa' | 'inscription'
export type ElementDossier = {
  type: TypeElement; id: number; reference: string; sous_type: string; nature: string; libelle: string
  date: string | null; statut: string; annule: boolean; devis: boolean; montant: number
  facture: { id: number; numero: string; statut: string } | null
  facture_montant: number; paye: number; reste: number; sans_facture: boolean; lien: string; cree_le: string | null
  dossier?: { id: number; reference: string; titre: string | null } | null
}
export type Totaux = {
  elements: number; actifs: number; facture: number; paye: number; reste: number
  sans_facture: { nombre: number; montant: number }; devis: { nombre: number; montant: number }; premier_depart: string | null
}
export type ClientDossier = { id: number; nom: string; prenom: string | null; telephone: string | null; email?: string | null; deleted_at?: string | null }
export type DossierResume = {
  id: number; reference: string; titre: string | null; notes: string | null; client_id: number; client: ClientDossier | null
  created_at: string; contenu: Record<string, number>; totaux: Totaux; createur?: Createur | null
}
/** La facture unique du dossier, quand l'agence l'a créée. */
export type FactureDuDossier = {
  id: number; numero: string; date: string | null; total: number; paye: number; reste: number
  etat: 'impayee' | 'partielle' | 'payee' | 'annulee' | 'brouillon'; lignes: number; echeancier: ResumeEcheancier
}
export type DossierDetail = DossierResume & {
  elements: ElementDossier[]
  facture?: FactureDuDossier | null
  /** Achats facturés qui pourraient rejoindre une facture unique. */
  a_regrouper?: number
}
export type Suggestion = { cle: string; jour: string; client: ClientDossier | null; titre: string | null; montant: number; elements: ElementDossier[] }
/** Ce que les fiches réservation, visa et inscription reçoivent de leur dossier. */
export type DossierLien = { id: number; reference: string; titre: string | null } | null | undefined

export const dk = {
  tous: ['dossiers'] as const,
  un: (id: number | string) => ['dossiers', 'un', String(id)] as const,
  suggestions: ['dossiers', 'suggestions'] as const,
}

/** Après un rattachement : le dossier, ses listes et les fiches des éléments sont relus. */
export function useRafraichirDossiers() {
  const qc = useQueryClient()
  return () => {
    for (const k of ['dossiers', 'reservation', 'reservations', 'demande-visa', 'demandes-visa', 'inscriptions']) qc.invalidateQueries({ queryKey: [k] })
  }
}

export const nomClient = (c?: Pick<ClientDossier, 'nom' | 'prenom'> | null) => (c ? [c.prenom, c.nom].filter(Boolean).join(' ') : '') || 'Client supprimé'
export const nomDossier = (d: { titre: string | null; client?: ClientDossier | null }) => d.titre || `Dossier de ${nomClient(d.client)}`

const ICONES: Record<string, IconComponent> = {
  billet_avion: Plane, hotel: Hotel, voiture: Car, assurance: Shield, visa: Stamp, voyage: Compass,
}
const NATURES_PLURIEL: Record<string, [string, string]> = {
  billet_avion: ['billet', 'billets'], hotel: ['hôtel', 'hôtels'], voiture: ['voiture', 'voitures'], assurance: ['assurance', 'assurances'],
  visa: ['visa', 'visas'], voyage: ['voyage', 'voyages'],
}

export function IconeElement({ sousType, size = 16, className }: { sousType: string; size?: number; className?: string }) {
  const I = ICONES[sousType] ?? FileText
  return <I size={size} className={className} />
}

/** « 2 billets, 1 hôtel, 1 visa » */
export function contenuTexte(contenu: Record<string, number>) {
  return Object.entries(contenu).map(([k, n]) => `${n} ${(NATURES_PLURIEL[k] ?? [k, k])[n > 1 ? 1 : 0]}`).join(', ')
}

const pill = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap'
export function EtatElement({ e }: { e: ElementDossier }) {
  if (e.annule) return <span className={cx(pill, 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300')}>Annulé</span>
  if (e.devis) return <span className={cx(pill, 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200')}>{e.type === 'inscription' ? "Liste d'attente" : 'Devis'}</span>
  if (e.sans_facture) return <span className={cx(pill, 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200')}>Sans facture</span>
  if (e.facture_montant > 0 && e.reste <= 0.5) return <span className={cx(pill, 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300')}>Payé</span>
  return null
}

/** Une ligne d'élément : nature, libellé, date, référence, montant et reste. */
export function ElementLigne({ e, lien = true, apres }: { e: ElementDossier; lien?: boolean; apres?: React.ReactNode }) {
  const corps = (
    <>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.06] dark:text-[var(--ut-bleu)]">
        <IconeElement sousType={e.sous_type} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cx('text-sm font-semibold text-gray-900 dark:text-gray-100', lien && 'group-hover:underline')}>{e.nature}{e.libelle && `, ${e.libelle}`}</span>
          <EtatElement e={e} />
        </span>
        <span className="block text-xs text-gray-500 dark:text-gray-400">{[e.date && dateFr(e.date), e.reference].filter(Boolean).join(', ')}</span>
      </span>
      <span className="text-right shrink-0">
        <span className={cx('block text-sm font-semibold tabular-nums', e.annule ? 'text-gray-500 line-through' : 'text-gray-900 dark:text-gray-100')}>{money(e.montant)}</span>
        {!e.annule && e.reste > 0.5 && <span className="block text-xs font-medium tabular-nums text-red-600 dark:text-red-400">Reste {money(e.reste)}</span>}
      </span>
    </>
  )
  return (
    <div className={cx('flex items-start gap-3 px-4 py-3', e.annule && 'opacity-70')}>
      {lien ? <Link to={e.lien} className="group flex min-w-0 flex-1 items-start gap-3 focus:outline-none focus-visible:underline">{corps}</Link> : <div className="flex min-w-0 flex-1 items-start gap-3">{corps}</div>}
      {apres}
    </div>
  )
}

/** Facturé, payé, reste : la même règle que partout (factures émises, moins ce qui est reçu). */
export function TotauxDossier({ t }: { t: Totaux }) {
  const pct = t.facture > 0 ? Math.min(100, Math.round((t.paye / t.facture) * 100)) : 0
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div><dt className="text-xs text-gray-500 dark:text-gray-400">Facturé</dt><dd className="font-bold tabular-nums text-gray-900 dark:text-gray-100">{money(t.facture)}</dd></div>
        <div><dt className="text-xs text-gray-500 dark:text-gray-400">Encaissé</dt><dd className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{money(t.paye)}</dd></div>
        <div><dt className="text-xs text-gray-500 dark:text-gray-400">Reste à payer</dt><dd className={cx('font-semibold tabular-nums', t.reste > 0.5 ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400')}>{money(t.reste)}</dd></div>
      </dl>
      {t.facture > 0 && <div className="h-1.5 rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden" aria-hidden="true"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>}
    </div>
  )
}

/* ── Sur les fiches réservation, visa et inscription ─────────────────────── */

/**
 * Le dossier de l'élément, ou un bouton pour l'y ranger : dans un dossier existant du
 * client, ou dans un nouveau dossier.
 */
export function DossierBloc({ type, id, clientId, dossier, className }: {
  type: TypeElement; id: number; clientId: number | null | undefined; dossier: DossierLien; className?: string
}) {
  const toast = useToast()
  const rafraichir = useRafraichirDossiers()
  const { hasModule } = useAgency()
  const [choisir, setChoisir] = useState(false)
  const retirer = useMutation({
    mutationFn: async () => api.delete(`/dossiers/${dossier!.id}/elements/${type}/${id}`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Retiré du dossier', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("L'achat n'a pas pu être retiré du dossier", e)),
  })
  // Dossiers client : formule Pro et plus. Rien à ranger ailleurs qu'en Pro.
  if (!clientId || !hasModule('dossiers')) return null

  return (
    <div className={cx('flex flex-wrap items-center gap-x-2 gap-y-1 text-sm', className)}>
      <FolderOpen size={15} className="text-[var(--ut-orange-texte)] shrink-0" />
      {dossier ? (
        <>
          <span className="text-gray-600 dark:text-gray-300">Dossier</span>
          <Link to={`/dossiers/${dossier.id}`} className="font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline min-h-9 sm:min-h-0 inline-flex items-center">{dossier.titre || dossier.reference}</Link>
          <button type="button" className="inline-flex items-center gap-0.5 text-xs text-gray-500 hover:text-red-600 dark:text-gray-400 min-h-9 sm:min-h-0" disabled={retirer.isPending}
            onClick={() => retirer.mutate()} aria-label="Retirer du dossier"><X size={13} /> Retirer</button>
        </>
      ) : (
        <button type="button" className="font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline min-h-9 sm:min-h-0 inline-flex items-center gap-1" onClick={() => setChoisir(true)}>
          <Plus size={14} /> Ranger dans un dossier
        </button>
      )}
      <Modal open={choisir} onClose={() => setChoisir(false)} title="Ranger dans un dossier" widthClass="max-w-lg" guardUnsaved={false}>
        {choisir && <ChoisirDossier type={type} id={id} clientId={clientId} onDone={() => setChoisir(false)} />}
      </Modal>
    </div>
  )
}

function ChoisirDossier({ type, id, clientId, onDone }: { type: TypeElement; id: number; clientId: number; onDone: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirDossiers()
  const [titre, setTitre] = useState('')
  const [erreur, setErreur] = useState('')
  const q = useQuery({
    queryKey: [...dk.tous, 'client', clientId],
    queryFn: async () => normalizePaged((await api.get('/dossiers', { params: { client_id: clientId, per_page: 30 } })).data).items as DossierResume[],
  })
  const ranger = useMutation({
    mutationFn: async (dossierId: number | null) => dossierId
      ? (await api.post(`/dossiers/${dossierId}/elements`, { elements: [{ type, id }] })).data
      : (await api.post('/dossiers', { client_id: clientId, titre: titre.trim() || null, elements: [{ type, id }] })).data,
    onSuccess: (d: DossierDetail) => { rafraichir(); toast.push({ title: `Rangé dans ${nomDossier(d)}`, tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "L'achat n'a pas pu être rangé dans le dossier.")),
  })
  const dossiers = q.data ?? []

  return (
    <div className="space-y-5 text-sm">
      {q.isLoading ? <p className="inline-flex items-center gap-2 text-gray-500 dark:text-gray-400"><CircularProgress size={16} color="inherit" /> Chargement des dossiers du client</p>
        : dossiers.length > 0 && (
          <div>
            <p className="label">Dossiers de ce client</p>
            <ul className="divide-y divide-[#052468]/[0.07] overflow-hidden rounded-xl border border-[#052468]/[0.12] dark:divide-white/[0.07] dark:border-white/[0.1]">
              {dossiers.map((d) => (
                <li key={d.id}>
                  <button type="button" disabled={ranger.isPending} onClick={() => ranger.mutate(d.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#052468]/[0.04] disabled:opacity-50 dark:hover:bg-white/[0.04]">
                    <span className="min-w-0"><span className="block truncate font-semibold text-gray-900 dark:text-gray-100">{nomDossier(d)}</span>
                      <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{d.reference}{Object.keys(d.contenu).length > 0 && `, ${contenuTexte(d.contenu)}`}{d.totaux.premier_depart && `, départ ${dateFr(d.totaux.premier_depart)}`}</span></span>
                    <span className="shrink-0 text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">Choisir</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      <form noValidate onSubmit={(e) => { e.preventDefault(); ranger.mutate(null) }}>
        <div className="space-y-4">
          <Champ label={dossiers.length ? 'Ou un nouveau dossier' : 'Nouveau dossier'} Icone={FolderOpen} maxLength={150}
            placeholder="Par exemple « Famille Diop, Paris août »" value={titre} onChange={setTitre}
            aide="Sans nom, le dossier prend celui de ses éléments." />
          <ErreurFormulaire>{erreur}</ErreurFormulaire>
        </div>
        <PiedFormulaire onAnnuler={onDone} annuler="Fermer" enCours={ranger.isPending} IconeAction={Plus} libelle="Créer le dossier" />
      </form>
    </div>
  )
}

