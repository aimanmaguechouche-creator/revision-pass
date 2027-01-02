import { expect, test } from '@playwright/test';
import { erreurs, FICHES, lireBase, preparer } from '../tests/aides/planning';
import { question } from '../tests/aides/qcm';
import { verifierZones } from '../tests/aides/zones';

// Étape 7, partie C : la place d'une question dans ma fiche, dans « Options ». Tout est inventé ; aucun appel à Google ni à Gemini.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
test.afterEach(() => { expect(erreurs).toEqual([]); });
const doc = { id: 'chapitre:bca:lois', k: 'c', m: 'bca', titre: 'Lois fictives', partie: null, ed: '2025-2026', regles: 99, avis: [], attente: 0, consignes: null, formulaire: null, sujet: { f: 's', v: 'v', sans: [] }, corrige: null };
const ou = (p: number) => ({ f: 'p1', md5: 'mp1', p });
const QS = [question({ id: 'bca:2024:1', a: 2024, n: 1, bandeau: '2024', ch: doc.id, pl: { par: 'gemini', page: ou(4), fin: ou(6) } }), question({ id: 'bca:2024:2', a: 2024, n: 2, bandeau: '2024', ch: doc.id, enonce: 'Une question inventée, assez longue ?' })];

test('sa place, le lien vers la page, « − » et « + », « Choisir la page », « Tout placer » sans session', async ({ page }, info) => {
  test.setTimeout(90_000);
  await preparer(page, '2027-01-11T17:00:00Z', { 'fichiers-drive': FICHES, questions: [doc, ...QS] as never });
  await page.goto('/#/qcm/options');
  const tout = page.locator('[data-tout-placer]');
  await page.locator('[data-puce-matiere="bca"]').click();
  await expect(page.locator('[data-reste-places]')).toHaveText('1 question à placer dans le cours, 1 chapitre');
  await page.locator('[data-tout-placer-lancer]').click();
  await expect(tout).toHaveAttribute('data-tout-placer', 'pause');
  await expect(tout).toContainText('session Google');
  await verifierZones(page, 'Options des QCM, tout placer');
  await page.screenshot({ path: info.outputPath('placer.png') });
  await page.locator('[data-tout-placer-arreter]').click();
  await expect(tout).toHaveAttribute('data-tout-placer', 'arrete');

  await page.locator('[data-annales="chapitre:bca:lois"]').click();
  await page.locator('[data-question="bca:2024:1"]').click();
  const place = page.locator('[data-place]');
  await expect(place).toHaveText('Dans ta fiche : page 4 (partie 1), à lire jusqu\'à la page 6 (partie 1)');
  await page.locator('[data-fin-moins]').click();
  await expect(place).toContainText('jusqu\'à la page 5');
  await page.locator('[data-page-plus]').click();
  await expect(place).toHaveText('Dans ta fiche : page 5 (partie 1)');
  await expect(page.locator('[data-place-question]')).toHaveAttribute('data-place-question', 'moi');
  await verifierZones(page, 'place d\'une question');
  await page.locator('[data-place-question]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('place.png') });
  expect((await lireBase(page, 'questions')).find((q) => q.id === 'bca:2024:1')!.pl).toEqual({ par: 'moi', page: ou(5), fin: ou(5) });

  // La page, puis retour à la même question.
  await page.locator('[data-voir-page]').click();
  await expect(page).toHaveURL(/lire\/p1\/5/);
  await page.getByRole('link', { name: 'QCM' }).first().click();
  await expect(place).toContainText('page 5');

  // Une question sans place.
  await page.locator('[data-question-suivante]').click();
  await expect(place).toHaveText('Dans ta fiche : pas de place');
  await page.locator('[data-choisir-place]').click();
  await expect(place).toContainText('page 2');
  await page.reload();
  await expect.poll(async () => (await lireBase(page, 'questions')).find((q) => q.id === 'bca:2024:2')!.pl).toMatchObject({ par: 'moi' });
});
