import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { erreurs, FICHES, lireBase, preparer } from '../tests/aides/planning';
import { question } from '../tests/aides/qcm';
import { montrerBoutons, verifierZones } from '../tests/aides/zones';

// Étape 7, partie B : les QCM dans un J, dans le vrai navigateur. Cours, cartes et questions inventés ; aucun appel à Google ni à Gemini.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
test.afterEach(() => { expect(erreurs).toEqual([]); });

const LUNDI = '2027-01-11T17:00:00Z', J11 = Math.floor(Date.parse('2027-01-11T12:00:00Z') / 86_400_000);
const carte = (id: string, page: number) => { const c = carteDe(id, { matiere: 'bca', chapitre: 3, recto: `Question ${id} ?` }); return { ...c, source: { ...c.source, fichier: 'p1', md5: 'mp1', page, edition: '2025-2026' } }; };
const ligne = { id: 'l1', m: 'bca', c: 3, titre: 'Lois fictives', j0: J11 - 3, pages: [{ fichier: 'p1', md5: 'mp1', ed: '2025-2026', de: 2, a: 7 }], ed: '2025-2026', dif: 'moyen', long: 'moyenne', attente: false, cree: 1 };
const fait = (r: number, avant: number) => ({ id: `l1:${r}`, ligne: 'l1', r, etat: 'fait', d: J11 - avant, s: 67, f: [2, 2], ct: 'normal', prev: 30 });
const doc = (partie: string) => ({ id: `chapitre:bca:lois:${partie}`, k: 'c', m: 'bca', titre: 'Lois fictives', partie, ed: '2025-2026', regles: 99, avis: [], attente: 0, consignes: null, formulaire: null, sujet: { f: 's', v: 'v', sans: [] }, corrige: null });
const QS = [1, 2, 3, 4, 5, 6].map((n) => question({ id: `bca:2024:${n}`, a: 2024, n, bandeau: '2024', ch: 'chapitre:bca:lois:1', enonce: `Question inventée numéro ${n} ?` }));
const APRES = question({ id: 'bca:2023:9', a: 2023, n: 9, ch: 'chapitre:bca:lois:2' }); // deuxième partie, pas encore vue
const DONNEES = { 'fichiers-drive': FICHES, flashcards: [carte('k1', 2), carte('k2', 3)] as never, lignes: [ligne], jours: [fait(0, 3), fait(1, 2)], questions: [doc('1'), doc('2'), ...QS, APRES] as never };
const noter = async (page: Page): Promise<void> => {
  await page.waitForTimeout(400);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-niveau="4"]').click();
};

