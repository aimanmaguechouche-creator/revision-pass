import { expect, test, type Page } from '@playwright/test';
import { ecrireBase, preparer } from '../tests/aides/planning';
import { aller, preparer as avecPdf } from '../tests/aides/qcmPage';
import { question } from '../tests/aides/qcm';
import type { Question } from '../src/domain/questions';
import { verifierZones } from '../tests/aides/zones';

// Retour de l'iPad du 02/01/2027 : une question (énoncé, propositions, boutons) et sa correction tiennent sur l'écran, en plein écran ou non, le plus grand possible.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const MOTS = 'une phrase inventée qui parle de girafes imaginaires, de leurs taches et de la couleur du ciel au petit matin ';
const long = (n: number): string => MOTS.repeat(9).slice(0, n);
const ENONCE = 'Parmi les propositions suivantes, laquelle (lesquelles) est (sont) exacte(s) ?';
const faire = (n: number, enonce: string, item: number, just: number): Question => question({
  id: `bca:2025:${n}`, n, enonce, detail: 'AC', items: [...'ABCDE'].map((l) => ({ l, t: `${l} ${long(item)}`, v: l === 'A' || l === 'C', ...(just ? { j: long(just) } : {}) })) });
// 1 : courte (ma référence) ; 2 : ordinaire ; 3 : longue, avec de longues explications ; 4 : trop longue pour tout écran.
const QS = [faire(1, ENONCE, 35, 0), faire(2, ENONCE, 120, 60), faire(3, `${long(260)}. ${ENONCE}`, 230, 120), faire(4, long(900), 900, 500)];
const seance = (se: string, i: number, vues: number[] = []) => ({ id: se, k: 's', m: 'bca', titre: 'Chapitre inventé', doc: null, qs: QS.map((q) => q.id), i, mode: 'direct', cas: { [QS[i]!.id]: { c: 'AB', h: '' } }, vues: vues.map((v) => QS[v]!.id), debut: 1, dernier: 1, ms: 0, fin: null });
const reponse = (se: string, i: number) => ({ id: `${se}:${QS[i]!.id}`, k: 'r', question: QS[i]!.id, m: 'bca', se, d: 1, c: 'AB', h: 'A', rep: 'AC' });

const mesure = (page: Page) => page.evaluate(async () => {
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); // l'image suivante : la place est remesurée avant qu'elle soit montrée
  const c = document.querySelector('.centre')!, px = (s: string): number => parseFloat(getComputedStyle(document.querySelector(s)!).fontSize), bas = document.querySelector('.qcm-bas')!.getBoundingClientRect();
  const nav = document.querySelector('.nav')!.getBoundingClientRect(), limite = nav.height ? nav.top : innerHeight;
  const coupes = [...document.querySelectorAll('.qcm-prop, .qcm-enonce')].filter((x) => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1).length;
  return { defile: c.scrollHeight - c.clientHeight, texte: px('.qcm-texte'), boutons: bas.bottom <= limite + 1 && bas.top > 0, reste: Math.round(limite - bas.bottom), coupes };
});
// Une séance neuve à chaque fois : la réponse d'une autre ne montrerait que la correction.
let nombre = 0;
const ouvrir = async (page: Page, i: number, corrigee: boolean): Promise<void> => {
  const se = `s${++nombre}`;
  await ecrireBase(page, { reponses: [seance(se, i, corrigee ? [i] : []), ...(corrigee ? [reponse(se, i)] : [])] } as never);
  await aller(page, `#/qcm/seance/${se}`);
  await page.reload();
  await expect(page.locator(corrigee ? '[data-correction]' : '[data-question]')).toBeVisible();
};

test('question et correction : tout tient sans défiler, en plein écran et hors plein écran, sur chaque iPad', async ({ page }) => {
  test.setTimeout(120_000);
  await preparer(page, '2027-01-12T13:05:00Z', { questions: QS } as never);
  const tailles: Record<string, number> = {};
  for (const [w, hh] of [[1210, 834], [1080, 810], [834, 1210]] as const) {
    await page.setViewportSize({ width: w, height: hh });
    for (const corrigee of [false, true]) for (const i of [0, 1, 2]) {
      await ouvrir(page, i, corrigee);
      const plein = await mesure(page);
      await page.keyboard.press('Escape');
      await expect(page.locator('.nav')).toBeVisible();
      const petit = await mesure(page);
      const nom = `${w} question ${i + 1}${corrigee ? ' corrigée' : ''}`;
      for (const [mode, m] of [['plein écran', plein], ['hors plein écran', petit]] as const) {
        expect([m.defile, m.boutons, m.coupes], `${nom}, ${mode} ${JSON.stringify(m)}`).toEqual([0, true, 0]);
        expect(m.texte, nom).toBeGreaterThanOrEqual(14);
        expect(m.reste, `${nom}, ${mode} : toute la hauteur sert`).toBeLessThan(40);
      }
      expect(petit.texte, nom).toBeLessThanOrEqual(plein.texte);
      tailles[nom] = plein.texte; tailles[`${nom} petit`] = petit.texte;
    }
  }
  expect(tailles['1210 question 1']).toBe(19); // ma référence ne change pas
  expect(tailles['1210 question 3 corrigée petit']).toBeLessThan(tailles['1210 question 3 corrigée']!); // chaque mode à sa place
  // De retour en plein écran : de nouveau la grande taille.
  await page.setViewportSize({ width: 1210, height: 834 });
  await ouvrir(page, 2, false);
  const avant = await mesure(page);
  await page.keyboard.press('Escape');
  await verifierZones(page, 'QCM réduit, hors plein écran');
  await page.keyboard.press('Escape');
  await expect(page.locator('.nav')).toBeHidden();
  expect((await mesure(page)).texte).toBe(avant.texte);
});

