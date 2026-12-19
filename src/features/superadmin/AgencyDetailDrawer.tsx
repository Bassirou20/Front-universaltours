// src/features/superadmin/AgencyDetailDrawer.tsx
// Fiche d'une agence (panneau latéral) : état de l'abonnement, activité,
// équipe, paiements et journal récent, avec les actions du support.
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import { useQuery } from '@tanstack/react-query'
import {
  X, Mail, Phone, MapPin, Users, CalendarCheck, FileText, Wallet, Crown,
  LogIn, CreditCard, Clock, Activity, ChevronRight, UserX,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { money, cx } from '../../lib/helpers'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { Skeleton } from '../../ui/Skeleton'
import { LoadError } from '../../ui/LoadError'
import { timeAgo } from '../notifications/notifMeta'
import {
  AgencyLogo, StatusBadge, PlanBadge, AlerteBadge, PayStatusBadge, PROVIDER_LABEL, PLAN_LABEL, dateCourte, descriptionLisible,
  type Agency,
} from './saShared'

type Member = { id: number; nom: string; prenom: string; email: string; role: string; actif: boolean; last_login_at: string | null }
type Payment = {
  id: number; plan: string; amount: number; currency: string; cycle_months: number
  provider: string; status: string; paid_at: string | null; created_at: string; meta?: { note?: string | null } | null
}
type Log = { id: number; action: string; description: string; created_at: string; user: { id: number; nom: string; prenom: string } | null }

export type AgencyDetail = Agency & {
  users: Member[]
  recent_payments: Payment[]
  activite: Log[]
  limites: { max_users: number | null; users_actifs: number; prix_mensuel: number | null }
}

type ActionItem = { label: string; icon?: React.ReactNode; onClick: () => void; tone?: 'default' | 'danger'; disabled?: boolean }

const ROLE_LABEL: Record<string, string> = { owner: 'Propriétaire', admin: 'Admin', agent: 'Agent', comptable: 'Comptable' }

export function AgencyDetailDrawer({ agencyId, onClose, onEnter, onPay, actions }: {
  agencyId: number | null
  onClose: () => void
  onEnter: (a: Agency) => void
  onPay: (a: Agency) => void
  actions: (a: Agency) => ActionItem[]
}) {
  const open = agencyId !== null
  const panelRef = useRef<HTMLDivElement>(null)

  const q = useQuery<AgencyDetail>({
    queryKey: ['super-admin', 'agency-detail', agencyId],
    queryFn: async () => (await api.get(`/super-admin/agencies/${agencyId}`)).data,
    enabled: open,
  })
  const a = q.data

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      // Une fenêtre ouverte par-dessus (paiement, modification) gère sa propre touche Échap
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) onClose()
    }
    window.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const supprimee = !!a?.deleted_at

  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-label={a ? `Fiche de ${a.name}` : "Fiche de l'agence"}
        className="relative w-full sm:max-w-lg h-full bg-white dark:bg-panel shadow-2xl flex flex-col focus:outline-none">

        {/* En-tête */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
          <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">Fiche agence</span>
          <div className="flex items-center gap-1">
            {a && <ActionsMenu items={actions(a)} />}
            <button type="button" aria-label="Fermer" onClick={onClose} className="p-1.5 rounded-lg text-gray-500 hover:bg-black/5 dark:hover:bg-white/10">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {q.isError ? (
            <div className="p-4"><LoadError what="la fiche de l'agence" erreur={q.error} onRetry={() => q.refetch()} /></div>
          ) : !a ? (
            <div className="p-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
          ) : (
            <div className="p-4 space-y-5">
              {/* Identité */}
              <div className="flex items-start gap-3">
                <AgencyLogo agency={a} size={56} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 leading-tight">{a.name}</h2>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <StatusBadge status={a.status} trashed={supprimee} />
                    {a.plan !== 'trial' && <PlanBadge plan={a.plan} />}
                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">{a.ref_prefix}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Inscrite le {dateCourte(a.created_at)}</p>
                </div>
              </div>

              {a.alertes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">{a.alertes.map((al) => <AlerteBadge key={al.code} alerte={al} />)}</div>
              )}

              {!supprimee && (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="contained" onClick={() => onEnter(a)} startIcon={<LogIn size={18} />} sx={{ minHeight: 40 }}>Entrer dans l'agence</Button>
                  <Button variant="outlined" onClick={() => onPay(a)} startIcon={<CreditCard size={18} />} sx={{ minHeight: 40 }}>Paiement reçu</Button>
                </div>
              )}

              {/* Abonnement */}
              <Section titre="Abonnement">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                  <Info label="Formule" value={`${PLAN_LABEL[a.plan] ?? a.plan}${a.limites.prix_mensuel ? `, ${money(a.limites.prix_mensuel)} par mois` : ''}`} />
                  <Info label="Utilisateurs actifs" value={`${a.limites.users_actifs}${a.limites.max_users ? ` / ${a.limites.max_users}` : ''}`}
                    alerte={!!a.limites.max_users && a.limites.users_actifs >= a.limites.max_users} />
                  {a.status === 'trial'
                    ? <Info label="Fin d'essai" value={dateCourte(a.trial_ends_at)} />
                    : <Info label="Prochaine échéance" value={dateCourte(a.next_billing_at)} />}
                  <Info label="Abonnée depuis" value={a.subscribed_at ? dateCourte(a.subscribed_at) : 'Pas encore abonnée'} />
                </dl>
              </Section>

              {/* Activité */}
              <Section titre="Activité">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <Stat icon={<Users size={14} />} label="Clients" value={a.stats.clients_count} />
                  <Stat icon={<CalendarCheck size={14} />} label="Réservations" value={a.stats.reservations_count} sub={a.stats.reservations_30j ? `${a.stats.reservations_30j} sur 30 j` : undefined} />
                  <Stat icon={<FileText size={14} />} label="Factures" value={a.stats.factures_count} />
                  <Stat icon={<Clock size={14} />} label="Connexion" value={a.stats.last_user_login ? timeAgo(a.stats.last_user_login) : 'Jamais'} small />
                </div>
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400 inline-flex items-center gap-1">
                  <Wallet size={13} /> Encaissé par l'agence auprès de ses clients : <strong className="text-gray-700 dark:text-gray-200">{money(a.stats.revenue)}</strong>
                </p>
              </Section>

              {/* Coordonnées */}
              <Section titre="Coordonnées">
                <div className="space-y-1.5 text-sm">
                  <Ligne icon={<Mail size={14} />} value={a.email_contact} href={a.email_contact ? `mailto:${a.email_contact}` : undefined} />
                  <Ligne icon={<Phone size={14} />} value={a.phone} href={a.phone ? `tel:${a.phone.replace(/\s/g, '')}` : undefined} />
                  <Ligne icon={<MapPin size={14} />} value={a.address ?? null} />
                </div>
              </Section>

              {/* Équipe */}
              <Section titre={`Équipe (${a.users.length})`}>
                {a.users.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400 inline-flex items-center gap-1.5"><UserX size={15} /> Aucun utilisateur.</p>
                ) : (
                  <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06] rounded-xl border border-black/[0.06] dark:border-white/[0.08]">
                    {a.users.map((u) => (
                      <li key={u.id} className="flex items-center gap-3 px-3 py-2">
                        <span className={cx('w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-xs font-bold',
                          u.role === 'owner' ? 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]' : 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.06] dark:text-[var(--ut-bleu)]')}>
                          {u.role === 'owner' ? <Crown size={14} /> : `${(u.prenom || '?')[0]}${(u.nom || '')[0] ?? ''}`.toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{u.prenom} {u.nom}</span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{u.email}</span>
                        </span>
                        <span className="text-right shrink-0">
                          <span className="block text-xs font-semibold text-gray-700 dark:text-gray-200">{ROLE_LABEL[u.role] ?? u.role}</span>
                          <span className={cx('block text-xs', u.actif ? 'text-gray-500 dark:text-gray-400' : 'text-red-600 dark:text-red-400')}>
                            {!u.actif ? 'Désactivé' : u.last_login_at ? timeAgo(u.last_login_at) : 'Jamais connecté'}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              {/* Paiements d'abonnement */}
              <Section titre="Paiements d'abonnement">
                {a.recent_payments.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">Aucun paiement enregistré.</p>
                ) : (
                  <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06] rounded-xl border border-black/[0.06] dark:border-white/[0.08]">
                    {a.recent_payments.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">
                            {PLAN_LABEL[p.plan] ?? p.plan}, {p.cycle_months} mois
                          </span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                            {dateCourte(p.paid_at || p.created_at)}, {PROVIDER_LABEL(p.provider)}{p.meta?.note ? `, ${p.meta.note}` : ''}
                          </span>
                        </span>
                        <span className="text-right shrink-0">
                          <span className="block text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(p.amount)}</span>
                          <PayStatusBadge status={p.status} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              {/* Journal */}
              <Section titre="Activité récente" action={
                <Link to={`/super-admin/activity?agence=${a.id}`} className="text-xs font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] hover:underline inline-flex items-center">
                  Tout le journal <ChevronRight size={14} />
                </Link>
              }>
                {a.activite.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400 inline-flex items-center gap-1.5"><Activity size={15} /> Aucune activité enregistrée.</p>
                ) : (
                  <ul className="space-y-2">
                    {a.activite.map((l) => (
                      <li key={l.id} className="text-sm">
                        <span className="text-gray-800 dark:text-gray-200" title={l.description}>{descriptionLisible(l.description)}</span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">
                          {l.user ? `${l.user.prenom} ${l.user.nom}` : 'Système'}, {timeAgo(l.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Section({ titre, action, children }: { titre: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-[14px] font-bold text-[var(--ut-navy)] dark:text-white">{titre}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function Info({ label, value, alerte }: { label: string; value: string; alerte?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className={cx('font-medium', alerte ? 'text-[#b45309] dark:text-[#fdba74]' : 'text-gray-900 dark:text-gray-100')}>{value}</dd>
    </div>
  )
}

function Stat({ icon, label, value, sub, small }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string; small?: boolean }) {
  return (
    <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-2.5">
      <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">{icon}{label}</div>
      <div className={cx('mt-0.5 font-bold tabular-nums text-gray-900 dark:text-gray-100', small ? 'text-sm' : 'text-lg')}>{value}</div>
      {sub && <div className="text-xs text-gray-500 dark:text-gray-400">{sub}</div>}
    </div>
  )
}

function Ligne({ icon, value, href }: { icon: React.ReactNode; value: string | null; href?: string }) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <span className="text-gray-500 shrink-0">{icon}</span>
      {value
        ? href
          ? <a href={href} className="text-gray-800 dark:text-gray-200 hover:underline truncate">{value}</a>
          : <span className="text-gray-800 dark:text-gray-200 truncate">{value}</span>
        : <span className="text-gray-500">Non renseigné</span>}
    </div>
  )
}
