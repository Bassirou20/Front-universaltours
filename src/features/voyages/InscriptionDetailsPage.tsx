// src/features/voyages/InscriptionDetailsPage.tsx — une inscription : personnes, voyageurs, argent
import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import LinearProgress from '@mui/material/LinearProgress'
import {
  Ban, BookUser, CalendarDays, Check, ChevronLeft, FileDown, Globe2, ListChecks, MessageCircle, Pencil, Phone, Plus, Repeat, StickyNote, Trash2, User, Users, Wallet,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money, normalizeList } from '../../lib/helpers'
import { erreurTelephone } from '../../lib/saisie'
import { openWhatsApp } from '../../lib/whatsapp'
import { PaiementForm } from './PaiementForm'
import { CarnetSection } from './CarnetVoyage'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { Champ, ChampListe, ChampMontant, ChoixRadio, ErreurFormulaire, GrilleChamps, GroupeChamps, PiedFormulaire } from '../../ui/Champs'
import { EnteteFiche, LigneInfo, LignesInfos, menuFiche, SectionFiche } from '../../ui/Fiche'
import { errorMessage } from '../visas/visaShared'
import { TachesFiche, useAjoutTache } from '../taches/TachesFiche'
import { initiales } from '../clients/clientShared'
import { DossierBloc } from '../dossiers/dossierShared'
import { carte, dateFr, DepartBadge, delai, InscriptionBadge, messageClient, modeLabel, MODES_SANS_AVOIR, ouvrirPdf, pluriel, Quantite, useRafraichir, useRetour, vk, type Depart, type DepartDetail, type Inscription, type Voyageur } from './voyageShared'
import { LogoMode } from '../../ui/Logos'
import { nomMembre } from '../../ui/Createur'
import { toastErreur, TOAST_NUMERO_INVALIDE, TOAST_SANS_TELEPHONE } from '../../lib/erreurs'
import { useLectureSeule } from '../../ui/LectureSeule'

type Faire = (chemin: string, body: Record<string, unknown>, message: string) => Promise<boolean>
const liste = 'divide-y divide-[#052468]/[0.07] rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]'