test('beaucoup trop longue : le texte reste lisible, la page défile, rien ne recouvre les propositions', async ({ page }) => {
  await preparer(page, '2027-01-12T13:05:00Z', { questions: QS } as never);
  await ouvrir(page, 3, false);
  const m = await mesure(page);
  expect(m.defile).toBeGreaterThan(0);
  expect(m.texte).toBe(14);
  await page.locator('.centre').evaluate((x) => x.scrollTo(0, x.scrollHeight));
  await expect(page.locator('[data-proposition="E"]')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-valider]')).toBeInViewport({ ratio: 1 });
  await verifierZones(page, 'QCM trop long');
  await page.locator('[data-proposition="E"]').click();
  await expect(page.locator('[data-proposition="E"]')).toHaveAttribute('aria-pressed', 'true');
});

test('question en image : réduite pour tenir, touchée elle s’agrandit, refermée elle revient', async ({ page }) => {
  test.setTimeout(120_000);
  await avecPdf(page);
  await aller(page, '#/qcm');
  await page.locator('[data-puce-matiere="biostat"]').click();
  await page.locator('[data-document]').click();
  await expect(page.locator('[data-annee]')).toHaveCount(1, { timeout: 30_000 });
  const lire = (): Promise<Question> => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, ko) => { void indexedDB.databases().then((l) => { const r = indexedDB.open(l.map((x) => x.name!).find((x) => /pass/i.test(x)) ?? l[0]!.name!); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); });
    return new Promise((ok) => { const r = db.transaction('questions').objectStore('questions').get('biostat:2012:2'); r.onsuccess = () => { db.close(); ok(r.result); }; });
  });
  const q = await lire();
  // Un énoncé haut comme un tiers de page : à la plus grande taille, il ne tiendrait pas.
  const z = q.zones[0]!, grande: Question = { ...q, zones: [{ ...z, x0: 40, x1: 555, y0: 480, y1: 760 }] };
  const s = (o: object) => ({ id: 's1', k: 's', m: 'biostat', titre: 'Loi inventée', doc: null, qs: [q.id], i: 0, mode: 'direct', cas: { [q.id]: { c: 'A', h: '' } }, vues: [], debut: 1, dernier: 1, ms: 0, fin: null, ...o });
  await ecrireBase(page, { questions: [grande], reponses: [s({})] } as never);
  await page.evaluate(() => { location.hash = '#/qcm/seance/s1'; });
  await page.reload();
  const image = page.locator('[data-agrandir] img'), large = (): Promise<number> => image.evaluate((x) => x.getBoundingClientRect().width);
  await expect(image).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await mesureImage(page)).defile).toBe(0);
  const plein = await large();
  expect(plein).toBeGreaterThan(515 * 1.15 - 2);
  expect((await mesureImage(page)).boutons).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.nav')).toBeVisible();
 
  const m = await mesureImage(page), petite = await large();
  expect([m.defile, m.boutons]).toEqual([0, true]);
  expect(petite).toBeLessThan(plein);
  await verifierZones(page, 'QCM en image, hors plein écran');
  await page.locator('[data-agrandir]').click();
  const d = page.locator('[data-image-grande]');
  await expect(d).toBeVisible();
  expect((await d.locator('img').boundingBox())!.width).toBeGreaterThan(petite * 1.4);
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await expect(page.locator('.nav')).toBeVisible(); // Échap n'a fermé que l'image
  await page.locator('[data-agrandir]').click();
  await d.click({ position: { x: 200, y: 200 } });
  await expect(d).toHaveCount(0);
  await expect(page.locator('[data-proposition="A"]')).toHaveAttribute('aria-pressed', 'true'); // rien d'autre n'a été touché
  await page.locator('[data-valider]').click();
  await expect(page.locator('[data-correction]')).toBeVisible();
  await expect(page.locator('.qcm-bas [data-terminer]')).toBeInViewport({ ratio: 1 });
});
const mesureImage = (page: Page) => page.evaluate(async () => { await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const c = document.querySelector('.centre')!, b = document.querySelector('.qcm-bas')!.getBoundingClientRect(), n = document.querySelector('.nav')!.getBoundingClientRect(); return { defile: c.scrollHeight - c.clientHeight, boutons: b.bottom <= (n.height ? n.top : innerHeight) + 1 }; });
