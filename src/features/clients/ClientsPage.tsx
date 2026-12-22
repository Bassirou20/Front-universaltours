// src/features/clients/ClientsPage.tsx
// Liste des clients : ce qu'ils doivent, leur prochain départ, et comment les joindre.
import React, { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownUp, ArrowRight, Copy, Eye, Loader2, MessageCircle, Pencil, Phone, Plus, Trash2, Users } from '../../ui/icons'
import { api } from '../../lib/axios'
import { money, normalizePaged } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { useRole } from '../../hooks/useRole'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, dateCourte, Echeance, EnteteListe, menuCarte, OngletsListe, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { useToast } from '../../ui/Toasts'
import { downloadBlob, errorMessage, fullName } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { delai } from '../voyages/voyageShared'
import ClientDetails from './ClientDetails'
import ClientsForm, { type ClientInput } from './ClientsForm'
import { DoublonsListe, FusionDepuis, useDoublons } from './Doublons'
import { ImportClients } from './ImportClients'
import { initiales, TelephoneManquant, useRafraichirClients, type Client, type ClientLigne } from './clientShared'
import { LogoExcel } from '../../ui/Logos'
import { toastErreur } from '../../lib/erreurs'
import { useLectureSeule } from '../../ui/LectureSeule'

const PER_PAGE = 20
type Filtre = '' | 'doit' | 'part_bientot' | 'sans_tel' | 'inactifs'
const FILTRES: { v: Exclude<Filtre, ''>; l: string }[] = [
  { v: 'doit', l: "Doivent de l'argent" }, { v: 'part_bientot', l: 'Partent sous 30 jours' },
  { v: 'sans_tel', l: 'Sans téléphone' }, { v: 'inactifs', l: 'Sans activité depuis un an' },
]
/** Le tri qui a du sens pour chaque filtre, tant qu'aucun n'est choisi. */
const TRI_AUTO: Record<Filtre, string> = { '': 'activite', doit: 'du', part_bientot: 'depart', sans_tel: 'activite', inactifs: 'activite' }
const TRIS = [['activite', 'Activité récente'], ['alpha', 'De A à Z'], ['du', 'Reste à payer'], ['depart', 'Prochain départ'], ['recent', 'Derniers ajoutés']] as const


