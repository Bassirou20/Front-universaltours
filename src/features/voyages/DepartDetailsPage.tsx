// src/features/voyages/DepartDetailsPage.tsx — un départ : inscrits et argent, voyageurs, prestations
import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import {
  Ban, Check, ChevronDown, ChevronLeft, Compass, Copy, FileDown, ListChecks, Lock, Megaphone, MessageCircle, Pencil, Plus, Receipt, Repeat, Search,
  StickyNote, Tag, Trash2, TrendingUp, Truck, Users, Wallet,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { Champ, ChampListe, ChampMontant, ErreurFormulaire, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { EnteteFiche, menuFiche, SectionFiche, TuileFiche } from '../../ui/Fiche'
import { OngletsListe } from '../../ui/Liste'
import { useUrlState } from '../../hooks/useUrlState'
import { errorMessage } from '../visas/visaShared'
import { TachesFiche, useAjoutTache } from '../taches/TachesFiche'
import { auj, carte, Categorie, dateFr, delai, DepartBadge, InscriptionBadge, ouvrirPdf, placeEnRetard, Places, pluriel, Reglement, useRafraichir, useRetour, vk, type DepartDetail, type InscriptionLigne } from './voyageShared'
import { DepartForm } from './DepartForm'
import { InscriptionModal } from './InscriptionModal'
import { PaiementForm } from './PaiementForm'
import { ReportGroupeModal } from './ReportGroupeModal'
import { AnnonceModal } from './AnnonceModal'
import { PrestationsOnglet } from './PrestationsOnglet'
import { VoyageursOnglet } from './VoyageursOnglet'
import { actives } from './prestationShared'
import { TOAST_NUMERO_INVALIDE, TOAST_SANS_TELEPHONE, toastCopie, toastErreur } from '../../lib/erreurs'
import { useLectureSeule } from '../../ui/LectureSeule'

const CATEGORIES_COUT = [
  { value: 'transport', label: 'Transport' }, { value: 'hotel_externe', label: 'Hôtel' }, { value: 'billet_externe', label: 'Billet' }, { value: 'autre', label: 'Autre' },
]
const REGLEMENTS = [{ value: 'en_attente', label: 'À payer' }, { value: 'paye', label: 'Déjà payé' }]

function DepenseForm({ departId, onDone, onCancel }: { departId: number; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const [f, setF] = useState({ libelle: '', fournisseur_nom: '', categorie: 'transport', statut: 'en_attente' })
  const [montant, setMontant] = useState<number | null>(null)
  const [tente, setTente] = useState(false)
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: async () => api.post('/depenses', { ...f, libelle: f.libelle.trim(), fournisseur_nom: f.fournisseur_nom.trim() || null, montant, date_depense: auj(), depart_id: departId }),
    onSuccess: () => { toast.push({ title: 'Coût ajouté', tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "Le coût n'a pas pu être enregistré.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setTente(true); if (!f.libelle.trim() || !montant) return; setErreur(''); m.mutate() }}>
      <div className="space-y-4">
        <Champ label="Prestation" requis Icone={Receipt} autoFocus maxLength={190} placeholder="Location du bus" value={f.libelle} onChange={(v) => setF({ ...f, libelle: v })}
          erreur={tente && !f.libelle.trim() && 'Indiquez la prestation.'} />
        <GrilleChamps>
          <ChampMontant label="Montant" requis zeroVide value={montant} onChange={setMontant} erreur={tente && !montant && 'Indiquez le montant.'} />
          <Champ label="Fournisseur" Icone={Truck} maxLength={190} value={f.fournisseur_nom} onChange={(v) => setF({ ...f, fournisseur_nom: v })} />
          <ChampListe label="Catégorie" Icone={Tag} value={f.categorie} onChange={(v) => setF({ ...f, categorie: v })} options={CATEGORIES_COUT} />
          <ChampListe label="Règlement" Icone={Wallet} value={f.statut} onChange={(v) => setF({ ...f, statut: v })} options={REGLEMENTS} />
        </GrilleChamps>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} libelle="Ajouter" IconeAction={Plus} orange />
    </form>
  )
}

/** Les deux listes du départ : l'une pour l'agence et son guide, l'autre pour l'hôtel ou le transporteur. */
function DocumentsDepart({ id }: { id: number }) {
  const toast = useToast()
  const [ancre, setAncre] = useState<HTMLElement | null>(null)
  const [pdf, setPdf] = useState(false)
  const ouvrir = async (url: string) => {
    setAncre(null); setPdf(true)
    try { await ouvrirPdf(url) } catch (e) { toast.push(toastErreur("Le document n'a pas pu être ouvert", e)) }
    setPdf(false)
  }
  const choix = [
    { url: `/departs/${id}/liste`, label: 'Liste du guide', aide: 'Téléphones, remarques et restes à payer' },
    { url: `/departs/${id}/participants`, label: 'Liste des participants', aide: "Pour l'hôtel ou le transporteur, sans les prix" },
  ]
  return (
    <>
      <Button variant="outlined" disabled={pdf} sx={{ minHeight: 40 }} aria-haspopup="menu" aria-expanded={!!ancre} onClick={(e) => setAncre(e.currentTarget)}
        startIcon={pdf ? <CircularProgress size={16} color="inherit" /> : <FileDown size={18} />} endIcon={<ChevronDown size={18} />}>
        Documents
      </Button>
      <Menu anchorEl={ancre} open={!!ancre} onClose={() => setAncre(null)}>
        {choix.map((c) => (
          <MenuItem key={c.url} onClick={() => ouvrir(c.url)} sx={{ py: 1 }}>
            <span><span className="block text-sm font-medium">{c.label}</span><span className="block text-xs text-gray-500 dark:text-gray-400">{c.aide}</span></span>
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

export default function DepartDetailsPage() {
  const lecture = useLectureSeule()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const rafraichir = useRafraichir()
  const [modale, setModale] = useState<'editer' | 'inscrire' | 'depense' | 'annuler' | 'reporter' | 'annonce' | null>(null)
  const [supprimer, setSupprimer] = useState(false)
  const ajoutTache = useAjoutTache()
  const [motif, setMotif] = useState('')
  const [onglet, setOnglet] = useUrlState<string>('onglet', 'inscrits')
  const [recherche, setRecherche] = useState('')
  const [impayes, setImpayes] = useState(false)
  const [voirAnnulees, setVoirAnnulees] = useState(false)
  const [aEncaisser, setAEncaisser] = useState<InscriptionLigne | null>(null)
  const retour = useRetour('/departs')

  const q = useQuery({ queryKey: vk.depart(id!), queryFn: async () => (await api.get(`/departs/${id}`)).data as DepartDetail, retry: (n, e: any) => e?.response?.status !== 404 && n < 2 })
  const d = q.data
  const m = useMutation({
    mutationFn: async (a: { type: 'statut' | 'annuler' | 'supprimer' | 'confirmer'; id?: number }) => {
      if (a.type === 'statut') return api.put(`/departs/${id}`, { statut: d!.statut === 'ferme' ? 'ouvert' : 'ferme' })
      if (a.type === 'annuler') return api.post(`/departs/${id}/annuler`, { motif: motif.trim() || null })
      if (a.type === 'confirmer') return api.post(`/inscriptions/${a.id}/confirmer`)
      return api.delete(`/departs/${id}`)
    },
    onSuccess: (_, a) => {
      rafraichir()
      setModale(null)
      toast.push({ title: a.type === 'annuler' ? 'Départ annulé' : a.type === 'supprimer' ? 'Départ supprimé' : a.type === 'confirmer' ? 'Place confirmée' : d!.statut === 'ferme' ? 'Inscriptions ouvertes' : 'Inscriptions fermées', tone: 'success' })
      if (a.type === 'supprimer') navigate(`/voyages/${d!.voyage_id}`)
    },
    onError: (e) => toast.push(toastErreur("Le départ n'a pas pu être modifié", e)),
  })

  if (q.isError) return (q.error as any)?.response?.status === 404
    ? <div className={cx(carte, 'p-10 text-center text-sm text-gray-600 dark:text-gray-300')}>Ce départ n'existe plus. <button className="font-semibold underline" onClick={() => navigate('/departs')}>Voir les départs</button></div>
    : <LoadError what="ce départ" erreur={q.error} onRetry={() => q.refetch()} />
  if (!d) return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />)}</div>

  const inscrits = d.inscriptions.filter((i) => i.statut === 'inscrit')
  const attente = d.inscriptions.filter((i) => i.statut === 'attente')
  const annulees = d.inscriptions.filter((i) => i.statut === 'annulee')
  const annule = d.statut === 'annule'
  const aTraiter = annule ? inscrits.length + attente.length : 0
  const peutInscrire = d.statut === 'ouvert' && !d.passe

  const sansAccent = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const nbImpayes = inscrits.filter((i) => i.reste > 0).length
  const visibles = inscrits.filter((i) => (!impayes || i.reste > 0)
    && (!recherche.trim() || sansAccent([i.client?.nom, i.client?.telephone, i.reference, ...i.voyageurs].filter(Boolean).join(' ')).includes(sansAccent(recherche.trim()))))
  const copierNumeros = async () => {
    const n = [...new Set(inscrits.map((i) => i.client?.telephone).filter(Boolean))]
    if (!n.length) return toast.push({ title: "Aucun inscrit n'a de numéro de téléphone", description: 'Ajoutez les numéros dans les fiches clients, puis réessayez.', tone: 'warning' })
    try { await navigator.clipboard.writeText(n.join('\n')); toast.push({ title: `${pluriel(n.length, 'numéro')} copié${n.length > 1 ? 's' : ''}`, tone: 'success' }) }
    catch { toast.push(toastCopie(n.join(', '))) }
  }
  const relancer = (i: InscriptionLigne) => {
    if (!i.client?.telephone) return toast.push(TOAST_SANS_TELEPHONE)
    const ok = openWhatsApp(i.client.telephone, `Bonjour ${i.client.nom.split(' ')[0]}, il reste ${money(i.reste)} à régler pour « ${d.voyage?.nom} » du ${dateFr(d.date_depart)} (${i.reference}). Merci de nous indiquer quand le règlement pourra être fait.`)
    if (!ok) toast.push(TOAST_NUMERO_INVALIDE)
  }
  const ligne = (i: InscriptionLigne, extra?: React.ReactNode, large = false) => (
    <li key={i.id} className="flex items-center gap-2 pr-2 hover:bg-[#052468]/[0.025] dark:hover:bg-white/[0.03]">
      <Link to={`/inscriptions/${i.id}`} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 py-2.5 pl-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_140px]">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{i.client?.nom ?? 'Client supprimé'}</span>
          <span className="block truncate text-[13px] text-gray-500 dark:text-gray-400">{i.detail}{placeEnRetard(i) && <span className="font-semibold text-[var(--ut-orange-texte)] dark:text-[#fdba74]">, sans acompte</span>}</span>
        </span>
        <span className="hidden min-w-0 truncate text-[13px] text-gray-500 dark:text-gray-400 sm:block">{i.voyageurs.length ? i.voyageurs.join(', ') : 'Noms des voyageurs à compléter'}</span>
        <span className="text-right"><span className="block text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(i.statut === 'annulee' ? i.montant_du : i.montant_total)}</span><Reglement i={i} /></span>
      </Link>
      <span className={cx('flex shrink-0 justify-end', large ? 'w-[84px]' : 'w-10')}>{extra}</span>
    </li>
  )
  const sousTitre = [
    `${dateFr(d.date_depart)} (${delai(d.date_depart)})`,
    d.date_retour ? `retour le ${dateFr(d.date_retour)}` : null,
    d.rendez_vous,
    d.date_limite ? `inscriptions jusqu'au ${dateFr(d.date_limite, false)}` : null,
  ].filter(Boolean).join(', ')

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <button type="button" onClick={retour} className="group inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
          <ChevronLeft size={18} className="transition-transform group-hover:-translate-x-0.5" /> Départs
        </button>
        <EnteteFiche niveau={1} Icone={Compass}
          titre={(
            <span className="inline-flex flex-wrap items-center gap-2">
              <Link to={`/voyages/${d.voyage_id}`} className="break-words hover:underline">{d.voyage?.nom}</Link>
              {d.voyage && <Categorie nom={d.voyage.categorie} />}<DepartBadge d={d} />
            </span>
          )}
          sousTitre={sousTitre}
          actions={(
            <>
              <DocumentsDepart id={d.id} />
              {peutInscrire && !lecture && <Button variant="contained" color="primary" onClick={() => setModale('inscrire')} startIcon={<Plus size={18} />} sx={{ minHeight: 40 }}>Inscrire</Button>}
              {!annule && <ActionsMenu buttonClassName={menuFiche} items={lecture ? [
                { label: 'Ajouter une tâche', icon: <ListChecks size={15} />, onClick: () => ajoutTache.ouvrir({ type: 'depart', id: d.id }) },
                ...(inscrits.length ? [{ label: 'Copier les numéros', icon: <Copy size={15} />, onClick: copierNumeros }] : []),
              ] : [
                ...(peutInscrire && !d.prive ? [{ label: 'Annonce', icon: <Megaphone size={15} />, onClick: () => setModale('annonce') }] : []),
                { label: 'Modifier', icon: <Pencil size={15} />, onClick: () => setModale('editer') },
                { label: 'Ajouter une tâche', icon: <ListChecks size={15} />, onClick: () => ajoutTache.ouvrir({ type: 'depart', id: d.id }) },
                ...(!d.passe ? [{ label: d.statut === 'ferme' ? 'Rouvrir' : 'Fermer', icon: <Lock size={15} />, onClick: () => m.mutate({ type: 'statut' }) }] : []),
                ...(inscrits.length ? [{ label: 'Copier les numéros', icon: <Copy size={15} />, onClick: copierNumeros }] : []),
                ...(d.inscriptions.length ? [{ label: 'Annuler le départ', icon: <Ban size={15} />, tone: 'danger' as const, onClick: () => { setMotif(''); setModale('annuler') } }]
                  : [{ label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setSupprimer(true) }]),
              ]} />}
            </>
          )} />
      </div>

      {annule && (
        <Alert severity="error" role="status" sx={{ borderRadius: '10px', alignItems: 'center' }}
          action={aTraiter > 1 ? <Button color="error" variant="contained" size="small" onClick={() => setModale('reporter')} startIcon={<Repeat size={16} />}>Reporter tout le monde</Button> : undefined}>
          <strong>Départ annulé{d.motif_annulation ? ` : ${d.motif_annulation}` : ''}.</strong>{' '}
          {aTraiter > 0 ? `${pluriel(aTraiter, 'inscription')} à traiter : ouvrez chacune pour la reporter sur un autre départ, ou l'annuler avec un avoir ou un remboursement.` : 'Toutes les inscriptions ont été traitées.'}
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-[#052468]/[0.09] bg-white p-3.5 dark:border-white/[0.09] dark:bg-white/[0.02]">
          <div className="mb-1.5 text-[13px] font-medium text-gray-500 dark:text-gray-400">Places</div>
          <Places d={d} />
        </div>
        <TuileFiche label="Vendu" Icone={Receipt} valeur={money(d.bilan.vendu)} />
        <TuileFiche label="Reste à encaisser" Icone={Wallet} valeur={money(d.bilan.reste)} ton={d.bilan.reste > 0 ? 'alerte' : 'neutre'} />
        {d.bilan.benefice === null
          ? <TuileFiche label="Encaissé" Icone={Wallet} valeur={money(d.bilan.encaisse)} ton="ok" />
          : <TuileFiche label="Bénéfice prévu" Icone={TrendingUp} valeur={money(d.bilan.benefice)} ton={d.bilan.benefice < 0 ? 'alerte' : 'ok'} />}
      </div>

      <TachesFiche sujet={{ type: 'depart', id: d.id }} />
      {ajoutTache.fenetre}

      <OngletsListe label="Départ" onglets={[
        { cle: 'inscrits', label: 'Inscrits', n: inscrits.length + attente.length, actif: !['voyageurs', 'prestations'].includes(onglet), onClick: () => setOnglet('inscrits') },
        { cle: 'voyageurs', label: 'Voyageurs', n: d.voyageurs.reduce((s, g) => s + g.attendus, 0), actif: onglet === 'voyageurs', onClick: () => setOnglet('voyageurs') },
        { cle: 'prestations', label: 'Prestations', n: actives(d.prestations).length, actif: onglet === 'prestations', onClick: () => setOnglet('prestations') },
      ]} />

      {onglet === 'prestations' ? <PrestationsOnglet d={d} /> : onglet === 'voyageurs' ? <VoyageursOnglet d={d} /> : <div className={cx('grid items-start gap-4', d.module_depenses && 'lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]')}>
        <div className="min-w-0 space-y-4">
          <SectionFiche titre={`Inscrits${inscrits.length ? ` (${inscrits.length})` : ''}`} Icone={Users} sansMarge
            actions={nbImpayes > 0 && (
              <Chip label={`Impayés ${nbImpayes}`} icon={<Wallet size={16} />} aria-pressed={impayes} onClick={() => setImpayes(!impayes)}
                color={impayes ? 'primary' : 'default'} variant={impayes ? 'filled' : 'outlined'} sx={{ fontWeight: 600 }} />
            )}>
            {inscrits.length > 4 && (
              <div className="border-b border-[#052468]/[0.07] px-4 py-3 dark:border-white/[0.07]">
                <TextField size="small" fullWidth placeholder="Chercher un inscrit" value={recherche} onChange={(e) => setRecherche(e.target.value)}
                  slotProps={{ htmlInput: { 'aria-label': 'Chercher un inscrit' }, input: { startAdornment: <InputAdornment position="start"><Search size={18} /></InputAdornment> } }} />
              </div>
            )}
            {inscrits.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400"><Users size={28} className="mx-auto mb-2 text-gray-400 dark:text-gray-500" />Aucun inscrit pour le moment.
                {peutInscrire && <div><Button variant="contained" color="primary" onClick={() => setModale('inscrire')} startIcon={<Plus size={18} />} sx={{ mt: 2, minHeight: 40 }}>Inscrire un client</Button></div>}</div>
            ) : visibles.length === 0 ? <p className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">Aucun inscrit ne correspond. <button type="button" className="font-semibold underline" onClick={() => { setRecherche(''); setImpayes(false) }}>Tout afficher</button></p>
              : <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{visibles.map((i) => ligne(i, i.reste > 0 ? (
                <>
                  {i.client?.telephone && <IconButton title="Relancer sur WhatsApp" aria-label={`Relancer ${i.client.nom} sur WhatsApp`} onClick={() => relancer(i)} sx={{ color: 'success.main' }}><MessageCircle size={20} /></IconButton>}
                  <IconButton title="Encaisser" aria-label={`Encaisser ${i.client?.nom ?? i.reference}`} onClick={() => setAEncaisser(i)} sx={{ color: 'var(--ut-orange-texte)' }}><Wallet size={20} /></IconButton>
                </>
              ) : null, true))}</ul>}
          </SectionFiche>
          {attente.length > 0 && (
            <SectionFiche titre={`Liste d'attente (${attente.length})`} Icone={Users} sansMarge>
              <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{attente.map((i) => ligne(i, !annule && (d.restantes === null || d.restantes >= i.nb_places)
                ? <IconButton title="Confirmer la place" aria-label={`Confirmer la place de ${i.client?.nom}`} disabled={m.isPending} onClick={() => m.mutate({ type: 'confirmer', id: i.id })} sx={{ color: 'success.main' }}><Check size={20} /></IconButton>
                : null))}</ul>
            </SectionFiche>
          )}
          {annulees.length > 0 && (
            <SectionFiche titre={`Inscriptions annulées (${annulees.length})`} Icone={Ban} sansMarge
              actions={<Button size="small" onClick={() => setVoirAnnulees((v) => !v)} aria-expanded={voirAnnulees}>{voirAnnulees ? 'Masquer' : 'Afficher'}</Button>}>
              {voirAnnulees && <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{annulees.map((i) => ligne(i, <span className="sr-only"><InscriptionBadge statut={i.statut} /></span>))}</ul>}
            </SectionFiche>
          )}
        </div>

        {d.module_depenses && (
          <SectionFiche titre="Coûts du départ" Icone={Receipt}
            actions={<Button size="small" onClick={() => setModale('depense')} startIcon={<Plus size={16} />}>Ajouter</Button>}>
            {d.depenses.length === 0 ? <p className="text-sm text-gray-500 dark:text-gray-400">Ajoutez le transport, le guide, l'hôtel : le bénéfice se calcule tout seul.</p> : (
              <ul className="-mt-1 divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
                {d.depenses.map((x) => (
                  <li key={x.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate text-gray-900 dark:text-gray-100">{x.libelle}</span>
                      <span className="block truncate text-[13px] text-gray-500 dark:text-gray-400">{[x.fournisseur_nom, x.statut === 'paye' ? 'Payé' : 'À payer'].filter(Boolean).join(', ')}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{money(x.montant)}</span>
                  </li>
                ))}
                <li className="flex justify-between gap-3 py-2 text-sm font-bold"><span>Total</span><span className="tabular-nums">{money(d.bilan.couts)}</span></li>
              </ul>
            )}
            {d.depenses.length > 0 && <Link to="/depenses" className="mt-1 inline-block text-[13px] font-semibold text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">Gérer dans Dépenses</Link>}
          </SectionFiche>
        )}
      </div>}
      {d.notes && (
        <SectionFiche titre="Notes internes" Icone={StickyNote}>
          <p className="whitespace-pre-line text-sm text-gray-700 dark:text-gray-300">{d.notes}</p>
        </SectionFiche>
      )}

      <InscriptionModal open={modale === 'inscrire'} onClose={() => setModale(null)} departId={d.id} />
      <Modal open={!!aEncaisser} onClose={() => setAEncaisser(null)} title={`Encaisser, ${aEncaisser?.client?.nom ?? ''}`} widthClass="max-w-md">{aEncaisser && <PaiementForm key={aEncaisser.id} id={aEncaisser.id} clientId={aEncaisser.client?.id} reste={aEncaisser.reste} onCancel={() => setAEncaisser(null)} onErreur={() => q.refetch()} onDone={() => setAEncaisser(null)} />}</Modal>
      <AnnonceModal voyageId={d.voyage_id} departId={d.id} open={modale === 'annonce'} onClose={() => setModale(null)} />
      <ReportGroupeModal open={modale === 'reporter'} onClose={() => setModale(null)} inscriptions={[...inscrits, ...attente]} departId={d.id} voyageId={d.voyage_id} />
      <Modal open={modale === 'editer'} onClose={() => setModale(null)} title="Modifier le départ" widthClass="max-w-lg"><DepartForm voyageId={d.voyage_id} tarifs={d.tarifs} depart={d} onCancel={() => setModale(null)} onDone={() => setModale(null)} /></Modal>
      <Modal open={modale === 'depense'} onClose={() => setModale(null)} title="Ajouter un coût" widthClass="max-w-lg"><DepenseForm departId={d.id} onCancel={() => setModale(null)} onDone={() => { setModale(null); rafraichir() }} /></Modal>
      <Modal open={modale === 'annuler'} onClose={() => setModale(null)} title="Annuler ce départ ?" widthClass="max-w-md">
        <form noValidate onSubmit={(e) => { e.preventDefault(); m.mutate({ type: 'annuler' }) }}>
          <div className="space-y-4">
            <p className="text-sm text-gray-700 dark:text-gray-300">Les {pluriel(inscrits.length + attente.length, 'inscription')} et les paiements sont conservés. Vous pourrez ensuite reporter ou rembourser chaque client. Un départ annulé ne se rouvre pas.</p>
            <Champ label="Motif" maxLength={500} placeholder="Météo, nombre d'inscrits insuffisant…" value={motif} onChange={setMotif} />
          </div>
          <PiedFormulaire onAnnuler={() => setModale(null)} annuler="Garder le départ" enCours={m.isPending} libelle="Annuler le départ" IconeAction={Ban} danger />
        </form>
      </Modal>
      <ConfirmDialog open={supprimer} title="Supprimer ce départ ?" message="Il n'a aucune inscription." onCancel={() => setSupprimer(false)} onConfirm={() => { setSupprimer(false); m.mutate({ type: 'supprimer' }) }} />
    </div>
  )
}
