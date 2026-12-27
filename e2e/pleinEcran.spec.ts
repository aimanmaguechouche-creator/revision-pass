import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { autreEtat, montrerBoutons, verifierZones, vraiIpad } from '../tests/aides/zones';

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
const entete = (page: Page) => page.locator('.entete-seance');
const ligne = (page: Page) => page.locator('[data-ligne-progression]');
// Deux vrais appuis du doigt, à `ms` l'un de l'autre.
async function deuxAppuis(page: Page, x: number, y: number, ms = 60, x2 = x, y2 = y): Promise<void> {
  await expect(page.locator('.figee')).toHaveCount(0);
  await page.touchscreen.tap(x, y);
  if (ms) await page.waitForTimeout(ms);
  await page.touchscreen.tap(x2, y2);
}

test('séance : plein écran total, un bouton pour revenir et repartir ; tout revient par tous les chemins ; rien n\'est retenu', async ({ page }) => {
  test.setTimeout(60_000);
  const erreurs = await preparer(page);
  await expect(barre(page)).toBeVisible();
  await lancer(page);
  const bouton = page.locator('[data-plein-ecran]');
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  for (const x of [barre(page), entete(page), page.locator('.avance'), page.locator('.seance-infos')]) await expect(x).toBeHidden();
  await expect(ligne(page)).toBeVisible();
  const grande = await hauteurCarte(page);
  // VoiceOver : un bouton invisible à l'écran.
  const acces = page.getByRole('button', { name: 'Afficher les boutons' });
  expect((await acces.boundingBox())!.width).toBeLessThan(2);
  await acces.focus();
  await page.keyboard.press('Enter');
  await expect(barre(page)).toBeVisible();
  await expect(entete(page)).toBeVisible();
  await expect(ligne(page)).toBeHidden();
  await expect(acces).toHaveCount(0);
  await expect(bouton).toHaveAttribute('aria-label', 'Passer en plein écran');
  // À côté de la flèche de retour, en haut à gauche.
  const [fleche, b] = [(await page.locator('[data-quitter]').boundingBox())!, (await bouton.boundingBox())!];
  expect(b.x - (fleche.x + fleche.width)).toBeLessThan(20);
  expect(grande - await hauteurCarte(page)).toBeGreaterThan(52 + 60); // la carte avait pris la place de la barre et de l'en-tête
  await noter(page, 3); // mon choix tient d'une carte à l'autre
  await expect(page.locator('[data-place]')).toContainText('2 sur 3');
  await expect(barre(page)).toBeVisible();
  await calme(page);
  await bouton.click();
  await expect(entete(page)).toBeHidden();
  await montrerBoutons(page);
  // La flèche, puis la même séance : de nouveau en plein écran.
  await page.locator('[data-quitter]').click();
  await expect(barre(page)).toBeVisible();
  await expect(bouton).toHaveCount(0);
  await lancer(page);
  await expect(entete(page)).toBeHidden();
  await expect(barre(page)).toBeHidden();
  // Le retour de Safari, dans les deux sens.
  await page.goBack();
  await expect(page.locator('[data-ecran="flashcards"]')).toBeVisible();
  await expect(barre(page)).toBeVisible();
  await page.goForward();
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await expect(barre(page)).toBeHidden();
  // La fin : au bilan, tout est là ; une nouvelle séance commence sans.
  await noter(page, 4);
  await noter(page, 4);
  await expect(page.locator('[data-fin-seance]')).toBeVisible();
  await expect(barre(page)).toBeVisible();
  await expect(entete(page)).toBeVisible();
  await expect(bouton).toBeHidden();
  await calme(page);
  await page.locator('[data-nouvelle-seance]').click();
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await expect(entete(page)).toBeHidden();
  await aller(page, '#/cours');
  await expect(barre(page)).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('double appui dans le vide : à gauche, à droite et sous la carte ; rien d\'autre ne compte, aucune carte notée', async ({ page }) => {
  test.setTimeout(60_000);
  await preparer(page);
  await lancer(page);
  await calme(page);
  const montre = async (oui: boolean): Promise<void> => { if (oui) await expect(entete(page)).toBeVisible(); else { await page.waitForTimeout(120); await expect(entete(page)).toBeHidden(); } await expect(barre(page)).toBeVisible({ visible: oui }); };
  const carte = async () => (await page.locator('[data-carte-seance]').boundingBox())!;
  const c = await carte(), mi = c.y + c.height / 2;
  expect(c.x).toBeGreaterThan(48); // de la place pour le doigt, des deux côtés
  const bas = (await page.locator('.seance-bas').boundingBox())!;
  for (const x of [c.x / 2, c.x + c.width + c.x / 2]) {
    await deuxAppuis(page, x, mi);
    await montre(true);
    await deuxAppuis(page, x, mi); // un nouveau double appui : caché de nouveau
    await montre(false);
  }
  await deuxAppuis(page, c.x + 20, bas.y + bas.height / 2); // sous la carte
  await montre(true);
  await autreEtat(page);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('[data-cote="verso"]')).toBeVisible();
  await montre(false);
  const g = c.x / 2;
  await page.touchscreen.tap(g, mi); // un seul appui
  await montre(false);
  await page.waitForTimeout(400);
  await deuxAppuis(page, g, mi, 450); // trop espacés
  await montre(false);
  await page.waitForTimeout(400);
  await deuxAppuis(page, g, mi, 40, 1210 - g, mi); // loin l'un de l'autre
  await montre(false);
  await page.waitForTimeout(400);
  await deuxAppuis(page, g, mi, 40, c.x + 30, mi); // un seul des deux dans le vide
  await montre(false);
  await page.waitForTimeout(400);
  await deuxAppuis(page, c.x + 40, mi); // sur la carte
  await montre(false);
  expect(await page.locator('[data-ligne-progression]').textContent()).toBe('1 / 3'); // rien n'a été noté
  // Entre deux niveaux, puis deux fois sur un niveau : une seule carte notée, l'en-tête ne bouge pas.
  await page.waitForTimeout(400);
  const [n1, n2] = [(await page.locator('[data-niveau="1"]').boundingBox())!, (await page.locator('[data-niveau="2"]').boundingBox())!];
  await deuxAppuis(page, (n1.x + n1.width + n2.x) / 2, n1.y + n1.height / 2);
  await montre(false);
  await expect(ligne(page)).toHaveText('1 / 3');
  await page.waitForTimeout(400);
  await deuxAppuis(page, n2.x + n2.width / 2, n2.y + n2.height / 2);
  await expect(ligne(page)).toHaveText('2 / 3');
  await montre(false);
  await calme(page);
  await expect(ligne(page)).toHaveText('2 / 3');
  // Après « Annuler », la carte est dessinée déjà retournée : entre deux niveaux, toujours rien.
  await montrerBoutons(page);
  await page.locator('[data-annuler-reponse]').click();
  await calme(page);
  await autreEtat(page);
  await page.waitForTimeout(400);
  await page.touchscreen.tap((n1.x + n1.width + n2.x) / 2, n1.y + n1.height / 2);
  await montre(false);
  await calme(page);
  await expect(ligne(page)).toHaveText('1 / 3');
  // Au clavier.
  await page.keyboard.press('Escape');
  await montre(true);
  await page.keyboard.press('Escape');
  await montre(false);
});

test('ligne de progression : elle avance avec chaque carte, recule avec « Annuler », dit le tour, ne prend aucun appui', async ({ page }) => {
  await preparer(page);
  await lancer(page);
  const largeur = (): Promise<number> => page.locator('.ligne-trait span').evaluate((e) => Math.round(100 * parseFloat((e as HTMLElement).style.width) / 100));
  await expect(ligne(page)).toHaveText('1 / 3');
  await expect(ligne(page)).toHaveAttribute('aria-label', 'Carte 1 sur 3');
  expect(await largeur()).toBe(0);
  const r = (await ligne(page).boundingBox())!;
  expect(r.y).toBeLessThan(60);
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x!, y!)?.closest('[data-ligne-progression]'), [r.x + r.width / 2, r.y + r.height / 2])).toBe(false);
  expect(await page.locator('.ligne-trait').evaluate((e) => [e.getBoundingClientRect().height, getComputedStyle(e).backgroundColor, getComputedStyle(e.firstElementChild!).backgroundColor])).toEqual([4, 'rgb(34, 43, 71)', 'rgb(143, 220, 255)']);
  await noter(page, 1);
  await expect(ligne(page)).toHaveText('2 / 3');
  expect(await largeur()).toBe(33);
  await montrerBoutons(page);
  await page.locator('[data-annuler-reponse]').click();
  await calme(page);
  await autreEtat(page);
  await expect(ligne(page)).toHaveText('1 / 3');
  await page.locator('[data-niveau="1"]').click();
  await noter(page, 2);
  await noter(page, 4);
  await expect(page.locator('[data-tour-suivant]')).toBeVisible(); // fin du tour : toujours en plein écran
  await expect(entete(page)).toBeHidden();
  await expect(ligne(page)).toHaveText('3 / 3');
  await calme(page);
  await page.locator('[data-tour-suivant]').click();
  await expect(ligne(page)).toHaveText('Tour 2 · 1 / 2');
  await expect(ligne(page)).toHaveAttribute('aria-label', 'Tour 2, carte 1 sur 2');
});

