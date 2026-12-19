import { describe, expect, it } from 'vitest'
import { filtrerFournisseurs } from './rechercheFournisseur'

const HOTELS = [
  { nom: 'Auberge Fictive', note: 'Saly. Contact : Exemple' },
  { nom: 'Hôtel Fictif', note: 'Kédougou' },
  { nom: 'Les Lauriers Fictifs', note: 'Saly' },
  { nom: 'Résidence Test Saly', note: 'Saly' },
  { nom: 'Sans note', note: null },
]
const noms = (saisie: string) => filtrerFournisseurs(HOTELS, saisie).map((f) => f.nom)

describe('filtrerFournisseurs', () => {
  it('cherche par ville, le nom qui répond passe devant', () => {
    expect(noms('saly')).toEqual(['Résidence Test Saly', 'Auberge Fictive', 'Les Lauriers Fictifs'])
  })
  it('ignore les accents et la casse', () => {
    expect(noms('KEDOUGOU')).toEqual(['Hôtel Fictif'])
    expect(noms('hotel')).toEqual(['Hôtel Fictif'])
  })
  it('demande tous les mots, dans le nom ou la note', () => {
    expect(noms('auberge saly')).toEqual(['Auberge Fictive'])
    expect(noms('auberge dakar')).toEqual([])
  })
  it('sans saisie, montre tout', () => {
    expect(noms('  ')).toHaveLength(5)
  })
})
