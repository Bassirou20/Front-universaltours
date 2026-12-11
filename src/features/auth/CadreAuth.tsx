// src/features/auth/CadreAuth.tsx — carte centrée des pages « mot de passe » (oublié, nouveau)
import React from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import { ArrowLeft, ChevronLeft, type IconComponent } from '../../ui/icons'
import logo from '../../assets/brand/hironda-mark.png'

/** Lien discret vers la page d'accueil, en haut des pages connexion et inscription. */
export function RetourAccueil() {
  return (
    <Button component={Link} to="/" size="small" startIcon={<ArrowLeft size={18} />}
      sx={{ ml: -1, mb: 3, fontWeight: 600, color: 'text.secondary', '&:hover': { color: 'text.primary' } }}>
      Retour à l'accueil
    </Button>
  )
}

export function CadreAuth({ children, retour = true }: { children: React.ReactNode; retour?: boolean }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--ut-bg)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><img src={logo} alt="Hironda" className="h-12 object-contain" /></div>
        <div className="rounded-xl border border-[#052468]/[0.1] bg-white p-6 shadow-[0_12px_30px_rgba(5,36,104,0.08)] sm:p-8 dark:border-white/[0.1] dark:bg-panel">
          {children}
        </div>
        {retour && (
          <div className="mt-5 text-center">
            <Link to="/login" className="group inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
              <ChevronLeft size={18} className="transition-transform group-hover:-translate-x-0.5" /> Retour à la connexion
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}

/** En-tête de la carte : pastille d'icône, titre, phrase d'explication. */
const TONS = {
  marine: 'bg-[#052468] text-white dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)]',
  vert: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  rouge: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
}

export function TitreAuth({ Icone, titre, children, ton = 'marine' }: { Icone: IconComponent; titre: string; children?: React.ReactNode; ton?: keyof typeof TONS }) {
  return (
    <div className="mb-6">
      <span className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-[14px] ${TONS[ton]}`}>
        <Icone size={24} />
      </span>
      <h1 className="text-xl font-bold text-gray-900 dark:text-white">{titre}</h1>
      {children && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{children}</p>}
    </div>
  )
}