function activite(c: ClientLigne) {
  if (!c.dossiers) return 'Aucun dossier'
  const d = c.derniere_activite ? new Date(c.derniere_activite.replace(' ', 'T')) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return Date.now() - d.getTime() < 30 * 86_400_000 ? delai(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`) : d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })
}

export default function ClientsPage() {
  const toast = useToast()
  const rafraichir = useRafraichirClients()
  const { isAdmin } = useRole()
  const lecture = useLectureSeule()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const [filtre, setFiltre] = useUrlState<Filtre>('filtre', '')
  const [triChoisi, setTri] = useUrlState<string>('tri', '')
  const tri = triChoisi || TRI_AUTO[filtre] || 'activite'
  const r = useRecherche(setPage)

  const [fiche, setFiche] = useState<Client | null>(null)
  const [form, setForm] = useState<{ client: Client | null; retour: boolean } | null>(null)
  const [erreurForm, setErreurForm] = useState('')
  const [supprimer, setSupprimer] = useState<ClientLigne | null>(null)
  const [telephone, setTelephone] = useState<ClientLigne | null>(null)
  const [fusion, setFusion] = useState<ClientLigne | null>(null)
  const [modale, setModale] = useState<'doublons' | 'import' | null>(null)
  const [exporting, setExporting] = useState(false)

  const q = useQuery({
    queryKey: ['clients', 'liste', r.search, filtre, tri, page, parPage],
    queryFn: async () => (await api.get('/clients', { params: { resume: 1, search: r.search || undefined, filtre: filtre || undefined, tri, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = (p.items ?? []) as ClientLigne[]
  const counts = (q.data?.counts ?? {}) as Record<string, number>
  const tous = Number(q.data?.tous ?? 0)
  const nouveaux = Number(q.data?.nouveaux_mois ?? 0)
  const qDoublons = useDoublons(isAdmin)
  const nbDoublons = qDoublons.data?.length ?? 0

  useEffect(() => {
    if (!q.isFetching && p.lastPage && page > p.lastPage) setPage(p.lastPage)
  }, [p.lastPage, q.isFetching]) // eslint-disable-line react-hooks/exhaustive-deps

  const ouvrirId = async (id: number) => {
    try { const { data } = await api.get(`/clients/${id}`); setFiche(data?.data ?? data) } catch (e) { toast.push(toastErreur("La fiche du client n'a pas pu être ouverte", e)) }
  }
  const ouvrirForm = (client: Client | null, retour = false) => { setErreurForm(''); setForm({ client, retour }) }

  // Liens directs (recherche globale) : ?voir=ID ouvre la fiche, ?nouveau=1 le formulaire
  const [sp, setSp] = useSearchParams()
  useEffect(() => {
    const voir = Number(sp.get('voir'))
    if (sp.get('nouveau') === '1') ouvrirForm(null)
    else if (voir > 0) ouvrirId(voir)
    else return
    const n = new URLSearchParams(sp); n.delete('voir'); n.delete('nouveau'); setSp(n, { replace: true })
  }, [sp]) // eslint-disable-line react-hooks/exhaustive-deps

  const mSave = useMutation({
    mutationFn: async (vals: ClientInput) => {
      const { data } = form?.client ? await api.patch(`/clients/${form.client.id}`, vals) : await api.post('/clients', vals)
      return (data?.data ?? data) as Client
    },
    onSuccess: (c) => {
      toast.push({ title: form?.client ? 'Fiche mise à jour' : 'Client ajouté', tone: 'success' })
      if (form?.retour) setFiche(c)
      setForm(null); rafraichir()
    },
    onError: (e) => setErreurForm(errorMessage(e, "La fiche n'a pas pu être enregistrée.")),
  })
  const mDelete = useMutation({
    mutationFn: (id: number) => api.delete(`/clients/${id}`),
    onSuccess: () => { toast.push({ title: 'Client supprimé', tone: 'success' }); rafraichir() },
    onError: (e) => toast.push(toastErreur("Le client n'a pas pu être supprimé", e)),
  })
  const exporter = async () => {
    setExporting(true)
    try {
      const res = await api.get('/clients/export', { params: { search: r.search || undefined, filtre: filtre || undefined }, responseType: 'blob' })
      downloadBlob(res.data, `clients-${new Date().toISOString().slice(0, 10)}.xlsx`)
      toast.push({ title: 'Fichier Excel téléchargé', tone: 'success' })
    } catch (e) { toast.push(toastErreur("Le fichier Excel des clients n'a pas pu être préparé", e)) } finally { setExporting(false) }
  }
  const choisir = (f: Filtre) => { setFiltre(filtre === f ? '' : f); setTri(''); setPage(1) }
  const ecrire = (c: ClientLigne) => (c.telephone ? openWhatsApp(c.telephone, `Bonjour ${c.prenom || fullName(c)},\n\n`) : setTelephone(c))
  const actif = !!(r.search || filtre)
  const vierge = !q.isLoading && tous === 0 && !actif
  const onglets: Onglet[] = [
    { cle: 'tous', label: 'Tous', n: tous, actif: !filtre, onClick: () => { setFiltre(''); setTri(''); setPage(1) } },
    ...FILTRES.filter((f) => counts[f.v] > 0 || filtre === f.v).map((f) => ({ cle: f.v, label: f.l, n: counts[f.v] ?? 0, actif: filtre === f.v, onClick: () => choisir(f.v) })),
  ]

  const colonnes: Colonne<ClientLigne>[] = [
    {
      cle: 'client', titre: 'Client', align: 'left', mobile: 'titre', tri: 'alpha', sens: 'asc',
      rendu: (c) => (
        <span className="flex items-center gap-2.5">
          <span aria-hidden className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#052468]/[0.07] text-xs font-bold text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]">{initiales(c)}</span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-gray-900 dark:text-gray-100">{fullName(c) || `Client #${c.id}`}</span>
            {c.email && <span className="hidden truncate text-xs text-gray-500 dark:text-gray-400 md:block">{c.email}</span>}
            <span className="block text-xs tabular-nums text-gray-500 dark:text-gray-400 md:hidden">{c.telephone}</span>
          </span>
        </span>
      ),
    },
    {
      cle: 'tel', titre: 'Téléphone', mobile: 'cache',
      rendu: (c) => c.telephone
        ? <span className="whitespace-nowrap tabular-nums">{c.telephone}</span>
        : <button type="button" onClick={() => setTelephone(c)} className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--ut-orange-texte)] hover:underline"><Phone size={12} /> Ajouter</button>,
    },
    {
      cle: 'reste', titre: 'Reste à payer', mobile: 'droite', tri: 'du', sens: 'desc',
      rendu: (c) => c.reste > 0.5
        ? <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--ut-orange-texte)]">{money(c.reste)}</span>
        : <span className="text-gray-500 dark:text-gray-400">{c.dossiers ? 'À jour' : 'Rien'}</span>,
    },
    {
      cle: 'depart', titre: 'Prochain départ', tri: 'depart', sens: 'asc',
      rendu: (c) => c.prochain_depart
        ? <><span className="block whitespace-nowrap text-gray-800 dark:text-gray-200">{dateCourte(c.prochain_depart)}</span><Echeance iso={c.prochain_depart} /></>
        : <span className="text-gray-500 dark:text-gray-400">Aucun</span>,
    },
    {
      cle: 'activite', titre: 'Dernière activité', tri: 'activite', sens: 'desc', des: 'lg',
      rendu: (c) => <span className="inline-block text-gray-500 first-letter:uppercase dark:text-gray-400">{activite(c)}</span>,
    },
  ]
  const actionsLigne = (c: ClientLigne) => {
    const nom = fullName(c) || `Client #${c.id}`
    return (
      <span className="inline-flex items-center">
        {c.telephone && (
          <Tooltip title="Écrire sur WhatsApp">
            <IconButton size="small" onClick={() => ecrire(c)} aria-label={`Écrire à ${nom} sur WhatsApp`} sx={{ color: 'success.main' }}><MessageCircle size={18} /></IconButton>
          </Tooltip>
        )}
        <ActionsMenu label={`Actions pour ${nom}`} items={[
          { label: 'Voir la fiche', icon: <Eye size={15} />, onClick: () => setFiche(c) },
          ...(lecture ? [] : [{ label: 'Modifier', icon: <Pencil size={15} />, onClick: () => ouvrirForm(c) }]),
          ...(isAdmin ? [{ label: 'Fusionner', icon: <Copy size={15} />, onClick: () => setFusion(c) }] : []),
          ...(isAdmin && !c.dossiers ? [{ label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setSupprimer(c), disabled: mDelete.isPending }] : []),
        ]} />
      </span>
    )
  }

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Users} titre="Clients" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Clients' }]}
        resume={q.isLoading ? 'Chargement' : nouveaux ? `${nouveaux} de plus ce mois-ci` : 'Les personnes qui voyagent avec vous'} />

      {nbDoublons > 0 && (
        <button type="button" onClick={() => setModale('doublons')} className="w-full flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-left text-sm text-amber-900 dark:text-amber-100 hover:brightness-[0.98]">
          <Copy size={16} className="shrink-0" />
          <span className="flex-1">{nbDoublons > 1 ? `${nbDoublons} groupes de fiches se ressemblent.` : 'Deux fiches ou plus se ressemblent.'}</span>
          <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">Vérifier <ArrowRight size={14} /></span>
        </button>
      )}

      {q.isError ? <LoadError what="les clients" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des clients" n={q.isLoading ? undefined : r.search || filtre ? p.total ?? 0 : tous}
          actions={<>
            <BoutonListe Icone={LogoExcel} onClick={() => setModale('import')}>Importer</BoutonListe>
            <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exporter} disabled={exporting}>Exporter</BoutonListe>
            {isAdmin && <ActionsMenu label="Plus d'actions" buttonClassName={menuCarte} items={[{ label: 'Fiches en double', icon: <Copy size={15} />, onClick: () => setModale('doublons') }]} />}
            <BoutonListe principal Icone={Plus} onClick={() => ouvrirForm(null)}>Nouveau client</BoutonListe>
          </>}>
          {vierge ? (
            <VideListe Icone={Users} titre="Aucun client pour le moment." texte="Ajoutez vos clients un par un, ou importez votre fichier Excel."
              actions={<>
                <BoutonListe principal Icone={Plus} onClick={() => ouvrirForm(null)}>Ajouter un client</BoutonListe>
                <BoutonListe Icone={LogoExcel} onClick={() => setModale('import')}>Importer un fichier</BoutonListe>
              </>} />
          ) : <>
            <OngletsListe label="Filtres" onglets={onglets} />
            <BarreListe libelleFiltres="Trier" IconeFiltres={ArrowDownUp} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Nom, téléphone ou email" />}
              filtres={(
                <ChampChoix label="Trier" value={tri} onChange={(e) => { setTri(e.target.value); setPage(1) }} largeur={190}>
                  {TRIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </ChampChoix>
              )} />
            {!q.isLoading && rows.length === 0 ? (
              <VideListe Icone={Users} titre="Aucun client ne correspond." texte="Essayez un autre mot, ou retirez le filtre."
                actions={<BoutonListe onClick={() => { r.effacer(); setFiltre(''); setTri('') }}>Effacer les filtres</BoutonListe>} />
            ) : (
              <Tableau label="Clients" colonnes={colonnes} lignes={rows} cleLigne={(c) => c.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(c) => setFiche(c)} actions={actionsLigne}
                tri={tri} onTri={(c) => { setTri(tri === c ? '' : c); setPage(1) }} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>}
        </CarteListe>
      )}

      <Modal open={!!fiche} onClose={() => setFiche(null)} title="Fiche client" widthClass="max-w-4xl">
        {fiche && <ClientDetails key={fiche.id} client={fiche} onClose={() => setFiche(null)} onEdit={(c) => { setFiche(null); ouvrirForm(c, true) }} />}
      </Modal>
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.client ? 'Modifier la fiche' : 'Nouveau client'} widthClass="max-w-2xl">
        {form && <ClientsForm key={form.client?.id ?? 'neuf'} defaultValues={form.client ?? undefined} submitting={mSave.isPending} erreur={erreurForm} onCancel={() => setForm(null)}
          onOuvrir={form.client ? undefined : (id) => { setForm(null); ouvrirId(id) }} onSubmit={(v) => { setErreurForm(''); mSave.mutate(v) }} />}
      </Modal>
      <Modal open={modale === 'doublons'} onClose={() => setModale(null)} title="Fiches en double" widthClass="max-w-2xl" guardUnsaved={false}><DoublonsListe /></Modal>
      <Modal open={modale === 'import'} onClose={() => setModale(null)} title="Importer des clients" widthClass="max-w-lg" guardUnsaved={false}><ImportClients onClose={() => setModale(null)} /></Modal>
      <Modal open={!!fusion} onClose={() => setFusion(null)} title="Fusionner deux fiches" widthClass="max-w-xl" guardUnsaved={false}>{fusion && <FusionDepuis client={fusion} onFait={() => setFusion(null)} onCancel={() => setFusion(null)} />}</Modal>
      <Modal open={!!telephone} onClose={() => setTelephone(null)} title={telephone ? fullName(telephone) : ''} widthClass="max-w-md">{telephone && <TelephoneManquant clientId={telephone.id} onAjoute={() => setTelephone(null)} />}</Modal>
      <ConfirmDialog open={!!supprimer} title="Supprimer ce client ?" message="Il n'a aucun dossier. Sa fiche quittera la liste." itemName={supprimer ? fullName(supprimer) : ''}
        onCancel={() => setSupprimer(null)} onConfirm={() => { if (supprimer) mDelete.mutate(supprimer.id); setSupprimer(null) }} />
    </div>
  )
}
