// src/features/voyages/InscriptionForm.tsx
// Inscrire un client : départ, personnes, acompte. Le prix et les places sont
// recalculés par le serveur ; l'écran ne fait que les annoncer.
import React, { useEffect, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import CircularProgress from '@mui/material/CircularProgress'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarDays, StickyNote, Wallet } from '../../ui/icons'
import { ActionLibelle, Champ, ChampListe, ChampMontant, Depliant, ErreurFormulaire, GrilleChamps, GroupeChamps, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { money, normalizeList } from '../../lib/helpers'
import { errorMessage } from '../visas/visaShared'
import { ClientPicker, type ClientSel, type NewClient } from '../visas/ClientPicker'
import { LienPlusieursModes, PlusieursModes, usePlusieursModes } from '../factures/PlusieursModes'
import { auj, dateFr, pluriel, Quantite, useRafraichir, useAvoirClient, vk, type Depart, type DepartDetail, type Inscription, type Voyage } from './voyageShared'

type Props = { departId?: number; voyageId?: number; choixInitial?: number; client?: ClientSel | null; onDone: (i: Inscription) => void; onCancel: () => void }
const AUTRE = 'autre'
const cleUnique = () => (crypto as any).randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

export function InscriptionForm({ departId, voyageId, choixInitial, client: clientInitial, onDone, onCancel }: Props) {
  const rafraichir = useRafraichir()
  // Une clé par formulaire : un double clic ou un renvoi ne crée pas deux inscriptions
  const cle = useRef(cleUnique())
  const clientCree = useRef<number | null>(null)

  const [client, setClient] = useState<ClientSel | null>(clientInitial ?? null)
  const [nouveau, setNouveau] = useState<NewClient | null>(null)
  const [choix, setChoix] = useState<string>(departId ? String(departId) : choixInitial ? String(choixInitial) : '')
  const [voyageAutre, setVoyageAutre] = useState<number | null>(voyageId ?? null)
  const [dateAutre, setDateAutre] = useState('')
  const [q, setQ] = useState<Record<number, number>>({})
  const [remise, setRemise] = useState<number | null>(null)
  const [ouvertRemise, setOuvertRemise] = useState(false)
  const [notes, setNotes] = useState('')
  const [acompte, setAcompte] = useState<number | null>(null)
  const [mode, setMode] = useState('especes')
  const [erreur, setErreur] = useState('')
  const [complet, setComplet] = useState(false)

  const qDeparts = useQuery({
    queryKey: [...vk.departs, 'choix', voyageId ?? 0],
    queryFn: async () => normalizeList((await api.get('/departs', { params: { per_page: 100, voyage_id: voyageId } })).data) as Depart[],
    enabled: !departId,
  })
  const id = choix && choix !== AUTRE ? Number(choix) : null
  const qDepart = useQuery({
    queryKey: vk.depart(id ?? 0),
    queryFn: async () => (await api.get(`/departs/${id}`)).data as DepartDetail,
    enabled: !!id,
  })
  const qVoyages = useQuery({
    queryKey: [...vk.voyages, 'choix'],
    queryFn: async () => normalizeList((await api.get('/voyages', { params: { per_page: 100, actif: 1 } })).data) as Voyage[],
    enabled: choix === AUTRE,
  })
  const d = id ? qDepart.data : undefined
  const tarifs = choix === AUTRE ? qVoyages.data?.find((v) => v.id === voyageAutre)?.tarifs.filter((t) => t.actif) : d?.tarifs.filter((t) => t.actif)
  // Un seul tarif : une personne est déjà comptée
  const unique = tarifs?.length === 1 ? tarifs[0].id : null
  useEffect(() => { if (unique) setQ((x) => (Object.keys(x).length ? x : { [unique]: 1 })) }, [unique])
  const avoirClient = useAvoirClient(client?.id)
  const avoir = avoirClient.solde
  const personnes = (tarifs ?? []).reduce((s, t) => s + (q[t.id] ?? 0) * t.personnes, 0)
  const quantites = (tarifs ?? []).reduce((s, t) => s + (q[t.id] ?? 0), 0)
  const brut = (tarifs ?? []).reduce((s, t) => s + (q[t.id] ?? 0) * t.prix, 0)
  const total = Math.max(0, brut - (remise ?? 0))
  const plusieurs = usePlusieursModes({ max: total, avoir: avoirClient })
  const verse = plusieurs.actif ? plusieurs.total : acompte ?? 0
  const oublierAvoir = () => { if (mode === 'avoir') setMode('especes'); if (plusieurs.lignes.some((x) => x.mode === 'avoir')) plusieurs.fermer() }
  const attente = complet || (d?.restantes !== null && d?.restantes !== undefined && personnes > d.restantes)

  const m = useMutation({
    mutationFn: async () => {
      let clientId = client?.id ?? clientCree.current
      if (!clientId && nouveau) {
        const c = (await api.post('/clients', { nom: nouveau.nom.trim(), prenom: nouveau.prenom.trim() || undefined, telephone: nouveau.telephone.trim() || undefined })).data
        clientId = (c?.data ?? c)?.id as number
        clientCree.current = clientId // un nouvel essai ne recrée pas le client
      }
      let dep = id
      if (choix === AUTRE) {
        dep = ((await api.post(`/voyages/${voyageAutre}/departs`, { date_depart: dateAutre, prive: true, places: null })).data as DepartDetail).id
        setChoix(String(dep))
      }
      return (await api.post('/inscriptions', {
        depart_id: dep, client_id: clientId, cle: cle.current, liste_attente: attente,
        lignes: Object.entries(q).filter(([, n]) => n > 0).map(([tarif_id, quantite]) => ({ tarif_id: Number(tarif_id), quantite })),
        remise: remise ?? 0, notes: notes.trim() || null,
        ...(verse > 0 && !attente ? { acompte: plusieurs.actif ? { modes: plusieurs.corps() } : { montant: acompte, mode_paiement: mode } } : {}),
      })).data as Inscription
    },
    onSuccess: (i) => {
      rafraichir()
      onDone(i)
    },
    onError: (e: any) => {
      if (e?.response?.data?.code === 'complet') setComplet(true)
      qDepart.refetch()
      setErreur(errorMessage(e, "L'inscription n'a pas pu être enregistrée. Vérifiez la connexion, puis réessayez : elle ne sera pas créée deux fois."))
    },
  })
  const valider = (e: React.FormEvent) => {
    e.preventDefault()
    if (m.isPending) return
    if (!client && !nouveau?.nom.trim()) return setErreur('Choisissez un client.')
    if (!choix) return setErreur('Choisissez un départ.')
    if (choix === AUTRE && (!voyageAutre || !dateAutre)) return setErreur('Choisissez le voyage et la date.')
    if (!quantites) return setErreur('Ajoutez au moins une personne.')
    if ((remise ?? 0) > brut) return setErreur('La remise dépasse le prix.')
    if (plusieurs.actif && plusieurs.erreur && !attente) return setErreur(plusieurs.erreur)
    if (verse > total) return setErreur("L'acompte dépasse le montant à payer.")
    if (!plusieurs.actif && acompte && mode === 'avoir' && avoirClient.chargement) return setErreur("L'avoir du client est en cours de vérification.")
    if (!plusieurs.actif && acompte && mode === 'avoir' && acompte > avoir) return setErreur(`L'avoir disponible est de ${money(avoir)}.`)
    setErreur('')
    m.mutate()
  }
  const choisir = (v: string) => { setChoix(v); setQ({}); setComplet(false); setErreur('') }

  return (
    <form onSubmit={valider} noValidate>
      <div className="space-y-5">
        <ClientPicker value={client} newClient={nouveau} onSelect={(c) => { setClient(c); oublierAvoir() }} onNewClient={(c) => { clientCree.current = null; setNouveau(c); oublierAvoir() }} autoFocus={!clientInitial} />

        {departId ? (
          <div className="flex items-center gap-3 rounded-xl bg-[#F3F6FB] px-4 py-3 dark:bg-[#151f35]">
            <span aria-hidden className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#052468]/[0.08] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]"><CalendarDays size={18} /></span>
            <div className="min-w-0 text-sm">
              <div className="truncate font-semibold text-gray-900 dark:text-gray-100">{d?.voyage?.nom ?? 'Chargement…'}</div>
              {d && <div className="text-xs text-gray-600 dark:text-gray-300">{dateFr(d.date_depart)}{d.restantes !== null && `, ${pluriel(d.restantes, 'place')} libre${d.restantes > 1 ? 's' : ''}`}</div>}
            </div>
          </div>
        ) : (
          <ChampListe label="Départ" requis Icone={CalendarDays} value={choix} onChange={choisir} vide={qDeparts.isLoading ? 'Chargement…' : 'Choisir un départ'}
            options={[
              ...(qDeparts.data ?? []).filter((x) => x.statut === 'ouvert' && (!x.voyage?.sur_mesure || x.id === choixInitial)).map((x) => ({
                value: String(x.id),
                label: `${x.voyage?.nom}, ${dateFr(x.date_depart)}${x.restantes === null ? '' : x.restantes === 0 ? ' (complet)' : ` (${pluriel(x.restantes, 'place')})`}`,
              })),
              { value: AUTRE, label: 'Autre date, à la demande du client' },
            ]} />
        )}

        {choix === AUTRE && (
          <GrilleChamps>
            <ChampListe label="Voyage" requis value={voyageAutre ? String(voyageAutre) : ''} vide="Choisir un voyage"
              onChange={(v) => { setVoyageAutre(Number(v) || null); setQ({}) }}
              options={(qVoyages.data ?? []).map((v) => ({ value: String(v.id), label: v.nom }))} />
            <Champ label="Date de départ" requis type="date" min={auj()} value={dateAutre} onChange={setDateAutre} />
          </GrilleChamps>
        )}

        {tarifs && (
          <GroupeChamps titre="Qui part ?">
            <ul className="divide-y divide-[#052468]/[0.07] overflow-hidden rounded-xl border border-[#052468]/[0.12] dark:divide-white/[0.07] dark:border-white/[0.1]">
              {tarifs.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5">
                  <span className="min-w-0 text-sm font-medium text-gray-900 dark:text-gray-100">{t.libelle}
                    <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{money(t.prix)}{t.personnes === 0 ? ', sans place' : t.personnes > 1 ? `, pour ${t.personnes} personnes` : ''}</span></span>
                  <Quantite label={t.libelle} value={q[t.id] ?? 0} onChange={(n) => { setQ({ ...q, [t.id]: n }); setComplet(false); setErreur('') }} />
                </li>
              ))}
            </ul>
          </GroupeChamps>
        )}
        {id && qDepart.isLoading && <p className="inline-flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"><CircularProgress size={16} color="inherit" /> Chargement des tarifs…</p>}

        {attente && quantites > 0 && (
          <Alert severity="warning" sx={{ borderRadius: '10px' }}>Pas assez de places sur ce départ. Le client sera mis en liste d'attente, sans facture ni paiement.</Alert>
        )}

        {tarifs && !attente && (plusieurs.actif ? <PlusieursModes p={plusieurs} /> : (
          <GrilleChamps>
            <ChampMontant label="Acompte reçu" placeholder="Facultatif" value={acompte} onChange={setAcompte}
              actions={total > 0 && acompte !== total ? <ActionLibelle onClick={() => setAcompte(mode === 'avoir' ? Math.min(total, avoir) : total)}>Tout payer</ActionLibelle> : undefined} />
            <ChampListe label="Mode de paiement" Icone={Wallet} value={mode} onChange={setMode} disabled={!acompte}
              options={avoirClient.options}
              aide={avoir > 0 && mode !== 'avoir' ? <span className="text-emerald-700 dark:text-emerald-300">Ce client a {money(avoir)} d'avoir.</span> : undefined} />
            {total > 0 && <div className="-mt-2 sm:col-span-2"><LienPlusieursModes p={plusieurs} montant={acompte} mode={mode} /></div>}
          </GrilleChamps>
        ))}
        <Depliant label="Remise et note" ouvert={ouvertRemise} onBasculer={() => setOuvertRemise(!ouvertRemise)}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
            <ChampMontant label="Remise" value={remise} onChange={setRemise} zeroVide />
            <Champ label="Notes internes" Icone={StickyNote} maxLength={5000} value={notes} onChange={setNotes} />
          </div>
        </Depliant>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} orange libelle={attente && quantites > 0 ? "Liste d'attente" : 'Inscrire'}
        gauche={(
          <div>
            <div className="text-xl font-bold tabular-nums text-gray-900 dark:text-gray-100">{money(total)}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{pluriel(personnes, 'place')}{verse > 0 && !attente ? `, reste ${money(Math.max(0, total - verse))}` : ''}</div>
          </div>
        )} />
    </form>
  )
}
