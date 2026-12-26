import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { creerPdf } from '../tests/aides/pdf';
import { fichier } from '../tests/aides/fiches';
import { carteDe } from '../tests/aides/cartes';

// Audit complémentaire, n° 2 : une vraie mise à jour (service worker et caches du navigateur, bandeau touché), puis un vrai hors ligne
// (serveur éteint) : une fiche déjà gardée dans l'iPad doit toujours s'ouvrir. PDF fictif, aucun contenu de cours.
// « no-store » : GitHub Pages laisse le navigateur garder lui-même les fichiers 10 minutes, ce qui cacherait le défaut dans un test aussi court.
// Le serveur du test sert la construction de la version de test, et la « publie » sous d'autres numéros.
const DIST = 'dist-preview';
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
interface Site { serveur: Server; url: string; version: string; allume: boolean; nouveauLecteur: boolean; coupe: RegExp | null; coupures: number; retenu: RegExp | null; retenues: ((aboutit: boolean) => void)[] }

async function publier(): Promise<Site> {
  const s: Site = { serveur: createServer(), url: '', version: 'A', allume: true, nouveauLecteur: false, coupe: null, coupures: 0, retenu: null, retenues: [] };
  s.serveur.on('request', (q, r) => {
    if (!s.allume) return void q.socket.destroy();
    let p = decodeURIComponent(new URL(q.url!, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    // Nouveau pdf.js : mêmes programmes, servis sous un autre nom.
    const f = join(DIST, s.nouveauLecteur ? p.replace('-neuf.', '.') : p);
    if (!existsSync(f)) return void r.writeHead(404).end();
    let corps: Buffer | string = readFileSync(f);
    if (p === '/sw.js') {
      corps = corps.toString().replace(/const CACHE = '([^']*)'/, `const CACHE = '$1-${s.version}'`);
      if (s.nouveauLecteur) corps = corps.replace(/^const LECTEUR = .*$/m, (l) => l.replace(/\.(m?js")/g, '-neuf.$1'));
    }
    // Publication annoncée : c'est `version.json` qui fait apparaître le bandeau.
    if (p === '/version.json' && s.version !== 'A') corps = JSON.stringify({ build: s.version });
    r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(corps) });
    if (s.coupe?.test(p)) {
      s.coupures++;
      return void r.write(Buffer.from(corps).subarray(0, 20_000), () => q.socket.destroy()); // coupé au milieu du fichier
    }
    // Fichier qui n'arrive pas : retenu jusqu'à ce que le test le laisse passer, ou coupe la connexion.
    if (s.retenu?.test(p)) return void s.retenues.push((aboutit) => (aboutit ? r.end(corps) : r.write(Buffer.from(corps).subarray(0, 100), () => q.socket.destroy())));
    r.end(corps);
  });
  await new Promise<void>((ok) => s.serveur.listen(0, 'localhost', ok));
  s.url = `http://localhost:${(s.serveur.address() as AddressInfo).port}/`;
  return s;
}
const eteindre = (s: Site): void => { s.allume = false; s.serveur.closeAllConnections(); };

// Une fiche déjà rangée et gardée dans l'iPad, comme après une première lecture.
async function garderUneFiche(page: Page): Promise<void> {
  const octets = creerPdf(fichier(3, 3).map((p) => ({ lignes: p.lignes, image: false })));
  await page.evaluate(({ octets, nb }) => new Promise<void>((ok, ko) => {
    const o = indexedDB.open('revision-pass-preview');
    o.onerror = () => ko(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction(['fichiers-drive', 'cache-pdf'], 'readwrite');
      const md5 = 'fictif';
      const modifie = '2027-01-01T00:00:00Z';
      const u = new Uint8Array(octets);
      t.objectStore('fichiers-drive').put({ id: 'f1', drive: 'f1', canCopy: true, nom: 'FC actu 3 - Chapitre fictif.pdf', chemin: '', racine: 'R', md5, modifie, taille: u.length, genre: 'fiche', matiere: 'bca', annee: 'courante',
        statut: 'range', raison: null, identification: { numero: 3, titre: 'Chapitre fictif', edition: '2026-2027', partie: { n: null, total: null }, plages: [], doutes: [] }, confirme: true, lecture: 'texte', modele: null,
        pages: Array.from({ length: nb }, () => ({ mots: 50, images: 0 })), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 1, regles: 5 });
      t.objectStore('cache-pdf').put({ id: 'f1', md5, modifie, taille: u.length, octets: u, date: 1 });
      t.oncomplete = () => { o.result.close(); ok(); };
      t.onerror = () => ko(t.error);
    };
  }), { octets: [...octets], nb: 4 });
}
async function laFicheSOuvre(page: Page, s: Site): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`${s.url}#/cours/bca/3/lire/f1/1`);
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.lecteur-page[data-page="1"] .textLayer span').first()).toBeAttached();
}
const caches_ = (page: Page) => page.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (n) =>
  [n.slice(-1), (await (await caches.open(n)).keys()).filter((r) => /assets\/pdf/.test(r.url)).length] as const))));

