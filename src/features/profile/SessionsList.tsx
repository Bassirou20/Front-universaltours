// src/features/profile/SessionsList.tsx — les appareils connectés à mon compte.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import { Monitor, Smartphone, Tablet, Globe, LogOut, ShieldCheck } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { errorMessage } from '../visas/visaShared'
import { SkeletonListe } from '../voyages/voyageShared'
import { SectionFiche } from '../../ui/Fiche'
import { Etat } from '../../ui/Liste'

type Session = { id: number; name: string; user_agent: string | null; ip_address: string | null; last_used_at: string | null; created_at: string; is_current: boolean; device: string }

function quand(iso?: string | null): string {
  if (!iso) return 'jamais utilisé'
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (Number.isNaN(s)) return ''
  if (s < 60) return "à l'instant"
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`
  if (s < 604800) return `il y a ${Math.floor(s / 86400)} j`
  return `le ${new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
}
function Icone({ ua }: { ua: string | null }) {
  const u = (ua || '').toLowerCase()
  if (/ipad|tablet/.test(u)) return <Tablet size={18} />
  if (/iphone|android|mobile/.test(u)) return <Smartphone size={18} />
  if (u) return <Monitor size={18} />
  return <Globe size={18} />
}

export default function SessionsList() {
  const qc = useQueryClient()
  const toast = useToast()
  const [cible, setCible] = useState<Session | null>(null)
  const [toutes, setToutes] = useState(false)
  const q = useQuery({ queryKey: ['me', 'sessions'], queryFn: async () => ((await api.get('/me/sessions')).data?.sessions ?? []) as Session[], staleTime: 30_000 })
  const fini = (titre: string) => { qc.invalidateQueries({ queryKey: ['me', 'sessions'] }); toast.push({ title: titre, tone: 'success' }) }
  const mUne = useMutation({ mutationFn: (id: number) => api.delete(`/me/sessions/${id}`), onSuccess: () => fini('Appareil déconnecté'), onError: (e) => toast.push({ title: errorMessage(e, "L'appareil n'a pas pu être déconnecté."), tone: 'error' }) })
  const mToutes = useMutation({ mutationFn: () => api.delete('/me/sessions'), onSuccess: () => fini('Autres appareils déconnectés'), onError: (e) => toast.push({ title: errorMessage(e, 'Les appareils n’ont pas pu être déconnectés.'), tone: 'error' }) })
  const sessions = q.data ?? []
  const autres = sessions.filter((s) => !s.is_current).length

  return (
    <SectionFiche titre="Appareils connectés" Icone={ShieldCheck} sansMarge
      actions={autres > 0 && <Button size="small" variant="outlined" color="error" onClick={() => setToutes(true)} startIcon={<LogOut size={16} />} sx={{ minHeight: 34 }}>Déconnecter les autres</Button>}>
      <p className="px-4 pt-3 text-[0.8rem] text-gray-500 dark:text-gray-400">Un appareil inconnu ? Déconnectez-le, puis changez votre mot de passe.</p>
      {q.isError ? <div className="p-4"><LoadError what="vos appareils" onRetry={() => q.refetch()} /></div>
        : q.isLoading ? <SkeletonListe rows={2} />
        : (
          <ul className="mt-2 divide-y divide-[#052468]/[0.07] border-t border-[#052468]/[0.07] dark:divide-white/[0.07] dark:border-white/[0.07]">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <span className={cx('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]', s.is_current ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.07] dark:text-[var(--ut-bleu)]')}><Icone ua={s.user_agent} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-gray-900 dark:text-gray-100"><span className="truncate">{s.device}</span>{s.is_current && <Etat ton="vert">Cet appareil</Etat>}</div>
                  <p className="text-[0.8rem] text-gray-500 dark:text-gray-400">Utilisé {quand(s.last_used_at || s.created_at)}{s.ip_address ? `, adresse ${s.ip_address}` : ''}</p>
                </div>
                {!s.is_current && <Button color="error" onClick={() => setCible(s)} disabled={mUne.isPending} sx={{ flexShrink: 0, minHeight: 36 }}>Déconnecter</Button>}
              </li>
            ))}
          </ul>
        )}
      <ConfirmDialog open={!!cible} title="Déconnecter cet appareil ?" message={`« ${cible?.device ?? 'Appareil'} » devra se reconnecter avec le mot de passe.`} confirmLabel="Déconnecter"
        onCancel={() => setCible(null)} onConfirm={() => { const id = cible?.id; setCible(null); if (id) mUne.mutate(id) }} />
      <ConfirmDialog open={toutes} title="Déconnecter les autres appareils ?" message={`${autres} appareil${autres > 1 ? 's' : ''} devront se reconnecter. Vous restez connecté ici.`} confirmLabel="Déconnecter"
        onCancel={() => setToutes(false)} onConfirm={() => { setToutes(false); mToutes.mutate() }} />
    </SectionFiche>
  )
}
