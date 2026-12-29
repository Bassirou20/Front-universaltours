// Les résumés d'une réservation dans la liste et sur la fiche.
import { describe, expect, it } from 'vitest'
import { estAnnulee, resumePrestation, typeDe, unTarifParPassager } from './reservationShared'

describe('resumePrestation', () => {
  it('billet : trajet et compagnie', () => {
    expect(resumePrestation({ flight_details: { ville_depart: 'Dakar', ville_arrivee: 'Paris', compagnie: 'Air Sénégal' } })).toBe('Dakar – Paris, Air Sénégal')
  })
  it('billet sans trajet : rien plutôt qu’une flèche vide', () => {
    expect(resumePrestation({ flight_details: { ville_depart: null, ville_arrivee: null } })).toBe('')
  })
  it('hôtel : établissement, dates et nuits', () => {
    const t = resumePrestation({ hotel_details: { etablissement: 'Terrou-Bi', date_arrivee: '2026-01-10', date_depart: '2026-01-13', nb_nuits: 3 } })
    expect(t.startsWith('Terrou-Bi, ')).toBe(true)
    expect(t.endsWith('3 nuits')).toBe(true)
  })
  it('assurance : son libellé', () => {
    expect(resumePrestation({ assurance_details: { libelle: 'Schengen' } })).toBe('Schengen')
  })
})

describe('typeDe et estAnnulee', () => {
  it('un type inconnu reste lisible', () => {
    expect(typeDe('inconnu').label).toBe('Réservation')
    expect(typeDe('billet_avion').label).toBe("Billet d'avion")
  })
  it('« annulee » et « annulée » sont toutes deux annulées', () => {
    expect(estAnnulee('annulee')).toBe(true)
    expect(estAnnulee('annulée')).toBe(true)
    expect(estAnnulee('confirmee')).toBe(false)
  })
})

describe('unTarifParPassager', () => {
  const p = (prix_achat: string | null, frais = '0.00') => ({ role: 'passenger', nom: 'X', prix_achat, frais })
  const billet = (participants: unknown[], montant_total: string, montant_tva = '0.00') => ({ type: 'billet_avion', participants, montant_total, montant_tva })
  it('oui quand la somme des tarifs est le prix de la vente, TVA à part', () => {
    expect(unTarifParPassager(billet([p('300000.00', '15000.00'), p('0.00')], '315000.00'))).toBe(true)
    expect(unTarifParPassager(billet([p('300000.00', '15000.00'), p('100000.00')], '417700.00', '2700.00'))).toBe(true)
  })
  it('non sans tarif, avec un tarif manquant, seul, ou si le prix de la vente a changé', () => {
    expect(unTarifParPassager(billet([p(null), p(null)], '315000.00'))).toBe(false)
    expect(unTarifParPassager(billet([p('300000.00'), p(null)], '300000.00'))).toBe(false)
    expect(unTarifParPassager(billet([p('300000.00')], '300000.00'))).toBe(false)
    expect(unTarifParPassager(billet([p('300000.00'), p('100000.00')], '450000.00'))).toBe(false)
  })
})
