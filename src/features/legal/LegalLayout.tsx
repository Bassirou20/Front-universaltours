// src/features/legal/LegalLayout.tsx
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from '../../ui/icons'
import { useAujourdhui } from '../../lib/aujourdhui'
import logo from '../../assets/brand/hironda-mark.png'

/**
 * Mise en page commune aux documents légaux (CGU, Confidentialité).
 * Page publique, lisible, sobre — pas de dépendance à l'app authentifiée.
 */
export function LegalLayout({
  title,
  updatedAt,
  children,
}: {
  title: string
  updatedAt: string
  children: ReactNode
}) {
  const annee = useAujourdhui().getFullYear()
  return (
    <div className="min-h-screen bg-white text-[#052468] flex flex-col">
      {/* ── Header ── */}
      <header className="px-5 sm:px-10 py-4 bg-white border-b border-[#052468]/15 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <img src={logo} alt="Hironda" className="h-8 w-auto" />
          <span className="font-semibold text-sm hidden sm:inline">Hironda</span>
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#3B4658] hover:text-[#052468] font-medium"
        >
          <ArrowLeft size={15} /> Retour à l'accueil
        </Link>
      </header>

      {/* ── Contenu ── */}
      <main className="flex-1 px-5 sm:px-6 py-10">
        <article className="max-w-3xl mx-auto">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
          <p className="text-xs text-[#55617A] mt-2">Dernière mise à jour : {updatedAt}</p>

          <div className="legal-content mt-8 space-y-6 text-[15px] leading-relaxed text-[#3B4658]">
            {children}
          </div>
        </article>
      </main>

      {/* ── Footer ── */}
      <footer className="px-6 py-8 bg-white border-t border-[#052468]/15 text-center text-[12px] text-[#55617A]">
        <div className="mb-3 flex flex-wrap justify-center gap-x-6 gap-y-2">
          <Link to="/cgu" className="text-[#3B4658] hover:text-[#052468] font-medium">Conditions d'utilisation</Link>
          <Link to="/confidentialite" className="text-[#3B4658] hover:text-[#052468] font-medium">Confidentialité</Link>
          <Link to="/" className="text-[#3B4658] hover:text-[#052468] font-medium">Accueil</Link>
        </div>
        <p>© {annee} Hironda. Tous droits réservés</p>
      </footer>
    </div>
  )
}

/** Titre de section interne (h2). */
export function LegalSection({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-[#052468] mb-2">
        {n}. {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}
