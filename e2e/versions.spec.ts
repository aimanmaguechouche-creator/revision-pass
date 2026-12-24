import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { couverture, tapee } from '../tests/aides/fiches';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { creerPdf } from '../tests/aides/pdf';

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
const version = (page: Page, v: string) => page.locator(`[data-version="${v}"]`);

test('choisir la version : fiche, parties et cartes suivent ; l\'autre dort sans rien perdre, et revient avec ses niveaux et sa séance', async ({ page }, info) => {
  const hier = 14; // assez vieux pour que tout soit dû
  const jour = Math.floor(Date.parse(MARDI) / 86_400_000) - hier;
  const actu = cartes(3, 'p3', '2025-2026', 4), anc = cartes(202403, 'a3', '2024-2025', 2);
  await preparer(page, { 'fichiers-drive': FICHES, flashcards: [...actu, ...anc] as never, 'niveaux-cartes': [...actu, ...anc].map((c, i) => ({ id: c.id, h: [[jour, i % 2 ? 1 : 3, 1]] })) });
  const niveaux = await lireBase(page, 'niveaux-cartes');
  await aller(page, '#/cours/biostat');
  await expect(page.locator('[data-chapitres] li')).toHaveCount(1);
  await expect(page.locator('[data-version-a-choisir]')).toBeVisible();
  await page.locator('[data-chapitre-cours="3"]').click(); // sa page, pas directement le lecteur
  await expect(page.locator('[data-version-cours]')).toContainText('Version du cours :');
  await expect(version(page, '2025-2026')).toHaveText('2025-2026 (par défaut)');
  await expect(version(page, '2025-2026')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('h1')).toHaveText('3. Lois fictives');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '4');
  // Une séance commencée sur 2025-2026, puis l'autre version.
  await version(page, '2025-2026').click();
  await expect(page.locator('[data-enregistre="oui"]')).toBeVisible();
  await expect(page.locator('[data-version-cours]')).toHaveAttribute('data-version-choisie', '2025-2026');
  await page.locator('[data-reviser]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-place]')).toHaveText('Tour 1 · 2 sur 4');
  const carte = await page.locator('[data-carte-seance]').getAttribute('data-carte-seance');
  await page.locator('[data-quitter]').click();
  const avant = { niveaux: await lireBase(page, 'niveaux-cartes'), seances: await lireBase(page, 'seances'), cartes: await lireBase(page, 'flashcards') };
  expect(avant.niveaux).not.toEqual(niveaux);
  await version(page, '2024-2025').click();
  await expect(page.locator('h1')).toHaveText('3. Loi fictive');
  await expect(page.locator('.entete')).toContainText('édition 2024-2025');
  await expect(page.locator('[data-version-cours]')).toContainText('Les cartes de 2025-2026 sont en sommeil');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '2');
  await expect(page.locator('[data-fichiers-origine]')).toContainText('Fiche fictive a3.pdf');
  await expect(page.locator('[data-fichiers-origine]')).not.toContainText('Fiche fictive p3.pdf');
  await expect(page.locator('[data-partie]')).toContainText('p. 2-9');
  await expect(page.locator('[data-lire]')).toHaveAttribute('href', /\/202403\/lire\/a3$/);
  await page.screenshot({ path: info.outputPath('version-2024-2025.png'), fullPage: true });
  // Onglet Flashcards : seulement les cartes de 2024-2025, nulle part les autres.
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre]')).toHaveCount(1);
  await expect(page.locator('[data-lancer-chapitre="biostat:202403"]')).toContainText('3. Loi fictive (2024-2025)');
  await expect(page.locator('[data-a-reprendre]')).toHaveCount(0);
  await expect(page.locator('[data-paquet-jour="biostat"]')).toContainText('2 cartes à revoir');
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
  await aller(page, '#/flashcards/biostat/202403');
  await expect(page.locator('[data-carte]')).toHaveCount(2);
  await expect(page.locator('[data-voir-cours]').first()).toHaveAttribute('href', /\/202403\/lire\/a3\/3/);
  expect({ niveaux: await lireBase(page, 'niveaux-cartes'), seances: await lireBase(page, 'seances'), cartes: await lireBase(page, 'flashcards') }).toEqual(avant);

  // App fermée puis rouverte : mon choix est gardé. L'ancienne adresse du chapitre mène à la version choisie.
  await aller(page, '#/cours/biostat/3');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('3. Loi fictive');
  await expect(version(page, '2024-2025')).toHaveAttribute('aria-pressed', 'true');
  // Retour : mêmes cartes, même séance, même carte.
  await version(page, '2025-2026').click();
  await expect(page.locator('h1')).toHaveText('3. Lois fictives');
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre la séance (2 sur 4)');
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-carte-seance]')).toHaveAttribute('data-carte-seance', carte!);
  expect({ niveaux: await lireBase(page, 'niveaux-cartes'), seances: await lireBase(page, 'seances'), cartes: await lireBase(page, 'flashcards') }).toEqual(avant);
});