/* ── Personnes et remise ─────────────────────────────────────────────────── */
function PersonnesForm({ i, faire, pending, onCancel }: { i: Inscription; faire: (body: Record<string, unknown>) => Promise<any>; pending: boolean; onCancel: () => void }) {
  const q = useQuery({ queryKey: vk.depart(i.depart?.id ?? 0), queryFn: async () => (await api.get(`/departs/${i.depart!.id}`)).data as DepartDetail, enabled: !!i.depart })
  const [gardees, setGardees] = useState<Record<number, number>>(Object.fromEntries(i.lignes.map((l) => [l.id, l.quantite])))
  const [ajout, setAjout] = useState<Record<number, number>>({})
  const [remise, setRemise] = useState<number | null>(i.remise)
  const [trop, setTrop] = useState<number | null>(null)
  const [erreur, setErreur] = useState('')
  const autres = (q.data?.tarifs ?? []).filter((t) => t.actif && !i.lignes.some((l) => l.tarif_id === t.id))
  const brut = i.lignes.reduce((s, l) => s + (gardees[l.id] ?? 0) * l.prix_unitaire, 0) + autres.reduce((s, t) => s + (ajout[t.id] ?? 0) * t.prix, 0)
  const total = Math.max(0, brut - (remise ?? 0))

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault()
    setErreur('')
    const lignes = [...i.lignes.map((l) => ({ id: l.id, quantite: gardees[l.id] ?? 0 })), ...autres.map((t) => ({ tarif_id: t.id, quantite: ajout[t.id] ?? 0 }))]
    const err = await faire({ lignes, remise: remise ?? 0, ...(trop !== null ? { avoir_confirme: true } : {}) })
    if (!err) return
    if (err?.response?.data?.code === 'trop_percu') setTrop(Number(err.response.data.montant))
    else setErreur(errorMessage(err, "La modification n'a pas pu être enregistrée."))
  }
  const rang = (cle: string, libelle: string, sous: string, n: number, set: (v: number) => void) => (
    <li key={cle} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
      <span className="min-w-0 text-sm font-medium text-gray-900 dark:text-gray-100">{libelle}<span className="block text-[13px] font-normal text-gray-500 dark:text-gray-400">{sous}</span></span>
      <Quantite label={libelle} value={n} onChange={(v) => { set(v); setTrop(null); setErreur('') }} />
    </li>
  )
  return (
    <form noValidate onSubmit={envoyer}>
      <div className="space-y-4">
        <ul className={liste} aria-label="Personnes">
          {i.lignes.map((l) => rang(`l${l.id}`, l.libelle, `${money(l.prix_unitaire)}, prix convenu`, gardees[l.id] ?? 0, (v) => setGardees({ ...gardees, [l.id]: v })))}
          {autres.map((t) => rang(`t${t.id}`, t.libelle, money(t.prix), ajout[t.id] ?? 0, (v) => setAjout({ ...ajout, [t.id]: v })))}
        </ul>
        <ChampMontant label="Remise" value={remise} zeroVide onChange={(n) => { setRemise(n); setTrop(null) }} className="sm:max-w-[240px]" />
        {trop !== null && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Le client a déjà payé {money(trop)} de plus que le nouveau montant. Cette somme sera ajoutée à son avoir.</Alert>}
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
        <div className="flex items-baseline justify-between gap-3 rounded-[10px] bg-[#F3F6FB] px-4 py-3 dark:bg-[#151f35]">
          <span className="text-sm text-gray-600 dark:text-gray-300">Nouveau prix convenu</span>
          <span className="text-lg font-bold tabular-nums text-gray-900 dark:text-white">{money(total)}</span>
        </div>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={pending} libelle={trop !== null ? 'Confirmer la mise en avoir' : 'Enregistrer'} />
    </form>
  )
}

