import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dansJours, groupeDe } from './tacheShared'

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