test('titres différents : deux chapitres séparés avec leur année ; fiche 2026-2027 : proposée, jamais imposée', async ({ page }, info) => {
  const choix = { id: 'versions-cours', valeur: [{ m: 'biostat', version: '2025-2026', numero: 3, membres: [3, 202403], refus: [] }] };
  await preparer(page, { 'fichiers-drive': [...FICHES, fiche('c3', 'courante', '2026-2027', 'Lois fictives', 7), fiche('p5', 'precedente', '2025-2026', 'Tests fictifs', 6, 5), fiche('a5', 'ancienne', '2024-2025', 'Tableaux fictifs', 6, 5),
    fiche('p6', 'precedente', '2025-2026', 'Mesures fictives', 6, 6), fiche('c6', 'courante', '2026-2027', 'Graphes fictifs', 6, 6)], reglages: [choix] });
  await aller(page, '#/cours/biostat');
  await expect(page.locator('[data-chapitres] li .chapitre-titre')).toHaveText(['3. Lois fictives', '5. Tests fictifs', '5. Tableaux fictifs', '6. Mesures fictives', '6. Graphes fictifs']);
  await expect(page.locator('[data-chapitre-cours="202606"]')).toContainText('édition 2026-2027');
  await expect(page.locator('[data-chapitre-cours="202405"]')).toContainText('édition 2024-2025');
  await expect(page.locator('[data-chapitre-cours="5"]')).toContainText('édition 2025-2026');
  await expect(page.locator('[data-version-proposee-liste]')).toHaveCount(1);
  await page.locator('[data-chapitre-cours="3"]').click();
  await expect(page.locator('[data-version-cours]')).toHaveAttribute('data-version-cours', '2025-2026');
  await expect(page.locator('[data-version-proposee]')).toContainText('Une fiche 2026-2027 est arrivée');
  await expect(page.locator('[data-fichiers-origine]')).toContainText('Fiche fictive p3.pdf');
  await page.screenshot({ path: info.outputPath('proposition.png'), fullPage: true });
  await page.locator('[data-garder-version]').click();
  await expect(page.locator('[data-version-proposee]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-version-cours]')).toHaveAttribute('data-version-cours', '2025-2026');
  await expect(page.locator('[data-version-proposee]')).toHaveCount(0);
  await version(page, '2026-2027').click(); // je peux toujours changer d'avis
  await expect(page.locator('[data-fichiers-origine]')).toContainText('Fiche fictive c3.pdf');
});

test('génération commencée avant l\'arrivée de l\'autre version : en pause, la question d\'abord ; mon choix suffit', async ({ page }) => {
  const lot = { partie: 1, etape: null, edition: '2025-2026', fichier: 'p3', md5: 'mp3', pages: [2, 3] };
  const travail = { lots: [lot], total: 1, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: 1, erreur: { code: 'attente', message: 'Quota du jour atteint.', reprise: Date.parse('2027-01-20T08:00:00Z') } };
  await preparer(page, { 'fichiers-drive': FICHES, generations: [{ id: 'biostat:3', matiere: 'biostat', chapitre: 3, faites: [], lectures: {}, bilans: [], manquantes: [], travail }] });
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('[data-pause-version]')).toContainText('la génération est en pause');
  await expect(page.locator('[data-choisir-version-non]')).toHaveCount(0);
  await page.locator('[data-generer-version="2025-2026"]').click();
  await expect(page.locator('[data-version-cours]')).toHaveAttribute('data-version-choisie', '2025-2026');
  await expect(page.locator('[data-pause-version]')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('Quota Gemini du jour atteint, reprise');
  expect((await lireBase(page, 'generations'))[0]!.travail).toEqual(travail); // rien de perdu
});

