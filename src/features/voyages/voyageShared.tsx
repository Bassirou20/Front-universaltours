// src/features/voyages/voyageShared.tsx
// Types, appels et petits éléments communs du module Voyages
// (programmes, départs, inscriptions), séparé des réservations.
import React from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import { Compass, Minus, Plus } from '../../ui/icons'
import { api } from '../../lib/axios'
import { afficherPdf, nomDuFichier } from '../../lib/pdfOnglet'
import { cx, money } from '../../lib/helpers'
import { EnteteListe, Etat, type TonEtat } from '../../ui/Liste'
import type { DossierLien } from '../dossiers/dossierShared'
import type { Createur } from '../../ui/Createur'
import { LogoMode } from '../../ui/Logos'
import type { GroupeVoyageurs, Prestation } from './prestationShared'

export type InscriptionStatut = 'inscrit' | 'attente' | 'annulee'
export type Tarif = { id: number; libelle: string; prix: number; personnes: number; actif: boolean; prix_base?: number }
export type VoyageLite = { id: number; nom: string; categorie: string; sur_mesure?: boolean; destination?: string | null; duree?: string | null; passeport_requis?: boolean }
export type Depart = {
  id: number; voyage_id: number; date_depart: string; date_retour: string | null; date_limite: string | null; rendez_vous: string | null
  statut: 'ouvert' | 'ferme' | 'annule'; prive: boolean; passe: boolean; notes: string | null; prix: Record<string, number>
  places: number | null; prises: number; restantes: number | null; en_attente: number
  voyage?: VoyageLite | null; vendu?: number; reste?: number
  /** Paiement en plusieurs fois proposé à chaque inscription. */
  plan_paiement?: PartPlan[]
  /** Nom et téléphone à joindre pendant le voyage, imprimés dans le carnet. */
  contact_sur_place?: string | null
  /** Prestations à réserver et déjà réservées (liste des départs). */
  production?: { total: number; reservees: number }
}
export type PartPlan = { pourcentage: number; quand: 'inscription' | 'avant_depart'; jours: number | null }
export type Affiche = { id: number; voyage_id: number; depart_id: number | null; nom: string; taille: number; largeur: number; hauteur: number }
export type Voyage = VoyageLite & {
  createur?: Createur | null
  affiches?: Affiche[]; affiche_id?: number | null; accroche?: string | null
  description: string | null; inclus: string | null; conditions: string | null; actif: boolean
  programme?: { titre: string; texte: string; photos?: string[] }[] | null; infos_pratiques?: string | null
  tarifs: Tarif[]; departs?: Depart[]; prix_min?: number | null; prochain_depart?: Depart | null; departs_a_venir?: number
}
export type InscriptionLigne = {
  id: number; reference: string; statut: InscriptionStatut; nb_places: number; detail: string
  montant_total: number; montant_du: number; paye: number; reste: number
  client: { id: number; nom: string; telephone: string | null } | null
  depart: { id: number; date_depart: string; statut: string; voyage: VoyageLite | null } | null
  voyageurs: string[]; place_gardee_jusqu_au: string | null; created_at: string
  /** Ce que le client doit verser ensuite (page du départ). */
  prochaine_echeance?: { date: string; montant: number; en_retard: boolean } | null
}
export type DepartDetail = Depart & {
  tarifs: Tarif[]; motif_annulation: string | null; inscriptions: InscriptionLigne[]
  bilan: { vendu: number; encaisse: number; reste: number; couts: number | null; benefice: number | null }
  depenses: { id: number; date_depense: string; categorie: string; libelle: string; fournisseur_nom: string | null; montant: number | string; statut: string }[]
  module_depenses: boolean
  voyageurs: GroupeVoyageurs[]; prestations: Prestation[]
  /** Ce qui peut être repris sans rien retaper : coûts déjà saisis, départ précédent. */
  reprise: { couts: number; precedent: { date_depart: string; nombre: number } | null }
}
export type Voyageur = { id?: number; nom: string; prenom: string | null; telephone: string | null; date_naissance: string | null; passeport_numero: string | null; passeport_expiration?: string | null; nationalite?: string | null; remarques: string | null }
export type Inscription = {
  id: number; reference: string; statut: InscriptionStatut; nb_places: number; remise: number; montant_total: number; montant_du: number
  penalite: number; notes: string | null; place_gardee_jusqu_au: string | null; annulee_le: string | null; motif_annulation: string | null
  client_id: number; client: { id: number; nom: string; prenom: string | null; telephone: string | null; email: string | null; date_naissance?: string | null; passeport_numero?: string | null; passeport_expiration?: string | null } | null
  lignes: { id: number; tarif_id: number | null; libelle: string; prix_unitaire: number; personnes: number; quantite: number }[]
  voyageurs: Voyageur[]; depart: (Depart & { voyage: (VoyageLite & { inclus: string | null }) | null }) | null
  createur: Createur | null; created_at: string; dossier?: DossierLien
  facture: { id: number; numero: string; statut: string; montant_total: number } | null
  paiements: { id: number; montant: number | string; mode_paiement: string; reference: string | null; date_paiement: string; statut: string; notes: string | null }[]
  paye: number; reste: number
  /** Prestations déjà dans le carnet de voyage, et celles qui attendent d'être réservées. */
  carnet?: { reservees: number; a_reserver: string[] } | null
}

