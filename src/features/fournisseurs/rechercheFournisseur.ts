// src/features/fournisseurs/rechercheFournisseur.ts
// Retrouver un fournisseur par son nom ou par sa note (ville, contact), sans accents ni casse.

const cle = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Tous les mots tapés doivent s'y trouver ; ceux dont le nom répond à la recherche passent devant. */
export function filtrerFournisseurs<T extends { nom: string; note?: string | null }>(liste: T[], saisie: string): T[] {
  const mots = cle(saisie).split(/\s+/).filter(Boolean)
  if (!mots.length) return liste
  const dans = (texte: string) => mots.every((m) => texte.includes(m))
  const parNom: T[] = []
  const parNote: T[] = []
  for (const f of liste) {
    if (dans(cle(f.nom))) parNom.push(f)
    else if (dans(`${cle(f.nom)} ${cle(f.note)}`)) parNote.push(f)
  }
  return [...parNom, ...parNote]
}
