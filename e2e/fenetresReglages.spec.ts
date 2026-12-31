import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { fermerReglage, mettreCle, mettreClient, ouvrirReglage, suivreDossier } from '../tests/aides/reglages';
import { verifierZones } from '../tests/aides/zones';

// Chaque rubrique des Réglages et chacune de leurs petites fenêtres, avec des données : le bouton que je vois reçoit l'appui, dans les quatre tailles.
// Tout est inventé (fiches, agendas, horaires) ; Google, le Drive et Gemini sont simulés.
test.use({ actionTimeout: 8_000, serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const RACINE = '1AbCdEfGhIjKlMnOpQrStUv', AUTRE = '1ZyXwVuTsRqPoNmLkJiHgFe';
const DOSSIER = 'application/vnd.google-apps.folder', PDF = 'application/pdf';
const MODIFIE = '2026-12-20T08:00:00.000Z';
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const FAUX_GIS = `window.google = { accounts: { oauth2: { initTokenClient(cfg) { return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 0); } }; } } } };`;
const MODELES = [['gemini-4-hydrogen', 'Gemini 4 Hydrogen'], ['gemini-helium', 'Gemini Helium'], ['gemini-lithium', 'Gemini Lithium']];
type Lignes = Record<string, Record<string, unknown>[]>;
const ecrireBase = (page: Page, lignes: Lignes): Promise<void> => page.evaluate(async (l) => {
  const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open('revision-pass-preview'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const t = db.transaction(Object.keys(l), 'readwrite');
  for (const [store, x] of Object.entries(l)) for (const y of x) t.objectStore(store).put(y);
  await new Promise<void>((ok, ko) => { t.oncomplete = () => ok(); t.onabort = () => ko(t.error); });
  db.close();
}, lignes);
const TITRES = ['Marqueurs inventés', 'Dosages imaginaires', 'Un titre de fiche inventé et volontairement très long, pour voir s\'il reste sur deux lignes au plus dans sa case'];
const JOUR = 86_400_000;

async function installer(context: BrowserContext, drive: FauxDrive): Promise<void> {
  await context.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  await context.route('https://www.googleapis.com/**', async (r) => {
    const q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const rep = await drive.fetch(q.url(), { method: q.method(), headers: q.headers(), body: q.postDataBuffer() ? new Uint8Array(q.postDataBuffer()!) : undefined });
    await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...CORS }, body: Buffer.from(await rep.arrayBuffer()) }).catch(() => undefined);
  });
  await context.route('https://generativelanguage.googleapis.com/**', (r) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: CORS })
    : r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ models: MODELES.map(([id, nom]) => ({ name: `models/${id}`, displayName: nom, supportedGenerationMethods: ['generateContent'] })) }) }));
}