export const vk = {
  voyages: ['voyages'] as const,
  departs: ['departs'] as const,
  inscriptions: ['inscriptions'] as const,
  voyage: (id: number | string) => ['voyages', 'un', String(id)] as const,
  depart: (id: number | string) => ['departs', 'un', String(id)] as const,
  inscription: (id: number | string) => ['inscriptions', 'un', String(id)] as const,
}

/** Après une écriture : tout ce qui montre des places ou de l'argent est relu. */
export function useRafraichir() {
  const qc = useQueryClient()
  return () => {
    for (const k of ['voyages', 'departs', 'inscriptions', 'factures', 'paiements', 'depenses', 'avoirs', 'avoir-detail', 'dashboard', 'clients', 'client-resume', 'client-solde-avoir', 'notifications', 'dossiers', 'rappels', 'taches']) {
      qc.invalidateQueries({ queryKey: [k] })
    }
  }
}

/** Moyens de paiement, avec leur logo (Wave, Orange Money, Mixx by Yas, Visa et Mastercard). « free_money » s'affiche Mixx by Yas. */
export const MODES = ([
  ['especes', 'Espèces'], ['wave', 'Wave'], ['orange_money', 'Orange Money'], ['free_money', 'Mixx by Yas'],
  ['virement', 'Virement'], ['carte', 'Carte bancaire'], ['cheque', 'Chèque'], ['avoir', 'Avoir client'],
] as const).map(([value, label]) => ({ value: value as string, label: label as string, logo: <LogoMode mode={value} taille={18} /> }))
export const modeLabel = (m: string) => MODES.find((x) => x.value === m)?.label ?? m
/** Modes d'un remboursement ou d'un paiement noté hors facture : sans l'avoir. */
export const MODES_SANS_AVOIR = MODES.filter((x) => x.value !== 'avoir')

/** « sam. 12 déc. 2026 » */
export const dateFr = (iso?: string | null, annee = true) =>
  iso ? new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: annee ? 'numeric' : undefined }) : ''
export const auj = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** « aujourd'hui », « demain », « dans 12 jours », « il y a 3 jours » */
export function delai(iso?: string | null) {
  if (!iso) return ''
  const t = new Date(); t.setHours(0, 0, 0, 0)
  const j = Math.round((new Date(iso.slice(0, 10) + 'T00:00:00').getTime() - t.getTime()) / 86_400_000)
  if (j === 0) return "aujourd'hui"
  if (j === 1) return 'demain'
  if (j === -1) return 'hier'
  return j > 0 ? `dans ${j} jours` : `il y a ${-j} jours`
}

