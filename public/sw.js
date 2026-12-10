// public/sw.js
// Service worker d'Hironda : il rend l'appli installable et montre une page claire
// quand il n'y a pas de connexion.
//
// Il ne garde AUCUN fichier de l'appli en cache : chaque ouverture charge la dernière
// version mise en ligne, donc pas de risque de rester sur une ancienne version.
// Seules la page « hors connexion » et son icône sont gardées.
const CACHE = 'hironda-hors-ligne-v1'
const PAGE_HORS_LIGNE = '/hors-ligne.html'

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
    await Promise.all(cles.filter((cle) => cle !== CACHE).map((cle) => caches.delete(cle)))
    // Le navigateur lance le chargement de la page pendant que ce script démarre
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable()
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const requete = event.request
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
