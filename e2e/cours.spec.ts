import { expect, test, type Page } from '@playwright/test';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { creerPdf } from '../tests/aides/pdf';
import { fichier } from '../tests/aides/fiches';

// Étape 4 : « Actualiser » lit le Drive suivi, ouvre les PDF avec pdf.js dans le vrai navigateur (worker, polices, règles de
// sécurité de la page) et range les fiches. Version de test (port 4174). Google et le Drive sont simulés ; PDF fictifs.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const CLIENT = '123456789-testtesttest.apps.googleusercontent.com';
const DOSSIER = 'application/vnd.google-apps.folder';
const RACINE = '1AbCdEfGhIjKlMnOpQrStUv';
const FAUX_GIS = `
window.google = { accounts: { oauth2: { initTokenClient(cfg) {
  return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 0); } };
} } } };`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

const pdf = (pages: { lignes: string[]; images: number }[], filigrane = false) => creerPdf(pages.map((p) => ({ lignes: p.lignes, image: filigrane || p.images > 1 })));
function coursFictifs(drive: FauxDrive) {
  drive.ajouter({ id: RACINE, name: 'PREPA 2026-2027', mimeType: DOSSIER });
  const dossier = (nom: string, parent: string) => drive.ajouter({ name: nom, mimeType: DOSSIER, parents: [parent] }).id;
  const s2 = dossier('S2', dossier('Supmed', RACINE));
  const bca = dossier('Cours', dossier('Biologie cellulaire approfondie', s2));
  const tete = dossier('Cours', dossier('Tête et cou', dossier('Anatomie par module', s2)));
  const pdfDe = (nom: string, parent: string, octets: Uint8Array) => drive.ajouter({ name: nom, mimeType: 'application/pdf', parents: [parent], contenu: octets });
  pdfDe('FC actu 3 - Chapitre fictif 1sur2.pdf', bca, pdf(fichier(3, 5, '1sur2')));
  pdfDe('FC actu 1 - Chapitre fictif.pdf', tete, pdf(fichier(1, 8), true)); // filigrane en image sur chaque page
  return { bca, pdfDe };
}

async function simuler(page: Page, drive: FauxDrive, erreurs: string[]): Promise<void> {
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const rep = await drive.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ? new Uint8Array(req.postDataBuffer()!) : undefined });
    await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...CORS }, body: Buffer.from(await rep.arrayBuffer()) });
  });
}

test('« Actualiser » : fiches lues par pdf.js et rangées ; la partie 2 ne compte que ses pages nouvelles ; filigrane = tapée', async ({ page }) => {
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  const { bca, pdfDe } = coursFictifs(drive);
  await simuler(page, drive, erreurs);

  await page.goto('/#/reglages/compte');
  await page.getByLabel('Identifiant client Google').fill(CLIENT);
  await page.getByLabel('Identifiant client Google').blur();
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });

  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${RACINE}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(2);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Dernière vérification', { timeout: 30_000 });

  const chapitres = page.locator('[data-chapitre]');
  await expect(chapitres).toHaveCount(2);
  // Rien à vérifier : les fiches sont dans la partie repliée, qui s'ouvre d'un toucher.
  await expect(page.locator('[data-a-verifier]')).toHaveCount(0);
  await expect(chapitres.first()).toBeHidden();
  await page.getByText('Fiches rangées sans rien à vérifier (2)').click();
  await expect(chapitres.first()).toBeVisible();
  await expect(chapitres.filter({ hasText: 'Fiche 3' })).toContainText('Biologie cellulaire');
  await expect(chapitres.filter({ hasText: 'Fiche 1' })).toContainText('lu par le texte'); // Tête et cou : tapée malgré le filigrane
  await expect(page.locator('[data-dossier-matiere]')).toHaveCount(2);

  // Partie 2 : un seul document, la partie 2 n'apporte que ses 4 pages nouvelles.
  pdfDe('FC actu 3 - Chapitre fictif 2sur2.pdf', bca, pdf(fichier(3, 9, '2sur2')));
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(chapitres.filter({ hasText: 'Fiche 3' }).locator('[data-sommaire]')).toHaveText('Partie 1 : p. 2-6 · Partie 2 : p. 7-10', { timeout: 30_000 });
  await expect(chapitres).toHaveCount(2);
  await expect(page.locator('[data-attente]')).toHaveCount(0);

  // La page Diagnostic lit un fichier choisi et montre le type de chaque page.
  await page.goto('/#/reglages/diagnostic');
  await page.getByLabel('Fichier à lire').selectOption({ label: 'FC actu 1 - Chapitre fictif.pdf' });
  await page.getByRole('button', { name: 'Lire le fichier' }).click();
  await expect(page.locator('[data-diagnostic]')).toContainText('Lecture : par le texte (sans Gemini). 9 pages.');
  await expect(page.getByRole('button', { name: 'Tester la copie d\'archive' })).toBeVisible();
  expect(erreurs.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test('un nom de fichier piégé et un titre de fiche piégé s\'affichent comme du texte', async ({ page }) => {
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  const { bca, pdfDe } = coursFictifs(drive);
  const piege = '<img src=x onerror="window.__xss=1">';
  pdfDe(`FC actu 5 - ${piege}.pdf`, bca, pdf(fichier(5, 3).map((p, i) => (i === 0 ? { ...p, lignes: p.lignes.map((l) => l.replace('Chapitre', `${piege} Chapitre`)) } : p))));
  await simuler(page, drive, erreurs);
  await page.goto('/#/reglages/compte');
  await page.getByLabel('Identifiant client Google').fill(CLIENT);
  await page.getByLabel('Identifiant client Google').blur();
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${RACINE}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(3);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Dernière vérification', { timeout: 30_000 });
  await expect(page.locator('[data-chapitre]')).toHaveCount(3);
  expect(await page.locator('.bloc-cours img').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});