/** Retour à la page précédente, ou à la liste si la page a été ouverte par un lien. */
export function useRetour(liste: string) {
  const navigate = useNavigate()
  return () => (Number(window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(liste))
}

/**
 * Avoir du client : son solde, s'il est encore en route, et les modes de paiement à proposer.
 * Tant que le solde charge, « Avoir » reste dans la liste : sans cela il n'apparaissait qu'après
 * toutes les autres requêtes de la page, parfois plus de dix secondes plus tard.
 */
export function useAvoirClient(clientId?: number | null) {
  const q = useQuery({
    queryKey: ['client-solde-avoir', clientId],
    queryFn: async () => Number((await api.get(`/clients/${clientId}/solde-avoir`)).data?.solde ?? 0),
    enabled: !!clientId, staleTime: 10_000,
  })
  const chargement = !!clientId && q.isPending
  const solde = q.data ?? 0
  const options = MODES
    .filter((m) => m.value !== 'avoir' || (!!clientId && (chargement || solde > 0)))
    .map((m) => (m.value === 'avoir' ? { ...m, label: chargement ? 'Avoir client' : `Avoir (${money(solde)})` } : m))
  return { solde, chargement, options }
}

export function useSoldeAvoir(clientId?: number | null) {
  return useAvoirClient(clientId).solde
}

/** Place gardée sans aucun acompte, délai dépassé. */
export const placeEnRetard = (i: Pick<InscriptionLigne, 'statut' | 'paye' | 'montant_du' | 'place_gardee_jusqu_au'>) =>
  i.statut === 'inscrit' && i.paye <= 0 && i.montant_du > 0 && !!i.place_gardee_jusqu_au && new Date(i.place_gardee_jusqu_au) < new Date()

/** Message de confirmation au client (WhatsApp). */
export function messageClient(i: Inscription) {
  const inclus = (i.depart?.voyage?.inclus ?? '').split(/\r?\n/).map((l) => l.replace(/^\s*[-*•–]\s*/, '').trim()).filter(Boolean)
  return [
    `Bonjour ${i.client?.prenom || i.client?.nom || ''},`, '',
    i.statut === 'attente' ? `Vous êtes en liste d'attente pour « ${i.depart?.voyage?.nom} ».` : `Votre inscription à « ${i.depart?.voyage?.nom} » est enregistrée (${i.reference}).`,
    `Départ : ${dateFr(i.depart?.date_depart)}${i.depart?.rendez_vous ? `, ${i.depart.rendez_vous}` : ''}`,
    `Personnes : ${i.lignes.map((l) => `${l.libelle} (${l.quantite})`).join(', ')}`,
    ...(inclus.length ? [`Inclus : ${inclus.join(', ')}`] : []),
    ...(i.statut === 'inscrit' ? [`Total : ${money(i.montant_total)}`, i.reste > 0 ? `Reste à payer : ${money(i.reste)}` : 'Tout est payé, merci.'] : []),
  ].join('\n')
}

/** `avant` : ce qu'il faut enregistrer d'abord. L'onglet s'ouvre dès le clic, sinon le navigateur le bloque. */
export async function ouvrirPdf(url: string, avant?: () => Promise<unknown>, secours = 'Document') {
  const onglet = window.open('', '_blank')
  try {
    await avant?.()
    const res = await api.get(url, { responseType: 'blob' })
    // Le nom vient de l'API (« Facture FAC-… - client.pdf ») : il reste quand on enregistre le PDF
    await afficherPdf(onglet, res.data, nomDuFichier(res.headers?.['content-disposition'], secours))
  } catch (e) {
    onglet?.close()
    throw e
  }
}

/** Carte à contour, comme les sections des fiches (SectionFiche). */
export const carte = 'rounded-xl border border-[#052468]/[0.1] bg-white dark:border-white/[0.1] dark:bg-transparent'
/** Rangée de pastilles défilante, sans barre de défilement */
export const rangee = 'flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
export const titreCarte = 'text-[15px] font-bold text-[var(--ut-navy)] dark:text-white'
export const chip = (active: boolean) => cx(
  'shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors min-h-9 sm:min-h-0',
  active ? 'bg-[#265EF2] text-white border-transparent dark:bg-[var(--ut-bleu)] dark:text-[#052468]'
    : 'border-black/[0.08] dark:border-white/[0.12] text-gray-600 dark:text-gray-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]')
const pill = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap'
const VERT = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
const AMBRE = 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'
const ROUGE = 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
const GRIS = 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'
const MARINE_DOUX = 'bg-[#052468]/[0.07] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]'

export function SkeletonListe({ rows = 6 }: { rows?: number }) {
  return (
    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]" aria-label="Chargement">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex items-center gap-4 px-4 py-3.5">
          <div className="flex-1 space-y-2"><div className="h-3.5 w-1/2 rounded bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" /><div className="h-2.5 w-1/3 rounded bg-black/[0.04] dark:bg-white/[0.05] animate-pulse" /></div>
          <div className="h-4 w-20 rounded bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" />
        </li>
      ))}
    </ul>
  )
}

