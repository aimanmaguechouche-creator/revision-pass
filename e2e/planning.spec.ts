import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { FauxAgenda } from '../tests/aides/fauxAgenda';
import { montrerBoutons, verifierZones } from '../tests/aides/zones';
import { fermerReglage, ouvrirReglage } from '../tests/aides/reglages';
import { sansRetourAccueil } from '../tests/aides/reouverture';

// Étape 12, livraison 1 : l'onglet Planning dans le vrai navigateur. Fiches et cartes fictives, aucun appel à Google ni à Gemini.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const BASE = 'revision-pass-preview';
type Lignes = Record<string, Record<string, unknown>[]>;
async function ecrireBase(page: Page, lignes: Lignes): Promise<void> {
  if (!Object.keys(lignes).length) return;
  await page.evaluate(async ([nom, l]) => {
    const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open(nom as string); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const t = db.transaction(Object.keys(l), 'readwrite');
    for (const [store, x] of Object.entries(l as Lignes)) for (const y of x) t.objectStore(store).put(y);
    await new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onabort = () => ko(t.error); });
    db.close();
  }, [BASE, lignes] as const);
}
const lireBase = (page: Page, store: string): Promise<Record<string, unknown>[]> => page.evaluate(async ([nom, s]) => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(nom!); r.onsuccess = () => ok(r.result); });
  const l = await new Promise<Record<string, unknown>[]>((ok) => { const r = db.transaction(s!).objectStore(s!).getAll(); r.onsuccess = () => ok(r.result as Record<string, unknown>[]); });
  db.close();
  return l;
}, [BASE, store] as const);
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); };
const fiche = (id: string, annee: string, edition: string, numero: number, titre: string, partie: number, graines: string[], matiere = 'bca') => ({
  id, drive: id, canCopy: true, nom: `Fiche fictive ${id}.pdf`, chemin: 'Cours', racine: 'r0', md5: `m${id}`, modifie: '2027-01-02T08:00:00.000Z', taille: 1000, genre: 'fiche', matiere, annee,
  statut: 'range', raison: null, identification: { numero, titre, edition, partie: { n: partie, total: null, fin: false }, plages: [] }, confirme: false, lecture: 'texte', modele: null,
  pages: ['couv' + id, ...graines].map((g, p) => ({ type: 'tapee', numero: p || null, empreinte: g, mots: 80, sig: Array.from({ length: 10 }, (_, k) => `${g}x${k}`).join(' ') })), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 1, source: 'supmed',
});
const g = (x: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${x}${i + 1}`);
const FICHES = [fiche('p1', 'precedente', '2025-2026', 3, 'Lois fictives', 1, g('a', 6)), fiche('p2', 'precedente', '2025-2026', 3, 'Lois fictives', 2, g('b', 5)), fiche('q1', 'precedente', '2025-2026', 4, 'Autre cours fictif', 1, g('c', 4))];
const carte = (id: string, fichier: string, page: number) => { const c = carteDe(id, { matiere: 'bca', chapitre: 3, recto: `Question ${id} ?` }); return { ...c, source: { ...c.source, fichier, md5: `m${fichier}`, page, edition: '2025-2026' } }; };
const erreurs: string[] = [];
test.afterEach(() => { expect(erreurs).toEqual([]); });
async function preparer(page: Page, quand: string, lignes: Lignes): Promise<void> {
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|access control/i.test(m.text())) erreurs.push(m.text()); });
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await page.clock.setFixedTime(new Date(quand));
  await page.goto('/#/planning');
  await expect(page.locator('[data-tableau-vide]')).toBeVisible();
  await ecrireBase(page, lignes);
  await page.reload();
  await expect(page.locator('[data-ajouter-cours]')).toBeEnabled();
}
// Un bloc de la journée (ou une ligne « À reprendre demain ») : le toucher met son détail à droite, avec ses actions.
const choisir = async (page: Page, id: string): Promise<void> => {
  await page.locator(`[data-entree="${id}"] [data-choisir]`).click();
  await expect(page.locator('[data-detail-jour]')).toHaveAttribute('data-detail-jour', `j:${id}`);
};
const detail = (page: Page) => page.locator('[data-detail-jour]');
const choisirSur = async (page: Page, attribut: string, id: string): Promise<void> => {
  await page.locator(`[${attribut}="${id}"] [data-choisir]`).click();
  await expect(page.locator('[data-detail-jour]')).toHaveAttribute('data-detail-jour', `j:${id}`);
};
const jourDeLaBande = (page: Page, iso: string) => page.locator(`[data-jour="${iso}"]`);
const matiereDuCours = (page: Page, m: string): Promise<void> => page.locator(`[data-formulaire] [data-puce-matiere="${m}"]`).click();
const LUNDI = '2027-01-11T17:00:00Z';
const remplir = async (page: Page, chapitre: string): Promise<void> => {
  await page.locator('[data-ajouter-cours]').click();
  await matiereDuCours(page, 'bca');
  await page.getByLabel('Chapitre', { exact: true }).selectOption({ label: chapitre });
};
const lignes = async (page: Page) => (await lireBase(page, 'lignes')) as unknown as { id: string; j0: number; long: string; pages: { fichier: string; de: number; a: number }[] }[];
const jours = async (page: Page) => (await lireBase(page, 'jours')).map((j) => `${String(j.r)}${String(j.id).includes(':R') ? 'R' : ''} ${String(j.etat)}`).sort();

test('ajouter un cours, corriger la dernière page, 2ᵉ chapitre, « Fait », annuler, réouverture', async ({ page }, info) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES });
  await remplir(page, '3. Lois fictives');
  await expect(page.locator('[data-pages]')).toHaveText('p. 2 à 7');
  await page.getByLabel('Une page de moins').click();
  await page.getByLabel('Une page de moins').click();
  await expect(page.locator('[data-pages]')).toHaveText('p. 2 à 5');
  await page.screenshot({ path: info.outputPath('formulaire.png') });
  await page.locator('[data-deuxieme-chapitre]').click();
  await expect(page.locator('[data-message-discret]')).toContainText('2ᵉ chapitre');
  await page.getByLabel('Chapitre', { exact: true }).selectOption({ label: '4. Autre cours fictif' });
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-formulaire]')).toHaveCount(0);
  await expect(page.locator('[data-entree]')).toHaveCount(2);
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-compte-suivi]')).toHaveText('2 cours suivis · 2 J aujourd\'hui · 0 en retard');
  // Le CM suivant du même chapitre commence à la page d'après.
  await remplir(page, '3. Lois fictives');
  await expect(page.locator('[data-pages]')).toHaveText('p. 6 et 7');
  await expect(page.locator('[data-meme-cm]')).toBeVisible();
  await page.getByRole('button', { name: 'Même CM' }).click();
  await expect(page.locator('[data-formulaire]')).toHaveCount(0);
  const l = await lignes(page);
  expect(l.map((x) => x.pages.map((p) => [p.fichier, p.de, p.a])).sort()).toEqual([[['p1', 2, 7]], [['q1', 2, 5]]]);
  // Fait, puis annulé, puis fait.
  await page.locator('[data-vue-planning="journee"]').click();
  const entree = page.locator('[data-entree]').filter({ hasText: 'Lois fictives' });
  await entree.locator('[data-choisir]').click();
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-entree]')).toHaveCount(1);
  await page.locator('[data-message-annulable] button').click();
  await expect(page.locator('[data-entree]')).toHaveCount(2);
  expect(await jours(page)).toEqual([]);
  await entree.locator('[data-choisir]').click();
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="33"]').click();
  await expect(page.locator('[data-fait-jour]')).toContainText('J0 · Lois fictives');
  await page.reload();
  await expect(page.locator('[data-entree]')).toHaveCount(1);
  expect(await jours(page)).toEqual(['0 fait']);
  await page.screenshot({ path: info.outputPath('planning.png'), fullPage: true });
});

test('cours passé : J faits et pas faits ; J raté regroupé, renfort, vacances et « Simuler une date »', async ({ page }, info) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: [carte('c1', 'p1', 3), carte('c2', 'p2', 3)] as never, 'niveaux-cartes': [{ id: 'c1', h: [[Math.floor(Date.parse('2027-01-05T12:00:00Z') / 86_400_000), 3, 3]] }] });
  await remplir(page, '3. Lois fictives');
  await page.locator('[data-quel-jour] [data-segment="autre"]').click();
  await page.getByLabel('Date du cours').first().fill('2027-01-04');
  await page.getByLabel('Date du cours').first().blur();
  await expect(page.locator('[data-j-passes] select')).toHaveCount(3); // J0, J1, J3 ; le J7 est aujourd'hui
  await expect(page.getByLabel('J0', { exact: true })).toHaveValue('67'); // cartes déjà révisées depuis le CM
  await page.getByLabel('J1', { exact: true }).selectOption('33');
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-entree]')).toContainText('J7 · Lois fictives');
  await expect(page.locator('[data-entree]')).toContainText('regroupé avec le J3');
  expect(await jours(page)).toEqual(['0 fait', '1 fait']);
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="67"]').click();
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-j-renfort="7"]')).toContainText('16 janv.'); // le samedi suivant
  expect(await jours(page)).toEqual(['0 fait', '1 fait', '3 regroupe', '7 fait', '7R prevu']);
  await aller(page, '#/reglages/diagnostic');
  await ouvrirReglage(page, 'simuler-date');
  await page.getByLabel('Date à simuler').fill('2027-01-16');
  await expect(page.locator('[data-simulation-j]')).toContainText('Renfort du J7 : Lois fictives, p. ');
  await page.getByLabel('Date à simuler').fill('2027-01-18');
  await expect(page.locator('[data-simulation-j]')).toContainText('J14 : Lois fictives, p. ');
  expect(await jours(page)).toHaveLength(5); // lecture seule
  await aller(page, '#/planning');
  await page.locator('[data-ligne]').click();
  const datesJ = page.locator('[data-dates-j] li');
  await expect(datesJ).toHaveText([/^J0 : fait le lun\. 4 janv\./, /^J1 : fait le mar\. 5 janv\./, /^J3 : regroupé avec le J7, le lun\. 11 janv\./, /^J7 : fait le lun\. 11 janv\./, /^Renfort du J7 : prévu le sam\. 16 janv\./, /^J14 : prévu le lun\. 18 janv\./, /^J30 : prévu le mer\. 3 févr\./]);
  // La durée du CM se choisit en heures ; la valeur enregistrée garde son ancien nom.
  const duree = page.locator('[data-detail]').getByLabel('Durée du CM');
  await expect(duree.locator('option')).toHaveText(['1 h', '2 h', 'Plus de 2 h']);
  await expect(duree).toHaveValue('moyenne');
  await duree.selectOption({ label: '1 h' });
  await expect.poll(async () => (await lignes(page))[0]!.long).toBe('courte');
  await page.screenshot({ path: info.outputPath('detail.png'), fullPage: true });
});

test('supprimer un cours : confirmation, cartes en sommeil, restauré depuis les réglages avec ses J', async ({ page }) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: [carte('c1', 'p1', 3), carte('c2', 'p2', 3)] as never });
  await remplir(page, '3. Lois fictives');
  await page.locator('[data-valider-cours]').click();
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="100"]').click();
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne]').click();
  await page.locator('[data-supprimer-ligne]').click();
  await expect(page.locator('[data-confirmer-suppression]')).toContainText('1 J fait part avec lui, et sa flashcard est mise en sommeil');
  await page.locator('[data-supprimer-oui]').click();
  await expect(page.locator('[data-tableau-vide]')).toBeVisible();
  await aller(page, '#/flashcards/bca/3');
  await expect(page.getByText('Question c2 ?')).toBeVisible();
  await expect(page.getByText('Question c1 ?')).toHaveCount(0);
  await expect(page.locator('[data-cartes-dormantes="1"]')).toBeVisible();
  await aller(page, '#/reglages/sauvegardes');
  await ouvrirReglage(page, 'corbeille-tableau');
  await expect(page.locator('[data-voir-corbeille="corbeille-tableau"]')).toContainText('1, gardé 30 jours');
  await expect(page.locator('[data-ligne-supprimee]')).toContainText('1 J fait');
  await page.locator('[data-ligne-supprimee] button').click();
  await expect(page.locator('[data-ligne-supprimee]')).toHaveCount(0);
  await aller(page, '#/flashcards/bca/3');
  await expect(page.getByText('Question c1 ?')).toBeVisible();
  expect(await jours(page)).toEqual(['0 fait']);
});

test('fiche en attente, puis arrivée ; fiche de l\'année réécrite : pages à vérifier, confirmées à la main', async ({ page }) => {
  await preparer(page, LUNDI, {});
  await page.locator('[data-ajouter-cours]').click();
  await matiereDuCours(page, 'bca');
  await page.getByLabel('Chapitre', { exact: true }).selectOption('autre');
  await page.getByLabel('Titre du cours').fill('Lois fictives');
  await page.locator('[data-valider-cours]').click();
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne]')).toContainText('fiche en attente');
  await ecrireBase(page, { 'fichiers-drive': FICHES });
  await page.reload();
  await expect(page.locator('[data-verifier]')).toContainText('sa fiche est là');
  await page.locator('[data-confirmer-pages]').click();
  await expect(page.locator('[data-a-verifier]')).toHaveCount(0);
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne]')).toContainText('p. 2 à 7');
  await ecrireBase(page, { 'fichiers-drive': [fiche('n1', 'courante', '2026-2027', 3, 'Lois fictives', 1, [...g('z', 4), 'a5', 'a6'])] });
  await page.reload();
  await expect(page.locator('[data-verifier]')).toContainText('la fiche a changé');
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne]')).toContainText('(à vérifier)');
  await page.locator('[data-confirmer-pages]').click();
  await expect(page.locator('[data-a-verifier]')).toHaveCount(0);
  expect((await lignes(page))[0]!.pages[0]!.fichier).toBe('n1');
});

test('biostatistique sans fiche principale : la question d\'abord, ma réponse coche la case', async ({ page }) => {
  await preparer(page, LUNDI, { 'fichiers-drive': [fiche('s5', 'precedente', '2025-2026', 3, 'Loi fictive', 1, g('a', 4), 'biostat'), fiche('s4', 'ancienne', '2024-2025', 3, 'Loi fictive', 1, g('b', 6), 'biostat')] });
  await page.locator('[data-ajouter-cours]').click();
  await matiereDuCours(page, 'biostat');
  await page.getByLabel('Chapitre', { exact: true }).selectOption({ label: '3. Loi fictive' });
  await expect(page.locator('[data-pages]')).toHaveCount(0);
  await page.locator('[data-choisir-fiche="2024-2025"]').click();
  await expect(page.locator('[data-pages]')).toHaveText('p. 2 à 7');
  await page.locator('[data-valider-cours]').click();
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne]')).toContainText('p. 2 à 7');
  expect((await lignes(page))[0]!.pages[0]!.fichier).toBe('s4');
  // Changer de fiche ensuite : dit avant.
  await aller(page, '#/reglages/cours');
  await ouvrirReglage(page, 'fiches-principales');
  await page.locator('[data-changer-fiche]').click();
  await expect(page.locator('[data-cours-suivis="1"]')).toContainText('garde ses J');
});

test('l\'iPad coupe toutes les lectures à l\'ouverture : le tableau et les cartes reviennent tout seuls, sans toucher à rien', async ({ page }) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: [carte('c1', 'p1', 3)] as never });
  await remplir(page, '3. Lois fictives');
  await page.locator('[data-valider-cours]').click();
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne]')).toHaveCount(1);
  // Toute transaction est annulée sans raison, comme par iPadOS, jusqu'à ce que `couper` soit faux.
  await page.addInitScript(() => {
    const w = window as unknown as { couper: boolean; coupees: number };
    w.couper = true; w.coupees = 0;
    const vraie = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...a: Parameters<IDBDatabase['transaction']>) {
      const t = vraie.apply(this, a);
      if (w.couper) { w.coupees++; queueMicrotask(() => { try { t.abort(); } catch { /* déjà finie */ } }); }
      return t;
    };
  });
  await page.reload();
  const coupees = () => page.evaluate(() => (window as unknown as { coupees: number }).coupees);
  await expect.poll(coupees).toBeGreaterThan(8);
  await page.waitForTimeout(2000); // les essais rapprochés sont finis
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne]')).toHaveCount(0);
  await page.evaluate(() => { (window as unknown as { couper: boolean }).couper = false; });
  await expect(page.locator('[data-ligne]')).toHaveCount(1, { timeout: 25_000 });
  expect(await lignes(page)).toHaveLength(1);
});

// ---- livraison 2 : faire un J ----------------------------------------------------------------------------------------------------------------
const J11 = Math.floor(Date.parse('2027-01-11T12:00:00Z') / 86_400_000);
const ligneDe = (id: string, avant: number, plus: Record<string, unknown> = {}) => ({ id, m: 'bca', c: 3, titre: 'Lois fictives', j0: J11 - avant, pages: [{ fichier: 'p1', md5: 'mp1', ed: '2025-2026', de: 2, a: 4 }], ed: '2025-2026', dif: 'moyen', long: 'moyenne', attente: false, cree: 1, ...plus });
const jourDuJ = (ligne: string, r: number, avant: number, plus: Record<string, unknown> = {}) => ({ id: `${ligne}:${r}`, ligne, r, etat: 'fait', d: J11 - avant, s: 67, f: [2, 3], ct: 'normal', prev: 30, ...plus });
const TROIS = [2, 3, 4].map((p) => carte(`k${p}`, 'p1', p));
async function noterCarte(page: Page, niveau: number): Promise<void> {
  await page.waitForTimeout(400); // le garde contre le double appui
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(400);
  await page.locator(`[data-niveau="${niveau}"]`).click();
}

test('faire un J : cartes par tours, app rouverte au milieu, « Terminer » demande confirmation, ressenti, temps corrigé, score', async ({ page }, info) => {
  test.setTimeout(90_000); // zones vérifiées dans les deux états de la séance
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: TROIS as never, lignes: [ligneDe('l1', 1)], jours: [jourDuJ('l1', 0, 1)] });
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne="l1"] [data-couleur="vert-fonce"]')).toHaveText('il y a 1 jour');
  await expect(page.locator('[data-ligne="l1"] [data-score]')).toHaveText('score 67');
  await page.locator('[data-vue-planning="journee"]').click();
  await detail(page).locator('[data-commencer-j="l1:1"]').click();
  await expect(page.locator('[data-ecran="seance"] h1')).toHaveText('Lois fictives');
  await expect(page.locator('[data-place]')).toHaveText('Tour 1 · 1 sur 3');
  await expect(page.locator('[data-terminer]')).toHaveCount(0);
  await noterCarte(page, 3);
  await expect(page.locator('[data-place]')).toHaveText('Tour 1 · 2 sur 3');
  await verifierZones(page, 'séance d’un J');
  await page.reload();
  await expect(page.locator('[data-place]')).toHaveText('Tour 1 · 2 sur 3');
  await montrerBoutons(page);
  await page.locator('[data-plus-tard-j]').click();
  await expect(page.locator('[data-entree] [data-commence]')).toBeVisible();
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="l1"]').click();
  await page.locator('[data-detail] [data-reprendre-j="l1:1"]').click();
  await noterCarte(page, 1);
  await noterCarte(page, 1);
  await expect(page.locator('[data-fin-tour="1"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('fin-tour.png') });
  await verifierZones(page, 'séance J fin de tour');
  await page.waitForTimeout(400);
  await montrerBoutons(page);
  await page.locator('[data-terminer]').click();
  await expect(page.locator('[data-confirmer-j]')).toContainText('Compter ce J comme fait ?');
  await verifierZones(page, 'séance J à confirmer');
  await page.waitForTimeout(400);
  await page.locator('[data-confirmer-non]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-tour-suivant]').click();
  await noterCarte(page, 3);
  expect(await jours(page)).toEqual(['0 fait']);
  await noterCarte(page, 3);
  await expect(page.locator('[data-j-fait="l1:1"]')).toContainText('J1 fait');
  await expect(page.locator('.nav')).toBeVisible();
  expect(await jours(page)).toEqual(['0 fait', '1 fait']);
  // App fermée avant le ressenti : redemandé dans le Planning, puis sur l'écran du J.
  await aller(page, '#/planning');
  await page.locator('[data-vue-planning="journee"]').click();
  await expect(page.locator('[data-sans-ressenti="l1:1"]')).toBeVisible();
  await aller(page, '#/planning/j/l1/1');
  await page.waitForTimeout(400);
  await page.locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-score-j]')).toContainText('Score : 47 sur 100 · travaillé aujourd\'hui'); // 0,6 × 33,3 + 0,4 × 67
  // De 5 en 5, sur des multiples de 5, jamais moins de 5 ; le temps mesuré (ici 0) reste exact tant que je n'y touche pas.
  await expect(page.locator('[data-temps-reel="0"]')).toBeVisible();
  await expect(page.getByLabel('Moins de temps')).toBeDisabled();
  await page.getByLabel('Plus de temps').click();
  await expect(page.locator('[data-temps-reel="5"]')).toBeVisible();
  await expect(page.getByLabel('Moins de temps')).toBeDisabled();
  await page.getByLabel('Plus de temps').click();
  await expect(page.locator('[data-temps-reel="10"]')).toBeVisible();
  expect((await lireBase(page, 'jours')).find((j) => j.id === 'l1:1')).toMatchObject({ s: 67, ms: 600_000, t: 2, f: [1, 3], q: false });
  await page.screenshot({ path: info.outputPath('j-fait.png') });
  await verifierZones(page, 'séance J fait');
  // Annuler la dernière réponse : le J redevient à faire, à la même carte.
  await page.waitForTimeout(400);
  await montrerBoutons(page);
  await page.locator('[data-annuler-reponse]').click();
  await expect(page.locator('[data-place]')).toHaveText('Tour 2 · 2 sur 2');
  expect(await jours(page)).toEqual(['0 fait']);
});

test('J complet : relecture chronométrée même app quittée, retour depuis la fiche ; cours sans fiche : relecture puis ressenti', async ({ page }, info) => {
  test.setTimeout(90_000); // zones vérifiées dans les deux états de la séance
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: [TROIS[0]] as never, lignes: [ligneDe('l1', 3), ligneDe('l2', 1, { c: null, titre: 'Cours sans fiche', pages: [], ed: null, attente: true })],
    jours: [jourDuJ('l1', 0, 3), jourDuJ('l1', 1, 2, { s: 0, f: [0, 3] }), jourDuJ('l2', 0, 1, { f: null })] });
  await choisir(page, 'l1:3');
  await expect(detail(page)).toContainText('J complet');
  await expect(detail(page).locator('[data-duree="56"]')).toHaveText('56 min (durée de départ)');
  await page.locator('[data-commencer-j="l1:3"]').click();
  await expect(page.locator('[data-relecture="a-faire"]')).toContainText('p. 2 à 4');
  await expect(page.locator('.nav')).toBeHidden(); // un J aussi s'ouvre en plein écran
  await page.screenshot({ path: info.outputPath('relecture.png') });
  await verifierZones(page, 'séance J relecture');
  await page.waitForTimeout(400);
  await page.locator('[data-relire]').click();
  await expect(page).toHaveURL(/#\/cours\/bca\/3\/lire\/p1\/2$/);
  await expect(page.locator('[data-retour-seance]')).toHaveText('Séance');
  await expect(page.locator('.nav')).toBeVisible(); // « Voir la fiche » la remet
  await page.clock.setFixedTime(new Date(Date.parse(LUNDI) + 25 * 60_000));
  await page.reload(); // app fermée pendant la lecture
  await aller(page, '#/planning');
  await choisir(page, 'l1:3');
  await page.locator('[data-reprendre-j="l1:3"]').first().click();
  await expect(page.locator('[data-relecture="en-cours"]')).toBeVisible();
  await page.locator('[data-ouvrir-fiche]').first().click(); // rouvrir la fiche ne remet pas le temps à zéro et ne termine rien
  await expect(page).toHaveURL(/#\/cours\/bca\/3\/lire\/p1\/2$/);
  await page.goBack();
  await expect(page.locator('[data-relecture="en-cours"]')).toBeVisible();
  await verifierZones(page, 'séance J relecture en cours');
  await page.waitForTimeout(400);
  await page.locator('[data-relu]').click();
  await noterCarte(page, 4);
  await expect(page.locator('[data-temps-reel="25"]')).toBeVisible();
  await aller(page, '#/planning');
  await choisir(page, 'l2:1');
  await page.locator('[data-commencer-j="l2:1"]').click();
  await expect(page.locator('[data-relecture]')).toContainText('Pas encore de flashcards');
  await verifierZones(page, 'séance J relecture sans cartes');
  await page.waitForTimeout(400);
  await page.locator('[data-deja-relu]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-ressenti-valeur="100"]').click();
  await expect(page.locator('[data-score-j="100"]')).toBeVisible();
  await expect(page.locator('[data-sans-relecture]')).toBeVisible();
  expect(await jours(page)).toEqual(['0 fait', '0 fait', '1 fait', '1 fait', '3 fait']);
});

// Éléments de la séance d'un J sans test avant la refonte du style (26/12/2026).
test('J confirmé avant la fin, J suivant proposé ; plus de carte à voir : recommencer ou compter ; renfort', async ({ page }) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: TROIS as never, lignes: [ligneDe('l1', 1), ligneDe('l2', 3, { c: null, titre: 'Cours suivant', pages: [], ed: null, attente: true })],
    jours: [jourDuJ('l1', 0, 1), jourDuJ('l2', 0, 3, { f: null }), jourDuJ('l2', 1, 2, { f: null }), { id: 'l2:R1', ligne: 'l2', r: 1, etat: 'prevu', d: J11 }] });
  await detail(page).locator('[data-commencer-j="l1:1"]').click();
  await noterCarte(page, 3);
  // Plus de carte : les deux dernières sont supprimées ailleurs.
  const garder = (l: string[]) => ecrireBase(page, { flashcards: TROIS.map((c) => ({ ...c, etat: l.includes(c.id) ? 'active' : 'corbeille', supprimee: l.includes(c.id) ? null : 1 })) as never });
  await garder([]);
  await page.reload();
  await expect(page.locator('[data-j-vide]')).toBeVisible();
  await verifierZones(page, 'séance J sans carte');
  // Une carte arrivée depuis (refaite) : « Recommencer » repart avec elle, une seule fois.
  await ecrireBase(page, { flashcards: [carte('k9', 'p1', 3)] as never });
  await page.reload();
  await expect(page.locator('[data-j-vide]')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('[data-recommencer-j]').click();
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await expect(page.locator('[data-place]')).toContainText('1 sur 1');
  await ecrireBase(page, { flashcards: [{ ...carte('k9', 'p1', 3), etat: 'corbeille', supprimee: 1 }] as never });
  await page.reload();
  await expect(page.locator('[data-j-vide]')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('[data-compter-j]').click();
  await expect(page.locator('[data-j-fait="l1:1"]')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('[data-ressenti-valeur="0"]').click();
  await expect(page.locator('[data-score-j]')).toBeVisible();
  await expect(page.locator('.bouton.principal')).toHaveCount(1);
  // Le J suivant de la liste, sans repasser par le Planning.
  await expect(page.locator('[data-j-suivant]')).toContainText('Cours suivant');
  await page.waitForTimeout(400);
  await page.locator('[data-j-suivant]').click();
  await expect(page.locator('[data-ecran="seance"] h1')).toHaveText('Cours suivant');
  await expect(page.locator('[data-relecture="a-faire"]')).toBeVisible();
  expect((await jours(page)).filter((x) => x === '1 fait')).toHaveLength(2);
});

test('J terminé avant la fin : « Oui » le compte une seule fois ; renfort d\'un J : mêmes boutons', async ({ page }) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: TROIS as never, lignes: [ligneDe('l1', 5)], jours: [jourDuJ('l1', 0, 5), jourDuJ('l1', 1, 4), jourDuJ('l1', 3, 2, { s: 0, f: [0, 3] }), { id: 'l1:R3', ligne: 'l1', r: 3, etat: 'prevu', d: J11 }] });
  await aller(page, '#/planning/j/l1/R3');
  await page.locator('[data-commencer-j]').click();
  await expect(page.locator('[data-ecran="seance"]')).toContainText(/Renfort du J3/);
  await expect(page.locator('[data-relecture="a-faire"]')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('[data-deja-relu]').click();
  await expect(page.locator('[data-place]')).toContainText('1 sur 3');
  await verifierZones(page, 'séance renfort');
  await noterCarte(page, 3); await noterCarte(page, 1); await noterCarte(page, 1);
  await expect(page.locator('[data-fin-tour="1"]')).toBeVisible();
  await page.waitForTimeout(400);
  await montrerBoutons(page);
  await page.locator('[data-terminer]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-confirmer-oui]').click();
  await expect(page.locator('[data-j-fait="l1:R3"]')).toBeVisible();
  await verifierZones(page, 'séance renfort fait');
  await expect(page.locator('[data-ressenti-valeur]')).toHaveCount(0); // un renfort n'a pas de ressenti
  expect((await jours(page)).filter((x) => x === '3R fait')).toHaveLength(1);
  await page.locator('[data-fini]').click();
  await expect(page.locator('[data-ecran="planning"]')).toBeVisible();
});

test('saisie du soir en un bloc ; temps réel après 3 J ; couleurs simulées ; J d\'un autre jour ou cours supprimé : rien ne se commence', async ({ page }, info) => {
  const mesures = [1, 2, 3].flatMap((n) => [ligneDe(`m${n}`, 2, { c: null, titre: `Cours ${n}`, pages: [] })]);
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, lignes: [...mesures, ligneDe('x1', 0), ligneDe('x2', 0, { pages: [{ fichier: 'p1', md5: 'mp1', ed: '2025-2026', de: 5, a: 7 }], cree: 2 }), ligneDe('a', 1, { c: null, titre: 'Cours a', pages: [] }), ligneDe('b', 1, { c: null, titre: 'Cours b', pages: [] })],
    jours: [...[14, 18, 12].flatMap((min, i) => [jourDuJ(`m${i + 1}`, 0, 2, { f: null }), jourDuJ(`m${i + 1}`, 1, 1, { f: null, ms: min * 60_000, t: 1, q: false })]), jourDuJ('a', 0, 1, { f: null }), jourDuJ('b', 0, 1, { f: null }), jourDuJ('x1', 0, 0), jourDuJ('x2', 0, 0)] });
  await choisir(page, 'a:1');
  await expect(detail(page).locator('[data-duree="14"]')).toHaveText('environ 14 min (ton temps réel)');
  await page.locator('[data-ouvrir-saisie]').click();
  await page.locator('[data-saisie="a:1"] [data-valeur="67"]').click();
  await page.locator('[data-saisie="b:1"] [data-valeur="0"]').click();
  await page.screenshot({ path: info.outputPath('saisie.png'), fullPage: true });
  await page.locator('[data-enregistrer-saisie]').click();
  await expect(page.locator('[data-saisie-soir]')).toHaveCount(0);
  await expect(page.locator('[data-entree]')).toHaveCount(0);
  expect((await jours(page)).filter((x) => x === '1 fait')).toHaveLength(5);
  await page.screenshot({ path: info.outputPath('tableau.png'), fullPage: true });
  await aller(page, '#/reglages/diagnostic');
  await ouvrirReglage(page, 'simuler-date');
  await page.getByLabel('Date à simuler').fill('2027-01-13');
  const deux = page.locator('[data-simulation-couleurs] li', { hasText: 'Lois fictives' }); // même chapitre, même nom : les pages les distinguent
  await expect(deux).toHaveCount(2);
  await expect(deux.nth(0)).toContainText('Lois fictives, p. 2 à 4');
  await expect(deux.nth(1)).toContainText('Lois fictives, p. 5 à 7');
  await expect(page.locator('[data-simulation-couleurs] li', { hasText: 'Cours a' })).toContainText('Cours a, fiche en attente');
  for (const [date, couleur] of [['2027-01-13', 'vert-fonce'], ['2027-01-14', 'vert'], ['2027-01-17', 'vert-clair'], ['2027-01-22', 'orange'], ['2027-02-01', 'rouge']] as const) {
    await page.getByLabel('Date à simuler').fill(date);
    await expect(page.locator('[data-simulation-couleurs] li', { hasText: 'Cours a' }).locator('[data-couleur]')).toHaveAttribute('data-couleur', couleur);
  }
  await expect(page.locator('[data-simulation] button')).toHaveCount(0);
  await aller(page, '#/planning/j/a/3');
  await expect(page.locator('[data-j-absent="pas-a-faire"]')).toBeVisible();
  await verifierZones(page, 'séance J pas à faire');
  await expect(page.locator('[data-commencer-j]')).toHaveCount(0);
  await aller(page, '#/planning/j/zz/3');
  await expect(page.locator('[data-j-absent="supprime"]')).toBeVisible();
  await verifierZones(page, 'séance J supprimé');
  expect(await lireBase(page, 'seances')).toEqual([]);
});

test('15 min d\'anatomie : commencer, app rouverte, annuler, fin au chronomètre, « fait », réglage à 0, date simulée', async ({ page }, info) => {
  const anat = (id: string, matiere: string, avant: number) => ({ carte: carteDe(id, { matiere: matiere as never, chapitre: 1, recto: `Question ${id} ?` }), suivi: { id, h: [[J11 - avant, 3, 3]] } });
  const l = [anat('a1', 'anat-abdomen', 40), anat('b1', 'anat-tronc', 60), anat('c1', 'anat-tete', 50)];
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: l.map((x) => x.carte) as never, 'niveaux-cartes': l.map((x) => x.suivi), lignes: [ligneDe('l1', 1)], jours: [jourDuJ('l1', 0, 1)] });
  await expect(page.locator('[data-anatomie="a-faire"]')).toContainText('15 min d\'anatomie');
  await expect(page.locator('[data-anatomie-cartes]')).toHaveText('3 cartes à revoir, au chronomètre');
  await expect(page.locator('[data-resume-jour]')).toContainText('15 min d\'anatomie');
  await page.screenshot({ path: info.outputPath('ligne-anatomie.png') });
  await page.locator('[data-anatomie] [data-choisir]').click();
  await page.locator('[data-commencer-anatomie]').click();
  await expect(page.locator('[data-ecran="seance"] h1')).toHaveText('15 min d\'anatomie');
  await expect(page.locator('[data-carte-seance="b1"]')).toBeVisible();
  await expect(page.locator('.nav')).toBeHidden(); // plein écran
  await expect(page.locator('[data-seance-infos]')).toHaveText('encore 15 min');
  await verifierZones(page, 'séance anatomie');
  await expect(page.locator('[data-terminer]')).toHaveCount(0);
  await noterCarte(page, 1);
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await page.waitForTimeout(400);
  await montrerBoutons(page);
  await page.locator('[data-annuler-reponse]').click();
  await expect(page.locator('[data-carte-seance="b1"]')).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('[data-niveau="1"]').click(); // la réponse annulée se montre déjà retournée
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await montrerBoutons(page);
  await page.locator('[data-plus-tard-j]').click();
  await expect(page.locator('[data-anatomie="encours"] [data-anatomie-cartes]')).toHaveText('3 cartes restantes, au chronomètre');
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-bloc-aujourdhui]')).toBeVisible();
  await expect(page.locator('[data-a-reprendre]')).toHaveCount(0);
  await aller(page, '#/planning');
  await page.locator('[data-anatomie] [data-choisir]').click();
  await page.locator('[data-reprendre-anatomie]').click();
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await page.clock.setFixedTime(new Date(Date.parse(LUNDI) + 16 * 60_000));
  await noterCarte(page, 3);
  await expect(page.locator('[data-fin-seance="2"]')).toContainText('Les 15 minutes sont passées.');
  await expect(page.locator('[data-nouvelle-seance]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('fin-anatomie.png') });
  await verifierZones(page, 'séance anatomie finie');
  await page.locator('[data-fini]').click();
  await expect(page.locator('[data-anatomie="fait"]')).toContainText('fait');
  await expect(page.locator('[data-commencer-anatomie]')).toHaveCount(0);
  await expect(page.locator('[data-resume-jour]')).not.toContainText('d\'anatomie');
  expect(await jours(page)).toEqual(['0 fait']);
  expect((await lireBase(page, 'seances')).filter((s) => s.g === 'anatomie')).toMatchObject([{ faits: 2, max: 15, niv: [1, 0, 1, 0] }]);
  // Lecture seule : demain, la ligne revient.
  await aller(page, '#/reglages/diagnostic');
  await ouvrirReglage(page, 'simuler-date');
  await page.locator('[data-bloc="simuler"]').getByRole('button', { name: 'Demain' }).click();
  await expect(page.locator('[data-simulation-anatomie="2"]')).toHaveText('15 min d\'anatomie : 2 cartes à revoir.');
  await aller(page, '#/reglages/planning');
  await page.getByLabel('Anatomie chaque jour, en minutes').fill('0');
  await expect.poll(async () => (await lireBase(page, 'reglages')).find((x) => x.id === 'tableau')).toMatchObject({ valeur: { anatomie: 0 } });
  await aller(page, '#/planning');
  await expect(page.locator('[data-entree]')).toHaveCount(1);
  await expect(page.locator('[data-anatomie]')).toHaveCount(0);
});

test('15 min d\'anatomie pendant les vacances, sans aucun cours suivi : dans « Si tu veux avancer »', async ({ page }) => {
  const jour = Math.floor(Date.parse('2026-11-10T12:00:00Z') / 86_400_000);
  await preparer(page, '2026-12-28T17:00:00Z', { flashcards: [carteDe('a1', { matiere: 'anat-tete' })] as never, 'niveaux-cartes': [{ id: 'a1', h: [[jour, 3, 3]] }] });
  await expect(page.locator('[data-facultatif="0"]')).toContainText('Si tu veux avancer');
  await expect(page.locator('[data-facultatif] [data-commencer-anatomie]')).toBeVisible();
});

// ---- étape 13, livraison 1 : les heures. Horaires et journées inventés.
const LIGNE = (id: string, j0: string, plus: Record<string, unknown> = {}) => ({ id, m: 'bca', c: null, titre: `Cours ${id}`, j0: Date.parse(j0) / 86_400_000, pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: Date.parse(`${j0}T12:00:00Z`), ...plus });
const FAIT = (ligne: string, r: number, d: string) => ({ id: `${ligne}:${r}`, ligne, r, etat: 'fait', d: Date.parse(d) / 86_400_000, s: 67, f: null });
const PLAGES = (semaine: [number, number][], plus: Record<string, unknown> = {}) => ({ id: 'plages', valeur: { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, () => ({ plages: semaine.map(([a, b]) => ({ debut: a * 60, fin: b * 60 })) })) }], cours: Array.from({ length: 7 }, () => false), ...plus } });
const placees = (page: Page) => page.locator('[data-journee] [data-entree]').evaluateAll((l) => l.map((x) => `${x.getAttribute('data-entree')} ${x.querySelector('.heures')?.textContent}`));

test('heures du jour : « Occupé » de 14 h à 15 h, « C\'est fini », annuler ; fin des cours du matin ; même plan après réouverture', async ({ page }, info) => {
  await preparer(page, '2027-01-12T13:05:00Z', { // mardi, 14 h 05
    reglages: [PLAGES([[14, 18]])], lignes: [LIGNE('a', '2027-01-11'), LIGNE('b', '2027-01-12')], jours: [FAIT('a', 0, '2027-01-11')],
  });
  expect(await placees(page)).toEqual(['b:0 14 h 05 – 15 h 35', 'a:1 15 h 50 – 16 h 20']);
  await page.locator('[data-occupe]').click();
  await page.getByLabel('Début', { exact: true }).fill('14:00');
  await page.getByLabel('Fin', { exact: true }).fill('15:00');
  await page.getByLabel('Type', { exact: true }).selectOption({ label: 'Colle ou tutorat' });
  await page.locator('[data-ajouter-occupe]').click();
  await expect(page.locator('[data-bloc-occupe]')).toContainText('14 h – 15 h');
  expect(await placees(page)).toEqual(['b:0 15 h 15 – 16 h 45', 'a:1 17 h – 17 h 30']); // 15 min de pause après une colle
  await page.screenshot({ path: info.outputPath('journee.png'), fullPage: true });
  await page.locator('[data-bloc-occupe] [data-choisir]').click();
  await page.locator('[data-cest-fini]').click();
  await expect(page.locator('[data-bloc-occupe] [data-fini]')).toHaveText('fini à 14 h 05');
  expect(await placees(page)).toEqual(['b:0 14 h 20 – 15 h 50', 'a:1 16 h 05 – 16 h 35']);
  await page.locator('[data-pas-fini]').click();
  await expect(page.locator('[data-cest-fini]')).toBeVisible();
  expect((await placees(page))[0]).toBe('b:0 15 h 15 – 16 h 45');
  const avant = await placees(page);
  const jours0 = await lireBase(page, 'jours');
  await page.reload();
  await expect(page.locator('[data-bloc-occupe]')).toBeVisible();
  expect(await placees(page)).toEqual(avant);
  expect(await lireBase(page, 'jours')).toEqual(jours0); // placer n'écrit jamais dans les J
  await expect.poll(async () => (await lireBase(page, 'placements')).length).toBe(1);
  await page.locator('[data-bloc-occupe] [data-choisir]').click();
  await page.getByRole('button', { name: 'Supprimer : occupé, 14 h – 15 h' }).click();
  await expect(page.locator('[data-bloc-occupe]')).toHaveCount(0);
  expect((await placees(page))[0]).toBe('b:0 14 h 05 – 15 h 35');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click(); // du message
  await expect(page.locator('[data-bloc-occupe]')).toHaveCount(1);
});

// J7 le jour dit : J0, J1 et J3 faits à leur date.
const J7 = (id: string, j0: string, dates: [string, string, string]) => ({ ligne: LIGNE(id, j0), jours: [0, 1, 3].map((r, i) => FAIT(id, r, dates[i]!)) });
const duMardi = (id: string) => J7(id, '2027-01-05', ['2027-01-05', '2027-01-06', '2027-01-08']);
const duMercredi = (id: string) => J7(id, '2027-01-06', ['2027-01-06', '2027-01-07', '2027-01-09']);
const suivis = (l: ReturnType<typeof J7>[]) => ({ lignes: l.map((x) => x.ligne), jours: l.flatMap((x) => x.jours) });

const EQUILIBRE = { id: 'tableau', valeur: { equilibre: true } }; // coupé au départ
test('équilibrer les fins de journée : « avancé d\'un jour », fait la veille puis annulé ; interrupteur coupé', async ({ page }, info) => {
  const avant = { reglages: [PLAGES([[14, 21]]), { id: 'vacances', valeur: [] }, EQUILIBRE], ...suivis([duMardi('a'), ...['b', 'c', 'd', 'e'].map(duMercredi)]) };
  await preparer(page, '2027-01-12T12:00:00Z', avant); // mardi, 13 h
  await expect(page.locator('[data-journee] [data-entree]')).toHaveCount(2);
  const e = page.locator('[data-entree="e:7"]');
  await expect(e.locator('[data-avance]')).toHaveText('avancé d\'un jour');
  await jourDeLaBande(page, '2027-01-13').click();
  await expect(page.locator('[data-plan-demain]')).toBeVisible();
  await expect(page.locator('[data-demain="e:7"]')).toHaveCount(0);
  await jourDeLaBande(page, '2027-01-12').click();
  await page.screenshot({ path: info.outputPath('avance.png') });
  await choisir(page, 'e:7');
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-fait-jour="e:7"]')).toContainText('J7 · Cours e');
  expect((await lireBase(page, 'jours')).find((x) => x.id === 'e:7')).toMatchObject({ etat: 'fait', d: Date.parse('2027-01-12') / 86_400_000 });
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(e.locator('[data-avance]')).toBeVisible();
  expect((await lireBase(page, 'jours')).some((x) => x.id === 'e:7')).toBe(false);
  // Le soir, trop tard pour lui donner une heure : à part, et encore dans la « Saisie du soir ».
  await page.clock.setFixedTime(new Date('2027-01-12T20:30:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-journee] [data-entree="e:7"], [data-sans-jour]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('notable.png') });
  await page.locator('[data-ouvrir-saisie]').click();
  await expect(page.locator('[data-saisie="e:7"]')).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2027-01-12T12:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await page.locator('[data-ouvrir-saisie]').click(); // avancé et sans heure : il reste à noter dans la « Saisie du soir »
  await expect(page.locator('[data-saisie="e:7"]')).toHaveCount(1);
  await page.locator('[data-fenetre="saisie"] [data-fermer-fenetre]').click();
  await aller(page, '#/reglages/planning');
  await page.getByLabel('Équilibrer les fins de journée').click();
  await expect.poll(async () => (await lireBase(page, 'reglages')).find((x) => x.id === 'tableau')?.valeur).toMatchObject({ equilibre: false });
  await aller(page, '#/planning');
  await expect(page.locator('[data-journee] [data-entree]')).toHaveCount(1);
  await jourDeLaBande(page, '2027-01-13').click();
  await expect(page.locator('[data-demain="e:7"]')).toHaveCount(1);
});
test('équilibrer les fins de journée : « repoussé à demain », à part, jamais sous « Pas de place aujourd\'hui »', async ({ page }, info) => {
  await preparer(page, '2027-01-12T12:00:00Z', { reglages: [PLAGES([[14, 21]]), { id: 'vacances', valeur: [] }, EQUILIBRE], ...suivis([...['a', 'b', 'c', 'd'].map(duMardi), duMercredi('e')]) });
  await expect(page.locator('[data-journee] [data-entree]')).toHaveCount(3);
  await expect(page.locator('[data-sans-jour]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('repousse.png') });
  await jourDeLaBande(page, '2027-01-13').click();
  await choisirSur(page, 'data-demain', 'd:7'); // repoussé : à faire ou à noter depuis demain
  await expect(detail(page).locator('[data-commencer-j="d:7"], [data-fait]')).toHaveCount(2);
});
test('tout est fait : la journée est finie, rien n\'est ajouté pour remplir la plage', async ({ page }) => {
  await preparer(page, '2027-01-12T13:05:00Z', { // mardi, 14 h 05
    reglages: [PLAGES([[14, 21]])], lignes: [LIGNE('a', '2027-01-12')], jours: [],
  });
  await choisir(page, 'a:0');
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-rien-aujourdhui]')).toHaveText('Tout est fait pour aujourd\'hui : ta journée est finie.');
  await expect(page.locator('[data-journee] > li:not([data-fait-jour])')).toHaveCount(0);
  await expect(page.locator('[data-journee] [data-fait-jour="a:0"]')).toHaveCount(1);
});

test('matin fini plus tôt : des J dès 30 min après, jamais pendant le repas ; « Pas de cours » demain ; fin d\'un cours de l\'après-midi', async ({ page }, info) => {
  await preparer(page, '2027-01-12T08:00:00Z', { // mardi, 9 h
    reglages: [PLAGES([[14, 18]])], lignes: [LIGNE('a', '2027-01-11'), LIGNE('b', '2027-01-12')], jours: [FAIT('a', 0, '2027-01-11')],
  });
  expect((await placees(page))[0]).toBe('b:0 14 h – 15 h 30');
  await page.locator('[data-fin-cm]').click();
  await page.getByLabel('Mes cours du matin finissent à, aujourd\'hui').fill('10:00');
  await page.getByLabel('Mes cours du matin finissent à, aujourd\'hui').blur();
  await expect(page.locator('[data-matin-habituel="aujourd\'hui"]')).toBeVisible();
  expect(await placees(page)).toEqual(['b:0 10 h 30 – 12 h', 'a:1 13 h – 13 h 30']);
  await page.locator('[data-fenetre="fin-cm"] [data-fermer-fenetre]').click();
  await expect(page.locator('[data-fin-cm-heure]')).toHaveText('10 h');
  await jourDeLaBande(page, '2027-01-13').click();
  await page.locator('[data-pas-de-cours="demain"]').click();
  await expect(page.locator('[data-plan-demain]')).toHaveAttribute('data-plan-demain', '1');
  await expect(page.locator('[data-demain="b:1"]')).toContainText('9 h – 9 h 30');
  await jourDeLaBande(page, '2027-01-12').click();
  await page.locator('[data-fin-cm]').click();
  await page.locator('[data-matin-habituel="aujourd\'hui"]').click();
  await page.locator('[data-fenetre="fin-cm"] [data-fermer-fenetre]').click();
  await expect(page.locator('[data-fin-cm-heure]')).toHaveText('comme d\'habitude');
  await expect.poll(async () => (await placees(page))[0]).toBe('b:0 14 h – 15 h 30');
  // Le J0 d'un cours de l'après-midi n'est jamais avant sa fin.
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="b"]').click();
  await page.getByLabel('Fin du cours', { exact: true }).fill('15:30');
  await page.getByLabel('Fin du cours', { exact: true }).blur();
  await page.locator('[data-fenetre="detail-cours"] [data-fermer-fenetre]').click(); // le détail est dans une petite fenêtre : on la ferme pour revenir à la journée
  await page.locator('[data-vue-planning="journee"]').click();
  await expect.poll(async () => (await placees(page)).find((x) => x.startsWith('b:0'))).toBe('b:0 15 h 30 – 17 h');
  // Une deuxième heure du même CM : l'heure de fin tapée dans l'ajout compte aussi.
  await page.locator('[data-ajouter-cours]').click();
  await matiereDuCours(page, 'bca');
  await page.getByLabel('Chapitre', { exact: true }).selectOption('autre');
  await page.getByLabel('Titre du cours').fill('Cours b');
  await page.getByLabel('Fin du cours (facultatif)').fill('16:15');
  await page.locator('[data-valider-cours]').click();
  await page.getByRole('button', { name: 'Même CM' }).click();
  await expect(page.locator('[data-formulaire]')).toHaveCount(0);
  await expect.poll(async () => (await placees(page)).find((x) => x.startsWith('b:0'))).toBe('b:0 16 h 15 – 17 h 45');
  expect(await lignes(page)).toHaveLength(2);
  await page.screenshot({ path: info.outputPath('matin.png'), fullPage: true });
});

test('J0 sans place : en tête, « Placer ce soir », puis « Pas ce soir » ; jour suivant : avec ses heures', async ({ page }, info) => {
  await preparer(page, '2027-01-12T17:00:00Z', { // mardi, 18 h : il reste 1 h
    reglages: [PLAGES([[14, 16], [18, 19]])], lignes: [LIGNE('a', '2027-01-12'), LIGNE('b', '2027-01-11')], jours: [FAIT('b', 0, '2027-01-11')],
  });
  await expect(page.locator('[data-journee] [data-entree="a:0"], [data-sans-jour]')).toHaveCount(0);
  expect(await placees(page)).toEqual(['b:1 18 h – 18 h 30']);
  await jourDeLaBande(page, '2027-01-13').click();
  await expect(page.locator('[data-demain="a:0"]')).toContainText('14 h – 15 h 30'); // jamais « toute la journée » : une heure, demain
  await choisirSur(page, 'data-demain', 'a:0');
  await page.locator('[data-placer-soir="a:0"]').click();
  await expect(page.locator('[data-aujourdhui]')).toBeVisible(); // ramené sur aujourd'hui, ce J ouvert
  expect(await placees(page)).toEqual(['b:1 18 h – 18 h 30', 'a:0 19 h – 20 h 30']);
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:a:0'); // le même bloc, à sa nouvelle place
  await page.reload();
  await choisir(page, 'a:0');
  await expect(page.locator('[data-pas-ce-soir="a:0"]')).toBeVisible();
  await page.locator('[data-pas-ce-soir="a:0"]').click();
  await expect(page.locator('[data-journee] [data-entree="a:0"]')).toHaveCount(0);
  // 19 janvier : J7 de a ; 26 : J14... La date se choisit, sans toucher au plan d'aujourd'hui.
  await page.getByLabel('Jour à regarder').fill('2027-01-19');
  await page.getByLabel('Jour à regarder').blur();
  await expect(page.locator('[data-jours-suivants]')).toHaveAttribute('data-jours-suivants', '2027-01-19');
  await expect(page.locator('[data-a-venir="a:7"]')).toContainText('14 h – 15 h');
  await page.screenshot({ path: info.outputPath('indicatif.png'), fullPage: true });
  await page.locator('[data-retour-aujourdhui]').click(); // la bande montrait la semaine du 19
  await jourDeLaBande(page, '2027-01-13').click();
  await expect(page.locator('[data-demain="a:0"]')).toContainText('14 h – 15 h 30');
});

// ---- « Jour de repos ». Vendredi 15 janvier : un J le jour même, deux le samedi, un le dimanche, un le lundi.
const J7le = (id: string, date: string) => { const d = Date.parse(date), iso = (n: number): string => new Date(d + n * 86_400_000).toISOString().slice(0, 10); return J7(id, iso(-7), [iso(-7), iso(-6), iso(-4)]); };
const SEMAINE_REPOS = (fin: number) => ({ reglages: [PLAGES([[9, 9.5], [14, fin]]), { id: 'vacances', valeur: [] }], ...suivis([J7le('v', '2027-01-15'), J7le('s1', '2027-01-16'), J7le('s2', '2027-01-16'), J7le('d', '2027-01-17'), J7le('l', '2027-01-18')]) });
const reposEnBase = async (page: Page) => (await lireBase(page, 'reglages')).filter((x) => String(x.id).startsWith('journee:') && (x.valeur as { repos?: boolean }).repos).map((x) => x.id).sort();
test('jour de repos : choisi pour le week-end, le vendredi prend ce qui tient, le reste « reporté » au lundi ; annuler remet tout', async ({ page }, info) => {
  await preparer(page, '2027-01-15T12:00:00Z', SEMAINE_REPOS(17)); // vendredi, 13 h
  const avant = await placees(page);
  expect(avant).toEqual(['v:7 14 h – 15 h']);
  await page.locator('[data-repos]').click();
  await expect(page.getByLabel('Premier jour', { exact: true })).toHaveValue('2027-01-16'); // au départ : le prochain week-end
  await expect(page.getByLabel('Dernier jour', { exact: true })).toHaveValue('2027-01-17');
  await expect(page.locator('[data-annonce-repos]')).toContainText('Samedi 16 et dimanche 17 janvier : 3 J prévus, 3 h en tout.');
  await expect(page.locator('[data-annonce-repos]')).toContainText('Le vendredi en prendra ce qui tient dans tes plages ; le reste passera au lundi 18 janvier, premier jour travaillé, puis aux jours suivants.');
  await page.screenshot({ path: info.outputPath('repos-choix.png') });
  await page.getByRole('button', { name: 'Valider le repos' }).click();
  await expect(page.locator('[data-repos-prevu]')).toContainText('Jour de repos prévu : samedi 16 et dimanche 17 janvier.');
  expect(await reposEnBase(page)).toEqual(['journee:2027-01-16', 'journee:2027-01-17']);
  await expect(page.locator('[data-journee] [data-avance]')).toHaveCount(1);
  expect((await placees(page))[0]).toBe(avant[0]);
  await expect(jourDeLaBande(page, '2027-01-16')).toContainText('repos');
  await jourDeLaBande(page, '2027-01-16').click();
  await expect(page.locator('[data-demain-repos]')).toContainText('Jour de repos');
  await page.getByLabel('Jour d\'après').click(); // dimanche
  await expect(page.locator('[data-indicatif-repos]')).toBeVisible();
  await page.getByLabel('Jour d\'après').click(); // lundi : le sien d'abord, puis les deux qui restent
  await expect(page.locator('[data-a-venir]')).toHaveCount(3);
  await expect(page.locator('[data-a-venir]').first()).toHaveAttribute('data-a-venir', 'l:7');
  await page.screenshot({ path: info.outputPath('repos-vendredi.png'), fullPage: true });
  // App rouverte : pareil. Annulé : exactement comme avant.
  await page.reload();
  await expect(page.locator('[data-journee] [data-avance]')).toHaveCount(1);
  if (await page.locator('[data-fenetre="repos"]').count()) await page.locator('[data-fenetre="repos"] [data-fermer-fenetre]').click(); // formulaire resté ouvert (dans sa petite fenêtre) : il se ferme, sinon « Valider » remettrait le repos
  await page.locator('[data-annuler-repos]').click();
  await expect(page.locator('[data-repos-prevu], [data-formulaire-repos]')).toHaveCount(0);
  expect(await placees(page)).toEqual(avant);
  expect(await reposEnBase(page)).toEqual([]);
  await page.getByRole('button', { name: 'Annuler', exact: true }).click(); // du message
  await expect(page.locator('[data-repos-prevu]')).toHaveCount(1);
  // Le samedi : rien, mais je peux avancer si je veux.
  await page.clock.setFixedTime(new Date('2027-01-16T09:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-jour-repos]')).toContainText('Rien à faire aujourd\'hui ni demain.');
  await expect(page.locator('[data-jour-repos]')).toContainText('Jour de repos');
  await expect(page.locator('[data-journee] > li')).toHaveCount(0);
  await expect(page.locator('[data-retard-monte], [data-attente], [data-matin-jour], [data-rien-aujourdhui]')).toHaveCount(0);
  await expect(page.locator('[data-facultatif] [data-entree="s1:7"]')).toBeVisible();
  await choisir(page, 's1:7');
  await expect(page.locator('[data-fait]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('repos-samedi.png'), fullPage: true });
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-fait-jour="s1:7"]')).toContainText('J7 · Cours s1');
  // Le lundi : « reporté », pas « en retard ».
  await page.clock.setFixedTime(new Date('2027-01-18T08:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-entree="s2:7"]')).toHaveCount(1);
  const lundi = await page.locator('[data-entree]').evaluateAll((l) => l.map((x) => x.getAttribute('data-entree')!));
  const reportes: string[] = [];
  for (const id of lundi) {
    await choisir(page, id);
    if (!(await detail(page).locator('[data-reporte]').count())) continue;
    reportes.push(id);
    await expect(detail(page).locator('[data-reporte]')).toHaveText('reporté (jour de repos)');
    await expect(detail(page).locator('[data-retard]')).toHaveCount(0);
  }
  expect(reportes).toEqual(['s2:7']); // lui seul aujourd'hui : d est passé à demain
  await jourDeLaBande(page, '2027-01-19').click();
  await expect(page.locator('[data-demain="d:7"]')).toHaveCount(1);
  await page.locator('[data-retour-aujourdhui]').click();
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-compte-suivi]')).toContainText('2 reportés (jour de repos)');
  await page.locator('[data-vue-planning="journee"]').click();
  await expect(page.locator('[data-entree="v:7"] [data-retard]')).toBeVisible(); // celui du vendredi, lui, est en retard
  await page.screenshot({ path: info.outputPath('repos-lundi.png'), fullPage: true });
});
const dates = async (page: Page, de: string, a: string): Promise<void> => { for (const [nom, v] of [['Premier jour', de], ['Dernier jour', a]] as const) { await page.getByLabel(nom, { exact: true }).fill(v); await page.getByLabel(nom, { exact: true }).blur(); } };
test('jour de repos en semaine : posé à midi, prolongé en touchant un autre repos, raccourci, annulé en une fois ; CM ajouté pendant', async ({ page }, info) => {
  const plages = PLAGES([[9, 12], [13, 20]]);
  (plages.valeur as { cours: boolean[] }).cours = [true, true, true, true, false, false, false];
  await preparer(page, '2027-01-14T11:00:00Z', { reglages: [plages, { id: 'vacances', valeur: [] }], ...suivis([J7le('j', '2027-01-14'), J7le('v', '2027-01-15'), J7le('l', '2027-01-18')]) }); // jeudi, midi
  const avant = await placees(page);
  // Malade : du jeudi au vendredi. Un jour de cours : ses J0 sont annoncés.
  await page.locator('[data-repos]').click();
  await dates(page, '2027-01-14', '2027-01-15');
  await expect(page.locator('[data-annonce-repos]')).toContainText('Jeudi 14 et vendredi 15 janvier : 2 J prévus, 2 h en tout.');
  await expect(page.locator('[data-annonce-repos]')).toContainText('Tout passera au samedi 16 janvier, premier jour travaillé');
  await expect(page.locator('[data-annonce-repos]')).toContainText('Si tu as des CM ces jours-là, ajoute-les normalement : leurs J0 passeront en premier le samedi 16 janvier, premier jour travaillé.');
  await page.screenshot({ path: info.outputPath('repos-semaine.png') });
  await page.getByRole('button', { name: 'Valider le repos' }).click();
  await expect(page.locator('[data-jour-repos]')).toContainText('Rien à faire aujourd\'hui ni demain');
  // Refusés : plus de 7 jours avec le voisin, dates à l'envers.
  await page.locator('[data-repos]').click();
  await dates(page, '2027-01-16', '2027-01-21');
  await expect(page.locator('[data-annonce-repos]')).toContainText('7 jours de repos de suite au plus : cela en ferait 8, avec le repos juste à côté.');
  await expect(page.locator('[data-valider-repos]')).toBeDisabled();
  await dates(page, '2027-01-18', '2027-01-17');
  await expect(page.locator('[data-annonce-repos]')).toContainText('Le dernier jour doit être');
  // Samedi et dimanche touchent le premier repos : un seul, un seul bouton.
  await dates(page, '2027-01-16', '2027-01-17');
  await page.locator('[data-valider-repos]').click();
  await expect(page.locator('[data-jour-repos]')).toHaveAttribute('data-jour-repos', '4');
  await expect(page.locator('[data-jour-repos]')).toContainText('jusqu\'au dimanche 17 janvier compris');
  await expect(page.locator('[data-annuler-repos]')).toHaveCount(1);
  // Raccourci au vendredi.
  await page.locator('[data-modifier-repos]').click();
  await expect(page.getByLabel('Dernier jour', { exact: true })).toHaveValue('2027-01-17');
  await dates(page, '2027-01-14', '2027-01-15');
  await page.locator('[data-valider-repos]').click();
  await expect(page.locator('[data-jour-repos]')).toHaveAttribute('data-jour-repos', '2');
  expect(await reposEnBase(page)).toEqual(['journee:2027-01-14', 'journee:2027-01-15']);
  // Un CM ajouté pendant le repos : pas placé aujourd'hui, en premier le samedi.
  await page.getByRole('button', { name: 'Ajouter un cours' }).click();
  await matiereDuCours(page, 'bca');
  await page.getByLabel('Chapitre', { exact: true }).selectOption('autre');
  await page.getByLabel('Titre du cours').fill('Cours du jeudi');
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-journee] > li:not([data-fait-jour])')).toHaveCount(0);
  await expect(page.locator('[data-facultatif]')).toContainText('Cours du jeudi');
  await jourDeLaBande(page, '2027-01-16').click(); // samedi
  await expect(page.locator('[data-a-venir]').first()).toContainText('Cours du jeudi');
  await expect(page.locator('[data-a-venir]').first()).toContainText('J0');
  await page.clock.setFixedTime(new Date('2027-01-16T07:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-journee] [data-entree]').first()).toContainText('Cours du jeudi');
  await expect(page.locator('[data-journee] [data-entree]').first().locator('[data-reporte]')).toHaveText('reporté (jour de repos)');
  await page.screenshot({ path: info.outputPath('repos-samedi-j0.png'), fullPage: true });
  // Retour au jeudi : annulé en une fois, le J du jour retrouve sa place.
  await page.clock.setFixedTime(new Date('2027-01-14T11:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await page.locator('[data-annuler-repos]').click();
  await expect(page.locator('[data-jour-repos], [data-repos-prevu]')).toHaveCount(0);
  expect(await reposEnBase(page)).toEqual([]);
  expect((await placees(page)).map((x) => x.split(' ')[0])).toContain(avant[0]!.split(' ')[0]);
});
test('jour de repos : un repos du dimanche, enregistré avant cette version, marche comme avant ; un premier jour trop loin entraîne le dernier', async ({ page }) => {
  const x = SEMAINE_REPOS(20);
  await preparer(page, '2027-01-17T08:00:00Z', { ...x, reglages: [...x.reglages, { id: 'journee:2027-01-17', valeur: { occupes: [], finis: {}, soir: [], repos: true } }] }); // dimanche, 9 h
  await expect(page.locator('[data-jour-repos]')).toContainText('Rien à faire aujourd\'hui. Ce que tu fais quand même compte.');
  await page.locator('[data-repos]').click();
  await expect(page.getByLabel('Premier jour', { exact: true })).toHaveValue('2027-01-23');
  await page.getByLabel('Premier jour', { exact: true }).fill('2027-02-10');
  await page.getByLabel('Premier jour', { exact: true }).blur();
  await expect(page.getByLabel('Dernier jour', { exact: true })).toHaveValue('2027-02-10');
  await expect(page.locator('[data-annonce-repos]')).toContainText('Mercredi 10 février');
  await page.locator('[data-valider-repos]').click();
  await expect(page.locator('[data-repos-prevu]')).toContainText('mercredi 10 février');
  expect(await reposEnBase(page)).toEqual(['journee:2027-01-17', 'journee:2027-02-10']);
});
test('jour de repos qui commence pendant des vacances : la veille ne prend rien, et l\'annonce ne le promet pas ; modifié ailleurs : les jours enlevés sont dits', async ({ page }) => {
  await preparer(page, '2027-01-11T08:00:00Z', { reglages: [PLAGES([[9, 12], [13, 20]]), { id: 'vacances', valeur: [{ debut: '2027-01-14', fin: '2027-01-14' }] }], ...suivis([J7le('v', '2027-01-15'), J7le('s', '2027-01-16'), J7le('m', '2027-01-20')]) }); // lundi
  await page.locator('[data-repos]').click();
  await dates(page, '2027-01-14', '2027-01-16');
  const annonce = page.locator('[data-annonce-repos]');
  await expect(annonce).toContainText('Tout passera au dimanche 17 janvier');
  await expect(annonce).not.toContainText('en prendra');
  await dates(page, '2027-01-20', '2027-01-21');
  await expect(annonce).toContainText('Le mardi en prendra');
  await page.locator('[data-valider-repos]').click();
  await page.locator('[data-modifier-repos]').click();
  await dates(page, '2027-01-26', '2027-01-26');
  await expect(annonce).toContainText('Plus en repos : mercredi 20 et jeudi 21 janvier.');
  await page.locator('[data-fenetre="repos"] [data-fermer-fenetre]').click(); // la fenêtre se ferme avant d'ouvrir un autre repos
  await page.locator('[data-repos]').click(); // un autre repos, sans toucher à celui que je modifiais
  await expect(page.getByLabel('Premier jour', { exact: true })).toHaveValue('2027-01-16');
  await expect(annonce).not.toContainText('Plus en repos');
});

// ---- Google Agenda (étape 13, livraison 2) : lecture seule. Compte déjà lié et jeton encore bon ; titres et horaires inventés. -------------------------
const EVT = (id: string, jour: string, de: string, a: string, titre: string, plus: Record<string, unknown> = {}) => ({ id, summary: titre, start: { dateTime: `${jour}T${de}:00+01:00` }, end: { dateTime: `${jour}T${a}:00+01:00` }, ...plus });
async function avecAgenda(page: Page, quand: string, faux: FauxAgenda, lignes: Lignes, vu = true): Promise<void> {
  await page.addInitScript(([t]) => {
    localStorage.setItem('preview.pass.google', JSON.stringify({ clientId: 'c.apps.googleusercontent.com', methode: 'fenetre', dossiers: [], compte: { email: 'moi@exemple.fr', permissionId: 'P1' } }));
    localStorage.setItem('preview.pass.google.jeton', JSON.stringify({ jeton: 'tok', expiration: (t as number) + 3_000_000, permissionId: 'P1', clientId: 'c.apps.googleusercontent.com' }));
  }, [Date.parse(quand)]);
  await preparer(page, quand, {});
  await page.route('https://www.googleapis.com/calendar/v3/**', (r) => { const x = faux.repondre(r.request().url(), r.request().method(), r.request().postData()); return x ? r.fulfill({ status: x.status, contentType: 'application/json', body: x.body }) : r.abort(); });
  await ecrireBase(page, { ...lignes, reglages: [...(lignes.reglages ?? []), ...(vu ? [{ id: 'agenda', valeur: { coches: ['primary'], ignores: [], vu: true } }] : [])] });
  await page.reload();
  await expect(page.locator('[data-ajouter-cours]')).toBeEnabled();
}
const SECRET = 'Titre fictif <img src=x onerror=alert(1)>';

test('Google Agenda : écran des 7 jours, anciens J mis de côté, « disponible », mode avion ; rien n\'est écrit dans Google', async ({ page }, info) => {
  const faux = new FauxAgenda();
  faux.contenu.primary = [
    EVT('td', '2027-01-12', '15:00', '16:00', SECRET), EVT('dispo', '2027-01-12', '14:00', '18:00', 'Fictif disponible', { transparency: 'transparent' }),
    { id: 'jour', summary: 'Fictif journée', start: { date: '2027-01-12' }, end: { date: '2027-01-13' } },
    EVT('vieux1', '2027-01-12', '16:30', '18:00', 'J7 Ancien fictif'), EVT('vieux2', '2027-02-23', '14:00', '15:00', 'J30 Ancien fictif'),
    EVT('serie_1', '2027-01-13', '14:00', '15:00', 'Série fictive', { recurringEventId: 'serie' }), EVT('serie_2', '2027-01-20', '14:00', '15:00', 'Série fictive', { recurringEventId: 'serie' }),
  ];
  await avecAgenda(page, '2027-01-12T13:05:00Z', faux, { reglages: [PLAGES([[14, 18]])], lignes: [LIGNE('b', '2027-01-12')] }, false); // mardi, 14 h 05
  const semaine = page.locator('[data-agenda-7-jours]');
  await expect(semaine).toBeVisible(); // la première fois, il s'ouvre tout seul
  await expect(page.locator('[data-agenda-lu]')).toHaveText('Agenda Google lu à 14 h 05.');
  await expect(semaine.locator('[data-jour-agenda="2027-01-12"] [data-passage]')).toHaveCount(3);
  await expect(semaine.locator('[data-passage="journee"]')).toContainText('ne bloque pas : toute la journée');
  await expect(semaine.locator('[data-passage="disponible"]')).toContainText('marqué « disponible »');
  await expect(semaine).toContainText(SECRET); // du texte, jamais du HTML
  await expect(page.locator('[data-agenda] img')).toHaveCount(0);
  await expect(semaine.locator('[data-anciens-j="2"]')).toContainText('2 événements commencent par « J » et un nombre, d\'ici au 18 avril (1 ces 7 jours)');
  await page.screenshot({ path: info.outputPath('sept-jours.png'), fullPage: true });
  expect(await placees(page)).toEqual([]); // TD puis ancien J : aucun trou d'1 h 30
  await semaine.locator('[data-ecarter-anciens]').click();
  await expect(semaine.locator('[data-anciens-j]')).toHaveCount(0);
  expect(await placees(page)).toEqual(['b:0 16 h – 17 h 30']);
  await page.locator('[data-message-annulable] button').click();
  await expect(semaine.locator('[data-anciens-j="2"]')).toBeVisible();
  await semaine.locator('[data-ecarter-anciens]').click();
  await semaine.locator('[data-jour-agenda="2027-01-13"] [data-ne-pas-compter-serie]').click();
  await expect(semaine.locator('[data-jour-agenda="2027-01-13"] [data-passage="ignore"]')).toBeVisible();
  await semaine.locator('[data-agenda-vu]').click();
  await expect(semaine).toHaveCount(0);
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(1);
  await expect(page.locator('[data-journee] [data-evenement]')).toContainText('15 h – 16 h');
  await page.screenshot({ path: info.outputPath('journee-agenda.png'), fullPage: true });
  // Marqué « disponible » dans Google, puis « Actualiser » : le J remonte.
  faux.contenu.primary[0] = EVT('td', '2027-01-12', '15:00', '16:00', SECRET, { transparency: 'transparent' });
  await page.locator('[data-agenda-ligne]').click();
  await page.locator('[data-actualiser-agenda]').click();
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(0);
  expect(await placees(page)).toEqual(['b:0 14 h 05 – 15 h 35']);
  // Mode avion, une heure plus tard, app rouverte : la dernière lecture sert encore, avec son heure.
  faux.contenu.primary[0] = EVT('td', '2027-01-12', '15:30', '16:00', SECRET);
  await page.locator('[data-actualiser-agenda]').click();
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(1);
  await expect.poll(async () => JSON.stringify(await lireBase(page, 'agenda-lu'))).toContain('Titre fictif');
  faux.panne = 0;
  await page.clock.setFixedTime(new Date('2027-01-12T13:45:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(1);
  await expect(page.locator('[data-agenda-alerte]')).toContainText('La dernière lecture reste utilisée.', { timeout: 15_000 });
  await expect(page.locator('[data-agenda-lu]')).toHaveText('Agenda Google lu à 14 h 05.');
  expect(await placees(page)).toEqual(['b:0 16 h – 17 h 30']);
  await expect(semaine).toHaveCount(0);
  // Rien d'écrit dans Google ; aucun titre dans ce qui est sauvegardé ni dans le journal.
  expect(faux.ecritures).toEqual([]);
  expect(JSON.stringify([await lireBase(page, 'reglages'), await lireBase(page, 'placements'), await lireBase(page, 'jours')])).not.toMatch(/fictif/i);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/fictif/i);
});

test('Google Agenda : « C\'est fini », « Ne pas compter » puis annuler, demain et les jours d\'après, réglages', async ({ page }, info) => {
  const faux = new FauxAgenda();
  faux.agendas.push({ id: 'sport@exemple', summary: 'Sport fictif' });
  faux.contenu.primary = [EVT('colle', '2027-01-12', '14:00', '16:00', 'Colle fictive'), EVT('demain', '2027-01-13', '14:00', '15:00', 'Fictif demain'), EVT('loin', '2027-01-15', '14:00', '16:00', 'Fictif vendredi')];
  faux.contenu['sport@exemple'] = [EVT('sport', '2027-01-12', '16:15', '17:00', 'Sport fictif du mardi')];
  await avecAgenda(page, '2027-01-12T13:05:00Z', faux, { reglages: [PLAGES([[14, 20]])], lignes: [LIGNE('b', '2027-01-12')] });
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(1);
  expect(await placees(page)).toEqual(['b:0 16 h 15 – 17 h 45']); // 15 min de pause après une colle
  await page.locator('[data-journee] [data-evenement] [data-choisir]').click();
  await page.locator('[data-cest-fini]').click();
  await expect(page.locator('[data-journee] [data-fini]')).toHaveText('fini à 14 h 05');
  expect(await placees(page)).toEqual(['b:0 14 h 20 – 15 h 50']);
  await page.locator('[data-pas-fini]').click();
  await page.locator('[data-ne-pas-compter]').click();
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(0);
  expect(await placees(page)).toEqual(['b:0 14 h 05 – 15 h 35']);
  await page.locator('[data-message-annulable] button').click();
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(1);
  await jourDeLaBande(page, '2027-01-13').click();
  const suite = page.locator('[data-jours-suivants]');
  await expect(suite.locator('[data-evenement]')).toContainText('Fictif demain');
  await expect(suite.locator('[data-demain="b:1"] .heures')).toHaveText('15 h – 15 h 30');
  await page.getByLabel('Jour à regarder').fill('2027-01-15');
  await page.getByLabel('Jour à regarder').blur();
  await expect(suite.locator('[data-evenement]')).toContainText('Fictif vendredi');
  await expect(suite.locator('[data-a-venir="b:3"] .heures')).toHaveText(/^16 h – 16 h/);
  // L'écran des 7 jours se rouvre et se ferme quand je veux.
  await page.locator('[data-agenda-ligne]').click();
  await page.locator('[data-voir-agenda]').click();
  await expect(page.locator('[data-agenda-7-jours] [data-jour-agenda]')).toHaveCount(3);
  await page.getByRole('button', { name: 'Ne pas compter : Fictif demain, 14 h – 15 h' }).first().click();
  await page.locator('[data-agenda-vu]').click();
  // Réglages : un autre agenda coché est lu tout de suite ; l'événement mis de côté peut être compté de nouveau.
  await aller(page, '#/reglages/planning');
  await ouvrirReglage(page, 'agenda');
  await page.screenshot({ path: info.outputPath('reglages-agenda.png') });
  await expect(page.locator('[data-ignores="1"]')).toContainText('Fictif demain');
  await page.locator('[data-ignores] button').click();
  await expect(page.locator('[data-ignores]')).toHaveCount(0);
  await page.getByLabel('Agenda : Sport fictif').check();
  await aller(page, '#/planning');
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(2);
  expect(await placees(page)).toEqual(['b:0 17 h – 18 h 30']);
  expect(faux.ecritures).toEqual([]);
});

test('Google Agenda : API pas activée, puis agenda retiré ; jamais « vide » en silence', async ({ page }) => {
  const faux = new FauxAgenda();
  faux.panne = 403;
  faux.corpsPanne = '{"error":{"errors":[{"domain":"usageLimits","reason":"accessNotConfigured"}],"code":403}}';
  faux.agendas.push({ id: 'sport@exemple', summary: 'Sport fictif' });
  await avecAgenda(page, '2027-01-12T13:05:00Z', faux, { reglages: [PLAGES([[14, 20]])], lignes: [LIGNE('b', '2027-01-12')] });
  await expect(page.locator('[data-agenda-alerte]')).toContainText('L\'API Google Agenda n\'est pas activée');
  await expect(page.locator('.planning-droite [data-agenda]')).toHaveCount(0); // en haut de l'écran, pas au bout de la colonne
  await expect(page.locator('[data-agenda-alerte]')).toBeInViewport();
  await expect(page.locator('[data-agenda-lu]')).toContainText('n\'a pas encore été lu');
  await expect(page.locator('[data-agenda] a')).toHaveAttribute('href', /^https:\/\/console\.cloud\.google\.com\/apis\/library\/calendar-json/);
  faux.panne = null;
  await page.locator('[data-actualiser-agenda]').click();
  await expect(page.locator('[data-agenda-lu]')).toHaveText('Agenda Google lu à 14 h 05.');
  await expect(page.locator('[data-agenda-alerte]')).toHaveCount(0);
  await aller(page, '#/reglages/planning');
  await ouvrirReglage(page, 'agenda');
  await page.getByLabel('Agenda : Sport fictif').check();
  await expect.poll(() => faux.lectures).toBeGreaterThan(2);
  faux.agendas.pop();
  await page.locator('[data-actualiser-agenda]').click();
  await expect(page.locator('[data-agenda-alerte]')).toContainText('« Sport fictif » n\'est plus dans ton compte Google');
  await page.getByLabel('Agenda : Sport fictif').click(); // décoché, il disparaît tout de suite de la liste
  await expect(page.locator('[data-agenda-alerte]')).toHaveCount(0);
  await expect(page.getByLabel('Agenda : Sport fictif')).toHaveCount(0);
});

// Audit du 26/12/2026 : la phrase du jour annonçait des cartes ou un J éclair qui n'avaient pas de place, et « ta journée est finie » ne venait jamais.
test('tard le soir : rien d\'annoncé sans place, et la journée est finie quand il ne reste aucun J', async ({ page }) => {
  const soir = '2027-01-11T22:30:00Z'; // 23 h 30, mes plages sont finies
  const dues = [2, 3, 4].map((p) => ({ carte: carte(`k${p}`, 'p1', p), suivi: { id: `k${p}`, h: [[J11 - 30, 3, 3]] } }));
  await preparer(page, soir, {
    'fichiers-drive': FICHES, flashcards: dues.map((x) => x.carte) as never, 'niveaux-cartes': dues.map((x) => x.suivi),
    lignes: [LIGNE('a', '2027-01-10')], jours: [FAIT('a', 0, '2027-01-10'), FAIT('a', 1, '2027-01-11')],
  });
  await expect(page.locator('[data-rien-aujourdhui]')).toHaveText('Tout est fait pour aujourd\'hui : ta journée est finie.');
  await ecrireBase(page, { lignes: [LIGNE('b', '2027-01-11')] }); // un J0 du jour, pas encore fait
  await page.reload();
  await expect(page.locator('[data-resume-jour]')).toContainText('de J');
  await expect(page.locator('[data-resume-jour]')).not.toContainText(/cartes à revoir|J éclair|anatomie/);
});

// ---- Refonte du style, livraison 2 B, « Ma journée » en deux colonnes : une action, un test -----------------------------------------------------------
// Mardi 12 janvier, 14 h 05. a : J1 ; b : J0 du jour, avec sa fiche ; c : son J1 est fait.
const ACTIONS = (): Lignes => ({ 'fichiers-drive': FICHES as never, flashcards: TROIS as never, reglages: [PLAGES([[14, 20]]), { id: 'vacances', valeur: [] }],
  lignes: [LIGNE('a', '2027-01-11'), ligneDe('b', -1)], jours: [FAIT('a', 0, '2027-01-11')] });
const MARDI = '2027-01-12T13:05:00Z';
test('Ma journée, Commencer puis Reprendre : le bouton est à droite, jamais sur la ligne', async ({ page }) => {
  await preparer(page, MARDI, ACTIONS());
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:b:0'); // le prochain à faire, dès l'ouverture
  await expect(page.locator('[data-detail-heures]')).toHaveText(/^Maintenant, 14 h 05 à /);
  await expect(page.locator('[data-journee] li button')).toHaveCount(2); // un seul bouton par ligne
  await detail(page).getByRole('button', { name: /^Commencer/ }).click();
  await expect(page.locator('[data-ecran="seance"] h1')).toHaveText('Lois fictives');
  await page.waitForTimeout(400);
  await page.locator('[data-deja-relu]').click(); // un J0 commence par relire le cours
  await noterCarte(page, 3);
  await montrerBoutons(page);
  await page.locator('[data-plus-tard-j]').click();
  await expect(page.locator('[data-entree="b:0"] [data-commence]')).toHaveText('commencé');
  await choisir(page, 'b:0');
  await detail(page).getByRole('button', { name: /^Reprendre/ }).click();
  await expect(page.locator('[data-place]')).toHaveText('Tour 1 · 2 sur 3');
});
test('Ma journée, Lire le cours : la fiche s\'ouvre à la première page du cours', async ({ page }) => {
  await preparer(page, MARDI, ACTIONS());
  await detail(page).getByRole('link', { name: 'Lire le cours' }).click();
  await expect(page).toHaveURL(/#\/cours\/bca\/3\/lire\/p1\/2$/);
  // Le retour dit d'où je viens et rouvre le même bloc ; depuis Cours, la même fiche garde son retour habituel.
  await expect(page.locator('[data-retour]')).toHaveText('Planning');
  await page.locator('[data-retour]').click();
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:b:0');
  await aller(page, '#/cours/bca/3/lire/p1/2');
  await expect(page.locator('[data-retour]')).toHaveText('Chapitre');
  await aller(page, '#/planning');
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="b"]').click();
  await page.locator('[data-detail="b"]').getByRole('link', { name: 'Lire le cours' }).click();
  await page.locator('[data-retour]', { hasText: 'Planning' }).click();
  await expect(page.locator('[data-detail="b"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[data-vue-planning="journee"]').click();
  await choisir(page, 'a:1'); // pas encore de fiche : pas de bouton
  await expect(detail(page).locator('[data-commencer-j]')).toBeVisible();
  await expect(detail(page).locator('[data-lire-cours]')).toHaveCount(0);
});
test('Ma journée, Déjà fait : les 4 ressentis à la même place, « Annuler » n\'écrit rien, puis noté en gris à la fin', async ({ page }) => {
  await preparer(page, MARDI, ACTIONS());
  await choisir(page, 'a:1');
  await page.locator('[data-fait]').click();
  await expect(detail(page).locator('[data-ressenti-valeur]')).toHaveCount(4);
  await expect(detail(page).locator('[data-commencer-j], [data-fait]')).toHaveCount(0);
  await page.locator('[data-ressenti-annuler]').click();
  await expect(detail(page).locator('[data-fait]')).toBeVisible();
  expect(await jours(page)).toEqual(['0 fait']);
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="100"]').click();
  await expect(page.locator('[data-journee] > li').last()).toHaveAttribute('data-fait-jour', 'a:1');
  await expect(page.locator('[data-fait-jour="a:1"]')).toContainText('Fait');
  expect((await lireBase(page, 'jours')).find((x) => x.id === 'a:1')).toMatchObject({ etat: 'fait', s: 100 });
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:b:0'); // le bloc choisi n'existe plus : celui du moment
});
test('Ma journée, renfort : « Déjà fait » le note tout de suite, sans ressenti', async ({ page }) => {
  await preparer(page, MARDI, { reglages: [PLAGES([[14, 20]]), { id: 'vacances', valeur: [] }], lignes: [LIGNE('a', '2027-01-07')], jours: [FAIT('a', 0, '2027-01-07'), FAIT('a', 1, '2027-01-08'), { ...FAIT('a', 3, '2027-01-10'), s: 0 }, { id: 'a:R3', ligne: 'a', r: 3, etat: 'prevu', d: J11 + 1 }] });
  await choisir(page, 'a:R3');
  await page.locator('[data-fait]').click();
  await expect(page.locator('[data-fait-jour="a:R3"]')).toContainText('Renfort du J3');
  await expect(page.locator('[data-ressenti-valeur]')).toHaveCount(0);
  await expect(page.locator('[data-message-annulable]')).toBeVisible();
});
test('Ma journée, annuler : par le message, ou plus tard depuis le J fait, seulement le dernier travail du cours', async ({ page }) => {
  await preparer(page, MARDI, ACTIONS());
  for (const parMessage of [true, false]) {
    await choisir(page, 'a:1');
    await page.locator('[data-fait]').click();
    await page.locator('[data-ressenti-valeur="67"]').click();
    await expect(page.locator('[data-fait-jour="a:1"]')).toBeVisible();
    if (parMessage) await page.locator('[data-message-annulable] button').click();
    else { await page.locator('[data-fait-jour="a:1"] [data-choisir]').click(); await page.locator('[data-annuler-fait="a:1"]').click(); }
    await expect(page.locator('[data-entree="a:1"]')).toBeVisible();
    await expect(page.locator('[data-fait-jour]')).toHaveCount(0);
    expect(await jours(page)).toEqual(['0 fait']);
  }
});
test('Ma journée, Placer ce soir puis Pas ce soir : depuis la page de demain, puis d\'aujourd\'hui', async ({ page }) => {
  await preparer(page, '2027-01-12T17:00:00Z', { reglages: [PLAGES([[14, 16], [18, 18.5]]), { id: 'vacances', valeur: [] }], lignes: [LIGNE('a', '2027-01-12'), LIGNE('b', '2027-01-11'), LIGNE('c', '2027-01-11')], jours: [FAIT('b', 0, '2027-01-11'), FAIT('c', 0, '2027-01-11')] });
  await jourDeLaBande(page, '2027-01-13').click();
  await expect(page.locator('[data-demain="a:0"]')).toContainText('14 h – 15 h 30');
  await choisirSur(page, 'data-demain', 'a:0');
  await page.locator('[data-placer-soir="a:0"]').click();
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:a:0');
  await expect(detail(page)).toContainText('ce soir, après tes plages');
  await page.locator('[data-pas-ce-soir="a:0"]').click();
  await expect(page.locator('[data-journee] [data-entree="a:0"]')).toHaveCount(0);
});
test('Ma journée : un J sans place la veille d\'un repos dit quand il passera vraiment', async ({ page }) => {
  await preparer(page, '2027-01-15T19:30:00Z', { ...SEMAINE_REPOS(17), reglages: [...SEMAINE_REPOS(17).reglages, ...['16', '17'].map((d) => ({ id: `journee:2027-01-${d}`, valeur: { occupes: [], finis: {}, soir: [], repos: true } }))] }); // vendredi, 20 h 30
  await expect(page.locator('[data-journee] [data-entree="v:7"], [data-sans-jour]')).toHaveCount(0);
  await expect(page.locator('[data-tous-partis]')).toHaveText('1 J passé à mardi 19.');
  await jourDeLaBande(page, '2027-01-19').click(); // le lundi est déjà plein : ses 3 h de J
  await expect(page.locator('[data-a-venir="v:7"]')).toContainText('14 h – 15 h');
  await choisirSur(page, 'data-a-venir', 'v:7');
  await expect(detail(page).locator('[data-commencer-j="v:7"], [data-fait]')).toHaveCount(2);
});
test('bande des 7 jours : chaque jour à la place de la liste, sans aucune action de J ; n\'importe quelle date en bas ; aujourd\'hui à la réouverture', async ({ page }) => {
  await preparer(page, MARDI, ACTIONS());
  await expect(page.locator('[data-bande] button')).toHaveCount(7);
  await expect(jourDeLaBande(page, '2027-01-12')).toHaveAttribute('aria-pressed', 'true');
  await expect(jourDeLaBande(page, '2027-01-12')).toHaveText('mar. 122 J');
  await jourDeLaBande(page, '2027-01-14').click();
  await expect(page.locator('[data-journee]')).toHaveCount(0);
  await expect(page.locator('[data-a-venir="a:3"]')).toContainText('14 h – 14 h 45');
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:a:3');
  await expect(detail(page).locator('button, a')).toHaveCount(0);
  await page.getByLabel('Jour à regarder').fill('2027-02-10'); await page.getByLabel('Jour à regarder').blur();
  await expect(page.locator('[data-jours-suivants="2027-02-10"]')).toBeVisible();
  // Au-delà de 7 jours, la bande montre la tranche qui contient le jour choisi ; les boutons disent qu'ils concernent aujourd'hui.
  await expect(page.locator('[data-bande] [aria-pressed="true"]')).toHaveAttribute('data-jour', '2027-02-10');
  await expect(page.locator('[data-bande] button').first()).toHaveAttribute('data-jour', '2027-02-09');
  await expect(page.locator('[data-bande] button')).toHaveCount(7);
  await expect(page.locator('[data-boutons-aujourdhui]')).toHaveText('Ces boutons concernent aujourd\'hui');
  await page.locator('[data-retour-aujourdhui]').click();
  await expect(page.locator('[data-bande] button').first()).toHaveAttribute('data-jour', '2027-01-12');
  await expect(page.locator('[data-boutons-aujourdhui]')).toHaveCount(0);
  await expect(page.locator('[data-aujourdhui]')).toBeVisible();
  await jourDeLaBande(page, '2027-01-14').click();
  await aller(page, '#/cours'); await aller(page, '#/planning');
  await expect(page.locator('[data-aujourdhui]')).toBeVisible();
});
test('une seule fenêtre à la fois : en ouvrir une ferme l\'autre pour de bon', async ({ page }) => {
  await preparer(page, MARDI, ACTIONS());
  const fenetres = page.locator('[data-fenetre]');
  // Sous une fenêtre, son voile cache les autres boutons : l'appui passe par le programme, comme un double appui ou VoiceOver.
  const liste = ['[data-ajouter-cours]', '[data-occupe]', '[data-repos]', '[data-ouvrir-saisie]', '[data-fin-cm]'];
  for (const un of liste) for (const deux of liste.filter((x) => x !== un)) {
    await page.locator(un).click();
    await expect(fenetres).toHaveCount(1);
    await page.locator(deux).evaluate((b: HTMLElement) => b.click());
    await expect(fenetres).toHaveCount(1);
    await page.locator('[data-fermer-fenetre]').click();
    await expect(fenetres).toHaveCount(0);
  }
  // Pareil entre « Mes cours » et « Ma journée ».
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="b"]').click();
  await page.locator('[data-ajouter-cours]').evaluate((b: HTMLElement) => b.click());
  await expect(page.locator('[data-fenetre="ajouter-cours"]')).toHaveCount(1);
  await page.locator('[data-fermer-fenetre]').click();
  await expect(fenetres).toHaveCount(0);
});
test('fenêtre étroite : une seule colonne, le détail juste sous la ligne touchée', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1210 });
  await preparer(page, MARDI, ACTIONS());
  await expect(page.locator('[data-entree="b:0"] + .detail-sous [data-detail-jour="j:b:0"]')).toBeVisible();
  await choisir(page, 'a:1');
  await expect(page.locator('[data-entree="a:1"] + .detail-sous [data-detail-jour="j:a:1"]')).toBeVisible();
  await expect(detail(page)).toHaveCount(1);
});
test('« Ajouter un cours » : date « Hier » et « Autre », durée, difficulté : les mêmes données qu\'avant', async ({ page }) => {
  await preparer(page, MARDI, { 'fichiers-drive': FICHES });
  await remplir(page, '3. Lois fictives');
  await expect(page.getByLabel('Date du cours')).toHaveCount(0);
  await page.locator('[data-quel-jour] [data-segment="hier"]').click();
  await expect(page.locator('[data-j-passes]')).toBeVisible();
  await page.locator('[data-quel-jour] [data-segment="autre"]').click();
  await expect(page.getByLabel('Date du cours')).toHaveValue('2027-01-11');
  await page.locator('[data-quel-jour] [data-segment="hier"]').click();
  await page.getByRole('group', { name: 'Durée du CM' }).getByRole('button', { name: 'Plus de 2 h' }).click();
  await page.getByRole('group', { name: 'Difficulté' }).getByRole('button', { name: 'Difficile' }).click();
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-formulaire]')).toHaveCount(0);
  expect(await lignes(page)).toMatchObject([{ j0: J11, long: 'longue', dif: 'difficile', pages: [{ fichier: 'p1', de: 2, a: 7 }] }]);
});

test('page d\'un chapitre : le bouton de réglages ouvre « Mes cours et le Drive »', async ({ page }) => {
  await preparer(page, MARDI, ACTIONS());
  await aller(page, '#/cours/bca/3');
  await page.locator('[data-options]').click();
  await page.getByRole('link', { name: 'Réglages de l\'onglet Cours' }).click();
  await expect(page.locator('[data-rubrique="cours"] h2').first()).toHaveText('Mes cours et le Drive');
  await expect(page.locator('[data-fenetre]:visible')).toHaveCount(0);
});

// ---- Refonte du style, livraison 2 B : zones de toucher du Planning dans chaque vue et chaque petite fenêtre --------------------------------------
const vingt = (iso: string) => new Date(iso);
// Une journée chargée : retard, renfort, anatomie, cartes, J éclair, « Occupé », Google Agenda, J fait, J sans place.
const CHARGEE = (): Lignes => {
  const anat = carteDe('an1', { matiere: 'anat-tronc', chapitre: 1 });
  return { 'fichiers-drive': FICHES as never, flashcards: [...TROIS, anat] as never, 'niveaux-cartes': [...TROIS.map((c) => c.id), 'an1'].map((id) => ({ id, h: [[J11 - 40, 3, 3]] })),
    reglages: [PLAGES([[14, 16.5], [17, 18]]), { id: 'vacances', valeur: [] }, { id: 'journee:2027-01-12', valeur: { occupes: [{ id: 'o1', debut: 990, fin: 1020, type: 'colle' }], finis: {}, soir: [] } }],
    lignes: [LIGNE('a', '2027-01-11', { m: 'biophysique', titre: 'Radioactivité fictive au nom vraiment très long pour voir s\'il passe à la ligne' }), ligneDe('b', -1), LIGNE('c', '2027-01-05', { m: 'biostat', titre: 'Probabilités fictives' }), LIGNE('d', '2027-01-08', { m: 'reproduction', titre: 'Gamètes fictifs' }), LIGNE('e', '2027-01-07', { m: 'anat-abdomen', titre: 'Paroi fictive' })],
    jours: [FAIT('a', 0, '2027-01-11'), FAIT('c', 0, '2027-01-05'), FAIT('c', 1, '2027-01-06'), FAIT('d', 0, '2027-01-08'), FAIT('d', 1, '2027-01-09'), FAIT('e', 0, '2027-01-07'), FAIT('e', 1, '2027-01-08'), FAIT('e', 3, '2027-01-12')] };
};
test('zones de toucher 2 B : journée chargée, chaque détail, ressenti, autre jour, agenda déplié', async ({ page }) => {
  test.setTimeout(240_000);
  const faux = new FauxAgenda();
  faux.contenu.primary = [EVT('td', '2027-01-12', '14:30', '15:00', 'TD fictif de méthodologie'), EVT('v', '2027-01-14', '14:00', '15:00', 'TD fictif du jeudi')];
  await avecAgenda(page, MARDI, faux, CHARGEE());
  await expect(page.locator('[data-journee] [data-evenement]')).toHaveCount(1);
  await verifierZones(page, 'Ma journée chargée');
  await page.locator('[data-journee] [data-evenement] [data-choisir]').click();
  await verifierZones(page, 'Ma journée, événement choisi');
  await page.locator('[data-fait-jour] [data-choisir]').click();
  await verifierZones(page, 'Ma journée, J fait choisi');
  await page.locator('[data-journee] [data-entree] [data-choisir]').first().click();
  await verifierZones(page, 'Ma journée, J choisi');
  await page.locator('[data-fait]').click();
  await verifierZones(page, 'Ma journée, ressenti ouvert');
  await page.locator('[data-agenda-ligne]').click();
  await verifierZones(page, 'Ma journée, agenda déplié');
  await page.locator('[data-voir-agenda]').click();
  await verifierZones(page, 'Ma journée, 7 jours d\'agenda');
  await page.locator('[data-agenda-vu]').click();
  await jourDeLaBande(page, '2027-01-13').click();
  await verifierZones(page, 'Ma journée, demain');
  await jourDeLaBande(page, '2027-01-14').click();
  await verifierZones(page, 'Ma journée, dans deux jours');
});
test('Ma journée : le J éclair se lance d\'ici, la même séance que dans l\'onglet Flashcards ; « Cartes à revoir » aussi ; leur fin ramène ici', async ({ page }, info) => {
  test.slow();
  await preparer(page, MARDI, { ...CHARGEE(), reglages: [PLAGES([[9, 21]])], 'niveaux-cartes': TROIS.map((c, i) => ({ id: c.id, h: [[J11 - 10, i ? 1 : 3, i ? 1 : 3]] })), lignes: [LIGNE('e', '2027-01-07', { titre: 'Neurones fictifs' })], jours: [FAIT('e', 0, '2027-01-07'), FAIT('e', 1, '2027-01-08')] });
  await page.locator('[data-journee] [data-place-cartes] [data-choisir]').first().click();
  const fin = page.locator('[data-fin-journee]');
  await expect(fin).toHaveText(/^Ta journée finit à \d+ h( \d\d)?\.$/);
  const [derniere] = (await page.locator('[data-journee] [data-heures]').evaluateAll((l) => l.map((x) => Number(x.getAttribute('data-heures')!.split('-')[1])))).sort((a, b) => b - a);
  await expect(fin).toHaveAttribute('data-fin-journee', String(derniere)); // cartes et J éclair compris
  await verifierZones(page, 'Ma journée, cartes à revoir choisies');
  await page.screenshot({ path: info.outputPath('cartes-du-soir.png'), fullPage: true });
  // Les cartes : d'ici, reprises après une réouverture, et la fin ramène au Planning.
  await page.locator('[data-detail-jour] [data-commencer-cartes]').click();
  await expect(page).toHaveURL(/#\/planning\/cartes\/bca/);
  await noterCarte(page, 4);
  await expect(page.locator('[data-ligne-progression]')).toHaveText('2 / 3'); // réponse écrite, avant de rouvrir
  await page.reload();
  await expect(page.locator('.carte-seance')).toBeVisible();
  await page.keyboard.press('Escape'); // hors du plein écran
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-ecran="planning"]')).toBeVisible();
  const reprendre = page.locator('[data-cartes-commencees] button');
  await expect(reprendre).toContainText('Reprendre');
  await reprendre.click();
  await expect(page.locator('[data-ligne-progression]')).toHaveText('2 / 3');
  while (await page.locator('.carte-seance').count()) { await noterCarte(page, 4); await page.waitForTimeout(400); }
  await page.locator('[data-fini]').click();
  await expect(page).toHaveURL(/#\/planning$/);
  await expect(page.locator('[data-journee] [data-place-cartes]')).toHaveCount(0);
  await ecrireBase(page, { 'niveaux-cartes': TROIS.map((c, i) => ({ id: c.id, h: [[J11 - 10, i ? 1 : 3, i ? 1 : 3]] })) as never });
  await page.reload();
  await page.locator('[data-journee] [data-place-eclair] [data-choisir]').click();
  await verifierZones(page, 'Ma journée, J éclair choisi');
  // Un style des Réglages s'appliquait aussi ici (27/12/2026) : heures l'une sur l'autre et hors de l'écran.
  const heures = await page.locator('[data-journee] [data-heures]').evaluateAll((l) => l.map((x) => { const e = [...x.children].map((y) => y.getBoundingClientRect()); return { gauche: Math.min(...e.map((r) => r.left)), dessus: e.every((r, k) => !k || r.top >= e[k - 1]!.bottom - 2 || r.left >= e[k - 1]!.right - 1) }; }));
  expect(heures.length).toBeGreaterThan(2);
  expect(heures.filter((x) => x.gauche < 0 || !x.dessus)).toEqual([]);
  await page.locator('[data-commencer-eclair]').click();
  await expect(page).toHaveURL(/#\/planning\/eclair/);
  await expect(page.locator('.carte-seance')).toBeVisible();
  await noterCarte(page, 3); // sans réponse, une séance quittée n'est pas commencée
  await page.keyboard.press('Escape');
  await page.locator('[data-quitter]').click();
  await page.locator('[data-journee] [data-place-eclair] [data-choisir]').click();
  await expect(page.locator('[data-reprendre-eclair]')).toHaveText('Reprendre');
  await jourDeLaBande(page, '2027-01-13').click(); // demain : rien à lancer
  await expect(page.locator('[data-commencer-eclair], [data-reprendre-eclair], [data-commencer-cartes]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('demain-eclair.png'), fullPage: true });
});
test('J éclair sans place aujourd\'hui : un bouton « facultatif » lance la même séance, sans heure', async ({ page }, info) => {
  await preparer(page, MARDI, { ...CHARGEE(), reglages: [PLAGES([[14, 15]]), { id: 'journee:2027-01-12', valeur: { occupes: [{ id: 'o1', debut: 840, fin: 900, type: 'cours' }], finis: {}, soir: [] } }], 'niveaux-cartes': TROIS.map((c, i) => ({ id: c.id, h: [[J11 - 10, i ? 1 : 3, i ? 1 : 3]] })), lignes: [LIGNE('e', '2027-01-07', { titre: 'Neurones fictifs' })], jours: [FAIT('e', 0, '2027-01-07'), FAIT('e', 1, '2027-01-08')] });
  const b = page.locator('[data-eclair-facultatif] button');
  await expect(b).toHaveText('J éclair (facultatif)');
  await expect(page.locator('[data-journee] [data-place-eclair]')).toHaveCount(0);
  await expect(page.locator('[data-manque*="eclair"]')).toHaveCount(0);
  await verifierZones(page, 'Ma journée, J éclair facultatif');
  await page.screenshot({ path: info.outputPath('eclair-facultatif.png'), fullPage: true });
  await b.click();
  await expect(page).toHaveURL(/#\/planning\/eclair/);
  await expect(page.locator('.carte-seance')).toBeVisible(); // l'écran de la séance peut arriver après l'adresse
  while (await page.locator('.carte-seance').count()) { await noterCarte(page, 4); await page.waitForTimeout(400); }
  await page.locator('[data-fini]').click();
  await expect(page).toHaveURL(/#\/planning$/);
  await expect(b).toHaveCount(0); // fait : plus rien à proposer
});
test('deux cours au même titre : « · A » et « · B » dans Ma journée et Mes cours', async ({ page }, info) => {
  await preparer(page, MARDI, { reglages: [PLAGES([[9, 21]])], lignes: [LIGNE('b', '2027-01-12', { titre: 'Chapitre test 2' }), LIGNE('a', '2027-01-11', { titre: 'Chapitre test 2' }), LIGNE('u', '2027-01-11', { titre: 'Titre unique' })], jours: [FAIT('a', 0, '2027-01-11'), FAIT('u', 0, '2027-01-11')] });
  const journee = page.locator('[data-journee]');
  for (const t of ['J1 · Chapitre test 2 · A', 'J0 · Chapitre test 2 · B', 'J1 · Titre unique']) await expect(journee.getByText(t, { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('lettres.png'), fullPage: true });
  await page.goto(page.url().replace(/#.*/, '#/planning'));
  await page.getByRole('button', { name: 'Mes cours', exact: true }).click();
  for (const t of ['Chapitre test 2 · A', 'Chapitre test 2 · B', 'Titre unique']) await expect(page.locator('.paquet-titre').getByText(t, { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('lettres-cours.png'), fullPage: true });
});
test('J éclair et cartes à revoir : un jour à venir, un jour de repos, les vacances', async ({ page }, info) => {
  const vues = TROIS.map((c, i) => ({ id: c.id, h: [[J11 - 1, i ? 1 : 3, i ? 1 : 3]] })), cours = { lignes: [LIGNE('e', '2027-01-07', { titre: 'Neurones fictifs' })], jours: [FAIT('e', 0, '2027-01-07'), FAIT('e', 1, '2027-01-08')] };
  const avec = (x: Record<string, unknown>[]) => ({ 'fichiers-drive': FICHES as never, flashcards: TROIS as never, 'niveaux-cartes': vues as never, reglages: [PLAGES([[9, 21]]), ...x] as never, ...cours });
  await preparer(page, MARDI, avec([{ id: 'journee:2027-01-15', valeur: { occupes: [], finis: {}, soir: [], repos: true } }]));
  await jourDeLaBande(page, '2027-01-14').click();
  await expect(page.locator('[data-jours-suivants] [data-place-eclair]')).toContainText('20 min');
  await expect(page.locator('[data-fin-journee]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('soir-a-venir.png'), fullPage: true });
  await jourDeLaBande(page, '2027-01-15').click();
  await expect(page.locator('[data-place-eclair], [data-place-cartes], [data-manque], [data-fin-journee]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('soir-repos.png'), fullPage: true });
  await ecrireBase(page, { reglages: [{ id: 'vacances', valeur: [{ debut: '2027-01-10', fin: '2027-01-20' }] }] });
  await page.reload();
  await expect(page.locator('[data-vacances]')).toBeVisible();
  await expect(page.locator('[data-place-eclair]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('soir-vacances.png'), fullPage: true });
});
test('zones de toucher 2 B : journée vide, finie, repos, vacances, J sans place le soir, fin des CM', async ({ page }) => {
  test.setTimeout(240_000);
  const x = SEMAINE_REPOS(17);
  await preparer(page, '2027-01-14T12:00:00Z', { ...x, reglages: [...x.reglages, ...['16', '17'].map((d) => ({ id: `journee:2027-01-${d}`, valeur: { occupes: [], finis: {}, soir: [], repos: true } }))] }); // jeudi : rien
  await verifierZones(page, 'Ma journée vide');
  await page.clock.setFixedTime(vingt('2027-01-15T19:30:00Z')); await sansRetourAccueil(page); await page.reload();
  await verifierZones(page, 'Ma journée, sans place avant un repos');
  await page.clock.setFixedTime(vingt('2027-01-16T09:00:00Z')); await sansRetourAccueil(page); await page.reload();
  await expect(page.locator('[data-jour-repos]')).toBeVisible();
  await verifierZones(page, 'Ma journée, repos');
  await ecrireBase(page, { reglages: [{ id: 'vacances', valeur: [{ debut: '2027-01-15', fin: '2027-01-25' }] }] });
  await page.clock.setFixedTime(vingt('2027-01-18T09:00:00Z')); await sansRetourAccueil(page); await page.reload();
  await expect(page.locator('[data-vacances]')).toBeVisible();
  await verifierZones(page, 'Ma journée, vacances');
  await ecrireBase(page, { reglages: [{ id: 'vacances', valeur: [] }] });
  await page.clock.setFixedTime(vingt('2027-01-19T09:00:00Z')); await sansRetourAccueil(page); await page.reload();
  await expect(page.locator('[data-entree] [data-retard]').first()).toBeVisible();
  await verifierZones(page, 'Ma journée, J en retard');
  await page.locator('[data-fin-cm]').click();
  await verifierZones(page, 'Fenêtre Fin des CM');
});
test('zones de toucher 2 B : « Ajouter un cours » rempli, cours passé, même CM, titre libre', async ({ page }) => {
  test.setTimeout(180_000);
  await preparer(page, MARDI, ACTIONS());
  await remplir(page, '3. Lois fictives');
  await verifierZones(page, 'Ajouter, rempli');
  await page.locator('[data-quel-jour] [data-segment="autre"]').click();
  await page.getByLabel('Date du cours').fill('2027-01-04'); await page.getByLabel('Date du cours').blur();
  await expect(page.locator('[data-j-passes]')).toBeVisible();
  await verifierZones(page, 'Ajouter, cours passé');
  await page.locator('[data-quel-jour] [data-segment="auj"]').click();
  await expect(page.locator('[data-meme-cm]')).toBeVisible();
  await verifierZones(page, 'Ajouter, même CM');
  await page.getByLabel('Chapitre', { exact: true }).selectOption('autre');
  await verifierZones(page, 'Ajouter, titre libre');
});
test('zones de toucher 2 B : Ma journée, Mes cours, détail, ajouter un cours, Occupé, repos, saisie du soir', async ({ page }) => {
  test.setTimeout(240_000);
  await preparer(page, LUNDI, {
    reglages: [PLAGES([[14, 21]])], lignes: [LIGNE('a', '2027-01-11'), LIGNE('b', '2027-01-12'), LIGNE('c', '2027-01-05')], jours: [FAIT('a', 0, '2027-01-11')],
  });
  await verifierZones(page, 'Planning, Ma journée');
  await page.locator('[data-vue-planning="cours"]').click();
  await verifierZones(page, 'Planning, Mes cours');
  await page.locator('[data-ligne="b"]').click();
  await verifierZones(page, 'Planning, détail d\'un cours');
  await page.locator('[data-fenetre="detail-cours"] [data-fermer-fenetre]').click();
  await page.locator('[data-vue-planning="journee"]').click();
  await page.locator('[data-ajouter-cours]').click();
  await verifierZones(page, 'Planning, ajouter un cours');
  await page.locator('[data-fenetre="ajouter-cours"] [data-fermer-fenetre]').click();
  await page.locator('[data-occupe]').click();
  await verifierZones(page, 'Planning, Occupé');
  await page.locator('[data-fenetre="occupe"] [data-fermer-fenetre]').click();
  await page.locator('[data-repos]').click();
  await verifierZones(page, 'Planning, jour de repos');
  await page.locator('[data-fenetre="repos"] [data-fermer-fenetre]').click();
  await page.locator('[data-ouvrir-saisie]').click();
  await verifierZones(page, 'Planning, saisie du soir');
});

// ---- Refonte du style, livraison 2 B, Réglages : la mise en page seulement ------------------------------------------------------------------------------
const SUPPRIMES = (): Lignes => ({
  corbeille: [...[1, 2, 3].map((n) => { const c = carteDe(`s${n}`, { matiere: 'bca', chapitre: 3, recto: `Question supprimée ${n} ?` }); return { id: `flashcards:s${n}`, magasin: 'flashcards', idOrigine: `s${n}`, enregistrement: c, date: Date.parse('2027-01-10T12:00:00Z') + n }; }),
    { id: 'lignes:z', magasin: 'lignes', idOrigine: 'z', enregistrement: LIGNE('z', '2027-01-05'), jours: [FAIT('z', 0, '2027-01-05')], date: Date.parse('2027-01-10T12:00:00Z') }],
});
test('réglages, heures de révision : une ligne par jour de 8 h à 22 h, plus large si besoin ; « Modifier » ouvre les champs, la frise suit', async ({ page }) => {
  await preparer(page, MARDI, { reglages: [PLAGES([[14, 18]])] });
  await aller(page, '#/reglages/planning');
  const frise = page.locator('[data-frise]');
  await expect(frise).toHaveAttribute('data-frise', '8-22');
  await expect(page.locator('[data-frise-jour]')).toHaveCount(7);
  await expect(page.locator('[data-frise-jour="Lundi"]')).toHaveAttribute('aria-label', 'Lundi : 14 h à 18 h');
  await expect(page.locator('[data-frise-jour="Lundi"] [data-plage="840-1080"]')).toHaveText('14 h à 18 h');
  // La plage est à sa place : de 6/14 à 10/14 de la piste.
  const [piste, barre] = await Promise.all(['.frise-piste', '[data-plage]'].map((c) => page.locator(`[data-frise-jour="Lundi"] ${c}`).boundingBox()));
  expect(barre!.x - piste!.x).toBeCloseTo(piste!.width * 6 / 14, 0); expect(barre!.width).toBeCloseTo(piste!.width * 4 / 14, 0);
  await expect(page.locator('[data-jour-plages]')).toBeHidden();
  await page.locator('[data-modifier-horaires]').click();
  await page.getByLabel('Lundi, plage 1, début, à partir du 2026-12-14').fill('06:30');
  await page.getByLabel('Lundi, plage 1, début, à partir du 2026-12-14').blur();
  await page.locator('[data-copier-semaine]').click();
  await expect(frise).toHaveAttribute('data-frise', '6-22');
  await expect(page.locator('[data-fenetre="horaires"]')).toBeVisible(); // un dessin ne ferme pas la fenêtre
  await fermerReglage(page);
  await expect(page.locator('[data-frise-jour="Jeudi"]')).toHaveAttribute('aria-label', 'Jeudi : 6 h 30 à 18 h');
  await expect(page.locator('[data-frise-jour="Vendredi"]')).toHaveAttribute('aria-label', 'Vendredi : 14 h à 18 h');
});
test('réglages : explication cachée, montrée en touchant le nom ; ce qui touche à mes données toujours écrit ; corbeilles en une ligne', async ({ page }) => {
  await preparer(page, MARDI, SUPPRIMES());
  await aller(page, '#/reglages/planning');
  const texte = page.locator('#explication-limite-rattrapage');
  await expect(texte).toBeHidden();
  await page.locator('[data-expliquer="limite-rattrapage"]').click();
  await expect(texte).toBeVisible();
  await page.getByLabel('Rattrapage par jour, en minutes').fill('75'); await page.getByLabel('Rattrapage par jour, en minutes').blur();
  await expect(page.getByLabel('Rattrapage par jour, en minutes')).toHaveValue('75');
  await expect(texte).toBeVisible(); // reste ouverte après un dessin
  await page.locator('[data-expliquer="limite-rattrapage"]').click();
  await expect(texte).toBeHidden();
  expect((await page.locator('[data-reglage="limite-rattrapage"]').boundingBox())!.height).toBeGreaterThanOrEqual(62);
  await aller(page, '#/reglages/compte');
  await ouvrirReglage(page, 'cle-secours');
  await expect(page.locator('.fen[data-fenetre="cle-secours"] .fen-explication p')).toContainText('facturation');
  await aller(page, '#/reglages/diagnostic');
  await ouvrirReglage(page, 'effacer-local');
  await expect(page.locator('.fen[data-fenetre="effacer-local"] .fen-explication p')).toBeVisible();
  await aller(page, '#/reglages/sauvegardes');
  for (const id of ['copie-nommee', 'restaurer', 'importer', 'corbeille', 'corbeille-tableau']) { await ouvrirReglage(page, id); await expect(page.locator(`.fen[data-fenetre="${id}"] .fen-explication p`).first()).toBeVisible(); }
  await fermerReglage(page);
  await expect(page.locator('[data-voir-corbeille="corbeille"]')).toContainText('3, gardées 30 jours');
  await expect(page.locator('[data-voir-corbeille="corbeille-tableau"]')).toContainText('1, gardé 30 jours');
  await expect(page.locator('[data-supprimee]').first()).toBeHidden();
  await page.locator('[data-voir-corbeille="corbeille"]').click();
  await expect(page.locator('[data-supprimee]')).toHaveCount(3);
  await page.locator('[data-supprimee="s1"] button').click();
  await expect(page.locator('[data-supprimee]')).toHaveCount(2); // la fenêtre reste ouverte pour la suivante
  for (const n of [2, 3]) await page.locator(`[data-supprimee="s${n}"] button`).click();
  await expect(page.locator('.fen[data-fenetre="corbeille"]')).toContainText('Aucune carte supprimée.');
  await expect(page.locator('[data-voir-corbeille="corbeille"]')).toContainText('aucune');
});
// Relecture du 27/12/2026 : la période ouverte était retrouvée par son rang ; avancée avant une autre, la fenêtre montrait l'autre.
test('corbeille des vacances et des heures : une confirmation d\'abord, « Annuler » garde tout', async ({ page }) => {
  await preparer(page, MARDI, { reglages: [{ id: 'vacances', valeur: [{ debut: '2027-02-01', fin: '2027-02-05' }] }] });
  await aller(page, '#/reglages/planning');
  await ouvrirReglage(page, 'horaires');
  const plages = page.locator('.fen:visible .plage');
  const avant = await plages.count();
  await page.locator('.fen:visible .poubelle').first().click();
  await verifierZones(page, 'Réglages, supprimer une plage');
  await page.locator('[data-suppression]').getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('[data-suppression]')).toHaveCount(0);
  await expect(plages).toHaveCount(avant);
  await ouvrirReglage(page, 'vacances');
  await page.getByRole('button', { name: 'Supprimer la période 1' }).click();
  await expect(page.locator('[data-suppression]')).toContainText('1er au 5 février');
  await expect(page.locator('.fen:visible [data-periode]')).toHaveCount(1);
  await page.locator('[data-suppression] .effacer-danger').click();
  await expect(page.locator('.fen:visible [data-periode]')).toHaveCount(0);
});
test('vacances : une période avancée avant une autre reste celle que je modifie', async ({ page }) => {
  await preparer(page, MARDI, { reglages: [{ id: 'vacances', valeur: [{ debut: '2027-02-01', fin: '2027-02-05' }, { debut: '2027-03-01', fin: '2027-03-05' }] }] });
  await aller(page, '#/reglages/planning');
  await ouvrirReglage(page, 'vacances');
  await page.locator('[data-changer-periode="vacances"]').nth(1).click();
  await page.locator('.fen:visible input[type="date"]').first().fill('2027-01-20');
  await page.locator('.fen:visible input[type="date"]').first().blur();
  await expect(page.locator('[data-periode="2027-01-20/2027-03-05"]')).toBeVisible();
  await page.locator('.fen:visible input[type="date"]').nth(1).fill('2027-01-25');
  await page.locator('.fen:visible input[type="date"]').nth(1).blur();
  await expect(page.locator('[data-periode="2027-01-20/2027-01-25"]')).toBeVisible();
  expect((await lireBase(page, 'reglages')).find((x) => x.id === 'vacances')).toEqual({ id: 'vacances', valeur: [{ debut: '2027-01-20', fin: '2027-01-25' }, { debut: '2027-02-01', fin: '2027-02-05' }] });
});
test('zones de toucher 2 B : réglages, heures de révision et corbeilles', async ({ page }) => {
  test.setTimeout(180_000);
  const p = PLAGES([[7, 12], [14, 18]]);
  (p.valeur.periodes[0]!.jours as Record<string, unknown>[])[1] = { plages: [{ debut: 840, fin: 1080 }], anatomie: { plages: [{ debut: 840, fin: 960 }], soir: { debut: 1170, fin: 1410 } } };
  await preparer(page, MARDI, { ...SUPPRIMES(), reglages: [p] });
  await aller(page, '#/reglages/planning');
  await expect(page.locator('[data-frise]')).toHaveAttribute('data-frise', '7-22');
  await verifierZones(page, 'Réglages, frise élargie');
  await page.locator('[data-modifier-horaires]').click();
  await verifierZones(page, 'Réglages, fenêtre des heures');
  await fermerReglage(page);
  await aller(page, '#/reglages/sauvegardes');
  await expect(page.locator('[data-voir-corbeille]')).toHaveCount(3); // cartes, cours, tutorat (étape 13 bis)
  await verifierZones(page, 'Réglages, corbeilles');
  await page.locator('[data-voir-corbeille="corbeille"]').click();
  await verifierZones(page, 'Réglages, cartes supprimées');
  await fermerReglage(page);
  await page.locator('[data-voir-corbeille="corbeille-tableau"]').click();
  await verifierZones(page, 'Réglages, cours supprimés');
});

// 31/12/2026 : jamais de J « toute la journée ». Un mercredi trop plein, vu le lundi : tout a une heure, le reste change de jour, une seule fois.
test('journée à venir trop pleine : chaque J a ses heures, ce qui ne tient pas est à un autre jour, avec le jour prévu', async ({ page }, info) => {
  const le = (id: string, date: string, r: number): ReturnType<typeof J7le> => { const d = Date.parse(date) - r * 86_400_000, iso = (n: number): string => new Date(d + n * 86_400_000).toISOString().slice(0, 10); return J7(id, iso(0), [0, 1, 3, 7].filter((x) => x < r).map(iso) as [string, string, string]); };
  const l = [...['a', 'b', 'c', 'd', 'e', 'f'].map((x) => le(x, '2027-01-13', 7)), le('g', '2027-01-13', 14), le('h', '2027-01-14', 7), le('i', '2027-01-12', 7)];
  const base = suivis(l), dejaVus = { ...base, jours: [...base.jours, FAIT('g', 7, '2027-01-06')] };
  await preparer(page, '2027-01-11T12:00:00Z', { reglages: [PLAGES([[14, 18.5]]), { id: 'vacances', valeur: [] }], ...dejaVus });
  const vus: string[] = [];
  for (const [n, jour] of ['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16'].entries()) {
    await jourDeLaBande(page, jour).click();
    const blocs = page.locator('[data-demain], [data-a-venir]:not([data-a-venir=""])');
    await expect(blocs.first()).toBeVisible();
    for (const b of await blocs.all()) {
      const id = (await b.getAttribute('data-demain')) ?? (await b.getAttribute('data-a-venir')), texte = (await b.locator('.heures').innerText()).replace(/\s+/g, ' ');
      expect(texte, id!).toMatch(/^\d+ h( \d+)? – \d+ h( \d+)?$/);
      const [h1, m1] = texte.split(' – ')[1]!.split(' h').map((x) => Number(x || 0));
      expect(h1! * 60 + m1!, `${id} ${texte}`).toBeLessThanOrEqual(18.5 * 60 + 15);
      vus.push(id!);
    }
    await expect(page.getByText('Toute la journée')).toHaveCount(0);
    if (n === 1) await expect(page.locator('[data-partis]')).toContainText('Passé');
    await page.screenshot({ path: info.outputPath(`trop-plein-${jour}.png`), fullPage: true });
  }
  await jourDeLaBande(page, '2027-01-11').click();
  await page.screenshot({ path: info.outputPath('trop-plein-lundi.png'), fullPage: true });
  vus.push(...await page.locator('[data-journee] [data-entree]').evaluateAll((x) => x.map((y) => y.getAttribute('data-entree')!)));
  expect([...vus].sort()).toEqual(['a:7', 'b:7', 'c:7', 'd:7', 'e:7', 'f:7', 'g:14', 'h:7', 'i:7']);
  await expect(page.locator('[data-deplace="2027-01-13"], [data-avance]').first()).toBeVisible();
});
test('cartes à revoir lancées du Planning : à la fin, « Ensuite » mène à la matière suivante ; la dernière ramène seulement au Planning', async ({ page }) => {
  const autre = carteDe('bp1', { matiere: 'biophysique', chapitre: 1 });
  await preparer(page, MARDI, { 'fichiers-drive': FICHES, flashcards: [...TROIS, autre] as never, 'niveaux-cartes': [...TROIS.map((c) => c.id), 'bp1'].map((id) => ({ id, h: [[J11 - 10, 3, 3]] })), reglages: [PLAGES([[9, 21]])], lignes: [LIGNE('e', '2027-01-07', { titre: 'Neurones fictifs' })], jours: [FAIT('e', 0, '2027-01-07'), FAIT('e', 1, '2027-01-08')] });
  await aller(page, '#/planning/cartes/bca');
  await page.locator('[data-commencer]').click();
  for (let i = 1; i <= TROIS.length; i++) { await expect(page.locator('[data-ligne-progression]')).toHaveText(`${i} / ${TROIS.length}`); await noterCarte(page, 4); }
  await expect(page.locator('[data-fini]')).toHaveText('Retour au Planning');
  const suite = page.locator('[data-matiere-suivante="biophysique"]');
  await expect(suite).toHaveText(/^Ensuite : .+, 1 carte$/);
  await suite.click();
  await expect(page).toHaveURL(/#\/planning\/cartes\/biophysique$/);
  await noterCarte(page, 4);
  await expect(page.locator('[data-fin-seance]')).toBeVisible();
  await expect(page.locator('[data-matiere-suivante]')).toHaveCount(0);
});
test('page d\'un autre jour : un J dû aujourd\'hui s\'y commence, s\'y note et montre sa fiche ; « ‹ Planning » rouvre ce jour et ce bloc', async ({ page }) => {
  await preparer(page, '2027-01-12T17:00:00Z', { // mardi, 18 h : le J0 de b n'a plus de place aujourd'hui
    'fichiers-drive': FICHES as never, flashcards: TROIS as never, reglages: [PLAGES([[14, 16], [18, 19]]), { id: 'vacances', valeur: [] }],
    lignes: [LIGNE('a', '2027-01-11'), ligneDe('b', -1)], jours: [FAIT('a', 0, '2027-01-11')],
  });
  await jourDeLaBande(page, '2027-01-13').click();
  await choisirSur(page, 'data-demain', 'b:0');
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:b:0');
  await expect(detail(page).locator('[data-commencer-j="b:0"], [data-lire-cours], [data-fait]')).toHaveCount(3);
  await detail(page).locator('[data-lire-cours]').click();
  await expect(page.locator('[data-retour-ailleurs]')).toHaveText('Planning');
  await page.locator('[data-retour-ailleurs]').click();
  await expect(page.locator('[data-jours-suivants="2027-01-13"]')).toBeVisible();
  await expect(detail(page)).toHaveAttribute('data-detail-jour', 'j:b:0');
  // Un J pas encore dû : aucun geste de J.
  await page.getByLabel('Jour à regarder').fill('2027-01-19');
  await page.getByLabel('Jour à regarder').blur();
  await choisirSur(page, 'data-a-venir', 'b:7');
  await expect(detail(page).locator('[data-commencer-j], [data-fait]')).toHaveCount(0);
  await expect(detail(page).locator('[data-lire-cours]')).toHaveCount(1);
  // « Déjà fait » depuis le 13 : le J0 est noté aujourd'hui.
  await page.locator('[data-retour-aujourdhui]').click();
  await jourDeLaBande(page, '2027-01-13').click();
  await choisirSur(page, 'data-demain', 'b:0');
  await detail(page).locator('[data-fait]').click();
  await detail(page).locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-demain="b:0"]')).toHaveCount(0);
  expect((await lireBase(page, 'jours')).find((j) => j.id === 'b:0')).toMatchObject({ etat: 'fait', d: J11 + 1 });
});
test('un J sans place aucun jour reste en « Sans place », et s\'y note', async ({ page }) => {
  await preparer(page, MARDI, { reglages: [PLAGES([]), { id: 'vacances', valeur: [] }], lignes: [LIGNE('a', '2027-01-12')] });
  await expect(page.locator('[data-sans-jour] h2')).toHaveText('Sans place');
  await expect(page.locator('[data-sans-jour] [data-reprise]')).toHaveText('Plus de place avant le 19 avril');
  await choisir(page, 'a:0');
  await detail(page).locator('[data-fait]').click();
  await detail(page).locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-sans-jour]')).toHaveCount(0);
});
test('aujourd\'hui sans aucun J parce qu\'ils sont passés à demain : une ligne le dit', async ({ page }) => {
  await preparer(page, '2027-01-12T18:30:00Z', { reglages: [PLAGES([[14, 19]]), { id: 'vacances', valeur: [] }], lignes: [LIGNE('a', '2027-01-12'), LIGNE('b', '2027-01-12')] }); // 19 h 30 : mes plages sont finies
  await expect(page.locator('[data-tous-partis]')).toHaveText('2 J passés à demain.');
  await expect(page.locator('[data-journee] [data-entree], [data-rien-aujourdhui]')).toHaveCount(0);
});
