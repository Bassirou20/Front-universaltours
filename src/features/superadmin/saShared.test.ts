// Le journal d'activité en français lisible, et le nom affiché des moyens de paiement.
import { describe, expect, it } from 'vitest'
import { descriptionLisible } from './saShared'
import { MODES_SANS_AVOIR, modeLabel } from '../voyages/voyageShared'

describe('descriptionLisible', () => {
  it('traduit le nom de la fiche et accorde au féminin', () => {
    expect(descriptionLisible('DemandeVisa #708 supprimé (VAG-VIS-261201-002)')).toBe('Demande de visa supprimée, VAG-VIS-261201-002')
    expect(descriptionLisible('Client #4109 créé (Démo Import Visa)')).toBe('Client créé, Démo Import Visa')
    expect(descriptionLisible('Paiement #12 créé')).toBe('Paiement créé')
  })
  it('laisse les autres textes tels quels', () => {
    expect(descriptionLisible('Connexion réussie')).toBe('Connexion réussie')
    expect(descriptionLisible('Inconnu #3 créé')).toBe('Inconnu #3 créé')
  })
})

describe('modes de paiement', () => {
  it('affiche free_money sous le nom Mixx by Yas', () => {
    expect(modeLabel('free_money')).toBe('Mixx by Yas')
    expect(modeLabel('wave')).toBe('Wave')
  })
  it("ne propose pas l'avoir pour un remboursement", () => {
    expect(MODES_SANS_AVOIR.some((m) => m.value === 'avoir')).toBe(false)
    expect(MODES_SANS_AVOIR.every((m) => m.logo)).toBe(true)
  })
})
