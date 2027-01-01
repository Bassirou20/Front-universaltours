// src/features/comptabilite/comptaShared.ts — types et textes du compte de résultat et des clôtures
export type Resume = {
  nombre: number; ventes: number; achats: number; marge: number; charges: number; resultat: number
  sans_prix_achat: number; montant_sans_prix: number; achats_sans_vente: number
}
export type MoisCompta = Resume & {
  mois: string
  en_cours: boolean
  /** Avant la première vente ou dépense de l'agence. */
  avant_debut: boolean
  cloture: { le: string | null; par: string | null; a_change: boolean } | null
  rouvert: { le: string | null; par: string | null; motif: string | null } | null
}
export type LigneCompte = { genre: 'section' | 'ligne' | 'total' | 'resultat'; cle: string; label: string; valeurs: number[] }
export type CompteResultat = { annee: number; annees: number[]; mois: MoisCompta[]; total: Resume; lignes: LigneCompte[] }

const enDate = (m: string) => new Date(m + '-01T00:00:00')
/** « août 2026 » */
export const nomMois = (m: string) => enDate(m).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
/** « Août 2026 » */
export const NomMois = (m: string) => nomMois(m).replace(/^./, (c) => c.toUpperCase())
export const moisCourt = (m: string) => enDate(m).toLocaleDateString('fr-FR', { month: 'short' }).replace(/^./, (c) => c.toUpperCase())
/** « d'août 2026 », « de mai 2026 » */
export const deMois = (m: string) => (/^[aeiouyàâéèêîôû]/i.test(nomMois(m)) ? `d'${nomMois(m)}` : `de ${nomMois(m)}`)

/** Dernier jour du mois, AAAA-MM-JJ. */
export function finDuMois(m: string): string {
  const [a, n] = m.split('-').map(Number)
  return `${m}-${String(new Date(a, n, 0).getDate()).padStart(2, '0')}`
}

/** « janvier 2026 », « janvier et mars 2026 », « de janvier à mai 2026 » : mois encore ouverts, en clair. */
export function listeMois(mois: string[]): string {
  if (mois.length <= 1) return mois.map(nomMois).join('')
  const suite = mois.every((m, i) => i === 0 || enDate(m).getTime() === new Date(enDate(mois[i - 1]).getFullYear(), enDate(mois[i - 1]).getMonth() + 1, 1).getTime())
  const premier = mois[0], dernier = mois[mois.length - 1]
  const court = (m: string) => (m.slice(0, 4) === dernier.slice(0, 4) ? nomMois(m).replace(/ \d{4}$/, '') : nomMois(m))
  if (suite && mois.length > 2) return `${court(premier)} à ${nomMois(dernier)}`
  return `${mois.slice(0, -1).map(court).join(', ')} et ${nomMois(dernier)}`
}

/**
 * Lignes d'un seul mois : ce mois, puis le cumul depuis janvier. Une ligne à zéro partout
 * (ventes d'un autre mois) n'y est pas.
 */
export function lignesDuMois(lignes: LigneCompte[], rang: number): LigneCompte[] {
  return lignes.flatMap((l) => {
    if (l.genre === 'section') return [l]
    const cumul = l.valeurs.slice(0, rang + 1).reduce((s, v) => s + v, 0)
    const valeurs = rang > 0 ? [l.valeurs[rang] ?? 0, cumul] : [l.valeurs[rang] ?? 0]
    return l.genre === 'ligne' && valeurs.every((v) => Math.abs(v) < 0.5) ? [] : [{ ...l, valeurs }]
  })
}