export function Categorie({ nom }: { nom: string }) {
  return <span className={cx(pill, MARINE_DOUX)}>{nom}</span>
}

export function InscriptionBadge({ statut }: { statut: InscriptionStatut }) {
  const [t, l] = statut === 'inscrit' ? [VERT, 'Inscrit'] : statut === 'attente' ? [AMBRE, "Liste d'attente"] : [GRIS, 'Annulée']
  return <span className={cx(pill, t)}>{l}</span>
}

/** État d'une inscription dans les listes : un point et un mot. */
export function EtatInscription({ statut, className }: { statut: InscriptionStatut; className?: string }) {
  const [t, l]: [TonEtat, string] = statut === 'inscrit' ? ['vert', 'Inscrit'] : statut === 'attente' ? ['ambre', "Liste d'attente"] : ['gris', 'Annulée']
  return <Etat ton={t} className={className}>{l}</Etat>
}

/** État d'un départ dans les listes : un point et un mot. */
export function EtatDepart({ d, className }: { d: Pick<Depart, 'statut' | 'passe' | 'restantes' | 'places' | 'prive'>; className?: string }) {
  const [t, l]: [TonEtat, string] = d.statut === 'annule' ? ['rouge', 'Annulé'] : d.passe ? ['gris', 'Passé'] : d.statut === 'ferme' ? ['gris', 'Fermé']
    : d.restantes === 0 ? ['rouge', 'Complet']
      : d.restantes !== null && d.places && d.restantes <= Math.max(2, d.places * 0.1) ? ['ambre', 'Presque complet']
        : d.prive ? ['ciel', 'Date privée'] : ['vert', 'Ouvert']
  return <Etat ton={t} className={className}>{l}</Etat>
}

export function DepartBadge({ d }: { d: Pick<Depart, 'statut' | 'passe' | 'restantes' | 'places' | 'prive'> }) {
  const [t, l] = d.statut === 'annule' ? [ROUGE, 'Annulé'] : d.passe ? [GRIS, 'Passé'] : d.statut === 'ferme' ? [GRIS, 'Fermé']
    : d.restantes === 0 ? [ROUGE, 'Complet']
      : d.restantes !== null && d.places && d.restantes <= Math.max(2, d.places * 0.1) ? [AMBRE, 'Presque complet']
        : d.prive ? [MARINE_DOUX, 'Date privée'] : [VERT, 'Ouvert']
  return <span className={cx(pill, t)}>{l}</span>
}

