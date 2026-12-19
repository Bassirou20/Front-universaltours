import { afterEach, describe, expect, it, vi } from 'vitest'
import { causeErreur, phraseErreur, toastErreur, toastTropLourd } from './erreurs'

const reponse = (status: number, data: unknown = {}) => ({ isAxiosError: true, response: { status, data } })
const enLigne = (onLine: boolean) => vi.stubGlobal('navigator', { onLine })

afterEach(() => vi.unstubAllGlobals())

describe('causeErreur', () => {
  it('reprend la raison donnée par le serveur', () => {
    expect(causeErreur(reponse(422, { message: 'Le montant dépasse le reste à payer.' }))).toBe('Le montant dépasse le reste à payer.')
  })

  it('dit combien de champs restent à corriger', () => {
    const un = { errors: { nom: ['Remplissez « Nom ».'] } }
    const trois = { errors: { nom: ['Remplissez « Nom ».'], email: ['Adresse e-mail non valide.'], date: ['Date non valide.'] } }
    expect(causeErreur(reponse(422, un))).toBe('Remplissez « Nom ».')
    expect(causeErreur(reponse(422, trois))).toBe('Remplissez « Nom ». 2 autres champs sont aussi à corriger.')
  })

  it('ne montre jamais un texte technique', () => {
    for (const message of ["SQLSTATE[42S22]: Column not found: 1054 Unknown column 'appareils'", 'Network Error', 'The given data was invalid.', '<html>502 Bad Gateway</html>']) {
      expect(causeErreur(reponse(500, { message }))).toBe('Hironda ne répond pas pour le moment. Réessayez dans une ou deux minutes.')
    }
    expect(causeErreur(new TypeError("Cannot read properties of undefined (reading 'id')"))).not.toMatch(/Cannot|undefined/)
  })

  it('distingue la coupure internet de la panne', () => {
    const coupure = { isAxiosError: true, code: 'ERR_NETWORK' }
    enLigne(false)
    expect(causeErreur(coupure)).toMatch(/pas connecté à internet/)
    enLigne(true)
    expect(causeErreur(coupure)).toMatch(/Hironda ne répond pas/)
  })

  it('soupçonne le poids du fichier quand un envoi est coupé', () => {
    enLigne(true)
    const data = new FormData()
    data.append('file', new File([new Uint8Array(6 * 1024 * 1024)], 'passeport.jpg'))
    expect(causeErreur({ isAxiosError: true, code: 'ERR_NETWORK', config: { data } })).toMatch(/Le fichier \(6 Mo\) n'est pas arrivé/)
  })

  it('explique les refus sans message du serveur', () => {
    expect(causeErreur(reponse(403))).toMatch(/n'a pas le droit/)
    expect(causeErreur(reponse(404))).toMatch(/n'existe plus/)
    expect(causeErreur(reponse(413))).toMatch(/trop lourd/)
    expect(causeErreur(reponse(429))).toMatch(/Attendez une minute/)
  })
})

describe('affichage', () => {
  it('sépare ce qui a échoué de la cause', () => {
    expect(toastErreur("La facture n'a pas pu être créée.", reponse(422, { message: 'Cette réservation a déjà une facture.' })))
      .toEqual({ tone: 'error', title: "La facture n'a pas pu être créée", description: 'Cette réservation a déjà une facture.' })
  })

  it('dans un formulaire, rappelle ce qui a échoué seulement si la raison ne vient pas du serveur', () => {
    enLigne(false)
    expect(phraseErreur({ isAxiosError: true, code: 'ERR_NETWORK' }, "Le client n'a pas pu être enregistré."))
      .toMatch(/^Le client n'a pas pu être enregistré\. Vous n'êtes pas connecté/)
    expect(phraseErreur(reponse(422, { message: 'Ce numéro est déjà pris.' }), "Le client n'a pas pu être enregistré.")).toBe('Ce numéro est déjà pris.')
  })

  it('donne le poids du fichier et la limite', () => {
    const f = new File([new Uint8Array(3 * 1024 * 1024)], 'logo.png')
    expect(toastTropLourd(f, 2).description).toBe('« logo.png » pèse 3 Mo, le maximum est 2 Mo. Choisissez un fichier plus léger, ou réduisez la photo.')
  })
})
