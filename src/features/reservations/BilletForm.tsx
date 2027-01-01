// src/features/reservations/BilletForm.tsx
// Billet d'avion et assurance sur UN SEUL écran, comme l'hôtel et la voiture.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import { ArrowRight, Hash, MapPin, Plane, Plus, Receipt, Save, Shield, StickyNote, Trash2, Users, Wallet } from '../../ui/icons'
import { ChampFournisseur, useFournisseurVente } from '../fournisseurs/ChampFournisseur'
import { cx, money } from '../../lib/helpers'
import { CaseACocher, Champ, ChampListe, ChampMontant, ChoixRadio, Depliant, GrilleChamps } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { LienPlusieursModes, PlusieursModes, usePlusieursModes } from '../factures/PlusieursModes'
import { useAvoirClient } from '../voyages/voyageShared'
import { useAgency } from '../../hooks/useAgency'
import { tauxTexte, tvaSur } from '../../lib/tva'
import { ClientPicker, type ClientSel, type NewClient } from '../visas/ClientPicker'
import { fullName } from '../visas/visaShared'

export type BilletKind = 'billet_avion' | 'assurance'

type Tarif = { achat?: number | null; frais?: number | null }
type Personne = { id?: number; prenom: string; nom: string; passport?: string | null; sexe?: string | null; pnr?: string } & Tarif

type Props = {
  kind: BilletKind
  /** Réservation existante (modification) ou préremplissage (client choisi depuis sa fiche). */
  defaultValues?: any
  submitting?: boolean
  /** Ouvre directement sur les tarifs de chaque passager (« Modifier les tarifs »). */
  surLesTarifs?: boolean
  onCancel: () => void
  /** `devis` : enregistrée « en attente », à confirmer quand le client accepte. */
  onSubmit: (payload: Record<string, any>, opts: { devis: boolean }) => void
}

const CLASSES = [
  { value: 'economique', label: 'Économique' },
  { value: 'business', label: 'Affaires' },
  { value: 'premiere', label: 'Première' },
]
const day = (v: unknown) => (v ? String(v).slice(0, 10) : '')
const meme = (a: { nom?: string | null; prenom?: string | null }, b: { nom?: string | null; prenom?: string | null }) =>
  `${a.prenom ?? ''} ${a.nom ?? ''}`.trim().toLowerCase() === `${b.prenom ?? ''} ${b.nom ?? ''}`.trim().toLowerCase()

