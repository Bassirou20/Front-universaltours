import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aidePersonnes, nomsDe, dansJours, FICHIER_TAILLE_MAX, groupeDe, refusFichier } from './tacheShared'

describe('classement des tâches', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 30, 23, 30)) })
  afterEach(() => vi.useRealTimers())

  it('range chaque échéance dans un seul groupe', () => {
    expect(groupeDe(null)).toBe('sans_date')
    expect(groupeDe('2026-12-29')).toBe('retard')
    expect(groupeDe('2026-12-30')).toBe('aujourdhui')
    expect(groupeDe('2026-12-31')).toBe('semaine')
    expect(groupeDe('2027-01-06')).toBe('semaine')
    expect(groupeDe('2027-01-07')).toBe('plus_tard')
  })

  it("calcule les dates à l'heure d'ici, même tard le soir et au changement d'année", () => {
    expect(dansJours(0)).toBe('2026-12-30')
    expect(dansJours(3)).toBe('2027-01-02')
  })
})

describe('refusFichier', () => {
  const fichier = (nom: string, octets: number) => new File([new Uint8Array(octets)], nom)
  it('accepte les documents, tableaux et photos de 10 Mo au plus', () => {
    for (const nom of ['devis.pdf', 'Liste passagers.XLSX', 'photo.jpeg', 'note.docx']) expect(refusFichier(fichier(nom, 2048))).toBeNull()
  })
  it('refuse les autres formats, les fichiers vides ou trop gros', () => {
    expect(refusFichier(fichier('outil.exe', 2048))).toContain('formats acceptés')
    expect(refusFichier(fichier('sans-extension', 2048))).toContain('formats acceptés')
    expect(refusFichier(fichier('vide.pdf', 0))).toContain('vide')
    expect(refusFichier(fichier('gros.pdf', FICHIER_TAILLE_MAX + 1))).toContain('10 Mo')
  })
})

describe("personnes d'une tâche", () => {
  const m = (id: number, prenom: string) => ({ id, prenom, nom: null, photo_url: null })
  it('écrit les noms comme dans une phrase', () => {
    expect(nomsDe([])).toBe('')
    expect(nomsDe([m(1, 'Awa')])).toBe('Awa')
    expect(nomsDe([m(1, 'Awa'), m(2, 'Modou'), m(3, 'Khady')])).toBe('Awa, Modou et Khady')
  })
  it('dit qui reçoit les rappels', () => {
    expect(aidePersonnes([], 1, true)).toContain('Tous les membres')
    expect(aidePersonnes([1], 1, true)).toBeUndefined()
    expect(aidePersonnes([2], 1, true)).toContain('et vous aussi')
    expect(aidePersonnes([2], 1, false)).toBeUndefined() // confiée par quelqu'un d'autre
    expect(aidePersonnes([1, 2], 1, true)).not.toContain('vous aussi')
    expect(aidePersonnes([2, 3], 1, true)).toContain('Chacun reçoit les rappels, et vous aussi.')
  })
})
