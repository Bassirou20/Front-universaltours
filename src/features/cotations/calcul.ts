// src/features/cotations/calcul.ts
// Calcul du prix d'une cotation, IDENTIQUE à App\Services\CotationCalculator
// (backend, où la méthode est décrite en détail). Sert à l'affichage en direct
// pendant la saisie ; le backend fait foi pour le PDF, la conversion et les listes.
import type { CotationLigne, CotationParams } from './types'

export const SIMULATION_SIZES = [2, 4, 6, 10, 15, 20, 30, 40]
/** Parité fixe du franc CFA : convertit les lignes en euros sans taux saisi. */
export const TAUX_EUR = 655.957

export type CalculPax = {
  pax_payants: number
  enfants: number
  individuelles: number
  gratuites: number
  voyageurs: number
  payants: number
  cout_complet: number
  lignes_total: number
  /** Gain visé, avant arrondi du prix */
  marge: number
  commission: number
  /** Prix d'un adulte en chambre partagée */
  prix_par_pax: number
  prix_enfant: number
  /** Prix d'un adulte en chambre individuelle */
  prix_individuelle: number
  supplement_individuelle: number
  prix_total: number
  prix_par_pax_eur: number
  /** Gain réel, une fois le prix arrondi ou imposé */
  benefice: number
  /** Montant de chaque ligne saisie pour tout le voyage ; null si elle est d'une autre formule */
  montants: (number | null)[]
}

export type CalculFormule = CalculPax & { cle: string | null; nom: string | null; simulation: CalculPax[] }
export type Calcul = CalculFormule & { formule: string | null; formules: CalculFormule[] }

type LigneXof = { type: CotationLigne['type']; capacite: number; montant: number; enfant: number | null; individuelle: number | null; formule: string | null }

const r2 = (n: number) => Math.round(n * 100) / 100
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const opt = (v: unknown) => (v === null || v === undefined || v === '' ? null : num(v))
/** Arrondi « à la PHP » (moitié vers le haut, aussi pour les négatifs) */
const rond = (n: number) => Math.sign(n) * Math.round(Math.abs(n))

/** Ligne saisie → coûts en XOF, quantité comprise. */
export function ligneXof(l: CotationLigne, taux: number): LigneXof {
  const k = l.devise === 'EUR' ? taux : 1
  const q = num(l.quantite ?? 1)
  const enf = opt(l.cout_enfant)
  const ind = opt(l.cout_individuelle)
  return {
    type: ['variable', 'chambre', 'vehicule', 'fixe'].includes(l.type) ? l.type : 'variable',
    capacite: Math.max(0, Math.floor(num(l.capacite))),
    montant: num(l.cout_unitaire) * k * q,
    enfant: enf === null ? null : enf * k * q,
    individuelle: ind === null ? null : ind * k * q,
    formule: l.formule ? String(l.formule) : null,
  }
}

const vehicules = (l: LigneXof, voyageurs: number) => (l.capacite > 0 ? Math.max(1, Math.ceil(voyageurs / l.capacite)) : 1)

function montantLigne(l: LigneXof, a: number, e: number, i: number, g: number): number {
  const partagent = a - i + g
  const m = l.montant
  const part = m / Math.max(1, l.capacite || 2)
  switch (l.type) {
    case 'chambre': return part * partagent + (l.individuelle ?? m) * i + (l.enfant ?? part) * e
    case 'vehicule': return m * vehicules(l, a + e + g)
    case 'fixe': return m
    default: return m * partagent + (l.individuelle ?? m) * i + (l.enfant ?? m) * e
  }
}

