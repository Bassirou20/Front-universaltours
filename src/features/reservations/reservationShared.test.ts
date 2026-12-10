// Les résumés d'une réservation dans la liste et sur la fiche.
import { describe, expect, it } from 'vitest'
import { estAnnulee, resumePrestation, typeDe } from './reservationShared'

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
