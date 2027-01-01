import { expect, test, type Page } from '@playwright/test';
import type { ImageAnnale, PageAnnale } from '../src/domain/annales';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { cinq, couverture, ENONCE, page as feuille, vraiFaux, yDeLigne } from '../tests/aides/pagesAnnales';
import { creerPdf } from '../tests/aides/pdf';
import { fichier } from '../tests/aides/fiches';
import { mettreClient, suivreDossier } from '../tests/aides/reglages';
import { verifierZones } from '../tests/aides/zones';

// Étape 6 : lire les annales et les montrer (écran provisoire), dans le vrai navigateur. Version de test : rien n'est lu avant que j'ouvre un chapitre.
// Google et le Drive sont simulés ; annales inventées ; aucun appel à Gemini n'est permis.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const DOSSIER = 'application/vnd.google-apps.folder', RACINE = '1AbCdEfGhIjKlMnOpQrStUv';
const FAUX_GIS = 'window.google = { accounts: { oauth2: { initTokenClient(cfg) { return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: \'tok\', expires_in: 3600 }), 0); } }; } } } };';
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const PIEGE = '<img src=x onerror="window.__xss=1">';
const pdf = (pages: PageAnnale[]): Uint8Array => creerPdf(pages.map((annale) => ({ lignes: [], annale })));
const ARBRE: ImageAnnale = { px: '8x8', x0: 200, x1: 320, y0: yDeLigne(8), y1: yDeLigne(3) };
const grille = (...l: [string, string][]): PageAnnale => feuille([['TABLEAU DE REPONSES', 220], null, ...l.flatMap(([an, r]) => [[an, 260] as [string, number], [r, 260] as [string, number]])]);

function annalesFictives(drive: FauxDrive) {
  drive.ajouter({ id: RACINE, name: 'PREPA 2026-2027', mimeType: DOSSIER });
  const dossier = (nom: string, parent: string) => drive.ajouter({ name: nom, mimeType: DOSSIER, parents: [parent] }).id;
  const poser = (parent: string, name: string, contenu: Uint8Array) => drive.ajouter({ name, mimeType: 'application/pdf', parents: [parent], contenu });
  const s2 = dossier('S2', dossier('Supmed', RACINE));
  const bca = dossier('Biologie cellulaire approfondie', s2), accB = dossier('ACC', bca);
  poser(dossier('Cours', bca), 'FC actu 3 - Chapitre fictif.pdf', creerPdf(fichier(3, 3).map((p) => ({ lignes: p.lignes, image: p.images > 1 }))));
  poser(accB, 'ACC Chapitre fictif sujet.pdf', pdf([couverture('Chapitre fictif', 'SUJET'),
    feuille(['2025', `4. ${ENONCE}`, null, null, null, null, null, null, null, ...cinq('un arbre')], { images: [ARBRE] }),
    feuille(['2024', `7. Selon ${PIEGE}, ${ENONCE}`, ...cinq('un texte')]), feuille(['2019', `1. ${ENONCE}`, ...cinq('trop vieux')])]));
  poser(accB, 'ACC Chapitre fictif corrigé.pdf', pdf([couverture('Chapitre fictif', 'CORRIGE'), grille(['2025', 'Q4 : AC'], ['2024', 'Q7 : B'], ['2019', 'Q1 : A']), feuille(['2025', 'Question 4.', ...vraiFaux('AC'), '2024', 'Question 7.', ...vraiFaux('BD')])]));
  const stat = dossier('ACC', dossier('Biostatistiques', s2));
  poser(stat, 'ACC Loi inventee sujet.pdf', pdf([couverture('Loi inventée', 'SUJET', 'Biostatistique'), feuille(['2012', `2. ${ENONCE}`, ...cinq('une loi'), null, `3. ${ENONCE}`, ...['1', '2', '3', '4', '5'].map((n) => `${n}. Complément ${n} inventé`)])]));
  poser(stat, 'ACC Loi inventee corrigé.pdf', pdf([couverture('Loi inventée', 'CORRIGE', 'Biostatistique'), grille(['2012', 'Q2 : E'], ['2012', 'Q3 : B'])]));
}
async function preparer(page: Page): Promise<{ erreurs: string[]; lus: string[]; drive: FauxDrive }> {
  const drive = new FauxDrive(), erreurs: string[] = [], lus: string[] = [];
  annalesFictives(drive);
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  await page.route('https://generativelanguage.googleapis.com/**', (r) => { erreurs.push('appel à Gemini'); return r.abort(); });
  await page.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const id = /files\/([^/?]+)\?.*alt=media/.exec(req.url())?.[1], nom = id && drive.fichiers.get(id)?.name;
    if (nom?.startsWith('ACC')) lus.push(nom);
    const rep = await drive.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ? new Uint8Array(req.postDataBuffer()!) : undefined });
    await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...CORS }, body: Buffer.from(await rep.arrayBuffer()) });
  });
  await page.goto('/#/reglages/compte');
  await mettreClient(page, '123456789-testtesttest.apps.googleusercontent.com');
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.locator('.panneau-sauvegarde').getByRole('button', { name: 'Fermer' }).click();
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(5);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 60_000 });
  return { erreurs, lus, drive };
}
const aller = (page: Page, ancre: string): Promise<void> => page.evaluate((a) => { location.hash = a; }, ancre);
// L'image affichée : taille, et part des pixels presque blancs (le filigrane gris en laisserait très peu), sombres (le texte) et vides (rien de dessiné).
const mesurer = (page: Page, sel: string) => page.locator(sel).first().evaluate(async (x) => {
  const i = x as HTMLImageElement, c = document.createElement('canvas');
  await i.decode(); // « visible » veut dire chargée, pas encore décodée
  c.width = i.naturalWidth; c.height = i.naturalHeight;
  const ctx = c.getContext('2d')!; ctx.drawImage(i, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data, n = d.length / 4; let blancs = 0, sombres = 0, vides = 0;
  for (let k = 0; k < d.length; k += 4) { if (d[k + 3]! < 10) vides++; else if (d[k]! > 245) blancs++; else if (d[k]! < 90) sombres++; }
  return { large: c.width, blancs: blancs / n, sombres: sombres / n, vides: vides / n };
});
const verifierImage = async (page: Page, sel: string): Promise<void> => {
  const m = await mesurer(page, sel);
  expect(m.blancs, JSON.stringify(m)).toBeGreaterThan(0.6);
  expect(m.sombres, JSON.stringify(m)).toBeGreaterThan(0.002); // le texte est bien là
};

test('annales : rien n’est lu avant que j’ouvre, puis questions, réponses, figure, signalement, et rien n’est relu après', async ({ page }) => {
  const { erreurs, lus } = await preparer(page);
  await page.locator('[data-nav="qcm"]').click();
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
  await aller(page, '#/qcm/bca/3');
  await expect(page.locator('[data-annee]')).toHaveCount(2);
  expect(lus).toHaveLength(2);
  expect(erreurs).toEqual([]);
});

test('biostatistique : depuis 2011, question en image ; chapitre sans fiche : je réponds', async ({ page }) => {
  const { erreurs } = await preparer(page);
  await aller(page, '#/qcm');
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
