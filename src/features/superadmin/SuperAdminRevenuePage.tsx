// src/features/superadmin/SuperAdminRevenuePage.tsx
// Revenu de la plateforme : abonnements à jour (MRR), à risque, encaissé,
// répartition par formule et historique des paiements d'abonnement.
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Repeat, CalendarRange, Wallet, AlertTriangle, CreditCard, ArrowUpRight, ArrowDownRight } from '../../ui/icons'
import { api } from '../../lib/axios'
import { money, cx } from '../../lib/helpers'
import { useUrlState } from '../../hooks/useUrlState'
import { Skeleton } from '../../ui/Skeleton'
import { LoadError } from '../../ui/LoadError'
import { CarteListe, EnteteListe, OngletsListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import {
  Kpi, Card, Empty, MonthlyBars, AgencyLogo, PayStatusBadge, PROVIDER_LABEL, PLAN_LABEL,
  PAY_STATUS_LABEL, dateCourte, useQuitterAgence,
} from './saShared'

type Payment = {
  id: number; plan: string; amount: number; currency: string; cycle_months: number
  provider: string; reference: string; status: string; paid_at: string | null; created_at: string
  meta?: { note?: string | null } | null
  agency: { id: number; name: string; ref_prefix: string; logo_url: string | null; deleted_at: string | null } | null
  initiated_by?: { id: number; nom: string; prenom: string } | null
}

type RevenueData = {
  mrr: number
  arr: number
  mrr_a_risque: number
  active_paying: number
  currency: string
  par_formule: { plan: string; agences: number; prix: number; mrr: number }[]
  subscription_revenue: { total: number; this_month: number; last_month: number }
  counts: Record<string, number>
  series: { month: string; label: string; new_agencies: number; sub_revenue: number }[]
  payments: Payment[]
}

const STATUTS_PAIEMENT = ['paid', 'pending', 'failed', 'canceled']

export default function SuperAdminRevenuePage() {
  useQuitterAgence()
  const [statut, setStatut] = useUrlState('statut', '')

  const q = useQuery<RevenueData>({
    queryKey: ['super-admin', 'revenue', statut],
    queryFn: async () => (await api.get('/super-admin/revenue', { params: statut ? { statut } : {} })).data,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
  const d = q.data
  const loading = q.isLoading

  const revenu = useMemo(() => (d?.series ?? []).map((s) => ({ month: s.month, label: s.label, value: s.sub_revenue })), [d])
  const inscriptions = useMemo(() => (d?.series ?? []).map((s) => ({ month: s.month, label: s.label, value: s.new_agencies })), [d])
  const evolution = d && d.subscription_revenue.last_month > 0
    ? Math.round(((d.subscription_revenue.this_month - d.subscription_revenue.last_month) / d.subscription_revenue.last_month) * 100)
    : null
  const totalPaiements = Object.values(d?.counts ?? {}).reduce((a, b) => a + Number(b || 0), 0)
  const mrrMax = Math.max(1, ...(d?.par_formule ?? []).map((p) => p.mrr))

  const onglets: Onglet[] = [
    { cle: 'tous', label: 'Tous', n: totalPaiements, actif: !statut, onClick: () => setStatut('') },
    ...STATUTS_PAIEMENT.filter((x) => (d?.counts?.[x] ?? 0) > 0 || statut === x).map((x) => ({
      cle: x, label: PAY_STATUS_LABEL[x], n: d?.counts?.[x] ?? 0, actif: statut === x, onClick: () => setStatut(x),
    })),
  ]
  const colonnes: Colonne<Payment>[] = [
    { cle: 'date', titre: 'Date', align: 'left', rendu: (p) => <span className="whitespace-nowrap">{dateCourte(p.paid_at || p.created_at)}</span> },
    {
      cle: 'agence', titre: 'Agence', mobile: 'titre',
      rendu: (p) => p.agency ? (
        <Link to={`/super-admin/agencies?agence=${p.agency.id}${p.agency.deleted_at ? '&corbeille=1' : ''}`} className="inline-flex max-w-[16rem] items-center gap-2 hover:underline">
          <AgencyLogo agency={p.agency} size={26} />
          <span className="truncate font-medium text-gray-900 dark:text-gray-100">{p.agency.name}</span>
        </Link>
      ) : <span className="text-gray-500 dark:text-gray-400">Agence supprimée</span>,
    },
    { cle: 'formule', titre: 'Formule', rendu: (p) => <span className="whitespace-nowrap">{PLAN_LABEL[p.plan] ?? p.plan}, {p.cycle_months} mois</span> },
    {
      cle: 'moyen', titre: 'Moyen', des: 'lg',
      rendu: (p) => (
        <span className="inline-flex flex-col text-xs">
          <span className="text-gray-700 dark:text-gray-200">{PROVIDER_LABEL(p.provider)}</span>
          {p.initiated_by && <span className="text-gray-500 dark:text-gray-400">par {p.initiated_by.prenom} {p.initiated_by.nom}</span>}
        </span>
      ),
    },
    { cle: 'statut', titre: 'Statut', rendu: (p) => <PayStatusBadge status={p.status} /> },
    { cle: 'montant', titre: 'Montant', mobile: 'droite', rendu: (p) => <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(p.amount)}</span> },
  ]

  if (q.isError) return <LoadError what="le revenu de la plateforme" erreur={q.error} onRetry={() => q.refetch()} />

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Wallet} titre="Revenu et abonnements" fil={[{ label: "Vue d'ensemble", to: '/super-admin/dashboard' }, { label: 'Revenu et abonnements' }]}
        resume="Ce que les agences paient à la plateforme" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi loading={loading} icon={<Repeat size={16} />} label="MRR (abonnements à jour)" value={money(d?.mrr ?? 0)}
          sub={d && `${d.active_paying} agence${d.active_paying > 1 ? 's' : ''} à jour`} />
        <Kpi loading={loading} icon={<CalendarRange size={16} />} label="Revenu annuel (ARR)" value={money(d?.arr ?? 0)} sub="Projection annuelle" />
        <Kpi loading={loading} icon={<AlertTriangle size={16} />} label="En attente de paiement" tone={(d?.mrr_a_risque ?? 0) > 0 ? 'alert' : 'default'}
          to="/super-admin/agencies?alerte=echeance" value={money(d?.mrr_a_risque ?? 0)}
          sub="Par mois, abonnements échus ou sans échéance" />
        <Kpi loading={loading} icon={<Wallet size={16} />} label="Encaissé ce mois" value={money(d?.subscription_revenue.this_month ?? 0)}
          sub={evolution === null ? `Total : ${money(d?.subscription_revenue.total ?? 0)}` : (
            <span className={cx('inline-flex items-center gap-0.5', evolution >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
              {evolution >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{Math.abs(evolution)} % vs mois dernier
            </span>
          )} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2" title="Revenu d'abonnement" sub="12 derniers mois, paiements confirmés">
          {loading ? <div className="p-4"><Skeleton className="h-48 w-full" /></div>
            : revenu.every((s) => s.value === 0) ? <Empty icon={<Wallet size={16} />} text="Aucun paiement sur la période." />
              : <MonthlyBars data={revenu} format={(v) => money(v)} name="Encaissé" />}
        </Card>
        <Card title="MRR par formule" sub="Agences à jour uniquement">
          {loading ? <div className="p-4 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
            : !d?.par_formule.length ? <Empty icon={<Repeat size={16} />} text="Aucun abonnement à jour." />
              : (
                <ul className="p-4 space-y-3">
                  {d.par_formule.map((p) => (
                    <li key={p.plan}>
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-gray-900 dark:text-gray-100">{PLAN_LABEL[p.plan] ?? p.plan}
                          <span className="text-xs font-normal text-gray-500 dark:text-gray-400">, {p.agences} agence{p.agences > 1 ? 's' : ''} à {money(p.prix)}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(p.mrr)}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] overflow-hidden">
                        <div className="h-full rounded-full bg-[#265EF2]" style={{ width: `${Math.round((p.mrr / mrrMax) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
        </Card>
      </div>

      <Card title="Nouvelles agences" sub="Inscriptions par mois">
        {loading ? <div className="p-4"><Skeleton className="h-48 w-full" /></div>
          : <MonthlyBars data={inscriptions} format={(v) => `${v} agence${v > 1 ? 's' : ''}`} name="Inscriptions" />}
      </Card>

      {/* Paiements */}
      <CarteListe titre="Paiements d'abonnement" n={loading ? undefined : d?.payments.length ?? 0}>
        <OngletsListe label="Statut des paiements" onglets={onglets} />
        {!loading && !d?.payments.length ? (
          <VideListe Icone={CreditCard} titre={statut ? 'Aucun paiement avec ce statut.' : 'Aucun paiement enregistré.'}
            texte="Les 50 derniers paiements d'abonnement s'affichent ici." />
        ) : (
          <Tableau label="Paiements d'abonnement" colonnes={colonnes} lignes={d?.payments ?? []} cleLigne={(p) => p.id} chargement={loading}
            attente={q.isFetching && q.isPlaceholderData} nbSquelette={5} attenuee={(p) => p.status === 'canceled' || p.status === 'failed'} />
        )}
        {!!d?.payments.length && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Les 50 derniers paiements.</p>}
      </CarteListe>

      <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
        Le MRR ne compte que les agences actives dont l'échéance n'est pas dépassée au-delà du délai de grâce. Les autres sont comptées « en attente de paiement ».
      </p>
    </div>
  )
}
