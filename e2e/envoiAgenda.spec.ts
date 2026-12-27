import { expect, test, type Page } from '@playwright/test';
import { objetDe, texte } from '../tests/aides/fauxAgenda';
import { FauxDrive } from '../tests/aides/fauxDrive';

// Étape 13, livraison 3 : mes J dans l'agenda « Révisions (TEST) », dans le vrai navigateur. Google et le Drive sont simulés ; cours et horaires inventés.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const BASE = 'revision-pass-preview';
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const plages = [{ debut: 14 * 60, fin: 20 * 60 }];
const LIGNES = {
  reglages: [{ id: 'plages', valeur: { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, () => ({ plages })) }], cours: Array(7).fill(false) } }, { id: 'agenda', valeur: { coches: ['primary'], ignores: [], vu: true } }],
  lignes: ['a', 'b'].map((id) => ({ id, m: id === 'a' ? 'bca' : 'biostat', chapitre: null, titre: `Sujet fictif ${id}`, version: null, j0: Math.floor(Date.parse('2027-01-12') / 86_400_000), pages: [], dif: 'moyen', long: 'moyenne', etat: 'actif', cree: 1 })),
};
async function ouvrir(page: Page, drivePret = true): Promise<FauxDrive> {
  const drive = new FauxDrive(), quand = '2027-01-12T13:05:00Z'; // mardi, 14 h 05
  drive.agenda.contenu.primary = [{ id: 'perso', summary: 'Fictif à moi', start: { dateTime: '2027-01-12T15:00:00+01:00' }, end: { dateTime: '2027-01-12T16:00:00+01:00' } }];
  await page.addInitScript(([t]) => {
    localStorage.setItem('preview.pass.google', JSON.stringify({ clientId: 'c.apps.googleusercontent.com', methode: 'fenetre', dossiers: [], compte: { email: 'moi@gmail.com', permissionId: 'P1' } }));
    localStorage.setItem('preview.pass.google.jeton', JSON.stringify({ jeton: 'tok', expiration: t! + 3_000_000, permissionId: 'P1', clientId: 'c.apps.googleusercontent.com' }));
  }, [Date.parse(quand)]);
  await page.route('https://www.googleapis.com/**', async (r) => {
    const q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    try {
      const x = await drive.fetch(q.url(), { method: q.method(), headers: q.headers(), body: q.postDataBuffer() ? new Uint8Array(q.postDataBuffer()!) : undefined });
      await r.fulfill({ status: x.status, headers: { ...Object.fromEntries(x.headers), ...CORS }, body: Buffer.from(await x.arrayBuffer()) });
    } catch { await r.abort().catch(() => undefined); }
  });
  await page.clock.setFixedTime(new Date(quand));
  await page.goto('/#/planning');
  await expect(page.locator('[data-tableau-vide]')).toBeVisible();
  await page.evaluate(async ([nom, l]) => {
    const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open(nom as string); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const t = db.transaction(Object.keys(l), 'readwrite');
    for (const [store, x] of Object.entries(l as Record<string, unknown[]>)) for (const y of x) t.objectStore(store).put(y);
    await new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onabort = () => ko(t.error); });
    db.close();
  }, [BASE, LIGNES] as const);
  if (!drivePret) drive.avant.push(() => 'reseau');
  await page.reload();
  return drive;
}
const revenir = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const ATTENTE = { timeout: 30_000 };
const etat = (page: Page) => page.locator('[data-envoi]');

