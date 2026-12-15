// src/ui/ThemeToggle.tsx — bascule thème clair / sombre de la barre du haut
import React from 'react'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { Moon, Sun } from './icons'

// Thème clair par défaut ; le sombre seulement quand la personne l'a choisi avec ce bouton.
// L'ancienne clé « ut_theme » est ignorée : elle était enregistrée d'office (en sombre) à la première visite.
const CLE = 'ut_theme_choix'
const appliquer = (sombre: boolean) => document.documentElement.classList.toggle('dark', sombre)

export const ThemeToggle: React.FC = () => {
  const [dark, setD] = React.useState<boolean>(() => localStorage.getItem(CLE) === 'dark')
  React.useEffect(() => { appliquer(dark) }, [dark])
  React.useEffect(() => { localStorage.removeItem('ut_theme') }, [])
  const basculer = () => {
    const sombre = !dark
    localStorage.setItem(CLE, sombre ? 'dark' : 'light')
    setD(sombre)
  }
  const libelle = dark ? 'Passer au thème clair' : 'Passer au thème sombre'
  return (
    <Tooltip title={libelle}>
      <IconButton onClick={basculer} aria-label={libelle} sx={{ color: 'text.secondary' }}>
        {dark ? <Sun size={20} /> : <Moon size={20} />}
      </IconButton>
    </Tooltip>
  )
}