test('modifier une carte, carte supprimée : l\'en-tête revient tout seul, puis repart ; après mon double appui, il reste caché', async ({ page }) => {
  await preparer(page);
  await lancer(page);
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-modifier]').click();
  await expect(entete(page)).toBeVisible();
  await expect(barre(page)).toBeHidden();
  await page.locator('[data-annuler-carte]').click();
  await expect(entete(page)).toBeHidden();
  await calme(page);
  await page.locator('[data-supprimer]').click();
  await expect(page.locator('[data-remettre]')).toBeVisible();
  await expect(entete(page)).toBeVisible();
  await expect(barre(page)).toBeVisible();
  await autreEtat(page); // je le cache quand même
  await expect(entete(page)).toBeHidden();
  await expect(page.locator('[data-remettre]')).toBeVisible();
  await page.locator('[data-remettre]').click();
  await expect(page.locator('[data-remettre]')).toHaveCount(0);
  await expect(entete(page)).toBeHidden();
});

test('en pleine séance, une réponse qui n\'est pas enregistrée : l\'en-tête et la barre reviennent avec le message', async ({ page }) => {
  await preparer(page);
  await lancer(page);
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await expect(entete(page)).toBeHidden();
  // La séance a changé ailleurs entre-temps : la réponse est refusée.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('revision-pass-preview'); r.onsuccess = () => ok(r.result); });
    const t = db.transaction('seances', 'readwrite'), m = t.objectStore('seances');
    const l = await new Promise<{ id: string; ms: number }[]>((ok) => { const r = m.getAll(); r.onsuccess = () => ok(r.result as never); });
    for (const x of l) m.put({ ...x, ms: x.ms + 1 });
    await new Promise<void>((ok) => { t.oncomplete = () => ok(); });
    db.close();
  });
  await calme(page);
  await page.locator('[data-niveau="4"]').click();
  await expect(entete(page)).toBeVisible();
  await expect(barre(page)).toBeVisible();
  await expect(page.locator('[data-erreur-seance]')).toBeVisible();
});

