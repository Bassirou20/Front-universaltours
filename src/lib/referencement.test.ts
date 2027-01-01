// @ts-expect-error -- les tests tournent dans Node ; le site, lui, n'a pas besoin de ses types
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PAGES_PUBLIQUES, adresse, balises, ficheHironda } from './referencement'
import { FORMULES } from './formules'

const lire = (f: string): string => readFileSync(f, 'utf8')

describe('référencement', () => {
  it('donne à chaque page un titre et une description à elle, à la longueur montrée par Google', () => {
    expect(new Set(PAGES_PUBLIQUES.map((p) => p.titre)).size).toBe(PAGES_PUBLIQUES.length)
    expect(new Set(PAGES_PUBLIQUES.map((p) => p.description)).size).toBe(PAGES_PUBLIQUES.length)
    for (const p of PAGES_PUBLIQUES) {
      expect(p.titre.length, p.chemin).toBeLessThanOrEqual(65)
      expect(p.description.length, p.chemin).toBeGreaterThan(90)
      expect(p.description.length, p.chemin).toBeLessThanOrEqual(165)
    }
  })

  it('fait lancer à Vercel la construction complète, avec les pages publiques et app.html', () => {
    // Sans cette ligne, Vercel lance « vite build » seul : app.html manque et tout le site répond 404
    expect(JSON.parse(lire('vercel.json')).buildCommand).toBe('npm run build')
    expect(JSON.parse(lire('package.json')).scripts.build).toContain('scripts/pages-publiques.mjs')
  })

  it('garde le plan du site et vercel.json alignés sur la liste des pages', () => {
    const plan = [...lire('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(plan.sort()).toEqual(PAGES_PUBLIQUES.map(adresse).sort())
    const regles: { source: string; destination: string }[] = JSON.parse(lire('vercel.json')).rewrites
    for (const p of PAGES_PUBLIQUES.filter((x) => x.chemin !== '/')) {
      expect(regles).toContainEqual({ source: p.chemin, destination: `/pages${p.chemin}.html` })
    }
    // En dernier, tout le reste : l'application, jamais référencée
    expect(regles[regles.length - 1]).toEqual({ source: '/(.*)', destination: '/app.html' })
    expect(lire('public/robots.txt')).toContain('Sitemap: https://hironda.com/sitemap.xml')
  })

  it("n'annonce à Google que les vrais prix, sans note ni avis", () => {
    const logiciel = ficheHironda()['@graph'].find((x) => x['@type'] === 'SoftwareApplication') as { offers: { name: string; price: number }[] }
    expect(logiciel.offers.map((o) => [o.name, o.price])).toEqual(FORMULES.filter((f) => f.prix != null).map((f) => [f.nom, f.prix]))
    expect(JSON.stringify(ficheHironda())).not.toMatch(/aggregateRating|review/i)
  })

  it('protège les guillemets et les chevrons dans les balises', () => {
    const b = balises({ chemin: '/x', titre: 'A < B & "C"', description: 'dit "oui"' })
    expect(b).toContain('<title>A &lt; B &amp; &quot;C&quot;</title>')
    expect(b).toContain('content="dit &quot;oui&quot;"')
  })
})
