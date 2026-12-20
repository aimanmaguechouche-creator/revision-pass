// Service worker du site (modèle : vite.config.ts remplace les mots entre doubles soulignés).
const CACHE = '__CACHE__';
const PREFIXE_CACHE = '__PREFIXE_CACHE__';
const ESSENTIEL = __ESSENTIEL__;
const RESTE = __RESTE__;
const MODE = '__MODE__';

// Toujours depuis le serveur, jamais la copie gardée par le navigateur : GitHub Pages autorise 10 minutes de cache, et une
// ancienne page d'accueil mise dans le cache de la nouvelle version appelait un programme effacé (écran noir, 21/12/2026).
const frais = (url) => new Request(url, { cache: 'reload' });
// Programmes appelés par une page d'accueil (« ./assets/index-….js »).
const scriptsDe = (html) => [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => './' + m[1].replace(/^\.?\//, ''));

// Version active cassée : sa page d'accueil appelle un programme absent de son cache (il ne s'ouvre plus du tout).
async function versionActiveCassee() {
  for (const nom of await caches.keys()) {
    if (!nom.startsWith(PREFIXE_CACHE) || nom === CACHE) continue;
    const ancien = await caches.open(nom);
    const accueil = await ancien.match('./');
    if (!accueil) continue;
    for (const s of scriptsDe(await accueil.text())) if (!(await ancien.match(s))) return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  // Le minimum pour ouvrir le site : si cette étape échoue, l'installation échoue et l'ancienne version reste.
  // Le reste se met en cache ensuite, sans jamais faire échouer l'installation (coupure du Wi-Fi possible).
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(ESSENTIEL.map(frais));
      // Contrôle : la page d'accueil gardée appelle bien les programmes de CETTE version (publication à moitié faite :
      // installation refusée, l'ancienne version reste et la mise à jour sera retentée).
      for (const page of ['./', './index.html']) {
        const r = await cache.match(page);
        if (!r) continue;
        for (const s of scriptsDe(await r.text())) if (!ESSENTIEL.includes(s)) throw new Error(`page d'accueil d'une autre version : ${s}`);
      }
      for (const url of RESTE) {
        try {
          await cache.add(frais(url));
        } catch {
          /* sera repris à la prochaine ouverture */
        }
      }
      // Pas de skipWaiting automatique : la nouvelle version n'est activée que par le bandeau « Nouvelle version disponible ».
      // Sauf si la version active ne peut plus s'ouvrir (bandeau impossible à toucher) : la réparation s'active d'elle-même.
      // Les données (base de l'iPad, stockage local) ne sont jamais touchées : seuls les caches de programmes changent.
      if (await versionActiveCassee()) await self.skipWaiting();
    })(),
  );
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
