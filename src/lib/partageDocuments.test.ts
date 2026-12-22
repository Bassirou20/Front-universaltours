import { describe, expect, it } from 'vitest'
import { messageAvecLiens, type DocumentPartage } from './partageDocuments'

const doc = (label: string, url: string): DocumentPartage => ({ type: 'recu', id: 1, label, url, jours: 30 })

describe('messageAvecLiens', () => {
  it('ajoute le lien de chaque document après le message', () => {
    const m = messageAvecLiens('Bonjour Awa,\n\nNous avons bien reçu votre paiement.\n', [doc('Reçu du paiement', 'https://api.exemple.com/api/d/r1-abc-123'), doc('Facture FAC-1', 'https://api.exemple.com/api/d/f2-abc-456')])
    expect(m).toBe('Bonjour Awa,\n\nNous avons bien reçu votre paiement.\n\n*Reçu du paiement* (PDF) :\nhttps://api.exemple.com/api/d/r1-abc-123\n\n*Facture FAC-1* (PDF) :\nhttps://api.exemple.com/api/d/f2-abc-456')
  })

  it('laisse le message tel quel sans document', () => {
    expect(messageAvecLiens('Bonjour', [])).toBe('Bonjour')
  })
})
