// src/features/voyages/CarteVoyage.tsx — carte d'un programme dans la liste des voyages
// En tête : l'affiche entière de l'agence sur un fond flouté tiré d'elle-même ; sans affiche,
// un fond marine vers le bleu du logo, avec une icône selon la catégorie.
import React from 'react'
import { ArrowRight, CalendarDays, Clock, Compass, Globe, MapPin, Moon, Route, Sun, Ticket, type IconComponent } from '../../ui/icons'
import { cx, money } from '../../lib/helpers'
import { dateCourte, Echeance } from '../../ui/Liste'
import { Skeleton } from '../../ui/Skeleton'
import { AfficheImage } from './affiches'
import { Places, type Voyage } from './voyageShared'

const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Icône du fond quand le voyage n'a pas d'affiche, d'après le nom de sa catégorie. */
function iconeCategorie(categorie: string): IconComponent {
  const c = sansAccent(categorie)
  if (/oumra|umra|hajj|pelerin|ziar|magal/.test(c)) return Moon
  if (/circuit|road|tour/.test(c)) return Route
  if (/excursion|visite|decouverte|randonnee/.test(c)) return Compass
  if (/sejour|plage|vacance|balneaire|week/.test(c)) return Sun
  if (/evenement|concert|match|festival|salon/.test(c)) return Ticket
  return Globe
}

const pastille = 'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold leading-none'

export function CarteVoyage({ v, onOuvrir }: { v: Voyage; onOuvrir: () => void }) {
  const Icone = iconeCategorie(v.categorie)
  const d = v.prochain_depart
  const complet = !!d && d.places !== null && d.restantes === 0
  const autres = Math.max(0, (v.departs_a_venir ?? 0) - 1)
  const lieu = [v.destination, v.duree].filter(Boolean)

  return (
    <button type="button" onClick={onOuvrir}
      className={cx('group flex flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-white text-left transition duration-200',
        'hover:-translate-y-0.5 hover:border-[#265EF2]/40 hover:shadow-[0_14px_34px_-14px_rgba(5,36,104,0.38)]',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-bleu)] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1220]',
        'dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-[#7D9CF7]/40 dark:hover:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.7)]')}>

      {/* En tête : affiche ou fond de marque */}
      <div className={cx('relative h-44 w-full shrink-0 overflow-hidden', !v.actif && 'grayscale')}>
        {v.affiche_id ? (
          <>
            <AfficheImage id={v.affiche_id} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-80 blur-2xl" />
            <span aria-hidden className="absolute inset-0 bg-[#052468]/25" />
            <AfficheImage id={v.affiche_id} alt={`Affiche de ${v.nom}`}
              className="relative mx-auto h-full w-auto max-w-[70%] object-contain py-3 drop-shadow-[0_10px_18px_rgba(0,0,0,0.35)] transition-transform duration-300 group-hover:scale-[1.03]" />
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#052468] via-[#0B3A9E] to-[#265EF2]">
            <span aria-hidden className="absolute -right-6 -bottom-8 text-white/[0.09] transition-transform duration-300 group-hover:-rotate-6"><Icone size={170} /></span>
            <span aria-hidden className="absolute -left-10 -top-12 h-40 w-40 rounded-full bg-white/[0.06]" />
            <span aria-hidden className="absolute left-5 bottom-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm"><Icone size={24} /></span>
          </div>
        )}
        <span className={cx(pastille, 'absolute left-3 top-3 bg-white/95 text-[#052468] shadow-sm')}>{v.categorie}</span>
        {!v.actif ? <span className={cx(pastille, 'absolute right-3 top-3 bg-gray-900/80 text-white')}>Retiré de la vente</span>
          : complet ? <span className={cx(pastille, 'absolute right-3 top-3 bg-red-600 text-white')}>Complet</span> : null}
      </div>

      {/* Contenu */}
      <div className={cx('flex flex-1 flex-col gap-3 p-4', !v.actif && 'opacity-70')}>
        <div className="min-w-0">
          <h3 className="line-clamp-2 break-words text-[1.05rem] font-bold leading-snug text-gray-900 dark:text-gray-100">{v.nom}</h3>
          {lieu.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8rem] text-gray-600 dark:text-gray-300">
              {v.destination && <span className="inline-flex min-w-0 items-center gap-1"><MapPin size={14} className="shrink-0 text-[var(--ut-bleu)]" /><span className="truncate">{v.destination}</span></span>}
              {v.duree && <span className="inline-flex items-center gap-1"><Clock size={14} className="shrink-0 text-[var(--ut-bleu)]" />{v.duree}</span>}
            </div>
          ) : <div className="mt-1.5 text-[0.8rem] text-gray-500 dark:text-gray-400">Durée non précisée</div>}
        </div>

        {/* Prochain départ */}
        <div className="mt-auto rounded-xl bg-[#265EF2]/[0.06] p-3 dark:bg-white/[0.05]">
          {!v.actif ? (
            <p className="text-[0.8rem] text-gray-600 dark:text-gray-300">Plus d'inscription ni d'annonce. Vous pouvez le remettre en vente depuis sa fiche.</p>
          ) : d ? (
            <>
              <div className="flex items-center gap-2">
                <CalendarDays size={16} className="shrink-0 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />
                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{dateCourte(d.date_depart)}</span>
                <Echeance iso={d.date_depart} />
                {autres > 0 && <span className="ml-auto shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[var(--ut-navy)] ring-1 ring-black/[0.06] dark:bg-white/10 dark:text-gray-100 dark:ring-0">+{autres} date{autres > 1 ? 's' : ''}</span>}
              </div>
              <Places d={d} className="mt-2" />
            </>
          ) : (
            <div className="flex items-center gap-2 text-[0.8rem] text-gray-600 dark:text-gray-300">
              <CalendarDays size={16} className="shrink-0 text-gray-500 dark:text-gray-400" />Sur demande, aucune date prévue
            </div>
          )}
        </div>

        {/* Prix */}
        <div className="flex items-end justify-between gap-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          {v.prix_min !== null && v.prix_min !== undefined ? (
            <div className="min-w-0">
              <div className="text-xs text-gray-500 dark:text-gray-400">À partir de</div>
              <div className="text-lg font-bold leading-tight tabular-nums text-[var(--ut-navy)] dark:text-white">{money(v.prix_min)}</div>
            </div>
          ) : <span className="text-xs text-gray-500 dark:text-gray-400">Prix à définir</span>}
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-[#265EF2] dark:text-[var(--ut-bleu)]">
            Voir<ArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-1" />
          </span>
        </div>
      </div>
    </button>
  )
}

/** Attente du chargement, à la forme des cartes. */
export function CartesVoyageChargement({ n = 6 }: { n?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Chargement">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-black/[0.08] bg-white dark:border-white/10 dark:bg-white/[0.03]">
          <Skeleton className="h-44 w-full rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-5 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}
