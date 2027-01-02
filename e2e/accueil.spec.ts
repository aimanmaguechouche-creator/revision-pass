import { expect, test, type Locator, type Page } from '@playwright/test';
import { avecAgenda, chargee, COURS, erreurs, FAIT, LIGNE, MARDI, TUTORAT } from '../tests/aides/agenda';
import { lireBase } from '../tests/aides/planning';
import { montrerBoutons, verifierZones } from '../tests/aides/zones';
import { FauxAgenda } from '../tests/aides/fauxAgenda';

// Étape 15 : le pense-bête et l'accueil. Tout est inventé ; Google Agenda est un faux. Mardi 12 janvier 2027, 14 h 05.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
test.afterEach(() => { expect(erreurs).toEqual([]); });

const CAPTURES = process.env.CAPTURES;
const ipad = async (page: Page): Promise<void> => { await page.addStyleTag({ content: ':root { --marge-haut: 24px; --marge-bas: 20px; }' }); };
const accueil = async (page: Page): Promise<void> => { await page.evaluate(() => { location.hash = '#/accueil'; }); await expect(page.locator('[data-pense-bete]')).toBeVisible(); await ipad(page); };
const capture = async (page: Page, nom: string): Promise<void> => { if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${nom}.png` }); };

test('l\'accueil : agenda du jour, grand bloc, trois petits blocs, pense-bête', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await capture(page, 'accueil');
});

const note = (page: Page, texte: string) => page.locator('[data-note]', { hasText: texte });
const fenetre = (page: Page) => page.locator('[data-fenetre="note"]');
async function ajouter(page: Page, texte: string, quand: 'sans' | 'auj' | 'demain' = 'sans'): Promise<void> {
  await page.locator('[data-ajouter-note]').click();
  await page.locator('[data-texte-note]').fill(texte);
  await fenetre(page).locator(`[data-quand="${quand}"]`).click();
  await page.locator('[data-valider-note]').click();
  await expect(fenetre(page)).toHaveCount(0);
}
const textes = (page: Page): Promise<string[]> => page.locator('[data-note] > span').allTextContents();

test('pense-bête : 0, 4 et 9 notes ; ajouter, modifier, « Fait », « Annuler », « Remettre » ; la réouverture les garde', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await expect(page.locator('[data-notes="0"]')).toBeVisible();
  await expect(page.locator('[data-aucune-alerte]')).toHaveText('Rien à signaler');
  // Texte vide : rien n'est ajouté.
  await page.locator('[data-ajouter-note]').click();
  await expect(page.locator('[data-fenetre="note"] h2')).toHaveText('Nouvelle note');
  await page.locator('[data-texte-note]').fill('   ');
  await page.locator('[data-valider-note]').click();
  await expect(page.locator('[data-notes="0"]')).toBeVisible();
  await ajouter(page, 'Rendre un livre inventé', 'auj');
  await ajouter(page, 'Revoir un plexus inventé', 'demain');
  await ajouter(page, 'Demander la correction inventée');
  await ajouter(page, 'Imprimer un TD inventé');
  // La nouvelle arrive en premier ; 3 par ligne ; la date du jour est en gras.
  expect(await textes(page)).toEqual(['Imprimer un TD inventé', 'Demander la correction inventée', 'Revoir un plexus inventé', 'Rendre un livre inventé']);
  const tops = await page.locator('[data-note]').evaluateAll((l) => l.map((x) => (x as HTMLElement).offsetTop));
  expect([tops[0] === tops[2], tops[3]! > tops[0]!]).toEqual([true, true]);
  await expect(note(page, 'Rendre un livre').locator('small')).toHaveText('Aujourd\'hui');
  await expect(note(page, 'Rendre un livre').locator('small')).toHaveClass(/gras/);
  await expect(note(page, 'plexus').locator('small')).toHaveText('Demain');
  await expect(note(page, 'plexus').locator('small')).not.toHaveClass(/gras/);
  expect(await page.evaluate(() => document.fonts.check('17px "Patrick Hand"'))).toBe(true);
  await capture(page, 'notes-4');
  // Toucher : la même fenêtre, remplie.
  await note(page, 'Imprimer').click();
  await expect(page.locator('[data-texte-note]')).toHaveValue('Imprimer un TD inventé');
  await expect(page.locator('[data-valider-note]')).toHaveText('Enregistrer');
  await page.locator('[data-texte-note]').fill('Imprimer le TD d\'optique inventé');
  await page.locator('[data-valider-note]').click();
  await expect(note(page, 'optique')).toBeVisible();
  // « Fait » puis « Annuler ».
  await note(page, 'optique').click();
  await page.locator('[data-note-faite]').click();
  await expect(page.locator('[data-note]')).toHaveCount(3);
  await page.locator('[data-message-annulable] button').click();
  await expect(page.locator('[data-note]')).toHaveCount(4);
  // « Fait », puis « Remettre » depuis la fenêtre « Pense-bête ».
  await note(page, 'optique').click();
  await page.locator('[data-note-faite]').click();
  await page.locator('[data-tout-voir]').click();
  await capture(page, 'fenetre-pense-bete');
  await page.locator('[data-remettre]').click();
  await expect(page.locator('[data-remettre]')).toHaveCount(0);
  await page.locator('[data-fermer-fenetre]').click();
  expect((await textes(page))[0]).toBe('Imprimer le TD d\'optique inventé');
  for (let i = 5; i <= 9; i++) await ajouter(page, `Note inventée ${i}`);
  await expect(page.locator('[data-notes="9"]')).toBeVisible();
  const mots = await page.locator('.mots').evaluate((x) => [x.clientHeight, x.scrollHeight]);
  expect(mots[1]!).toBeGreaterThan(mots[0]!); // au-delà de 6, le bloc défile
  expect(mots[0]!).toBeGreaterThanOrEqual(200); // six notes visibles
  await capture(page, 'notes-9');
  await page.reload();
  await expect(page.locator('[data-notes="9"]')).toBeVisible();
});

test('pense-bête : un enregistrement refusé est dit, mon texte reste', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await page.evaluate(() => {
    const ouvrir = IDBDatabase.prototype.transaction;
    (window as unknown as { refus: boolean }).refus = true;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, s: string | string[], m?: IDBTransactionMode, o?: IDBTransactionOptions) {
      if (m === 'readwrite' && [s].flat().includes('reglages') && (window as unknown as { refus: boolean }).refus) throw new DOMException('plein', 'QuotaExceededError');
      return ouvrir.call(this, s, m, o);
    };
  });
  await page.locator('[data-ajouter-note]').click();
  await page.locator('[data-texte-note]').fill('Texte que je ne veux pas perdre');
  await page.locator('[data-valider-note]').click();
  await expect(page.locator('[data-erreur-note]')).toContainText('Pas enregistré');
  await expect(page.locator('[data-texte-note]')).toHaveValue('Texte que je ne veux pas perdre');
  await page.evaluate(() => { (window as unknown as { refus: boolean }).refus = false; });
  await page.locator('[data-valider-note]').click();
  await expect(note(page, 'pas perdre')).toBeVisible();
  erreurs.length = 0; // l'erreur consignée par le site est voulue ici
});

test('alertes : titre et détail, 3 au plus puis « + N autres », chacune ouvre le Planning au bon endroit', async ({ page }) => {
  const d = chargee();
  d.reglages!.push(TUTORAT('t2', 'colle', 'biophysique', '2027-01-13', 15 * 60));
  d.jours!.push(FAIT('a', 0, '2027-01-11', { s: null, ms: 60_000 }));
  d.lignes!.push({ ...LIGNE('p', '2027-01-11', { titre: 'Cytosquelette inventé', c: 3, ed: '2025-2026', attente: false, conf: 'page' }), pages: [{ fichier: 'p1', md5: 'mp1', ed: '2025-2026', de: 5, a: 6 }] });
  await avecAgenda(page, MARDI, new FauxAgenda(), d);
  await accueil(page);
  await expect(page.locator('.acc-alertes .al b')).toHaveText(['Colle de Biophysique demain', 'Ton niveau manque', 'Jusqu\'à quelle page ?']);
  await expect(page.locator('.acc-alertes .al span')).toHaveText(['15 h', 'J0 Radioactivité inventée, fait hier', 'Lois fictives · B, hier']);
  await capture(page, 'alertes');
  await page.locator('[data-alerte-genre="colle"]').first().click();
  await expect(page.locator('[data-jours-suivants="2027-01-13"]')).toBeVisible();
  await expect(page.locator('[data-detail-jour="tut:t2"]')).toBeVisible();
  await accueil(page);
  await page.locator('[data-alerte-genre="ressenti"]').click();
  await expect(page.locator('[data-sans-ressenti]')).toBeInViewport();
  await accueil(page);
  await page.locator('[data-alerte-genre="completer"]').click();
  await expect(page.locator('[data-jusqua-page="p"]')).toBeInViewport();
});

const grand = (page: Page) => page.locator('[data-grand]');
const blocs = (page: Page) => page.locator('[data-bloc-acc]');

test('agenda du jour : journée de 12 blocs, le bloc en cours est visible, flèches jamais avant aujourd\'hui, toucher ouvre le Planning', async ({ page }) => {
  const d = chargee();
  const semaine = d.reglages!.find((x) => x.id === 'edt:2027-01-11') as { valeur: { cours: unknown[] } };
  for (let i = 0; i < 8; i++) semaine.valeur.cours.push(COURS('2027-01-12', 420 + i * 45, 450 + i * 45, `Cours de remplissage ${i}`, 'bca', { valide: true }));
  await avecAgenda(page, MARDI, new FauxAgenda(), d);
  await accueil(page);
  expect(await blocs(page).count()).toBeGreaterThanOrEqual(12);
  const zone = page.locator('[data-defile-acc="agenda"]');
  expect(await zone.evaluate((x) => [x.scrollHeight > x.clientHeight, x.scrollTop > 0])).toEqual([true, true]);
  await expect(page.locator('[data-encours]')).toBeInViewport();
  await capture(page, 'agenda-12');
  await expect(page.locator('[data-jour-avant]')).toBeDisabled();
  await page.locator('[data-jour-apres]').click();
  await expect(page.locator('[data-agenda-jour="1"] h2')).toHaveText('Mercredi 13 janv.');
  await expect(grand(page)).toContainText('J0 · Radioactivité'); // le grand bloc reste sur aujourd'hui
  await page.locator('[data-jour-aujourdhui]').click();
  await expect(page.locator('[data-agenda-jour="0"]')).toBeVisible();
  await page.locator('[data-encours]').click();
  await expect(page.locator('[data-ecran="planning"] [data-detail-jour="j:a:0"]')).toBeVisible();
  await accueil(page);
  await page.locator('[data-jour-apres]').click();
  await page.locator('[data-bloc-acc="cours:2027-01-13T480"]').click();
  await expect(page.locator('[data-jours-suivants="2027-01-13"]')).toBeVisible();
  await expect(page.locator('[data-detail-jour="edt:2027-01-13T480"]')).toBeVisible();
});

test('grand bloc, petits blocs ; « Commencer » puis retour : « ‹ Accueil », le travail commencé revient en « Reprendre »', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await expect(page.locator('[data-mes-j]')).toContainText('0 sur 3');
  await expect(page.locator('[data-cartes-revoir="3"]')).toBeVisible();
  await expect(page.locator('[data-concours]')).toContainText('J-111 avant le 3 mai');
  await expect(page.locator('[data-barre]')).toHaveCount(8);
  await expect(page.locator('.barres .sans-score')).toHaveCount(6);
  await page.locator('[data-reviser]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-cote="verso"]')).toHaveCount(0);
  await montrerBoutons(page);
  await expect(page.locator('[data-quitter]')).toContainText('Accueil');
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-ecran="accueil"]')).toBeVisible();
  await expect(grand(page)).toContainText('Commencé, à reprendre');
  await expect(grand(page)).toContainText('Cartes à revoir');
  await expect(page.locator('[data-commencer-accueil]')).toHaveText('Reprendre');
  // Depuis le Planning, le retour reste le Planning.
  await page.evaluate(() => { location.hash = '#/planning'; });
  await page.locator('[data-cartes-commencees], [data-commencer-cartes]').first().waitFor({ state: 'attached' }).catch(() => undefined);
  await page.evaluate(() => { location.hash = '#/planning/cartes/bca'; });
  await expect(page.locator('[data-quitter]')).toContainText('Planning');
});

test('grand bloc : jour de repos, vacances, sans bouton', async ({ page }) => {
  const d = chargee();
  await avecAgenda(page, MARDI, new FauxAgenda(), { ...d, reglages: [...d.reglages!, { id: 'journee:2027-01-12', valeur: { repos: true, occupes: [], finis: [], soir: [] } }] });
  await accueil(page);
  await expect(page.locator('[data-grand="repos"]')).toContainText('Jour de repos');
  await expect(page.locator('[data-commencer-accueil]')).toHaveCount(0);
  await capture(page, 'repos');
});

// Le site n'est plus sous mes yeux, puis j'y reviens `minutes` plus tard (`ferme` : l'iPad a fermé l'app entre-temps).
async function absent(page: Page, minutes: number, ferme: boolean): Promise<void> {
  const cacher = (v: string) => page.evaluate((etat) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => etat }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await cacher('hidden');
  await page.clock.setFixedTime(new Date(Date.parse(MARDI) + minutes * 60_000));
  if (ferme) await page.reload(); else await cacher('visible');
}

for (const ferme of [false, true]) {
  test(`réouverture (${ferme ? 'app fermée par l\'iPad' : 'app restée en mémoire'}) : 9 min 59, la même page ; 10 min, l'accueil`, async ({ page }) => {
    await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
    await page.evaluate(() => { location.hash = '#/agenda'; });
    await expect(page.locator('[data-vue-agenda]')).toBeVisible();
    await absent(page, 9 + 59 / 60, ferme);
    await expect(page.locator('[data-vue-agenda]')).toBeVisible();
    await page.clock.setFixedTime(new Date(MARDI));
    await absent(page, 10, ferme);
    await expect(page.locator('[data-ecran="accueil"]')).toBeVisible();
  });
}