test('après une vraie mise à jour, une fiche gardée s\'ouvre toujours hors connexion ; une mise à jour coupée en route ne casse rien', async ({ page }) => {
  test.setTimeout(120_000);
  const s = await publier();
  try {
    expect(readdirSync(join(DIST, 'assets')).filter((f) => /^pdf[.-]/.test(f)).length).toBe(2); // le programme de pdf.js et son « worker »
    await page.goto(s.url);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await garderUneFiche(page);
    await laFicheSOuvre(page, s);
    await expect.poll(() => caches_(page)).toEqual({ A: 2 });

    // 1. Nouvelle version avec un nouveau pdf.js, réseau coupé au milieu de son téléchargement.
    Object.assign(s, { version: 'B', nouveauLecteur: true, coupe: /worker.*-neuf/ });
    const attend = await page.evaluate(async () => {
      const r = (await navigator.serviceWorker.getRegistration())!;
      await r.update().catch(() => undefined);
      for (let i = 0; i < 200 && r.installing; i++) await new Promise((k) => setTimeout(k, 50));
      return !!r.waiting;
    });
    expect(s.coupures).toBeGreaterThan(0);
    expect(attend).toBe(false); // refusée : l'ancienne version reste
    eteindre(s);
    await laFicheSOuvre(page, s);

    // 2. Le réseau revient : la mise à jour suivante est proposée, je touche le bandeau.
    Object.assign(s, { version: 'C', nouveauLecteur: false, coupe: null, allume: true });
    await page.goto('about:blank');
    await page.goto(`${s.url}#/reglages`); // pas sur la fiche : rouverte en ligne, elle retéléchargerait elle-même son lecteur
    const bandeau = page.getByRole('button', { name: /Nouvelle version disponible/ });
    await expect(bandeau).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting), { timeout: 20_000 }).toBe(true);
    const rechargee = page.waitForEvent('load');
    await bandeau.click();
    await rechargee;
    await expect.poll(() => caches_(page)).toEqual({ C: 2 });

    // 3. Vrai hors ligne.
    eteindre(s);
    await laFicheSOuvre(page, s);
  } finally {
    s.serveur.closeAllConnections();
    s.serveur.close();
  }
});

