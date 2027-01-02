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
const MODULE = 'Anatomie spécialisée Abdomen, petit bassin et organes génitaux';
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
  const suivante = async (): Promise<void> => { const q = await enCours(); await page.waitForTimeout(350); await page.locator('[data-valider]').click(); await expect(page.locator(`[data-question="${q}"]`)).toHaveCount(0); };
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

test('titres courts, 2 lignes et cases égales ; la question remplit l’iPad ; réponse obligatoire, « Valider », retour en arrière', async ({ page }, info) => {
  test.setTimeout(120_000);
  const t = ['Organe inventé', `Organe inventé ${'au nom interminable '.repeat(8)}`, 'Paroi inventée', 'Vaisseaux inventés'].map((x) => `${MODULE} ${x}`);
  const docs = t.map((titre, i) => ({ ...doc('1'), id: `chapitre:anat:${i}`, m: 'anat-abdomen', titre, partie: i === 2 ? '1/2' : null }));
  const qs = [1, 2, 3].map((n) => question({ id: `anat-abdomen:2024:${n}`, m: 'anat-abdomen', a: 2024, n, bandeau: '2024', ch: 'chapitre:anat:0', enonce: `Question inventée numéro ${n} ?` }));
  await preparer(page, LUNDI, { questions: [...docs, ...qs, ...[1, 2, 3].map((i) => question({ id: `anat-abdomen:2023:${i}`, m: 'anat-abdomen', a: 2023, n: i, ch: `chapitre:anat:${i}` }))] as never });
  await page.locator('[data-nav="qcm"]').click();
  await page.locator('[data-puce-matiere="anat-abdomen"]').click();
  const cases = page.locator('[data-document]');
  await expect(cases).toHaveCount(4);
  await expect(page.locator('[data-ecran="qcm"]')).not.toContainText('spécialisée');
  await expect(cases.filter({ hasText: 'Paroi inventée' })).toContainText('Partie 1 sur 2');
  const hauteurs = async (sel: string): Promise<number[]> => page.locator(sel).evaluateAll((l) => l.map((x) => Math.round(x.getBoundingClientRect().height)));
  for (const taille of [{ width: 1210, height: 834 }, { width: 834, height: 1210 }]) {
    await page.setViewportSize(taille);
    expect(new Set(await hauteurs('[data-document]')).size).toBe(1);
    expect(Math.max(...await hauteurs('[data-document] b'))).toBeLessThanOrEqual(46); // 2 lignes
    await page.screenshot({ path: info.outputPath(`cases-${taille.width}.png`) });
  }
  await page.locator('[data-document="chapitre:anat:0"]').click();
  await page.locator('[data-commencer-qcm]').click();
  const q = page.locator('[data-question]'), coche = (l: string) => page.locator(`[data-proposition="${l}"]`);
  await expect(q).toBeVisible();
  const premiere = await q.getAttribute('data-question');
  for (const taille of [{ width: 1210, height: 834 }, { width: 834, height: 1210 }]) {
    await page.setViewportSize(taille);
    await page.waitForTimeout(200);
    const bas = (await page.locator('.qcm-bas').boundingBox())!, bloc = (await q.boundingBox())!, e = (await coche('E').boundingBox())!;
    expect(bloc.width).toBeGreaterThan(taille.width - 100);
    expect([bas.y + bas.height > taille.height - 40, bas.y + bas.height <= taille.height]).toEqual([true, true]); // jusqu'en bas, sans défiler
    expect(e.height).toBeGreaterThan(80);
    await page.screenshot({ path: info.outputPath(`question-${taille.width}.png`) });
  }
  await page.setViewportSize({ width: 1210, height: 834 });

  // Sans réponse : ni correction, ni suite ; « Terminer » reste possible.
  await expect(page.locator('[data-voir-reponse]')).toBeDisabled();
  await expect(page.locator('[data-valider]')).toBeDisabled();
  await expect(page.locator('[data-indice]')).toHaveText('Coche au moins une réponse.');
  await expect(page.getByRole('button', { name: 'Passer', exact: true })).toHaveCount(0);
  await page.locator('[data-hesite="B"]').click();
  await expect(page.locator('[data-hesite="B"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-valider]')).toBeDisabled();
  await coche('A').click();
  await expect(page.locator('[data-valider]')).toHaveText('Valider');
  await page.waitForTimeout(350);
  await page.locator('[data-valider]').click();
  await expect(page.locator(`[data-question="${premiere}"]`)).toHaveCount(0);
  await expect(page.locator('[data-correction]')).toHaveCount(0);
  await expect(page.locator('[data-valider]')).toBeDisabled();
  await page.waitForTimeout(350);
  await page.locator('[data-precedente]').click(); // revenir et changer
  await expect(page.locator(`[data-question="${premiere}"]`)).toBeVisible();
  await expect(coche('A')).toHaveAttribute('aria-pressed', 'true');
  await coche('C').click();
  await expect(coche('C')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-arreter]').click();
  await expect(page.locator('[data-fenetre="finir-qcm"]')).toContainText('2 questions n\'ont aucune case cochée\u00a0: elles ne compteront pas.');
  await page.locator('[data-confirmer-fin]').click();
  await expect(page.locator('[data-note]')).toHaveText('20 / 20');
  await expect(page.locator('[data-bilan-qcm]')).toContainText('1 question,');
  await expect(page.locator('[data-bilan-qcm] h2').first()).toHaveText('Organe inventé');
  await page.waitForTimeout(350);
  await page.locator('[data-voir-erreurs]').click();
  await expect(page.locator('[data-correction]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('correction.png') });
});

test('correction après chaque question : « Valider » attend une réponse, sans « Passer » ; « Terminer » même à la dernière', async ({ page }) => {
  await preparer(page, LUNDI, { ...DONNEES, questions: [doc('1'), QS[0]] as never });
  await page.locator('[data-nav="qcm"]').click();
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-document]').click();
  await page.locator('[data-fenetre="lancer-qcm"] [data-segment="direct"]').click();
  await page.locator('[data-commencer-qcm]').click();
  await expect(page.locator('[data-valider]')).toBeDisabled();
  await expect(page.locator('[data-arreter]')).toBeVisible();
  await expect(page.locator('[data-suivante]')).toHaveCount(0);
  await page.locator('[data-proposition="A"]').click();
  await page.waitForTimeout(350);
  await page.locator('[data-valider]').click();
  await expect(page.locator('[data-correction]')).toBeVisible();
});

test('« Choisir mes questions », gros chapitre : la liste ne remonte pas, « Commencer » reste visible ; questions à vérifier comptées, sans l’ancien message', async ({ page }, info) => {
  const beaucoup = [2025, 2024, 2023, 2022, 2021].flatMap((a) => Array.from({ length: 15 }, (_, i) => question({ id: `bca:${a}:${i + 1}`, a, n: i + 1, bandeau: String(a), ch: 'chapitre:bca:lois:1' })));
  const muette = question({ id: 'bca:2021:40', a: 2021, n: 40, bandeau: '2021', ch: 'chapitre:bca:lois:1', rep: null, avis: ['pas de réponse trouvée dans le corrigé'] });
  await preparer(page, LUNDI, { ...DONNEES, questions: [{ ...doc('1'), avis: ['2021, question 11 : « Autre » a déjà une question différente avec cette année et ce numéro ; les deux sont gardées'] }, ...beaucoup, muette] as never });
  await page.locator('[data-nav="qcm"]').click();
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-document]').click();
  await page.locator('[data-choisir-mes-questions]').click();
  const commencer = page.locator('[data-commencer-qcm]'), corps = page.locator('.fenetre-corps'), derniere = page.locator('[data-prendre="bca:2021:15"]');
  await expect(page.locator('[data-prendre]')).toHaveCount(75);
  await expect(page.locator('[data-sans-reponse="1"]')).toContainText('1 question sans réponse trouvée');
  await expect(commencer).toBeInViewport({ ratio: 1 });
  await derniere.scrollIntoViewIfNeeded();
  const avant = await corps.evaluate((x) => x.scrollTop);
  expect(avant).toBeGreaterThan(0);
  await derniere.click();
  await expect(derniere).toHaveAttribute('aria-pressed', 'true');
  expect(await corps.evaluate((x) => x.scrollTop)).toBe(avant);
  await expect(commencer).toHaveText('Commencer (1)');
  await expect(commencer).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('choisir.png') });

  await page.locator('[data-fermer-fenetre]').click();
  await page.locator('[data-options-qcm]').click();
  await expect(page.locator('[data-total-a-verifier]')).toHaveText('1 question à vérifier en tout\u00a0: Biologie cellulaire 1.');
  await expect(page.locator('[data-annales]')).toContainText('1 à vérifier');
  await page.locator('[data-annales]').click();
  await expect(page.locator('[data-annee]')).toHaveCount(5);
  await expect(page.locator('[data-avis-chapitre]')).toHaveCount(0);
});