test('réouverture : une séance ouverte, une fenêtre ouverte ou un texte pas enregistré gardent la page', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await absent(page, 30, true);
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await page.clock.setFixedTime(new Date(MARDI));
  await page.evaluate(() => { location.hash = '#/planning'; });
  await page.locator('[data-ajouter-cours]').click();
  await expect(page.locator('[data-fenetre="ajouter-cours"]')).toBeVisible();
  await absent(page, 30, false);
  await expect(page.locator('[data-fenetre="ajouter-cours"]')).toBeVisible();
});

test('accueil : zones de toucher, en paysage, en portrait, en demi-écran et au format iPad ; le demi-écran est sur une colonne', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await ajouter(page, 'Une note inventée', 'auj');
  await verifierZones(page, 'accueil');
  await page.setViewportSize({ width: 600, height: 834 });
  const tops = await page.locator('.acc-journee, .acc-pense, .acc-agenda').evaluateAll((l) => l.map((x) => [x.className.split(' ')[1]!, Math.round(x.getBoundingClientRect().top)] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]));
  expect(tops).toEqual(['acc-journee', 'acc-pense', 'acc-agenda']);
  await capture(page, 'demi-ecran');
});

test('un J lancé de l\'accueil y ramène ; l\'heure avance sans effacer ce que je tape', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await page.locator('[data-commencer-accueil]').click();
  await expect(page).toHaveURL(/#\/planning\/j\//);
  await expect(page.locator('[data-quitter]')).toHaveAttribute('href', '#/accueil');
  await accueil(page);
  await expect(page.locator('[data-heure]')).toHaveText('14 h 05');
  await page.locator('[data-ajouter-note]').click();
  await page.locator('[data-texte-note]').fill('En train de taper');
  await page.clock.setFixedTime(new Date(Date.parse(MARDI) + 120_000));
  await page.waitForTimeout(5600);
  await expect(page.locator('[data-texte-note]')).toHaveValue('En train de taper');
  await page.locator('[data-fermer-fenetre]').click();
  await expect(page.locator('[data-heure]')).toHaveText('14 h 07');
});

