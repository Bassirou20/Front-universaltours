// src/features/notifications/NotificationLigne.tsx
// Une ligne de la boîte de réception. Cliquer sur l'icône sélectionne la ligne,
// cliquer ailleurs ouvre la lecture.
import React from 'react'
import { Check, Star, StarOutline } from '../../ui/icons'
import { cx } from '../../lib/helpers'
import type { AppNotification } from '../../hooks/useNotifications'
import { NotifIcon, notifMeta, dateCourte } from './notifMeta'

type Props = {
  n: AppNotification
  ouverte: boolean
  cochee: boolean
  onOuvrir: () => void
  onCocher: () => void
  onImportante: () => void
}

export const NotificationLigne = React.memo(function NotificationLigne({ n, ouverte, cochee, onOuvrir, onCocher, onImportante }: Props) {
  const lu = !!n.read_at
  return (
    <li data-notif={n.id}
      className={cx('group relative flex items-start gap-2.5 pl-3 pr-1.5 py-2.5 border-l-[3px] transition-colors',
        ouverte ? 'border-l-[var(--ut-navy)] dark:border-l-[var(--ut-bleu)] bg-[#265EF2]/[0.10]'
          : cochee ? 'border-l-transparent bg-[#265EF2]/[0.07]'
            : cx('border-l-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04]', !lu && 'bg-[#F07A1C]/[0.05]'))}>
      <button type="button" role="checkbox" aria-checked={cochee} aria-label={`Sélectionner : ${n.title}`} title="Sélectionner" onClick={onCocher}
        className="relative shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-bleu)]">
        <span className={cx('block', cochee ? 'invisible' : 'group-hover:opacity-40')}><NotifIcon type={n.type} /></span>
        <span className={cx('absolute inset-0 items-center justify-center rounded-xl', cochee ? 'flex bg-[var(--ut-navy)] text-white dark:bg-[var(--ut-bleu)] dark:text-[#052468]' : 'hidden sm:group-hover:flex text-gray-700 dark:text-gray-100')}>
          <Check size={18} />
        </span>
      </button>
      <button type="button" onClick={onOuvrir} aria-current={ouverte || undefined} className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-bleu)] rounded">
        <span className="flex items-baseline gap-2">
          {!lu && <span className="self-center h-2 w-2 shrink-0 rounded-full bg-[var(--ut-orange)]" role="img" aria-label="Non lue" />}
          <span className={cx('min-w-0 flex-1 truncate text-sm', lu ? 'text-gray-700 dark:text-gray-300' : 'font-semibold text-gray-900 dark:text-gray-100')}>{n.title}</span>
          <time dateTime={n.created_at} title={new Date(n.created_at).toLocaleString('fr-FR')}
            className={cx('shrink-0 text-xs tabular-nums', lu ? 'text-gray-500 dark:text-gray-400' : 'font-semibold text-gray-900 dark:text-gray-100')}>{dateCourte(n.created_at)}</time>
        </span>
        <span className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">{n.body || notifMeta(n.type).label}</span>
      </button>
      <button type="button" onClick={onImportante} aria-pressed={!!n.important_at}
        title={n.important_at ? 'Retirer de « Importantes »' : 'Marquer comme importante'}
        aria-label={n.important_at ? 'Retirer de « Importantes »' : 'Marquer comme importante'}
        className={cx('shrink-0 h-9 w-8 inline-flex items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08]',
          n.important_at ? 'text-[var(--ut-orange-texte)]' : 'text-gray-500 dark:text-gray-500')}>
        {n.important_at ? <Star size={18} /> : <StarOutline size={18} />}
      </button>
    </li>
  )
})
