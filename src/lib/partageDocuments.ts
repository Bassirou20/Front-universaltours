// src/lib/partageDocuments.ts — le document (reçu, facture…) qui accompagne un message WhatsApp
//
// Un site ne peut pas glisser un fichier dans WhatsApp Web. Deux façons, selon l'appareil :
// - téléphone (et ordinateur avec l'appli WhatsApp) : la fenêtre de partage du système envoie
//   le PDF et le message ensemble ; on choisit WhatsApp puis la conversation du client ;
// - sinon : le message s'ouvre dans la conversation du client avec un lien vers le PDF
//   (lien signé, valable quelques semaines), que le client ouvre d'un geste.
import { api } from './axios'

export type DocumentClient = { type: 'facture' | 'recu' | 'avoir' | 'devis' | 'cotation' | 'carnet' | 'carnet_dossier' | 'bon_reservation'; id: number; label: string }

export type DocumentPartage = DocumentClient & { url: string; jours: number; fichier?: File }

/** Le navigateur sait-il envoyer un fichier par la fenêtre de partage du système ? */
export function partageFichiersPossible(): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof navigator.share !== 'function') return false
    return navigator.canShare({ files: [new File(['%PDF'], 'essai.pdf', { type: 'application/pdf' })] })
  } catch {
    return false
  }
}

/** Téléphone ou tablette : WhatsApp y est l'appli, la fenêtre de partage est le bon chemin. */
export function surTelephone(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
}

const fichierDe = (base64: string, nom: string): File => {
  const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return new File([octets], nom, { type: 'application/pdf' })
}

/** Le lien de chaque document et, si demandé, le PDF prêt à joindre. */
export async function preparerDocuments(docs: DocumentClient[], avecFichiers: boolean): Promise<DocumentPartage[]> {
  if (docs.length === 0) return []
  const r = await api.post('/documents/liens', { pieces: docs.map(({ type, id }) => ({ type, id })), fichiers: avecFichiers })
  const liens = (r.data?.liens ?? []) as Array<{ type: string; id: number; url: string; jours: number; nom?: string; pdf?: string }>
  return docs.map((d) => {
    const l = liens.find((x) => x.type === d.type && Number(x.id) === d.id)
    if (!l) throw new Error(`Le lien de « ${d.label} » n'est pas revenu.`)
    return { ...d, url: l.url, jours: l.jours, fichier: l.pdf && l.nom ? fichierDe(l.pdf, l.nom) : undefined }
  })
}

/** Le message suivi du lien de chaque document. */
export function messageAvecLiens(message: string, docs: DocumentPartage[]): string {
  if (docs.length === 0) return message
  const lignes = docs.map((d) => `*${d.label}* (PDF) :\n${d.url}`)
  return `${message.trim()}\n\n${lignes.join('\n\n')}`
}

/**
 * Ouvre la fenêtre de partage avec les PDF et le message. Le message est aussi copié :
 * certaines versions de WhatsApp ne gardent que le fichier.
 * « annule » : la personne a fermé la fenêtre sans choisir.
 */
export async function partagerFichiers(docs: DocumentPartage[], message: string): Promise<'envoye' | 'annule'> {
  const files = docs.map((d) => d.fichier).filter((f): f is File => !!f)
  navigator.clipboard?.writeText(message).catch(() => { /* copie facultative */ })
  try {
    await navigator.share({ files, text: message })
    return 'envoye'
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'annule'
    throw e
  }
}