test('lecture seule (le site ouvert deux fois) : les boutons sont grisés', async ({ page, context }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  const second = await context.newPage();
  await second.clock.setFixedTime(new Date(MARDI));
  await second.goto('./#/accueil');
  await expect(second.locator('[data-ajouter-note]')).toBeDisabled();
  await expect(second.locator('[data-commencer-accueil]')).toBeDisabled();
  await expect(second.locator('[data-reviser]')).toBeDisabled();
});

test('« Cours de demain » : à 18 h, la fenêtre, « Ouvrir la fiche » et le retour à l\'accueil', async ({ page }) => {
  const d = chargee();
  const semaine = d.reglages!.find((x) => x.id === 'edt:2027-01-11') as { valeur: { cours: unknown[] } };
  semaine.valeur.cours.push(COURS('2027-01-13', 840, 900, 'Sujet sans fiche inventé', 'bca'), COURS('2027-01-13', 960, 1020, 'Membre inventé', 'anat-tronc'),
    COURS('2027-01-13', 1020, 1080, 'Cours annulé inventé', 'bca', { corr: { annule: true } }));
  await avecAgenda(page, '2027-01-12T18:05:00+01:00', new FauxAgenda(), d);
  await accueil(page);
  const a = page.locator('.acc-alertes [data-alerte-genre="demain"]');
  await expect(a).toContainText('Cours de demain');
  await a.click();
  const f = page.locator('[data-fenetre="demain"]');
  await expect(f.locator('[data-cm-demain]')).toContainText(['8 h', '14 h', '16 h']);
  await expect(f).not.toContainText('annulé');
  await expect(f).toContainText('Pas de fiche trouvée');
  await expect(f).toContainText('La fiche arrive après le cours');
  await capture(page, 'demain');
  await f.locator('[data-fiche-demain]').first().click();
  await expect(page.locator('[data-retour-ailleurs]')).toHaveText('Accueil');
  await page.locator('[data-retour-ailleurs]').click();
  await expect(page.locator('[data-ecran="accueil"]')).toBeVisible();
});

