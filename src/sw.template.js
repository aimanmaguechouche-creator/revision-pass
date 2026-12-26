// Service worker du site (modèle : vite.config.ts remplace les mots entre doubles soulignés).
const CACHE = '__CACHE__';
const PREFIXE_CACHE = '__PREFIXE_CACHE__';
const ESSENTIEL = __ESSENTIEL__;
const RESTE = __RESTE__;
const LECTEUR = __LECTEUR__; // programmes de pdf.js de cette version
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

// Lecteur de PDF (pdf.js, ses polices…) : jamais téléchargé d'office, mais une mise à jour ne le retire pas à un appareil qui s'en est servi,
// sinon mes fiches ne s'ouvrent plus hors connexion (audit complémentaire, n° 2). Mêmes programmes que l'ancienne version : simple recopie, sans
// réseau. Programmes différents : téléchargés, avec les données déjà utilisées. Une coupure ou un serveur surchargé lève une erreur, une donnée
// qui n'existe plus est sautée.
async function reprendreLecteur(cache, telecharger) {
  const manquants = new Set();
  for (const nom of await caches.keys()) {
    if (!nom.startsWith(PREFIXE_CACHE) || nom === CACHE) continue;
    const ancien = await caches.open(nom);
    const servis = (await ancien.keys()).map((r) => r.url).filter((u) => /\/(pdfjs\/|assets\/pdf[.-])/.test(u));
    if (!servis.length) continue;
    let memes = true;
    for (const u of LECTEUR) if (!(await ancien.match(u))) memes = false;
    if (memes) for (const u of servis) await cache.put(u, await ancien.match(u));
    else for (const u of [...LECTEUR, ...servis.filter((x) => x.includes('/pdfjs/'))]) manquants.add(u);
  }
  if (!telecharger) return;
  for (const u of manquants) {
    if (await cache.match(u)) continue;
    const r = await fetch(frais(u));
    if (r.ok) await cache.put(u, r);
    else if (r.status !== 404 || LECTEUR.includes(u)) throw new Error(`lecteur de PDF pas encore disponible (${r.status}) : ${u}`);
  }
}

// Fichier secondaire (icône…) gardé avec une durée limite : un seul sans réponse ne doit pas bloquer toute la mise à jour.
const DELAI_RESTE_MS = 20_000;
function garderSansBloquer(cache, url) {
  const arret = new AbortController();
  let fin;
  return Promise.race([
    cache.add(new Request(url, { cache: 'reload', signal: arret.signal })),
    new Promise((_, ko) => { fin = setTimeout(() => { arret.abort(); ko(new Error(`trop long : ${url}`)); }, DELAI_RESTE_MS); }),
  ]).finally(() => clearTimeout(fin));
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
          await garderSansBloquer(cache, url);
        } catch {
          /* sera repris à la prochaine ouverture */
        }
      }
      try {
        await reprendreLecteur(cache, true);
      } catch (e) {
        if (!(await versionActiveCassee())) throw e; // coupé en route : l'ancienne version reste entière, la mise à jour sera retentée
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
      // Premier PDF ouvert entre l'installation et le bandeau : son lecteur est recopié avant d'effacer l'ancien cache.
      await reprendreLecteur(await caches.open(CACHE), false).catch(() => undefined);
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
