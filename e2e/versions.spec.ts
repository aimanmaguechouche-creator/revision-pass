import { titresDesChapitres } from '../tests/aides/ecrans';
import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { couverture, tapee } from '../tests/aides/fiches';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { creerPdf } from '../tests/aides/pdf';
import { dansOptions, fermerFenetre, options, voirBilan } from '../tests/aides/chapitre';
import { montrerBoutons, verifierZones } from '../tests/aides/zones';

// Choisir la version du cours en biostatistique (étape à part, 23/12/2026), dans le vrai navigateur. Fiches, cartes et Drive fictifs.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const BASE = 'revision-pass-preview';
const MARDI = '2027-01-12T18:00:00Z';
type Lignes = Record<string, Record<string, unknown>[]>;
async function ecrireBase(page: Page, lignes: Lignes): Promise<void> {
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
const fiche = (id: string, annee: string | null, edition: string, titre: string, nb = 6, numero = 3) => ({
  id, drive: id, canCopy: true, nom: `Fiche fictive ${id}.pdf`, chemin: 'Cours', racine: 'r0', md5: `m${id}`, modifie: '2027-01-02T08:00:00.000Z', taille: 1000, genre: 'fiche', matiere: 'biostat', annee,
  statut: 'range', raison: null, identification: { numero, titre, edition, partie: { n: null, total: null, fin: false }, plages: [] }, confirme: false, lecture: 'texte', modele: null,
  pages: Array.from({ length: nb }, (_, p) => ({ type: 'tapee', numero: p || null, empreinte: `${id}${p}`, mots: 80, sig: Array.from({ length: 10 }, (_, k) => `${id}x${p}x${k}`).join(' ') })), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 1,
});
const cartes = (chapitre: number, fichier: string, edition: string, n: number) => Array.from({ length: n }, (_, i) => {
  const c = carteDe(`${chapitre}-${i + 1}`, { matiere: 'biostat', chapitre, recto: `Question ${edition} numéro ${i + 1} ?` });
  return { ...c, source: { ...c.source, fichier, md5: `m${fichier}`, page: 3, edition } };
});
const erreurs: string[] = [];
const suivreErreurs = (page: Page): void => {
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|access control/i.test(m.text())) erreurs.push(m.text()); });
};
test.afterEach(() => { expect(erreurs).toEqual([]); });
const FICHES = [fiche('p3', 'precedente', '2025-2026', 'Lois fictives'), fiche('a3', 'ancienne', '2024-2025', 'Loi fictive', 9)];
async function preparer(page: Page, lignes: Lignes): Promise<void> {
  suivreErreurs(page);
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await page.clock.setFixedTime(new Date(MARDI));
  await page.goto('/#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toBeVisible();
  await ecrireBase(page, lignes);
  await page.reload();
}
// Les années à regarder (rien de coché), la case, mon choix tel qu'il est dans la base, et la liste des réglages.
const version = (page: Page, v: string) => page.locator(`[data-version="${v}"]`);
const caseFiche = (page: Page) => page.getByRole('checkbox', { name: 'Fiche principale' });
const choixFaits = async (page: Page) => ((await lireBase(page, 'reglages')).find((x) => x.id === 'versions-cours')?.valeur ?? []) as { version: string; numero: number }[];
const TOUT = ['reglages', 'flashcards', 'niveaux-cartes', 'seances', 'generations', 'fichiers-drive'];
const tout = async (page: Page) => Object.fromEntries(await Promise.all(TOUT.map(async (x) => [x, await lireBase(page, x)] as const)));
async function changerDansLesReglages(page: Page, cle: string, v: string): Promise<void> {
  await aller(page, '#/reglages/cours');
  await page.locator(`[data-fiche-principale="${cle}"] [data-changer-fiche]`).click();
  await page.locator(`[data-fiche-principale="${cle}"] [data-passer-fiche="${v}"]`).click();
  await expect(page.locator('[data-message-annulable]')).toContainText(`Fiche principale : ${v}`);
}

test('rien de coché : je lis les deux fiches, d\'une année à l\'autre et en sortant de la lecture, sans rien écrire', async ({ page }, info) => {
  const jour = Math.floor(Date.parse(MARDI) / 86_400_000) - 14;
  const toutes = [...cartes(3, 'p3', '2025-2026', 4), ...cartes(202403, 'a3', '2024-2025', 2)];
  await preparer(page, { 'fichiers-drive': FICHES, flashcards: toutes as never, 'niveaux-cartes': toutes.map((c) => ({ id: c.id, h: [[jour, 3, 1]] })) });
  await aller(page, '#/cours/biostat');
  await expect(page.locator('[data-chapitres] li')).toHaveCount(1);
  await expect(page.locator('[data-version-a-choisir]')).toHaveText('fiche principale à cocher');
  const avant = await tout(page);
  await page.locator('[data-chapitre-cours="3"]').click(); // sa page, pas directement le lecteur
  await expect(version(page, '2025-2026')).toHaveAttribute('aria-current', 'true'); // la plus récente d'abord
  await expect(caseFiche(page)).not.toBeChecked();
  for (const [annee, titre, fichier, numero] of [['2025-2026', '3. Lois fictives', 'p3', 3], ['2024-2025', '3. Loi fictive', 'a3', 202403], ['2025-2026', '3. Lois fictives', 'p3', 3]] as const) {
    await version(page, annee).click();
    await expect(version(page, annee)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('[data-version][aria-current]')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(titre);
    await expect(page.locator('.entete-chapitre')).toContainText(`édition ${annee}`);
    await expect(page.locator('[data-fichiers-origine] li')).toHaveCount(1);
    await expect(page.locator('[data-fichiers-origine]')).toContainText(`Fiche fictive ${fichier}`);
    await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', numero === 3 ? '4' : '2');
    // Lire, puis sortir de la lecture : je retrouve l'année que je lisais, et la case.
    await page.locator('[data-lire]').click();
    await expect(page.locator('.lecteur-titre')).toHaveText(`${titre} (${annee})`);
    await page.locator('[data-retour]').click();
    await expect(version(page, annee)).toHaveAttribute('aria-current', 'true');
    await expect(caseFiche(page)).not.toBeChecked();
  }
  await page.screenshot({ path: info.outputPath('rien-de-coche.png'), fullPage: true });
  // App fermée puis rouverte sur cette page : la même année.
  await page.reload();
  await expect(version(page, '2025-2026')).toHaveAttribute('aria-current', 'true');
  // Une fiche ouverte depuis une carte, sans année dans l'adresse : en sortir mène à l'année de cette fiche.
  await aller(page, '#/cours/biostat/3/lire/p3/3');
  await expect(page.locator('.lecteur-titre')).toHaveText('3. Lois fictives (2025-2026)');
  await page.locator('[data-retour]').click();
  await expect(version(page, '2025-2026')).toHaveAttribute('aria-current', 'true');
  expect(await tout(page)).toEqual(avant);
  // Une séance lancée d'ici (là, je révise pour de bon) : en la quittant, je retrouve aussi l'année que je regardais.
  await page.locator('[data-reviser]').click();
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(version(page, '2025-2026')).toHaveAttribute('aria-current', 'true');
});

test('cocher la fiche principale : l\'autre disparaît de l\'onglet Cours ; « Annuler » remet tout comme avant', async ({ page }, info) => {
  const toutes = [...cartes(3, 'p3', '2025-2026', 4), ...cartes(202403, 'a3', '2024-2025', 2)];
  await preparer(page, { 'fichiers-drive': FICHES, flashcards: toutes as never });
  await aller(page, '#/cours/biostat/3/2024-2025');
  await expect(page.locator('h1')).toHaveText('3. Loi fictive');
  const avant = await tout(page);
  await page.reload();
  await expect(page.locator('[data-sommeil="2025-2026"]')).toContainText('Si tu coches 2024-2025, tes 4 cartes de 2025-2026 sont mises en sommeil');
  await caseFiche(page).click();
  const message = page.locator('[data-message-annulable]');
  await expect(message).toContainText('Fiche principale : 2024-2025');
  await expect(page.locator('[data-version-cours]')).toHaveCount(0);
  await expect(caseFiche(page)).toHaveCount(0);
  await expect(page.locator('.entete-chapitre')).toContainText('édition 2024-2025');
  await page.screenshot({ path: info.outputPath('cochee.png'), fullPage: true });
  await message.getByRole('button', { name: 'Annuler' }).click();
  await expect(message).toBeHidden();
  await expect(version(page, '2024-2025')).toHaveAttribute('aria-current', 'true'); // la même page qu'avant
  await expect(caseFiche(page)).not.toBeChecked();
  expect(await choixFaits(page)).toEqual([]);
  const apres = await tout(page);
  expect({ ...apres, reglages: apres.reglages!.filter((x) => x.id !== 'versions-cours') }).toEqual(avant); // tout le reste, au mot près
  // Cochée pour de bon : le message s'en va tout seul, plus aucun lien vers l'autre fiche dans l'onglet Cours, même par une ancienne adresse.
  await version(page, '2025-2026').click();
  await caseFiche(page).click();
  await expect(message).toContainText('Fiche principale : 2025-2026');
  await expect(message).toBeHidden({ timeout: 15_000 });
  expect(await choixFaits(page)).toMatchObject([{ version: '2025-2026', numero: 3 }]);
  for (const adresse of ['#/cours/biostat', '#/cours/biostat/3', '#/cours/biostat/202403', '#/cours/biostat/202403/2024-2025']) {
    await aller(page, adresse);
    await expect(page.locator('main')).toContainText('édition 2025-2026');
    await expect(page.locator('main')).not.toContainText('2024-2025');
    await expect(page.locator('main a[href*="202403"], main a[href*="2024-2025"], main a[href*="/a3"], [data-version-cours], [data-version-a-choisir]')).toHaveCount(0);
  }
  await page.locator('[data-lire]').click();
  await page.locator('[data-retour]').click();
  await expect(page.locator('h1')).toHaveText('3. Lois fictives');
  await expect(caseFiche(page)).toHaveCount(0);
});

test('changer de fiche principale dans les réglages : fiche, parties et cartes suivent ; l\'autre dort sans rien perdre, et revient avec ses niveaux et sa séance', async ({ page }, info) => {
  const hier = 14; // assez vieux pour que tout soit dû
  const jour = Math.floor(Date.parse(MARDI) / 86_400_000) - hier;
  const actu = cartes(3, 'p3', '2025-2026', 4), anc = cartes(202403, 'a3', '2024-2025', 2);
  await preparer(page, { 'fichiers-drive': FICHES, flashcards: [...actu, ...anc] as never, 'niveaux-cartes': [...actu, ...anc].map((c, i) => ({ id: c.id, h: [[jour, i % 2 ? 1 : 3, 1]] })) });
  const niveaux = await lireBase(page, 'niveaux-cartes');
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('h1')).toHaveText('3. Lois fictives');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '4');
  // Une séance commencée sur 2025-2026, puis l'autre version.
  await caseFiche(page).click();
  await expect(page.locator('[data-enregistre="oui"]')).toBeVisible();
  await page.locator('[data-reviser]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-place]')).toHaveText('Tour 1 · 2 sur 4');
  const carte = await page.locator('[data-carte-seance]').getAttribute('data-carte-seance');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  const avant = { niveaux: await lireBase(page, 'niveaux-cartes'), seances: await lireBase(page, 'seances'), cartes: await lireBase(page, 'flashcards') };
  expect(avant.niveaux).not.toEqual(niveaux);
  // La liste des réglages : une confirmation rappelle le sommeil, « Annuler » ne change rien.
  await aller(page, '#/reglages/cours');
  const ligne = page.locator('[data-fiche-principale="biostat:3"]');
  await expect(ligne).toContainText('3. Lois fictives');
  await expect(ligne).toContainText('2025-2026');
  await ligne.locator('[data-changer-fiche]').click();
  await expect(ligne).toContainText('4 cartes');
  await expect(ligne).toContainText('en sommeil');
  await expect(ligne).toContainText('jamais effacées');
  await page.screenshot({ path: info.outputPath('reglages-changer.png'), fullPage: true });
  await ligne.locator('[data-garder-fiche]').click();
  await expect(ligne.locator('[data-passer-fiche]')).toHaveCount(0);
  expect(await choixFaits(page)).toMatchObject([{ version: '2025-2026' }]);
  await changerDansLesReglages(page, 'biostat:3', '2024-2025');
  await page.reload();
  await expect(page.locator('[data-fiche-principale="biostat:202403"]')).toContainText('2024-2025');
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('h1')).toHaveText('3. Loi fictive');
  await expect(page.locator('.entete-chapitre')).toContainText('édition 2024-2025');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '2');
  await expect(page.locator('[data-fichiers-origine]')).toContainText('Fiche fictive a3');
  await expect(page.locator('[data-fichiers-origine]')).not.toContainText('Fiche fictive p3');
  await expect(page.locator('[data-bloc-partie]')).toContainText('p. 2 à 9');
  await expect(page.locator('[data-lire]')).toHaveAttribute('href', /\/202403\/lire\/a3$/);
  await page.screenshot({ path: info.outputPath('version-2024-2025.png'), fullPage: true });
  // Onglet Flashcards : seulement les cartes de 2024-2025, nulle part les autres.
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre]')).toHaveCount(1);
  await expect(page.locator('[data-lancer-chapitre="biostat:202403"]')).toContainText('Loi fictive (2024-2025)');
  await expect(page.locator('[data-lancer-chapitre="biostat:202403"] .numero-chap')).toHaveText('3');
  await expect(page.locator('[data-a-reprendre]')).toHaveCount(0);
  await expect(page.locator('[data-paquet-jour="biostat"]')).toContainText('2cartesà revoir'); // nombre et « cartes à revoir » sur deux lignes
  await expect(page.locator('[data-derniere-reponse]')).toHaveCount(0);
  await expect(page.locator('[data-eclair]')).toContainText('1 carte');
  await aller(page, '#/flashcards/gerer');
  await expect(page.locator('[data-cartes-chapitre]')).toHaveCount(1);
  await aller(page, '#/flashcards/biostat/3');
  await expect(page.locator('[data-en-sommeil]')).toBeVisible();
  await expect(page.locator('[data-carte]')).toHaveCount(0);
  // L'adresse de l'ancienne séance ne la termine pas.
  await aller(page, '#/flashcards/biostat/3/seance');
  await expect(page.locator('[data-en-sommeil]')).toBeVisible();
  await verifierZones(page, 'séance en sommeil');
  await aller(page, '#/flashcards/biostat/202403');
  await expect(page.locator('[data-carte]')).toHaveCount(2);
  await expect(page.locator('[data-voir-cours]').first()).toHaveAttribute('href', /\/202403\/lire\/a3\/3/);
  expect({ niveaux: await lireBase(page, 'niveaux-cartes'), seances: await lireBase(page, 'seances'), cartes: await lireBase(page, 'flashcards') }).toEqual(avant);

  // App fermée puis rouverte : mon choix est gardé. L'ancienne adresse du chapitre mène à la version choisie.
  await aller(page, '#/cours/biostat/3');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('3. Loi fictive');
  await expect(page.locator('[data-version-cours]')).toHaveCount(0);
  // Retour : mêmes cartes, même séance, même carte.
  await changerDansLesReglages(page, 'biostat:202403', '2025-2026');
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('h1')).toHaveText('3. Lois fictives');
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre (2 sur 4)');
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-carte-seance]')).toHaveAttribute('data-carte-seance', carte!);
  expect({ niveaux: await lireBase(page, 'niveaux-cartes'), seances: await lireBase(page, 'seances'), cartes: await lireBase(page, 'flashcards') }).toEqual(avant);
});

