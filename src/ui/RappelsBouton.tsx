// src/ui/RappelsBouton.tsx
// Bouton « Rappels » de la barre du haut, à côté de la cloche : le nombre de choses
// à faire avant un départ, et le résumé au survol. Un clic ouvre la page des rappels.
import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Badge from '@mui/material/Badge'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { AlarmClock } from './icons'
import { resumeRappels, useRappels } from '../features/rappels/useRappels'
import { prechargerPage } from '../lib/pages'

export const RappelsBouton: React.FC = () => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const q = useRappels()
  const urgents = q.data?.urgents ?? 0
  const resume = q.data ? resumeRappels(q.data.rappels) : ''
  const actif = pathname === '/rappels'

  const titre = urgents > 0 && resume ? `Rappels : ${resume}` : 'Rappels, rien à traiter avant les départs'
  const precharger = () => prechargerPage('/rappels')

  return (
    <Tooltip title={titre}>
      <IconButton
        onClick={() => navigate('/rappels')}
        onMouseEnter={precharger}
        onFocus={precharger}
        onTouchStart={precharger}
        aria-label={urgents > 0 ? `Rappels, ${urgents} à traiter` : 'Rappels'}
        aria-current={actif ? 'page' : undefined}
        sx={{ color: actif ? 'primary.main' : 'text.secondary' }}
      >
        <Badge badgeContent={urgents} color="secondary" max={99}
          sx={{ '& .MuiBadge-badge': { fontSize: 11, fontWeight: 700, height: 18, minWidth: 18, px: 0.5 } }}>
          <AlarmClock size={20} />
        </Badge>
      </IconButton>
    </Tooltip>
  )
}