test('sauvegarde bloquée, lecture seule : l\'en-tête et la barre reviennent tout seuls, avec leur nuage rouge', async ({ page, context }) => {
  await preparer(page);
  await lancer(page);
  await expect(entete(page)).toBeHidden();
  // Second onglet du site : lecture seule, la sauvegarde est bloquée.
  const autre = await context.newPage();
  await autre.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await autre.goto(page.url());
  await expect(autre.locator('[data-lecture-seule]')).toBeVisible();
  await expect(entete(autre)).toBeVisible();
  await expect(barre(autre)).toBeVisible();
  await expect(autre.locator('[data-nuage]')).toHaveAttribute('data-etat', 'bloquee');
  await verifierZones(autre, 'séance sauvegarde bloquée');
});

// Bug vu sur l'iPad : le titre était coupé sous la bande « VERSION DE TEST », les marges de l'iPad n'étaient pas comptées.
test('au format d\'un vrai iPad en paysage, la carte remplit la place et l\'écran ne défile jamais', async ({ page }) => {
  await preparer(page);
  await lancer(page);
  await expect(page.locator('.carte-seance')).toBeVisible(); // sinon, l'appui part parfois avant que la séance soit ouverte
  for (const [ipad, maj, visible] of [[true, false, false], [true, false, true], [true, true, false], [true, true, true], [false, true, true]] as const) {
    await vraiIpad(page, ipad);
    await page.evaluate((v) => { document.querySelector<HTMLElement>('.bandeau-maj')!.hidden = !v; }, maj);
    if ((await barre(page).isVisible()) !== visible) await autreEtat(page);
    const m = await page.evaluate(() => {
      const r = (s: string): DOMRect => document.querySelector(s)!.getBoundingClientRect();
      const c = document.querySelector('.centre')!;
      return { defile: c.scrollHeight - c.clientHeight, titre: (document.querySelector('.plein-total') ? r('.ligne-progression') : r('h1')).top - r('.centre').top, vide: r('.centre').bottom - r('.seance-bas').bottom, carte: r('.carte-seance').height };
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
  await page.locator('[data-voir-corbeille="corbeille"]').click();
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
