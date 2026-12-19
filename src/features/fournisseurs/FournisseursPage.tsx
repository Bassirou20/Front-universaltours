// src/features/fournisseurs/FournisseursPage.tsx
// Fournisseurs de l'agence (compagnies, assureurs, hôtels, impôts…), classés par type, et ce qui leur a été acheté.
import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { Truck, Plus, Pencil, Trash2, Receipt, Mail, Phone, Globe, StickyNote, Layers, Loader2, Upload } from '../../ui/icons'
import { Champ, ChampListe, ErreurFormulaire, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, EnteteListe, PiedListe, VideListe } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { LogoExcel } from '../../ui/Logos'
import { downloadBlob, errorMessage } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { pluriel } from '../voyages/voyageShared'
import { LigneCreateur, type Createur } from '../../ui/Createur'
import { ImportFournisseurs } from './ImportFournisseurs'
import { LISTE_TYPES_FOURNISSEUR, TYPES_FOURNISSEUR, typeFournisseurDe, type TypeFournisseur } from './typesFournisseur'
import { toastErreur } from '../../lib/erreurs'
import { erreurEmail, erreurTelephone } from '../../lib/saisie'

const PER_PAGE = 20
type Fournisseur = {
  id: number; nom: string; type: TypeFournisseur | null; email: string | null; telephone: string | null; site_web: string | null; description: string | null
  nb_achats?: number; total_achats?: number; a_regler?: number
  created_at?: string; createur?: Createur | null
}

