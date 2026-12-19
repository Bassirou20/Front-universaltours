// src/features/demo/CadreDemo.tsx
// En-tête et fond communs aux deux pages de la démo. Toujours en clair, comme les autres pages publiques.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import { ThemeProvider } from '@mui/material/styles'
import { creerTheme } from '../../ui/mui/ThemeMui'
import logo from '../../assets/brand/hironda-mark.png'

const themeClair = creerTheme(false)

export function CadreDemo({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={themeClair}>
      <div className="min-h-screen bg-[#F3F6FB] text-[#0F172A]">
        <header className="flex items-center justify-between gap-3 border-b border-[#052468]/10 bg-white px-5 py-3 sm:px-10">
          <Link to="/" className="flex items-center gap-2" aria-label="Hironda, retour à l'accueil">
            <img src={logo} alt="" className="h-8 w-auto" />
            <span className="text-sm font-semibold text-[#052468]">Hironda</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/login" className="hidden px-3 py-2 text-sm font-medium text-gray-700 hover:text-[#052468] sm:inline-block">Se connecter</Link>
            <Button component={Link} to="/signup" variant="outlined" sx={{ minHeight: 40, whiteSpace: 'nowrap' }}>Essai gratuit</Button>
          </div>
        </header>
        {children}
      </div>
    </ThemeProvider>
  )
}
