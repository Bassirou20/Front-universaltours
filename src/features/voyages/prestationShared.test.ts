import { describe, expect, it } from 'vitest'
import { actives, joursOption, parFournisseur, type Prestation } from './prestationShared'

const p = (o: Partial<Prestation>) => ({ id: 1, statut: 'a_reserver', fournisseur_nom: null, option_jusqu_au: null, inscription: null, ...o }) as Prestation

describe('prestations d’un départ', () => {
  it('les regroupe par fournisseur, sans fournisseur en premier', () => {
    const g = parFournisseur([p({ id: 1, fournisseur_nom: 'Transair' }), p({ id: 2 }), p({ id: 3, fournisseur_nom: 'transair ' }), p({ id: 4, fournisseur_nom: 'Écolodge' })])
    expect(g.map((x) => [x.nom, x.prestations.map((y) => y.id)])).toEqual([[null, [2]], ['Écolodge', [4]], ['Transair', [1, 3]]])
  })
  it('ne compte pas celles d’une inscription annulée', () => {
    const ins = (statut: string) => ({ id: 9, reference: 'X', statut, client: null })
    expect(actives([p({ id: 1 }), p({ id: 2, inscription: ins('annulee') }), p({ id: 3, inscription: ins('inscrit') })]).map((x) => x.id)).toEqual([1, 3])
  })
  it('compte les jours avant la fin d’une option', () => {
    expect(joursOption(p({ statut: 'option', option_jusqu_au: '2026-12-21' }), '2026-12-18')).toBe(3)
    expect(joursOption(p({ statut: 'option', option_jusqu_au: '2026-12-17' }), '2026-12-18')).toBe(-1)
    expect(joursOption(p({ statut: 'reservee', option_jusqu_au: '2026-12-17' }), '2026-12-18')).toBeNull()
  })
})
