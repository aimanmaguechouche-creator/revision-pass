import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { verifierZones, vraiIpad } from '../tests/aides/zones';

// Demandes du 26/12/2026 après l'essai sur l'iPad : une séance s'ouvre sans la barre du bas, la carte remplit l'écran sans jamais défiler, et les
// formules sont dessinées partout où une question s'affiche. Cartes inventées. Outil réutilisable : src/ui/pleinEcran.ts.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const FORMULE = `Que vaut $P(A \\cap B)$ pour deux événements inventés${', et pour deux autres'.repeat(9)} ?`; // trop longue pour une ligne
const CARTES = ['a', 'b', 'c'].map((id) => carteDe(id, { matiere: 'biostat', recto: FORMULE }));
async function preparer(page: Page): Promise<string[]> {
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await page.clock.setFixedTime(new Date('2027-01-12T18:00:00Z'));
  await page.goto('/#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toBeVisible();
  await page.evaluate(async (l) => {
    const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open('revision-pass-preview'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const t = db.transaction('flashcards', 'readwrite');
    for (const c of l) t.objectStore('flashcards').put(c);
    await new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onabort = () => ko(t.error); });
    db.close();
  }, CARTES);
  await page.reload();
  return erreurs;
}
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); await page.waitForTimeout(80); };
const calme = (page: Page): Promise<void> => page.waitForTimeout(420);
const barre = (page: Page) => page.locator('.nav');
const hauteurCarte = async (page: Page): Promise<number> => (await page.locator('[data-carte-seance]').boundingBox())!.height;
async function noter(page: Page, n: number): Promise<void> {
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator(`[data-niveau="${n}"]`).click();
}
const lancer = (page: Page) => page.locator('[data-lancer-chapitre="biostat:1"]').click();

