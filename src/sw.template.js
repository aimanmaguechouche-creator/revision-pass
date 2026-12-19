// Service worker du site (modèle : vite.config.ts remplace les mots entre doubles soulignés).
const CACHE = '__CACHE__';
const PREFIXE_CACHE = '__PREFIXE_CACHE__';
const ESSENTIEL = __ESSENTIEL__;
const RESTE = __RESTE__;
const MODE = '__MODE__';

self.addEventListener('install', (event) => {
  // Le minimum pour ouvrir le site : si cette étape échoue, l'installation échoue et l'ancienne version reste.
  // Le reste se met en cache ensuite, sans jamais faire échouer l'installation (coupure du Wi-Fi possible).
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(ESSENTIEL);
      for (const url of RESTE) {
        try {
          await cache.add(url);
        } catch {
          /* sera repris à la prochaine ouverture */
        }
      }
    })(),
  );
  // Pas de skipWaiting automatique : la nouvelle version n'est activée que par le bandeau « Nouvelle version disponible ».
});

self.addEventListener('message', (event) => {
  if (event.data === 'ACTIVER') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const nom of await caches.keys()) {
        // On ne supprime que les caches de cette version (stable ou test), jamais ceux de l'autre.
        if (nom.startsWith(PREFIXE_CACHE) && nom !== CACHE) await caches.delete(nom);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const requete = event.request;
  const url = new URL(requete.url);
  // Version stable : ignorer tout ce qui vient de /preview/ (le service worker de la racine le contrôle aussi par défaut).
  if (MODE === 'stable' && url.pathname.startsWith(new URL('preview/', self.registration.scope).pathname)) return;
  if (requete.method !== 'GET' || url.origin !== self.location.origin) return; // API Google et Gemini : toujours le réseau
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js')) return; // toujours le réseau
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const trouve = await cache.match(requete, { ignoreSearch: true });
      if (trouve) return trouve;
      try {
        const reponse = await fetch(requete);
        if (reponse.ok) cache.put(requete, reponse.clone());
        return reponse;
      } catch (e) {
        if (requete.mode === 'navigate') {
          const accueil = await cache.match('./');
          if (accueil) return accueil;
        }
        throw e;
      }
    })(),
  );
});
