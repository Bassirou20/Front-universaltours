// src/features/cotations/texte.ts
// Petites phrases d'une cotation, les mêmes à l'écran, sur WhatsApp et dans le PDF.
import { money } from '../../lib/helpers'
import { POUR, UNITES, pourDe, type CotationLigne, type Unite } from './types'

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

/** « nuit » / « nuits » ; sans unité : « fois ». */
export function uniteTexte(unite: Unite | '' | null | undefined, n: number): string {
  const u = UNITES.find((x) => x.value === (unite ?? '')) ?? UNITES[0]
  return n > 1 ? u.plusieurs : u.un
}

/** « 60 000 XOF par chambre double, par nuit » */
export function libellePrix(l: Pick<CotationLigne, 'cout_unitaire' | 'devise' | 'type' | 'capacite' | 'unite'>): string {
  const prix = money(Number(l.cout_unitaire) || 0, l.devise === 'EUR' ? 'EUR' : 'XOF')
  const pour = (POUR.find((p) => p.value === pourDe(l))?.label ?? '').toLowerCase()
  return [`${prix} ${pour}`.trim(), l.unite ? `par ${uniteTexte(l.unite, 1)}` : null].filter(Boolean).join(', ')
}

/** Jours et nuits entre deux dates (AAAA-MM-JJ), ou null. */
export function duree(debut?: string | null, fin?: string | null): { jours: number; nuits: number } | null {
  if (!debut || !fin || fin < debut) return null
  const nuits = Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / 86_400_000)
  return { jours: nuits + 1, nuits }
}

export const dureeTexte = (d: { jours: number; nuits: number } | null) => (d ? `${pluriel(d.jours, 'jour', 'jours')}, ${pluriel(d.nuits, 'nuit', 'nuits')}` : '')

/** « lun. 12 janv. » : jour i du voyage (0 = départ). */
export function dateDuJour(debut: string | null | undefined, i: number): string {
  if (!debut) return ''
  const d = new Date(`${debut}T00:00:00`)
  d.setDate(d.getDate() + i)
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * « 6 adultes dont 1 en chambre individuelle, 2 enfants », pour le client : les gratuités
 * comptent comme des adultes (il ne voit pas qui voyage sans payer).
 */
export function voyageursTexte(c: { pax_payants: number; enfants: number; individuelles: number; gratuites: number; voyageurs: number }): string {
  if (!c.enfants && !c.individuelles) return pluriel(c.voyageurs, 'voyageur', 'voyageurs')
  return pluriel(c.pax_payants + c.gratuites, 'adulte', 'adultes')
    + (c.individuelles ? ` dont ${c.individuelles} en chambre individuelle` : '')
    + (c.enfants ? `, ${pluriel(c.enfants, 'enfant', 'enfants')}` : '')
}
