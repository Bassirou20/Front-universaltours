// src/features/superadmin/SuperAdminDashboardPage.tsx
// Vue d'ensemble de la plateforme : revenu d'abonnement, agences, et surtout
// ce qui demande une action du support (essais, échéances, agences inactives).
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import { useQuery } from '@tanstack/react-query'
import {
  Building2, Repeat, Wallet, Activity, ChevronRight, CheckCircle2, Plus,
  Hourglass, CreditCard, Clock, ArrowUpRight, ArrowDownRight, ShieldCheck,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { useAuth } from '../../store/auth'
import { money, cx } from '../../lib/helpers'
import { Skeleton } from '../../ui/Skeleton'
import { LoadError } from '../../ui/LoadError'
import { timeAgo } from '../notifications/notifMeta'
import { EnteteListe } from '../../ui/Liste'
import {
  Kpi, Card, Empty, AgencyLogo, AlerteBadge, StatusBadge, PlanBadge, MonthlyBars,
  useQuitterAgence, type Alerte,
} from './saShared'

type Resume = {
  id: number; name: string; ref_prefix: string; logo_url: string | null
  plan: string; status: string; created_at: string; last_user_login: string | null
  alertes: Alerte[]
}
type Groupe = { total: number; agences: Resume[] }
type Payload = {
  agences: { total: number; par_statut: Record<string, number>; nouvelles_mois: number; corbeille: number }
  abonnements: { mrr: number; mrr_a_risque: number; payantes: number; encaisse_mois: number; encaisse_mois_precedent: number; currency: string }
  activite: { agences_actives_7j: number; utilisateurs: number; reservations_mois: number; volume_agences_mois: number }
  a_surveiller: { essai: Groupe; echeance: Groupe; inactive: Groupe }
  recentes: Resume[]
  series: { month: string; label: string; new_agencies: number; sub_revenue: number }[]
}

const GROUPES: { key: keyof Payload['a_surveiller']; titre: string; icon: React.ReactNode; vide: string }[] = [
  { key: 'echeance', titre: 'Abonnements à régulariser', icon: <CreditCard size={15} />, vide: 'Tous les abonnements sont à jour.' },
  { key: 'essai', titre: 'Essais qui se terminent', icon: <Hourglass size={15} />, vide: 'Aucun essai ne se termine cette semaine.' },
  { key: 'inactive', titre: 'Agences sans connexion (30 j)', icon: <Clock size={15} />, vide: 'Toutes les agences se connectent.' },
]

export default function SuperAdminDashboardPage() {
  const { user } = useAuth()
  useQuitterAgence()

  const q = useQuery<Payload>({
    queryKey: ['super-admin', 'stats'],
    queryFn: async () => (await api.get('/super-admin/stats')).data,
    staleTime: 30_000,
  })
  const d = q.data
  const loading = q.isLoading

  const evolution = useMemo(() => {
    const a = d?.abonnements
    if (!a || a.encaisse_mois_precedent <= 0) return null
    return Math.round(((a.encaisse_mois - a.encaisse_mois_precedent) / a.encaisse_mois_precedent) * 100)
  }, [d])

  const serie = useMemo(() => (d?.series ?? []).map((s) => ({ month: s.month, label: s.label, value: s.sub_revenue })), [d])
  const aTraiter = d ? GROUPES.reduce((n, g) => n + (d.a_surveiller[g.key]?.total ?? 0), 0) : 0

  if (q.isError) return <LoadError what="la vue d'ensemble de la plateforme" erreur={q.error} onRetry={() => q.refetch()} />

  return (
    <div className="space-y-4">
      <EnteteListe
        Icone={ShieldCheck}
        titre="Vue d'ensemble"
        resume={[`Bonjour ${user?.prenom || user?.nom || ''}`.trim(), 'voici toutes les agences Hironda'].join(', ')}
        actions={
          <Button component={Link} to="/super-admin/agencies?nouvelle=1" variant="contained" color="primary" startIcon={<Plus size={18} />} sx={{ minHeight: 40, px: 2 }}>
            Nouvelle agence
          </Button>
        }
      />

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi
          to="/super-admin/revenue" loading={loading} icon={<Repeat size={16} />} label="Revenu mensuel (MRR)"
          value={money(d?.abonnements.mrr ?? 0)}
          sub={d && (d.abonnements.mrr_a_risque > 0
            ? <span className="text-[#b45309] dark:text-[#fdba74]">{money(d.abonnements.mrr_a_risque)} en attente de paiement</span>
            : `${d.abonnements.payantes} abonnement${d.abonnements.payantes > 1 ? 's' : ''} à jour`)}
        />
        <Kpi
          to="/super-admin/revenue" loading={loading} icon={<Wallet size={16} />} label="Encaissé ce mois"
          value={money(d?.abonnements.encaisse_mois ?? 0)}
          sub={evolution === null ? 'Abonnements payés' : (
            <span className={cx('inline-flex items-center gap-0.5', evolution >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
              {evolution >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {Math.abs(evolution)} % vs mois dernier
            </span>
          )}
        />
        <Kpi
          to="/super-admin/agencies" loading={loading} icon={<Building2 size={16} />} label="Agences"
          value={d?.agences.total ?? 0}
          sub={d && `${d.agences.par_statut.active ?? 0} actives, ${d.agences.par_statut.trial ?? 0} en essai${d.agences.nouvelles_mois ? `, ${d.agences.nouvelles_mois} ce mois` : ''}`}
        />
        <Kpi
          to="/super-admin/activity" loading={loading} icon={<Activity size={16} />} label="Actives cette semaine"
          value={d ? `${d.activite.agences_actives_7j} / ${d.agences.total}` : 0}
          sub={d && `${d.activite.utilisateurs} utilisateurs, ${d.activite.reservations_mois} réservation${d.activite.reservations_mois > 1 ? 's' : ''} ce mois`}
        />
      </div>

      {/* À surveiller */}
      <Card
        title="À traiter"
        sub={loading ? undefined : aTraiter > 0 ? 'Agences qui demandent une action du support' : 'Rien à signaler'}
        action={<Link to="/super-admin/agencies?tri=echeance" className="text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline inline-flex items-center gap-0.5">Toutes les agences <ChevronRight size={14} /></Link>}
      >
        {loading ? (
          <div className="grid md:grid-cols-3 gap-4 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}</div>
        ) : (
          <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-black/[0.05] dark:divide-white/[0.06]">
            {GROUPES.map((g) => {
              const grp = d?.a_surveiller[g.key]
              return (
                <div key={g.key} className="flex flex-col min-w-0">
                  <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">
                      <span className="text-gray-500">{g.icon}</span>{g.titre}
                    </span>
                    {(grp?.total ?? 0) > 0 && (
                      <span className="text-xs font-bold tabular-nums text-[var(--ut-orange-texte)]">{grp!.total}</span>
                    )}
                  </div>
                  {!grp || grp.total === 0 ? (
                    <div className="flex items-center gap-2 px-4 pb-4 text-xs text-gray-500 dark:text-gray-400">
                      <CheckCircle2 size={14} className="text-emerald-500" /> {g.vide}
                    </div>
                  ) : (
                    <>
                      <ul className="px-2 pb-1">
                        {grp.agences.map((a) => {
                          const al = a.alertes.find((x) => g.key === 'inactive' ? x.code === 'inactive' : g.key === 'essai' ? x.code.startsWith('essai') : x.code.includes('echeance'))
                          return (
                            <li key={a.id}>
                              <Link to={`/super-admin/agencies?alerte=${g.key}&agence=${a.id}`}
                                className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
                                <AgencyLogo agency={a} size={30} />
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{a.name}</span>
                                  {al && <span className="block mt-0.5"><AlerteBadge alerte={al} /></span>}
                                </span>
                              </Link>
                            </li>
                          )
                        })}
                      </ul>
                      {grp.total > grp.agences.length && (
                        <Link to={`/super-admin/agencies?alerte=${g.key}`} className="mx-4 mb-3 mt-auto text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline">
                          Voir les {grp.total}
                        </Link>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <div className="grid lg:grid-cols-5 gap-4">
        {/* Revenu d'abonnement 12 mois */}
        <Card className="lg:col-span-3" title="Revenu d'abonnement" sub="12 derniers mois, paiements confirmés">
          {loading ? <div className="p-4"><Skeleton className="h-48 w-full" /></div>
            : serie.every((s) => s.value === 0)
              ? <Empty icon={<Wallet size={16} />} text="Aucun paiement d'abonnement sur la période." />
              : <MonthlyBars data={serie} format={(v) => money(v)} name="Encaissé" />}
        </Card>

        {/* Dernières agences */}
        <Card className="lg:col-span-2" title="Dernières agences inscrites"
          action={<Link to="/super-admin/agencies" className="text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline">Voir tout</Link>}>
          {loading ? (
            <div className="p-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
          ) : !d?.recentes.length ? (
            <Empty icon={<Building2 size={16} />} text="Aucune agence pour le moment." />
          ) : (
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {d.recentes.map((a) => (
                <li key={a.id}>
                  <Link to={`/super-admin/agencies?agence=${a.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                    <AgencyLogo agency={a} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{a.name}</span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400">Inscrite {timeAgo(a.created_at)}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <StatusBadge status={a.status} />
                      {a.plan !== 'trial' && <PlanBadge plan={a.plan} />}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {d && d.activite.volume_agences_mois > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
          Les agences ont encaissé {money(d.activite.volume_agences_mois)} auprès de leurs clients ce mois-ci (hors revenu de la plateforme).
        </p>
      )}
    </div>
  )
}
