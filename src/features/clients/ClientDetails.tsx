// src/features/clients/ClientDetails.tsx
// Fiche client : ce qu'il doit, son prochain départ, son avoir, et tout son
// historique (réservations, voyages, visas), avec les actions du quotidien.
import React, { useMemo, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import {
  ArrowRight, BookUser, Building, Calendar, Car, CheckCircle2, ChevronRight, Compass, Globe, Layers, Mail, MapPin,
  MessageCircle, Package, Pencil, Phone, PiggyBank, Plane, Plus, ReceiptText, Shield, Stamp, Star, StickyNote, User, Wallet,
  type IconComponent,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { money, cx } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { Etat, OngletsListe, PiedListe, texteReste, textePaye, VideListe, type Onglet, type TonEtat } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { EnteteFiche, Info, InfosFiche, SectionFiche, TuileFiche } from '../../ui/Fiche'
import { EtatInscription, Reglement, type InscriptionLigne } from '../voyages/voyageShared'
import { EtapeVisa, type VisaStatut } from '../visas/visaShared'
import { etatPasseport, TelephoneManquant } from './clientShared'
import { nomMembre } from '../../ui/Createur'
import { useLectureSeule } from '../../ui/LectureSeule'

type Props = { client: any; onClose: () => void; onEdit?: (client: any) => void }

type Resume = {
  reservations: { total: number; par_statut: Record<string, number>; derniere: string | null }
  finances: { du: number; encaisse: number; reste: number }
  a_regler: {
    total: number
    elements: { kind: 'reservation' | 'visa' | 'inscription' | 'dossier'; id: number; reference: string | null; type: string; libelle: string | null; date: string | null; total: number; paye: number; reste: number }[]
  }
  prochain_depart: { kind: 'reservation' | 'inscription' | 'visa'; id: number; reference: string | null; type: string; date: string; trajet: string | null } | null
  visas: { total: number; recents: { id: number; reference: string | null; pays_destination: string; type_visa: string; date_voyage: string | null; statut: string; montant_total: number }[] }
  voyages?: { total: number; recents: InscriptionLigne[] }
  solde_avoir: number
}
type ARegler = Resume['a_regler']['elements'][number]
type VisaLigne = Resume['visas']['recents'][number]
type ResaLigne = { id: number; titre: string; reference: string; type?: string; statut?: string; creee: string | null; personnes: number; total: number; paye: number }

// ─── Libellés ────────────────────────────────────────────────────────────────

const TYPES: Record<string, { label: string; Icone: IconComponent }> = {
  billet_avion: { label: "Billet d'avion", Icone: Plane },
  hotel: { label: 'Hôtel', Icone: Building },
  voiture: { label: 'Location voiture', Icone: Car },
  evenement: { label: 'Événement', Icone: Star },
  forfait: { label: 'Forfait', Icone: Layers },
  assurance: { label: 'Assurance', Icone: Shield },
  evisa: { label: 'Visa', Icone: Stamp },
}

const STATUTS_RESA: Record<string, [TonEtat, string]> = {
  confirmee: ['vert', 'Confirmée'],
  en_attente: ['ambre', 'En attente'],
  annulee: ['gris', 'Annulée'],
}

function TypeResa({ type }: { type?: string }) {
  const t = TYPES[type ?? '']
  if (!t) return null
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><t.Icone size={16} className="text-gray-500 dark:text-gray-400" />{t.label}</span>
}

function EtatResa({ statut }: { statut?: string }) {
  const s = STATUTS_RESA[(statut || '').toLowerCase()]
  if (!s) return statut ? <span className="text-xs text-gray-500">{statut}</span> : null
  return <Etat ton={s[0]}>{s[1]}</Etat>
}

/** Titre et référence sur deux lignes, dans la première colonne des tableaux. */
function Titre({ titre, sous }: { titre: React.ReactNode; sous?: React.ReactNode }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate font-semibold text-gray-900 dark:text-gray-100">{titre}</span>
      {sous && <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{sous}</span>}
    </span>
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const dateFr = (d: any, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }) => {
  if (!d) return '—'
  const dt = new Date(String(d).length === 10 ? `${d}T00:00:00` : d)
  return Number.isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('fr-FR', opts)
}

function joursAvant(d: string) {
  const j = Math.round((new Date(`${d.slice(0, 10)}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000)
  return j <= 0 ? "aujourd'hui" : j === 1 ? 'demain' : `dans ${j} jours`
}

function initialsFromClient(c: any) {
  const p = `${c?.prenom ?? ''} ${c?.nom ?? ''}`.trim().split(/\s+/).filter(Boolean)
  return `${p[0]?.[0] ?? 'C'}${p[1]?.[0] ?? p[0]?.[1] ?? 'L'}`.toUpperCase()
}

const displayClientName = (c: any) => [c?.prenom, c?.nom].filter(Boolean).join(' ').trim() || c?.nom || 'Client'

/** Ce qu'une réservation de l'API devient dans le tableau : titre, payé, soldée ou non. */
function versLigne(res: any): ResaLigne {
  let paye = 0
  for (const f of (Array.isArray(res?.factures) ? res.factures : [])) {
    for (const p of (Array.isArray(f?.paiements) ? f.paiements : [])) {
      if (String(p?.statut ?? '').toLowerCase() === 'recu') paye += Number(p?.montant ?? 0)
    }
  }
  const fd = res?.flight_details
  const titre = fd?.ville_depart || fd?.ville_arrivee
    ? [fd.ville_depart, fd.ville_arrivee].filter(Boolean).join(' - ')
    : res?.hotel_details?.etablissement || res?.forfait?.nom || res?.produit?.nom || res?.reference || 'Réservation'
  return {
    id: res.id, titre, reference: res?.reference ?? '', type: res?.type, statut: res?.statut, creee: res?.created_at ?? null,
    personnes: Number(res?.nombre_personnes ?? 1), total: Number(res?.montant_total ?? 0), paye,
  }
}

// ─── Composant ───────────────────────────────────────────────────────────────

const DOSSIER = { reservation: 'reservations', inscription: 'inscriptions', visa: 'visas', dossier: 'dossiers' } as const
const lienDossier = (e: { kind: keyof typeof DOSSIER; id: number }) => `/${DOSSIER[e.kind]}/${e.id}`

type Vue = 'regler' | 'reservations' | 'voyages' | 'visas' | 'infos'

const FILTRES_RESA = [{ v: '', l: 'Toutes' }, { v: 'confirmee', l: 'Confirmées' }, { v: 'en_attente', l: 'En attente' }, { v: 'annulee', l: 'Annulées' }]

/** Boutons à hauteur de doigt sur téléphone. */
const bouton = { minHeight: { xs: 44, sm: 38 } }
/** Contacter : icône au-dessus du mot sur téléphone, côte à côte ensuite. */
const contact = {
  ...bouton,
  flexDirection: { xs: 'column', sm: 'row' },
  '& .MuiButton-startIcon': { m: { xs: '0 0 2px', sm: '0 8px 0 -4px' } },
} as const

export default function ClientDetails({ client, onClose, onEdit }: Props) {
  const navigate = useNavigate()
  const lecture = useLectureSeule()
  const [vue, setVue] = useState<Vue | null>(null)
  const [resPage, setResPage] = useState(1)
  const [resStatut, setResStatut] = useState('')

  const name = useMemo(() => displayClientName(client), [client])
  const [telAjoute, setTelAjoute] = useState('')
  const tel = client?.telephone ? String(client.telephone) : telAjoute
  const email = client?.email ? String(client.email) : ''
  const label = encodeURIComponent(name)
  const aller = (to: string) => { onClose(); navigate(to) }

  const qResume = useQuery<Resume>({
    queryKey: ['client-resume', client?.id],
    queryFn: async () => (await api.get(`/clients/${client.id}/resume`)).data,
    enabled: !!client?.id,
    staleTime: 20_000,
  })
  const r = qResume.data

  // Vue par défaut : ce qui reste à régler s'il y en a, sinon l'historique
  const actif: Vue = vue ?? (r && r.a_regler.total > 0 ? 'regler' : 'reservations')

  const qReservations = useQuery({
    queryKey: ['client-reservations', client?.id, resPage, resStatut],
    queryFn: async () => (await api.get(`/clients/${client.id}/reservations`, {
      params: { per_page: 10, page: resPage, statut: resStatut || undefined },
    })).data,
    enabled: !!client?.id && actif === 'reservations',
    staleTime: 20_000,
    placeholderData: keepPreviousData,
  })
  const resPaged = useMemo(() => {
    const raw = qReservations.data?.reservations ?? qReservations.data
    if (!raw || Array.isArray(raw)) return { items: ((raw ?? []) as any[]).map(versLigne), total: raw?.length ?? 0, lastPage: 1, page: 1 }
    return { items: (Array.isArray(raw.data) ? raw.data : []).map(versLigne), total: Number(raw.total ?? 0), lastPage: Number(raw.last_page ?? 1), page: Number(raw.current_page ?? 1) }
  }, [qReservations.data])

  const reste = r?.finances.reste ?? 0
  const nbResa = r?.reservations.total ?? 0
  const nbRegler = r?.a_regler.total ?? 0
  const passeport = etatPasseport(client?.passeport_expiration)

  const vues: { cle: Vue; label: string; n?: number }[] = [
    { cle: 'regler', label: 'À régler', n: nbRegler },
    { cle: 'reservations', label: 'Réservations', n: nbResa },
    { cle: 'voyages', label: 'Voyages', n: r?.voyages?.total },
    { cle: 'visas', label: 'Visas', n: r?.visas.total },
    { cle: 'infos', label: 'Coordonnées' },
  ]
  const onglets: Onglet[] = vues.map((o) => ({ cle: o.cle, label: o.label, n: o.n ? o.n : undefined, actif: actif === o.cle, onClick: () => setVue(o.cle) }))

  /* Colonnes des tableaux */
  const colsRegler: Colonne<ARegler>[] = [
    {
      cle: 'dossier', titre: 'Dossier', align: 'left', mobile: 'titre',
      rendu: (e) => <Titre titre={e.libelle || e.reference || 'Dossier'}
        sous={[e.kind === 'reservation' ? TYPES[e.type]?.label : e.kind === 'visa' ? 'Visa' : e.kind === 'dossier' ? 'Facture du dossier' : 'Voyage', e.libelle ? e.reference : ''].filter(Boolean).join(', ')} />,
    },
    { cle: 'depart', titre: 'Départ', rendu: (e) => e.date ? dateFr(e.date) : <span className="text-gray-500 dark:text-gray-400">Sans date</span> },
    {
      cle: 'paye', titre: 'Déjà payé',
      rendu: (e) => <span className="tabular-nums">{money(e.paye)}<span className="block text-xs text-gray-500 dark:text-gray-400">sur {money(e.total)}</span></span>,
    },
    { cle: 'reste', titre: 'Reste', align: 'right', rendu: (e) => <span className={cx('font-bold tabular-nums', texteReste)}>{money(e.reste)}</span> },
  ]

  const colsResa: Colonne<ResaLigne>[] = [
    {
      cle: 'resa', titre: 'Réservation', align: 'left', mobile: 'titre',
      rendu: (l) => <Titre titre={l.titre} sous={[l.reference, l.personnes > 1 ? `${l.personnes} personnes` : ''].filter(Boolean).join(', ')} />,
    },
    { cle: 'type', titre: 'Type', rendu: (l) => <TypeResa type={l.type} /> },
    { cle: 'creee', titre: 'Créée le', des: 'lg', rendu: (l) => dateFr(l.creee) },
    { cle: 'statut', titre: 'Statut', rendu: (l) => <EtatResa statut={l.statut} /> },
    {
      cle: 'montant', titre: 'Montant', align: 'right', mobile: 'droite',
      rendu: (l) => {
        const suivi = l.statut !== 'annulee' && l.total > 0
        const solde = suivi && l.paye >= l.total - 0.5
        return (
          <span className="tabular-nums">
            <span className="block font-semibold text-gray-900 dark:text-gray-100">{money(l.total)}</span>
            {suivi && <span className={cx('block text-xs', solde ? textePaye : texteReste)}>{solde ? 'Soldée' : `Reste ${money(l.total - l.paye)}`}</span>}
          </span>
        )
      },
    },
  ]

  const colsVoyages: Colonne<InscriptionLigne>[] = [
    { cle: 'voyage', titre: 'Voyage', align: 'left', mobile: 'titre', rendu: (x) => <Titre titre={x.depart?.voyage?.nom ?? x.reference} sous={x.reference} /> },
    { cle: 'depart', titre: 'Départ', rendu: (x) => dateFr(x.depart?.date_depart ?? null) },
    { cle: 'detail', titre: 'Places', des: 'lg', rendu: (x) => x.detail },
    { cle: 'statut', titre: 'Statut', rendu: (x) => <EtatInscription statut={x.statut} /> },
    { cle: 'reglement', titre: 'Règlement', align: 'right', mobile: 'droite', rendu: (x) => <Reglement i={x} /> },
  ]

  const colsVisas: Colonne<VisaLigne>[] = [
    { cle: 'demande', titre: 'Demande', align: 'left', mobile: 'titre', rendu: (v) => <Titre titre={`Visa ${v.pays_destination}`} sous={v.reference} /> },
    { cle: 'voyage', titre: 'Voyage le', rendu: (v) => dateFr(v.date_voyage) },
    { cle: 'montant', titre: 'Montant', des: 'lg', rendu: (v) => <span className="tabular-nums">{money(v.montant_total)}</span> },
    { cle: 'statut', titre: 'Étape', align: 'right', mobile: 'droite', rendu: (v) => <EtapeVisa statut={v.statut as VisaStatut} /> },
  ]

  const voirTout = (to: string, texte: string) => (
    <Button component={Link} to={to} onClick={onClose} endIcon={<ArrowRight size={16} />} sx={{ mt: 1.5, ...bouton }}>{texte}</Button>
  )

  return (
    <div className="space-y-5">
      <EnteteFiche initiales={initialsFromClient(client)} titre={name}
        sousTitre={[
          `Client depuis ${dateFr(client?.created_at, { month: 'long', year: 'numeric' })}`,
          client?.createur ? `ajouté par ${nomMembre(client.createur)}` : '',
          nbResa > 0 ? `${nbResa} réservation${nbResa > 1 ? 's' : ''}` : '',
          r?.reservations.derniere ? `dernière le ${dateFr(r.reservations.derniere)}` : '',
        ].filter(Boolean).join(', ')}
        actions={onEdit && !lecture && (
          <Button variant="outlined" startIcon={<Pencil size={16} />} onClick={() => onEdit({ ...client, telephone: tel || null })} sx={bouton}>Modifier</Button>
        )} />

      {/* Actions du quotidien. Sur téléphone : les deux actions en pleine largeur, puis une barre de contact (icône sur le mot). */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button component={Link} to={`/reservations?client_id=${client.id}&client_label=${label}&nouveau=1`} onClick={onClose}
          variant="contained" color="primary" startIcon={<Plus size={18} />} sx={bouton}>Nouvelle réservation</Button>
        <Button component={Link} to={`/inscriptions?nouveau=1&client_id=${client.id}&client_label=${label}`} onClick={onClose}
          variant="outlined" startIcon={<Compass size={18} />} sx={bouton}>Inscrire à un voyage</Button>
        {(tel || email) && (
          <div className={cx('grid gap-2 sm:flex sm:flex-wrap', tel && email ? 'grid-cols-3' : tel ? 'grid-cols-2' : 'grid-cols-1')}>
            {tel && <Button variant="outlined" startIcon={<MessageCircle size={18} />} sx={contact} onClick={() => openWhatsApp(tel, `Bonjour ${client?.prenom || name},\n\n`)}>WhatsApp</Button>}
            {tel && <Button component="a" href={`tel:${tel.replace(/\s/g, '')}`} variant="outlined" startIcon={<Phone size={18} />} sx={contact}>Appeler</Button>}
            {email && <Button component="a" href={`mailto:${email}`} variant="outlined" startIcon={<Mail size={18} />} sx={contact}>Email</Button>}
          </div>
        )}
      </div>

      {!tel && <TelephoneManquant clientId={client.id} onAjoute={setTelAjoute} />}

      {/* Chiffres clés */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <TuileFiche Icone={Wallet} label="Reste à payer" chargement={qResume.isLoading} valeur={money(reste)} ton={reste > 0 ? 'alerte' : 'ok'}
          sous={r ? (reste > 0 ? `${nbRegler} dossier${nbRegler > 1 ? 's' : ''} non soldé${nbRegler > 1 ? 's' : ''}` : 'Tout est réglé') : undefined} />
        <TuileFiche Icone={CheckCircle2} label="Déjà encaissé" chargement={qResume.isLoading} valeur={money(r?.finances.encaisse ?? 0)}
          sous={r && r.finances.du > 0 ? `sur ${money(r.finances.du)}` : undefined} />
        <TuileFiche Icone={PiggyBank} label="Avoir disponible" chargement={qResume.isLoading} valeur={money(r?.solde_avoir ?? 0)}
          sous={<Link to={`/avoirs?client_id=${client.id}`} onClick={onClose} className="font-medium text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">Voir les avoirs</Link>} />
        <TuileFiche Icone={Plane} label="Prochain départ" chargement={qResume.isLoading}
          valeur={r?.prochain_depart ? dateFr(r.prochain_depart.date, { day: 'numeric', month: 'short' }) : '—'}
          sous={r?.prochain_depart
            ? <Link to={lienDossier(r.prochain_depart)} onClick={onClose} className="hover:underline">{r.prochain_depart.trajet || r.prochain_depart.reference}, {joursAvant(r.prochain_depart.date)}</Link>
            : 'Aucun départ prévu'} />
      </div>

      {/* Historique */}
      <div>
        <OngletsListe label="Historique du client" onglets={onglets} />
        <div className="pt-4">
          {actif === 'regler' && (
            !qResume.isLoading && !r?.a_regler.elements.length ? (
              <VideListe Icone={CheckCircle2} titre="Ce client a tout réglé." texte="Aucun dossier n'attend de paiement." />
            ) : (
              <>
                <Tableau label="Dossiers à régler" colonnes={colsRegler} lignes={r?.a_regler.elements ?? []} cleLigne={(e) => `${e.kind}-${e.id}`}
                  chargement={qResume.isLoading} nbSquelette={3} onLigne={(e) => aller(lienDossier(e))}
                  actions={(e) => <Button size="small" color="primary" endIcon={<ChevronRight size={16} />} onClick={() => aller(lienDossier(e))}>Encaisser</Button>} />
                {r && r.a_regler.total > r.a_regler.elements.length && voirTout(`/reservations?client_id=${client.id}&client_label=${label}&impaye=1`, 'Voir toutes ses réservations non soldées')}
              </>
            )
          )}

          {actif === 'reservations' && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {FILTRES_RESA.map((s) => {
                  const n = s.v ? r?.reservations.par_statut?.[s.v] ?? 0 : nbResa
                  if (s.v && !n) return null
                  const on = resStatut === s.v
                  return (
                    <Chip key={s.v || 'toutes'} clickable aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
                      onClick={() => { setResStatut(s.v); setResPage(1) }}
                      label={<span>{s.l} <span className="tabular-nums opacity-75">{n}</span></span>}
                      sx={{ fontWeight: 600, height: 32 }} />
                  )
                })}
                <Button component={Link} to={`/reservations?client_id=${client.id}&client_label=${label}`} onClick={onClose} size="small"
                  endIcon={<ArrowRight size={16} />} sx={{ ml: 'auto' }}>Ouvrir dans Réservations</Button>
              </div>
              {!qReservations.isLoading && resPaged.items.length === 0 ? (
                <VideListe Icone={Package} titre={resStatut ? 'Aucune réservation avec ce statut.' : 'Aucune réservation pour ce client.'} />
              ) : (
                <Tableau label="Réservations du client" colonnes={colsResa} lignes={resPaged.items} cleLigne={(l) => l.id}
                  chargement={qReservations.isLoading} attente={qReservations.isFetching && qReservations.isPlaceholderData} nbSquelette={4}
                  onLigne={(l) => aller(`/reservations/${l.id}`)} attenuee={(l) => l.statut === 'annulee'} />
              )}
              <PiedListe page={resPaged.page} lastPage={resPaged.lastPage} total={resPaged.total} perPage={10} onPage={setResPage} />
            </>
          )}

          {actif === 'voyages' && (
            !qResume.isLoading && !r?.voyages?.recents.length ? (
              <VideListe Icone={Compass} titre="Aucune inscription à un voyage." texte="Ses inscriptions aux voyages de groupe apparaîtront ici." />
            ) : (
              <>
                <Tableau label="Voyages du client" colonnes={colsVoyages} lignes={r?.voyages?.recents ?? []} cleLigne={(x) => x.id}
                  chargement={qResume.isLoading} nbSquelette={3} onLigne={(x) => aller(`/inscriptions/${x.id}`)} attenuee={(x) => x.statut === 'annulee'} />
                {r?.voyages && r.voyages.total > r.voyages.recents.length && voirTout(`/inscriptions?q=${label}`, `Voir les ${r.voyages.total} inscriptions`)}
              </>
            )
          )}

          {actif === 'visas' && (
            !qResume.isLoading && !r?.visas.recents.length ? (
              <VideListe Icone={Stamp} titre="Aucune demande de visa." texte="Ses demandes de visa apparaîtront ici." />
            ) : (
              <>
                <Tableau label="Visas du client" colonnes={colsVisas} lignes={r?.visas.recents ?? []} cleLigne={(v) => v.id}
                  chargement={qResume.isLoading} nbSquelette={3} onLigne={(v) => aller(`/visas/${v.id}`)} attenuee={(v) => v.statut === 'annule'} />
                {r && r.visas.total > r.visas.recents.length && voirTout(`/visas?q=${label}`, `Voir les ${r.visas.total} demandes`)}
              </>
            )
          )}

          {actif === 'infos' && (
            <div className="space-y-4">
              <SectionFiche titre="Coordonnées" Icone={User}>
                <InfosFiche>
                  <Info Icone={Phone} label="Téléphone" valeur={tel} copier />
                  <Info Icone={Mail} label="Email" valeur={email} copier />
                  <Info Icone={MapPin} label="Adresse" valeur={client?.adresse} />
                  <Info Icone={Globe} label="Pays" valeur={client?.pays} />
                  <Info Icone={Calendar} label="Né(e) le" valeur={client?.date_naissance ? dateFr(client.date_naissance) : ''} />
                  <Info Icone={BookUser} label="Passeport" valeur={client?.passeport_numero} copier note={passeport?.texte} alerte={passeport?.alerte} />
                </InfosFiche>
              </SectionFiche>
              <SectionFiche titre="Notes internes" Icone={StickyNote}>
                <p className="whitespace-pre-wrap text-[14px] text-gray-700 dark:text-gray-300">
                  {client?.notes?.trim() || <span className="text-gray-500 dark:text-gray-400">Aucune note.</span>}
                </p>
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Fiche créée le {dateFr(client?.created_at)}, modifiée le {dateFr(client?.updated_at)}</p>
              </SectionFiche>
              <div className="flex flex-wrap gap-2">
                <Button component={Link} to={`/factures?client_id=${client.id}&client_label=${label}`} onClick={onClose} variant="outlined" startIcon={<ReceiptText size={18} />} sx={bouton}>Factures du client</Button>
                <Button component={Link} to={`/avoirs?client_id=${client.id}`} onClick={onClose} variant="outlined" startIcon={<Wallet size={18} />} sx={bouton}>Avoirs</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
