// Mêmes cas que tests/Feature/CotationTest.php et CotationAvanceeTest.php (API) :
// l'écran affiche le prix que le serveur enregistre.
import { describe, expect, it } from 'vitest'
import { computeCotation } from './calcul'
import type { CotationLigne, CotationParams } from './types'

const base = (o: Partial<CotationParams> = {}): CotationParams => ({
  pax_payants: 10, enfants: 0, individuelles: 0, gratuites: 0, gain_mode: 'pct', marge_pct: 0, gain_montant: 0, prix_impose: null,
  commission_pct: 0, frais_dossier: 0, imprevus: 0, arrondi: 0, taux_eur: 655.957, formules: null, ...o,
})
const l = (o: Partial<CotationLigne>): CotationLigne => ({ prestation: 'x', quantite: 1, cout_unitaire: 0, type: 'variable', ...o })

describe('calcul de cotation', () => {
  it("reprend l'exemple Excel d'Universal Tours", () => {
    const fixes = [430000, 80000, 120000, 391840].map((c) => l({ cout_unitaire: c, type: 'fixe' }))
    const variables = [163000, 79170, 62000, 120000, 30000, 8000, 9000, 38000, 10000].map((c) => l({ cout_unitaire: c }))
    const c = computeCotation(base({ pax_payants: 11, marge_pct: 18, frais_dossier: 75000, imprevus: 50000, arrondi: 5000 }), [...fixes, ...variables])
    expect(c.cout_complet).toBe(6857710)
    expect(c.prix_par_pax).toBe(740000)
    expect(c.prix_total).toBe(8140000)
  })

  it('compte les nuits, les chambres, les véhicules et les euros', () => {
    const c = computeCotation(base(), [
      l({ type: 'chambre', capacite: 2, cout_unitaire: 60000, quantite: 3, unite: 'nuit' }),
      l({ type: 'vehicule', capacite: 4, cout_unitaire: 50000, quantite: 2, unite: 'jour' }),
      l({ type: 'fixe', cout_unitaire: 40000, quantite: 2, unite: 'jour' }),
      l({ cout_unitaire: 10, devise: 'EUR' }),
    ])
    expect(c.cout_complet).toBe(1345595.7)
    expect(c.prix_par_pax).toBe(134560)
    expect(c.montants).toEqual([900000, 300000, 80000, 65595.7])
    const sim = Object.fromEntries(c.simulation.map((s) => [s.pax_payants, s.prix_par_pax]))
    expect(sim[2]).toBe(186560)
    expect(sim[40]).toBe(123560)
  })

  it('donne un prix aux enfants et aux chambres individuelles', () => {
    const c = computeCotation(base({ pax_payants: 4, individuelles: 1, enfants: 2, marge_pct: 10 }), [
      l({ type: 'chambre', capacite: 2, cout_unitaire: 50000, quantite: 2, cout_individuelle: 80000, cout_enfant: 10000 }),
      l({ cout_unitaire: 20000, cout_enfant: 10000 }),
      l({ type: 'fixe', cout_unitaire: 120000 }),
    ])
    expect(c.cout_complet).toBe(570000)
    expect(c.prix_par_pax).toBe(99000)
    expect(c.prix_individuelle).toBe(220000)
    expect(c.supplement_individuelle).toBe(121000)
    expect(c.prix_enfant).toBe(55000)
    expect(c.prix_total).toBe(627000)
    expect(c.benefice).toBe(57000)
    expect(c.montants).toEqual([350000, 100000, 120000])
  })

  it("compte un hôtel en chambre single : chacun paie sa chambre, sans supplément à part", () => {
    const c = computeCotation(base({ pax_payants: 3, individuelles: 1 }), [
      l({ type: 'chambre', capacite: 1, cout_unitaire: 40000, quantite: 2, unite: 'nuit' }),
      l({ cout_unitaire: 20000 }),
    ])
    expect(c.montants).toEqual([240000, 60000])
    expect(c.cout_complet).toBe(300000)
    expect(c.prix_par_pax).toBe(100000)
    expect(c.prix_individuelle).toBe(100000)
    expect(c.supplement_individuelle).toBe(0)
    expect(c.prix_total).toBe(300000)
  })

  it('calcule chaque formule avec ses lignes et son prix', () => {
    const c = computeCotation(base({ pax_payants: 2, formules: [{ cle: 'a', nom: 'Confort', prix_impose: null }, { cle: 'b', nom: 'Prestige', prix_impose: 150000 }] }), [
      l({ cout_unitaire: 20000 }), l({ cout_unitaire: 30000, formule: 'a' }), l({ cout_unitaire: 60000, formule: 'b' }),
    ])
    expect(c.formules.map((f) => f.prix_total)).toEqual([100000, 300000])
    expect(c.formules[1].benefice).toBe(140000)
    expect(c.formules[0].montants).toEqual([40000, 60000, null])
    expect(c.prix_total).toBe(100000)
    expect(computeCotation(base({ pax_payants: 2, formule_choisie: 'b', formules: c.formules.map((f) => ({ cle: f.cle!, nom: f.nom!, prix_impose: f.cle === 'b' ? 150000 : null })) }), [
      l({ cout_unitaire: 20000 }), l({ cout_unitaire: 30000, formule: 'a' }), l({ cout_unitaire: 60000, formule: 'b' }),
    ]).prix_total).toBe(300000)
  })

  it('garde le prix imposé et la commission comprise', () => {
    const lignes = [l({ cout_unitaire: 50000 }), l({ cout_unitaire: 200000, type: 'fixe' })]
    const c = computeCotation(base({ prix_impose: 88000, commission_pct: 10 }), lignes)
    expect(c.commission).toBe(80000)
    expect(c.benefice).toBe(100000)
    expect(computeCotation(base({ gain_mode: 'personne', gain_montant: 15000 }), lignes).prix_par_pax).toBe(85000)
    expect(computeCotation(base({ gain_mode: 'groupe', gain_montant: 100000 }), lignes).prix_par_pax).toBe(80000)
  })
})
