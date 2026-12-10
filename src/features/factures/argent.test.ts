// Ce que la liste et la fiche affichent comme « payé » et « reste à payer ».
import { describe, expect, it } from 'vitest'
import { factureActive, mouvements, payeDe, resumePaiement } from './argent'

const resa = (statut: string, factures: any[], montant_total = 100000) => ({ statut, montant_total, factures })

describe('payeDe', () => {
  it('compte seulement l’argent reçu, remboursements déduits', () => {
    expect(payeDe({ id: 1, paiements: [
      { montant: 50000, statut: 'recu' }, { montant: 20000, statut: 'en_attente' }, { montant: 10000, statut: 'annule' }, { montant: -5000, statut: 'recu' },
    ] })).toBe(45000)
  })
})

describe('factureActive', () => {
  it('ignore les factures annulées et préfère celle du dossier à la pénalité', () => {
    const r = resa('confirmee', [
      { id: 1, statut: 'annule', nature: 'dossier', montant_total: 100000 },
      { id: 2, statut: 'emis', nature: 'penalite', montant_total: 10000 },
      { id: 3, statut: 'emis', nature: 'dossier', montant_total: 100000 },
    ])
    expect(factureActive(r)?.id).toBe(3)
  })
})

describe('resumePaiement', () => {
  it('donne le reste et le pourcentage', () => {
    const s = resumePaiement(resa('confirmee', [{ id: 1, statut: 'emis', montant_total: 100000, paiements: [{ montant: 25000, statut: 'recu' }] }]))
    expect(s).toMatchObject({ total: 100000, paid: 25000, remaining: 75000, percent: 25, label: 'Partiel', tone: 'amber' })
  })
  it('un devis avec facture en brouillon ne doit rien', () => {
    const s = resumePaiement(resa('en_attente', [{ id: 1, statut: 'brouillon', montant_total: 100000, paiements: [] }]))
    expect(s.facture).toBeNull()
    expect(s.label).toBe('Devis')
  })
  it('une réservation annulée sans facture ne doit rien', () => {
    expect(resumePaiement(resa('annulee', [])).total).toBe(0)
  })
  it('soldé à 50 centimes près', () => {
    const s = resumePaiement(resa('confirmee', [{ id: 1, statut: 'emis', montant_total: 100000, paiements: [{ montant: 99999.6, statut: 'recu' }] }]))
    expect(s.label).toBe('Payé')
  })
})

describe('mouvements', () => {
  it('rassemble les paiements de toutes les factures, du plus récent au plus ancien', () => {
    const r = resa('annulee', [
      { id: 1, paiements: [{ id: 10, montant: 50000, date_paiement: '2026-01-05' }] },
      { id: 2, paiements: [{ id: 11, montant: -40000, date_paiement: '2026-02-01' }] },
    ])
    expect(mouvements(r).map((p) => p.id)).toEqual([11, 10])
  })
})
