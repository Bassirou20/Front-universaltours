// src/features/superadmin/SuperAdminAgenciesPage.tsx
// Toutes les agences : recherche, filtres (statut, alertes, corbeille), tri,
// pagination, fiche latérale et actions du support.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import {
  Building2, Plus, LogIn, Ban, CheckCircle2, Trash2, KeyRound, RotateCcw,
  Eye, CreditCard, Pencil, Archive, Loader2, Mail,
} from '../../ui/icons'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, ChampRecherche, EnteteListe, OngletsListe, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LogoExcel } from '../../ui/Logos'
import { pluriel } from '../voyages/voyageShared'
import { api, setImpersonatedAgency } from '../../lib/axios'
import { normalizePaged, useDebouncedValue } from '../../lib/helpers'
import { useUrlState, useUrlNumber } from '../../hooks/useUrlState'
import { useToast } from '../../ui/Toasts'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { LoadError } from '../../ui/LoadError'
import { timeAgo } from '../notifications/notifMeta'
import { CreateAgencyModal } from './CreateAgencyModal'
import { AgencyDetailDrawer } from './AgencyDetailDrawer'
import { ExtendModal, EditAgencyModal, SecretModal, DeleteAgencyModal, type Secret } from './AgencyModals'
import { DemandeAccesModal, EcrireProprietaireModal, lireAcces } from './AccesSupportModals'
import { momentFr } from '../agency/accesSupport'
import {
  AgencyLogo, StatusBadge, PlanBadge, AlerteBadge, STATUTS, PLANS,
  useQuitterAgence, dateCourte, type Agency,
} from './saShared'
import { toastErreur } from '../../lib/erreurs'

type ListResponse = {
  counts?: Record<string, number>
  alertes?: { essai: number; echeance: number; inactive: number }
}

const ALERTES: { value: 'echeance' | 'essai' | 'inactive'; label: string }[] = [
  { value: 'echeance', label: 'À régulariser' },
  { value: 'essai', label: 'Essai qui finit' },
  { value: 'inactive', label: 'Sans connexion' },
]

