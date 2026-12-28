import { describe, expect, it } from 'vitest'
import { signature, sujets, templates } from './whatsapp'

const ctx = { client: { prenom: 'Moussa' }, agencyName: 'Teranga Voyages', agencyPhone: '33 111 22 33' }

describe('modèles de message', () => {
  it('garde un blanc entre les paragraphes, jamais deux', () => {
    const m = templates.factureEnvoi({ ...ctx, facture: { numero: 'F-12', montant_total: 100000, remaining: 40000 } })
    expect(m.startsWith('Bonjour Moussa,\n\nVeuillez trouver ci-joint votre facture *F-12*.')).toBe(true)
    expect(m).toContain('*Reste à payer*')
    expect(m).not.toMatch(/\n\n\n/)
    expect(m.endsWith("L'équipe Teranga Voyages")).toBe(true)
  })

  it("n'annonce pas de solde quand le reste est inconnu", () => {
    const m = templates.paymentReceived({ ...ctx, montantRecu: 25000, facture: { numero: 'F-12' } } as any)
    expect(m).toContain('Nous avons bien reçu votre paiement')
    expect(m).not.toContain('Solde')
    expect(m).not.toContain('Reste')
    expect(templates.paymentReceived({ ...ctx, montantRecu: 25000, facture: { numero: 'F-12', remaining: 0 } } as any)).toContain('entièrement réglé')
  })

  it('propose un objet pour chaque modèle envoyé par e-mail', () => {
    for (const cle of Object.keys(templates)) expect(sujets[cle], cle).toBeTypeOf('function')
    expect(sujets.factureEnvoi({ facture: { numero: 'F-12' } })).toBe('Votre facture F-12')
  })

  it("est signé par l'agent, ou par l'équipe quand on ne sait pas qui", () => {
    for (const [cle, modele] of Object.entries(templates)) {
      expect(modele({ ...ctx, agent: 'Awa Diop' } as any), cle).toMatch(/\nAwa Diop\nTeranga Voyages$/)
      expect(modele({ ...ctx, agent: null } as any), cle).toMatch(/\nL'équipe Teranga Voyages$/)
    }
    expect(signature({ agencyName: 'Teranga Voyages', agent: '  ' })).toBe("L'équipe Teranga Voyages")
  })
})
