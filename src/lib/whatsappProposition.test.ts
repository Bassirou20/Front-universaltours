import { describe, expect, it } from 'vitest'
import { templates } from './whatsapp'

const base = { client: { prenom: 'Fatou', nom: 'Sarr' }, agencyName: 'Universal Tours', agencyPhone: '33 800 00 00' }
const lien = 'https://exemple.test/proposition/abc'

describe('message qui accompagne une proposition', () => {
  it('donne le prix total et le lien', () => {
    const m = templates.proposition({ ...base, proposition: { titre: 'Circuit Saloum', quand: 'du 12/01/2027 au 15/01/2027', voyageurs: '6 voyageurs', prix: [{ nom: null, total: 1200000 }], valable: '2026-12-31', lien } } as any)
    expect(m).toContain('Circuit Saloum')
    expect(m).toContain('pour 6 voyageurs')
    expect(m).toMatch(/Prix total\* : 1.200.000/)
    expect(m).toContain(lien)
    expect(m).not.toMatch(/undefined|null|par personne|TTC|TVA/)
  })

  it('liste les formules sans donner de prix unique', () => {
    const m = templates.proposition({ ...base, proposition: { titre: 'Saloum', prix: [{ nom: 'Confort', total: 900000 }, { nom: 'Prestige', total: 1400000 }], lien } } as any)
    expect(m).toMatch(/- Confort : 900.000/)
    expect(m).toMatch(/- Prestige : 1.400.000/)
  })

  it('reste lisible quand presque rien n’est rempli', () => {
    const m = templates.proposition({ ...base, proposition: { prix: [{ nom: null, total: 50000 }] } } as any)
    expect(m).not.toMatch(/undefined|null|\n\n\n/)
  })

  it('la relance ajoute le lien seulement quand il existe', () => {
    const rappel = { detail: 'Saloum', date: '2026-12-10' }
    expect(templates.relanceCotation({ ...base, rappel, proposition: { lien } } as any)).toContain(lien)
    expect(templates.relanceCotation({ ...base, rappel } as any)).not.toMatch(/undefined|relire et y répondre/)
  })
})
