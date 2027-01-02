import { expect, test, type Page } from '@playwright/test';
import { aller, PIEGE, preparer, verifierImage, type FauxGemini } from '../tests/aides/qcmPage';
import { verifierZones } from '../tests/aides/zones';

// Étape 6 : lire les annales et les montrer (« Options » de l'onglet QCM), dans le vrai navigateur. Version de test : rien n'est lu avant que j'ouvre un chapitre.
// Google et le Drive sont simulés ; annales inventées ; aucun appel à Gemini n'est permis.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const ouvrirOptions = async (page: Page): Promise<void> => { await page.locator('[data-nav="qcm"]').click(); await page.locator('[data-options-qcm]').click(); };

test('annales : rien n’est lu avant que j’ouvre, puis questions, réponses, figure, signalement, et rien n’est relu après', async ({ page }) => {
  const { erreurs, lus } = await preparer(page);
  await ouvrirOptions(page);
  await page.locator('[data-puce-matiere="bca"]').click();
  const chapitre = page.locator('[data-annales]');
  await expect(chapitre).toHaveCount(1);
  await expect(chapitre).toContainText('Pas encore lu');
  await verifierZones(page, 'QCM liste');
  expect(lus).toEqual([]);

  // J'ouvre : lu, relié à ma fiche par le titre, compté par année, rien avant 2021.
  await chapitre.click();
  await expect(page.locator('[data-annee]')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.locator('[data-annee="2025"]')).toContainText('1 question');
  await expect(page.locator('[data-lien-fiche]')).toHaveAttribute('data-lien-fiche', '3');
  await verifierZones(page, 'QCM chapitre');
  expect(lus).toHaveLength(2);

  // Une question avec sa figure, sans le filigrane.
  await page.locator('[data-question="bca:2025:4"]').click();
  await expect(page.locator('[data-reponses]')).toHaveText('Réponses : A, C');
  await expect(page.locator('[data-item]')).toHaveCount(5);
  await expect(page.locator('[data-justification="B"]')).toHaveText('FAUX : raison inventée B');
  await expect(page.locator('[data-signalement]')).toHaveCount(0);
  await expect(page.locator('[data-images="Figure"] img')).toBeVisible({ timeout: 15_000 });
  await page.locator('[data-voir-sujet] summary').click();
  await expect(page.locator('[data-voir-sujet] img')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-voir-sujet] summary')).toContainText('page 2');
  await verifierImage(page, '[data-voir-sujet] img');
  await verifierZones(page, 'QCM question');

  // Grille et détail se contredisent : le détail, sans signalement. Un texte du PDF n'est jamais du HTML.
  await page.locator('[data-question-suivante]').click();
  await expect(page.locator('h1')).toHaveText('2024, question 7');
  await expect(page.locator('[data-enonce]')).toContainText(PIEGE);
  await expect(page.locator('[data-signalement]')).toHaveCount(0);
  await expect(page.locator('[data-reponses]')).toHaveText('Réponses : B, D'); // le détail, complet, fait foi
  await expect(page.locator('[data-question-suivante]')).toBeDisabled();
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();

  // App rouverte : tout est là, aucun PDF d'annales n'est repris sur le Drive. Depuis la page du chapitre, « Annales » y mène.
  await page.reload();
  await aller(page, '#/qcm/options/bca/3');
  await expect(page.locator('[data-annee]')).toHaveCount(2);
  expect(lus).toHaveLength(2);
  expect(erreurs).toEqual([]);
});

