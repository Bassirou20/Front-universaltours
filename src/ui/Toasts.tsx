// Notifications passagères (« toasts ») : animation en CSS, sans bibliothèque.
// La barre se vide en CSS (aucun rendu React pendant le décompte) ; quand elle arrive au bout,
// la notification sort. Le survol met le décompte en pause.
import React, { useCallback, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from './icons'

type Tone = 'success' | 'error' | 'info' | 'warning'

type Toast = {
  id: number
  title: string
  description?: string
  tone?: Tone
  duration?: number
}

type Ctx = { push: (t: Omit<Toast, 'id'>) => void }

const ToastCtx = React.createContext<Ctx | null>(null)
let nextId = 1

const CONFIG: Record<Tone, {
  icon: React.ReactNode
  badge: string
  badgeBg: string
  iconBg: string
  iconColor: string
  bar: string
  barBg: string
}> = {
  success: {
    icon: <CheckCircle2 size={20} />,
    badge: 'Succès',
    badgeBg: 'bg-emerald-500/10 text-emerald-400',
    iconBg:  'bg-emerald-500/10',
    iconColor: 'text-emerald-400',
    bar: 'bg-emerald-500',
    barBg: 'bg-emerald-500/10',
  },
  error: {
    icon: <XCircle size={20} />,
    badge: 'Erreur',
    badgeBg: 'bg-red-500/10 text-red-400',
    iconBg:  'bg-red-500/10',
    iconColor: 'text-red-400',
    bar: 'bg-red-500',
    barBg: 'bg-red-500/10',
  },
  info: {
    icon: <Info size={20} />,
    badge: 'Info',
    badgeBg: 'bg-sky-500/10 text-sky-400',
    iconBg:  'bg-sky-500/10',
    iconColor: 'text-sky-400',
    bar: 'bg-sky-500',
    barBg: 'bg-sky-500/10',
  },
  warning: {
    icon: <AlertTriangle size={20} />,
    badge: 'Attention',
    badgeBg: 'bg-amber-500/10 text-amber-400',
    iconBg:  'bg-amber-500/10',
    iconColor: 'text-amber-400',
    bar: 'bg-amber-500',
    barBg: 'bg-amber-500/10',
  },
}

/** Le temps de lire : une erreur avec sa cause reste plus longtemps qu'un simple « Enregistré ». */
function dureeLecture({ title, description = '', tone }: Toast) {
  const base = tone === 'error' || tone === 'warning' ? 5000 : 3000
  return Math.min(16_000, Math.max(4500, base + (title.length + description.length) * 45))
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: number) => void }) {
  const tone     = toast.tone ?? 'info'
  const duration = toast.duration ?? dureeLecture(toast)
  const cfg      = CONFIG[tone]
  const [sortie, setSortie] = useState(false)

  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      className="ut-toast w-[380px] max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#1c2333] shadow-2xl"
      data-sortie={sortie || undefined}
      onAnimationEnd={(e) => { if (e.target === e.currentTarget && sortie) onRemove(toast.id) }}
    >
      {/* Body */}
      <div className="flex items-start gap-3 px-4 pt-4 pb-3">
        {/* Icône */}
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${cfg.iconBg} ${cfg.iconColor}`}>
          {cfg.icon}
        </div>

        {/* Texte */}
        <div className="min-w-0 flex-1">
          <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-[12px] font-bold ${cfg.badgeBg}`}>
            {cfg.badge}
          </span>
          <p className="text-sm font-semibold leading-snug text-white">
            {toast.title}
          </p>
          {toast.description && (
            <p className="mt-1 text-[13px] leading-relaxed text-slate-300 break-words">
              {toast.description}
            </p>
          )}
        </div>

        {/* Fermer */}
        <button aria-label="Fermer la notification"
          onClick={() => setSortie(true)}
          className="shrink-0 rounded-lg p-1 text-slate-500 transition-colors hover:bg-white/10 hover:text-slate-300"
        >
          <X size={15} />
        </button>
      </div>

      {/* Barre de progression : son animation fait office de minuteur */}
      <div className={`mx-4 mb-3 h-1 rounded-full ${cfg.barBg}`}>
        <div
          className={`ut-toast-barre h-full rounded-full ${cfg.bar}`}
          style={{ '--ut-toast-duree': `${duration}ms` } as React.CSSProperties}
          onAnimationEnd={(e) => { e.stopPropagation(); setSortie(true) }}
        />
      </div>
    </div>
  )
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<Toast[]>([])

  // Fonctions stables : afficher une notification ne refait pas le rendu des écrans qui s'en servent
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = nextId++
    // Le même message déjà à l'écran (plusieurs demandes coupées à la fois) n'est pas répété
    setItems((s) => (s.some((x) => (x.description || x.title) === (t.description || t.title)) ? s : [...s, { id, ...t }]))
  }, [])
  const remove = useCallback((id: number) => setItems((s) => s.filter((x) => x.id !== id)), [])
  const valeur = useMemo(() => ({ push }), [push])

  return (
    <ToastCtx.Provider value={valeur}>
      {children}
      {items.length > 0 && createPortal(
        <div className="fixed right-5 top-5 z-[9999] flex flex-col gap-2">
          {items.map((t) => (
            <ToastItem key={t.id} toast={t} onRemove={remove} />
          ))}
        </div>,
        document.body
      )}
    </ToastCtx.Provider>
  )
}

export const useToast = () => {
  const ctx = React.useContext(ToastCtx)
  if (!ctx) throw new Error('useToast outside provider')
  return ctx
}