export default function SuperAdminAgenciesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  useQuitterAgence()

  // ── Filtres dans l'adresse ──
  const [search, setSearch] = useUrlState('q', '')
  const [statut, setStatut] = useUrlState('statut', '')
  const [alerte, setAlerte] = useUrlState('alerte', '')
  const [plan, setPlan] = useUrlState('plan', '')
  const [tri, setTri] = useUrlState('tri', 'recent')
  const [corbeille, setCorbeille] = useUrlState('corbeille', '')
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('n', 20)
  const [agenceParam, setAgenceParam] = useUrlState('agence', '')
  const [nouvelle, setNouvelle] = useUrlState('nouvelle', '')

  const [searchInput, setSearchInput] = useState(search)
  const debounced = useDebouncedValue(searchInput, 300)
  useEffect(() => {
    if (debounced !== search) { setSearch(debounced); setPage(1) }
  }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Fenêtres ──
  const [extendFor, setExtendFor] = useState<Agency | null>(null)
  const [editFor, setEditFor] = useState<Agency | null>(null)
  const [deleteFor, setDeleteFor] = useState<Agency | null>(null)
  const [secret, setSecret] = useState<Secret | null>(null)
  const [accesFor, setAccesFor] = useState<Agency | null>(null)
  const [ecrireA, setEcrireA] = useState<Agency | null>(null)
  const [exporting, setExporting] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string; message: string; confirmLabel: string; tone?: 'danger' | 'primary'; run: () => void
  } | null>(null)

  const detailId = agenceParam ? Number(agenceParam) || null : null
  const closeDetail = useCallback(() => setAgenceParam(''), [setAgenceParam])

  const params = useMemo(() => {
    const p: Record<string, string | number> = { page, per_page: parPage }
    if (search) p.search = search
    if (statut) p.status = statut
    if (alerte) p.alerte = alerte
    if (plan) p.plan = plan
    if (tri !== 'recent') p.tri = tri
    if (corbeille) p.trashed = 'only'
    return p
  }, [page, parPage, search, statut, alerte, plan, tri, corbeille])

  const q = useQuery({
    queryKey: ['super-admin', 'agencies', params],
    queryFn: async () => (await api.get('/super-admin/agencies', { params })).data,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })
  const paged = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = paged.items as Agency[]
  const meta = (q.data ?? {}) as ListResponse
  const counts = meta.counts ?? {}
  const alertes = meta.alertes

  const filtered = !!(search || statut || alerte || plan)
  const resetFilters = () => { setSearchInput(''); setSearch(''); setStatut(''); setAlerte(''); setPlan(''); setPage(1) }

  // ── Mutations ──
  const invalidate = () => qc.invalidateQueries({ queryKey: ['super-admin'] })
  const onErr = (fallback: string) => (e: unknown) => toast.push(toastErreur(fallback, e))

  const suspendMut = useMutation({
    mutationFn: async (id: number) => (await api.patch(`/super-admin/agencies/${id}/suspend`)).data,
    onSuccess: (d) => { toast.push({ tone: 'success', title: d.message }); invalidate() },
    onError: onErr("L'agence n'a pas pu être suspendue ou rouverte"),
  })
  const restoreMut = useMutation({
    mutationFn: async (id: number) => (await api.post(`/super-admin/agencies/${id}/restore`)).data,
    onSuccess: (d) => { toast.push({ tone: 'success', title: d.message || 'Agence restaurée.' }); invalidate() },
    onError: onErr("L'agence n'a pas pu être restaurée"),
  })
  const resetPwdMut = useMutation({
    mutationFn: async (id: number) => (await api.post(`/super-admin/agencies/${id}/reset-owner-password`)).data,
    onSuccess: (d) => setSecret({ titre: 'Nouveau mot de passe temporaire', nom: d.owner_name, email: d.owner_email, password: d.temp_password }),
    onError: onErr("Le mot de passe du propriétaire n'a pas pu être changé"),
  })

  // Renvoyé ici parce que l'accès a pris fin (voir lib/axios) : on dit pourquoi
  useEffect(() => {
    try {
      const raison = sessionStorage.getItem('ut_acces_fini')
      if (raison) { sessionStorage.removeItem('ut_acces_fini'); toast.push({ tone: 'info', title: "Vous n'êtes plus dans l'agence", description: raison }) }
    } catch { /* stockage indisponible */ }
  }, [toast])

  // ── Actions ──
  const entrerVraiment = (a: Agency, jusqua?: string | null) => {
    setAccesFor(null)
    setImpersonatedAgency(a.id)
    qc.clear()
    toast.push({ tone: 'info', title: `Vous êtes dans l'agence « ${a.name} »`, description: jusqua ? `Accès ouvert jusqu'à ${momentFr(jusqua)}.` : undefined })
    navigate('/dashboard')
  }
  // Entrer demande l'accord du propriétaire : accès ouvert → on entre, sinon la fenêtre de demande
  const enterAgency = async (a: Agency) => {
    try {
      const acces = await lireAcces(a.id)
      if (acces?.etat === 'accordee') return entrerVraiment(a, acces.expire_le)
    } catch { /* la fenêtre relira et dira ce qui ne va pas */ }
    setAccesFor(a)
  }

  const actionsFor = (a: Agency) => {
    if (a.deleted_at) {
      return [{
        label: 'Restaurer', icon: <RotateCcw size={15} />,
        onClick: () => setPendingConfirm({
          title: `Restaurer « ${a.name} » ?`, message: "L'agence et ses accès sont rétablis.", confirmLabel: 'Restaurer', tone: 'primary',
          run: () => restoreMut.mutate(a.id),
        }),
      }]
    }
    const suspendue = a.status === 'suspended'
    return [
      { label: 'Voir la fiche', icon: <Eye size={15} />, onClick: () => setAgenceParam(String(a.id)) },
      { label: 'Entrer', icon: <LogIn size={15} />, onClick: () => enterAgency(a) },
      { label: 'Paiement reçu', icon: <CreditCard size={15} />, onClick: () => setExtendFor(a) },
      { label: 'Écrire au propriétaire', icon: <Mail size={15} />, disabled: !a.owner, onClick: () => setEcrireA(a) },
      { label: 'Modifier', icon: <Pencil size={15} />, onClick: () => setEditFor(a) },
      {
        label: 'Mot de passe', icon: <KeyRound size={15} />, disabled: !a.owner,
        onClick: () => setPendingConfirm({
          title: 'Réinitialiser le mot de passe ?',
          message: a.owner ? `Un mot de passe temporaire sera créé pour ${a.owner.prenom} ${a.owner.nom} (${a.owner.email}). L'ancien ne fonctionnera plus.` : '',
          confirmLabel: 'Réinitialiser', tone: 'primary',
          run: () => resetPwdMut.mutate(a.id),
        }),
      },
      {
        label: suspendue ? 'Réactiver' : 'Suspendre', icon: suspendue ? <CheckCircle2 size={15} /> : <Ban size={15} />,
        tone: suspendue ? 'default' as const : 'danger' as const,
        onClick: () => setPendingConfirm({
          title: `${suspendue ? 'Réactiver' : 'Suspendre'} « ${a.name} » ?`,
          message: suspendue
            ? "Les utilisateurs de l'agence retrouvent l'accès."
            : "Les utilisateurs de l'agence perdent l'accès tant qu'elle est suspendue. Leurs données sont conservées.",
          confirmLabel: suspendue ? 'Réactiver' : 'Suspendre', tone: suspendue ? 'primary' : 'danger',
          run: () => suspendMut.mutate(a.id),
        }),
      },
      { label: 'Corbeille', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setDeleteFor(a) },
    ]
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      const { page: _p, per_page: _pp, ...filtres } = params
      const res = await api.get('/super-admin/agencies/export', { params: filtres, responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `agences_hironda_${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      toast.push(toastErreur("Le fichier des agences n'a pas pu être préparé", e))
    } finally {
      setExporting(false)
    }
  }

  const total = counts.total ?? 0
  const open = (a: Agency) => setAgenceParam(String(a.id))
  const changer = (f: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { f(e.target.value); setPage(1) }

  // Onglets : le statut, puis la corbeille
  const onglets: Onglet[] = [
    { cle: 'toutes', label: 'Toutes', n: total, actif: !corbeille && !statut, onClick: () => { setCorbeille(''); setStatut(''); setPage(1) } },
    ...STATUTS.filter((s) => (counts[s.value] ?? 0) > 0 || statut === s.value).map((s) => ({
      cle: s.value, label: s.label, n: counts[s.value] ?? 0, actif: !corbeille && statut === s.value,
      onClick: () => { setCorbeille(''); setStatut(s.value); setPage(1) },
    })),
    { cle: 'corbeille', label: 'Corbeille', n: counts.corbeille ?? 0, actif: !!corbeille, onClick: () => { setCorbeille('1'); setStatut(''); setAlerte(''); setPage(1) } },
  ]
  const nbFiltres = (alerte ? 1 : 0) + (plan ? 1 : 0)

  const colonnes: Colonne<Agency>[] = [
    {
      cle: 'agence', titre: 'Agence', align: 'left', mobile: 'titre',
      rendu: (a) => (
        <span className="flex min-w-0 items-center gap-3">
          <AgencyLogo agency={a} size={38} />
          <span className="min-w-0">
            <span className="block max-w-[max(18rem,20vw)] truncate font-semibold text-gray-900 dark:text-gray-100">{a.name}</span>
            <span className="block max-w-[max(18rem,20vw)] truncate text-xs text-gray-500 dark:text-gray-400">{[a.ref_prefix, a.owner ? `${a.owner.prenom} ${a.owner.nom}` : null].filter(Boolean).join(', ')}</span>
          </span>
        </span>
      ),
    },
    {
      cle: 'abonnement', titre: 'Abonnement',
      rendu: (a) => (
        <span className="inline-flex flex-col items-start gap-1 md:items-center">
          <span className="inline-flex flex-wrap gap-1"><StatusBadge status={a.status} trashed={!!a.deleted_at} />{a.plan !== 'trial' && <PlanBadge plan={a.plan} />}</span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {a.deleted_at ? `Supprimée le ${dateCourte(a.deleted_at)}`
              : a.status === 'trial' ? `Essai jusqu'au ${dateCourte(a.trial_ends_at)}`
                : a.next_billing_at ? `Échéance le ${dateCourte(a.next_billing_at)}` : 'Sans échéance'}
          </span>
        </span>
      ),
    },
    {
      cle: 'activite', titre: 'Activité', des: 'lg',
      rendu: (a) => (
        <span className="inline-flex flex-col items-start text-xs md:items-center md:text-center">
          <span className="text-gray-700 dark:text-gray-200">{a.stats.last_user_login ? `Connectée ${timeAgo(a.stats.last_user_login)}` : 'Jamais connectée'}</span>
          <span className="text-gray-500 dark:text-gray-400">{pluriel(a.stats.users_count, 'utilisateur')}, {pluriel(a.stats.reservations_30j, 'vente')} en 30 jours</span>
        </span>
      ),
    },
    {
      cle: 'alertes', titre: 'À traiter',
      rendu: (a) => a.alertes.length === 0
        ? <span className="text-xs text-gray-500 dark:text-gray-400">Rien</span>
        : <span className="inline-flex flex-col items-start gap-1 md:items-center">{a.alertes.slice(0, 2).map((al) => <AlerteBadge key={al.code} alerte={al} />)}</span>,
    },
  ]
  const actionsLigne = (a: Agency) => (
    <span className="inline-flex items-center gap-1">
      {a.deleted_at
        ? <Button size="small" variant="outlined" startIcon={<RotateCcw size={16} />} onClick={() => actionsFor(a)[0].onClick()} sx={{ whiteSpace: 'nowrap' }}>Restaurer</Button>
        : <Button size="small" variant="outlined" startIcon={<LogIn size={16} />} onClick={() => enterAgency(a)} aria-label={`Entrer dans ${a.name}`} sx={{ whiteSpace: 'nowrap' }}>Entrer</Button>}
      <ActionsMenu label={`Actions pour ${a.name}`} items={actionsFor(a)} />
    </span>
  )

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Building2} titre="Agences" fil={[{ label: "Vue d'ensemble", to: '/super-admin/dashboard' }, { label: 'Agences' }]}
        resume={corbeille ? 'Agences supprimées, restaurables' : total > 0 ? `${pluriel(total, 'agence')} sur la plateforme` : 'Toutes les agences de la plateforme'} />

      {q.isError ? <LoadError what="les agences" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre={corbeille ? 'Corbeille' : 'Liste des agences'} n={q.isLoading ? undefined : paged.total}
          actions={<>
            <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exportCsv} disabled={exporting}>Exporter</BoutonListe>
            <BoutonListe principal Icone={Plus} onClick={() => setNouvelle('1')}>Nouvelle agence</BoutonListe>
          </>}>
          <OngletsListe label="Statut des agences" onglets={onglets} />
          <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading} nbFiltres={nbFiltres}
            recherche={<ChampRecherche label="Rechercher une agence" placeholder="Nom, préfixe, email, téléphone, propriétaire" value={searchInput} onChange={setSearchInput} />}
            filtres={<>
              {!corbeille && (
                <ChampChoix label="À traiter" value={alerte} onChange={changer(setAlerte)} largeur={190}>
                  <option value="">Toutes</option>
                  {ALERTES.map((c) => <option key={c.value} value={c.value}>{c.label} ({alertes?.[c.value] ?? 0})</option>)}
                </ChampChoix>
              )}
              <ChampChoix label="Formule" value={plan} onChange={changer(setPlan)}>
                <option value="">Toutes les formules</option>
                {PLANS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </ChampChoix>
              <ChampChoix label="Trier par" value={tri} onChange={changer(setTri)} largeur={190}>
                <option value="recent">Plus récentes</option>
                <option value="echeance">Échéance la plus proche</option>
                <option value="activite">Dernière connexion</option>
                <option value="nom">Nom (A à Z)</option>
              </ChampChoix>
            </>} />
          {!q.isLoading && rows.length === 0 ? (
            <VideListe Icone={corbeille ? Archive : Building2}
              titre={corbeille ? 'La corbeille est vide.' : filtered ? 'Aucune agence ne correspond.' : 'Aucune agence pour le moment.'}
              texte={filtered ? 'Essayez un autre nom ou retirez un filtre.' : undefined}
              actions={filtered ? <BoutonListe onClick={resetFilters}>Effacer les filtres</BoutonListe> : undefined} />
          ) : (
            <Tableau label="Agences de la plateforme" colonnes={colonnes} lignes={rows} cleLigne={(a) => a.id} chargement={q.isLoading}
              attente={q.isFetching && q.isPlaceholderData} onLigne={open} actions={actionsLigne} attenuee={(a) => !!a.deleted_at || a.status === 'suspended'} nbSquelette={6} />
          )}
          <PiedListe page={paged.page} lastPage={paged.lastPage} total={paged.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
        </CarteListe>
      )}

      <AgencyDetailDrawer
        agencyId={detailId}
        onClose={closeDetail}
        onEnter={enterAgency}
        onPay={(a) => setExtendFor(a)}
        actions={(a) => actionsFor(a).filter((it) => it.label !== 'Voir la fiche' && it.label !== 'Entrer' && it.label !== 'Paiement reçu')}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title}
        message={pendingConfirm?.message}
        confirmLabel={pendingConfirm?.confirmLabel}
        tone={pendingConfirm?.tone ?? 'danger'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => { pendingConfirm?.run(); setPendingConfirm(null) }}
      />

      <CreateAgencyModal
        open={nouvelle === '1'}
        onClose={() => setNouvelle('')}
        onCreated={(s, id) => { setNouvelle(''); setSecret(s); if (id) setAgenceParam(String(id)) }}
      />
      <ExtendModal agency={extendFor} onClose={() => setExtendFor(null)} />
      <DemandeAccesModal agency={accesFor} onClose={() => setAccesFor(null)} onEntrer={(a) => entrerVraiment(a)} />
      <EcrireProprietaireModal agency={ecrireA} onClose={() => setEcrireA(null)} />
      <EditAgencyModal agency={editFor} onClose={() => setEditFor(null)} />
      <DeleteAgencyModal agency={deleteFor} onClose={() => { if (deleteFor && detailId === deleteFor.id) closeDetail(); setDeleteFor(null) }} />
      <SecretModal secret={secret} onClose={() => setSecret(null)} />

      {resetPwdMut.isPending && (
        <span className="sr-only" role="status">Réinitialisation en cours…</span>
      )}
    </div>
  )
}
