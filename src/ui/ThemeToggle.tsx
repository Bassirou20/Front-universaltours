// src/ui/ThemeToggle.tsx — bascule thème clair / sombre de la barre du haut
import React from 'react'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { Moon, Sun } from './icons'

const setDark = (on: boolean) => {
  const root = document.documentElement
  if (on) root.classList.add('dark'); else root.classList.remove('dark')
  localStorage.setItem('ut_theme', on ? 'dark' : 'light')
}

export const ThemeToggle: React.FC = () => {
  const [dark, setD] = React.useState<boolean>(() => { const saved = localStorage.getItem('ut_theme'); return saved ? saved === 'dark' : true })
  React.useEffect(() => setDark(dark), [dark])
  const libelle = dark ? 'Passer au thème clair' : 'Passer au thème sombre'
  return (
    <Tooltip title={libelle}>
      <IconButton onClick={() => setD((d) => !d)} aria-label={libelle} sx={{ color: 'text.secondary' }}>
        {dark ? <Sun size={20} /> : <Moon size={20} />}
      </IconButton>
    </Tooltip>
  )
}
