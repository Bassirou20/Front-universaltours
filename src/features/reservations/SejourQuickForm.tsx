// src/features/reservations/SejourQuickForm.tsx
// Formulaire rapide, sur UN SEUL écran, pour les réservations HÔTEL et VOITURE.
// Remplace l'assistant en 5 étapes pour ces deux types.
import { ClientPicker, type ClientSel, type NewClient } from '../visas/ClientPicker'
import React, { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { ArrowRight, CalendarDays, Car, Hash, Hotel, MapPin, Minus, Plus, Receipt, Save, StickyNote, Users, Wallet } from '../../ui/icons'
import { CaseACocher, Champ, ChampLibre, ChampListe, ChampMontant, Depliant, GrilleChamps } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { money, normalizeList, formatDateLong } from '../../lib/helpers'
import { useAgency } from '../../hooks/useAgency'
import { tauxTexte, tvaSur } from '../../lib/tva'
import { LienPlusieursModes, PlusieursModes, usePlusieursModes } from '../factures/PlusieursModes'
import { useAvoirClient } from '../voyages/voyageShared'
import { ChampFournisseur, useFournisseurVente } from '../fournisseurs/ChampFournisseur'

export type SejourKind = 'hotel' | 'voiture'

/** Valeurs de départ : réservation existante (édition) ou préremplissage (création). */
export type SejourDefaults = {
  id?: number
  client_id?: number | null
  client?: { id?: number; nom?: string | null; prenom?: string | null; telephone?: string | null } | null
  produit?: { nom?: string | null } | null
  nombre_personnes?: number | null
  montant_total?: number | string | null
  montant_taxes?: number | string | null
  montant_tva?: number | string | null
  tva_taux?: number | string | null
  notes?: string | null
  participants?: Array<{ nom?: string | null; prenom?: string | null; role?: string | null }>
  hotel_details?: Record<string, any> | null
  /** Fournisseur (hôtel, réceptif, loueur) : interne, jamais montré au client. */
  fournisseur_id?: number | null
  fournisseur_nom?: string | null
  car_details?: Record<string, any> | null
  /** Dates reprises d'une prestation précédente (« ajouter une autre prestation »). */
  date_debut?: string | null
  date_fin?: string | null
}

type Props = {
  kind: SejourKind
  defaultValues?: SejourDefaults
  submitting?: boolean
  onCancel: () => void
  /** `addOther` = enregistrer puis enchaîner sur l'autre type pour le même client. */
  onSubmit: (payload: Record<string, any>, opts: { addOther: boolean }) => void
}

const PENSIONS = ['Sans repas', 'Petit-déjeuner', 'Demi-pension', 'Pension complète']
const CHAMBRES = ['Simple', 'Double', 'Twin', 'Triple', 'Suite', 'Appartement']

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '')

/** Nombre de jours entre deux dates AAAA-MM-JJ (0 si invalide ou inversé). */
function daysBetween(a: string, b: string): number {
  if (!a || !b) return 0
  const d = Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000)
  return Number.isFinite(d) && d > 0 ? d : 0
}

const clientLabel = (c?: { nom?: string | null; prenom?: string | null } | null) =>
  [c?.prenom, c?.nom].filter(Boolean).join(' ').trim()

/** « Fatou Diop » → { prenom: 'Fatou', nom: 'Diop' } ; un seul mot → nom seul. */
function parseName(line: string): { nom: string; prenom?: string } | null {
  const parts = line.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return null
  if (parts.length === 1) return { nom: parts[0] }
  return { prenom: parts[0], nom: parts.slice(1).join(' ') }
}

