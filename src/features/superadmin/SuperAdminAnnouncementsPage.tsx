// src/features/superadmin/SuperAdminAnnouncementsPage.tsx
// Diffuser une annonce aux agences (notification in-app, email optionnel)
// et suivre les annonces déjà envoyées.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import LinearProgress from '@mui/material/LinearProgress'
import { Megaphone, Send, Users, Bell, History, Eye, ExternalLink, Link2 } from '../../ui/icons'
import { CaseACocher, CartesChoix, Champ, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { useToast } from '../../ui/Toasts'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Skeleton } from '../../ui/Skeleton'
import { timeAgo } from '../notifications/notifMeta'
import { EnteteListe } from '../../ui/Liste'
import { Empty, useQuitterAgence } from './saShared'
import { toastErreur } from '../../lib/erreurs'

type Audience = 'admins' | 'all'
type Info = {
  historique: { title: string; body: string | null; url: string | null; created_at: string; destinataires: number; lues: number; agences: number }[]
  audience: { admins: { utilisateurs: number; agences: number }; all: { utilisateurs: number; agences: number }; emails: number }
}

export default function SuperAdminAnnouncementsPage() {
  useQuitterAgence()
  const toast = useToast()
  const qc = useQueryClient()

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState<Audience>('admins')
  const [url, setUrl] = useState('')
  const [ctaLabel, setCtaLabel] = useState('')
  const [sendEmail, setSendEmail] = useState(false)
  const [confirm, setConfirm] = useState(false)

  const info = useQuery<Info>({
    queryKey: ['super-admin', 'announcements'],
    queryFn: async () => (await api.get('/super-admin/announcements')).data,
  })
  const cible = info.data?.audience[audience]

  const mut = useMutation({
    mutationFn: async () =>
      (await api.post('/super-admin/announcements', {
        title: title.trim(),
        body: body.trim(),
        audience,
        url: url.trim() || null,
        cta_label: ctaLabel.trim() || null,
        send_email: sendEmail,
      })).data,
    onSuccess: (d) => {
      toast.push({ tone: 'success', title: d.message })
      setTitle(''); setBody(''); setUrl(''); setCtaLabel(''); setSendEmail(false)
      qc.invalidateQueries({ queryKey: ['super-admin', 'announcements'] })
    },
    onError: (e) => toast.push(toastErreur("L'annonce n'a pas pu être envoyée", e)),
  })

  const canSubmit = title.trim().length >= 3 && body.trim().length >= 3 && !mut.isPending
  const resume = cible
    ? `${cible.utilisateurs} utilisateur${cible.utilisateurs > 1 ? 's' : ''} de ${cible.agences} agence${cible.agences > 1 ? 's' : ''}`
    : 'les agences'

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Megaphone} titre="Annonces" fil={[{ label: "Vue d'ensemble", to: '/super-admin/dashboard' }, { label: 'Annonces' }]}
        resume="Prévenir les agences : maintenance, nouveauté, rappel" />

      <div className="grid lg:grid-cols-5 gap-4 items-start">
        <SectionFiche titre="Nouvelle annonce" Icone={Send} className="lg:col-span-3">
          <form noValidate onSubmit={(e) => { e.preventDefault(); if (canSubmit) setConfirm(true) }}>
            <div className="space-y-4">
              <Champ label="Titre" requis maxLength={150} placeholder="Ex. Maintenance samedi de 2 h à 4 h" value={title} onChange={setTitle} />
              <Champ label="Message" requis lignes={7} maxLength={5000} value={body} onChange={setBody}
                placeholder={'Bonjour,\n\nLe service sera indisponible quelques minutes samedi entre 2 h et 4 h.\n\nMerci de votre compréhension.'}
                aide={(
                  <span className="flex justify-between gap-3">
                    <span>La notification affiche les 280 premiers caractères ; l'email contient tout le message.</span>
                    <span className="shrink-0 tabular-nums">{body.length}/5000</span>
                  </span>
                )} />
              <GrilleChamps>
                <Champ label="Lien" Icone={Link2} placeholder="/agency/abonnement ou https://…" aide="Facultatif." value={url} onChange={setUrl} />
                <Champ label="Texte du bouton" maxLength={50} placeholder="En savoir plus" disabled={!url.trim()} value={ctaLabel} onChange={setCtaLabel} />
              </GrilleChamps>
              <CartesChoix label="Destinataires" value={audience} onChange={setAudience}
                options={[
                  { value: 'admins', label: 'Propriétaires et admins', Icone: Users, aide: info.data ? `${info.data.audience.admins.utilisateurs} personnes` : 'Calcul en cours' },
                  { value: 'all', label: 'Tous les utilisateurs', Icone: Bell, aide: info.data ? `${info.data.audience.all.utilisateurs} personnes` : 'Calcul en cours' },
                ]} />
              <CaseACocher label="Envoyer aussi par email" checked={sendEmail} onChange={setSendEmail}
                aide={`Aux propriétaires uniquement, un email par agence${info.data ? ` (${info.data.audience.emails})` : ''}.`} />
            </div>
            <PiedFormulaire enCours={mut.isPending} libelle="Diffuser" IconeAction={Send} orange desactive={!canSubmit} />
          </form>
        </SectionFiche>

        {/* Aperçu */}
        <SectionFiche titre="Aperçu de la notification" Icone={Eye} className="lg:col-span-2">
          <div className="flex gap-3 rounded-xl border border-[#052468]/[0.1] p-3 dark:border-white/[0.1]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]"><Megaphone size={18} /></span>
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-gray-900 dark:text-gray-100">{title.trim() || 'Titre de l’annonce'}</p>
              <p className="mt-0.5 line-clamp-6 whitespace-pre-line break-words text-sm text-gray-600 dark:text-gray-300">
                {body.trim() ? body.trim().slice(0, 280) + (body.trim().length > 280 ? '…' : '') : 'Le message apparaîtra ici.'}
              </p>
              {url.trim() && (
                <span className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">
                  {ctaLabel.trim() || 'Ouvrir'} <ExternalLink size={14} />
                </span>
              )}
              <p className="mt-1.5 text-[13px] text-gray-500 dark:text-gray-400">Hironda, à l'instant</p>
            </div>
          </div>
        </SectionFiche>
      </div>

      <SectionFiche titre="Annonces envoyées" Icone={History} sansMarge actions={<span className="text-[13px] text-gray-500 dark:text-gray-400">20 dernières</span>}>
        {info.isLoading ? (
          <div className="p-4 space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : !info.data?.historique.length ? (
          <Empty icon={<Megaphone size={16} />} text="Aucune annonce envoyée pour le moment." />
        ) : (
          <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
            {info.data.historique.map((h, i) => {
              const taux = h.destinataires ? Math.round((h.lues / h.destinataires) * 100) : 0
              return (
                <li key={`${h.created_at}-${i}`} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{h.title}</p>
                    {h.body && <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{h.body}</p>}
                  </div>
                  <div className="flex items-center gap-4 shrink-0 text-[13px] text-gray-500 dark:text-gray-400">
                    <span>{h.destinataires} personne{h.destinataires > 1 ? 's' : ''}, {h.agences} agence{h.agences > 1 ? 's' : ''}</span>
                    <span className="w-24">
                      <span className="block text-gray-700 dark:text-gray-200 font-semibold tabular-nums">{taux} % lue{taux > 1 ? 's' : ''}</span>
                      <LinearProgress variant="determinate" value={taux} color="info" sx={{ mt: 0.5, height: 4, borderRadius: 2 }} />
                    </span>
                    <span className="w-20 text-right">{timeAgo(h.created_at)}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </SectionFiche>

      <ConfirmDialog
        open={confirm}
        tone="primary"
        title="Diffuser cette annonce ?"
        message={`Elle sera envoyée à ${resume}${sendEmail ? `, et par email à ${info.data?.audience.emails ?? 'chaque'} propriétaire${(info.data?.audience.emails ?? 2) > 1 ? 's' : ''}` : ''}. Elle ne peut pas être retirée ensuite.`}
        confirmLabel="Diffuser"
        onCancel={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); mut.mutate() }}
      />
    </div>
  )
}
