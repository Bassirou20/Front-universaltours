import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/axios'

export type AppNotification = {
  id: number
  user_id: number
  type: string
  title: string
  body: string | null
  url: string | null
  data: Record<string, any> | null
  read_at: string | null
  important_at?: string | null
  archived_at?: string | null
  created_at: string
  updated_at: string
}

export type NotificationsPage = {
  data: AppNotification[]
  current_page: number
  last_page: number
  total: number
  unread_count: number
}

export type NotifDossier = 'reception' | 'non_lues' | 'importantes' | 'archives'
export type NotifAction = 'lu' | 'non_lu' | 'important' | 'non_important' | 'archiver' | 'desarchiver' | 'supprimer'
export type NotifCompteurs = Record<NotifDossier, number> & { groupes: Record<string, number> }

export type NotificationsParams = {
  page?: number
  per_page?: number
  statut?: 'unread' | 'read'
  dossier?: NotifDossier
  /** Notification gardée dans « non lues » pendant sa lecture */
  garder?: string
  groupe?: string
  search?: string
}

const KEY = ['notifications'] as const

/** Compteur de non lues (polling léger toutes les 30 s et au retour sur l'onglet). */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'unread-count'],
    queryFn: async () => Number((await api.get('/notifications/unread-count')).data?.count ?? 0),
    enabled,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
  })
}

/** Liste paginée avec filtres côté serveur. */
export function useNotifications(params: NotificationsParams, enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'list', params],
    queryFn: async (): Promise<NotificationsPage> => {
      const { data } = await api.get('/notifications', { params })
      return {
        data: Array.isArray(data?.data) ? data.data : [],
        current_page: Number(data?.current_page ?? 1),
        last_page: Number(data?.last_page ?? 1),
        total: Number(data?.total ?? 0),
        unread_count: Number(data?.unread_count ?? 0),
      }
    },
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 5_000,
  })
}

/** Compteurs des dossiers et des non lues par famille. */
export function useNotifCompteurs() {
  return useQuery({
    queryKey: [...KEY, 'compteurs'],
    queryFn: async () => (await api.get('/notifications/compteurs')).data as NotifCompteurs,
    refetchInterval: 60_000,
    staleTime: 5_000,
  })
}

/** Une action sur une ou plusieurs notifications ; l'écran change tout de suite, sans attendre le serveur. */
export function useNotifLot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { ids: number[]; action: NotifAction }) => api.post('/notifications/lot', v),
    onMutate: ({ ids, action }) => {
      const now = new Date().toISOString()
      const champs: Partial<AppNotification> | null =
        action === 'lu' ? { read_at: now } : action === 'non_lu' ? { read_at: null }
          : action === 'important' ? { important_at: now } : action === 'non_important' ? { important_at: null } : null
      if (!champs) {
        // Archivées ou supprimées : les lignes quittent aussitôt les listes concernées
        const quitte = (d?: NotifDossier) => action === 'supprimer' || (action === 'desarchiver' ? d === 'archives' : d !== 'archives' && d !== 'importantes')
        qc.getQueriesData<NotificationsPage>({ queryKey: [...KEY, 'list'] }).forEach(([key, p]) => {
          if (!p || !quitte((key[2] as NotificationsParams | undefined)?.dossier)) return
          const data = p.data.filter((n) => !ids.includes(n.id))
          qc.setQueryData<NotificationsPage>(key, { ...p, data, total: Math.max(0, p.total - (p.data.length - data.length)) })
        })
        return
      }
      const maj = (n: AppNotification) => (ids.includes(n.id) ? { ...n, ...champs } : n)
      qc.setQueriesData<NotificationsPage>({ queryKey: [...KEY, 'list'] }, (p) => p && { ...p, data: p.data.map(maj) })
      ids.forEach((id) => qc.setQueryData<any>([...KEY, 'detail', id], (d: any) => d && { ...d, notification: maj(d.notification) }))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

function useNotifMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export const useMarkNotificationRead = () => useNotifMutation((id: number) => api.post(`/notifications/${id}/read`))
export const useMarkNotificationUnread = () => useNotifMutation((id: number) => api.post(`/notifications/${id}/unread`))
export const useMarkAllRead = () => useNotifMutation((groupe: string | void) => api.post('/notifications/mark-all-read', groupe ? { groupe } : {}))
export const useClearRead = () => useNotifMutation((_: void) => api.post('/notifications/clear-read'))
export const useDeleteNotification = () => useNotifMutation((id: number) => api.delete(`/notifications/${id}`))
