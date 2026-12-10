// src/features/cotations/calcul.ts
// Calcul du prix d'une cotation, IDENTIQUE à App\Services\CotationCalculator
// (backend). Sert à l'affichage en direct pendant la saisie ; le backend fait
// foi pour le PDF, la conversion en réservation et les listes.
import type { CotationLigne, CotationParams } from './types'

export const SIMULATION_SIZES = [2, 4, 6, 10, 15, 20, 30, 40]

export type CalculPax = {
  pax_payants: number
  voyageurs: number
  cout_complet: number
  /** Gain visé, avant arrondi du prix */
  marge: number
  commission: number
  prix_par_pax: number
  prix_total: number
  prix_par_pax_eur: number
  /** Gain réel, une fois le prix arrondi ou imposé */
  benefice: number
}

export type Calcul = CalculPax & { lignes_total: number; simulation: CalculPax[] }

const r2 = (n: number) => Math.round(n * 100) / 100
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0)

/** Montant d'une ligne : coût unitaire × quantité (avant multiplication par les voyageurs). */
export const montantLigne = (l: Pick<CotationLigne, 'cout_unitaire' | 'quantite'>) =>
  num(l.cout_unitaire) * num(l.quantite ?? 1)

function forPax(p: CotationParams, pax: number, gratuites: number, variable: number, fixe: number): CalculPax {
  const taux = num(p.taux_eur)
  const arrondi = Math.max(0, Math.floor(num(p.arrondi)))
  const commPct = num(p.commission_pct)

  const voyageurs = pax + gratuites
  const coutComplet = variable * voyageurs + fixe + num(p.frais_dossier) + num(p.imprevus)
  let marge = p.gain_mode === 'personne' ? num(p.gain_montant) * pax
    : p.gain_mode === 'groupe' ? num(p.gain_montant)
      : (coutComplet * num(p.marge_pct)) / 100
  let commission = ((coutComplet + marge) * commPct) / 100

  let prixParPax: number
  if (p.prix_impose !== null && p.prix_impose !== undefined) {
    // Prix choisi par l'agent : la commission et le gain en découlent
    prixParPax = num(p.prix_impose)
    commission = (prixParPax * pax * commPct) / (100 + commPct)
    marge = prixParPax * pax - coutComplet - commission
  } else {
    const brut = Math.round(((coutComplet + marge + commission) / pax) * 1e6) / 1e6
    prixParPax = arrondi > 0 ? Math.ceil(brut / arrondi) * arrondi : Math.round(brut)
  }
  const prixTotal = prixParPax * pax

  return {
    pax_payants: pax,
    voyageurs,
    cout_complet: r2(coutComplet),
    marge: r2(marge),
    commission: r2(commission),
    prix_par_pax: prixParPax,
    prix_total: r2(prixTotal),
    prix_par_pax_eur: taux > 0 ? r2(prixParPax / taux) : 0,
    benefice: r2(prixTotal - coutComplet - commission),
  }
}

export function computeCotation(p: CotationParams, lignes: CotationLigne[]): Calcul {
  const pax = Math.max(1, Math.floor(num(p.pax_payants) || 1))
  const gratuites = Math.max(0, Math.floor(num(p.gratuites)))

  let variable = 0
  let fixe = 0
  for (const l of lignes) {
    if (l.type === 'fixe') fixe += montantLigne(l)
    else variable += montantLigne(l)
  }

  const sizes = Array.from(new Set([...SIMULATION_SIZES, pax])).sort((a, b) => a - b)
  return {
    ...forPax(p, pax, gratuites, variable, fixe),
    lignes_total: r2(variable * (pax + gratuites) + fixe),
    simulation: sizes.map((n) => forPax(p, n, gratuites, variable, fixe)),
  }
}
