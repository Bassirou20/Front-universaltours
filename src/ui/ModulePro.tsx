// src/ui/ModulePro.tsx
// Fonctions réservées à la formule Pro (dossiers client, lien de suivi) : à la place de
// l'écran, on dit simplement qu'elles sont dans Pro. Le responsable peut changer de
// formule, un agent est renvoyé vers lui. L'API bloque de toute façon (plan:<module>).
import Button from '@mui/material/Button'
import { Link } from 'react-router-dom'
import { Crown, Loader2, type IconComponent } from './icons'
import { SectionFiche } from './Fiche'
import { VideListe } from './VideListe'
import { useAgency } from '../hooks/useAgency'
import { useRole } from '../hooks/useRole'

function Proposition({ Icone, titre, texte }: { Icone: IconComponent; titre: string; texte: string }) {
  const { isAdmin } = useRole()
  return (
    <VideListe Icone={Icone} titre={titre}
      texte={<>{texte} {isAdmin ? '' : "Parlez-en au responsable de l'agence."}</>}
      actions={isAdmin
        ? <Button component={Link} to="/agency/abonnement" variant="contained" color="primary" startIcon={<Crown size={18} />}>Voir la formule Pro</Button>
        : undefined} />
  )
}

/** Page entière (Dossiers) : attend de connaître la formule pour ne lancer aucune requête refusée. */
export function ModuleRequis({ module, Icone, titre, texte, children }: {
  module: string; Icone: IconComponent; titre: string; texte: string; children: React.ReactNode
}) {
  const { agency, isLoading, hasModule } = useAgency()
  if (isLoading && !agency) {
    return <div className="flex min-h-[40vh] items-center justify-center text-gray-500"><Loader2 size={18} className="animate-spin" /></div>
  }
  if (hasModule(module)) return <>{children}</>
  return (
    <div className="mx-auto mt-6 max-w-xl overflow-hidden rounded-xl border border-[#052468]/[0.1] bg-white dark:border-white/[0.1] dark:bg-transparent">
      <Proposition Icone={Icone} titre={titre} texte={texte} />
    </div>
  )
}

/** Bloc dans une fiche (réservation, visa) à la place du module. */
export function BlocPro({ titreBloc, Icone, titre, texte }: { titreBloc: string; Icone: IconComponent; titre: string; texte: string }) {
  return (
    <SectionFiche titre={titreBloc} Icone={Icone} sansMarge>
      <div className="[&>div]:py-8"><Proposition Icone={Icone} titre={titre} texte={texte} /></div>
    </SectionFiche>
  )
}