const erreurs: string[] = [];
test.afterEach(() => { expect(erreurs).toEqual([]); });
const allerA = async (page: Page, r: string): Promise<void> => { await page.evaluate((a) => { location.hash = `#/reglages/${a}`; }, r); await expect(page.locator(`[data-rubrique="${r}"]`)).toBeVisible(); };
// Compte lié, clé, dossiers suivis, fiches de toutes sortes, corbeilles pleines, une copie : l'état d'un site déjà utilisé.
async function preparer(context: BrowserContext, page: Page): Promise<FauxDrive> {
  const drive = new FauxDrive();
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  drive.agenda.agendas.push({ id: 'sport@exemple', summary: 'Sport fictif' });
  const demain = new Date(Date.now() + JOUR).toISOString().slice(0, 10);
  drive.agenda.contenu.primary = [{ id: 'ev1', status: 'confirmed', summary: 'Rendez-vous inventé', start: { dateTime: `${demain}T10:00:00` }, end: { dateTime: `${demain}T11:00:00` } } as never];
  const dossier = (nom: string, parent: string): string => drive.ajouter({ name: nom, mimeType: DOSSIER, parents: [parent] }).id;
  drive.ajouter({ id: RACINE, name: 'PREPA 2026-2027', mimeType: DOSSIER });
  drive.ajouter({ id: AUTRE, name: 'CAPEC 2026-2027', mimeType: DOSSIER });
  const s2 = dossier('S2', dossier('Supmed', RACINE));
  const bca = dossier('Cours', dossier('Biologie cellulaire approfondie', s2)), bio = dossier('Cours', dossier('Biostatistique', s2));
  await installer(context, drive);

  // Une fiche déjà rangée : la même dans la base et sur le Drive, donc rien à relire.
  const fiches: Record<string, unknown>[] = [];
  const fiche = (id: string, matiere: string, numero: number, titre: string, plus: Record<string, unknown> = {}, parent: string | null = matiere === 'biostat' ? bio : bca): void => {
    const nom = `FC actu ${numero} - ${titre}.pdf`, edition = plus.annee === 'precedente' ? '2025-2026' : '2026-2027';
    if (parent) drive.ajouter({ id, name: nom, mimeType: PDF, parents: [parent], contenu: new Uint8Array([1, numero]), modifiedTime: MODIFIE });
    fiches.push({ id, drive: id, canCopy: true, nom, chemin: 'Supmed/S2', racine: RACINE, md5: null, modifie: MODIFIE, taille: 2, genre: 'fiche', matiere, annee: 'courante', statut: 'range', raison: null,
      identification: { numero, titre, edition, partie: { n: 1, total: null, fin: false }, plages: [] }, confirme: true, lecture: 'texte', modele: null,
      pages: Array.from({ length: 9 }, (_, p) => ({ type: 'tapee', numero: p || null, empreinte: `${id}${p}`, mots: 80, sig: '' })), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: Date.now() - 30 * JOUR, ...plus });
  };
  TITRES.forEach((t, i) => fiche(`fiche${i}`, 'bca', i + 1, t));
  fiche('ancienne', 'biostat', 3, 'Lois fictives', { annee: 'precedente' }); fiche('nouvelle', 'biostat', 3, 'Lois fictives');
  // Ces deux-là attendent ma réponse : mis dans la base après la vérification, sinon le site relirait leur contenu inventé.
  const attente = (): void => {
    // Deux parties scannées, sans texte à comparer : une fiche rangée « à vérifier », avec un nom long.
    const scan = () => Array.from({ length: 9 }, (_, p) => ({ type: 'scannee', numero: null, empreinte: '', mots: 0, sig: '' }));
    const titre = 'Tests diagnostiques inventés, sensibilité et spécificité imaginaires d\'un examen fictif';
    for (const n of [1, 2]) fiche(`double${n}`, 'biostat', 2, titre, { nom: `FC actu 2 - Tests diagnostiques ${n}sur2.pdf`, pages: scan(), identification: { numero: 2, titre, edition: '2026-2027', partie: { n, total: 2, fin: false }, plages: [] } });
    fiche('attente', 'bca', 7, 'Récepteurs inventés', { statut: 'a-confirmer', confirme: false, raison: 'la partie du nom et celle de la première page ne sont pas les mêmes' });
    fiche('signale', 'biostat', 8, 'Tests imaginaires', { statut: 'signale', confirme: false, raison: 'Gemini n\'a pas reconnu la première page' });
  };
  fiche('disparue', 'bca', 9, 'Fiche partie du Drive', { disparu: Date.now() - 3 * JOUR }, null);

  await page.goto('/#/reglages/compte');
  await mettreClient(page, '123456789-testtesttest.apps.googleusercontent.com');
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.locator('[data-nuage]').click();
  await mettreCle(page, 'AIza' + 'x'.repeat(35));
  await expect(page.locator('[data-modele]')).not.toHaveCount(0);
  await expect(page.locator('[data-etat-cle]')).toHaveText('Elle marche');
  const supprime = (magasin: string, id: string, enregistrement: Record<string, unknown>, plus: Record<string, unknown> = {}) => ({ id: `${magasin}:${id}`, magasin, idOrigine: id, enregistrement, date: Date.now() - JOUR, ...plus });
  const jour = Math.floor(Date.now() / JOUR);
  await ecrireBase(page, {
    'fichiers-drive': fiches,
    corbeille: [...[1, 2].map((i) => supprime('flashcards', `c${i}`, carteDe(`c${i}`, { matiere: 'bca' as never }) as never)),
      supprime('lignes', 'l1', { id: 'l1', m: 'bca', c: 1, titre: 'Cours inventé supprimé', j0: jour - 9, pages: [], ed: '2026-2027', dif: 'moyen', long: 'moyenne', attente: false, cree: 1 }, { jours: [{ id: 'l1:0', ligne: 'l1', r: 0, etat: 'fait', d: jour - 9 }] })],
  });
  await page.reload();
  await allerA(page, 'cours');
  for (const id of [RACINE, AUTRE]) { await suivreDossier(page, `https://drive.google.com/drive/folders/${id}`); await expect(page.locator(`[data-dossier="${id}"]`)).toBeVisible(); }
  await expect(page.locator('[data-etat-verif="repos"]')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif="repos"]')).toContainText('Vérifié', { timeout: 20_000 });
  await allerA(page, 'sauvegardes');
  await ouvrirReglage(page, 'copie-nommee');
  await page.getByLabel('Nom de la copie').fill('Avant un essai inventé');
  await page.getByRole('button', { name: 'Créer la copie' }).click();
  await expect(page.locator('[data-message-sauvegardes]')).toContainText('Avant un essai inventé', { timeout: 15_000 });
  fiches.length = 0;
  attente();
  await ecrireBase(page, { 'fichiers-drive': fiches, reglages: [{ id: 'edt:2026-12-14', valeur: { cours: ['UE Biologie inventée', 'UE au nom volontairement très long, pour voir s\'il tient dans sa case', 'UE Biophysique'].map((ue, i) => ({ id: `2026-12-14T${480 + 60 * i}`, jour: 20801, debut: 480 + 60 * i, fin: 540 + 60 * i, genre: 'cours', ue, sous: 'Cours', titre: `Sujet ${i}`, prof: '', m: null, ag: true })) } }] });
  await page.evaluate(() => localStorage.setItem('preview.pass.journal', JSON.stringify([{ date: '2026-12-24T17:05:09.000Z', source: 'réglages Gemini', message: 'Erreur inventée : code 503, une réponse volontairement très longue du serveur, avec plusieurs mots techniques, pour voir le détail.' }, { date: '2026-12-26T08:15:00.000Z', source: 'archive des cours', message: 'Autre erreur inventée' }])));
  await page.reload();
  await expect(page.locator('[data-rubrique]')).toBeVisible();

  return drive;
}