// Règle changée le 24/12/2026 : la fiche de cette année n'est plus proposée, elle remplace l'ancienne toute seule.
test('titres différents : deux chapitres séparés avec leur année ; fiche 2026-2027 : principale toute seule, l\'ancienne seulement dans les réglages', async ({ page }, info) => {
  const choix = { id: 'versions-cours', valeur: [{ m: 'biostat', version: '2025-2026', numero: 3, membres: [3, 202403], refus: [] }] };
  const jour = Math.floor(Date.parse(MARDI) / 86_400_000) - 14, mes = cartes(3, 'p3', '2025-2026', 4);
  const c3 = { ...fiche('c3', 'courante', '2026-2027', 'Lois fictives', 7), ajoute: Date.parse(MARDI) - 2 * 86_400_000 }; // rangée avant-hier
  await preparer(page, { 'fichiers-drive': [...FICHES, c3, fiche('p5', 'precedente', '2025-2026', 'Tests fictifs', 6, 5), fiche('a5', 'ancienne', '2024-2025', 'Tableaux fictifs', 6, 5),
    fiche('p6', 'precedente', '2025-2026', 'Mesures fictives', 6, 6), fiche('c6', 'courante', '2026-2027', 'Graphes fictifs', 6, 6)], reglages: [choix], flashcards: mes as never, 'niveaux-cartes': mes.map((c) => ({ id: c.id, h: [[jour, 3, 1]] })) });
  const avant = await tout(page);
  await aller(page, '#/cours/biostat');
  await expect.poll(() => titresDesChapitres(page)).toEqual(['3. Lois fictives', '5. Tests fictifs', '5. Tableaux fictifs', '6. Mesures fictives', '6. Graphes fictifs']);
  await expect(page.locator('[data-chapitre-cours="202606"]')).toContainText('édition 2026-2027');
  await expect(page.locator('[data-chapitre-cours="202405"]')).toContainText('édition 2024-2025');
  await expect(page.locator('[data-chapitre-cours="5"]')).toContainText('édition 2025-2026');
  await expect(page.locator('[data-chapitre-cours="3"]')).toContainText('édition 2026-2027');
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('[data-fichiers-origine]')).toContainText('Fiche fictive c3');
  await expect(page.locator('[data-version-cours], [data-sommeil]')).toHaveCount(0); // ni question, ni case, ni autre année
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '4');
  await expect(page.locator('[data-fiche-arrivee]')).toContainText('Fiche 2026-2027 arrivée le 10/01/2027 : elle remplace 2025-2026');
  await expect(page.locator('main a[href*="2025-2026"], main a[href*="2024-2025"], main a[href*="202403"], main a[href*="/p3"], main a[href*="/a3"]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('fiche-de-cette-annee.png'), fullPage: true });
  expect(await tout(page)).toEqual(avant); // rien n'est écrit

  // En cas d'erreur de rangement : l'ancienne, dans les réglages seulement. Mon retour tient après fermeture.
  await aller(page, '#/reglages/cours');
  await page.locator('[data-repli="fiches-remplacees"] summary').click();
  const ligne = page.locator('[data-fiche-principale="biostat:3"]');
  await expect(ligne).toContainText('2026-2027 (remplace 2025-2026)');
  await ligne.locator('[data-changer-fiche]').click();
  await expect(ligne.locator('[data-retour-ancienne]')).toContainText('jusqu\'à l\'arrivée d\'un nouveau fichier 2026-2027');
  await page.screenshot({ path: info.outputPath('reglages-remplacees.png'), fullPage: true });
  await ligne.locator('[data-passer-fiche="2025-2026"]').click();
  await expect(page.locator('[data-message-annulable]')).toContainText('Fiche principale : 2025-2026');
  await page.reload();
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('.entete-chapitre')).toContainText('édition 2025-2026');
  await expect(page.locator('[data-fichiers-origine]')).toContainText('Fiche fictive p3');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '4');
  await expect(page.locator('[data-version-cours], [data-fiche-arrivee]')).toHaveCount(0);
  // Un nouveau fichier 2026-2027 : elle redevient la fiche principale.
  await ecrireBase(page, { 'fichiers-drive': [{ ...c3, id: 'c3b', drive: 'c3b', md5: 'mc3b', nom: 'Fiche fictive c3b.pdf' }] });
  await page.reload();
  await expect(page.locator('.entete-chapitre')).toContainText('édition 2026-2027');
  expect({ ...(await tout(page)), reglages: 0, 'fichiers-drive': 0 }).toEqual({ ...avant, reglages: 0, 'fichiers-drive': 0 });
});