test('J envoyés dans « Révisions (TEST) », « ✓ », app fermée en plein envoi, effacé à la main, agenda supprimé', async ({ page }, info) => {
  test.setTimeout(120_000);
  const drive = await ouvrir(page, false), g = drive.agenda, perso = structuredClone(g.contenu.primary);
  await expect(etat(page)).toContainText('Tes J seront mis à jour dans « Révisions (TEST) »');
  await page.waitForTimeout(6000);
  expect(g.ecritures).toEqual([]); // sauvegarde pas encore lue : des données plus récentes peuvent arriver du Drive
  // App fermée pendant le premier envoi, puis rouverte.
  g.apres = () => (g.visibles().length >= 4 ? 'reseau' : undefined);
  drive.avant = [];
  await revenir(page);
  await expect.poll(() => g.visibles().length, ATTENTE).toBeGreaterThanOrEqual(4);
  await expect(etat(page)).toContainText(/Envoi de tes J dans « Révisions \(TEST\) » : \d+ sur \d+…/);
  await page.screenshot({ path: info.outputPath('envoi.png') });
  await page.reload();
  g.apres = null;
  await expect(etat(page)).toHaveAttribute('data-envoi', 'a-jour', ATTENTE);
  await expect(etat(page)).toContainText('Tes J sont dans l\'agenda « Révisions (TEST) », mis à jour à 14 h 05.');
  expect(g.site.map((a) => a.summary)).toEqual(['Révisions (TEST)']);
  const objets = g.visibles().map(objetDe);
  expect(new Set(objets).size).toBe(objets.length);
  expect(objets).toEqual(expect.arrayContaining(['a:0', 'b:0', 'a:1', 'b:1', 'a:30', 'b:30']));
  // Dans Google comme à l'écran : mêmes heures.
  await page.screenshot({ path: info.outputPath('a-jour.png'), fullPage: true });
  const ecran = await page.locator('[data-journee] [data-entree]').evaluateAll((l) => l.map((x) => x.querySelector('.heures')!.textContent));
  expect(ecran).toEqual(['16 h – 17 h 30', '17 h 45 – 19 h 15']);
  expect(g.visibles().map(texte).sort().slice(0, 2)).toEqual(['2027-01-12 16:00-17:30 J0 · Sujet fictif a', '2027-01-12 17:45-19:15 J0 · Sujet fictif b']);
  // Un J noté « Fait » : le même événement devient « ✓ ».
  const id = g.visibles().find((e) => objetDe(e) === 'a:0')!.id;
  await page.getByRole('button', { name: 'J0 fait, Sujet fictif a' }).click();
  await page.locator('[data-ressenti] button').first().click();
  await revenir(page); // retour dans l'app : l'envoi part presque tout de suite, au lieu d'une minute
  await expect.poll(() => g.visibles().find((e) => e.id === id)?.summary, ATTENTE).toBe('✓ J0 · Sujet fictif a');
  const fait = (): string => { const e = g.visibles().find((x) => objetDe(x) === 'a:0')!; return `${e.colorId} ${texte(e)}`; };
  expect(fait()).toBe('8 2027-01-12 16:00-17:30 ✓ J0 · Sujet fictif a'); // en gris, à son horaire
  // Effacé dans Google, puis « Tout vérifier ».
  await expect(etat(page)).toHaveAttribute('data-envoi', 'a-jour', ATTENTE);
  const l = g.contenu[g.site[0]!.id!]!, k = l.findIndex((e) => objetDe(e) === 'b:3');
  l[k] = { ...l[k]!, status: 'cancelled' };
  await page.locator('[data-agenda-ligne]').click(); // le détail de l'agenda, replié tant que tout va bien
  await page.getByRole('button', { name: 'Tout vérifier' }).click();
  await expect.poll(() => g.visibles().filter((e) => objetDe(e) === 'b:3').length, ATTENTE).toBe(1);
  // Agenda supprimé : recréé, et dit.
  await expect(etat(page)).toHaveAttribute('data-envoi', 'a-jour', ATTENTE);
  g.supprimerAgenda(g.site[0]!.id!);
  await page.getByRole('button', { name: 'Tout vérifier' }).click();
  await expect(page.locator('[data-envoi-alerte]')).toContainText('le site l\'a recréé', ATTENTE);
  await expect(etat(page)).toHaveAttribute('data-envoi', 'a-jour', ATTENTE);
  expect([g.site.length, new Set(g.visibles().map(objetDe)).size]).toEqual([1, g.visibles().length]);
  expect(fait()).toBe('8 2027-01-12 16:00-17:30 ✓ J0 · Sujet fictif a'); // même après une fermeture, un contrôle et un agenda recréé
  expect(g.contenu.primary).toEqual(perso); // mes événements : jamais touchés
  expect(g.ecritures.every((x) => /\/calendars$|\/calendars\/site\d/.test(x))).toBe(true);
  // Rien de Google dans ce qui est sauvegardé, aucun cours au journal.
  expect(await page.evaluate(() => localStorage.getItem('preview.pass.journal') ?? '')).not.toMatch(/fictif|group\.calendar/i);
});

test('API refusée : dit à l\'écran, aucun essai en boucle ; « Tout vérifier » reprend', async ({ page }) => {
  test.setTimeout(90_000);
  let essais = 0;
  const g = (await ouvrir(page)).agenda;
  g.avant = (m, c) => { if (m !== 'POST' || c !== 'calendars') return undefined; essais++; return { status: 403, body: JSON.stringify({ error: { code: 403, errors: [{ reason: 'insufficientPermissions' }] } }) }; };
  await expect(page.locator('[data-envoi-alerte]')).toContainText('Google n\'a pas donné au site le droit de remplir son agenda', ATTENTE);
  await page.waitForTimeout(2000);
  expect(essais).toBe(1);
  g.avant = null;
  await page.getByRole('button', { name: 'Tout vérifier' }).click();
  await expect(etat(page)).toHaveAttribute('data-envoi', 'a-jour', ATTENTE);
  expect(g.visibles().length).toBeGreaterThan(4);
});

test('retour dans l\'app : rien n\'est envoyé avant que le Drive soit relu', async ({ page }) => {
  test.setTimeout(90_000);
  const g = (await ouvrir(page)).agenda;
  await expect(etat(page)).toHaveAttribute('data-envoi', 'a-jour', ATTENTE);
  let ouvrirPorte = (): void => undefined;
  const porte = new Promise<void>((ok) => { ouvrirPorte = ok; });
  await page.route(/googleapis\.com\/(upload\/)?drive\//, async (r) => { await porte; await r.fallback(); });
  await page.getByRole('button', { name: 'J0 fait, Sujet fictif a' }).click();
  await page.locator('[data-ressenti] button').first().click();
  const n = g.ecritures.length;
  await revenir(page);
  await page.waitForTimeout(8000);
  expect(g.ecritures).toHaveLength(n); // un autre appareil a peut-être envoyé des données plus récentes
  ouvrirPorte();
  await expect.poll(() => g.visibles().find((e) => objetDe(e) === 'a:0')?.summary, ATTENTE).toBe('✓ J0 · Sujet fictif a');
});
