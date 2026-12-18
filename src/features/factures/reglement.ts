// src/features/factures/reglement.ts
// Un versement réglé en plusieurs modes : une ligne par mode (avoir, espèces, Wave…).
// On saisit ce qu'on connaît, le reste se met tout seul sur une ligne pas encore touchée.

export type LigneMode = {
  cle: number
  mode: string
  montant: number | null
  /** null : champ replié */
  reference: string | null
  /** Virement ou chèque pas encore arrivé */
  attente: boolean
  /** Montant saisi (ou avoir pris en entier) : il ne bouge plus tout seul */
  fixe: boolean
}

/** Ordre dans lequel un nouveau mode est proposé. */
const ORDRE = ['especes', 'wave', 'orange_money', 'carte', 'virement', 'cheque', 'free_money']
/** Deux chèques ou deux cartes pour un même versement, cela arrive. */
const REPETABLES = ['cheque', 'carte']

let compteur = 0
const ligne = (mode: string, montant: number | null, fixe = false): LigneMode =>
  ({ cle: ++compteur, mode, montant: montant && montant > 0 ? montant : null, reference: null, attente: false, fixe })

export const totalModes = (l: LigneMode[]) => l.reduce((s, x) => s + (x.montant ?? 0), 0)

/** Modes encore proposables sur une ligne : jamais deux fois le même, sauf chèque et carte. */
export const modeLibre = (l: LigneMode[], cle: number, mode: string) =>
  REPETABLES.includes(mode) || !l.some((x) => x.cle !== cle && x.mode === mode)

const suivant = (l: LigneMode[]) => ORDRE.find((m) => !l.some((x) => x.mode === m)) ?? 'cheque'

/** La dernière ligne pas encore fixée prend ce qui manque pour arriver à l'objectif. */
function equilibrer(l: LigneMode[], objectif: number, saufCle?: number): LigneMode[] {
  const i = l.reduce((trouve, x, k) => (!x.fixe && x.cle !== saufCle ? k : trouve), -1)
  if (i < 0) return l
  const manque = objectif - totalModes(l.filter((_, k) => k !== i))
  return l.map((x, k) => (k === i ? { ...x, montant: manque > 0 ? manque : null } : x))
}

/** Départ : l'avoir du client d'abord s'il en a, puis le mode choisi, puis un autre. */
export function ventiler(objectif: number, mode: string, avoir: number): LigneMode[] {
  const l: LigneMode[] = []
  if (avoir > 0) l.push(ligne('avoir', Math.min(avoir, objectif), true))
  if (mode !== 'avoir') l.push(ligne(mode, objectif - totalModes(l)))
  while (l.length < 2) l.push(ligne(suivant(l), objectif - totalModes(l)))
  return l
}

export const ajouterMode = (l: LigneMode[], objectif: number) => [...l, ligne(suivant(l), objectif - totalModes(l))]

export const retirerMode = (l: LigneMode[], cle: number, objectif: number) => equilibrer(l.filter((x) => x.cle !== cle), objectif)

/** Corrige une ligne ; le montant des lignes pas encore fixées suit. */
export function modifierMode(l: LigneMode[], cle: number, champs: Partial<Omit<LigneMode, 'cle'>>, objectif: number, avoir: number): LigneMode[] {
  const suite = l.map((x) => {
    if (x.cle !== cle) return x
    const n = { ...x, ...champs }
    if ('montant' in champs) n.fixe = true
    if (champs.mode === 'avoir') return { ...n, montant: Math.min(n.montant ?? objectif, avoir), fixe: true, reference: null, attente: false }
    if (champs.mode && !peutAttendre(champs.mode)) n.attente = false
    return n
  })
  return 'montant' in champs || champs.mode === 'avoir' ? equilibrer(suite, objectif, cle) : suite
}

/** Seuls un virement ou un chèque peuvent être notés avant d'arriver. */
export const peutAttendre = (mode: string) => mode === 'virement' || mode === 'cheque'

/** Ce qui empêche d'enregistrer, ou null. Une ligne sans montant est simplement ignorée. */
export function erreurModes(l: LigneMode[], max: number, avoir: number, money: (n: number) => string): string | null {
  const a = l.filter((x) => x.mode === 'avoir').reduce((s, x) => s + (x.montant ?? 0), 0)
  if (a > avoir + 0.5) return `L'avoir disponible est de ${money(avoir)}.`
  if (totalModes(l) > max + 0.5) return `Le total dépasse de ${money(totalModes(l) - max)} le montant à payer.`
  return null
}

/** Corps envoyé au serveur : les lignes qui ont un montant. */
export const corpsModes = (l: LigneMode[]) => l.filter((x) => (x.montant ?? 0) > 0).map((x) => ({
  mode_paiement: x.mode, montant: x.montant!,
  ...(x.reference?.trim() ? { reference: x.reference.trim() } : {}),
  ...(x.attente ? { statut: 'en_attente' as const } : {}),
}))