test('de bout en bout : dossier 2024-2025 ajouté par son lien, « Générer » demande la version avant tout appel à Gemini', async ({ page }, info) => {
  suivreErreurs(page);
  const DOSSIER = 'application/vnd.google-apps.folder';
  const [RACINE, ANCIEN] = ['1AbCdEfGhIjKlMnOpQrStUv', '1ZyXwVuTsRqPoNmLkJiHgF'];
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
  await page.getByRole('button', { name: 'Générer les flashcards' }).click();
  await expect(page.locator('[data-choisir-version]')).toContainText('Quelle version du cours');
  await page.screenshot({ path: info.outputPath('question.png'), fullPage: true });
  expect(appels).toEqual([]);
  await page.locator('[data-choisir-version-non]').click();
  await expect(page.locator('[data-choisir-version]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Générer les flashcards' }).click();
  await page.locator('[data-generer-version="2024-2025"]').click();
  await expect(page.locator('[data-bilan]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-version-cours]')).toHaveAttribute('data-version-choisie', '2024-2025');
  expect(appels.length).toBeGreaterThan(0);
  expect(appels.join()).toContain('vieuxn');
  expect(appels.join()).not.toContain('recentn');
  expect((await lireBase(page, 'flashcards')).map((c) => [c.matiere, c.chapitre])).toEqual([['biostat', 202403]]);
  // 5 demandes par minute au plus : 2 pages lues, 1 écriture, 1 relecture.
  // Le lecteur annonce l'année de la fiche ouverte.
  await page.locator('[data-lire]').click();
  await expect(page.locator('.lecteur-titre')).toHaveText('3. Lois fictives (2024-2025)');
  await expect(page.locator('.lecteur-page canvas').first()).toBeVisible({ timeout: 20_000 });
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
  await expect(page.locator('[data-chapitres] li .chapitre-titre')).toHaveText(['3. Membranes fictives', '3. Les membranes inventées']);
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
  await page.locator('[data-quitter]').click();
  const base = await etatBase(page);
  await page.screenshot({ path: info.outputPath('deux-fiches.png'), fullPage: true });
  await page.locator('[data-meme-cours]').click();
  await expect(page.locator('[data-enregistre="oui"]')).toBeVisible();
  await expect(page.locator('[data-cours-reunis]')).toContainText('« Membranes fictives » (2025-2026) et « Les membranes inventées » (2026-2027)');
  await expect(page.locator('[data-avis-reunis]')).toContainText('restent 30 jours dans la corbeille');
  await expect(page.locator('h1')).toHaveText('3. Les membranes inventées');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '6');
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre la séance (2 sur 2)');
  await expect(page.locator('[data-fichiers-origine] li')).toHaveCount(1); // la fiche 2026-2027 actualise la partie, comme avant
  expect(await etatBase(page)).toEqual(base); // seul mon choix est écrit
  expect((await lireBase(page, 'reglages')).find((r) => r.id === 'memes-cours')).toEqual({ id: 'memes-cours', valeur: [{ m: 'bca', n: 3, neufs: 202603, avant: 3 }] });
  await page.screenshot({ path: info.outputPath('reunies.png'), fullPage: true });

  await page.reload();
  await expect(page.locator('[data-cours-reunis]')).toBeVisible(); // l'ancienne adresse mène au chapitre réuni
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-chapitres] li')).toHaveCount(1);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre]')).toHaveCount(1);
  await expect(page.locator('[data-lancer-chapitre="bca:3"]')).toContainText('3. Les membranes inventées');
  await expect(page.locator('[data-a-reprendre]')).toContainText('3. Les membranes inventées');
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
  await page.locator('[data-pas-meme-cours]').click();
  await expect(page.locator('h1')).toHaveText('3. Membranes fictives');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '4');
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser les flashcards');
  await page.locator('[data-voir-jumeau]').click();
  await expect(page.locator('h1')).toHaveText('3. Les membranes inventées');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '2');
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre la séance (2 sur 2)');
  expect(await etatBase(page)).toEqual(corrigee);
  await page.reload();
  await expect(page.locator('[data-jumeau]')).toBeVisible();
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre] .chapitre-titre')).toHaveText(['3. Membranes fictives (2025-2026)', '3. Les membranes inventées (2026-2027)']);
});

test('autre matière : titres qui se correspondent, rien ne change ; titres d\'un autre cours, le bouton est là ; génération en cours, il attend', async ({ page }) => {
  const travail = { lots: [{ partie: 1, etape: null, edition: '2025-2026', fichier: 'p5', md5: 'mp5', pages: [2, 3] }], total: 1, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: 1,
    erreur: { code: 'attente', message: 'Quota du jour atteint.', reprise: Date.parse('2027-01-20T08:00:00Z') } };
  await preparer(page, { 'fichiers-drive': [...bca([fiche('p3', 'precedente', '2025-2026', 'Lois fictives'), fiche('c3', 'courante', '2026-2027', 'Les lois fictives', 7),
    fiche('p5', 'precedente', '2025-2026', 'Membranes fictives', 6, 5), fiche('c5', 'courante', '2026-2027', 'Noyau inventé', 6, 5)])], generations: [{ ...generation(5, 'p5', travail), faites: [] }] });
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-chapitres] li .chapitre-titre')).toHaveText(['3. Les lois fictives', '5. Membranes fictives', '5. Noyau inventé']);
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
