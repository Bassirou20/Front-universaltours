import { describe, expect, it } from 'vitest'
import { deMois, finDuMois, listeMois, nomMois } from './comptaShared'
import { resteAgence } from './PrixAchat'

describe('mois de la comptabilité', () => {
  it('accorde « de » avec le mois', () => {
    expect(nomMois('2026-10')).toBe('octobre 2026')
    expect(deMois('2026-10')).toBe("d'octobre 2026")
    expect(deMois('2026-08')).toBe("d'août 2026")
    expect(deMois('2026-11')).toBe('de novembre 2026')
  })
  it('donne le dernier jour, même en février bissextile', () => {
    expect(finDuMois('2026-02')).toBe('2026-02-28')
    expect(finDuMois('2028-02')).toBe('2028-02-29')
    expect(finDuMois('2026-12')).toBe('2026-12-31')
  })
  it('résume une suite de mois', () => {
    expect(listeMois(['2026-03', '2026-04', '2026-05'])).toBe('mars à mai 2026')
    expect(listeMois(['2026-03'])).toBe('mars 2026')
  })
})

describe("ce qui reste à l'agence", () => {
  it('retire la TVA des frais', () => {
    const { reste, tva } = resteAgence(433600, 410000, 18)
    expect(Math.round(reste)).toBe(20000)
    expect(Math.round(tva)).toBe(3600)
  })
  it('sans TVA, tout le reste est à l\'agence', () => {
    expect(resteAgence(490000, 465000, 0)).toEqual({ reste: 25000, tva: 0 })
  })
})