test('biostatistique : depuis 2011, question en image ; chapitre sans fiche : je réponds', async ({ page }) => {
  const { erreurs } = await preparer(page);
  await aller(page, '#/qcm/options');
  await page.locator('[data-puce-matiere="biostat"]').click();
  await page.locator('[data-annales]').click();
  await expect(page.locator('[data-annee="2012"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-lien-fiche="demander"]')).toBeVisible();
  await page.locator('[data-changer-lien] summary').click();
  await page.locator('[data-lier="aucun"]').click();
  await expect(page.locator('[data-lien-fiche="aucun"]')).toBeVisible();
  await page.locator('[data-question="biostat:2012:2"]').click();
  await expect(page.locator('[data-images="Question"] img')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-enonce]')).toHaveCount(0);
  await expect(page.locator('[data-reponses]')).toHaveText('Réponse : E');
  await verifierImage(page, '[data-images="Question"] img');
  // Les cinq propositions, même sans explication ; vert sur les bonnes, aussi pour les propositions 1 à 5.
  const verts = (): Promise<string[]> => page.locator('[data-item]').evaluateAll((l) => l.filter((x) => getComputedStyle(x).backgroundColor === 'rgb(18, 55, 42)').map((x) => (x as HTMLElement).dataset.item!));
  await expect(page.locator('[data-item]')).toHaveText(['AFAUX', 'BFAUX', 'CFAUX', 'DFAUX', 'EVRAI']);
  expect(await verts()).toEqual(['E']);
  // Le corrigé contient une formule, illisible en texte : son image, tout de suite, et aucun volet en double.
  await expect(page.locator('[data-corrige-image] img')).toBeVisible({ timeout: 15_000 });
  await verifierImage(page, '[data-corrige-image] img');
  await expect(page.locator('[data-voir-corrige]')).toHaveCount(0);
  await page.locator('[data-question-suivante]').click();
  await expect(page.locator('[data-reponses]')).toHaveText('Réponse : B');
  await expect(page.locator('[data-item]')).toHaveText(['1VRAI', '2FAUX', '3VRAI', '4FAUX', '5FAUX']);
  expect(await verts()).toEqual(['1', '3']);
  await verifierZones(page, 'QCM question en image');
  await page.reload();
  await page.locator('[data-puce-matiere="biostat"]').click();
  await page.locator('[data-annales]').click();
  await expect(page.locator('[data-lien-fiche="aucun"]')).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('QCM sup, colles et EBC : listes séparées, rien de lu avant que j’ouvre, chapitre choisi par Gemini puis par moi', async ({ page }) => {
  const g: FauxGemini = { pages: 0, ranges: [] };
  const { erreurs, lus } = await preparer(page, g);
  await ouvrirOptions(page);
  await page.locator('[data-puce-matiere="bca"]').click();
  const noms = page.locator('[data-annales] .chap-nom'), onglet = (id: string) => page.locator(`[data-segment="${id}"]`).click();
  await expect(noms).toHaveText(['Chapitre fictif']);
  await onglet('ebc'); await expect(noms).toHaveText(['EBC 91']);
  await onglet('colles'); await expect(noms).toHaveText(['Colle 52']);
  await onglet('sup'); await expect(noms).toHaveText(['Séance 45', 'Séance 46', 'QE 3 · Chapitre fictif']);
  await expect(page.locator('[data-annales]').nth(1)).toContainText('Sujet sans son corrigé : pas lu.');
  await verifierZones(page, 'QCM sup');
  expect([lus, g]).toEqual([[], { pages: 0, ranges: [] }]);

  // Une Séance : deux questions, un seul appel ; une rangée, l'autre « Sans chapitre ».
  await page.locator('[data-annales]').first().click();
  await expect(page.locator('[data-annee="Sans chapitre"]')).toContainText('1 question', { timeout: 30_000 });
  await expect(page.locator('[data-annee]')).toHaveCount(2);
  await expect(page.locator('[data-annee]').first()).toContainText('Chapitre fictif');
  await expect(page.locator('[data-lien-fiche]')).toHaveCount(0);
  await page.locator('[data-annee="Sans chapitre"] [data-question]').click();
  await expect(page.locator('h1')).toHaveText('Séance 45, question 2');
  await expect(page.locator('[data-reponses]')).toHaveText('Réponse : E');
  await expect(page.locator('[data-chapitre-question="sans"]')).toBeVisible();
  await page.locator('[data-changer-chapitre] summary').click();
  await verifierZones(page, 'QCM chapitre d’une question');
  await page.locator('[data-ranger="3"]').click();
  await expect(page.locator('[data-chapitre-question="3"]')).toContainText('Choisi par toi.');
  await page.locator('[data-question-precedente]').click();
  await expect(page.locator('[data-enonce]')).toContainText(PIEGE);
  await expect(page.locator('[data-chapitre-question="3"]')).toContainText('Choisi par Gemini.');
  expect([g.ranges.length, lus.length]).toEqual([2, 2]);

  // Un QE va avec sa fiche ; aucune question rangée une par une.
  await page.locator('[data-retour]').click(); await page.locator('[data-retour]').click();
  await page.locator('[data-annales]').nth(2).click();
  await expect(page.locator('[data-lien-fiche="3"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-question]')).toHaveCount(1);

  // Un EBC tout en images : lu par Gemini, « à vérifier », texte jamais pris pour du HTML.
  await page.locator('[data-retour]').click();
  await onglet('ebc');
  await page.locator('[data-annales]').click();
  await expect(page.locator('[data-question]')).toHaveText(['Q1'], { timeout: 30_000 }); // pas de « ! » : une seule mention, en haut
  await expect(page.locator('[data-lu-par-gemini]')).toContainText('lu par Gemini sur des pages scannées');
  await page.locator('[data-question]').click();
  await expect(page.locator('[data-reponses]')).toHaveText('Réponse : B');
  await expect(page.locator('[data-signalement]')).toHaveCount(0);
  await expect(page.locator('[data-enonce]')).toContainText(PIEGE);
  await expect(page.locator('[data-chapitre-question="sans"]')).toBeVisible({ timeout: 15_000 });
  expect([g.pages, g.ranges.length]).toEqual([2, 3]);

  // App rouverte : mon choix est gardé, rien n'est relu ni redemandé.
  await page.reload();
  await page.locator('[data-puce-matiere="bca"]').click();
  await onglet('sup');
  await page.locator('[data-annales]').first().click();
  await expect(page.locator('[data-annee]')).toHaveCount(1);
  await expect(page.locator('[data-annee]')).toContainText('2 questions');
  expect([g.pages, g.ranges.length]).toEqual([2, 3]);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(erreurs).toEqual([]);
});

test('« Tout lire maintenant » : combien il en reste, écran gardé allumé, arrêt après deux séries en version de test, sans rien relire', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __veille: string[] }; w.__veille = [];
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { w.__veille.push('allumé'); const v = { released: false, release: async () => { v.released = true; w.__veille.push('relâché'); } }; return v; } } });
  });
  const { erreurs, lus } = await preparer(page, { pages: 0, ranges: [] });
  await ouvrirOptions(page);
  const bloc = page.locator('[data-tout-lire]'), reste = page.locator('[data-reste]');
  await expect(bloc).toContainText(/\d séries à lire/);
  const avant = Number(await reste.getAttribute('data-reste'));
  await verifierZones(page, 'QCM tout lire');
  expect(lus).toEqual([]);
  await page.locator('[data-tout-lire-lancer]').click();
  await expect(bloc).toHaveAttribute('data-tout-lire', 'limite', { timeout: 60_000 });
  await expect(bloc).toContainText('Version de test\u00a0: arrêt après 2 séries');
  await expect(reste).toHaveAttribute('data-reste', String(avant - 2));
  expect(lus).toHaveLength(4);
  expect(await page.evaluate(() => (window as unknown as { __veille: string[] }).__veille)).toEqual(['allumé', 'relâché']);
  await page.locator('[data-tout-lire-lancer]').click();
  await expect(bloc).not.toHaveAttribute('data-tout-lire', 'lecture', { timeout: 60_000 });
  await expect(reste).toHaveAttribute('data-reste', String(Math.max(0, avant - 4)), { timeout: 60_000 });
  // Aucun PDF repris deux fois, sauf un : le corrigé dont le tableau et le détail se contredisent, que Gemini regarde (02/01/2027).
  expect(lus.filter((x, i) => lus.indexOf(x) < i).filter((x) => x !== 'ACC Chapitre fictif corrigé.pdf')).toEqual([]);
  expect(lus.filter((x) => x === 'ACC Chapitre fictif corrigé.pdf').length).toBeLessThanOrEqual(2);
  await verifierZones(page, 'QCM tout lu');
  expect(erreurs).toEqual([]);
});