// 1 h 30 de travail sans arrêt, comme si mes réponses d'avant étaient là.
const travaille = (page: Page) => page.evaluate((t) => localStorage.setItem('preview.pass.pause', JSON.stringify({ debut: t - 95 * 60_000, dernier: t - 60_000, seuil: t - 5 * 60_000, occupe: false, fin: null })), Date.parse(MARDI));
async function repondre(page: Page): Promise<void> {
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-cote="verso"]')).toHaveCount(0);
}
const heure = (page: Page, minutes: number) => page.clock.setFixedTime(new Date(Date.parse(MARDI) + minutes * 60_000));

test('pause : refusée, puis acceptée, app fermée pendant, « On reprend ? » et la même carte ; la pause n\'est pas comptée', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await page.locator('[data-reviser]').click();
  await travaille(page);
  await expect(page.locator('[data-pause-proposee]')).toHaveCount(0); // rien au milieu d'une carte
  await repondre(page);
  await expect(page.locator('[data-pause-proposee]')).toContainText('Tu travailles depuis 1 h 30.');
  await capture(page, 'pause-proposee');
  await page.locator('[data-pause-non]').click();
  await expect(page.locator('[data-pause-proposee]')).toHaveCount(0);
  await repondre(page);
  await expect(page.locator('[data-pause-proposee]')).toHaveCount(0);
  await travaille(page);
  await expect(page.locator('[data-pause-proposee]')).toBeVisible();
  const carte = await page.locator('[data-carte-seance]').getAttribute('data-carte-seance');
  await page.locator('[data-pause-oui]').click();
  await expect(page.locator('[data-pause-reste]')).toHaveText('Encore 15 min');
  await capture(page, 'pause');
  await heure(page, 6);
  await page.reload();
  await expect(page.locator('[data-pause-reste]')).toHaveText('Encore 9 min');
  await heure(page, 16);
  await expect(page.locator('[data-pause="finie"]')).toContainText('On reprend ?');
  await page.locator('[data-pause-reprendre]').click();
  await expect(page.locator('[data-pause]')).toHaveCount(0);
  await expect(page.locator('[data-carte-seance]')).toHaveAttribute('data-carte-seance', carte!);
  await repondre(page);
  const seances = (await lireBase(page, 'seances')) as { ms?: number }[];
  expect(Math.max(...seances.map((s) => s.ms ?? 0))).toBeLessThan(60_000); // les 16 minutes de pause n'y sont pas
});