export function BilletForm({ kind, defaultValues: dv, submitting, surLesTarifs, onCancel, onSubmit }: Props) {
  const uid = useId()
  const billet = kind === 'billet_avion'
  const edition = !!dv?.id
  const vol = dv?.flight_details ?? dv?.flightDetails ?? {}
  const ass = dv?.assurance_details ?? dv?.assuranceDetails ?? {}
  const clientInitial = dv?.client?.id || dv?.client_id ? { id: Number(dv?.client?.id ?? dv?.client_id), label: fullName(dv?.client) || `Client #${dv?.client?.id ?? dv?.client_id}`, telephone: dv?.client?.telephone } : null

  // ── Client ──
  const [client, setClient] = useState<ClientSel | null>(clientInitial)
  const [nouveau, setNouveau] = useState<NewClient | null>(null)

  // ── Vol ──
  const [depart, setDepart] = useState(String(vol.ville_depart ?? ''))
  const [arrivee, setArrivee] = useState(String(vol.ville_arrivee ?? ''))
  const [dateDepart, setDateDepart] = useState(day(vol.date_depart))
  const [dateArrivee, setDateArrivee] = useState(day(vol.date_arrivee))
  const [compagnie, setCompagnie] = useState(String(vol.compagnie ?? ''))
  const [classe, setClasse] = useState(String(vol.classe ?? ''))
  // Chaque passager a son PNR ; celui du client qui voyage (création)
  const [pnrClient, setPnrClient] = useState('')
  const enPnr = (v: string) => v.toUpperCase().replace(/\s+/g, '')

  // ── Assurance ──
  const [libelle, setLibelle] = useState(String(ass.libelle ?? ''))
  const [debut, setDebut] = useState(day(ass.date_debut))
  const [fin, setFin] = useState(day(ass.date_fin))

  // ── Voyageurs ──
  // Création : « le client voyage » + les autres. Modification : la liste réelle des noms.
  const participants: Personne[] = (Array.isArray(dv?.participants) ? dv.participants : [])
    .filter((p: any) => p?.role === (billet ? 'passenger' : 'beneficiary'))
    .map((p: any) => ({ id: p.id, prenom: String(p.prenom ?? ''), nom: String(p.nom ?? ''), passport: p.passport ?? null, sexe: p.sexe ?? null, pnr: String(p.pnr ?? ''),
      achat: p.prix_achat != null ? Number(p.prix_achat) : null, frais: p.frais != null ? Number(p.frais) : null }))
  // Billets déjà enregistrés avec un tarif par passager
  const tarifsConnus = billet && participants.length > 1 && participants.every((p) => p.achat != null)
  const [clientVoyage, setClientVoyage] = useState(() => !edition || (billet ? false : participants.length === 0 || participants.some((p) => meme(p, dv?.client ?? {}))))
  const [personnes, setPersonnes] = useState<Personne[]>(() =>
    edition ? (billet ? participants : participants.filter((p) => !meme(p, dv?.client ?? {})).slice(0, 1)) : [])
  const majPersonne = (i: number, patch: Partial<Personne>) => setPersonnes((l) => l.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const ajouter = () => setPersonnes((l) => [...l, { prenom: '', nom: '' }])
  const remplies = personnes.filter((p) => p.nom.trim())
  const nbVoyageurs = billet ? remplies.length + (!edition && clientVoyage ? 1 : 0) : 1

  // ── Fournisseur (interne) : un fournisseur enregistré du bon type, ou un nouveau ──
  const fournisseur = useFournisseurVente(kind, dv)

  // ── Prix ──
  // Un seul prix (tous les billets ensemble), ou à plusieurs un tarif par passager : la vente est leur somme.
  const [prixUnique, setPrixUnique] = useState<Tarif>(() => (tarifsConnus ? {} : {
    achat: dv?.montant_sous_total != null ? Number(dv.montant_sous_total) : null,
    frais: dv?.montant_taxes != null ? Number(dv.montant_taxes) : null,
  }))
  const [tarifClient, setTarifClient] = useState<Tarif>({})
  // Un ancien billet à plusieurs garde son prix unique tant qu'on ne demande pas autre chose
  const [chacun, setChacun] = useState(() => surLesTarifs || !(edition && participants.length > 1 && !tarifsConnus))
  const lignes: Array<Tarif & { cle: number; nom: string }> = !billet ? [] : [
    ...(!edition && clientVoyage ? [{ cle: -1, nom: client?.label || [nouveau?.prenom, nouveau?.nom].filter(Boolean).join(' ') || 'Le client', ...tarifClient }] : []),
    ...personnes.flatMap((p, i) => (p.nom.trim() ? [{ cle: i, nom: [p.prenom, p.nom].filter(Boolean).join(' ').trim(), achat: p.achat, frais: p.frais }] : [])),
  ]
  const parPassager = lignes.length > 1 && chacun
  const tarifManque = parPassager && lignes.some((l) => l.achat == null)
  const majTarif = (cle: number, t: Tarif) => (cle < 0 ? setTarifClient((x) => ({ ...x, ...t })) : majPersonne(cle, t))
  // Un seul passager : son tarif est le prix de la vente, et le suit si un autre passager s'ajoute
  const seul = lignes.length === 1 ? lignes[0] : null
  const majPrix = (t: Tarif) => { setPrixUnique((x) => ({ ...x, ...t })); if (seul) majTarif(seul.cle, t) }
  const somme = (k: keyof Tarif) => lignes.reduce((s, l) => s + (l[k] ?? 0), 0)
  const achat = parPassager ? somme('achat') : seul?.achat ?? prixUnique.achat ?? null
  const fees = parPassager ? somme('frais') : seul?.frais ?? prixUnique.frais ?? null
  const choisirTarifs = (v: string) => {
    if (v === 'seul' && parPassager && somme('achat') > 0) setPrixUnique({ achat: somme('achat'), frais: somme('frais') })
    setChacun(v === 'chacun')
  }
  // Le tarif du premier, pour ceux qui n'en ont pas encore
  const sansTarif = lignes.slice(1).filter((l) => l.achat == null)
  const reporter = () => sansTarif.forEach((l) => majTarif(l.cle, { achat: lignes[0].achat, frais: lignes[0].frais }))
  const total = (achat ?? 0) + (fees ?? 0)
  // TVA de l'agence sur ses frais, ajoutée au prix ; une vente déjà faite garde son taux
  const { tauxTva } = useAgency()
  const taux = edition ? (Number(dv?.tva_taux) > 0 ? Number(dv.tva_taux) : null) : tauxTva
  const tva = tvaSur(fees ?? 0, taux)
  const totalTtc = total + tva
  // Modification : ce qui est déjà enregistré, pour voir l'effet sur le prix avant d'enregistrer
  const avant = edition ? { achat: Number(dv?.montant_sous_total) || 0, frais: Number(dv?.montant_taxes) || 0, total: Number(dv?.montant_total) || 0 } : null
  const aRepartir = avant && !tarifsConnus && tarifManque ? { achat: Math.max(0, avant.achat - (achat ?? 0)), frais: Math.max(0, avant.frais - (fees ?? 0)) } : null
  const prixChange = !!avant && !aRepartir && Math.abs(totalTtc - avant.total) >= 1
  const zonePrix = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!surLesTarifs) return
    // Après l'ouverture de la fenêtre : la section Prix en vue, le premier tarif prêt à saisir
    const t = setTimeout(() => {
      const zone = zonePrix.current
      // Seul le contenu de la fenêtre défile : scrollIntoView ferait aussi glisser son titre
      let cadre = zone?.parentElement ?? null
      while (cadre && !/auto|scroll/.test(getComputedStyle(cadre).overflowY)) cadre = cadre.parentElement
      if (zone && cadre) cadre.scrollTop += zone.getBoundingClientRect().top - cadre.getBoundingClientRect().top - 12
      zone?.querySelector<HTMLInputElement>('li input')?.focus({ preventScroll: true })
    }, 250)
    return () => clearTimeout(t)
  }, [surLesTarifs])

  // ── Acompte et notes ──
  const [plus, setPlus] = useState(Boolean(dv?.notes))
  const [acompte, setAcompte] = useState<number | null>(null)
  const [mode, setMode] = useState('especes')
  const [refPaiement, setRefPaiement] = useState('')
  const [notes, setNotes] = useState(String(dv?.notes ?? ''))
  // L'avoir du client (dépôt d'avance) peut payer l'acompte
  const avoirClient = useAvoirClient(client?.id)
  const avoir = avoirClient.solde
  const modes = avoirClient.options
  const plusieurs = usePlusieursModes({ max: totalTtc, avoir: avoirClient })
  const verse = plusieurs.actif ? plusieurs.total : acompte ?? 0
  // Un autre client n'a pas le même avoir : on repart d'un seul mode
  const oublierAvoir = () => { if (mode === 'avoir') setMode('especes'); if (plusieurs.lignes.some((x) => x.mode === 'avoir')) plusieurs.fermer() }
  const choisirClient = (c: ClientSel | null) => { setClient(c); oublierAvoir() }

  // ── Contrôles ──
  const [essai, setEssai] = useState(false)
  const erreurs = useMemo(() => {
    const e: Record<string, string> = {}
    if (!client && !nouveau) e.client = 'Choisissez ou créez le client.'
    if (nouveau && !nouveau.nom.trim()) e.client = 'Le nom du client est requis.'
    if (billet) {
      if (dateDepart && dateArrivee && dateArrivee < dateDepart) e.dates = "L'arrivée ne peut pas précéder le départ."
      if (nbVoyageurs < 1) e.voyageurs = 'Indiquez au moins un passager.'
      if (personnes.some((p) => !p.nom.trim() && p.prenom.trim())) e.voyageurs = 'Chaque passager a besoin d\'un nom.'
      if (tarifManque) e.tarifs = "Indiquez le prix d'achat de chaque passager, 0 si son billet est gratuit."
    } else {
      if (!libelle.trim()) e.libelle = "Indiquez l'assurance (ex : Assurance voyage Schengen)."
      if (!debut) e.debut = 'Date de début requise.'
      if (debut && fin && fin < debut) e.fin = 'La fin ne peut pas précéder le début.'
      if (!clientVoyage && !(personnes[0]?.nom ?? '').trim()) e.voyageurs = "Indiquez le nom de l'assuré."
    }
    if (fournisseur.erreur) e.fournisseur = fournisseur.erreur
    if (!e.tarifs && !(achat && achat > 0)) e.achat = "Indiquez le prix d'achat."
    if (plusieurs.actif) { if (plusieurs.erreur) e.acompte = plusieurs.erreur }
    else if ((acompte ?? 0) > totalTtc) e.acompte = "L'acompte dépasse le total."
    else if (mode === 'avoir' && (acompte ?? 0) > 0 && avoirClient.chargement) e.acompte = "L'avoir du client est en cours de vérification."
    else if (mode === 'avoir' && (acompte ?? 0) > avoir) e.acompte = `L'avoir disponible est de ${money(avoir)}.`
    return e
  }, [client, nouveau, billet, dateDepart, dateArrivee, nbVoyageurs, personnes, libelle, debut, fin, clientVoyage, fournisseur.erreur, tarifManque, achat, acompte, totalTtc, mode, avoir, avoirClient.chargement, plusieurs.actif, plusieurs.erreur])
  const voir = (k: string) => (essai ? erreurs[k] : undefined)

  const [refusDevis, setRefusDevis] = useState(false)
  const envoyer = (devis: boolean) => {
    setEssai(true)
    // De l'argent reçu veut dire que le client a accepté : ce n'est plus un devis
    setRefusDevis(devis && verse > 0)
    if (Object.keys(erreurs).length || (devis && verse > 0)) return
    const p: Record<string, any> = {
      type: kind,
      montant_sous_total: achat ?? 0,
      montant_taxes: fees ?? 0,
      montant_total: total,
      notes: notes.trim() || null,
      ...fournisseur.payload,
      nombre_personnes: Math.max(1, nbVoyageurs),
    }
    if (client) p.client_id = client.id
    else if (nouveau) p.client = { nom: nouveau.nom.trim(), prenom: nouveau.prenom.trim() || undefined, telephone: nouveau.telephone.trim() || undefined }
    const propre = (x: Personne) => ({ nom: x.nom.trim(), prenom: x.prenom.trim() || null, passport: x.passport || null, sexe: x.sexe || null,
      ...(billet ? { pnr: (x.pnr ?? '').trim() || null } : {}),
      ...(parPassager ? { prix_achat: x.achat ?? null, frais: x.frais ?? 0 } : {}) })

    if (billet) {
      const v = {
        ville_depart: depart.trim() || null, ville_arrivee: arrivee.trim() || null,
        date_depart: dateDepart || null, date_arrivee: dateArrivee || null,
        compagnie: compagnie.trim() || null, classe: classe || null,
      }
      if (edition) {
        // La modification attend les champs du vol à plat, et la liste complète des passagers
        Object.assign(p, v)
        p.passengers = remplies.map(propre)
      } else {
        p.flight_details = v
        p.passenger_is_client = clientVoyage
        if (clientVoyage && pnrClient.trim()) p.client_pnr = pnrClient.trim()
        if (clientVoyage && parPassager) Object.assign(p, { client_prix_achat: tarifClient.achat ?? null, client_frais: tarifClient.frais ?? 0 })
        if (remplies.length) p.passengers = remplies.map(propre)
      }
    } else {
      p.assurance_details = { libelle: libelle.trim(), date_debut: debut, date_fin: fin || null }
      p.passenger_is_client = clientVoyage
      if (!clientVoyage) p.passenger = { nom: personnes[0].nom.trim(), prenom: personnes[0].prenom.trim() || null }
    }
    if (plusieurs.actif) { if (verse > 0) p.acompte = { modes: plusieurs.corps() } }
    else if (verse > 0) p.acompte = { montant: acompte, mode_paiement: mode, reference: refPaiement.trim() || undefined }
    onSubmit(p, { devis })
  }

  const nomClient = client?.label || (nouveau ? [nouveau.prenom, nouveau.nom].filter(Boolean).join(' ') : '')
  const Icone = billet ? Plane : Shield

  return (
    <form className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_310px]" noValidate onSubmit={(e) => { e.preventDefault(); envoyer(false) }}>
      <div className="min-w-0 space-y-4">
        <SectionFiche titre="Client" Icone={Users}>
          <ClientPicker value={client} newClient={nouveau} onSelect={choisirClient} onNewClient={(c) => { setNouveau(c); oublierAvoir() }} error={voir('client')} autoFocus={!clientInitial} label="Client qui paie *" />
        </SectionFiche>

        {billet ? (
          <SectionFiche titre="Vol" Icone={Icone}>
            <GrilleChamps>
              <Champ label="Départ" Icone={MapPin} placeholder="Par exemple : Dakar" value={depart} onChange={setDepart} />
              <Champ label="Arrivée" Icone={MapPin} placeholder="Par exemple : Paris" value={arrivee} onChange={setArrivee} />
              <Champ label="Date de départ" type="date" value={dateDepart} onChange={setDateDepart} />
              <Champ label="Date d'arrivée ou de retour" type="date" min={dateDepart || undefined} value={dateArrivee} onChange={setDateArrivee} erreur={voir('dates')} />
              <Champ label="Compagnie" Icone={Plane} placeholder="Par exemple : Air Sénégal" value={compagnie} onChange={setCompagnie} />
              <ChampListe label="Classe" vide="Non précisée" value={classe} onChange={setClasse}
                options={[...CLASSES, ...(classe && !CLASSES.some((c) => c.value === classe) ? [{ value: classe, label: classe }] : [])]} />
            </GrilleChamps>
            {!edition && <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Le PNR de chaque passager se saisit avec son nom, plus bas. Tout peut être complété plus tard.</p>}
          </SectionFiche>
        ) : (
          <SectionFiche titre="Assurance" Icone={Icone}>
            <GrilleChamps cols={3}>
              <Champ className="sm:col-span-3" label="Assurance" requis Icone={Shield} placeholder="Par exemple : Assurance voyage Schengen" value={libelle} onChange={setLibelle} erreur={voir('libelle')} />
              <Champ label="Début" requis type="date" value={debut} onChange={setDebut} erreur={voir('debut')} />
              <Champ label="Fin" type="date" min={debut || undefined} value={fin} onChange={setFin} erreur={voir('fin')} />
            </GrilleChamps>
          </SectionFiche>
        )}

        <SectionFiche titre={billet ? 'Passagers' : 'Assuré'} Icone={Users}
          actions={billet ? <span className="text-xs font-medium tabular-nums text-gray-600 dark:text-gray-300">{nbVoyageurs} passager{nbVoyageurs > 1 ? 's' : ''}</span> : undefined}>
          {(!billet || !edition) && (
            <div className="mb-3">
              {billet ? (
                <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_8.5rem_2.5rem] sm:gap-3">
                  <div className="sm:col-span-2 sm:pb-2">
                    <CaseACocher label={`Le client voyage${nomClient ? ` (${nomClient})` : ''}`} checked={clientVoyage} onChange={setClientVoyage} />
                  </div>
                  {clientVoyage && <Champ label={nomClient ? `PNR de ${nomClient}` : 'PNR du client'} maxLength={50} placeholder="CSSUNO" value={pnrClient} onChange={(v) => setPnrClient(enPnr(v))} />}
                </div>
              ) : (
                <ChoixRadio label="Qui est assuré ?" value={clientVoyage ? 'client' : 'autre'}
                  onChange={(v) => { if (v === 'client') setClientVoyage(true); else { setClientVoyage(false); if (!personnes.length) ajouter() } }}
                  options={[{ value: 'client', label: `Le client${nomClient ? ` (${nomClient})` : ''}` }, { value: 'autre', label: 'Une autre personne' }]} />
              )}
            </div>
          )}
          {(billet || !clientVoyage) && (
            <div className="space-y-3">
              {personnes.map((p, i) => (
                <div key={i} className={billet ? 'grid grid-cols-[1fr_1fr_2.5rem] items-end gap-2 sm:grid-cols-[1fr_1fr_8.5rem_2.5rem] sm:gap-3' : 'grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:gap-3'}>
                  <Champ label={i > 0 ? <span className="sr-only">Prénom</span> : 'Prénom'} value={p.prenom} onChange={(v) => majPersonne(i, { prenom: v })} />
                  <Champ label={i > 0 ? <span className="sr-only">Nom</span> : 'Nom'} requis={i === 0} value={p.nom} onChange={(v) => majPersonne(i, { nom: v })} />
                  {billet && (
                    <Champ className="col-span-2 sm:col-span-1" label={i > 0 ? <span className="sr-only">PNR de {[p.prenom, p.nom].filter(Boolean).join(' ') || `passager ${i + 1}`}</span> : 'PNR'}
                      maxLength={50} placeholder="CSSUNO" value={p.pnr ?? ''} onChange={(v) => majPersonne(i, { pnr: enPnr(v) })} />
                  )}
                  {billet ? (
                    <IconButton aria-label={`Retirer ${[p.prenom, p.nom].filter(Boolean).join(' ') || 'ce passager'}`} onClick={() => setPersonnes((l) => l.filter((_, j) => j !== i))}
                      sx={{ width: 40, height: 40, color: 'text.secondary', '&:hover': { color: 'error.main' } }}><Trash2 size={18} /></IconButton>
                  ) : <span className="w-10" />}
                </div>
              ))}
              {billet && (
                <Button startIcon={<Plus size={18} />} onClick={ajouter} sx={{ ml: -1 }}>
                  {edition || clientVoyage || personnes.length ? 'Ajouter un passager' : 'Ajouter le passager'}
                </Button>
              )}
            </div>
          )}
          {voir('voyageurs') && <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-400">{voir('voyageurs')}</p>}
        </SectionFiche>

        <div ref={zonePrix}>
        <SectionFiche titre="Prix" Icone={Receipt}>
          <GrilleChamps cols={3}>
            <ChampFournisseur f={fournisseur} erreur={voir('fournisseur')} />
            {lignes.length > 1 && (
              <div className="sm:col-span-3">
                <ChoixRadio className="[&_[role=radiogroup]]:flex-row [&_[role=radiogroup]]:flex-wrap [&_[role=radiogroup]]:gap-x-6" label="Prix des billets" value={chacun ? 'chacun' : 'seul'} onChange={choisirTarifs}
                  options={[{ value: 'chacun', label: 'Un tarif par passager' }, { value: 'seul', label: 'Un seul prix pour tous' }]} />
              </div>
            )}
            {!parPassager && <>
              <ChampMontant label={lignes.length > 1 ? "Prix d'achat, tous les billets" : "Prix d'achat"} requis value={achat} onChange={(n) => majPrix({ achat: n })} zeroVide erreur={voir('achat')} />
              <ChampMontant label={lignes.length > 1 ? "Frais de l'agence, en tout" : "Frais de l'agence"} value={fees} onChange={(n) => majPrix({ frais: n })} zeroVide />
              <div>
                <span className="label">Prix pour le client</span>
                <p className="flex min-h-[2.5rem] items-center text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{money(totalTtc)}</p>
                {tva > 0 && <p className="text-xs text-gray-500 dark:text-gray-400">Dont TVA {tauxTexte(taux!)} des frais : {money(tva)}</p>}
              </div>
            </>}
          </GrilleChamps>
          {parPassager && (
            <div className="mt-3">
              <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
                {lignes.map((l, i) => (
                  <li key={l.cle} className="grid grid-cols-2 items-start gap-x-2 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem] sm:gap-3 sm:py-1.5">
                    <p className={cx('min-w-0 break-words text-sm font-medium text-gray-900 dark:text-gray-100 sm:flex sm:min-h-[2.5rem] sm:items-center', i > 0 ? 'sm:mt-1.5' : 'sm:mt-[1.85rem]')}>{l.nom}</p>
                    <p className={cx('text-right text-sm font-bold tabular-nums text-gray-900 dark:text-gray-100 sm:order-last sm:flex sm:min-h-[2.5rem] sm:items-center sm:justify-end', i > 0 ? 'sm:mt-1.5' : 'sm:mt-[1.85rem]')}>
                      <span className="sr-only">Prix pour le client : </span>{money((l.achat ?? 0) + (l.frais ?? 0))}
                    </p>
                    <ChampMontant label={<span className={i > 0 ? 'sm:sr-only' : undefined}>Prix d'achat<span className="sr-only"> de {l.nom}</span></span>}
                      value={l.achat ?? null} onChange={(n) => majTarif(l.cle, { achat: n })} erreur={voir('tarifs') && l.achat == null ? 'À indiquer' : undefined} />
                    <ChampMontant label={<span className={i > 0 ? 'sm:sr-only' : undefined}>Frais de l'agence<span className="sr-only"> pour {l.nom}</span></span>}
                      value={l.frais ?? null} onChange={(n) => majTarif(l.cle, { frais: n })} zeroVide />
                  </li>
                ))}
              </ul>
              {(voir('tarifs') || voir('achat')) && <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">{voir('tarifs') || voir('achat')}</p>}
              {(lignes[0].achat ?? 0) > 0 && sansTarif.length > 0 && (
                <Button onClick={reporter} sx={{ ml: -1 }}>{sansTarif.length > 1 ? `Mettre le tarif de ${lignes[0].nom} aux ${sansTarif.length} autres` : `Mettre le tarif de ${lignes[0].nom} à ${sansTarif[0].nom}`}</Button>
              )}
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-[#052468]/[0.1] pt-3 dark:border-white/[0.1]">
                <span className="text-[13px] tabular-nums text-gray-600 dark:text-gray-300">Achat {money(achat ?? 0)}, frais {money(fees ?? 0)}{tva > 0 ? `, TVA ${tauxTexte(taux!)} des frais ${money(tva)}` : ''}</span>
                <span className="text-sm text-gray-600 dark:text-gray-300">Prix pour le client <span className="ml-1 text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{money(totalTtc)}</span></span>
              </div>
            </div>
          )}
          {aRepartir && avant && (
            <p role="status" className="mt-2 text-[13px] text-gray-700 dark:text-gray-200">
              Prix enregistré : achat {money(avant.achat)}, frais {money(avant.frais)}.
              {(aRepartir.achat > 0 || aRepartir.frais > 0) && <> Reste à répartir : <b className="font-semibold tabular-nums">achat {money(aRepartir.achat)}, frais {money(aRepartir.frais)}</b>.</>}
            </p>
          )}
          {prixChange && avant && (
            <p role="status" className="mt-2 text-[13px] text-gray-700 dark:text-gray-200">
              Le prix de la vente passe de {money(avant.total)} à <b className="font-semibold tabular-nums">{money(totalTtc)}</b>{dv?.statut === 'confirmee' ? '. La facture sera mise à jour.' : '.'}
            </p>
          )}
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Le prix d'achat devient une dépense « {billet ? 'Achat billets' : 'Achat assurances'} »{fournisseur.nom ? ` chez ${fournisseur.nom}` : ''}. Le client ne voit ni le fournisseur ni le prix d'achat, seulement {parPassager ? 'le prix de chaque passager et le total' : 'le prix total'}.</p>
          <div className="mt-4">
            <Depliant label="Acompte et notes" ouvert={plus} onBasculer={() => setPlus((v) => !v)}>
              <GrilleChamps cols={3}>
                {plusieurs.actif ? <PlusieursModes className="sm:col-span-3" p={plusieurs} /> : <>
                <ChampMontant label="Acompte reçu" value={acompte} onChange={setAcompte} zeroVide erreur={voir('acompte')} />
                <ChampListe label="Mode de paiement" Icone={Wallet} value={mode} onChange={setMode} options={modes}
                  aide={avoir > 0 && mode !== 'avoir' ? <span className="text-emerald-700 dark:text-emerald-300">Ce client a {money(avoir)} d'avoir.</span> : undefined} />
                <Champ label="Référence du paiement" Icone={Hash} maxLength={100} value={refPaiement} onChange={setRefPaiement} />
                <div className="-mt-2 sm:col-span-3"><LienPlusieursModes p={plusieurs} montant={acompte} mode={mode} /></div>
                </>}
                <Champ className="sm:col-span-3" label="Notes internes" Icone={StickyNote} lignes={2} value={notes} onChange={setNotes} />
              </GrilleChamps>
            </Depliant>
          </div>
        </SectionFiche>
        </div>
      </div>

      <aside className="space-y-4 self-start rounded-xl border border-[#052468]/[0.1] bg-[#F3F6FB] p-4 dark:border-white/[0.1] dark:bg-[#151f35] lg:sticky lg:top-0">
        <h3 className="text-[15px] font-bold text-[var(--ut-navy)] dark:text-white">Récapitulatif</h3>
        <dl className="space-y-2.5 text-sm">
          <div><dt className="text-xs text-gray-500 dark:text-gray-400">Client</dt><dd className="break-words font-medium text-gray-900 dark:text-gray-100">{nomClient || 'À choisir'}</dd></div>
          {billet ? (
            <div><dt className="text-xs text-gray-500 dark:text-gray-400">Vol</dt><dd className="break-words font-medium text-gray-900 dark:text-gray-100">{depart || arrivee ? <>{depart || 'À préciser'}<ArrowRight size={13} className="mx-1 -mt-0.5 inline text-gray-500" />{arrivee || 'À préciser'}</> : 'À préciser'}</dd></div>
          ) : (
            <div><dt className="text-xs text-gray-500 dark:text-gray-400">Assurance</dt><dd className="break-words font-medium text-gray-900 dark:text-gray-100">{libelle || 'À préciser'}</dd></div>
          )}
          <div><dt className="text-xs text-gray-500 dark:text-gray-400">{billet ? 'Passagers' : 'Assuré'}</dt><dd className="font-medium text-gray-900 dark:text-gray-100">{billet ? nbVoyageurs : clientVoyage ? (nomClient || 'Le client') : [personnes[0]?.prenom, personnes[0]?.nom].filter(Boolean).join(' ') || 'À préciser'}</dd></div>
        </dl>
        <div className="border-t border-[#052468]/[0.1] pt-3 dark:border-white/[0.1]">
          {tva > 0 && (
            <div className="mb-1.5 space-y-1 text-xs text-gray-600 dark:text-gray-300">
              <div className="flex items-baseline justify-between gap-2"><span>Hors TVA</span><span className="tabular-nums">{money(total)}</span></div>
              <div className="flex items-baseline justify-between gap-2"><span>TVA {tauxTexte(taux!)} des frais</span><span className="tabular-nums">{money(tva)}</span></div>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-2"><span className="text-sm text-gray-600 dark:text-gray-300">Total</span><span className="text-xl font-bold tabular-nums text-gray-900 dark:text-white">{money(totalTtc)}</span></div>
          {verse > 0 && <div className="mt-1 flex items-baseline justify-between gap-2 text-xs text-gray-600 dark:text-gray-300"><span>Reste à payer</span><span className="font-semibold tabular-nums">{money(Math.max(0, totalTtc - verse))}</span></div>}
        </div>
        {essai && Object.keys(erreurs).length > 0 && <Alert severity="error" sx={{ borderRadius: '10px', py: 0 }}>Complétez les champs signalés avant d'enregistrer.</Alert>}
        {refusDevis && <Alert severity="error" sx={{ borderRadius: '10px', py: 0 }}>Un acompte reçu confirme la réservation : utilisez « Enregistrer », ou retirez l'acompte pour garder un devis.</Alert>}
        <div className="space-y-2">
          <Button type="submit" fullWidth variant="contained" color="primary" disabled={submitting} sx={{ minHeight: 42 }}
            startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <Save size={18} />}>
            {edition ? 'Enregistrer les modifications' : 'Enregistrer'}
          </Button>
          {!edition && (
            <>
              <Button fullWidth variant="outlined" disabled={submitting} onClick={() => envoyer(true)} aria-describedby={`${uid}-devis`} sx={{ minHeight: 40, bgcolor: 'background.paper' }}>
                Enregistrer comme devis
              </Button>
              <p id={`${uid}-devis`} className="text-xs text-gray-500 dark:text-gray-400">Devis : rien n'est dû avant que le client accepte.</p>
            </>
          )}
          <Button fullWidth onClick={onCancel} sx={{ minHeight: 40, color: 'text.secondary' }}>Annuler</Button>
        </div>
      </aside>
    </form>
  )
}

export default BilletForm