function forPax(p: CotationParams, lignes: (LigneXof | null)[], a: number, e: number, i: number, g: number, impose: number | null): CalculPax {
  const tauxAffiche = p.taux_eur === undefined || p.taux_eur === null ? TAUX_EUR : num(p.taux_eur)
  const commPct = num(p.commission_pct)
  const arrondi = Math.max(0, Math.floor(num(p.arrondi)))
  const voyageurs = a + e + g
  const payants = a + e

  let pa = 0, pe = 0, ps = 0, partageLignes = 0
  const montants = lignes.map((l) => {
    if (!l) return null
    const m = l.montant
    if (l.type === 'chambre') {
      const part = m / Math.max(1, l.capacite || 2)
      pa += part; pe += l.enfant ?? part; ps += (l.individuelle ?? m) - part
    } else if (l.type === 'vehicule') {
      partageLignes += m * vehicules(l, voyageurs)
    } else if (l.type === 'fixe') {
      partageLignes += m
    } else {
      pa += m; pe += l.enfant ?? m; ps += (l.individuelle ?? m) - m
    }
    return r2(montantLigne(l, a, e, i, g))
  })

  const coutPersonnes = a * pa + e * pe + i * ps + g * pa
  const coutComplet = coutPersonnes + partageLignes + num(p.frais_dossier) + num(p.imprevus)
  const part = (partageLignes + num(p.frais_dossier) + num(p.imprevus) + g * pa) / payants

  const cout = { adulte: pa + part, individuelle: pa + ps + part, enfant: pe + part }
  const nombre = { adulte: a - i, individuelle: i, enfant: e }
  const prix = { adulte: 0, individuelle: 0, enfant: 0 }
  let margeVisee = 0
  for (const k of ['adulte', 'individuelle', 'enfant'] as const) {
    const gain = p.gain_mode === 'personne' ? num(p.gain_montant)
      : p.gain_mode === 'groupe' ? num(p.gain_montant) / payants
        : (cout[k] * num(p.marge_pct)) / 100
    margeVisee += nombre[k] * gain
    const brut = Math.round((cout[k] + gain) * (1 + commPct / 100) * 1e6) / 1e6
    prix[k] = arrondi > 0 ? Math.ceil(brut / arrondi) * arrondi : rond(brut)
  }
  if (impose !== null) prix.adulte = impose

  const prixTotal = nombre.adulte * prix.adulte + nombre.individuelle * prix.individuelle + nombre.enfant * prix.enfant
  const commission = impose !== null ? (prixTotal * commPct) / (100 + commPct) : ((coutComplet + margeVisee) * commPct) / 100
  const benefice = prixTotal - coutComplet - commission

  return {
    pax_payants: a, enfants: e, individuelles: i, gratuites: g, voyageurs, payants,
    cout_complet: r2(coutComplet),
    lignes_total: r2(coutPersonnes + partageLignes),
    marge: r2(impose !== null ? benefice : margeVisee),
    commission: r2(commission),
    prix_par_pax: prix.adulte,
    prix_enfant: prix.enfant,
    prix_individuelle: prix.individuelle,
    supplement_individuelle: prix.individuelle - prix.adulte,
    prix_total: r2(prixTotal),
    prix_par_pax_eur: tauxAffiche > 0 ? r2(prix.adulte / tauxAffiche) : 0,
    benefice: r2(benefice),
    montants,
  }
}

/** Formules : deux ou plus, sinon une seule, avec le prix imposé de la cotation. */
function formulesDe(p: CotationParams): { cle: string | null; nom: string | null; impose: number | null }[] {
  const liste = (p.formules ?? []).filter((f) => f && f.cle)
  if (liste.length >= 2) return liste.map((f) => ({ cle: f.cle, nom: f.nom ?? '', impose: opt(f.prix_impose) }))
  return [{ cle: null, nom: null, impose: opt(p.prix_impose) }]
}

export function computeCotation(p: CotationParams, lignes: CotationLigne[]): Calcul {
  const a = Math.max(1, Math.floor(num(p.pax_payants) || 1))
  const e = Math.max(0, Math.floor(num(p.enfants)))
  const g = Math.max(0, Math.floor(num(p.gratuites)))
  const i = Math.min(a, Math.max(0, Math.floor(num(p.individuelles))))
  const taux = num(p.taux_eur) > 0 ? num(p.taux_eur) : TAUX_EUR

  const xof = lignes.map((l) => ligneXof(l, taux))
  const formules = formulesDe(p)
  const plusieurs = formules.length > 1
  const sizes = Array.from(new Set([...SIMULATION_SIZES, a])).sort((x, y) => x - y)

  const resultats: CalculFormule[] = formules.map((f) => {
    const siennes = xof.map((l) => (!plusieurs || l.formule === null || l.formule === f.cle ? l : null))
    return {
      cle: f.cle, nom: f.nom,
      ...forPax(p, siennes, a, e, i, g, f.impose),
      simulation: sizes.map((n) => forPax(p, siennes, n, e, Math.min(i, n), g, f.impose)),
    }
  })
  const choisie = resultats.find((r) => r.cle !== null && r.cle === p.formule_choisie) ?? resultats[0]
  return { ...choisie, formule: choisie.cle, formules: plusieurs ? resultats : [] }
}
