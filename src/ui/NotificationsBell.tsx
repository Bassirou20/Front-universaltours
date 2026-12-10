// src/ui/NotificationsBell.tsx
// Cloche de la barre du haut : compteur, aperçu des dernières notifications,
// actions rapides, et toast discret à l'arrivée d'une nouvelle notification.
import React, { useEffect, useRef, useState } from 'react'
import Badge from '@mui/material/Badge'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import Popover from '@mui/material/Popover'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Tooltip from '@mui/material/Tooltip'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, Trash2, ArrowRight, Check, Circle } from './icons'
import { api } from '../lib/axios'
import { cx } from '../lib/helpers'
import { useToast } from './Toasts'
import {
  useUnreadCount, useNotifications, useMarkNotificationRead, useMarkNotificationUnread,
  useMarkAllRead, useDeleteNotification, type AppNotification,
} from '../hooks/useNotifications'
import { NotifIcon, timeAgo } from '../features/notifications/notifMeta'

export const NotificationsBell: React.FC = () => {
  const [ancre, setAncre] = useState<HTMLElement | null>(null)
  const open = !!ancre
  const setOpen = (v: boolean) => { if (!v) setAncre(null) }
  const [onlyUnread, setOnlyUnread] = useState(false)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()

  const { data: unreadData } = useUnreadCount()
  const unreadCount = unreadData ?? 0
  const list = useNotifications({ per_page: 8, statut: onlyUnread ? 'unread' : undefined }, open)
  const markRead = useMarkNotificationRead()
  const markUnread = useMarkNotificationUnread()
  const markAllRead = useMarkAllRead()
  const remove = useDeleteNotification()
  const items = list.data?.data ?? []

  // Nouvelle notification depuis le dernier passage : toast discret avec son titre.
  // Le premier compteur reçu sert de référence (pas de toast au chargement de l'app).
  const prev = useRef<number | null>(null)
  useEffect(() => {
    if (unreadData === undefined) return
    if (prev.current !== null && unreadData > prev.current) {
      const nouvelles = unreadData - prev.current
      api.get('/notifications', { params: { per_page: 1, statut: 'unread' } })
        .then(({ data }) => {
          const n: AppNotification | undefined = data?.data?.[0]
          if (n) toast.push({ title: n.title, description: nouvelles > 1 ? `et ${nouvelles - 1} autre(s) notification(s)` : n.body ?? undefined, tone: 'info' })
        })
        .catch(() => undefined)
      qc.invalidateQueries({ queryKey: ['notifications', 'list'] })
    }
    prev.current = unreadData
  }, [unreadData]) // eslint-disable-line react-hooks/exhaustive-deps

  const ouvrir = (n: AppNotification) => {
    setOpen(false)
    navigate(`/notifications?voir=${n.id}`)
  }

  const badge = unreadCount > 99 ? '99+' : String(unreadCount)
  const petit = { minHeight: { xs: 40, sm: 32 } }

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          onClick={(e) => setAncre(e.currentTarget)}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : 'Notifications'}
          aria-haspopup="dialog"
          aria-expanded={open}
          sx={{ color: 'text.secondary' }}
        >
          <Badge badgeContent={unreadCount > 99 ? '99+' : unreadCount} color="secondary" max={99}
            sx={{ '& .MuiBadge-badge': { fontSize: 11, fontWeight: 700, height: 18, minWidth: 18, px: 0.5 } }}>
            <Bell size={20} />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={ancre}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': 'Notifications', sx: { mt: 0.75, width: 384, maxWidth: 'calc(100vw - 16px)', overflow: 'hidden' } } }}
      >
        {/* En-tête */}
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          <span className="text-sm font-bold text-gray-900 dark:text-gray-100">Notifications</span>
          {unreadCount > 0 && (
            <Button size="small" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending} startIcon={<CheckCheck size={16} />} sx={{ ...petit, mr: -1 }}>
              Tout marquer comme lu
            </Button>
          )}
        </div>
        <Tabs value={onlyUnread ? 1 : 0} onChange={(_, v) => setOnlyUnread(v === 1)} aria-label="Filtrer les notifications"
          sx={{ px: 2, minHeight: 40, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { minHeight: 40, minWidth: 0, px: 1.5, fontSize: 13 } }}>
          <Tab label="Toutes" />
          <Tab label={`Non lues${unreadCount ? ` (${badge})` : ''}`} />
        </Tabs>

        {/* Liste */}
        <div className="max-h-[420px] overflow-y-auto">
          {list.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500 dark:text-gray-400" role="status"><CircularProgress size={18} /> Chargement…</div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 dark:bg-white/[0.06] text-gray-500 mb-2"><Bell size={20} /></span>
              <div className="text-sm font-medium text-gray-700 dark:text-gray-200">{onlyUnread ? 'Aucune notification non lue' : 'Aucune notification'}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Vous êtes à jour.</div>
            </div>
          ) : (
            <ul>
              {items.map((n) => {
                const unread = !n.read_at
                return (
                  <li key={n.id}
                    className={cx('group relative flex gap-3 px-4 py-3 border-b border-black/[0.05] dark:border-white/[0.06] last:border-b-0',
                      unread ? 'bg-[#F07A1C]/[0.05]' : '')}>
                    <NotifIcon type={n.type} size="sm" />
                    <button type="button" onClick={() => ouvrir(n)} className="min-w-0 flex-1 text-left focus:outline-none focus-visible:underline">
                      <span className={cx('block text-[13px] leading-snug', unread ? 'font-semibold text-gray-900 dark:text-gray-100' : 'text-gray-700 dark:text-gray-300')}>
                        {n.title}
                      </span>
                      {n.body && <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">{n.body}</span>}
                      <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1">{timeAgo(n.created_at)}</span>
                    </button>
                    {unread && <span className="absolute right-3 top-4 h-2 w-2 rounded-full bg-[var(--ut-orange)] hidden sm:block sm:group-hover:opacity-0 sm:group-focus-within:opacity-0" aria-hidden="true" />}
                    <div className="flex flex-col gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                      <Tooltip title={unread ? 'Marquer comme lue' : 'Marquer comme non lue'}>
                        <IconButton size="small" aria-label={unread ? 'Marquer comme lue' : 'Marquer comme non lue'}
                          onClick={() => (unread ? markRead.mutate(n.id) : markUnread.mutate(n.id))} sx={{ color: 'text.secondary' }}>
                          {unread ? <Check size={16} /> : <Circle size={16} />}
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Supprimer">
                        <IconButton size="small" aria-label="Supprimer la notification" onClick={() => remove.mutate(n.id)}
                          sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}>
                          <Trash2 size={16} />
                        </IconButton>
                      </Tooltip>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <Button fullWidth onClick={() => { setOpen(false); navigate('/notifications') }} endIcon={<ArrowRight size={16} />}
          sx={{ borderRadius: 0, borderTop: 1, borderColor: 'divider', minHeight: 44 }}>
          Ouvrir la boîte de réception
        </Button>
      </Popover>
    </>
  )
}

export default NotificationsBell
