// scripts/pages-publiques.mjs
// Dernière étape de « npm run build ». À partir de dist/index.html, écrit :
//   - dist/index.html          l'accueil, en entier dans le HTML ;
//   - dist/pages/<page>.html   les autres pages publiques (src/lib/referencement.ts) ;
//   - dist/app.html            tout le reste (application, liens de suivi, propositions) : vide au
//                              départ comme avant, et marqué « noindex » pour les moteurs de recherche.
// vercel.json envoie chaque adresse vers son fichier. La moindre anomalie arrête la mise en
// ligne : l'ancienne version reste alors en place.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const DIST = 'dist'
const RENDU = 'node_modules/.cache/pages-publiques'
const arret = (message) => { throw new Error(`Pages publiques : ${message}`) }

const modele = readFileSync(join(DIST, 'index.html'), 'utf8')
const manifeste = JSON.parse(readFileSync(join(DIST, '.vite/manifest.json'), 'utf8'))
rmSync(join(DIST, '.vite'), { recursive: true })

process.env.NODE_ENV ??= 'production'
const { ecrirePage, balises, PAGES_PUBLIQUES } = await import(pathToFileURL(join(RENDU, 'entree-serveur.js')).href)

/** Retire du modèle les balises que chaque page donne elle-même, et garde l'aperçu partagé de l'accueil. */
const APERCU = {
  titre: modele.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? arret('og:title manque dans index.html'),
  description: modele.match(/<meta property="og:description" content="([^"]*)"/)?.[1] ?? arret('og:description manque dans index.html'),
}
const PROPRES = [
  /\s*<!-- Titre et description[^>]*-->/, /\s*<title>[^<]*<\/title>/, /\s*<meta name="description"[^>]*>/,
  /\s*<meta property="og:url"[^>]*>/, /\s*<meta property="og:title"[^>]*>/, /\s*<meta property="og:description"[^>]*>/,
]
const socle = PROPRES.reduce((html, balise) => (balise.test(html) ? html.replace(balise, '') : arret(`balise introuvable dans index.html : ${balise}`)), modele)

const RACINE = '<div id="root"></div>'
const VUE = /\s*<meta name="viewport"[^>]*>/
if (modele.split(RACINE).length !== 2) arret('<div id="root"></div> introuvable dans index.html')
const enTete = (html, ajout) => html.replace(VUE, (m) => `${m}\n    ${ajout}`)

/** Fichiers du code d'une page, à charger tout de suite : elle répond plus vite. */
function fichiers(source) {
  const vus = new Set(); const css = new Set()
  const suivre = (cle) => {
    const f = manifeste[cle]
    if (!f || vus.has(f.file) || f.isEntry) return
    vus.add(f.file); (f.css ?? []).forEach((c) => css.add(c)); (f.imports ?? []).forEach(suivre)
  }
  suivre(source)
  if (!vus.size) arret(`${source} absent de la liste des fichiers`)
  return [
    ...[...css].map((f) => `<link rel="stylesheet" crossorigin href="/${f}">`),
    ...[...vus].map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`),
  ].filter((l) => !modele.includes(l.match(/href="([^"]+)"/)[1]))
}
const SOURCES = { home: 'src/features/home/HomePage.tsx', demo: 'src/features/demo/DemoPage.tsx', terms: 'src/features/legal/TermsPage.tsx', privacy: 'src/features/legal/PrivacyPage.tsx' }

/** Contrôles : page complète, une seule fois le titre principal, tous les fichiers cités présents. */
function controler(p, html) {
  const nombre = (re) => (html.match(re) ?? []).length
  if (nombre(/<title>/g) !== 1 || nombre(/rel="canonical"/g) !== 1 || nombre(/name="description"/g) !== 1) arret(`titre, description ou adresse en double sur ${p.chemin}`)
  if (/noindex/.test(html)) arret(`« noindex » sur ${p.chemin}`)
  if (p.page && nombre(/<h1[\s>]/g) !== 1) arret(`${nombre(/<h1[\s>]/g)} titre(s) principal(aux) sur ${p.chemin}`)
  if (p.page && /Chargement…/.test(html)) arret(`${p.chemin} n'est pas complète`)
  for (const [, f] of html.matchAll(/(?:src|href)="(\/(?:assets|icons)\/[^"]+)"/g)) if (!existsSync(join(DIST, f))) arret(`${f} cité par ${p.chemin} n'existe pas`)
}

mkdirSync(join(DIST, 'pages'), { recursive: true })
for (const p of PAGES_PUBLIQUES) {
  let corps = await ecrirePage(p.chemin)
  // Styles de Material UI : regroupés avant ceux du site, comme dans l'application. Laissés dans
  // la page, ils passeraient après et changeraient l'apparence des boutons.
  const styles = []
  corps = corps.replace(/<style data-emotion="([^"]*)">([\s\S]*?)<\/style>/g, (_, nom, css) => { styles.push(`<style data-emotion="${nom}" data-s="">${css}</style>`); return '' })
  let html = enTete(socle, [balises(p, p.chemin === '/' ? decoder(APERCU) : undefined), ...styles, ...(p.page ? fichiers(SOURCES[p.page]) : [])].join('\n    '))
  if (corps) html = html.replace(RACINE, () => `<div id="root" data-page="${p.chemin}">${corps}</div>`)
  controler(p, html)
  const fichier = p.chemin === '/' ? 'index.html' : `pages${p.chemin}.html`
  writeFileSync(join(DIST, fichier), html)
  console.log(`${p.chemin.padEnd(18)} ${fichier.padEnd(30)} ${(html.length / 1024).toFixed(0)} Ko${corps ? '' : ' (titre et description)'}`)
}
writeFileSync(join(DIST, 'app.html'), enTete(modele, '<meta name="robots" content="noindex" />'))
console.log(`${'le reste'.padEnd(18)} app.html (hors des moteurs de recherche)`)

function decoder(o) {
  const net = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&')
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, net(v)]))
}
