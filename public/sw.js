// public/sw.js
// Service worker d'Hironda : il rend l'appli installable et montre une page claire
// quand il n'y a pas de connexion.
//
// Il ne garde AUCUN fichier de l'appli en cache : chaque ouverture charge la dernière
// version mise en ligne, donc pas de risque de rester sur une ancienne version.
// Seules la page « hors connexion » et son icône sont gardées.
//
// Il sert aussi les PDF ouverts depuis l'appli (src/lib/pdfOnglet.ts) sous une adresse
// /document/<id>/<nom>.pdf : le PDF garde son nom (« Facture FAC-… - client.pdf ») quand on
// l'enregistre. Ces PDF restent 15 minutes au plus dans le cache « hironda-documents ».
const CACHE = 'hironda-hors-ligne-v2'
const PAGE_HORS_LIGNE = '/hors-ligne.html'
const DOCUMENTS = 'hironda-documents'
const DUREE_DOCUMENT = 15 * 60 * 1000

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll([PAGE_HORS_LIGNE, '/icons/icon-192.png']))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cles = await caches.keys()
    await Promise.all(cles.filter((cle) => cle !== CACHE && cle !== DOCUMENTS).map((cle) => caches.delete(cle)))
    // Le navigateur lance le chargement de la page pendant que ce script démarre
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable()
    await self.clients.claim()
  })())
})

// L'appli demande si cette version sait servir les PDF (sinon elle les ouvre comme avant)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'documents?' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ documents: 1 })
  }
})

self.addEventListener('fetch', (event) => {
  const requete = event.request
  const adresse = new URL(requete.url)

  if (requete.method === 'GET' && adresse.origin === self.location.origin && adresse.pathname.startsWith('/document/')) {
    // Le préchargement ne sert à rien ici : on le laisse finir sans erreur
    if (event.preloadResponse) event.waitUntil(event.preloadResponse.catch(() => undefined))
    event.respondWith(documentGarde(adresse.pathname))
    return
  }

  // Seules les pages passent par ici ; les fichiers et l'API vont directement au réseau
  if (requete.mode !== 'navigate') return

  event.respondWith((async () => {
    try {
      const prechargee = await event.preloadResponse
      return prechargee || await fetch(requete)
    } catch {
      const cache = await caches.open(CACHE)
      return (await cache.match(PAGE_HORS_LIGNE)) || Response.error()
    }
  })())
})

async function documentGarde(chemin) {
  const cache = await caches.open(DOCUMENTS)
  const reponse = await cache.match(chemin)
  if (reponse && Number(reponse.headers.get('X-Hironda-Garde') || 0) >= Date.now() - DUREE_DOCUMENT) return reponse
  if (reponse) await cache.delete(chemin)
  return new Response(PAGE_DOCUMENT_FERME, { status: 410, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}

const PAGE_DOCUMENT_FERME = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Document à rouvrir</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f8fc; color: #052468;
         font: 14px/1.5 Figtree, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 420px; margin: 24px; padding: 28px; background: #fff; border-radius: 16px; border: 1px solid rgba(5,36,104,.1); }
  h1 { font-size: 18px; margin: 0 0 8px; }
  p { margin: 0; color: #3b4a6b; }
</style></head>
<body><main>
  <h1>Rouvrez ce document depuis Hironda</h1>
  <p>Pour la sécurité de vos données, un document ouvert depuis l'appli ne reste disponible que 15 minutes dans cet onglet, et il est effacé quand vous vous déconnectez. Retournez sur Hironda et cliquez de nouveau sur le bouton du document.</p>
</main></body></html>`
