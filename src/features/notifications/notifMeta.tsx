// src/features/notifications/notifMeta.tsx
// Libellé, icône et teinte de chaque type de notification (aligné avec le backend).
import React from 'react'
import {
  CalendarCheck, CheckCircle2, Ban, Scale, Wallet, Receipt, Hourglass, Stamp, BadgeCheck, XCircle,
  UserPlus, KeyRound, Crown, AlarmClock, AlertTriangle, Megaphone, BarChart3, Building2, CircleDollarSign,
  Mail, Bell, Ticket, Compass, Repeat, CreditCard, ListChecks, MessageSquare, Lock, type IconComponent,
} from '../../ui/icons'

type Tone = 'navy' | 'green' | 'red' | 'amber' | 'orange'
export type NotifGroupe = 'reservations' | 'paiements' | 'visas' | 'voyages' | 'compte' | 'plateforme'

export const TONE_CLASS: Record<Tone, string> = {
  navy: 'bg-[#052468]/[0.07] text-[var(--ut-navy)] dark:bg-white/[0.07] dark:text-[var(--ut-bleu)]',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  red: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  orange: 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]',
}

type Meta = { label: string; Icon: IconComponent; tone: Tone }

export const NOTIF_TYPES: Record<string, Meta> = {
  reservation_created: { label: 'Nouvelle réservation', Icon: CalendarCheck, tone: 'navy' },
  reservation_confirmed: { label: 'Réservation confirmée', Icon: CheckCircle2, tone: 'green' },
  reservation_cancelled: { label: 'Réservation annulée', Icon: Ban, tone: 'red' },
  penalty_applied: { label: 'Pénalité appliquée', Icon: Scale, tone: 'amber' },
  rappels: { label: 'Rappels avant les départs', Icon: AlarmClock, tone: 'orange' },
  clients_a_relancer: { label: 'Clients à relancer', Icon: Repeat, tone: 'navy' },
  taches_du_jour: { label: 'Tâches du jour', Icon: ListChecks, tone: 'orange' },
  tache_assignee: { label: 'Tâche confiée', Icon: ListChecks, tone: 'navy' },
  proposition_acceptee: { label: 'Proposition acceptée', Icon: CheckCircle2, tone: 'green' },
  proposition_question: { label: 'Question sur une proposition', Icon: MessageSquare, tone: 'orange' },
  payment_received: { label: 'Paiement reçu', Icon: Wallet, tone: 'green' },
  invoice_paid: { label: 'Facture soldée', Icon: Receipt, tone: 'green' },
  mois_cloture: { label: 'Clôture des mois', Icon: Lock, tone: 'navy' },
  invoice_overdue: { label: 'Factures à relancer', Icon: Hourglass, tone: 'orange' },
  visa_created: { label: 'Nouvelle demande de visa', Icon: Stamp, tone: 'navy' },
  visa_granted: { label: 'Visa accordé', Icon: BadgeCheck, tone: 'green' },
  visa_refused: { label: 'Visa refusé', Icon: XCircle, tone: 'red' },
  client_justificatif: { label: 'Justificatif à vérifier', Icon: Receipt, tone: 'orange' },
  client_piece: { label: 'Pièces reçues du client', Icon: Stamp, tone: 'orange' },
  inscription_created: { label: 'Nouvelle inscription', Icon: Ticket, tone: 'navy' },
  inscription_cancelled: { label: 'Inscription annulée', Icon: Ban, tone: 'red' },
  inscription_sans_acompte: { label: 'Place sans acompte', Icon: Hourglass, tone: 'orange' },
  place_liberee: { label: 'Place libérée', Icon: Compass, tone: 'green' },
  depart_annule: { label: 'Départ annulé', Icon: Ban, tone: 'red' },
  user_created: { label: 'Nouvel utilisateur', Icon: UserPlus, tone: 'navy' },
  password_reset: { label: 'Mot de passe', Icon: KeyRound, tone: 'amber' },
  subscription_activated: { label: 'Abonnement activé', Icon: Crown, tone: 'green' },
  subscription_reminder: { label: 'Échéance d’abonnement', Icon: AlarmClock, tone: 'amber' },
  subscription_past_due: { label: 'Paiement en retard', Icon: AlertTriangle, tone: 'red' },
  subscription_suspended: { label: 'Compte suspendu', Icon: Ban, tone: 'red' },
  platform_announcement: { label: 'Annonce', Icon: Megaphone, tone: 'orange' },
  daily_summary: { label: 'Récap du jour', Icon: BarChart3, tone: 'navy' },
  new_subscriber: { label: 'Nouvelle agence', Icon: Building2, tone: 'navy' },
  new_paid_subscriber: { label: 'Abonnement payé', Icon: CircleDollarSign, tone: 'green' },
  subscription_checkout: { label: 'Paiement lancé', Icon: CreditCard, tone: 'navy' },
  subscription_renewed: { label: 'Abonnement renouvelé', Icon: Repeat, tone: 'green' },
  subscription_plan_changed: { label: 'Changement de formule', Icon: Crown, tone: 'green' },
  subscription_payment_failed: { label: 'Paiement non abouti', Icon: XCircle, tone: 'red' },
  enterprise_request: { label: 'Demande Entreprise', Icon: Building2, tone: 'orange' },
  access_request: { label: 'Demande d’accès', Icon: Mail, tone: 'orange' },
}
const DEFAULT_META: Meta = { label: 'Notification', Icon: Bell, tone: 'navy' }
export const notifMeta = (type: string): Meta => NOTIF_TYPES[type] ?? DEFAULT_META