test('réponse pas trouvée dans le corrigé : Gemini la cherche une seule fois, et je peux toujours la mettre moi-même', async ({ page }) => {
  const g: FauxGemini = { pages: 0, ranges: [], incomplet: true };
  const { erreurs } = await preparer(page, g);
  await ouvrirOptions(page);
  await page.locator('[data-puce-matiere="bca"]').click();
  expect(g.cherchees).toBeUndefined(); // rien avant que j'ouvre
  await page.locator('[data-annales]').filter({ hasText: 'Loutre' }).click();
  await page.locator('[data-question="bca:2024:1"], [data-question^="bca:2024:1@"]').click({ timeout: 30_000 });
  await expect(page.locator('[data-origine-reponse="gemini"]')).toHaveText('Réponse lue par Gemini dans le corrigé.', { timeout: 30_000 });
  await expect(page.locator('[data-reponses]')).toHaveText('Réponses : A, D');
  await expect(page.locator('[data-signalement]')).toHaveCount(0);
  await verifierZones(page, 'QCM réponse de Gemini');

  // Gemini ne sait pas : à vérifier, et le bouton pour la mettre moi-même.
  await page.locator('[data-question-suivante]').click();
  await expect(page.locator('[data-signalement]').first()).toBeVisible();
  const volet = page.locator('[data-corriger-reponse]');
  await expect(volet.locator('summary')).toHaveText('Mettre la réponse moi-même');
  await volet.locator('summary').click();
  await expect(volet.locator('[data-enregistrer-reponse]')).toBeDisabled();
  await volet.locator('[data-lettre="C"]').click();
  await expect(volet.locator('[data-lettre="C"]')).toHaveAttribute('aria-pressed', 'true');
  await verifierZones(page, 'QCM ma réponse');
  await volet.locator('[data-enregistrer-reponse]').click();
  await expect(page.locator('[data-origine-reponse="moi"]')).toContainText('Mise par toi.');
  await expect(page.locator('[data-reponses]')).toHaveText('Réponse : C');
  await expect(page.locator('[data-signalement]')).toHaveCount(0);

  // App rouverte : tout est gardé, rien n'est redemandé ; je peux revenir à celle du corrigé.
  await page.reload();
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-annales]').filter({ hasText: 'Loutre' }).click();
  await page.locator('[data-question]').nth(1).click();
  await expect(page.locator('[data-reponses]')).toHaveText('Réponse : C');
  await volet.locator('summary').click();
  await volet.locator('[data-reprendre-corrige]').click();
  await expect(page.locator('[data-signalement]').first()).toBeVisible();
  expect(g.cherchees).toEqual(['2 images']);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(erreurs).toEqual([]);
});