test('fiche principale disparue du site : je le vois, je lis l\'autre, et je peux la cocher ; rien ne se réveille tout seul', async ({ page }) => {
  const choix = { id: 'versions-cours', valeur: [{ m: 'biostat', version: '2024-2025', numero: 202403, membres: [3, 202403], refus: [] }] };
  await preparer(page, { 'fichiers-drive': [FICHES[0]!], flashcards: [...cartes(3, 'p3', '2025-2026', 4), ...cartes(202403, 'a3', '2024-2025', 2)] as never, reglages: [choix] });
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('[data-version-absente]')).toContainText('2024-2025');
  await expect(page.locator('[data-en-sommeil]')).toContainText('Fiche principale');
  await expect(page.locator('.entete-chapitre')).toContainText('édition 2025-2026'); // la seule autre année : montrée tout de suite
  await expect(page.locator('[data-fichiers-origine]')).toContainText('Fiche fictive p3');
  expect(await choixFaits(page)).toEqual(choix.valeur);
  // Ses cartes se révisent encore : changer les endormirait, et c'est dit avant, ici comme dans les réglages.
  await expect(page.locator('[data-sommeil="2024-2025"]')).toContainText('tes 2 cartes de 2024-2025 sont mises en sommeil');
  await expect(page.locator('[data-sommeil="2024-2025"]')).toContainText('quand cette fiche sera de nouveau dans le site');
  await aller(page, '#/reglages/cours');
  await page.locator('[data-changer-fiche]').click();
  await expect(page.locator('[data-fiche-principale] [data-sommeil="2024-2025"]').first()).toContainText('tes 2 cartes de 2024-2025 sont mises en sommeil');
  await page.locator('[data-garder-fiche]').click();
  await aller(page, '#/cours/biostat/3/2025-2026');
  await caseFiche(page).click();
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '4');
  await expect(page.locator('[data-version-absente]')).toHaveCount(0);
  await page.locator('[data-message-annulable]').getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('[data-version-absente]')).toBeVisible();
  expect(await choixFaits(page)).toEqual(choix.valeur);
});