// La place d'un élément à l'écran. L'écran peut se redessiner juste à ce moment (l'élément est alors remplacé) : on mesure de nouveau.
async function place(l: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  let r: Awaited<ReturnType<Locator['boundingBox']>> = null;
  await expect.poll(async () => (r = await l.boundingBox()) !== null).toBe(true);
  return r!;
}
// Un geste du doigt. Chromium : de vrais doigts (le navigateur défile lui-même). WebKit de bureau n'a pas `Touch` : les événements sont fabriqués.
async function doigt(page: Page, cible: Locator, dx: number, dy: number, dureeAvant = 0): Promise<void> {
  const r = await place(cible), x = r.x + r.width / 2, y = r.y + r.height / 2;
  if (page.context().browser()!.browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const a = (type: string, px: number, py: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }] });
    await a('touchStart', x, y);
    if (dureeAvant) await page.waitForTimeout(dureeAvant);
    if (dx || dy) for (let i = 1; i <= 8; i++) { await a('touchMove', x + (dx * i) / 8, y + (dy * i) / 8); await page.waitForTimeout(16); }
    await a('touchEnd', 0, 0);
    await cdp.detach();
    return;
  }
  const el = (await cible.elementHandle())!;
  const envoyer = (type: string, px: number, py: number) => el.evaluate((n, a) => {
    const point = { identifier: 1, target: n, clientX: a.px, clientY: a.py }, e = new Event(a.type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'touches', { value: a.type === 'touchend' ? [] : [point] });
    Object.defineProperty(e, 'changedTouches', { value: [point] });
    n.dispatchEvent(e);
  }, { type, px, py });
  await envoyer('touchstart', x, y);
  if (dureeAvant) await page.waitForTimeout(dureeAvant);
  if (dx || dy) await envoyer('touchmove', x + dx, y + dy);
  await envoyer('touchend', x + dx, y + dy);
  if (!dx && !dy) await el.evaluate((n) => (n as HTMLElement).click()); // le clic que le navigateur ajoute après un appui
}