test('numéros différents entre le sujet et le corrigé : proposés par Gemini, appliqués seulement si j’accepte ; nom de la partie', async ({ page }) => {
  const g: FauxGemini = { pages: 0, ranges: [], decale: true };
  const { erreurs } = await preparer(page, g);
  await ouvrirOptions(page);
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-annales]', { hasText: 'Dune' }).click();
  await expect(page.locator('[data-ecart="proposition"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-nom-partie]')).toHaveText('Les oyats');
  await expect(page.locator('[data-association]')).toHaveText(['Question 3 : correction 4, qui dit VRAI à B, E', 'Question 4 : correction 5, qui dit VRAI à A, B, D, E']);
  await expect(page.locator('[data-question]')).toHaveText(['Q3 !', 'Q4 !']);
  await verifierZones(page, 'QCM numéros différents');
  await page.locator('[data-accepter-numeros]').click();
  await expect(page.locator('[data-ecart="oui"]')).toBeVisible();
  await expect(page.locator('[data-question]')).toHaveText(['Q3', 'Q4']);
  await page.locator('[data-question]').first().click();
  await expect(page.locator('[data-reponses]')).toHaveText('Réponses : B, E');
  // App rouverte : toujours accepté, sans nouvel appel. Puis je reviens en arrière.
  await page.reload();
  await aller(page, '#/qcm/options');
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-annales]', { hasText: 'Dune' }).click();
  await page.locator('[data-refuser-numeros]').click();
  await expect(page.locator('[data-question]')).toHaveText(['Q3 !', 'Q4 !']);
  expect([g.associations, erreurs]).toEqual([1, []]);
});