test('génération commencée avant l\'arrivée de l\'autre version : en pause, la question d\'abord ; mon choix suffit', async ({ page }) => {
  const lot = { partie: 1, etape: null, edition: '2025-2026', fichier: 'p3', md5: 'mp3', pages: [2, 3] };
  const travail = { lots: [lot], total: 1, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: 1, erreur: { code: 'attente', message: 'Quota du jour atteint.', reprise: Date.parse('2027-01-20T08:00:00Z') } };
  await preparer(page, { 'fichiers-drive': FICHES, generations: [{ id: 'biostat:3', matiere: 'biostat', chapitre: 3, faites: [], lectures: {}, bilans: [], manquantes: [], travail }] });
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('[data-pause-version]')).toContainText('la génération est en pause');
  await expect(page.locator('[data-choisir-version-non]')).toHaveCount(0);
  // Sur l'autre année, la page dit quelle génération attend.
  await version(page, '2024-2025').click();
  await expect(page.locator('[data-pause-version]')).toHaveCount(0);
  await expect(page.locator('[data-generation-en-pause="2025-2026"]')).toBeVisible();
  await version(page, '2025-2026').click();
  await expect(page.locator('[data-generation-en-pause]')).toHaveCount(0);
  await page.locator('[data-generer-version="2025-2026"]').click();
  await expect(page.locator('[data-message-annulable]')).toContainText('Fiche principale : 2025-2026');
  await expect(page.locator('[data-version-cours]')).toHaveCount(0);
  expect(await choixFaits(page)).toMatchObject([{ version: '2025-2026' }]);
  await expect(page.locator('[data-pause-version]')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('Quota Gemini du jour atteint, reprise');
  expect((await lireBase(page, 'generations'))[0]!.travail).toEqual(travail); // rien de perdu
});