test.describe('avec le doigt', () => {
  test.use({ hasTouch: true });
  test('agenda du jour : glisser change de jour, défiler non, appuyer ouvre le bloc', async ({ page }) => {
    const d = chargee();
    const semaine = d.reglages!.find((x) => x.id === 'edt:2027-01-11') as { valeur: { cours: unknown[] } };
    for (let i = 0; i < 8; i++) semaine.valeur.cours.push(COURS('2027-01-12', 420 + i * 45, 450 + i * 45, `Cours de remplissage ${i}`, 'bca', { valide: true }));
    await avecAgenda(page, MARDI, new FauxAgenda(), d);
    await accueil(page);
    const zone = page.locator('[data-defile-acc="agenda"]'), jour = (n: number) => expect(page.locator(`[data-agenda-jour="${n}"]`)).toBeVisible();
    await expect(page.locator('[data-encours]')).toBeVisible();
    await doigt(page, zone, 200, 0); // vers la droite : jamais avant aujourd'hui
    await jour(0);
    const haut = await zone.evaluate((x) => x.scrollTop);
    await doigt(page, zone, 30, 160); // de haut en bas : on défile, le jour ne change pas
    await jour(0);
    if (page.context().browser()!.browserType().name() === 'chromium') await expect.poll(() => zone.evaluate((x) => x.scrollTop)).toBeLessThan(haut);
    await doigt(page, zone, -200, 20);
    await jour(1);
    await doigt(page, zone, 200, -10);
    await jour(0);
    await doigt(page, page.locator('[data-encours]'), 0, 0);
    await expect(page.locator('[data-detail-jour="j:a:0"]')).toBeVisible();
  });
  test('notes : un appui court ouvre, un appui long puis glisser change l\'ordre, sur l\'accueil et dans la fenêtre ; refusé, l\'ordre d\'avant revient', async ({ page }) => {
    await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
    await accueil(page);
    for (const x of ['trois', 'deux', 'un']) await ajouter(page, `Note ${x}`);
    const vers = async (qui: Locator, sur: Locator, attente: number): Promise<void> => {
      const a = await place(qui), b = await place(sur);
      await doigt(page, qui, b.x + b.width / 2 - a.x - a.width / 2, b.y + b.height / 2 - a.y - a.height / 2, attente);
    };
    await doigt(page, note(page, 'Note un'), 0, 0);
    await expect(page.locator('[data-texte-note]')).toHaveValue('Note un');
    await page.locator('[data-fermer-fenetre]').click();
    await vers(note(page, 'Note un'), note(page, 'Note trois'), 550);
    await expect(page.locator('[data-note] > span')).toHaveText(['Note deux', 'Note trois', 'Note un']);
    await expect(page.locator('[data-texte-note]')).toHaveCount(0); // un appui long ne s'ouvre pas
    await page.reload();
    await expect(page.locator('[data-note] > span')).toHaveText(['Note deux', 'Note trois', 'Note un']);
    await page.locator('[data-tout-voir]').click();
    await expect(page.locator('[data-fenetre="pense-bete"]')).toContainText('Aucune.'); // les notes faites sont lues : la fenêtre ne bouge plus
    const rang = (x: string): Locator => page.locator('[data-rang-note]', { hasText: x }).locator('span');
    await vers(rang('Note un'), rang('Note deux'), 550);
    await expect(page.locator('[data-rang-note] > span')).toHaveText(['Note un', 'Note deux', 'Note trois']);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const ouvrir = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (this: IDBDatabase, n: string | string[], m?: IDBTransactionMode, o?: IDBTransactionOptions) {
        if (m === 'readwrite' && [n].flat().includes('reglages')) throw new DOMException('plein', 'QuotaExceededError');
        return ouvrir.call(this, n, m, o);
      };
    });
    await vers(rang('Note trois'), rang('Note un'), 550);
    await expect(page.locator('[data-enregistre="non"]')).toContainText('Ordre pas enregistré');
    await expect(page.locator('[data-rang-note] > span')).toHaveText(['Note un', 'Note deux', 'Note trois']);
    erreurs.length = 0; // l'erreur consignée par le site est voulue ici
  });
});