test('séance : sans la barre du bas, un bouton la fait revenir et repartir ; elle revient par tous les chemins ; rien n\'est retenu', async ({ page }) => {
  test.setTimeout(60_000);
  const erreurs = await preparer(page);
  await expect(barre(page)).toBeVisible();
  await lancer(page);
  const bouton = page.locator('[data-plein-ecran]');
  await expect(bouton).toHaveAttribute('aria-label', 'Afficher la barre du bas');
  await expect(barre(page)).toBeHidden();
  // À côté de la flèche de retour, en haut à gauche.
  const [fleche, b] = [(await page.locator('[data-quitter]').boundingBox())!, (await bouton.boundingBox())!];
  expect(b.x - (fleche.x + fleche.width)).toBeLessThan(20);
  const grande = await hauteurCarte(page);
  await bouton.click();
  await expect(barre(page)).toBeVisible();
  await expect(bouton).toHaveAttribute('aria-label', 'Cacher la barre du bas');
  expect(grande - await hauteurCarte(page)).toBe(52); // la carte a pris toute la place de la barre
  await noter(page, 3); // mon choix tient d'une carte à l'autre
  await expect(page.locator('[data-place]')).toContainText('2 sur 3');
  await expect(barre(page)).toBeVisible();
  // La flèche, puis la même séance : de nouveau en plein écran.
  await page.locator('[data-quitter]').click();
  await expect(barre(page)).toBeVisible();
  await expect(bouton).toHaveCount(0);
  await lancer(page);
  await expect(barre(page)).toBeHidden();
  // Le retour de Safari, dans les deux sens.
  await page.goBack();
  await expect(page.locator('[data-ecran="flashcards"]')).toBeVisible();
  await expect(barre(page)).toBeVisible();
  await page.goForward();
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await expect(barre(page)).toBeHidden();
  // La fin : au bilan, la barre est là ; une nouvelle séance commence sans elle.
  await noter(page, 4);
  await noter(page, 4);
  await expect(page.locator('[data-fin-seance]')).toBeVisible();
  await expect(barre(page)).toBeVisible();
  await expect(bouton).toBeHidden();
  await calme(page);
  await page.locator('[data-nouvelle-seance]').click();
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await expect(barre(page)).toBeHidden();
  await aller(page, '#/cours');
  await expect(barre(page)).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('sauvegarde bloquée, barre cachée : un petit nuage rouge dans l\'en-tête, un appui la fait revenir', async ({ page, context }) => {
  await preparer(page);
  await lancer(page);
  await expect(page.locator('[data-plein-ecran]')).toBeVisible();
  await expect(page.locator('[data-nuage-bloque]')).toBeHidden();
  // Second onglet du site : lecture seule, la sauvegarde est bloquée.
  const autre = await context.newPage();
  await autre.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await autre.goto(page.url());
  await expect(autre.locator('[data-lecture-seule]')).toBeVisible();
  const nuage = autre.locator('[data-nuage-bloque]');
  await expect(nuage).toBeVisible();
  await verifierZones(autre, 'séance sauvegarde bloquée');
  await nuage.click();
  await expect(barre(autre)).toBeVisible();
  await expect(nuage).toBeHidden(); // le nuage de la barre suffit
  await expect(autre.locator('[data-nuage]')).toHaveAttribute('data-etat', 'bloquee');
});

// Bug vu sur l'iPad : le titre était coupé sous la bande « VERSION DE TEST », les marges de l'iPad n'étaient pas comptées.
test('au format d\'un vrai iPad en paysage, la carte remplit la place et l\'écran ne défile jamais', async ({ page }) => {
  await preparer(page);
  await lancer(page);
  for (const [ipad, maj, visible] of [[true, false, false], [true, false, true], [true, true, false], [true, true, true], [false, true, true]] as const) {
    await vraiIpad(page, ipad);
    await page.evaluate((v) => { document.querySelector<HTMLElement>('.bandeau-maj')!.hidden = !v; }, maj);
    if ((await barre(page).isVisible()) !== visible) await page.locator('[data-plein-ecran]').click();
    const m = await page.evaluate(() => {
      const r = (s: string): DOMRect => document.querySelector(s)!.getBoundingClientRect();
      const c = document.querySelector('.centre')!;
      return { defile: c.scrollHeight - c.clientHeight, titre: r('h1').top - r('.centre').top, vide: r('.centre').bottom - r('.seance-bas').bottom, carte: r('.carte-seance').height };
    });
    const cas = JSON.stringify({ ipad, maj, visible });
    expect(m.defile, cas).toBe(0);
    expect(m.titre, cas).toBeGreaterThan(0);
    expect(m.vide, cas).toBeLessThan(30); // toute la place est prise
    expect(m.carte, cas).toBeGreaterThan(300);
  }
});

// La barre revient toute seule au bilan, là où étaient les boutons : le second appui d'un double appui ne doit pas ouvrir un onglet.
test('double appui sur la dernière carte : le bilan reste à l\'écran', async ({ page }) => {
  await preparer(page);
  await lancer(page);
  await noter(page, 4);
  await noter(page, 4);
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  // Le second appui part dès que la barre est là, sur un onglet.
  await page.evaluate(() => {
    const w = window as never as { touche: string };
    new MutationObserver((_, o) => {
      const l = document.querySelector('[data-nav="qcm"]')!, r = l.getBoundingClientRect();
      if (!r.width) return;
      o.disconnect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)!;
      w.touche = l.contains(t) ? 'onglet' : 'rien';
      (t as HTMLElement).click();
    }).observe(document.querySelector('.coque')!, { attributes: true, childList: true, subtree: true });
  });
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-fin-seance]')).toBeVisible();
  expect(await page.evaluate(() => (window as never as { touche: string }).touche)).toBe('rien');
  await calme(page);
  await expect(page.locator('[data-fin-seance]')).toBeVisible();
  await page.locator('[data-nav="qcm"]').click(); // ensuite, la barre répond
  await expect(page).toHaveURL(/#\/qcm$/);
});

test('deux phrases sous les boutons : jamais l\'une sur l\'autre', async ({ page }) => {
  await preparer(page);
  await lancer(page);
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  const [un, deux] = await page.evaluate(() => ['Déjà notée aujourd\'hui, phrase inventée.', 'Pas enregistré, phrase inventée.'].map((t) => {
    const p = document.createElement('p'); p.className = 'detail seance-note'; p.textContent = t; document.querySelector('.seance-corps')!.append(p);
    return p;
  }).map((x) => { const r = x.getBoundingClientRect(); return [r.top, r.bottom]; }));
  expect(deux![0]).toBeGreaterThanOrEqual(un![1]!);
});

test('formules : « Dernière réponse » et la corbeille les dessinent, sur une seule ligne coupée', async ({ page }) => {
  await preparer(page);
  await aller(page, '#/flashcards/biostat/1');
  await page.locator('[data-carte="b"] [data-supprimer]').click();
  await aller(page, '#/reglages/sauvegardes');
  const uneLigne = async (sel: string): Promise<void> => {
    const x = page.locator(sel).first();
    await expect(x.locator('[data-formule="dessinee"] math')).toBeVisible();
    await expect(x).toContainText('Que vaut');
    await expect(x).not.toContainText('$');
    expect(await x.evaluate((e) => ({ coupee: e.scrollWidth > e.clientWidth, h: e.getBoundingClientRect().height < 40 ? 'une ligne' : e.getBoundingClientRect().height, l: [e.scrollWidth, e.clientWidth] }))).toMatchObject({ coupee: true, h: 'une ligne' }); // coupée, une ligne
  };
  await uneLigne('[data-supprimee] .coupe');
  await aller(page, '#/flashcards');
  await lancer(page);
  await noter(page, 3);
  await noter(page, 3);
  await expect(page.locator('[data-fin-seance]')).toBeVisible();
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-derniere-reponse]')).toContainText('Dernière réponse : Maîtrisé · Que vaut');
  await uneLigne('[data-derniere-reponse] .coupe');
});
