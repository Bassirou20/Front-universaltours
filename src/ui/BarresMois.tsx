// src/ui/BarresMois.tsx
// Graphique en barres par mois (ou par année), léger (sans bibliothèque) : la période en cours en orange,
// valeur au survol ou au clavier, lisible en clair comme en sombre.
import React, { useState } from 'react'

export type PointMois = { mois: string; label: string; value: number }

const compact = (v: number) =>
  v >= 1_000_000 ? `${(v / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`
    : v >= 1000 ? `${Math.round(v / 1000)} k` : String(Math.round(v))

/** Haut de l'échelle arrondi (1, 2, 2,5, 5 × 10^n) pour des graduations lisibles. */
function plafond(max: number) {
  if (max <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(max))
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= max) ?? 10) * p
}
const moisLong = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

export function BarresMois({ data, format, nom, hauteur = 'h-56', enAvant, titre = moisLong, par = 'mois' }: {
  data: PointMois[]; format: (v: number) => string; nom: string; hauteur?: string
  /** Barre en orange (période en cours) : la dernière par défaut ; null : aucune. */
  enAvant?: string | null
  /** Titre de la bulle d'une barre (« janvier 2026 » par défaut). */
  titre?: (cle: string) => string
  /** « par mois » ou « par année », pour les lecteurs d'écran. */
  par?: 'mois' | 'année'
}) {
  const orange = enAvant === undefined ? data[data.length - 1]?.mois : enAvant
  const [actif, setActif] = useState<number | null>(null)
  const haut = plafond(Math.max(0, ...data.map((d) => d.value)))
  const graduations = [haut, haut / 2, 0]
  return (
    <figure className={`${hauteur} px-2 pt-4 pb-2 flex flex-col text-gray-700 dark:text-gray-300`} aria-label={`${nom} par ${par}`}>
      <div className="relative flex-1 flex">
        <div className="w-11 shrink-0 relative text-[11px] opacity-60 tabular-nums" aria-hidden>
          {graduations.map((g, i) => <span key={i} className="absolute right-2 -translate-y-1/2" style={{ top: `${(i / 2) * 100}%` }}>{compact(g)}</span>)}
        </div>
        <div className="relative flex-1">
          {graduations.map((_, i) => <div key={i} aria-hidden className="absolute inset-x-0 border-t border-current opacity-[0.07]" style={{ top: `${(i / 2) * 100}%` }} />)}
          <ul className="absolute inset-0 flex items-end gap-1 sm:gap-1.5">
            {data.map((d, i) => {
              const dernier = d.mois === orange
              const h = haut > 0 ? Math.max(d.value > 0 ? 1.5 : 0, (d.value / haut) * 100) : 0
              return (
                <li key={d.mois} className="relative flex-1 h-full flex items-end justify-center">
                  <span
                    tabIndex={0}
                    aria-label={`${titre(d.mois)} : ${format(d.value)}`}
                    onMouseEnter={() => setActif(i)} onMouseLeave={() => setActif(null)} onFocus={() => setActif(i)} onBlur={() => setActif(null)}
                    className={`block w-full max-w-[36px] rounded-t-[4px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-navy)] dark:focus-visible:ring-[var(--ut-bleu)] transition-opacity ${dernier ? 'bg-[#F07A1C]' : 'bg-[#265EF2]'} ${actif !== null && actif !== i ? 'opacity-60' : ''}`}
                    style={{ height: `${h}%` }}
                  />
                  {actif === i && (
                    <span role="tooltip" className={`absolute z-10 whitespace-nowrap rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-panel px-2.5 py-1.5 text-xs shadow-soft ${i > data.length / 2 ? 'right-0' : 'left-0'}`}
                      style={{ bottom: `calc(${h}% + 6px)` }}>
                      <span className="block font-semibold first-letter:uppercase">{titre(d.mois)}</span>
                      <span className="block tabular-nums">{nom} : {format(d.value)}</span>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      <div className="flex pl-11 gap-1 sm:gap-1.5 mt-1.5 text-[11px] opacity-60" aria-hidden>
        {data.map((d, i) => <span key={d.mois} className={`flex-1 text-center truncate ${data.length > 8 && i % 2 === 1 ? 'invisible sm:visible' : ''}`}>{d.label}</span>)}
      </div>
    </figure>
  )
}

export default BarresMois