test('relecture : « Fait » garde ma correction ; « Autre jour » sans date est refusé ; « Annuler » refusé est dit', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await accueil(page);
  await page.locator('[data-ajouter-note]').click();
  await page.locator('[data-texte-note]').fill('Note sans date inventée');
  await fenetre(page).locator('[data-quand="autre"]').click();
  await page.locator('[data-valider-note]').click();
  await expect(page.locator('[data-erreur-note]')).toContainText('Choisis une date');
  await expect(page.locator('[data-notes="0"]')).toBeVisible();
  await fenetre(page).locator('[data-quand="sans"]').click();
  await page.locator('[data-valider-note]').click();
  await note(page, 'sans date').click();
  await page.locator('[data-texte-note]').fill('Note corrigée avant « Fait »');
  await page.locator('[data-note-faite]').click();
  await expect(page.locator('[data-message-annulable]')).toBeVisible(); // « Fait » est écrit : la panne ne vient qu'après
  await page.evaluate(() => {
    const ouvrir = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, n: string | string[], m?: IDBTransactionMode, o?: IDBTransactionOptions) {
      if (m === 'readwrite' && [n].flat().includes('reglages')) throw new DOMException('plein', 'QuotaExceededError');
      return ouvrir.call(this, n, m, o);
    };
  });
  await page.locator('[data-message-annulable] button').click();
  await expect(page.locator('[data-enregistre="non"]')).toContainText('Pas enregistré');
  await page.locator('[data-tout-voir]').click();
  await expect(page.locator('[data-fenetre="pense-bete"] .rang.cfaite')).toContainText('Note corrigée avant « Fait »');
  erreurs.length = 0; // l'erreur consignée par le site est voulue ici
});

