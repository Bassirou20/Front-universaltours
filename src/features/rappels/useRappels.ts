// src/features/rappels/useRappels.ts
// Rappels avant les départs (GET /rappels), partagés par la page, la barre du haut et le tableau de bord.
import { useQuery } from '@tanstack/react-query'
import { api } from '../../lib/axios'

export type CategorieRappel = 'reste' | 'echeances' | 'prestations' | 'passeports' | 'devis' | 'visas' | 'cotations' | 'relancer'

export type Rappel = {
  cle: string
  source: 'reservation' | 'inscription' | 'visa' | 'facture' | 'cotation' | 'depart'
  id: number
  url: string
  reference?: string | null
  type: string
  date: string
  retour?: string | null
  detail?: string | null
  trajet?: { de?: string | null; vers?: string | null } | null
  client_id?: number | null
  client?: string | null
  prenom?: string | null
  telephone?: string | null
  /** reste */
  montant?: number
  /** passeports */
  personne?: string
  expiration?: string
  /** Page où le client relit sa proposition et répond */
  lien?: string | null
  expire_avant_depart?: boolean
  apres?: 'retour' | 'depart'
  /** visas */
  etape?: string
  /** relancer */
  client_url?: string
  /** echeances : la facture, ce qui est dû d'ici quelques jours ou déjà en retard */
  facture_id?: number
  nombre?: number
  libelle?: string | null
  en_retard?: boolean
  retard?: number
  /** cotations : jours depuis l'envoi ; « expiration » = fin de validité du prix */
  jours?: number
  /** prestations : « nombre » restent à réserver sur « total » ; option la plus proche de sa fin */
  total?: number
  option?: string | null
  option_passee?: boolean
}

export type Regles = {
  jours_reste: number; jours_passeport: number; mois_validite: number; jours_devis: number
  jours_visa: number; fenetre_relance: number; jours_sans_vente: number; jours_echeance: number; jours_cotation?: number; jours_prestations?: number; jours_option?: number
}

export type RappelsPayload = { rappels: Record<CategorieRappel, Rappel[]>; regles: Regles; urgents: number }

export const URGENTS: CategorieRappel[] = ['reste', 'echeances', 'prestations', 'passeports', 'devis', 'visas', 'cotations']

const LIBELLES: Record<Exclude<CategorieRappel, 'relancer'>, [string, string]> = {
  reste: ['départ avec un reste à payer', 'départs avec un reste à payer'],
  echeances: ['échéance à relancer', 'échéances à relancer'],
  prestations: ['départ avec des prestations à réserver', 'départs avec des prestations à réserver'],
  passeports: ['passeport à vérifier', 'passeports à vérifier'],
  devis: ['réservation pas encore confirmée', 'réservations pas encore confirmées'],
  visas: ['visa pas encore obtenu', 'visas pas encore obtenus'],
  cotations: ['devis à relancer', 'devis à relancer'],
}

/** « 2 départs avec un reste à payer, 1 passeport à vérifier » */
export function resumeRappels(r: RappelsPayload['rappels']): string {
  return (Object.keys(LIBELLES) as (keyof typeof LIBELLES)[])
    .map((k) => {
      const n = r[k]?.length ?? 0
      return n > 0 ? `${n} ${LIBELLES[k][n > 1 ? 1 : 0]}` : null
    })
    .filter(Boolean)
    .join(', ')
}

export function useRappels(enabled = true) {
  return useQuery({
    queryKey: ['rappels'],
    queryFn: async () => (await api.get<RappelsPayload>('/rappels')).data,
    staleTime: 60_000,
    enabled,
  })
}
