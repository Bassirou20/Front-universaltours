// Un PDF de l'appli (facture, reçu, devis, carnet…) s'ouvre dans un nouvel onglet et garde son nom
// quand on l'enregistre : « Facture FAC-… - Awa Diop.pdf » plutôt que « 758a2fa6-2247-… ».
//
// Le PDF arrive par l'API avec le jeton de connexion : l'onglet ne peut pas ouvrir l'adresse de l'API
// lui-même. Un lien blob: n'a pas de nom ; le service worker (public/sw.js) sert donc le fichier sous
// une adresse du site, /document/<id>/<nom>.pdf, depuis un cache du navigateur gardé 15 minutes.
// Sans service worker (en développement, ou avant sa mise à jour), le PDF s'ouvre comme avant.

export const CACHE_DOCUMENTS = 'hironda-documents'
export const DUREE_DOCUMENT = 15 * 60 * 1000

/** Nom du fichier donné par l'API (filename* d'abord, accents compris), sinon le nom de secours. */
export function nomDuFichier(entete: string | null | undefined, secours: string): string {
  const e = entete ?? ''
  let nom = ''
  const etoile = /filename\*\s*=\s*(?:utf-8|UTF-8)''([^;]+)/.exec(e)
  if (etoile) { try { nom = decodeURIComponent(etoile[1].trim().replace(/^"|"$/g, '')) } catch { nom = '' } }
  if (!nom) nom = /filename\s*=\s*"((?:[^"\\]|\\.)*)"/.exec(e)?.[1]?.replace(/\\(.)/g, '$1') ?? /filename\s*=\s*([^;]+)/.exec(e)?.[1]?.trim() ?? ''
  nom = nettoyer(nom) || nettoyer(secours) || 'Document'
  return /\.pdf$/i.test(nom) ? nom : `${nom}.pdf`
}

/** Sans les caractères que Windows refuse dans un nom de fichier. */
function nettoyer(nom: string): string {
  // eslint-disable-next-line no-control-regex -- les caractères de contrôle sont justement ceux à retirer
  return nom.replace(/[\u0000-\u001f\u007f\\/:*?"<>|%]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[ .-]+|[ .-]+$/g, '').slice(0, 124)
}

let routeConnue: Promise<boolean> | null = null

/** Le service worker en place sait-il servir /document/… ? (réponse en moins de 300 ms, sinon non) */
function serviceWorkerPret(): Promise<boolean> {
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker?.controller : null
  if (!sw || typeof caches === 'undefined' || typeof MessageChannel === 'undefined') return Promise.resolve(false)
  routeConnue ??= new Promise<boolean>((ok) => {
    const canal = new MessageChannel()
    const delai = setTimeout(() => ok(false), 300)
    canal.port1.onmessage = (e) => { clearTimeout(delai); ok(e.data?.documents === 1) }
    sw.postMessage({ type: 'documents?' }, [canal.port2])
  }).then((oui) => { if (!oui) routeConnue = null; return oui })
  return routeConnue
}

async function oublierAnciens(cache: Cache) {
  const limite = Date.now() - DUREE_DOCUMENT
  for (const req of await cache.keys()) {
    const rep = await cache.match(req)
    if (Number(rep?.headers.get('X-Hironda-Garde') ?? 0) < limite) await cache.delete(req)
  }
}

/** Montre le PDF dans l'onglet déjà ouvert (sinon dans cet onglet, comme avant), sous son nom. */
export async function afficherPdf(onglet: Window | null, pdf: Blob, nom: string): Promise<void> {
  const fichier = nomDuFichier(null, nom)
  if (await serviceWorkerPret()) {
    try {
      const cache = await caches.open(CACHE_DOCUMENTS)
      await oublierAnciens(cache)
      const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
      const chemin = `/document/${id}/${encodeURIComponent(fichier)}`
      await cache.put(chemin, new Response(pdf, { headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(fichier)}`,
        'X-Hironda-Garde': String(Date.now()),
      } }))
      const adresse = new URL(chemin, window.location.origin).href
      if (onglet) onglet.location.href = adresse
      else window.location.href = adresse
      return
    } catch { /* cache indisponible (navigation privée…) : ouverture comme avant */ }
  }
  const lien = URL.createObjectURL(pdf.type === 'application/pdf' ? pdf : new Blob([pdf], { type: 'application/pdf' }))
  if (onglet) onglet.location.href = lien
  else window.location.href = lien
  setTimeout(() => URL.revokeObjectURL(lien), 60_000)
}

/** À la déconnexion : plus aucun PDF gardé dans ce navigateur. */
export function oublierDocuments(): void {
  if (typeof caches !== 'undefined') caches.delete(CACHE_DOCUMENTS).catch(() => { /* rien à effacer */ })
}