function Stepper({ value, onChange, min = 1, label }: { value: number; onChange: (n: number) => void; min?: number; label: string }) {
  return (
    <div className="inline-flex h-10 items-center overflow-hidden rounded-[10px] border border-[#052468]/20 bg-white focus-within:border-[var(--ut-navy)] dark:border-white/[0.16] dark:bg-transparent dark:focus-within:border-[var(--ut-bleu)]">
      <button type="button" aria-label={`Diminuer ${label}`} disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-10 w-10 items-center justify-center text-[var(--ut-navy)] hover:bg-[#052468]/[0.06] disabled:opacity-40 dark:text-[var(--ut-bleu)] dark:hover:bg-white/10">
        <Minus size={16} />
      </button>
      <input
        type="number" min={min} aria-label={label} value={value}
        onChange={(e) => onChange(Math.max(min, Math.floor(Number(e.target.value) || min)))}
        className="h-10 w-14 border-x border-[#052468]/[0.12] bg-transparent text-center text-sm font-semibold tabular-nums focus:outline-none dark:border-white/[0.1]"
      />
      <button type="button" aria-label={`Augmenter ${label}`} onClick={() => onChange(value + 1)}
        className="flex h-10 w-10 items-center justify-center text-[var(--ut-navy)] hover:bg-[#052468]/[0.06] dark:text-[var(--ut-bleu)] dark:hover:bg-white/10">
        <Plus size={16} />
      </button>
    </div>
  )
}

export function SejourQuickForm({ kind, defaultValues: dv, submitting, onCancel, onSubmit }: Props) {
  const isHotel = kind === 'hotel'
  const isEdit = !!dv?.id
  const details = (isHotel ? dv?.hotel_details : dv?.car_details) ?? null

  // ── Client ────────────────────────────────────────────────────────────────
  const [client, setClient] = useState<ClientSel | null>(() =>
    dv?.client?.id || dv?.client_id
      ? { id: Number(dv?.client?.id ?? dv?.client_id), label: clientLabel(dv?.client) || `Client #${dv?.client?.id ?? dv?.client_id}`, telephone: dv?.client?.telephone }
      : null
  )
  const [newClient, setNewClient] = useState<NewClient | null>(null)

  // ── Prestation ────────────────────────────────────────────────────────────
  const [name, setName] = useState<string>(String(details?.[isHotel ? 'etablissement' : 'vehicule'] ?? dv?.produit?.nom ?? ''))
  const [start, setStart] = useState(day(details?.[isHotel ? 'date_arrivee' : 'date_prise'] ?? dv?.date_debut))
  const [end, setEnd] = useState(day(details?.[isHotel ? 'date_depart' : 'date_restitution'] ?? dv?.date_fin))
  const [qty, setQty] = useState<number>(Number(details?.[isHotel ? 'nb_chambres' : 'nb_vehicules'] ?? 1) || 1)
  const [ville, setVille] = useState(String(details?.ville ?? ''))
  const [typeChambre, setTypeChambre] = useState(String(details?.type_chambre ?? ''))
  const [pension, setPension] = useState(String(details?.pension ?? ''))
  const [lieuPrise, setLieuPrise] = useState(String(details?.lieu_prise ?? ''))
  const [lieuRestitution, setLieuRestitution] = useState(String(details?.lieu_restitution ?? ''))
  const [avecChauffeur, setAvecChauffeur] = useState(Boolean(details?.avec_chauffeur))
  const [confirmation, setConfirmation] = useState(String(details?.numero_confirmation ?? ''))

  // Suggestions : services du même type déjà au catalogue de l'agence
  const qCatalogue = useQuery({
    queryKey: ['produits', 'suggestions', kind],
    queryFn: async () =>
      normalizeList((await api.get('/produits', { params: { per_page: 200 } })).data)
        .filter((p: any) => p?.type === kind && p?.nom && p?.actif !== false && p?.actif !== 0)
        .map((p: any) => ({ nom: String(p.nom), prix: Number(p.prix_base || 0) })),
    staleTime: 60_000,
  })
  const suggestions = qCatalogue.data ?? []

  // Hôtel : nuits = écart entre les dates. Voiture : même jour = 1 jour.
  const duration = isHotel ? daysBetween(start, end) : (start && end && end >= start ? Math.max(1, daysBetween(start, end)) : 0)
  const unitLabel = isHotel ? (duration > 1 ? 'nuits' : 'nuit') : (duration > 1 ? 'jours' : 'jour')

  // ── Bénéficiaires ─────────────────────────────────────────────────────────
  const [nb, setNb] = useState<number>(Number(dv?.nombre_personnes ?? 1) || 1)
  const initialNames = (dv?.participants ?? [])
    .filter((p) => !p.role || p.role === 'occupant')
    .map((p) => [p.prenom, p.nom].filter(Boolean).join(' '))
    .filter(Boolean)
    .join('\n')
  const [namesText, setNamesText] = useState(initialNames)
  const [namesOpen, setNamesOpen] = useState(initialNames !== '')
  const names = useMemo(
    () => namesText.split(/\r?\n/).map(parseName).filter(Boolean) as Array<{ nom: string; prenom?: string }>,
    [namesText]
  )
  // Plus de noms que de bénéficiaires annoncés → on ajuste le nombre.
  useEffect(() => {
    if (names.length > nb) setNb(names.length)
  }, [names.length, nb])

  // ── Montant ───────────────────────────────────────────────────────────────
  // Prix du séjour seul : les frais de l'agence et la TVA d'une vente enregistrée restent à part
  const initialTotal = Math.max(0, Number(dv?.montant_total ?? 0) - Number(dv?.montant_taxes ?? 0) - Number(dv?.montant_tva ?? 0)) || 0
  const [unitPrice, setUnitPrice] = useState<number>(() => {
    const d0 = isHotel
      ? daysBetween(day(details?.date_arrivee), day(details?.date_depart))
      : Math.max(1, daysBetween(day(details?.date_prise), day(details?.date_restitution)))
    const q0 = Number(details?.[isHotel ? 'nb_chambres' : 'nb_vehicules'] ?? 1) || 1
    return initialTotal > 0 && d0 > 0 ? Math.round(initialTotal / (d0 * q0)) : 0
  })
  // En édition, on garde le total enregistré tant que l'utilisateur ne touche à rien.
  const [manualTotal, setManualTotal] = useState<number | null>(isEdit && initialTotal > 0 ? initialTotal : null)
  const computedTotal = unitPrice * Math.max(1, duration) * qty
  const total = manualTotal ?? computedTotal

  const setPriceInput = (v: number) => { setUnitPrice(v); setManualTotal(null) }

  // Frais de l'agence et TVA de l'agence sur ces frais (une vente déjà faite garde son taux)
  const { tauxTva } = useAgency()
  const taux = isEdit ? (Number(dv?.tva_taux) > 0 ? Number(dv?.tva_taux) : null) : tauxTva
  const [frais, setFrais] = useState<number>(Number(dv?.montant_taxes ?? 0) || 0)
  const avecFrais = !!taux || frais > 0
  const tva = tvaSur(frais, taux)
  const totalClient = total + frais + tva

  // Choisir une suggestion du catalogue reprend son prix de base (si aucun prix saisi)
  const onNameChange = (v: string) => {
    setName(v)
    const hit = suggestions.find((s) => s.nom.toLowerCase() === v.trim().toLowerCase())
    if (hit && hit.prix > 0 && unitPrice === 0) setPriceInput(hit.prix)
  }

  // ── Options repliées ──────────────────────────────────────────────────────
  const [moreOpen, setMoreOpen] = useState(Boolean(dv?.notes))
  const [acompte, setAcompte] = useState(0)
  const [mode, setMode] = useState('especes')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState(String(dv?.notes ?? ''))
  // L'avoir du client (dépôt d'avance) peut payer l'acompte
  const avoirClient = useAvoirClient(client?.id)
  const avoir = avoirClient.solde
  const modes = avoirClient.options
  const plusieurs = usePlusieursModes({ max: totalClient, avoir: avoirClient })
  const verse = plusieurs.actif ? plusieurs.total : acompte
  // Un autre client n'a pas le même avoir : on repart d'un seul mode
  const oublierAvoir = () => { if (mode === 'avoir') setMode('especes'); if (plusieurs.lignes.some((x) => x.mode === 'avoir')) plusieurs.fermer() }

  // ── Fournisseur (interne) : hôtel, réceptif ou loueur enregistré, ou un nouveau ──
  const fournisseur = useFournisseurVente(kind, dv)

  // ── Validation ────────────────────────────────────────────────────────────
  const [triedSubmit, setTriedSubmit] = useState(false)
  const errors: Record<string, string> = {}
  if (!client && !newClient) errors.client = 'Choisissez ou créez un client.'
  if (newClient && !newClient.nom.trim()) errors.client = 'Le nom du client est requis.'
  if (!name.trim()) errors.name = isHotel ? "Indiquez le nom de l'hôtel." : 'Indiquez le véhicule.'
  if (!start) errors.start = 'Date requise.'
  if (!end) errors.end = 'Date requise.'
  else if (start && isHotel && end <= start) errors.end = "Le départ doit être après l'arrivée."
  else if (start && !isHotel && end < start) errors.end = 'La restitution ne peut pas précéder la prise en charge.'
  if (total <= 0) errors.total = 'Indiquez un montant.'
  if (fournisseur.erreur) errors.fournisseur = fournisseur.erreur
  if (plusieurs.actif) { if (plusieurs.erreur) errors.acompte = plusieurs.erreur }
  else if (acompte > totalClient) errors.acompte = "L'acompte dépasse le total."
  else if (mode === 'avoir' && acompte > 0 && avoirClient.chargement) errors.acompte = "L'avoir du client est en cours de vérification."
  else if (mode === 'avoir' && acompte > avoir) errors.acompte = `L'avoir disponible est de ${money(avoir)}.`
  const hasErrors = Object.keys(errors).length > 0
  const show = (k: string) => (triedSubmit ? errors[k] : undefined)

  const submit = (addOther: boolean) => {
    setTriedSubmit(true)
    if (hasErrors) return
    const payload: Record<string, any> = {
      type: kind,
      nombre_personnes: nb,
      // Hors TVA : le serveur ajoute la TVA de l'agence sur les frais
      montant_sous_total: total,
      montant_taxes: frais,
      montant_total: total + frais,
      notes: notes.trim() || null,
      ...fournisseur.payload,
      participants: names,
    }
    if (client) payload.client_id = client.id
    else if (newClient) {
      payload.client = {
        nom: newClient.nom.trim(),
        prenom: newClient.prenom.trim() || undefined,
        telephone: newClient.telephone.trim() || undefined,
      }
    }
    if (isHotel) {
      payload.hotel_details = {
        etablissement: name.trim(), ville: ville.trim() || null,
        date_arrivee: start, date_depart: end, nb_chambres: qty,
        type_chambre: typeChambre || null, pension: pension || null,
        numero_confirmation: confirmation.trim() || null,
      }
    } else {
      payload.car_details = {
        vehicule: name.trim(), date_prise: start, date_restitution: end,
        lieu_prise: lieuPrise.trim() || null, lieu_restitution: lieuRestitution.trim() || null,
        nb_vehicules: qty, avec_chauffeur: avecChauffeur,
        numero_confirmation: confirmation.trim() || null,
      }
    }
    if (plusieurs.actif) { if (verse > 0) payload.acompte = { modes: plusieurs.corps() } }
    else if (acompte > 0) payload.acompte = { montant: acompte, mode_paiement: mode, reference: reference.trim() || undefined }
    onSubmit(payload, { addOther })
  }

  const clientName = client?.label || (newClient ? [newClient.prenom, newClient.nom].filter(Boolean).join(' ') : '')
  const Icon = isHotel ? Hotel : Car
  const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

  return (
    <form className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_270px]" onSubmit={(e) => { e.preventDefault(); submit(false) }} noValidate>
      <div className="min-w-0 space-y-4">
        <SectionFiche titre="Client" Icone={Users}>
          <ClientPicker value={client} newClient={newClient} onSelect={(c) => { setClient(c); oublierAvoir() }} onNewClient={(c) => { setNewClient(c); oublierAvoir() }} error={show('client')} autoFocus={!isEdit && !client} label="Client qui paie *" />
        </SectionFiche>

        <SectionFiche titre={isHotel ? 'Séjour' : 'Location'} Icone={Icon}>
          <GrilleChamps>
            <Champ className="sm:col-span-2" label={isHotel ? 'Hôtel' : 'Véhicule'} requis Icone={Icon}
              placeholder={isHotel ? 'Par exemple : Hôtel Terrou-Bi' : 'Par exemple : Toyota Corolla'}
              suggestions={suggestions.map((s) => s.nom)} value={name} onChange={onNameChange} erreur={show('name')} />
            <Champ label={isHotel ? 'Arrivée' : 'Prise en charge'} requis type="date" value={start}
              onChange={(v) => { setStart(v); setManualTotal(null) }} erreur={show('start')} />
            <Champ label={isHotel ? 'Départ' : 'Restitution'} requis type="date" min={start || undefined} value={end}
              onChange={(v) => { setEnd(v); setManualTotal(null) }} erreur={show('end')} />
            <ChampLibre label={isHotel ? 'Chambres' : 'Véhicules'}>
              <Stepper value={qty} onChange={(n) => { setQty(n); setManualTotal(null) }} label={isHotel ? 'le nombre de chambres' : 'le nombre de véhicules'} />
            </ChampLibre>
            <div className="flex items-end pb-2.5">
              <span className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                <CalendarDays size={18} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />
                {duration > 0 ? <strong className="text-gray-900 dark:text-gray-100">{duration} {unitLabel}</strong> : <span className="text-gray-500 dark:text-gray-400">Durée calculée d'après les dates</span>}
              </span>
            </div>
            {isHotel ? (
              <>
                <ChampListe label="Type de chambre" vide="Non précisé" value={typeChambre} onChange={setTypeChambre}
                  options={[...CHAMBRES, ...(typeChambre && !CHAMBRES.includes(typeChambre) ? [typeChambre] : [])]} />
                <ChampListe label="Pension" vide="Non précisée" value={pension} onChange={setPension}
                  options={[...PENSIONS, ...(pension && !PENSIONS.includes(pension) ? [pension] : [])]} />
                <Champ label="Ville" Icone={MapPin} value={ville} onChange={setVille} />
              </>
            ) : (
              <>
                <Champ label="Lieu de prise en charge" Icone={MapPin} placeholder="Par exemple : Aéroport AIBD" value={lieuPrise} onChange={setLieuPrise} />
                <Champ label="Lieu de restitution" Icone={MapPin} placeholder="Identique si vide" value={lieuRestitution} onChange={setLieuRestitution} />
                <div className="flex items-end pb-1"><CaseACocher label="Avec chauffeur" checked={avecChauffeur} onChange={setAvecChauffeur} /></div>
              </>
            )}
            <Champ label="N° de confirmation" Icone={Hash} placeholder="Facultatif" value={confirmation} onChange={setConfirmation} />
          </GrilleChamps>
        </SectionFiche>

        <SectionFiche titre="Bénéficiaires" Icone={Users}>
          <div className="flex flex-wrap items-center gap-3">
            <Stepper value={nb} onChange={setNb} min={Math.max(1, names.length)} label="le nombre de bénéficiaires" />
            <span className="text-sm text-gray-600 dark:text-gray-300">
              {nb > 1 ? 'personnes' : 'personne'}
              {names.length > 0 && <span className="text-gray-500 dark:text-gray-400">, {pluriel(names.length, 'nom saisi', 'noms saisis')}</span>}
            </span>
          </div>
          <div className="mt-4">
            <Depliant label={namesOpen ? 'Masquer les noms' : 'Ajouter les noms (facultatif)'} ouvert={namesOpen} onBasculer={() => setNamesOpen((v) => !v)}>
              <Champ label="Un nom par ligne, vous pouvez coller une liste" lignes={3} placeholder={'Fatou Diop\nMamadou Sow'} value={namesText} onChange={setNamesText} />
              {clientName && !namesText.split(/\r?\n/).some((l) => l.trim().toLowerCase() === clientName.toLowerCase()) && (
                <Button size="small" startIcon={<Plus size={16} />} sx={{ mt: 1, ml: -0.5 }}
                  onClick={() => setNamesText((t) => (t.trim() ? `${clientName}\n${t}` : clientName))}>
                  Le client fait partie des bénéficiaires
                </Button>
              )}
            </Depliant>
          </div>
        </SectionFiche>

        <SectionFiche titre="Montant" Icone={Receipt}>
          <GrilleChamps cols={avecFrais ? 3 : 2}>
            <ChampFournisseur f={fournisseur} erreur={show('fournisseur')} className={avecFrais ? 'sm:col-span-3' : 'sm:col-span-2'} />
            <ChampMontant label={isHotel ? 'Prix par nuit et par chambre' : 'Prix par jour et par véhicule'}
              value={unitPrice || null} onChange={(n) => setPriceInput(Math.max(0, n ?? 0))} zeroVide />
            <ChampMontant label={avecFrais ? (isHotel ? 'Prix du séjour' : 'Prix de la location') : 'Total'} requis value={total || null} onChange={(n) => setManualTotal(Math.max(0, n ?? 0))} zeroVide erreur={show('total')}
              aide={manualTotal !== null && unitPrice > 0 && manualTotal !== computedTotal ? (
                <button type="button" className="font-medium text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]" onClick={() => setManualTotal(null)}>
                  Total modifié à la main. Revenir au calcul ({money(computedTotal)})
                </button>
              ) : unitPrice > 0 && duration > 0 ? `${money(unitPrice)} × ${duration} ${unitLabel} × ${qty}` : undefined} />
            {avecFrais && (
              <ChampMontant label="Frais de l'agence" value={frais || null} onChange={(n) => setFrais(Math.max(0, n ?? 0))} zeroVide
                aide={taux ? (tva > 0 ? `TVA ${tauxTexte(taux)} : ${money(tva)}` : `La TVA de ${tauxTexte(taux)} porte sur ces frais.`) : undefined} />
            )}
          </GrilleChamps>
          <div className="mt-4">
            <Depliant label="Acompte et notes" ouvert={moreOpen} onBasculer={() => setMoreOpen((v) => !v)}>
              <GrilleChamps cols={3}>
                {plusieurs.actif ? <PlusieursModes className="sm:col-span-3" p={plusieurs} /> : <>
                <ChampMontant label="Acompte reçu" value={acompte || null} onChange={(n) => setAcompte(Math.max(0, n ?? 0))} zeroVide erreur={show('acompte')} />
                <ChampListe label="Mode de paiement" Icone={Wallet} value={mode} onChange={setMode} options={modes}
                  aide={avoir > 0 && mode !== 'avoir' ? <span className="text-emerald-700 dark:text-emerald-300">Ce client a {money(avoir)} d'avoir.</span> : undefined} />
                <Champ label="Référence du paiement" Icone={Hash} value={reference} onChange={setReference} />
                <div className="-mt-2 sm:col-span-3"><LienPlusieursModes p={plusieurs} montant={acompte} mode={mode} /></div>
                </>}
                <Champ className="sm:col-span-3" label="Notes" Icone={StickyNote} lignes={2} value={notes} onChange={setNotes} />
              </GrilleChamps>
            </Depliant>
          </div>
        </SectionFiche>
      </div>

      <aside className="space-y-4 self-start rounded-xl border border-[#052468]/[0.1] bg-[#F3F6FB] p-4 dark:border-white/[0.1] dark:bg-[#151f35] lg:sticky lg:top-0">
        <h3 className="text-[0.95rem] font-bold text-[var(--ut-navy)] dark:text-white">Récapitulatif</h3>
        <dl className="space-y-2.5 text-sm">
          <div><dt className="text-xs text-gray-500 dark:text-gray-400">Client</dt><dd className="break-words font-medium text-gray-900 dark:text-gray-100">{clientName || 'À choisir'}</dd></div>
          <div><dt className="text-xs text-gray-500 dark:text-gray-400">{isHotel ? 'Hôtel' : 'Véhicule'}</dt><dd className="break-words font-medium text-gray-900 dark:text-gray-100">{name.trim() || 'À préciser'}</dd></div>
          <div>
            <dt className="text-xs text-gray-500 dark:text-gray-400">Dates</dt>
            <dd className="font-medium text-gray-900 dark:text-gray-100">
              {start && end ? <>{formatDateLong(start)}<ArrowRight size={13} className="mx-1 -mt-0.5 inline text-gray-500" />{formatDateLong(end)}</> : 'À préciser'}
              {duration > 0 && <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{duration} {unitLabel}, {isHotel ? pluriel(qty, 'chambre', 'chambres') : pluriel(qty, 'véhicule', 'véhicules')}</span>}
            </dd>
          </div>
          <div><dt className="text-xs text-gray-500 dark:text-gray-400">Bénéficiaires</dt><dd className="font-medium text-gray-900 dark:text-gray-100">{nb}</dd></div>
        </dl>
        <div className="border-t border-[#052468]/[0.1] pt-3 dark:border-white/[0.1]">
          {(frais > 0 || tva > 0) && (
            <div className="mb-1.5 space-y-1 text-xs text-gray-600 dark:text-gray-300">
              <div className="flex items-baseline justify-between gap-2"><span>{isHotel ? 'Séjour' : 'Location'}</span><span className="tabular-nums">{money(total)}</span></div>
              {frais > 0 && <div className="flex items-baseline justify-between gap-2"><span>Frais de l'agence</span><span className="tabular-nums">{money(frais)}</span></div>}
              {tva > 0 && <div className="flex items-baseline justify-between gap-2"><span>TVA {tauxTexte(taux!)} des frais</span><span className="tabular-nums">{money(tva)}</span></div>}
            </div>
          )}
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm text-gray-600 dark:text-gray-300">Total</span>
            <span className="text-xl font-bold tabular-nums text-gray-900 dark:text-white">{money(totalClient)}</span>
          </div>
          {verse > 0 && (
            <div className="mt-1 flex items-baseline justify-between gap-2 text-xs text-gray-600 dark:text-gray-300">
              <span>Reste à payer</span><span className="font-semibold tabular-nums">{money(Math.max(0, totalClient - verse))}</span>
            </div>
          )}
        </div>

        {triedSubmit && hasErrors && <Alert severity="error" sx={{ borderRadius: '10px', py: 0 }}>Complétez les champs signalés avant d'enregistrer.</Alert>}

        <div className="space-y-2">
          <Button type="submit" fullWidth variant="contained" color="primary" disabled={submitting} sx={{ minHeight: 42 }}
            startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <Save size={18} />}>
            {isEdit ? 'Enregistrer les modifications' : 'Enregistrer'}
          </Button>
          {!isEdit && (
            <Button fullWidth variant="outlined" disabled={submitting} onClick={() => submit(true)} sx={{ minHeight: 40, bgcolor: 'background.paper' }}>
              {isHotel ? 'Enregistrer et ajouter une voiture' : 'Enregistrer et ajouter un hôtel'}
            </Button>
          )}
          <Button fullWidth onClick={onCancel} sx={{ minHeight: 40, color: 'text.secondary' }}>Annuler</Button>
        </div>
      </aside>
    </form>
  )
}

export default SejourQuickForm