export const NOTIF_GROUPES: { value: NotifGroupe; label: string; superAdmin?: boolean }[] = [
  { value: 'reservations', label: 'Réservations' },
  { value: 'paiements', label: 'Paiements' },
  { value: 'visas', label: 'Visas' },
  { value: 'voyages', label: 'Voyages' },
  { value: 'compte', label: 'Compte' },
  { value: 'plateforme', label: 'Plateforme', superAdmin: true },
]

/** Pastille d'icône d'un type de notification. */
export function NotifIcon({ type, size = 'md' }: { type: string; size?: 'sm' | 'md' }) {
  const m = notifMeta(type)
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl'
  return (
    <span className={`flex shrink-0 items-center justify-center ${box} ${TONE_CLASS[m.tone]}`} aria-hidden="true">
      <m.Icon size={size === 'sm' ? 15 : 17} />
    </span>
  )
}

/** « à l'instant », « il y a 5 min », « hier à 14:05 », « 12 nov. ». */
export function timeAgo(iso: string): string {
  const d = new Date(iso)
  const t = d.getTime()
  if (Number.isNaN(t)) return ''
  const s = Math.floor((Date.now() - t) / 1000)
  if (s < 60) return "à l'instant"
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`
  if (s < 86400 && d.getDate() === new Date().getDate()) return `il y a ${Math.floor(s / 3600)} h`
  if (s < 172800) return `hier à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
  if (s < 604800) return `il y a ${Math.floor(s / 86400)} j`
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

/** Date courte d'une ligne : « 14:05 » aujourd'hui, « Hier », « 16 nov. », « 16/11/2025 ». */
export function dateCourte(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(d); day.setHours(0, 0, 0, 0)
  const diff = Math.round((today.getTime() - day.getTime()) / 86_400_000)
  if (diff <= 0) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  if (diff === 1) return 'Hier'
  return d.getFullYear() === today.getFullYear()
    ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
    : d.toLocaleDateString('fr-FR')
}

/** Regroupement par jour : « Aujourd'hui », « Hier », « Lundi 16 novembre ». */
export function dayLabel(iso: string): string {
  const d = new Date(iso)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(d); day.setHours(0, 0, 0, 0)
  const diff = Math.round((today.getTime() - day.getTime()) / 86_400_000)
  if (diff === 0) return "Aujourd'hui"
  if (diff === 1) return 'Hier'
  const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}
