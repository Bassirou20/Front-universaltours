// src/features/demo/DemoPage.tsx
// Page publique /demo : demander la démo. C'est l'adresse à donner à une agence qui découvre Hironda.
import { CheckCircle2 } from '../../ui/icons'
import { CadreDemo } from './CadreDemo'
import { FormulaireDemo } from './FormulaireDemo'
import { DUREE_FILM } from './film'

const CONTENU = [
  'Une réservation, du nouveau client à sa facture',
  "Les voyages de groupe : places, inscrits et restes à payer",
  'Les visas, les cotations et la proposition acceptée en ligne',
  'Les paiements, les fournisseurs et le chiffre d\'affaires',
]

export default function DemoPage() {
  return (
    <CadreDemo>
      <main className="mx-auto grid max-w-5xl gap-8 px-5 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1fr_440px] lg:items-start lg:gap-14">
        <div className="lg:pt-6">
          <h1 className="text-3xl font-bold tracking-tight text-[#052468] sm:text-4xl">Recevez la démo d'Hironda</h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-gray-700 sm:text-base">
            En {DUREE_FILM}, une voix vous guide dans toute l'application, de la connexion à la déconnexion. Le lien de la vidéo arrive dans votre boîte mail.
          </p>
          <ul className="mt-6 space-y-3">
            {CONTENU.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-gray-800"><CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[#265EF2]" /> {t}</li>
            ))}
          </ul>
        </div>
        <section className="rounded-xl border border-[#052468]/10 bg-white p-5 sm:p-7" aria-label="Demander la démo"><FormulaireDemo /></section>
      </main>
    </CadreDemo>
  )
}