export function Places({ d, className }: { d: Pick<Depart, 'places' | 'prises' | 'restantes' | 'en_attente'>; className?: string }) {
  return (
    <div className={cx('min-w-[112px]', className)}>
      <div className="text-xs text-gray-600 dark:text-gray-300 tabular-nums">
        {d.places === null ? `${pluriel(d.prises, 'place')} prise${d.prises > 1 ? 's' : ''}` : <><span className="font-semibold text-gray-900 dark:text-gray-100">{d.restantes}</span> libre{(d.restantes ?? 0) > 1 ? 's' : ''} sur {d.places}</>}
        {d.en_attente > 0 && <span className="text-amber-700 dark:text-amber-300">, {d.en_attente} en attente</span>}
      </div>
      {d.places !== null && (
        <div className="mt-1 h-1.5 rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden" aria-hidden="true">
          <div className={cx('h-full rounded-full', d.restantes === 0 ? 'bg-red-500' : 'bg-[#265EF2] dark:bg-[#7D9CF7]')} style={{ width: `${Math.min(100, Math.round((d.prises / Math.max(1, d.places)) * 100))}%` }} />
        </div>
      )}
    </div>
  )
}

export function Reglement({ i }: { i: Pick<InscriptionLigne, 'statut' | 'montant_du' | 'paye' | 'reste'> }) {
  if (i.statut === 'attente') return <span className="text-xs text-gray-500 dark:text-gray-400">Pas encore facturée</span>
  if (i.montant_du <= 0) return <span className="text-xs text-gray-500">{i.statut === 'annulee' ? 'Rien à payer' : 'Offert'}</span>
  return (
    <span className={cx('text-xs tabular-nums', i.reste <= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'font-medium text-[var(--ut-orange-texte)]')}>
      {i.reste <= 0 ? (i.statut === 'annulee' ? 'Pénalité payée' : 'Payé') : i.paye > 0 ? `Reste ${money(i.reste)}` : 'Non payé'}
    </span>
  )
}

/** Compteur + et - */
export function Quantite({ value, onChange, label, min = 0 }: { value: number; onChange: (n: number) => void; label: string; min?: number }) {
  const b = { minWidth: 40, width: 40, height: 40, p: 0 }
  return (
    <span className="inline-flex items-center gap-1.5">
      <Button variant="outlined" sx={b} disabled={value <= min} aria-label={`Retirer : ${label}`} onClick={() => onChange(Math.max(min, value - 1))}><Minus size={18} /></Button>
      <TextField size="small" value={value} sx={{ width: 56 }}
        onChange={(e) => onChange(Math.min(500, Math.max(min, Number(e.target.value.replace(/\D/g, '') || 0))))}
        slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `Nombre : ${label}`, className: 'text-center tabular-nums' } }} />
      <Button variant="outlined" sx={b} aria-label={`Ajouter : ${label}`} onClick={() => onChange(Math.min(500, value + 1))}><Plus size={18} /></Button>
    </span>
  )
}

/** En-tête commun : titre, trois onglets, action principale. */
export function VoyagesEntete({ sousTitre, action }: { sousTitre?: React.ReactNode; action?: React.ReactNode }) {
  const { pathname } = useLocation()
  const onglets = [['/voyages', 'Programmes'], ['/departs', 'Départs'], ['/inscriptions', 'Inscriptions']] as const
  const ici = onglets.find(([to]) => to === pathname)
  const fil = [{ label: 'Tableau de bord', to: '/dashboard' }, ...(ici && ici[0] !== '/voyages' ? [{ label: 'Voyages', to: '/voyages' }, { label: ici[1] }] : [{ label: 'Voyages' }])]
  return (
    <div className="space-y-3">
      <EnteteListe Icone={Compass} titre="Voyages" resume={sousTitre} actions={action} fil={fil} />
      <nav aria-label="Voyages" className="flex gap-5 border-b border-black/[0.07] dark:border-white/[0.09] overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {onglets.map(([to, l]) => (
          <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined}
            className={cx('pb-2 border-b-2 text-sm font-semibold whitespace-nowrap transition-colors',
              pathname === to ? 'border-[#265EF2] dark:border-[#7D9CF7] text-gray-900 dark:text-gray-100' : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200')}>{l}</Link>
        ))}
      </nav>
    </div>
  )
}
