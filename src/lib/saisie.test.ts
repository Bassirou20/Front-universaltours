import { describe, expect, it } from 'vitest'
import { emailValide, erreurEmail, erreurTelephone, numeroWhatsAppValide, telephoneValide } from './saisie'

describe('contrôles de saisie', () => {
  it('accepte les adresses courantes, espaces autour compris', () => {
    for (const v of ['awa@gmail.com', ' awa.diop@agence.sn ', 'awa+visa@mail.agence.co.uk', "o'neil_1@x-y.com"]) expect(emailValide(v), v).toBe(true)
  })
  it('refuse les adresses incomplètes ou mal tapées', () => {
    for (const v of ['', 'awa', 'awa@gmail', 'awa@@gmail.com', 'awa..d@gmail.com', '.awa@gmail.com', 'awa@gmail..com', 'awa d@gmail.com', 'awa@gmail.com,', 'awa@-x.com', 'awa@gmail.c', 'awé@gmail.com']) expect(emailValide(v), v).toBe(false)
  })
  it('accepte les numéros écrits à la main, même deux à la suite', () => {
    for (const v of ['771234567', '+221 77 123 45 67', '(33) 800-00-00', '77 123 45 67 / 33 800 00 00']) expect(telephoneValide(v), v).toBe(true)
    for (const v of ['abc', '12', '77 123 45 67 bureau', '+', '----------']) expect(telephoneValide(v), v).toBe(false)
  })
  it('un numéro WhatsApp est un seul numéro', () => {
    expect(numeroWhatsAppValide('+221 77 123 45 67')).toBe(true)
    expect(numeroWhatsAppValide('77 123 45 67 / 33 800 00 00')).toBe(false)
  })
  it('un champ vide est une erreur seulement quand il est demandé', () => {
    expect(erreurEmail('')).toBe('')
    expect(erreurEmail(' ', 'Indiquez votre adresse.')).toBe('Indiquez votre adresse.')
    expect(erreurTelephone('')).toBe('')
    expect(erreurTelephone('abc')).not.toBe('')
  })
})
