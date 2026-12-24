import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';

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
const LUNDI = '2027-01-11T17:00:00Z';
const remplir = async (page: Page, chapitre: string): Promise<void> => {
  await page.locator('[data-ajouter-cours]').click();
  await page.getByLabel('Matière', { exact: true }).selectOption('bca');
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
  const entree = page.locator('[data-entree]').filter({ hasText: 'Lois fictives' });
  await entree.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-entree]')).toHaveCount(1);
  await page.locator('[data-message-annulable] button').click();
  await expect(page.locator('[data-entree]')).toHaveCount(2);
  expect(await jours(page)).toEqual([]);
  await entree.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="33"]').click();
  await expect(page.locator('[data-faits-aujourdhui]')).toContainText('J0 de « Lois fictives »');
  await page.reload();
  await expect(page.locator('[data-entree]')).toHaveCount(1);
  expect(await jours(page)).toEqual(['0 fait']);
  await page.screenshot({ path: info.outputPath('planning.png'), fullPage: true });
});

test('cours passé : J faits et pas faits ; J raté regroupé, renfort, vacances et « Simuler une date »', async ({ page }, info) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: [carte('c1', 'p1', 3), carte('c2', 'p2', 3)] as never, 'niveaux-cartes': [{ id: 'c1', h: [[Math.floor(Date.parse('2027-01-05T12:00:00Z') / 86_400_000), 3, 3]] }] });
  await remplir(page, '3. Lois fictives');
  await page.getByLabel('Date du cours').first().fill('2027-01-04');
  await page.getByLabel('Date du cours').first().blur();
  await expect(page.locator('[data-j-passes] select')).toHaveCount(3); // J0, J1, J3 ; le J7 est aujourd'hui
  await expect(page.getByLabel('J0', { exact: true })).toHaveValue('67'); // cartes déjà révisées depuis le CM
  await page.getByLabel('J1', { exact: true }).selectOption('33');
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-entree]')).toContainText('J7, regroupé avec le J3');
  expect(await jours(page)).toEqual(['0 fait', '1 fait']);
  await page.locator('[data-fait]').click();
  await page.locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator('[data-j-renfort="7"]')).toContainText('16 janv.'); // le samedi suivant
  expect(await jours(page)).toEqual(['0 fait', '1 fait', '3 regroupe', '7 fait', '7R prevu']);
  await aller(page, '#/reglages/diagnostic');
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
  await page.getByLabel('Matière', { exact: true }).selectOption('bca');
  await page.getByLabel('Chapitre', { exact: true }).selectOption('autre');
  await page.getByLabel('Titre du cours').fill('Lois fictives');
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-ligne]')).toContainText('fiche en attente');
  await ecrireBase(page, { 'fichiers-drive': FICHES });
  await page.reload();
  await expect(page.locator('[data-verifier]')).toContainText('sa fiche est là');
  await page.locator('[data-confirmer-pages]').click();
  await expect(page.locator('[data-a-verifier]')).toHaveCount(0);
  await expect(page.locator('[data-ligne]')).toContainText('p. 2 à 7');
  await ecrireBase(page, { 'fichiers-drive': [fiche('n1', 'courante', '2026-2027', 3, 'Lois fictives', 1, [...g('z', 4), 'a5', 'a6'])] });
  await page.reload();
  await expect(page.locator('[data-verifier]')).toContainText('la fiche a changé');
  await expect(page.locator('[data-ligne]')).toContainText('(à vérifier)');
  await page.locator('[data-confirmer-pages]').click();
  await expect(page.locator('[data-a-verifier]')).toHaveCount(0);
  expect((await lignes(page))[0]!.pages[0]!.fichier).toBe('n1');
});

test('biostatistique sans fiche principale : la question d\'abord, ma réponse coche la case', async ({ page }) => {
  await preparer(page, LUNDI, { 'fichiers-drive': [fiche('s5', 'precedente', '2025-2026', 3, 'Loi fictive', 1, g('a', 4), 'biostat'), fiche('s4', 'ancienne', '2024-2025', 3, 'Loi fictive', 1, g('b', 6), 'biostat')] });
  await page.locator('[data-ajouter-cours]').click();
  await page.getByLabel('Matière', { exact: true }).selectOption('biostat');
  await page.getByLabel('Chapitre', { exact: true }).selectOption({ label: '3. Loi fictive' });
  await expect(page.locator('[data-pages]')).toHaveCount(0);
  await page.locator('[data-choisir-fiche="2024-2025"]').click();
  await expect(page.locator('[data-pages]')).toHaveText('p. 2 à 7');
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-ligne]')).toContainText('p. 2 à 7');
  expect((await lignes(page))[0]!.pages[0]!.fichier).toBe('s4');
  // Changer de fiche ensuite : dit avant.
  await aller(page, '#/reglages/cours');
  await page.locator('[data-changer-fiche]').click();
  await expect(page.locator('[data-cours-suivis="1"]')).toContainText('garde ses J');
});

test('l\'iPad coupe toutes les lectures à l\'ouverture : le tableau et les cartes reviennent tout seuls, sans toucher à rien', async ({ page }) => {
  await preparer(page, LUNDI, { 'fichiers-drive': FICHES, flashcards: [carte('c1', 'p1', 3)] as never });
  await remplir(page, '3. Lois fictives');
  await page.locator('[data-valider-cours]').click();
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
  await expect(page.locator('[data-ligne]')).toHaveCount(0);
  await page.evaluate(() => { (window as unknown as { couper: boolean }).couper = false; });
  await expect(page.locator('[data-ligne]')).toHaveCount(1, { timeout: 25_000 });
  expect(await lignes(page)).toHaveLength(1);
});