test('un J avec des QCM : sa fiche, les cartes, app fermée, « Pas encore vu », « Terminer », la note, la correction, le ressenti', async ({ page }, info) => {
  test.setTimeout(150_000);
  await preparer(page, LUNDI, DONNEES);
  await page.locator('[data-entree="l1:3"] [data-choisir]').click();
  const fiche = page.locator('[data-detail-jour]');
  await expect(fiche.locator('[data-tache="cartes"]')).toContainText('2 cartes');
  await expect(fiche.locator('[data-tache="qcm"]')).toContainText('environ 6 questions : 6 annales');
  await expect(page.locator('[data-entree="l1:3"]')).toContainText('environ 6 questions');
  await page.screenshot({ path: info.outputPath('fiche.png') });
  await fiche.locator('[data-commencer-j="l1:3"]').click();
  await noter(page);
  await noter(page);

  // La dernière carte ne finit pas le J.
  const reste = page.locator('[data-j-qcm]');
  await expect(reste.locator('[data-tache="cartes"]')).toContainText('Fait');
  await expect(reste.locator('[data-tache="qcm"]')).toContainText('6 questions : 6 annales');
  await page.screenshot({ path: info.outputPath('jour.png') });
  await montrerBoutons(page);
  await verifierZones(page, 'J, QCM à faire');
  await page.reload();
  await page.waitForTimeout(400);
  await reste.locator('[data-qcm-j="commencer"]').click();
  await expect(page.locator('[data-question]')).toBeVisible();
  const enCours = async (): Promise<string> => (await page.locator('[data-question]').getAttribute('data-question'))!;
  const suivante = async (): Promise<void> => { const q = await enCours(); await page.waitForTimeout(350); await page.locator('[data-suivante]').click(); await expect(page.locator(`[data-question="${q}"]`)).toHaveCount(0); };
  const cocher = async (...l: string[]): Promise<void> => { for (const x of l) { await page.locator(`[data-proposition="${x}"]`).click(); await expect(page.locator(`[data-proposition="${x}"]`)).toHaveAttribute('aria-pressed', 'true'); } };
  expect(await enCours()).not.toBe('bca:2023:9');
  await montrerBoutons(page);
  await verifierZones(page, 'J, question');

  // Une question sortie, trois justes, une fausse ; app fermée au milieu.
  const sortie = await enCours();
  await page.waitForTimeout(350);
  await page.locator('[data-pas-vu]').click();
  await expect(page.locator(`[data-question="${sortie}"]`)).toHaveCount(0);
  await expect(page.locator('[data-ecran="qcm"] header .detail').first()).toContainText('sur 5');
  await cocher('A', 'C');
  await suivante();
  await cocher('A', 'C');
  const ici = await enCours();
  await page.reload();
  await expect(page.locator(`[data-question="${ici}"]`)).toBeVisible();
  await expect(page.locator('[data-proposition="C"]')).toHaveAttribute('aria-pressed', 'true');
  await suivante();
  await cocher('A', 'C');
  await suivante();
  await cocher('A', 'C');
  await suivante();
  await cocher('A');
  await page.waitForTimeout(350);
  await montrerBoutons(page);
  await page.locator('.qcm-bas [data-terminer]').click();
  const f = page.locator('[data-fenetre="finir-qcm"]');
  await expect(f).toContainText('Compter ce J comme fait ?');
  await f.locator('[data-confirmer-fin]').click();
  await expect(page.locator('[data-note]')).toHaveText('19,2 / 20'); // 24 cinquièmes sur 25
  const j = (await lireBase(page, 'jours')).find((x) => x.id === 'l1:3')!;
  expect([j.etat, j.q, j.n]).toEqual(['fait', true, 96]);
  await page.screenshot({ path: info.outputPath('bilan.png') });

  // La correction, puis le ressenti.
  await page.waitForTimeout(350);
  await page.locator('[data-voir-erreurs]').click();
  await expect(page.locator('[data-correction]')).toBeVisible();
  await page.waitForTimeout(350);
  await montrerBoutons(page);
  await page.locator('[data-bilan], [data-suivante]').first().click();
  await expect(page.locator('[data-bilan-qcm]')).toBeVisible();
  await page.locator('[data-retour-qcm]').click();
  await expect(page.locator('[data-j-fait="l1:3"] [data-j-note]')).toContainText('19,2 / 20, 5 questions');
  await page.waitForTimeout(400);
  await page.locator('[data-ressenti-valeur="100"]').click();
  await expect(page.locator('[data-score-j]')).toContainText('sur 100');
  await verifierZones(page, 'J fait, avec ses QCM');
  // L'onglet QCM les compte comme faites.
  await page.goto('/#/qcm');
  await page.locator('[data-puce-matiere="bca"]').click();
  await expect(page.locator('[data-document="chapitre:bca:lois:1"]')).toContainText('5 sur 6 faites');
});

test('« Terminer » sans faire les QCM : le J est compté, sans questions', async ({ page }) => {
  await preparer(page, LUNDI, DONNEES);
  await page.locator('[data-entree="l1:3"] [data-choisir]').click();
  await page.locator('[data-detail-jour] [data-commencer-j="l1:3"]').click();
  await noter(page);
  await noter(page);
  await page.waitForTimeout(400);
  await page.locator('[data-j-qcm] [data-terminer]').click();
  await expect(page.locator('[data-confirmer-j]')).toContainText('noté sans questions');
  await page.waitForTimeout(400);
  await page.locator('[data-confirmer-oui]').click();
  await expect(page.locator('[data-j-fait="l1:3"]')).toBeVisible();
  const j = (await lireBase(page, 'jours')).find((x) => x.id === 'l1:3')!;
  expect([j.etat, j.q, 'n' in j]).toEqual(['fait', false, false]);
});