test('de bout en bout : dossier 2024-2025 ajouté par son lien, « Générer » demande la version avant tout appel à Gemini ; puis la fiche 2026-2027 arrive', async ({ page }, info) => {
  suivreErreurs(page);
  const DOSSIER = 'application/vnd.google-apps.folder';
  const [RACINE, ANCIEN, NOUVEAU] = ['1AbCdEfGhIjKlMnOpQrStUv', '1ZyXwVuTsRqPoNmLkJiHgF', '1QwErTyUiOpAsDfGhJkLzX'];
  const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const drive = new FauxDrive();
  const dossier = (nom: string, parent: string | null, id?: string): string => drive.ajouter({ ...(id ? { id } : {}), name: nom, mimeType: DOSSIER, parents: parent ? [parent] : [] }).id;
  const pdf = (edition: string, titre: string, nb: number) => creerPdf([couverture({ numero: 3, titre, edition }), ...Array.from({ length: nb }, (_, i) => tapee(i + 1, `${edition === '2024-2025' ? 'vieux' : 'recent'}n${i}`))].map((p, i) => ({ lignes: p.lignes, image: i === 0 && p.images > 1 })));
  const avant = dossier('PREPA AVANT 2026-2027', null);
  const s2 = (annee: string, id?: string): string => dossier('S2', dossier('Supmed', dossier(`PREPA ${annee}`, avant)), id);
  const ajouter = (nom: string, parent: string, contenu: Uint8Array) => drive.ajouter({ name: nom, mimeType: 'application/pdf', parents: [parent], contenu });
  ajouter('FC actu 3 - Lois fictives.pdf', dossier('Cours', dossier('Biostatistiques', s2('2025-2026', RACINE))), pdf('2025-2026', 'Lois fictives', 3));
  const vieux = s2('2024-2025');
  ajouter('FC actu 3 - Lois fictives.pdf', dossier('Cours', dossier('Biostatistiques', vieux, ANCIEN)), pdf('2024-2025', 'Lois fictives', 2));
  ajouter('FC actu 3 - Autre.pdf', dossier('Cours', dossier('Biologie cellulaire approfondie', vieux)), pdf('2024-2025', 'Autre', 2)); // jamais lue
  const appels: string[] = [];
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.google = { accounts: { oauth2: { initTokenClient(cfg) { return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: "tok", expires_in: 3600 }), 0); } }; } } } };' }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const rep = await drive.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ? new Uint8Array(req.postDataBuffer()!) : undefined });
    await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...CORS }, body: Buffer.from(await rep.arrayBuffer()) });
  });
  await page.route('https://generativelanguage.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const json = (o: unknown) => r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(o) });
    if (!/:(streamG|g)enerateContent/.test(req.url())) return json({ models: [{ name: 'models/gemini-helium', displayName: 'Gemini Helium', supportedGenerationMethods: ['generateContent'], inputTokenLimit: 1_000_000, outputTokenLimit: 65_536 }] });
    const texte = ((req.postDataJSON() as { contents: { parts: { text?: string }[] }[] }).contents[0]!.parts.map((p) => p.text ?? '')).join('\n');
    appels.push(texte);
    const relues = /=== CARTES À RELIRE ===\n(.*)/.exec(texte);
    const rep = relues ? { cartes: (JSON.parse(relues[1]!) as { id: string }[]).map((c) => ({ id: c.id, avis: 'bonne', recto: '', verso: '', raison: '', doublonDe: '' })) }
      : texte.includes('=== CARTES DÉJÀ') ? { cartes: [{ paquet: 'cours', recto: 'Question fictive ?', verso: 'Réponse', detail: 1, notions: [], page: 2, extrait: '' }], dejaCouvertes: [] } : { formules: [], lignes: [] };
    const c = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(rep) }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } };
    return req.url().includes('alt=sse') ? r.fulfill({ status: 200, headers: CORS, contentType: 'text/event-stream', body: `data: ${JSON.stringify(c)}\r\n\r\n` }) : json(c);
  });
  await page.goto('/#/reglages/compte');
  await page.getByLabel('Identifiant client Google').fill('123456789-testtesttest.apps.googleusercontent.com');
  await page.getByLabel('Identifiant client Google').blur();
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  for (const [i, id] of [RACINE, ANCIEN].entries()) {
    await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${id}`);
    await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
    await expect(page.locator('.fichier')).toHaveCount(i + 1);
  }
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Dernière vérification', { timeout: 60_000 });
  await expect(page.locator('[data-annee-ancienne]')).toHaveText('Biostatistique 2024-2025 : 1 fiche rangée.');
  await aller(page, '#/reglages/compte');
  await page.getByLabel('Clé Gemini', { exact: true }).fill('AIza' + 'x'.repeat(35));
  await page.getByRole('button', { name: 'Enregistrer la clé' }).first().click();
  await expect(page.locator('[data-modele]').first()).toBeVisible();

  await aller(page, '#/cours/biostat/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-choisir-version]')).toContainText('Quelle fiche le prof reprend-il ?');
  await page.screenshot({ path: info.outputPath('question.png'), fullPage: true });
  expect(appels).toEqual([]);
  await page.locator('[data-choisir-version-non]').click();
  await expect(page.locator('[data-choisir-version]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await page.locator('[data-generer-version="2024-2025"]').click();
  await expect(page.locator('[data-message-annulable]')).toContainText('Fiche principale : 2024-2025'); // ma réponse coche la case
  await voirBilan(page, { timeout: 30_000 });
  await expect(page.locator('[data-version-cours]')).toHaveCount(0);
  expect(await choixFaits(page)).toMatchObject([{ version: '2024-2025', numero: 202403 }]);
  expect(appels.length).toBeGreaterThan(0);
  expect(appels.join()).toContain('vieuxn');
  expect(appels.join()).not.toContain('recentn');
  expect((await lireBase(page, 'flashcards')).map((c) => [c.matiere, c.chapitre])).toEqual([['biostat', 202403]]);
  // 5 demandes par minute au plus : 2 pages lues, 1 écriture, 1 relecture.
  // Le lecteur annonce l'année de la fiche ouverte.
  await page.locator('[data-lire]').click();
  await expect(page.locator('.lecteur-titre')).toHaveText('3. Lois fictives (2024-2025)');
  await expect(page.locator('.lecteur-page canvas').first()).toBeVisible({ timeout: 20_000 });

  // La fiche 2026-2027 arrive dans le Drive : elle remplace la mienne toute seule, un seul message, mes cartes continuent, rien n'est envoyé à Gemini.
  const lignes = async () => ({ cartes: await lireBase(page, 'flashcards'), choix: await choixFaits(page), generations: await lireBase(page, 'generations') });
  const [mesDonnees, dejaEnvoyes] = [await lignes(), appels.length];
  ajouter('FC actu 3 - Lois fictives.pdf', dossier('Cours', dossier('Biostatistiques', s2('2026-2027', NOUVEAU))), pdf('2026-2027', 'Lois fictives', 3));
  await aller(page, '#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${NOUVEAU}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(3);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  const message = page.locator('[data-message-discret]');
  await expect(message).toHaveText('Fiche 2026-2027 arrivée : elle remplace 2024-2025 (3. Lois fictives).', { timeout: 60_000 });
  await expect(message.locator('button, a')).toHaveCount(0); // rien à répondre
  await page.screenshot({ path: info.outputPath('message-arrivee.png') });
  await expect(message).toBeHidden({ timeout: 15_000 });
  await aller(page, '#/cours/biostat');
  await expect(page.locator('[data-chapitres] li')).toHaveCount(1);
  await page.locator('[data-chapitres] li a').first().click();
  await expect(page.locator('.entete-chapitre')).toContainText('édition 2026-2027');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '1');
  await expect(page.locator('[data-fiche-arrivee]')).toContainText('elle remplace 2024-2025');
  await page.reload(); // app rouverte : le message ne revient pas, et rien ne part
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '1');
  await page.waitForTimeout(1500);
  await expect(message).toHaveCount(0);
  expect(await lignes()).toEqual(mesDonnees);
  expect(appels).toHaveLength(dejaEnvoyes);
});

// ---- les autres matières (24/12/2026) : deux cours du même numéro ne sont plus mélangés, « C'est le même cours » les réunit --------------------
const bca = <T extends object>(l: T[]): T[] => l.map((x) => ({ ...x, matiere: 'bca' }));
const BCA = bca([fiche('p3', 'precedente', '2025-2026', 'Membranes fictives'), fiche('c3', 'courante', '2026-2027', 'Les membranes inventées', 7)]);
const generation = (chapitre: number, fichier: string, travail: unknown = null) => ({ id: `bca:${chapitre}`, matiere: 'bca', chapitre, faites: [2, 3, 4, 5, 6].map((page) => ({ partie: 1, fichier, md5: `m${fichier}`, page, sig: null })), lectures: {}, bilans: [], manquantes: [], travail });
const etatBase = async (page: Page) => ({ niveaux: await lireBase(page, 'niveaux-cartes'), seances: await lireBase(page, 'seances'), cartes: await lireBase(page, 'flashcards'), generations: await lireBase(page, 'generations') });

test('autre matière, titres proches : deux chapitres avec leur année ; « C\'est le même cours » les réunit, tient après fermeture, et s\'annule sans rien déplacer', async ({ page }, info) => {
  const jour = Math.floor(Date.parse(MARDI) / 86_400_000) - 14;
  const avant = bca(cartes(3, 'p3', '2025-2026', 4)), neuves = bca(cartes(202603, 'c3', '2026-2027', 2));
  await preparer(page, { 'fichiers-drive': BCA, flashcards: [...avant, ...neuves] as never, generations: [generation(3, 'p3'), generation(202603, 'c3')], 'niveaux-cartes': [...avant, ...neuves].map((c, i) => ({ id: c.id, h: [[jour, i % 2 ? 1 : 3, 1]] })) });
  await aller(page, '#/cours/bca');
  await expect.poll(() => titresDesChapitres(page)).toEqual(['3. Membranes fictives', '3. Les membranes inventées']);
  await expect(page.locator('[data-chapitre-cours="3"]')).toContainText('édition 2025-2026');
  await expect(page.locator('[data-chapitre-cours="202603"]')).toContainText('édition 2026-2027');
  await page.locator('[data-chapitre-cours="202603"]').click(); // sa page, pas directement le lecteur
  await expect(page.locator('[data-version-cours]')).toHaveCount(0); // pas de choix de version ici
  await expect(page.locator('[data-jumeau="3"]')).toHaveAttribute('data-doute', 'true');
  await expect(page.locator('[data-jumeau]')).toContainText('L\'autre (2025-2026) : Membranes fictives');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '2');
  // Une séance commencée sur la fiche 2026-2027, puis les deux fiches réunies.
  await page.locator('[data-reviser]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-place]')).toHaveText('Tour 1 · 2 sur 2');
  const enCours = await page.locator('[data-carte-seance]').getAttribute('data-carte-seance');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  const base = await etatBase(page);
  await page.screenshot({ path: info.outputPath('deux-fiches.png'), fullPage: true });
  await page.locator('[data-meme-cours]').click();
  await expect(page.locator('[data-enregistre="oui"]')).toBeVisible();
  await expect(page.locator('[data-cours-reunis]')).toContainText('« Membranes fictives » (2025-2026) et « Les membranes inventées » (2026-2027)');
  await expect(page.locator('[data-avis-reunis]')).toContainText('restent 30 jours dans la corbeille');
  await expect(page.locator('h1')).toHaveText('3. Les membranes inventées');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '6');
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre (2 sur 2)');
  await expect(page.locator('[data-fichiers-origine] li')).toHaveCount(1); // la fiche 2026-2027 actualise la partie, comme avant
  expect(await etatBase(page)).toEqual(base); // seul mon choix est écrit
  expect((await lireBase(page, 'reglages')).find((r) => r.id === 'memes-cours')).toEqual({ id: 'memes-cours', valeur: [{ m: 'bca', n: 3, neufs: 202603, avant: 3 }] });
  await page.screenshot({ path: info.outputPath('reunies.png'), fullPage: true });

  await page.reload();
  await options(page);
  await expect(page.locator('[data-cours-reunis]')).toBeVisible();
  await fermerFenetre(page); // l'ancienne adresse mène au chapitre réuni
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-chapitres] li')).toHaveCount(1);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre]')).toHaveCount(1);
  await expect(page.locator('[data-lancer-chapitre="bca:3"]')).toContainText('Les membranes inventées');
  await expect(page.locator('[data-lancer-chapitre="bca:3"] .numero-chap')).toHaveText('3');
  await expect(page.locator('[data-a-reprendre]')).toContainText('Les membranes inventées');
  await expect(page.locator('[data-lancer-chapitre="bca:3"] .numero-chap')).toHaveText('3');
  await page.locator('[data-lancer-chapitre="bca:3"]').click();
  await expect(page.locator('[data-carte-seance]')).toHaveAttribute('data-carte-seance', enCours!);
  // Une carte de la fiche 2026-2027 modifiée pendant qu'elles sont réunies garde son numéro dans la base.
  await aller(page, '#/flashcards/bca/202603');
  await expect(page.locator('[data-carte]')).toHaveCount(6);
  const carte = page.locator('[data-carte="202603-1"]');
  await carte.locator('[data-modifier]').click();
  await carte.locator('textarea').first().fill('Question corrigée ?');
  await carte.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-carte="202603-1"]')).toContainText('Question corrigée ?');
  const corrigee = { ...base, cartes: await lireBase(page, 'flashcards') };
  expect(corrigee.cartes.map((c) => [c.id, c.chapitre])).toEqual(base.cartes.map((c) => [c.id, c.chapitre]));
  expect(corrigee.cartes.filter((c) => c.id !== '202603-1')).toEqual(base.cartes.filter((c) => c.id !== '202603-1'));

  // Annuler : chacun retrouve ses cartes, ses niveaux et sa séance.
  await aller(page, '#/cours/bca/3');
  await dansOptions(page, '[data-pas-meme-cours]');
  await expect(page.locator('h1')).toHaveText('3. Membranes fictives');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '4');
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser');
  await page.locator('[data-voir-jumeau]').click();
  await expect(page.locator('h1')).toHaveText('3. Les membranes inventées');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '2');
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre (2 sur 2)');
  expect(await etatBase(page)).toEqual(corrigee);
  await page.reload();
  await expect(page.locator('[data-jumeau]')).toBeVisible();
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre] .chap-nom')).toHaveText(['Membranes fictives (2025-2026)', 'Les membranes inventées (2026-2027)']);
  await expect(page.locator('[data-lancer-chapitre] .numero-chap')).toHaveText(['3', '3']);
});

test('autre matière : titres qui se correspondent, rien ne change ; titres d\'un autre cours, le bouton est là ; génération en cours, il attend', async ({ page }) => {
  const travail = { lots: [{ partie: 1, etape: null, edition: '2025-2026', fichier: 'p5', md5: 'mp5', pages: [2, 3] }], total: 1, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: 1,
    erreur: { code: 'attente', message: 'Quota du jour atteint.', reprise: Date.parse('2027-01-20T08:00:00Z') } };
  await preparer(page, { 'fichiers-drive': [...bca([fiche('p3', 'precedente', '2025-2026', 'Lois fictives'), fiche('c3', 'courante', '2026-2027', 'Les lois fictives', 7),
    fiche('p5', 'precedente', '2025-2026', 'Membranes fictives', 6, 5), fiche('c5', 'courante', '2026-2027', 'Noyau inventé', 6, 5)])], generations: [{ ...generation(5, 'p5', travail), faites: [] }] });
  await aller(page, '#/cours/bca');
  await expect.poll(() => titresDesChapitres(page)).toEqual(['3. Les lois fictives', '5. Membranes fictives', '5. Noyau inventé']);
  await expect(page.locator('[data-chapitre-cours="3"]')).not.toContainText('édition');
  await page.locator('[data-chapitre-cours="3"]').click();
  await expect(page.locator('[data-zone-lecteur]')).toBeVisible(); // une seule partie : directement le lecteur, comme avant
  await aller(page, '#/cours/bca/202605');
  await expect(page.locator('[data-jumeau="5"]')).toHaveAttribute('data-doute', 'false');
  await expect(page.locator('[data-jumeau]')).toContainText('le site en fait deux cours');
  await expect(page.locator('[data-meme-cours]')).toBeDisabled();
  await expect(page.locator('[data-attendre-generation]')).toBeVisible();
  expect((await lireBase(page, 'generations'))[0]!.travail).toEqual(travail);
});

test('autre matière, numéro décalé : titre identique, un seul cours sous son nouveau numéro, mes cartes et ma séance continuent ; titre proche : « C\'est le même cours » proposé', async ({ page }, info) => {
  const jour = Math.floor(Date.parse(MARDI) / 86_400_000) - 14;
  const mes = bca([...cartes(5, 'p5', '2025-2026', 3), ...cartes(4, 'c4', '2026-2027', 2)]); // cartes faites des deux côtés, avant cette règle
  await preparer(page, { 'fichiers-drive': bca([fiche('p5', 'precedente', '2025-2026', 'Membranes fictives', 6, 5), fiche('p4', 'precedente', '2025-2026', 'Noyau inventé', 6, 4), fiche('c4', 'courante', '2026-2027', 'Membranes fictives', 7, 4),
    fiche('p8', 'precedente', '2025-2026', 'Mitochondries inventées', 6, 8), fiche('c9', 'courante', '2026-2027', 'Les mitochondries fictives', 6, 9)]), flashcards: mes as never,
  generations: [{ ...generation(5, 'p5'), id: 'bca:5' }, { ...generation(4, 'c4'), id: 'bca:4' }], 'niveaux-cartes': mes.map((c) => ({ id: c.id, h: [[jour, 3, 1]] })) });
  const avant = await tout(page);
  await aller(page, '#/cours/bca');
  await expect.poll(() => titresDesChapitres(page)).toEqual(['4. Membranes fictives', '4. Noyau inventé', '8. Mitochondries inventées', '9. Les mitochondries fictives']);
  await page.screenshot({ path: info.outputPath('numero-decale.png'), fullPage: true });
  await aller(page, '#/cours/bca/5'); // son adresse ne change pas
  await expect(page.locator('h1')).toHaveText('4. Membranes fictives');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '5');
  await expect(page.locator('main')).not.toContainText('2025-2026');
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre]')).toHaveCount(1);
  await expect(page.locator('[data-lancer-chapitre]')).toContainText('Membranes fictives');
  await expect(page.locator('[data-lancer-chapitre] .numero-chap')).toHaveText('4');
  expect(await tout(page)).toEqual(avant); // regardé seulement : rien n'est écrit

  // Titre seulement proche : rien n'est mélangé, je décide.
  await aller(page, '#/cours/bca/9');
  await expect(page.locator('[data-proche="8"]')).toContainText('Une autre fiche a un titre proche');
  await page.screenshot({ path: info.outputPath('titre-proche.png'), fullPage: true });
  await page.locator('[data-meme-cours]').click();
  await expect(page.locator('[data-cours-reunis]')).toContainText('« Mitochondries inventées » (2025-2026) et « Les mitochondries fictives » (2026-2027)');
  await expect(page.locator('h1')).toHaveText('9. Les mitochondries fictives');
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-chapitres] li')).toHaveCount(3);
  await page.locator('[data-chapitres] li a').last().click();
  await dansOptions(page, '[data-pas-meme-cours]');
  await expect(page.locator('[data-proche]')).toBeVisible();
  expect({ ...(await tout(page)), reglages: 0 }).toEqual({ ...avant, reglages: 0 });

  // Erreur de rangement : l'ancienne fiche se retrouve dans les réglages, pour cette matière aussi.
  await aller(page, '#/reglages/cours');
  await page.locator('[data-repli="fiches-remplacees"] summary').click();
  await page.locator('[data-fiche-principale] [data-changer-fiche]').first().click();
  await expect(page.locator('[data-sommeil="2026-2027"]')).toContainText('tes 2 cartes de 2026-2027 sont mises en sommeil');
  await expect(page.locator('[data-memes-cartes]')).toHaveText('Tes 3 autres cartes servent aux deux années : rien ne change pour elles.');
  await page.screenshot({ path: info.outputPath('reglages-autre-matiere.png'), fullPage: true });
  await page.locator('[data-passer-fiche="2025-2026"]').first().click();
  await expect(page.locator('[data-message-annulable]')).toContainText('Fiche principale : 2025-2026');
  await aller(page, '#/cours/bca/5');
  await expect(page.locator('h1')).toHaveText('5. Membranes fictives');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '3');
  expect({ ...(await tout(page)), reglages: 0 }).toEqual({ ...avant, reglages: 0 });
});

test('génération qui attendait « quelle fiche ? » : 2026-2027 arrive, rien ne part tout seul, « Continuer » est proposé', async ({ page }, info) => {
  const travail = { lots: [{ partie: 1, etape: null, edition: '2025-2026', fichier: 'p3', md5: 'mp3', pages: [2, 3] }], total: 1, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: 1, erreur: null };
  await preparer(page, { 'fichiers-drive': [...FICHES, { ...fiche('c3', 'courante', '2026-2027', 'Lois fictives', 7), ajoute: Date.parse(MARDI) - 86_400_000 }], generations: [{ id: 'biostat:3', matiere: 'biostat', chapitre: 3, faites: [], lectures: {}, bilans: [], manquantes: [], travail }] });
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('[data-continuer-generation]')).toContainText('La fiche 2026-2027 est arrivée pendant que cette génération attendait ta réponse');
  await expect(page.locator('[data-pause-version], [data-version-cours]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('continuer.png'), fullPage: true });
  expect((await lireBase(page, 'generations'))[0]!.travail).toEqual(travail);
});