/* ── Voyageurs ───────────────────────────────────────────────────────────── */
const VIDE: Voyageur = { nom: '', prenom: '', telephone: '', date_naissance: '', passeport_numero: '', passeport_expiration: '', nationalite: '', remarques: '' }
/** Date de l'API (« 2030-01-15T00:00:00Z ») pour un champ date. */
const jour = (v?: string | null) => String(v ?? '').slice(0, 10)
/** `completer` : une ligne vide par nom qui manque, pour ne pas les ajouter une à une. */
function VoyageursForm({ i, max, completer, faire, pending, onCancel }: { i: Inscription; max: number; completer?: boolean; faire: (body: Record<string, unknown>) => Promise<any>; pending: boolean; onCancel: () => void }) {
  const [vs, setVs] = useState<Voyageur[]>(() => {
    const saisis = i.voyageurs.length ? i.voyageurs.map((v) => ({ ...VIDE, ...v })) : [{ ...VIDE, nom: i.client?.nom ?? '', prenom: i.client?.prenom ?? '', telephone: i.client?.telephone ?? '', date_naissance: i.client?.date_naissance ?? null, passeport_numero: i.client?.passeport_numero ?? null, passeport_expiration: i.client?.passeport_expiration ?? null }]
    return completer ? [...saisis, ...Array.from({ length: Math.min(10, Math.max(0, max - saisis.length)) }, () => ({ ...VIDE }))] : saisis
  })
  const [erreur, setErreur] = useState('')
  const [essai, setEssai] = useState(false)
  const maj = (k: number, p: Partial<Voyageur>) => setVs(vs.map((v, n) => (n === k ? { ...v, ...p } : v)))
  return (
    <form noValidate onSubmit={async (e) => {
      e.preventDefault()
      setEssai(true)
      if (vs.some((v) => v.nom.trim() && erreurTelephone(v.telephone ?? ''))) return
      const body = vs.filter((v) => v.nom.trim()).map((v) => ({ ...v, date_naissance: jour(v.date_naissance) || null, passeport_expiration: jour(v.passeport_expiration) || null }))
      const err = await faire({ voyageurs: body })
      if (err) setErreur(errorMessage(err, "Les voyageurs n'ont pas pu être enregistrés."))
    }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-500 dark:text-gray-400">Les noms apparaissent sur les listes du départ, les bons d'échange, le carnet de voyage et la facture. Un voyageur sans nom n'est pas gardé.</p>
        {vs.map((v, k) => (
          <div key={k} role="group" aria-labelledby={`voyageur-${k}`} className="rounded-xl border border-[#052468]/[0.1] p-4 dark:border-white/[0.1]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 id={`voyageur-${k}`} className="text-[15px] font-bold text-[var(--ut-navy)] dark:text-white">Voyageur {k + 1}</h3>
              <IconButton size="small" aria-label={`Retirer le voyageur ${k + 1}`} title="Retirer" onClick={() => setVs(vs.filter((_, n) => n !== k))} sx={{ color: 'error.main' }}><Trash2 size={18} /></IconButton>
            </div>
            <GrilleChamps cols={3}>
              <Champ label="Prénom" Icone={User} maxLength={100} value={v.prenom ?? ''} onChange={(x) => maj(k, { prenom: x })} />
              <Champ label="Nom" requis maxLength={100} value={v.nom} onChange={(x) => maj(k, { nom: x })} />
              <Champ label="Téléphone" Icone={Phone} type="tel" maxLength={40} value={v.telephone ?? ''} onChange={(x) => maj(k, { telephone: x })} erreur={essai && !!v.nom.trim() && erreurTelephone(v.telephone ?? '')} />
              <Champ label="Né(e) le" type="date" value={jour(v.date_naissance)} onChange={(x) => maj(k, { date_naissance: x })} />
              <Champ label="Nationalité" Icone={Globe2} maxLength={60} value={v.nationalite ?? ''} onChange={(x) => maj(k, { nationalite: x })} />
              <Champ label="Passeport" Icone={BookUser} maxLength={40} value={v.passeport_numero ?? ''} onChange={(x) => maj(k, { passeport_numero: x })} />
              {(i.depart?.voyage?.passeport_requis || v.passeport_numero || v.passeport_expiration) && <Champ label="Passeport valable jusqu'au" type="date" value={jour(v.passeport_expiration)} onChange={(x) => maj(k, { passeport_expiration: x })} />}
              <Champ className="sm:col-span-2" label="Remarques pour le guide" maxLength={500} placeholder="Allergie, régime…" value={v.remarques ?? ''} onChange={(x) => maj(k, { remarques: x })} />
            </GrilleChamps>
          </div>
        ))}
        {vs.length < max && <Button onClick={() => setVs([...vs, { ...VIDE }])} startIcon={<Plus size={18} />} sx={{ ml: -1 }}>Ajouter un voyageur ({vs.length} sur {max})</Button>}
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={pending} />
    </form>
  )
}

/* ── Report ──────────────────────────────────────────────────────────────── */
function ReportForm({ i, faire, pending, onCancel }: { i: Inscription; faire: Faire; pending: boolean; onCancel: () => void }) {
  const q = useQuery({ queryKey: [...vk.departs, 'choix', 0], queryFn: async () => normalizeList((await api.get('/departs', { params: { per_page: 100 } })).data) as Depart[] })
  const [choix, setChoix] = useState('')
  const [tente, setTente] = useState(false)
  const departs = (q.data ?? []).filter((d) => d.id !== i.depart?.id && d.statut !== 'annule' && !d.voyage?.sur_mesure)
    .sort((a, b) => Number(b.voyage_id === i.depart?.voyage_id) - Number(a.voyage_id === i.depart?.voyage_id))
  const options = departs.map((d) => {
    const plein = i.statut === 'inscrit' && d.restantes !== null && d.restantes < i.nb_places
    return { value: String(d.id), disabled: plein, label: `${d.voyage?.nom}, ${dateFr(d.date_depart)}${d.restantes !== null ? ` (${plein ? 'pas assez de places' : pluriel(d.restantes, 'place')})` : ''}` }
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setTente(true); if (choix) faire('deplacer', { depart_id: Number(choix) }, 'Inscription reportée') }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">Le prix convenu et les paiements suivent l'inscription.</p>
        <ChampListe label="Nouveau départ" requis Icone={CalendarDays} value={choix} onChange={setChoix} options={options}
          vide={q.isLoading ? 'Chargement…' : 'Choisir un départ'}
          erreur={tente && !choix && 'Choisissez le départ.'}
          aide={!q.isLoading && !options.length ? "Aucun autre départ n'est disponible." : undefined} />
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={pending} libelle="Reporter" IconeAction={Repeat} />
    </form>
  )
}

/* ── Annulation ──────────────────────────────────────────────────────────── */
function AnnulationForm({ i, faire, pending, onCancel }: { i: Inscription; faire: Faire; pending: boolean; onCancel: () => void }) {
  const [motif, setMotif] = useState('')
  const [penalite, setPenalite] = useState<number | null>(null)
  const [retour, setRetour] = useState<'avoir' | 'remboursement'>('avoir')
  const [mode, setMode] = useState('especes')
  const aRendre = Math.max(0, i.paye - (penalite ?? 0))
  const resteDu = Math.max(0, (penalite ?? 0) - i.paye)
  const trop = (penalite ?? 0) > i.montant_total
  const places = i.nb_places > 1 ? `${i.nb_places} places seront libérées` : '1 place sera libérée'
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!trop) faire('annuler', { motif: motif.trim() || null, penalite: penalite ?? 0, ...(aRendre > 0 ? { retour, ...(retour === 'remboursement' ? { mode_remboursement: mode } : {}) } : {}) }, 'Inscription annulée') }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">{i.statut === 'inscrit' ? `${places} sur le départ. Le client a payé ${money(i.paye)}.` : "Le client quitte la liste d'attente."}</p>
        <Champ label="Motif" maxLength={500} value={motif} onChange={setMotif} />
        {i.statut === 'inscrit' && (
          <ChampMontant label="Pénalité gardée" value={penalite} zeroVide onChange={setPenalite} className="sm:max-w-[260px]"
            erreur={trop && `La pénalité ne peut pas dépasser ${money(i.montant_total)}.`} aide="Laissez vide s'il n'y a pas de pénalité." />
        )}
        {aRendre > 0 && !trop && (
          <GroupeChamps titre={`À rendre au client : ${money(aRendre)}`} className="rounded-xl border border-[#052468]/[0.1] p-4 dark:border-white/[0.1]">
            <ChoixRadio value={retour} onChange={setRetour} options={[
              { value: 'avoir', label: 'En avoir', aide: 'Utilisable sur une prochaine facture.' },
              { value: 'remboursement', label: 'Remboursement', aide: "L'argent sort de la caisse." },
            ]} />
            {retour === 'remboursement' && <ChampListe label="Mode de remboursement" value={mode} onChange={setMode} options={MODES_SANS_AVOIR} />}
          </GroupeChamps>
        )}
        {resteDu > 0 && !trop && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Le client devra encore {money(resteDu)} de pénalité.</Alert>}
      </div>
      <PiedFormulaire onAnnuler={onCancel} annuler="Garder l'inscription" enCours={pending} desactive={trop} libelle="Annuler l'inscription" IconeAction={Ban} danger />
    </form>
  )
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function InscriptionDetailsPage() {
  const lecture = useLectureSeule()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const rafraichir = useRafraichir()
  const retour = useRetour('/inscriptions')
  const [params, setParams] = useSearchParams()
  // « Compléter les noms » depuis la page du départ ouvre directement la fenêtre des voyageurs
  const [modale, setModale] = useState<'personnes' | 'voyageurs' | 'report' | 'annuler' | null>(params.get('ouvrir') === 'voyageurs' ? 'voyageurs' : null)
  const [completer] = useState(modale === 'voyageurs')
  useEffect(() => {
    if (params.has('ouvrir')) setParams((p) => { p.delete('ouvrir'); return p }, { replace: true })
  }, [params, setParams])
  const [encaisser, setEncaisser] = useState(false)
  const ajoutTache = useAjoutTache()
  const [notes, setNotes] = useState<string | null>(null)

  const q = useQuery({ queryKey: vk.inscription(id!), queryFn: async () => (await api.get(`/inscriptions/${id}`)).data as Inscription, retry: (n, e: any) => e?.response?.status !== 404 && n < 2 })
  const i = q.data
  useEffect(() => { setEncaisser(false); setNotes(null) }, [id])
  const recu = (n: Inscription) => { qc.setQueryData(vk.inscription(id!), n); rafraichir() }

  const mPost = useMutation({ mutationFn: async ({ chemin, body }: { chemin: string; body: Record<string, unknown> }) => (await api.post(`/inscriptions/${id}/${chemin}`, body)).data as Inscription })
  const mPut = useMutation({ mutationFn: async (body: Record<string, unknown>) => (await api.put(`/inscriptions/${id}`, body)).data as Inscription })
  const pending = mPost.isPending || mPut.isPending
  const faire: Faire = async (chemin, body, message) => {
    if (pending) return false
    try {
      recu(await mPost.mutateAsync({ chemin, body }))
      setModale(null)
      toast.push({ title: message, tone: 'success' })
      return true
    } catch (e) {
      q.refetch()
      toast.push(toastErreur("L'inscription n'a pas pu être modifiée", e))
      return false
    }
  }
  /** Renvoie l'erreur, pour que le formulaire l'explique. */
  const modifier = async (body: Record<string, unknown>) => {
    try {
      recu(await mPut.mutateAsync(body))
      setModale(null)
      toast.push({ title: 'Inscription modifiée', tone: 'success' })
      return null
    } catch (e) { return e }
  }

  if (q.isError) return (q.error as any)?.response?.status === 404
    ? <div className={cx(carte, 'p-10 text-center text-sm text-gray-600 dark:text-gray-300')}>Cette inscription n'existe plus. <button className="font-semibold underline" onClick={() => navigate('/inscriptions')}>Voir les inscriptions</button></div>
    : <LoadError what="cette inscription" erreur={q.error} onRetry={() => q.refetch()} />
  if (!i) return <div className="space-y-3">{[0, 1, 2].map((k) => <div key={k} className="h-24 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />)}</div>

  const nom = [i.client?.prenom, i.client?.nom].filter(Boolean).join(' ') || 'Client supprimé'
  const actif = i.statut !== 'annulee'
  const max = i.lignes.reduce((s, l) => s + l.quantite * Math.max(1, l.personnes), 0)
  const aTraiter = i.depart?.statut === 'annule' && actif
  const pct = i.montant_du > 0 ? Math.min(100, Math.round((i.paye / i.montant_du) * 100)) : 0
  const garde = i.statut === 'inscrit' && i.paye <= 0 && i.montant_du > 0 && i.place_gardee_jusqu_au ? new Date(i.place_gardee_jusqu_au) : null
  const gardeDepassee = !!garde && garde < new Date()
  const notesModifiees = notes !== null && notes !== (i.notes ?? '')
  const whatsapp = () => {
    if (!i.client?.telephone) return toast.push(TOAST_SANS_TELEPHONE)
    if (!openWhatsApp(i.client.telephone, messageClient(i))) toast.push(TOAST_NUMERO_INVALIDE)
  }
  const enregistrerNotes = async () => {
    const e = await modifier({ notes: (notes ?? '').trim() || null })
    if (e) toast.push(toastErreur("La note n'a pas pu être enregistrée", e))
    else setNotes(null)
  }
  const sujetTache = { type: 'inscription' as const, id: i.id, client: i.client_id ? { id: i.client_id, label: nom } : null }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <button type="button" onClick={retour} className="group inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
          <ChevronLeft size={18} className="transition-transform group-hover:-translate-x-0.5" /> Inscriptions
        </button>
        <EnteteFiche niveau={1} initiales={i.client ? initiales(i.client) : undefined} Icone={i.client ? undefined : Users}
          titre={(
            <span className="inline-flex flex-wrap items-center gap-2">
              {i.client ? <Link to={`/clients?voir=${i.client_id}`} className="break-words hover:underline">{nom}</Link> : nom}
              <InscriptionBadge statut={i.statut} />
            </span>
          )}
          sousTitre={(
            <>
              {[i.reference, i.createur && `par ${nomMembre(i.createur)}`].filter(Boolean).join(', ')}
              {i.client?.telephone && <>, <a className="hover:underline" href={`tel:${i.client.telephone}`}>{i.client.telephone}</a></>}
              <DossierBloc type="inscription" id={i.id} clientId={i.client_id} dossier={i.dossier} className="mt-1" />
            </>
          )}
          actions={(
            <>
              {actif && <Button variant="outlined" onClick={whatsapp} startIcon={<MessageCircle size={18} className="text-emerald-700 dark:text-emerald-300" />} sx={{ minHeight: 40 }}>WhatsApp</Button>}
              {i.statut === 'attente' && !aTraiter && !lecture && (
                <Button variant="contained" color="primary" disabled={pending} onClick={() => faire('confirmer', {}, 'Place confirmée')} sx={{ minHeight: 40 }}
                  startIcon={mPost.isPending ? <CircularProgress size={16} color="inherit" /> : <Check size={18} />}>
                  Confirmer la place
                </Button>
              )}
              {actif && <ActionsMenu buttonClassName={menuFiche} items={lecture ? [
                { label: 'Ajouter une tâche', icon: <ListChecks size={15} />, onClick: () => ajoutTache.ouvrir(sujetTache) },
              ] : [
                ...(!aTraiter ? [{ label: 'Personnes et remise', icon: <Pencil size={15} />, onClick: () => setModale('personnes') }] : []),
                { label: 'Ajouter une tâche', icon: <ListChecks size={15} />, onClick: () => ajoutTache.ouvrir(sujetTache) },
                { label: 'Reporter', icon: <Repeat size={15} />, onClick: () => setModale('report') },
                { label: 'Annuler', icon: <Ban size={15} />, tone: 'danger', onClick: () => setModale('annuler') },
              ]} />}
            </>
          )} />
      </div>

      {aTraiter && (
        <Alert severity="error" sx={{ borderRadius: '10px', alignItems: 'center' }}
          action={(
            <span className="flex flex-wrap gap-2">
              <Button color="error" variant="outlined" size="small" onClick={() => setModale('report')} startIcon={<Repeat size={16} />}>Reporter</Button>
              <Button color="error" variant="contained" size="small" onClick={() => setModale('annuler')} startIcon={<Ban size={16} />}>Annuler</Button>
            </span>
          )}>
          Le départ est annulé. Reportez ce client sur un autre départ, ou annulez son inscription.
        </Alert>
      )}
      {i.statut === 'annulee' && (
        <Alert severity="error" icon={<Ban size={20} />} sx={{ borderRadius: '10px' }}>
          Inscription annulée{i.annulee_le && ` le ${dateFr(i.annulee_le)}`}{i.motif_annulation && ` : ${i.motif_annulation}`}.{i.penalite > 0 && ` Pénalité : ${money(i.penalite)}.`}
        </Alert>
      )}
      {garde && !aTraiter && (
        <Alert severity={gardeDepassee ? 'warning' : 'info'} sx={{ borderRadius: '10px' }}>
          {gardeDepassee ? 'Place gardée sans acompte depuis le ' : "Place gardée sans acompte jusqu'au "}{garde.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.
        </Alert>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <TachesFiche sujet={sujetTache} />
          {ajoutTache.fenetre}
          <SectionFiche titre="Départ et prix" Icone={CalendarDays}>
            <div className="space-y-4">
              {i.depart && (
                <Link to={`/departs/${i.depart.id}`} className="group flex items-start gap-3 rounded-[10px] bg-[#F3F6FB] px-4 py-3 hover:bg-[#EAF0F8] dark:bg-[#151f35] dark:hover:bg-[#1b2742]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-gray-900 group-hover:underline dark:text-gray-100">{i.depart.voyage?.nom}</span>
                    <span className="block text-[13px] text-gray-500 dark:text-gray-400">
                      {[`${dateFr(i.depart.date_depart)} (${delai(i.depart.date_depart)})`, i.depart.date_retour && `retour le ${dateFr(i.depart.date_retour)}`, i.depart.rendez_vous].filter(Boolean).join(', ')}
                    </span>
                  </span>
                  <DepartBadge d={i.depart} />
                </Link>
              )}
              <ul className={liste}>
                {i.lignes.map((l) => (
                  <li key={l.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 text-gray-900 dark:text-gray-100">{l.libelle}<span className="block text-[13px] text-gray-500 dark:text-gray-400">{l.quantite} à {money(l.prix_unitaire)}</span></span>
                    <span className="shrink-0 tabular-nums">{money(l.quantite * l.prix_unitaire)}</span>
                  </li>
                ))}
                {i.remise > 0 && <li className="flex justify-between gap-3 px-4 py-2.5 text-sm"><span className="text-gray-500 dark:text-gray-400">Remise</span><span className="tabular-nums">-{money(i.remise)}</span></li>}
                <li className="flex justify-between gap-3 px-4 py-2.5 text-sm font-bold text-gray-900 dark:text-white"><span>Prix convenu</span><span className="tabular-nums">{money(i.montant_total)}</span></li>
              </ul>
            </div>
          </SectionFiche>

          <SectionFiche titre={`Voyageurs (${i.voyageurs.length} sur ${max})`} Icone={Users} sansMarge
            actions={actif && <Button size="small" onClick={() => setModale('voyageurs')} startIcon={<Pencil size={16} />}>{i.voyageurs.length ? 'Modifier' : 'Compléter'}</Button>}>
            {i.voyageurs.length === 0 ? <p className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">Les noms apparaissent sur la liste du guide et sur la facture.</p> : (
              <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
                {i.voyageurs.map((v) => (
                  <li key={v.id} className="px-4 py-2.5 text-sm">
                    <span className="font-medium text-gray-900 dark:text-gray-100">{[v.prenom, v.nom].filter(Boolean).join(' ')}</span>
                    <span className="block text-[13px] text-gray-500 dark:text-gray-400">{[v.telephone, v.nationalite, v.passeport_numero && `passeport ${v.passeport_numero}${v.passeport_expiration ? ` (jusqu'au ${new Date(`${jour(v.passeport_expiration)}T00:00:00`).toLocaleDateString('fr-FR')})` : ''}`, v.remarques].filter(Boolean).join(', ') || 'Aucun détail'}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionFiche>

          <SectionFiche titre="Notes internes" Icone={StickyNote}>
            <Champ label={<span className="sr-only">Notes internes</span>} lignes={3} maxLength={5000} disabled={!actif} placeholder="Ce qu'il faut retenir sur ce client"
              value={notes ?? i.notes ?? ''} onChange={setNotes} />
            {notesModifiees && (
              <div className="mt-3 flex justify-end gap-2">
                <Button onClick={() => setNotes(null)} disabled={pending}>Annuler</Button>
                <Button variant="contained" disabled={pending} onClick={enregistrerNotes}
                  startIcon={mPut.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}>
                  Enregistrer
                </Button>
              </div>
            )}
          </SectionFiche>
        </div>

        <div className="min-w-0 space-y-4">
        <SectionFiche titre="Paiement" Icone={Wallet}
          actions={i.facture && i.facture.statut !== 'annule' && (
            <Button size="small" startIcon={<FileDown size={16} />} aria-label={`Ouvrir la facture ${i.facture.numero}`}
              onClick={async () => { try { await ouvrirPdf(`/factures/${i.facture!.id}/pdf`) } catch (e) { toast.push(toastErreur("La facture PDF n'a pas pu être ouverte", e)) } }}>
              {i.facture.numero}
            </Button>
          )}>
          <div className="space-y-4">
            {i.statut === 'attente' ? <p className="text-sm text-gray-500 dark:text-gray-400">La facture sera créée quand la place sera confirmée.</p> : (
              <>
                <LignesInfos className="tabular-nums">
                  <LigneInfo label={i.statut === 'annulee' ? 'Pénalité due' : 'Total'} className="font-bold">{money(i.montant_du)}</LigneInfo>
                  <LigneInfo label="Encaissé" className="!text-emerald-700 dark:!text-emerald-300">{money(i.paye)}</LigneInfo>
                  <LigneInfo label="Reste à payer" className={i.reste > 0 ? '!text-red-700 dark:!text-red-400' : '!text-gray-500'}>{money(i.reste)}</LigneInfo>
                </LignesInfos>
                {i.montant_du > 0 && <LinearProgress variant="determinate" value={pct} color="success" aria-label={`Payé à ${pct} %`} sx={{ height: 6, borderRadius: 3 }} />}
              </>
            )}
            {i.paiements.length > 0 && (
              <ul className="divide-y divide-[#052468]/[0.07] text-[13px] dark:divide-white/[0.07]">
                {i.paiements.map((p) => {
                  const n = Number(p.montant)
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="flex min-w-0 items-center gap-2 text-gray-600 dark:text-gray-300">
                        <LogoMode mode={p.mode_paiement} taille={18} />
                        <span className="min-w-0">{[dateFr(p.date_paiement), n < 0 ? (p.mode_paiement === 'avoir' ? 'mis en avoir' : `remboursé (${modeLabel(p.mode_paiement)})`) : modeLabel(p.mode_paiement), p.reference].filter(Boolean).join(', ')}</span>
                      </span>
                      <span className={cx('shrink-0 font-semibold tabular-nums', n < 0 ? 'text-red-700 dark:text-red-400' : 'text-gray-900 dark:text-gray-100')}>{money(n)}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            {i.reste > 0 && i.statut !== 'attente' && (encaisser ? (
              <div className="rounded-xl border border-[#052468]/[0.1] p-4 dark:border-white/[0.1]">
                <PaiementForm id={i.id} clientId={i.client_id} reste={i.reste} onCancel={() => setEncaisser(false)} onErreur={() => q.refetch()} onDone={(n) => { recu(n); setEncaisser(false) }} />
              </div>
            ) : <Button variant="contained" color="primary" fullWidth onClick={() => setEncaisser(true)} startIcon={<Wallet size={18} />} sx={{ minHeight: 44 }}>Encaisser</Button>)}
          </div>
        </SectionFiche>
        {i.statut === 'inscrit' && i.depart && i.depart.statut !== 'annule' && <CarnetSection i={i} />}
        </div>
      </div>

      <Modal open={modale === 'personnes'} onClose={() => setModale(null)} title="Personnes et remise" widthClass="max-w-lg"><PersonnesForm i={i} faire={modifier} pending={pending} onCancel={() => setModale(null)} /></Modal>
      <Modal open={modale === 'voyageurs'} onClose={() => setModale(null)} title="Voyageurs" widthClass="max-w-2xl"><VoyageursForm i={i} max={max} completer={completer} faire={modifier} pending={pending} onCancel={() => setModale(null)} /></Modal>
      <Modal open={modale === 'report'} onClose={() => setModale(null)} title="Reporter sur un autre départ" widthClass="max-w-lg"><ReportForm i={i} faire={faire} pending={pending} onCancel={() => setModale(null)} /></Modal>
      <Modal open={modale === 'annuler'} onClose={() => setModale(null)} title="Annuler l'inscription ?" widthClass="max-w-md"><AnnulationForm i={i} faire={faire} pending={pending} onCancel={() => setModale(null)} /></Modal>
    </div>
  )
}