test('relecture : une pause prise hors séance ne garde pas la page au retour', async ({ page }) => {
  await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
  await page.evaluate((t) => localStorage.setItem('preview.pass.pause', JSON.stringify({ debut: t - 95 * 60_000, dernier: t - 1000, seuil: t - 5000, occupe: false, fin: t + 900_000 })), Date.parse(MARDI));
  await page.evaluate(() => { location.hash = '#/agenda'; });
  await expect(page.locator('[data-pause="en-cours"]')).toBeVisible();
  await absent(page, 30, false);
  await expect(page.locator('[data-ecran="accueil"]')).toBeVisible();
});

test.describe('avec le doigt, deux doigts', () => {
  test.use({ hasTouch: true });
  test('relecture : un second doigt pendant le glisser d\'une note ne l\'abandonne pas', async ({ page }) => {
    await avecAgenda(page, MARDI, new FauxAgenda(), chargee());
    await accueil(page);
    for (const x of ['deux', 'un']) await ajouter(page, `Note ${x}`);
    await page.evaluate(async () => {
      const [a, b] = [...document.querySelectorAll<HTMLElement>('[data-note]')] as [HTMLElement, HTMLElement];
      const point = (id: number, n: HTMLElement) => { const r = n.getBoundingClientRect(); return { identifier: id, target: n, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; };
      const envoyer = (type: string, n: HTMLElement, touches: object[], changed: object[]) => { const e = new Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(e, 'touches', { value: touches }); Object.defineProperty(e, 'changedTouches', { value: changed }); n.dispatchEvent(e); };
      const p1 = point(1, a), vers = { ...point(1, b) }, paume = point(2, b);
      envoyer('touchstart', a, [p1], [p1]);
      await new Promise((ok) => setTimeout(ok, 550));
      envoyer('touchmove', a, [vers], [vers]);
      envoyer('touchstart', b, [vers, paume], [paume]);
      envoyer('touchend', b, [vers], [paume]);
      envoyer('touchend', a, [], [vers]);
    });
    await expect(page.locator('[data-note] > span')).toHaveText(['Note deux', 'Note un']);
    await page.reload();
    await expect(page.locator('[data-note] > span')).toHaveText(['Note deux', 'Note un']);
  });
});
