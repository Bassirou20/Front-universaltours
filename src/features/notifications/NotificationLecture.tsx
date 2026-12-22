// src/features/notifications/NotificationLecture.tsx
// Lecture d'une notification, comme un message : expéditeur, date, contenu,
// situation actuelle (recalculée à l'ouverture) et actions (ouvrir, relancer, encaisser).
import { EncaisserForm } from '../factures/factureShared'
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Alert, { type AlertColor } from '@mui/material/Alert'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import {
  Phone, MessageCircle, Mail, ArrowRight, ArrowLeft, Trash2, Wallet,
  User, Archive, ArchiveRestore, Star, StarOutline, MailUnread, ChevronLeft, ChevronRight,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { useToast } from '../../ui/Toasts'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { LigneInfo, LignesInfos } from '../../ui/Fiche'
import { Etat } from '../../ui/Liste'
import { useMarkNotificationRead, type AppNotification, type NotifAction } from '../../hooks/useNotifications'
import { NotifIcon, notifMeta, timeAgo } from './notifMeta'
import { TOAST_NUMERO_INVALIDE } from '../../lib/erreurs'

type Tone = 'green' | 'red' | 'amber' | 'navy' | null | undefined
type Contexte = {
  etat: { tone: Tone; message: string } | null
  introuvable: boolean
  auteur: { id: number; nom: string; role?: string } | null
  client: { id: number; nom: string | null; telephone: string | null; email: string | null } | null
  sections: { titre: string; lignes: { label: string; valeur: string; tone?: Tone }[] }[]
  liste: { titre: string; items: { titre: string; sous_titre?: string; valeur?: string; url?: string | null; tone?: Tone }[] } | null
  facture: { id: number; numero: string; total: number; paye: number; reste: number } | null
  liens: { label: string; url: string }[]
}

const ROLE: Record<string, string> = { owner: 'propriétaire', admin: 'administrateur', agent: 'agent', comptable: 'comptable', super_admin: 'équipe Hironda' }
const TONE_TEXT: Record<string, string> = {
  green: '!text-emerald-700 dark:!text-emerald-300', red: '!text-red-700 dark:!text-red-400',
  amber: '!text-amber-700 dark:!text-amber-300', navy: '!text-[var(--ut-navy)] dark:!text-[var(--ut-bleu)]',
}
const SEVERITE: Record<string, AlertColor> = { green: 'success', red: 'error', amber: 'warning', navy: 'info' }
const titreBloc = 'mb-2 text-[15px] font-bold text-[var(--ut-navy)] dark:text-white'

/** Encaisser depuis la notification : le même formulaire que partout, avoir du client compris. */
function Encaisser({ facture, client, onDone }: { facture: NonNullable<Contexte['facture']>; client: Contexte['client']; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="contained" color="primary" fullWidth onClick={() => setOpen(true)} startIcon={<Wallet size={18} />} sx={{ minHeight: 44 }}>
        Encaisser ({money(facture.reste)} restant)
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Encaisser" widthClass="max-w-md">
        {open && (
          <EncaisserForm
            facture={{ id: facture.id, numero: facture.numero, reste: facture.reste, client: client ? { id: client.id, nom: client.nom ?? '', prenom: null, telephone: client.telephone } : null }}
            onDone={() => { setOpen(false); onDone() }} onCancel={() => setOpen(false)} />
        )}
      </Modal>
    </>
  )
}

/** Qui a « envoyé » la notification. */
function expediteur(n: AppNotification, c: Contexte): { nom: string; role: string } {
  if (c.auteur) return { nom: c.auteur.nom, role: (c.auteur.role && ROLE[c.auteur.role]) || '' }
  if (n.type.startsWith('client_') && c.client?.nom) return { nom: c.client.nom, role: 'client' }
  if (n.type === 'platform_announcement') return { nom: 'Équipe Hironda', role: '' }
  return { nom: 'Hironda', role: 'message automatique' }
}

function Outil({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <IconButton title={label} aria-label={label} onClick={onClick} disabled={disabled} sx={danger ? { '&:hover': { color: 'error.main' } } : undefined}>
      {children}
    </IconButton>
  )
}

type Props = {
  id: number
  /** Retour à la liste (mobile et tablette) */
  onRetour: () => void
  onPrecedente?: () => void
  onSuivante?: () => void
  onAction: (action: NotifAction) => void
}

export function NotificationLecture({ id, onRetour, onPrecedente, onSuivante, onAction }: Props) {
  const navigate = useNavigate()
  const toast = useToast()
  const markRead = useMarkNotificationRead()

  const q = useQuery({
    queryKey: ['notifications', 'detail', id],
    queryFn: async () => (await api.get(`/notifications/${id}`)).data as { notification: AppNotification; contexte: Contexte },
    retry: (n, e: any) => e?.response?.status !== 404 && n < 2,
  })
  const n = q.data?.notification
  const c = q.data?.contexte
  const absente = (q.error as any)?.response?.status === 404

  // Ouvrir une notification la marque comme lue
  useEffect(() => {
    if (n && !n.read_at) markRead.mutate(n.id)
  }, [n?.id, n?.read_at]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (url: string) => navigate(url)
  const relancer = () => {
    if (!c?.client?.telephone || !c.facture) return
    const prenom = (c.client.nom || '').split(' ')[0]
    const ok = openWhatsApp(c.client.telephone,
      `Bonjour${prenom ? ' ' + prenom : ''}, nous vous rappelons qu'il reste ${money(c.facture.reste)} à régler sur la facture ${c.facture.numero}. Merci de nous indiquer quand le règlement pourra être effectué.`)
    if (!ok) toast.push(TOAST_NUMERO_INVALIDE)
  }
  const severite = c?.etat?.tone ? SEVERITE[c.etat.tone] : null
  const de = n && c ? expediteur(n, c) : null
  const importante = !!n?.important_at
  const archivee = !!n?.archived_at
  const petit = { minHeight: 36 }

  return (
    <article className="flex flex-col h-full min-h-0" aria-label={n?.title ?? 'Notification'}>
      {/* Barre d'outils */}
      <div className="sticky top-0 z-10 flex items-center gap-0.5 px-2 py-1.5 bg-white dark:bg-[#0d1321] border-b border-[#052468]/[0.08] dark:border-white/[0.08] rounded-t-2xl">
        <span className="lg:hidden"><Outil label="Retour à la liste" onClick={onRetour}><ArrowLeft size={20} /></Outil></span>
        <Outil label={archivee ? 'Remettre dans la boîte' : 'Archiver'} disabled={!n} onClick={() => onAction(archivee ? 'desarchiver' : 'archiver')}>
          {archivee ? <ArchiveRestore size={20} /> : <Archive size={20} />}
        </Outil>
        <Outil label="Supprimer" danger disabled={!n} onClick={() => onAction('supprimer')}><Trash2 size={20} /></Outil>
        <Outil label="Marquer comme non lue" disabled={!n} onClick={() => onAction('non_lu')}><MailUnread size={20} /></Outil>
        <Outil label={importante ? "Retirer de « Importantes »" : 'Marquer comme importante'} disabled={!n} onClick={() => onAction(importante ? 'non_important' : 'important')}>
          {importante ? <Star size={20} className="text-[var(--ut-orange-texte)]" /> : <StarOutline size={20} />}
        </Outil>
        <span className="flex-1" />
        <Outil label="Notification précédente" disabled={!onPrecedente} onClick={() => onPrecedente?.()}><ChevronLeft size={20} /></Outil>
        <Outil label="Notification suivante" disabled={!onSuivante} onClick={() => onSuivante?.()}><ChevronRight size={20} /></Outil>
      </div>

      <div className="flex-1 lg:overflow-y-auto [scrollbar-width:thin] dark:[color-scheme:dark] p-4 sm:p-5 space-y-5" data-lecture>
        {absente ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Cette notification n'existe plus</p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Elle a été supprimée ou remplacée par une plus récente.</p>
          </div>
        ) : q.isError ? (
          <LoadError what="cette notification" erreur={q.error} onRetry={() => q.refetch()} />
        ) : !n || !c || !de ? (
          <div className="space-y-3" aria-label="Chargement">{[0, 1, 2, 3].map((i) => <div key={i} className="h-10 rounded-lg bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />)}</div>
        ) : (
          <>
            <div>
              <h2 className="text-xl font-bold leading-snug text-gray-900 dark:text-white break-words">{n.title}</h2>
              <Etat ton="gris" className="mt-2">{notifMeta(n.type).label}</Etat>
            </div>
            <div className="flex items-center gap-3">
              <NotifIcon type={n.type} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-gray-900 dark:text-gray-100 truncate"><span className="font-semibold">{de.nom}</span>{de.role && <span className="text-gray-500 dark:text-gray-400"> ({de.role})</span>}</p>
                <p className="text-[13px] text-gray-500 dark:text-gray-400">
                  <time dateTime={n.created_at}>{new Date(n.created_at).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
                  {', '}{timeAgo(n.created_at)}
                </p>
              </div>
            </div>
            {n.body && <p className="text-[15px] leading-relaxed text-gray-800 dark:text-gray-200 whitespace-pre-line break-words">{n.body}</p>}

            {c.etat && severite && (
              <Alert severity={severite} role="status" sx={{ borderRadius: '10px' }}>
                <strong>Situation actuelle : </strong>{c.etat.message}
              </Alert>
            )}

            {c.client && (
              <section>
                <h3 className={titreBloc}>Client</h3>
                <div className="rounded-xl border border-[#052468]/[0.1] p-4 dark:border-white/[0.1]">
                  <p className="text-[14px] font-semibold text-gray-900 dark:text-gray-100">{c.client.nom || 'Nom non renseigné'}</p>
                  {(c.client.telephone || c.client.email) && (
                    <p className="mt-0.5 truncate text-[13px] text-gray-600 dark:text-gray-300">{[c.client.telephone, c.client.email].filter(Boolean).join(', ')}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {c.client.telephone && (
                      <Button size="small" variant="outlined" component="a" href={`tel:${c.client.telephone}`} startIcon={<Phone size={16} />} sx={petit}>Appeler</Button>
                    )}
                    {c.client.telephone && c.facture && c.facture.reste > 0 && (
                      <Button size="small" variant="outlined" onClick={relancer} startIcon={<MessageCircle size={16} />} sx={petit}>Relancer sur WhatsApp</Button>
                    )}
                    {c.client.email && (
                      <Button size="small" variant="outlined" component="a" href={`mailto:${c.client.email}`} startIcon={<Mail size={16} />} sx={petit}>Écrire</Button>
                    )}
                    <Button size="small" variant="outlined" onClick={() => go(`/clients?voir=${c.client!.id}`)} startIcon={<User size={16} />} sx={petit}>Fiche client</Button>
                  </div>
                </div>
              </section>
            )}

            {c.sections.map((s) => (
              <section key={s.titre}>
                <h3 className={titreBloc}>{s.titre}</h3>
                <LignesInfos>
                  {s.lignes.map((l) => <LigneInfo key={l.label} label={l.label} className={l.tone ? TONE_TEXT[l.tone] : undefined}>{l.valeur}</LigneInfo>)}
                </LignesInfos>
              </section>
            ))}

            {c.liste && c.liste.items.length > 0 && (
              <section>
                <h3 className={titreBloc}>{c.liste.titre}</h3>
                <ul className="divide-y divide-[#052468]/[0.07] overflow-hidden rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
                  {c.liste.items.map((it, i) => {
                    const inner = (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{it.titre}</span>
                          {it.sous_titre && <span className="block text-[13px] text-gray-500 dark:text-gray-400 truncate">{it.sous_titre}</span>}
                        </span>
                        {it.valeur && <span className={cx('text-sm font-semibold tabular-nums shrink-0 text-gray-900 dark:text-gray-100', it.tone && TONE_TEXT[it.tone])}>{it.valeur}</span>}
                        {it.url && <ArrowRight size={18} className="text-gray-500 shrink-0" />}
                      </>
                    )
                    return (
                      <li key={i}>
                        {it.url
                          ? <button type="button" onClick={() => go(it.url!)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[#052468]/[0.03] dark:hover:bg-white/[0.04]">{inner}</button>
                          : <div className="flex items-center gap-3 px-4 py-2.5">{inner}</div>}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            {c.facture && c.facture.reste > 0 && <Encaisser key={c.facture.id} facture={c.facture} client={c.client} onDone={() => q.refetch()} />}

            {c.liens.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {c.liens.map((l, i) => (
                  <Button key={l.url} variant={i === 0 ? 'contained' : 'outlined'} onClick={() => go(l.url)} endIcon={<ArrowRight size={18} />}
                    className="w-full sm:w-auto" sx={{ minHeight: 42, px: 2.5 }}>
                    {l.label}
                  </Button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  )
}

export default NotificationLecture
