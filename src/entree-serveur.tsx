// src/entree-serveur.tsx
// Écrit une page publique en HTML. Utilisé seulement pendant la mise en ligne, par
// scripts/pages-publiques.mjs : ce fichier ne part jamais dans le navigateur.
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { Application } from './Application'
import { PAGES } from './lib/pages'
import { pagePublique } from './lib/referencement'

export { PAGES_PUBLIQUES, balises } from './lib/referencement'

export async function ecrirePage(chemin: string): Promise<string> {
  const page = pagePublique(chemin)?.page
  if (!page) return ''
  // Le code de la page d'abord : elle s'écrit alors en entier, sans « Chargement… »
  await PAGES[page].precharger()
  return renderToString(<Application routeur={({ children }) => <StaticRouter location={chemin}>{children}</StaticRouter>} />)
}