// Audit du 26/12/2026 : « La nouvelle version se télécharge encore… » restait à l'écran pour toujours, même téléchargement fini.
for (const aboutit of [true, false]) test(`le bandeau suit le téléchargement : ${aboutit ? 'prête, il propose de toucher' : 'abandonné, il dit de fermer et de rouvrir'}`, async ({ page }) => {
  test.setTimeout(90_000);
  const s = await publier();
  try {
    await page.goto(s.url);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    Object.assign(s, { version: 'B', retenu: /\.css$/ });
    await page.goto('about:blank');
    await page.goto(`${s.url}#/reglages`);
    let chargements = 0;
    page.on('load', () => { chargements++; });
    const bandeau = page.getByRole('button', { name: /Nouvelle version disponible/ });
    await expect(bandeau).toBeVisible({ timeout: 20_000 });
    await bandeau.click();
    const message = page.locator('.bandeau-retour');
    await expect(message).toContainText('se télécharge encore', { timeout: 30_000 });
    Object.assign(s, { retenu: null, coupe: aboutit ? null : /\.css$/ }); // abandonné : les essais suivants sont coupés aussi
    for (const f of s.retenues.splice(0)) f(aboutit);
    await expect(message).toHaveText(aboutit ? 'La nouvelle version est prête : touche le bandeau pour mettre à jour.' : 'La nouvelle version n\'arrive pas à se télécharger. Ferme l\'app, puis rouvre-la.', { timeout: 20_000 });
    expect(chargements).toBe(0); // rien ne se recharge tout seul
    if (!aboutit) return;
    const rechargee = page.waitForEvent('load');
    await bandeau.click();
    await rechargee;
    await expect.poll(async () => page.evaluate(async () => (await caches.keys()).map((n) => n.slice(-1)))).toEqual(['B']);
  } finally {
    s.serveur.closeAllConnections();
    s.serveur.close();
  }
});

// Étape 10 : app fermée puis rouverte en mode avion (serveur éteint), au milieu d'un tour puis sur l'écran de fin de tour. Cartes fictives.
test('flashcards en mode avion : la séance se reprend au même endroit, au milieu d\'un tour comme à la fin', async ({ page }) => {
  test.setTimeout(60_000);
  const s = await publier();
  try {
    await page.goto(s.url);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.evaluate((cartes) => new Promise<void>((ok, ko) => {
      const o = indexedDB.open('revision-pass-preview');
      o.onerror = () => ko(o.error);
      o.onsuccess = () => {
        const t = o.result.transaction('flashcards', 'readwrite');
        for (const c of cartes) t.objectStore('flashcards').put(c);
        t.oncomplete = () => { o.result.close(); ok(); };
        t.onerror = () => ko(t.error);
      };
    }), [1, 2, 3].map((n) => carteDe(`c${n}`)) as unknown as Record<string, unknown>[]);
    eteindre(s);
    const rouvrir = async (): Promise<void> => { await page.goto('about:blank'); await page.goto(`${s.url}#/flashcards/bca/1/seance/onglet`); };
    const place = page.locator('[data-place]');
    const repondre = async (niveau: number): Promise<void> => {
      await page.waitForTimeout(420);
      await page.locator('[data-voir-reponse]').click();
      await page.waitForTimeout(420);
      await page.locator(`[data-niveau="${niveau}"]`).click();
      await expect(page.locator('[data-niveau]')).toHaveCount(0);
    };
    await rouvrir();
    // Serveur éteint : la police et les icônes viennent de l'app (refonte du style).
    expect(await page.evaluate(async () => { const l = await Promise.all([400, 500, 600, 700].map((g) => document.fonts.load(`${g} 16px Inter`))); return l.map((x) => x.length > 0 && x.every((f) => f.status === 'loaded')); })).toEqual([true, true, true, true]);
    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Inter/);
    expect(await page.locator('nav a svg').evaluateAll((l) => l.length >= 8 && l.every((x) => x.childElementCount > 0 && x.getBoundingClientRect().width >= 20))).toBe(true);
    await page.locator('[data-commencer]').click();
    await repondre(1);
    await rouvrir();
    await expect(place).toHaveText('Tour 1 · 2 sur 3');
    await repondre(4);
    await repondre(2);
    await rouvrir();
    await expect(page.locator('[data-reussies]')).toHaveText('1 réussie, 2 à refaire');
    await page.waitForTimeout(420);
    await page.locator('[data-tour-suivant]').click();
    await repondre(3);
    await rouvrir();
    await expect(place).toHaveText('Tour 2 · 2 sur 2');
    await repondre(3);
    await expect(page.locator('[data-tours]')).toHaveText('1 réussie du premier coup · 2 tours');
  } finally {
    s.serveur.closeAllConnections();
    s.serveur.close();
  }
});
