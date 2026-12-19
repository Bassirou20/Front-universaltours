// src/features/cotations/ReprendreProgramme.tsx
// Repartir de ce que l'agence a déjà écrit : le programme d'un voyage ou d'une cotation,
// en entier ou seulement quelques jours.
import React, { useDeferredValue, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { CaseACocher, Champ, PiedFenetre } from '../../ui/Champs'
import { ArrowLeft, CalendarRange, ChevronRight, Plus, Search } from '../../ui/icons'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { Skeleton } from '../../ui/Skeleton'
import type { JourProgramme } from './types'

type Source = { source: 'voyage' | 'cotation'; id: number; titre: string; destination: string | null; inclus: string | null; jours: JourProgramme[] }

/** Cotation ou voyage en cours : son propre programme n'est pas proposé. */
export type SaufProgramme = { cotation?: number; voyage?: number }

export function ReprendreProgramme({ sauf, dejaDesJours, onClose, onPrendre }: {
  sauf?: SaufProgramme
  dejaDesJours: boolean
  onClose: () => void
  onPrendre: (jours: JourProgramme[], inclus: string | null) => void
}) {
  const [saisie, setSaisie] = useState('')
  const recherche = useDeferredValue(saisie.trim())
  const [source, setSource] = useState<Source | null>(null)
  const [pris, setPris] = useState<Set<number>>(new Set())

  const q = useQuery({
    queryKey: ['programmes', recherche, sauf?.cotation ?? 0, sauf?.voyage ?? 0],
    queryFn: async () => (await api.get('/cotations/programmes', { params: { q: recherche || undefined, sauf_cotation: sauf?.cotation, sauf_voyage: sauf?.voyage } })).data.data as Source[],
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
  const ouvrir = (s: Source) => { setSource(s); setPris(new Set(s.jours.map((_, i) => i))) }
  const basculer = (i: number) => setPris((p) => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n })

  return (
    <Modal open onClose={onClose} title={source ? source.titre : 'Reprendre un programme'} widthClass="max-w-xl" guardUnsaved={false}>
      {source ? (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Button size="small" startIcon={<ArrowLeft size={16} />} onClick={() => setSource(null)} sx={{ ml: -0.5 }}>Autres programmes</Button>
            <Button size="small" onClick={() => setPris(pris.size === source.jours.length ? new Set() : new Set(source.jours.map((_, i) => i)))}>
              {pris.size === source.jours.length ? 'Tout décocher' : 'Tout cocher'}
            </Button>
          </div>
          <ul className="max-h-[50vh] divide-y divide-[#052468]/[0.07] overflow-y-auto rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
            {source.jours.map((j, i) => (
              <li key={i} className="px-3 py-2">
                <CaseACocher label={`Jour ${i + 1}${j.titre ? ` : ${j.titre}` : ''}`} aide={j.texte ? (j.texte.length > 160 ? `${j.texte.slice(0, 160)}…` : j.texte) : undefined} checked={pris.has(i)} onChange={() => basculer(i)} />
              </li>
            ))}
          </ul>
          <PiedFenetre>
            <Button variant="outlined" onClick={onClose} sx={{ minHeight: 40 }}>Annuler</Button>
            <Button variant="contained" disabled={pris.size === 0} startIcon={<Plus size={18} />} sx={{ minHeight: 40, px: 2.5 }}
              onClick={() => onPrendre(source.jours.filter((_, i) => pris.has(i)).map((j) => ({ ...j })), source.inclus)}>
              {dejaDesJours ? 'Ajouter à la suite' : 'Reprendre'} {pris.size > 0 ? `${pris.size} jour${pris.size > 1 ? 's' : ''}` : ''}
            </Button>
          </PiedFenetre>
        </>
      ) : (
        <div className="space-y-3">
          <Champ label="Chercher" Icone={Search} autoFocus value={saisie} onChange={setSaisie} placeholder="Saloum, lac Rose, pirogue…" aide="Dans les programmes de vos voyages et de vos cotations." />
          {q.isError ? <LoadError what="les programmes" erreur={q.error} onRetry={() => q.refetch()} />
            : q.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}</div>
              : (q.data ?? []).length === 0 ? (
                <p className="rounded-xl bg-[#F3F6FB] px-4 py-5 text-center text-sm text-gray-600 dark:bg-[#151f35] dark:text-gray-400">
                  {recherche ? 'Aucun programme ne correspond. Essayez un autre mot.' : 'Aucun programme écrit pour le moment. Les suivants se retrouveront ici.'}
                </p>
              ) : (
                <ul className={cx('max-h-[50vh] divide-y divide-[#052468]/[0.07] overflow-y-auto rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]', q.isPlaceholderData && 'opacity-60')}>
                  {q.data!.map((s) => (
                    <li key={`${s.source}-${s.id}`}>
                      <button type="button" onClick={() => ouvrir(s)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-[#265EF2]/[0.05] dark:hover:bg-white/[0.04]">
                        <CalendarRange size={20} className="shrink-0 text-[#265EF2] dark:text-[var(--ut-bleu)]" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{s.titre}</span>
                          <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                            {[s.source === 'voyage' ? 'Voyage' : 'Cotation', `${s.jours.length} jour${s.jours.length > 1 ? 's' : ''}`, s.jours.map((j) => j.titre).filter(Boolean).slice(0, 3).join(', ')].filter(Boolean).join(', ')}
                          </span>
                        </span>
                        <ChevronRight size={18} className="shrink-0 text-gray-400" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
        </div>
      )}
    </Modal>
  )
}
