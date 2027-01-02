import { expect, test, type Page } from '@playwright/test';
import { avecAgenda, chargee, erreurs, FAIT, LIGNE, MARDI, TUTORAT } from '../tests/aides/agenda';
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
  const mots = await page.locator('.mots').evaluate((x) => [x.scrollHeight > x.clientHeight, x.clientHeight >= 200]);
  expect(mots).toEqual([true, true]);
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
