import { describe, expect, it } from 'vitest'
import { nomDuFichier } from './pdfOnglet'

describe('nomDuFichier', () => {
  it("prend le nom avec accents (filename*) donné par l'API", () => {
    const entete = `inline; filename="Recu 00012 - Moussa Diop.pdf"; filename*=utf-8''Re%C3%A7u%2000012%20-%20Moussa%20Diop.pdf`
    expect(nomDuFichier(entete, 'Document')).toBe('Reçu 00012 - Moussa Diop.pdf')
  })

  it('se contente du nom simple, sinon du nom de secours', () => {
    expect(nomDuFichier('inline; filename="Facture FAC-1 - Awa Ba.pdf"', 'X')).toBe('Facture FAC-1 - Awa Ba.pdf')
    expect(nomDuFichier(undefined, 'Proposition')).toBe('Proposition.pdf')
    expect(nomDuFichier('inline', '')).toBe('Document.pdf')
  })

  it('retire les caractères que Windows refuse', () => {
    expect(nomDuFichier(null, 'Reçu A/B: "x"')).toBe('Reçu A B x.pdf')
  })
})
