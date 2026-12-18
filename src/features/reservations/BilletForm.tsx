// src/features/reservations/BilletForm.tsx
// Billet d'avion et assurance sur UN SEUL écran, comme l'hôtel et la voiture.
import React, { useId, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import { ArrowRight, Building2, Hash, MapPin, Plane, Plus, Receipt, Save, Shield, StickyNote, Trash2, Users, Wallet } from '../../ui/icons'
import { api } from '../../lib/axios'
import { money } from '../../lib/helpers'
import { CaseACocher, Champ, ChampListe, ChampMontant, ChoixRadio, Depliant, GrilleChamps } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { useAvoirClient } from '../voyages/voyageShared'
import { useAgency } from '../../hooks/useAgency'
import { tauxTexte, tvaSur } from '../../lib/tva'
import { ClientPicker, type ClientSel, type NewClient } from '../visas/ClientPicker'
import { fullName } from '../visas/visaShared'

export type BilletKind = 'billet_avion' | 'assurance'

type Personne = { id?: number; prenom: string; nom: string; passport?: string | null; sexe?: string | null }

type Props = {
  kind: BilletKind
  /** Réservation existante (modification) ou préremplissage (client choisi depuis sa fiche). */
  defaultValues?: any
  submitting?: boolean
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
/** Choix « Nouveau fournisseur » de la liste. */
const NOUVEAU = 'nouveau'
const meme = (a: { nom?: string | null; prenom?: string | null }, b: { nom?: string | null; prenom?: string | null }) =>
  `${a.prenom ?? ''} ${a.nom ?? ''}`.trim().toLowerCase() === `${b.prenom ?? ''} ${b.nom ?? ''}`.trim().toLowerCase()

export function BilletForm({ kind, defaultValues: dv, submitting, onCancel, onSubmit }: Props) {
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
  const [pnr, setPnr] = useState(String(vol.pnr ?? ''))

  // ── Assurance ──
  const [libelle, setLibelle] = useState(String(ass.libelle ?? ''))
  const [debut, setDebut] = useState(day(ass.date_debut))
  const [fin, setFin] = useState(day(ass.date_fin))

  // ── Voyageurs ──
  // Création : « le client voyage » + les autres. Modification : la liste réelle des noms.
  const participants: Personne[] = (Array.isArray(dv?.participants) ? dv.participants : [])
    .filter((p: any) => p?.role === (billet ? 'passenger' : 'beneficiary'))
    .map((p: any) => ({ id: p.id, prenom: String(p.prenom ?? ''), nom: String(p.nom ?? ''), passport: p.passport ?? null, sexe: p.sexe ?? null }))
  const [clientVoyage, setClientVoyage] = useState(() => !edition || (billet ? false : participants.length === 0 || participants.some((p) => meme(p, dv?.client ?? {}))))
  const [personnes, setPersonnes] = useState<Personne[]>(() =>
    edition ? (billet ? participants : participants.filter((p) => !meme(p, dv?.client ?? {})).slice(0, 1)) : [])
  const majPersonne = (i: number, patch: Partial<Personne>) => setPersonnes((l) => l.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const ajouter = () => setPersonnes((l) => [...l, { prenom: '', nom: '' }])
  const remplies = personnes.filter((p) => p.nom.trim())
  const nbVoyageurs = billet ? remplies.length + (!edition && clientVoyage ? 1 : 0) : 1

  // ── Fournisseur (interne) : un fournisseur enregistré, ou un nouveau, ajouté alors à la liste ──
  const liste = useQuery({
    // Seulement les fournisseurs de billets (ou d'assurances), et ceux dont le type n'est pas encore précisé
    queryKey: ['reservations', 'fournisseurs', kind],
    queryFn: async () => ((await api.get('/reservations/fournisseurs', { params: { vente: kind } })).data?.data ?? []) as { id: number; nom: string; type: string | null }[],
    // Rechargée à chaque ouverture : un fournisseur ajouté depuis une autre vente y est tout de suite
    staleTime: 0,
  })
  const fournisseurs = liste.data ?? []
  const [choixFournisseur, setChoixFournisseur] = useState(dv?.fournisseur_id ? String(dv.fournisseur_id) : dv?.fournisseur_nom ? NOUVEAU : '')
  const [nouveauFournisseur, setNouveauFournisseur] = useState(dv?.fournisseur_id ? '' : String(dv?.fournisseur_nom ?? ''))
  const nouveauPropre = nouveauFournisseur.trim().replace(/\s+/g, ' ')
  // Le nom tapé est déjà dans la liste : c'est lui qui sera repris, sans doublon
  const dejaEnregistre = choixFournisseur === NOUVEAU && nouveauPropre
    ? fournisseurs.find((x) => x.nom.trim().toLowerCase() === nouveauPropre.toLowerCase()) : undefined
  const nomFournisseur = choixFournisseur === NOUVEAU ? (dejaEnregistre?.nom ?? nouveauPropre)
    : choixFournisseur ? (fournisseurs.find((x) => String(x.id) === choixFournisseur)?.nom ?? String(dv?.fournisseur_nom ?? '')) : ''
  const optionsFournisseurs = [
    ...fournisseurs.map((x) => ({ value: String(x.id), label: x.nom })),
    // Pendant le chargement, le fournisseur déjà choisi reste affiché
    ...(choixFournisseur && choixFournisseur !== NOUVEAU && !fournisseurs.some((x) => String(x.id) === choixFournisseur)
      ? [{ value: choixFournisseur, label: String(dv?.fournisseur_nom ?? 'Fournisseur') }] : []),
    { value: NOUVEAU, label: <span className="inline-flex items-center gap-1.5 font-semibold text-[#265EF2] dark:text-[#8fb0ff]"><Plus size={16} />Nouveau fournisseur</span> },
  ]

  // ── Prix ──
  const [achat, setAchat] = useState<number | null>(dv?.montant_sous_total != null ? Number(dv.montant_sous_total) : null)
  const [fees, setFees] = useState<number | null>(dv?.montant_taxes != null ? Number(dv.montant_taxes) : null)
  const total = (achat ?? 0) + (fees ?? 0)
  // TVA de l'agence sur ses frais, ajoutée au prix ; une vente déjà faite garde son taux
  const { tauxTva } = useAgency()
  const taux = edition ? (Number(dv?.tva_taux) > 0 ? Number(dv.tva_taux) : null) : tauxTva
  const tva = tvaSur(fees ?? 0, taux)
  const totalTtc = total + tva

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
  const choisirClient = (c: ClientSel | null) => { setClient(c); if (mode === 'avoir') setMode('especes') }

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
    } else {
      if (!libelle.trim()) e.libelle = "Indiquez l'assurance (ex : Assurance voyage Schengen)."
      if (!debut) e.debut = 'Date de début requise.'
      if (debut && fin && fin < debut) e.fin = 'La fin ne peut pas précéder le début.'
      if (!clientVoyage && !(personnes[0]?.nom ?? '').trim()) e.voyageurs = "Indiquez le nom de l'assuré."
    }
    if (choixFournisseur === NOUVEAU && !nouveauPropre) e.fournisseur = 'Indiquez le nom du nouveau fournisseur.'
    if (!(achat && achat > 0)) e.achat = "Indiquez le prix d'achat."
    if ((acompte ?? 0) > totalTtc) e.acompte = "L'acompte dépasse le total."
    else if (mode === 'avoir' && (acompte ?? 0) > 0 && avoirClient.chargement) e.acompte = "L'avoir du client est en cours de vérification."
    else if (mode === 'avoir' && (acompte ?? 0) > avoir) e.acompte = `L'avoir disponible est de ${money(avoir)}.`
    return e
  }, [client, nouveau, billet, dateDepart, dateArrivee, nbVoyageurs, personnes, libelle, debut, fin, clientVoyage, choixFournisseur, nouveauPropre, achat, acompte, totalTtc, mode, avoir, avoirClient.chargement])
  const voir = (k: string) => (essai ? erreurs[k] : undefined)

  const [refusDevis, setRefusDevis] = useState(false)
  const envoyer = (devis: boolean) => {
    setEssai(true)
    // De l'argent reçu veut dire que le client a accepté : ce n'est plus un devis
    setRefusDevis(devis && (acompte ?? 0) > 0)
    if (Object.keys(erreurs).length || (devis && (acompte ?? 0) > 0)) return
    const p: Record<string, any> = {
      type: kind,
      montant_sous_total: achat ?? 0,
      montant_taxes: fees ?? 0,
      montant_total: total,
      notes: notes.trim() || null,
      // Un fournisseur enregistré par son numéro ; un nouveau par son nom (l'API l'ajoute à la liste)
      fournisseur_id: choixFournisseur && choixFournisseur !== NOUVEAU ? Number(choixFournisseur) : null,
      fournisseur_nom: choixFournisseur === NOUVEAU ? nouveauPropre || null : null,
      nombre_personnes: Math.max(1, nbVoyageurs),
    }
    if (client) p.client_id = client.id
    else if (nouveau) p.client = { nom: nouveau.nom.trim(), prenom: nouveau.prenom.trim() || undefined, telephone: nouveau.telephone.trim() || undefined }
    const propre = (x: Personne) => ({ nom: x.nom.trim(), prenom: x.prenom.trim() || null, passport: x.passport || null, sexe: x.sexe || null })

    if (billet) {
      const v = {
        ville_depart: depart.trim() || null, ville_arrivee: arrivee.trim() || null,
        date_depart: dateDepart || null, date_arrivee: dateArrivee || null,
        compagnie: compagnie.trim() || null, classe: classe || null, pnr: pnr.trim().toUpperCase() || null,
      }
      if (edition) {
        // La modification attend les champs du vol à plat, et la liste complète des passagers
        Object.assign(p, v)
        p.passengers = remplies.map(propre)
      } else {
        p.flight_details = v
        p.passenger_is_client = clientVoyage
        if (remplies.length) p.passengers = remplies.map(propre)
      }
    } else {
      p.assurance_details = { libelle: libelle.trim(), date_debut: debut, date_fin: fin || null }
      p.passenger_is_client = clientVoyage
      if (!clientVoyage) p.passenger = { nom: personnes[0].nom.trim(), prenom: personnes[0].prenom.trim() || null }
    }
    if ((acompte ?? 0) > 0) p.acompte = { montant: acompte, mode_paiement: mode, reference: refPaiement.trim() || undefined }
    onSubmit(p, { devis })
  }

  const nomClient = client?.label || (nouveau ? [nouveau.prenom, nouveau.nom].filter(Boolean).join(' ') : '')
  const Icone = billet ? Plane : Shield

  return (
    <form className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_270px]" noValidate onSubmit={(e) => { e.preventDefault(); envoyer(false) }}>
      <div className="min-w-0 space-y-4">
        <SectionFiche titre="Client" Icone={Users}>
          <ClientPicker value={client} newClient={nouveau} onSelect={choisirClient} onNewClient={(c) => { setNouveau(c); if (mode === 'avoir') setMode('especes') }} error={voir('client')} autoFocus={!clientInitial} label="Client qui paie *" />
        </SectionFiche>

        {billet ? (
          <SectionFiche titre="Vol" Icone={Icone}>
            <GrilleChamps>
              <Champ label="Départ" Icone={MapPin} placeholder="Par exemple : Dakar" value={depart} onChange={setDepart} />
              <Champ label="Arrivée" Icone={MapPin} placeholder="Par exemple : Paris" value={arrivee} onChange={setArrivee} />
              <Champ label="Date de départ" type="date" value={dateDepart} onChange={setDateDepart} />
              <Champ label="Date d'arrivée ou de retour" type="date" min={dateDepart || undefined} value={dateArrivee} onChange={setDateArrivee} erreur={voir('dates')} />
              <Champ label="Compagnie" Icone={Plane} placeholder="Par exemple : Air Sénégal" value={compagnie} onChange={setCompagnie} />
              <div className="grid grid-cols-2 gap-3">
                <ChampListe label="Classe" vide="Non précisée" value={classe} onChange={setClasse}
                  options={[...CLASSES, ...(classe && !CLASSES.some((c) => c.value === classe) ? [{ value: classe, label: classe }] : [])]} />
                <Champ label="PNR" maxLength={50} placeholder="CSSUNO" value={pnr} onChange={(v) => setPnr(v.toUpperCase())} />
              </div>
            </GrilleChamps>
            {!edition && <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Le PNR sert de référence à la réservation. Tout peut être complété plus tard.</p>}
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
                <CaseACocher label={`Le client voyage${nomClient ? ` (${nomClient})` : ''}`} checked={clientVoyage} onChange={setClientVoyage} />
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
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:gap-3">
                  <Champ label={i > 0 ? <span className="sr-only">Prénom</span> : 'Prénom'} value={p.prenom} onChange={(v) => majPersonne(i, { prenom: v })} />
                  <Champ label={i > 0 ? <span className="sr-only">Nom</span> : 'Nom'} requis={i === 0} value={p.nom} onChange={(v) => majPersonne(i, { nom: v })} />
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

        <SectionFiche titre="Prix" Icone={Receipt}>
          <GrilleChamps cols={3}>
            <ChampListe className="sm:col-span-3" label="Fournisseur" Icone={Building2} vide="Non précisé"
              value={choixFournisseur} onChange={setChoixFournisseur} options={optionsFournisseurs}
              aide={liste.isSuccess && !fournisseurs.length && choixFournisseur !== NOUVEAU
                ? `Aucun fournisseur ${billet ? 'de billets' : "d'assurances"} enregistré : choisissez « Nouveau fournisseur ».` : undefined} />
            {choixFournisseur === NOUVEAU && (
              <Champ className="sm:col-span-3" label="Nom du nouveau fournisseur" requis autoFocus={!nouveauFournisseur} maxLength={150}
                value={nouveauFournisseur} onChange={setNouveauFournisseur} erreur={voir('fournisseur')}
                placeholder={billet ? 'Compagnie, consolidateur ou agence qui vous vend le billet' : 'Par exemple : AXA Assurances'}
                aide={dejaEnregistre ? `Déjà enregistré : « ${dejaEnregistre.nom} » sera repris.` : `Il sera ajouté à vos fournisseurs ${billet ? 'de billets' : "d'assurances"}.`} />
            )}
            <ChampMontant label="Prix d'achat" requis value={achat} onChange={setAchat} zeroVide erreur={voir('achat')} />
            <ChampMontant label="Frais de l'agence" value={fees} onChange={setFees} zeroVide />
            <div>
              <span className="label">Prix pour le client</span>
              <p className="flex min-h-[2.5rem] items-center text-lg font-bold tabular-nums text-gray-900 dark:text-gray-100">{money(totalTtc)}</p>
              {tva > 0 && <p className="text-xs text-gray-500 dark:text-gray-400">Dont TVA {tauxTexte(taux!)} des frais : {money(tva)}</p>}
            </div>
          </GrilleChamps>
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Le prix d'achat devient une dépense « {billet ? 'Achat billets' : 'Achat assurances'} »{nomFournisseur ? ` chez ${nomFournisseur}` : ''}. Le client ne voit ni le fournisseur ni le prix d'achat, seulement le prix total.</p>
          <div className="mt-4">
            <Depliant label="Acompte et notes" ouvert={plus} onBasculer={() => setPlus((v) => !v)}>
              <GrilleChamps cols={3}>
                <ChampMontant label="Acompte reçu" value={acompte} onChange={setAcompte} zeroVide erreur={voir('acompte')} />
                <ChampListe label="Mode de paiement" Icone={Wallet} value={mode} onChange={setMode} options={modes}
                  aide={avoir > 0 && mode !== 'avoir' ? <span className="text-emerald-700 dark:text-emerald-300">Ce client a {money(avoir)} d'avoir.</span> : undefined} />
                <Champ label="Référence du paiement" Icone={Hash} maxLength={100} value={refPaiement} onChange={setRefPaiement} />
                <Champ className="sm:col-span-3" label="Notes internes" Icone={StickyNote} lignes={2} value={notes} onChange={setNotes} />
              </GrilleChamps>
            </Depliant>
          </div>
        </SectionFiche>
      </div>

      <aside className="space-y-4 self-start rounded-xl border border-[#052468]/[0.1] bg-[#F3F6FB] p-4 dark:border-white/[0.1] dark:bg-[#151f35] lg:sticky lg:top-0">
        <h3 className="text-[0.95rem] font-bold text-[var(--ut-navy)] dark:text-white">Récapitulatif</h3>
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
          {(acompte ?? 0) > 0 && <div className="mt-1 flex items-baseline justify-between gap-2 text-xs text-gray-600 dark:text-gray-300"><span>Reste à payer</span><span className="font-semibold tabular-nums">{money(Math.max(0, totalTtc - (acompte ?? 0)))}</span></div>}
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
