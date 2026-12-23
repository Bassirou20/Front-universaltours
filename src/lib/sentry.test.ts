import { describe, expect, it } from 'vitest'
import type { ErrorEvent as EvenementSentry } from '@sentry/react'
import { filtrerEvenement, filtrerFilAriane, masquer, masquerAdresse } from './sentry'

describe('alertes Sentry : jamais les données des clients', () => {
  it('masque e-mails, numéros et jetons, garde le reste lisible', () => {
    expect(masquer('Échec pour moussa@exemple.sn au +221 77 123 45 67')).toBe('Échec pour [e-mail] au [numéro]')
    expect(masquer('/suivi/Ab12Cd34Ef56Gh78Ij90Kl12Mn34')).toBe('/suivi/[jeton]')
    expect(masquer("Cannot read properties of undefined (reading 'inscription_prestations_options')")).toBe(
      "Cannot read properties of undefined (reading 'inscription_prestations_options')",
    )
  })

  it("masque les valeurs des paramètres et le nom des PDF dans l'adresse", () => {
    expect(masquerAdresse('https://hironda.com/clients?recherche=Diop&page=2#haut')).toBe('https://hironda.com/clients?recherche=…&page=…')
    expect(masquerAdresse('https://hironda.com/document/0a3hm/Facture%20FAC-1%20-%20Fatou%20Diop.pdf')).toBe(
      'https://hironda.com/document/[id]/[nom].pdf',
    )
  })

  it("retire la console et le texte des attributs du fil d'actions", () => {
    expect(filtrerFilAriane({ category: 'console', message: 'fiche Moussa' })).toBeNull()
    expect(filtrerFilAriane({ category: 'ui.click', message: 'div > button[aria-label="Fiche de Moussa Diop"]' })?.message).toBe('div > button')
    expect(filtrerFilAriane({ category: 'xhr', data: { url: 'https://api.hironda.com/api/clients?q=Diop' } })?.data?.url).toBe(
      'https://api.hironda.com/api/clients?q=…',
    )
  })

  it("n'envoie ni en-têtes, ni cookies, ni formulaire", () => {
    const e = filtrerEvenement({
      type: undefined,
      message: 'Erreur pour fatou@exemple.sn',
      exception: { values: [{ type: 'TypeError', value: 'Passeport A12345678 invalide' }] },
      request: { url: 'https://hironda.com/suivi/Ab12Cd34Ef56Gh78Ij90Kl12Mn34', headers: { Cookie: 'x' }, cookies: { s: 'x' }, data: { nom: 'Diop' } },
    } as EvenementSentry)
    const tout = JSON.stringify(e)
    for (const donnee of ['fatou@exemple.sn', '12345678', 'Ab12Cd34', 'Cookie', 'Diop']) expect(tout).not.toContain(donnee)
    expect(e.request).toEqual({ url: 'https://hironda.com/suivi/[jeton]' })
  })
})
