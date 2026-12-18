import { describe, expect, it } from 'vitest'
import { ajouterMode, corpsModes, erreurModes, modeLibre, modifierMode, retirerMode, totalModes, ventiler, type LigneMode } from './reglement'

const vue = (l: LigneMode[]) => l.map((x) => [x.mode, x.montant])
const money = (n: number) => `${n} XOF`

describe('ventiler', () => {
  it("prend l'avoir du client d'abord, puis le mode choisi", () => {
    expect(vue(ventiler(1_000_000, 'especes', 300_000))).toEqual([['avoir', 300_000], ['especes', 700_000]])
    expect(vue(ventiler(1_000_000, 'avoir', 300_000))).toEqual([['avoir', 300_000], ['especes', 700_000]])
  })
  it('sans avoir, propose un deuxième mode à remplir', () => {
    expect(vue(ventiler(100_000, 'wave', 0))).toEqual([['wave', 100_000], ['especes', null]])
  })
})

describe('répartir 1 000 000 entre avoir, espèces, Wave et carte', () => {
  it('le reste suit tout seul, sans jamais toucher ce qui a été saisi', () => {
    let l = ventiler(1_000_000, 'especes', 300_000)
    l = ajouterMode(l, 1_000_000)
    expect(vue(l)).toEqual([['avoir', 300_000], ['especes', 700_000], ['wave', null]])
    l = modifierMode(l, l[1].cle, { montant: 250_000 }, 1_000_000, 300_000)
    expect(vue(l)).toEqual([['avoir', 300_000], ['especes', 250_000], ['wave', 450_000]])
    l = ajouterMode(l, 1_000_000)
    l = modifierMode(l, l[2].cle, { montant: 150_000 }, 1_000_000, 300_000)
    expect(vue(l)[3]).toEqual(['orange_money', 300_000])
    expect(totalModes(l)).toBe(1_000_000)
    // Un mode retiré : ce qu'il payait revient sur la ligne encore libre
    l = retirerMode(l, l[2].cle, 1_000_000)
    expect(vue(l)).toEqual([['avoir', 300_000], ['especes', 250_000], ['orange_money', 450_000]])
  })
  it('le client peut aussi ne payer qu\'une partie', () => {
    let l = ventiler(1_000_000, 'especes', 0)
    l = modifierMode(l, l[0].cle, { montant: 200_000 }, 1_000_000, 0)
    l = modifierMode(l, l[1].cle, { montant: 100_000 }, 1_000_000, 0)
    expect(totalModes(l)).toBe(300_000)
    expect(erreurModes(l, 1_000_000, 0, money)).toBeNull()
  })
})

describe('contrôles', () => {
  it("refuse plus que l'avoir ou que le reste à payer", () => {
    let l = ventiler(500_000, 'especes', 300_000)
    l = modifierMode(l, l[0].cle, { montant: 400_000 }, 500_000, 300_000)
    expect(erreurModes(l, 500_000, 300_000, money)).toBe("L'avoir disponible est de 300000 XOF.")
    let m = ventiler(500_000, 'especes', 0)
    m = modifierMode(modifierMode(m, m[0].cle, { montant: 400_000 }, 500_000, 0), m[1].cle, { montant: 200_000 }, 500_000, 0)
    expect(erreurModes(m, 500_000, 0, money)).toBe('Le total dépasse de 100000 XOF le montant à payer.')
  })
  it("passer une ligne sur l'avoir la limite à ce qu'il contient", () => {
    let l = ventiler(500_000, 'especes', 0)
    l = modifierMode(l, l[1].cle, { mode: 'avoir' }, 500_000, 80_000)
    expect(vue(l)).toEqual([['especes', 420_000], ['avoir', 80_000]])
  })
  it('un même mode ne revient pas deux fois, sauf chèque et carte', () => {
    const l = ventiler(500_000, 'especes', 0)
    expect(modeLibre(l, l[1].cle, 'especes')).toBe(false)
    expect(modeLibre(l, l[0].cle, 'especes')).toBe(true)
    const c = [{ ...l[0], mode: 'cheque' }, l[1]]
    expect(modeLibre(c, l[1].cle, 'cheque')).toBe(true)
  })
})

describe('corpsModes', () => {
  it('envoie seulement les lignes remplies, avec référence et attente', () => {
    let l = ajouterMode(ventiler(500_000, 'cheque', 0), 500_000)
    l = modifierMode(l, l[0].cle, { reference: ' CHQ-12 ', attente: true }, 500_000, 0)
    expect(corpsModes(l)).toEqual([{ mode_paiement: 'cheque', montant: 500_000, reference: 'CHQ-12', statut: 'en_attente' }])
    // Changé en espèces : il n'est plus « en attente »
    l = modifierMode(l, l[0].cle, { mode: 'carte' }, 500_000, 0)
    expect(corpsModes(l)[0]).not.toHaveProperty('statut')
  })
})
