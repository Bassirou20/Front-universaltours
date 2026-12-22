// src/ui/LiensRapides.tsx
// Barre sous l'en-tête : Retour (vers la page d'où l'on vient, dite dans l'infobulle), puis les
// pages épinglées et les pages ouvertes récemment, et l'étoile pour épingler la page affichée.
// Sur téléphone, les liens défilent au doigt.
import React from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { ArrowLeft, Star, StarOutline, X } from './icons'
import { getRouteMeta } from '../lib/routeMeta'
import { cheminDe, desepingler, destinationRetour, epingler, MAX_EPINGLES, nomDe, useNavigation, type PageVue } from '../lib/navigation'

const MAX_RECENTS_AFFICHES = 6

export function LiensRapides() {
  const loc = useLocation()
  const navigate = useNavigate()
  const nav = useNavigation()
  const ici = cheminDe(loc.pathname, loc.search)
  const page: PageVue = nav.pile[nav.idx]?.chemin === ici ? nav.pile[nav.idx] : { chemin: ici, titre: null }

  const retour = destinationRetour(nav, loc.pathname)
  const versRetour = retour ? nomDe(retour.page) : ''
  const epinglee = nav.epingles.some((e) => e.chemin === ici)
  const pleine = nav.epingles.length >= MAX_EPINGLES
  const recents = nav.recents
    .filter((r) => r.chemin !== ici && !nav.epingles.some((e) => e.chemin === r.chemin))
    .slice(0, MAX_RECENTS_AFFICHES)
  const vide = nav.epingles.length === 0 && recents.length === 0

  return (
    <nav aria-label="Liens rapides" className="flex h-11 shrink-0 items-center gap-2 border-b border-black/[0.06] bg-white px-3 dark:border-white/[0.07] dark:bg-[#0d1321] md:px-4 lg:px-6">
      {retour && (
        <Tooltip title={`Revenir à : ${versRetour}`}>
          <Button size="small" startIcon={<ArrowLeft size={18} />} aria-label={`Retour, vers : ${versRetour}`}
            onClick={() => (retour.precedente ? navigate(-1) : navigate(retour.page.chemin))}
            sx={{ flexShrink: 0, minHeight: 32, px: 1.25, color: '#052468', fontWeight: 600, '.dark &': { color: 'grey.100' } }}>
            Retour
          </Button>
        </Tooltip>
      )}
      {retour && <span aria-hidden className="h-5 w-px shrink-0 bg-black/[0.08] dark:bg-white/[0.1]" />}

      <ul className="ut-sans-barre flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1">
        {nav.epingles.map((e) => <Puce key={`e-${e.chemin}`} page={e} epinglee actuelle={e.chemin === ici} />)}
        {nav.epingles.length > 0 && recents.length > 0 && <li aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-black/[0.08] dark:bg-white/[0.1]" />}
        {recents.map((r) => <Puce key={`r-${r.chemin}`} page={r} />)}
        {vide && (
          <li className="hidden truncate text-[13px] text-gray-500 dark:text-gray-400 sm:block">
            Les pages que vous ouvrez s'afficheront ici. L'étoile garde une page à portée de clic.
          </li>
        )}
      </ul>

      <Tooltip title={epinglee ? 'Retirer des liens rapides' : pleine ? `${MAX_EPINGLES} pages épinglées au plus : retirez-en une` : 'Épingler cette page'}>
        <span className="shrink-0">
          <IconButton size="small" aria-pressed={epinglee} disabled={!epinglee && pleine}
            aria-label={epinglee ? 'Retirer cette page des liens rapides' : 'Épingler cette page dans les liens rapides'}
            onClick={() => (epinglee ? desepingler(ici) : epingler(page))}
            sx={{ color: epinglee ? '#265EF2' : 'text.secondary' }}>
            {epinglee ? <Star size={20} /> : <StarOutline size={20} />}
          </IconButton>
        </span>
      </Tooltip>
    </nav>
  )
}

function Puce({ page, epinglee = false, actuelle = false }: { page: PageVue; epinglee?: boolean; actuelle?: boolean }) {
  const meta = getRouteMeta(page.chemin.split('?')[0])
  const nom = nomDe(page)
  const titre = page.titre && meta ? `${meta.label} : ${page.titre}` : nom
  const couleurs = actuelle
    ? 'border-[#265EF2]/40 bg-[#265EF2]/10 text-[#265EF2] dark:text-blue-300'
    : epinglee
      ? 'border-[#265EF2]/20 bg-[#265EF2]/[0.06] text-[#052468] hover:bg-[#265EF2]/10 dark:text-gray-100'
      : 'border-[#052468]/10 text-[#052468] hover:bg-[#052468]/[0.04] dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/[0.06]'

  return (
    <li className={`group flex h-7 shrink-0 items-center rounded-full border text-[13px] ${couleurs}`}>
      <Link to={page.chemin} title={titre} aria-current={actuelle ? 'page' : undefined}
        className={`flex h-full min-w-0 items-center gap-1.5 rounded-full pl-2.5 ${epinglee ? 'pr-1' : 'pr-2.5'} focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#265EF2]`}>
        {meta?.icon && <span className="shrink-0 opacity-70" aria-hidden>{meta.icon}</span>}
        <span className="max-w-[11rem] truncate font-medium">{nom}</span>
      </Link>
      {epinglee && (
        <button type="button" onClick={() => desepingler(page.chemin)} aria-label={`Retirer « ${nom} » des liens rapides`} title="Retirer"
          className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full opacity-60 hover:bg-black/[0.06] hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-white/10">
          <X size={14} />
        </button>
      )}
    </li>
  )
}