type Fenetre = [string, ...[string, (page: Page) => Promise<unknown>][]]; // une fenêtre, puis ses détails : leur nom et ce qu'on y touche
const fen = (page: Page, id: string) => page.locator(`.fen[data-fenetre="${id}"]`);
const toucher = (id: string, s: string) => (page: Page) => fen(page, id).locator(s).first().click();
const texte = (id: string, nom: string | RegExp) => (page: Page) => fen(page, id).getByRole('button', { name: nom }).first().click();
const RUBRIQUES: [string, string, Fenetre[]][] = [
  ['planning', '1', [
    ['horaires', ['samedi', toucher('horaires', '[data-jour="5"]')], ['anatomie', async (p) => { await toucher('horaires', '[data-jour="1"]')(p); await texte('horaires', /^Autres heures/)(p); await expect(fen(p, 'horaires').getByLabel(/soir du J0/).first()).toBeVisible(); }]],
    ['agenda'], ['jours-cm'], ['matieres-ue']]],
  ['planning', '2', [['vacances', ['ajouter', toucher('vacances', '[data-ouvrir-ajout="vacances"]')], ['une periode', toucher('vacances', '[data-changer-periode]')]],
    ['regles-j', ['court ou complet', toucher('regles-j', '[data-segment="contenu"]')], ['renforts', toucher('regles-j', '[data-segment="renforts"]')]]]],
  ['flashcards', '', [['detail-matiere'], ['matieres-stables'], ['reglage-fin']]],
  ['cours', '1', [['ajouter-dossier'], ['dossier', ['ne plus suivre', texte('dossier', 'Ne plus suivre')]], ['fichiers-a-confirmer', ['detail', toucher('fichiers-a-confirmer', '[data-attente="a-confirmer"]')], ['technique', toucher('fichiers-a-confirmer', '[data-savoir-plus] > summary')], ['corriger', texte('fichiers-a-confirmer', 'Corriger')]],
    ['fiches-principales', ['remplacees', toucher('fiches-principales', '[data-repli] > summary')], ['changer', toucher('fiches-principales', '[data-changer-fiche]')]]]],
  ['cours', '2', [['fiches-rangees', ['a verifier', toucher('fiches-rangees', '[data-a-verifier] [data-chapitre]')], ['technique', toucher('fiches-rangees', '[data-savoir-plus] > summary')],
      ['matiere', async (p) => { await toucher('fiches-rangees', '[data-retour-fenetre]')(p); await toucher('fiches-rangees', '[data-fiches-matiere="bca"]')(p); }], ['fiche', toucher('fiches-rangees', '[data-chapitre="bca:1"]')]],
    ['bilan-cours', ['matiere', toucher('bilan-cours', '[data-bilan="bca"]')]], ['place'], ['liste-fichiers', ['un fichier', toucher('liste-fichiers', '.fichier')]], ['fichiers-disparus', ['un disparu', toucher('fichiers-disparus', '[data-disparu]')]], ['import-precedente', ['savoir plus', toucher('import-precedente', 'summary')]]]],
  ['compte', '', [['cle-gemini'], ['modeles-gemini', ['un modele', toucher('modeles-gemini', '[data-modele]')]], ['niveaux-taches', ['contenu', toucher('niveaux-taches', 'summary')]], ['limites-gemini', ['un modele', toucher('limites-gemini', '[data-limites]')]], ['cle-secours'], ['connexion-avancee']]],
  ['sauvegardes', '', [['copie-nommee'], ['restaurer', ['une copie', toucher('restaurer', '[data-copie]')], ['confirmer', async (p) => { await texte('restaurer', 'Voir le contenu')(p); await texte('restaurer', 'Restaurer')(p); }]], ['importer'], ['corbeille'], ['corbeille-tableau'], ['corbeille-tutorat']]],
  ['fonctions', '', []],
  ['diagnostic', '', [['version'], ['journal', ['une erreur', toucher('journal', '.ligne-liste')]], ['diagnostic-lecture'], ['copie-stable'], ['simuler-date'], ['effacer-local', ['confirmer', toucher('effacer-local', '[data-effacer-local]')]]]],
];
for (const [rubrique, partie, fenetres] of RUBRIQUES) {
  test(`Réglages, ${rubrique} ${partie} : la page et ses petites fenêtres, tout ce que je vois répond sous le doigt`, async ({ context, page }) => {
    test.setTimeout(150_000);
    await preparer(context, page);
    await allerA(page, rubrique);
    await page.waitForTimeout(400);
    if (partie !== '2') await verifierZones(page, `reglages ${rubrique}`);
    for (const [id, ...details] of fenetres) {
      await ouvrirReglage(page, id);
      await page.waitForTimeout(150);
      await verifierZones(page, `fenetre ${rubrique} ${id}`);
      for (const [nom, f] of details) { await f(page); await page.waitForTimeout(100); await verifierZones(page, `fenetre ${rubrique} ${id} ${nom}`); }
      const retour = page.locator('.fen:visible [data-retour-fenetre]');
      while (await retour.count()) await retour.click();
      await fermerReglage(page);
    }
  });
}
// Relecture du 27/12/2026 : ce qui attend une réponse, ou une vérification ratée, se voit sans ouvrir aucune fenêtre.
test('Mes cours : matière à choisir et fiche à vérifier dites sur leur case ; jamais « Tout est à jour » après une vérification ratée', async ({ context, page }) => {
  test.setTimeout(150_000);
  const drive = await preparer(context, page);
  await allerA(page, 'cours');
  await expect(page.locator('.etat-titre')).toContainText('Tout est à jour');
  const s2 = [...drive.fichiers.values()].find((f) => f.name === 'S2')!;
  const inconnu = drive.ajouter({ name: 'Matière inventée inconnue', mimeType: 'application/vnd.google-apps.folder', parents: [s2.id] });
  drive.ajouter({ name: 'FC actu 1 - Inconnue.pdf', mimeType: 'application/pdf', parents: [inconnu.id], contenu: new Uint8Array([1]) });
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-dossier]').first()).toContainText('1 matière à choisir', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled({ timeout: 30_000 });
  await page.route('https://www.googleapis.com/drive/v3/files?**', (r) => r.abort());
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-message-cours]')).toContainText('n\'a pas pu aller au bout', { timeout: 40_000 });
  await expect(page.locator('.etat-titre')).not.toContainText('Tout est à jour');
});
test('Réglages : sans compte ni clé, et la recherche ouvre la rubrique puis la petite fenêtre du réglage', async ({ context, page }) => {
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  await installer(context, new FauxDrive());
  await page.goto('/#/reglages/compte');
  await expect(page.locator('[data-statut]')).toBeVisible();
  await verifierZones(page, 'reglages compte vide');
  await allerA(page, 'cours');
  await verifierZones(page, 'reglages cours vide');
  await allerA(page, 'planning');
  const champ = page.getByLabel('Chercher un réglage');
  await champ.fill('renforts');
  await verifierZones(page, 'reglages recherche');
  await page.locator('.resultats a', { has: page.getByText('Renforts', { exact: true }) }).click(); // la rubrique est déjà celle de l'adresse
  await expect(fen(page, 'regles-j')).toBeVisible();
  await expect(fen(page, 'regles-j').locator('[data-segment="renforts"]')).toHaveAttribute('aria-pressed', 'true');
  await fermerReglage(page);
  await champ.fill('journal');
  await page.locator('.resultats a', { has: page.getByText('Journal d\'erreurs', { exact: true }) }).click();
  await expect(page.locator('[data-rubrique="diagnostic"]')).toBeVisible();
  await expect(fen(page, 'journal')).toBeVisible();
});
// Retouches du 27/12/2026 : tailles et couleurs demandées, et rien de rouge ni de technique dans une liste.
test('interrupteur, croix, étiquette et boutons d\'année : tailles et couleurs exactes', async ({ context, page }) => {
  test.setTimeout(150_000);
  await preparer(context, page);
  await allerA(page, 'cours');
  // Trouvé et mesuré d'un seul coup : la page peut se redessiner entre les deux (un élément remplacé n'a plus de style).
  const style = (s: string, pseudo: string | null, ...noms: string[]) => page.evaluate(([sel, ps, l]) => {
    const e = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length > 0);
    if (!e) return ['introuvable'];
    const c = ps ? getComputedStyle(e, ps) : getComputedStyle(e);
    return l.map((n) => c.getPropertyValue(n));
  }, [s, pseudo, noms] as const);
  await expect(page.locator('[data-ouvre="fiches-rangees"] .etiquette-avis')).toHaveText('1 à vérifier');
  expect(await style('.etiquette-avis', null, 'background-color', 'color', 'font-size', 'font-weight', 'border-top-left-radius', 'padding-top', 'padding-left')).toEqual(['rgb(55, 50, 57)', 'rgb(239, 220, 192)', '13px', '600', '8px', '4px', '9px']);
  await ouvrirReglage(page, 'fiches-rangees');
  await expect(fen(page, 'fiches-rangees').locator('[data-a-verifier] .etiquette-avis')).toHaveText('pages à vérifier');
  expect(await fen(page, 'fiches-rangees').locator('.fen-liste').allTextContents()).not.toContainEqual(expect.stringContaining('.pdf'));
  await expect(fen(page, 'fiches-rangees').locator('.alerte-texte')).toHaveCount(0);
  const croix = (await page.locator('.fen:visible [data-fermer-fenetre]').boundingBox())!;
  expect([croix.width, croix.height]).toEqual([44, 44]);
  await ouvrirReglage(page, 'import-precedente');
  const trois = '.fen[data-fenetre="import-precedente"] .bouton-choix';
  expect(await style(`${trois}[aria-pressed="true"]`, null, 'height', 'background-color', 'border-top-color', 'color', 'font-size', 'border-top-left-radius')).toEqual(['44px', 'rgb(28, 49, 72)', 'rgb(143, 220, 255)', 'rgb(196, 237, 255)', '14px', '12px']);
  await page.locator(trois).first().click();
  await expect(page.locator(trois).first()).toHaveAttribute('aria-pressed', 'false');
  expect(await style(`${trois}[aria-pressed="false"]`, null, 'background-color', 'border-top-color', 'color')).toEqual(['rgba(0, 0, 0, 0)', 'rgb(51, 68, 106)', 'rgb(151, 162, 189)']);
  expect(await style(`${trois}:disabled`, null, 'opacity')).toEqual(['0.5']);
  await allerA(page, 'diagnostic');
  await ouvrirReglage(page, 'copie-stable'); // dans un panneau : la croix reste sans fond
  expect(await style('.fen[data-fenetre="copie-stable"] [data-fermer-fenetre]', null, 'background-color', 'border-top-color', 'color')).toEqual(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', 'rgb(169, 179, 204)']);
  await fermerReglage(page);
  await allerA(page, 'fonctions');
  const sw = page.locator('.interrupteur').first(), b = (await sw.boundingBox())!;
  expect([b.width, b.height]).toEqual([44, 44]);
  expect(await style('.interrupteur', '::before', 'height', 'width', 'border-top-left-radius')).toEqual(['26px', '44px', '13px']);
  expect(await style('.interrupteur', '::after', 'height', 'width', 'left')).toEqual(['20px', '20px', '3px']);
});