function FournisseurForm({ f, onDone, onCancel }: { f: Fournisseur | null; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [nom, setNom] = useState(f?.nom ?? '')
  const [type, setType] = useState<string>(f?.type ?? '')
  const [email, setEmail] = useState(f?.email ?? '')
  const [telephone, setTelephone] = useState(f?.telephone ?? '')
  const [site, setSite] = useState(f?.site_web ?? '')
  const [description, setDescription] = useState(f?.description ?? '')
  const [essai, setEssai] = useState(false)
  const [erreur, setErreur] = useState('')
  const errEmail = erreurEmail(email)
  const errTel = erreurTelephone(telephone)
  const m = useMutation({
    mutationFn: async () => {
      const corps = { nom: nom.trim(), type: type || null, email: email.trim() || null, telephone: telephone.trim() || null, site_web: site.trim() || null, description: description.trim() || null }
      return f ? api.put(`/fournisseurs/${f.id}`, corps) : api.post('/fournisseurs', corps)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['fournisseurs'] }); toast.push({ title: f ? 'Fournisseur enregistré' : 'Fournisseur ajouté', tone: 'success' }); onDone() },
    onError: (x) => setErreur(errorMessage(x, "Le fournisseur n'a pas pu être enregistré.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setEssai(true); if (!nom.trim() || !type || errEmail || errTel || m.isPending) return; setErreur(''); m.mutate() }}>
      <div className="space-y-4">
        <Champ label="Nom" requis Icone={Truck} autoFocus maxLength={255} placeholder="ex : Air Sénégal, Hôtel Terrou-Bi" value={nom} onChange={setNom}
          erreur={essai && !nom.trim() && 'Le nom est requis.'} />
        <ChampListe label="Type" requis Icone={Layers} vide="Choisir le type" value={type} onChange={setType}
          options={LISTE_TYPES_FOURNISSEUR.map((t) => {
            const { label, Icone } = TYPES_FOURNISSEUR[t]
            return { value: t, label: <span className="inline-flex items-center gap-2"><Icone size={16} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />{label}</span> }
          })}
          erreur={essai && !type && 'Choisissez le type du fournisseur.'}
          aide="Il sera proposé dans les ventes de ce type : un fournisseur de billets pour les billets, un assureur pour les assurances." />
        <GrilleChamps>
          <Champ label="Téléphone" Icone={Phone} type="tel" inputMode="tel" maxLength={30} placeholder="77 000 00 00" value={telephone} onChange={setTelephone} erreur={essai && errTel} />
          <Champ label="Email" Icone={Mail} type="email" maxLength={255} placeholder="Facultatif" value={email} onChange={setEmail}
            erreur={essai && errEmail} />
          <Champ className="sm:col-span-2" label="Site web" Icone={Globe} maxLength={255} placeholder="Facultatif" value={site} onChange={setSite} />
          <Champ className="sm:col-span-2" label="Note" Icone={StickyNote} lignes={2} placeholder="Ville, interlocuteur, conditions, délais de paiement…" value={description} onChange={setDescription} />
        </GrilleChamps>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} />
    </form>
  )
}

export default function FournisseursPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const r = useRecherche(setPage)
  const [type, setType] = useUrlState('type', '')
  const [form, setForm] = useState<{ f: Fournisseur | null } | null>(null)
  const [supprimer, setSupprimer] = useState<Fournisseur | null>(null)
  const [importer, setImporter] = useState(false)
  const [exporting, setExporting] = useState(false)

  const q = useQuery({
    queryKey: ['fournisseurs', 'liste', { page, parPage, search: r.search, type }],
    queryFn: async () => (await api.get('/fournisseurs', { params: { page, per_page: parPage, search: r.search || undefined, type: type || undefined } })).data,
    placeholderData: keepPreviousData,
    staleTime: 0, // les ventes peuvent ajouter des fournisseurs
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = (p.items ?? []) as Fournisseur[]

  const mSupprimer = useMutation({
    mutationFn: (id: number) => api.delete(`/fournisseurs/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['fournisseurs'] }); toast.push({ title: 'Fournisseur supprimé', tone: 'success' }) },
    onError: (x) => toast.push(toastErreur("Le fournisseur n'a pas pu être supprimé", x)),
  })

  // Les fournisseurs affichés (recherche et type compris), en Excel
  const exporter = async () => {
    setExporting(true)
    try {
      const res = await api.get('/fournisseurs/export', { params: { search: r.search || undefined, type: type || undefined }, responseType: 'blob' })
      downloadBlob(res.data, `fournisseurs-${new Date().toISOString().slice(0, 10)}.xlsx`)
      toast.push({ title: 'Fichier Excel téléchargé', tone: 'success' })
    } catch (e) { toast.push(toastErreur("Le fichier Excel des fournisseurs n'a pas pu être préparé", e)) } finally { setExporting(false) }
  }

  const vierge = !q.isLoading && !r.search && !type && rows.length === 0
  const vide = <span className="text-gray-500">—</span>

  const colonnes: Colonne<Fournisseur>[] = [
    {
      cle: 'nom', titre: 'Fournisseur', align: 'left', mobile: 'titre',
      rendu: (f) => (
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#052468]/[0.07] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]"><Truck size={16} /></span>
          <span className="min-w-0">
            <span className="block font-semibold text-gray-900 dark:text-gray-100">{f.nom}</span>
            {f.description && <span className="block max-w-[max(18rem,20vw)] truncate text-xs text-gray-500 dark:text-gray-400">{f.description}</span>}
          </span>
        </span>
      ),
    },
    {
      cle: 'type', titre: 'Type',
      rendu: (f) => {
        const t = typeFournisseurDe(f.type)
        return t
          ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#265EF2]/10 px-2.5 py-1 text-xs font-medium text-[var(--ut-navy)] dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)]"><t.Icone size={13} />{t.label}</span>
          : <span className="whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">À préciser</span>
      },
    },
    {
      cle: 'telephone', titre: 'Téléphone',
      rendu: (f) => f.telephone
        ? <a href={`tel:${f.telephone}`} className="inline-flex items-center gap-1.5 whitespace-nowrap hover:underline"><Phone size={13} className="shrink-0 text-gray-500" />{f.telephone}</a>
        : vide,
    },
    {
      cle: 'email', titre: 'Email',
      rendu: (f) => !f.email && !f.site_web ? vide : (
        <span className="inline-flex max-w-[16rem] flex-col items-start gap-0.5 md:items-center">
          {f.email && <a href={`mailto:${f.email}`} className="inline-flex max-w-full items-center gap-1.5 hover:underline"><Mail size={13} className="shrink-0 text-gray-500" /><span className="truncate">{f.email}</span></a>}
          {f.site_web && <span className="inline-flex max-w-full items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400"><Globe size={12} className="shrink-0" /><span className="truncate">{f.site_web}</span></span>}
        </span>
      ),
    },
    {
      cle: 'achats', titre: 'Achats', mobile: 'droite',
      rendu: (f) => f.nb_achats ? (
        <>
          <span className="block whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(f.total_achats)}</span>
          <span className={cx('block whitespace-nowrap text-xs tabular-nums', (f.a_regler ?? 0) > 0 ? 'font-medium text-[var(--ut-orange-texte)]' : 'text-gray-500 dark:text-gray-400')}>
            {(f.a_regler ?? 0) > 0 ? `${money(f.a_regler)} à régler` : pluriel(f.nb_achats, 'achat')}
          </span>
        </>
      ) : <span className="whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">Aucun achat</span>,
    },
  ]
  const actionsLigne = (f: Fournisseur) => (
    <ActionsMenu label={`Actions pour ${f.nom}`} items={[
      { label: 'Modifier', icon: <Pencil size={15} />, onClick: () => setForm({ f }) },
      { label: 'Voir ses dépenses', icon: <Receipt size={15} />, onClick: () => navigate(`/depenses?q=${encodeURIComponent(f.nom)}`) },
      { label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setSupprimer(f), disabled: mSupprimer.isPending },
    ]} />
  )

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Truck} titre="Fournisseurs" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Fournisseurs' }]}
        resume="Les compagnies, assureurs, hôtels et autres à qui vous achetez, classés par type" />

      {q.isError ? <LoadError what="les fournisseurs" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des fournisseurs" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<>
            {!vierge && <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exporter} disabled={exporting}>Exporter</BoutonListe>}
            <BoutonListe Icone={Upload} onClick={() => setImporter(true)}>Importer</BoutonListe>
            <BoutonListe principal Icone={Plus} onClick={() => setForm({ f: null })}>Nouveau fournisseur</BoutonListe>
          </>}>
          {vierge ? (
            <VideListe Icone={Truck} titre="Aucun fournisseur pour le moment." texte="Ajoutez les compagnies, assureurs, hôtels et autres à qui vous achetez : ils seront proposés dans les ventes de leur type et dans les dépenses."
              actions={<>
                <BoutonListe principal Icone={Plus} onClick={() => setForm({ f: null })}>Nouveau fournisseur</BoutonListe>
                <BoutonListe Icone={Upload} onClick={() => setImporter(true)}>Importer depuis Excel</BoutonListe>
              </>} />
          ) : <>
            <BarreListe nbFiltres={type ? 1 : 0} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Nom, ville, email ou téléphone" />}
              filtres={
                <ChampChoix label="Type" value={type} largeur={200} onChange={(x) => { setType(x.target.value); setPage(1) }}>
                  <option value="">Tous les types</option>
                  {LISTE_TYPES_FOURNISSEUR.map((t) => <option key={t} value={t}>{TYPES_FOURNISSEUR[t].label}</option>)}
                  <option value="aucun">Type à préciser</option>
                </ChampChoix>
              } />
            {!q.isLoading && rows.length === 0 ? (
              <VideListe Icone={Truck} titre="Aucun fournisseur ne correspond." texte={type ? 'Essayez un autre type, ou retirez le filtre.' : "Essayez le nom, l'email ou le téléphone."}
                actions={<BoutonListe onClick={() => { r.effacer(); setType(''); setPage(1) }}>{type ? 'Effacer les filtres' : 'Effacer la recherche'}</BoutonListe>} />
            ) : (
              <Tableau label="Fournisseurs" colonnes={colonnes} lignes={rows} cleLigne={(f) => f.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(f) => setForm({ f })} actions={actionsLigne} nbSquelette={5} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>}
        </CarteListe>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.f ? `Modifier ${form.f.nom}` : 'Nouveau fournisseur'} widthClass="max-w-lg">
        {form?.f?.createur && <div className="mb-4"><LigneCreateur createur={form.f.createur} le={form.f.created_at} verbe="Ajouté" /></div>}
        {form && <FournisseurForm key={form.f?.id ?? 'nouveau'} f={form.f} onDone={() => setForm(null)} onCancel={() => setForm(null)} />}
      </Modal>
      <Modal open={importer} onClose={() => setImporter(false)} title="Importer des fournisseurs" widthClass="max-w-lg">
        {importer && <ImportFournisseurs onClose={() => setImporter(false)} />}
      </Modal>
      <ConfirmDialog
        open={!!supprimer}
        title={`Supprimer ${supprimer?.nom ?? 'ce fournisseur'} ?`}
        message="Ses dépenses restent, avec son nom."
        onCancel={() => setSupprimer(null)}
        onConfirm={() => { const id = supprimer?.id; setSupprimer(null); if (id) mSupprimer.mutate(id) }}
      />
    </div>
  )
}
