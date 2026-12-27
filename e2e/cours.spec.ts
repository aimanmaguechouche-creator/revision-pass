import { expect, test, type Page } from '@playwright/test';
import { calme } from '../tests/aides/calme';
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
  await expect(chapitres.filter({ hasText: 'Fiche 3' }).locator('[data-sommaire]')).toHaveText('Partie 1 : p. 2 à 6 · Partie 2 : p. 7 à 10', { timeout: 30_000 });
  await expect(chapitres).toHaveCount(2);
  await expect(page.locator('[data-attente]')).toHaveCount(0);

  // La page Diagnostic lit un fichier choisi et montre le type de chaque page.
  await page.goto('/#/reglages/diagnostic');
  await page.getByLabel('Fichier à lire').selectOption({ label: 'FC actu 1 - Chapitre fictif.pdf' });
  await page.getByRole('button', { name: 'Lire le fichier' }).click();
  await expect(page.locator('[data-diagnostic]')).toContainText('Lecture : par le texte (sans Gemini). 9 pages.');
  await expect(page.getByRole('button', { name: 'Tester la copie d\'archive', exact: true })).toBeVisible();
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

// Audit du 22/12/2026, n° 13 : pendant une vérification, la rubrique est redessinée à chaque fiche lue, jamais sous mon doigt ni sous ma saisie.
test('« Mes cours et le Drive » pendant une vérification : bouton tenu et correction commencée ne sont pas perdus', async ({ page }) => {
  const drive = new FauxDrive();
  const { bca, pdfDe } = coursFictifs(drive);
  await simuler(page, drive, []);
  let lent = 0;
  await page.route('https://www.googleapis.com/**alt=media**', async (r) => { if (lent) await new Promise((ok) => setTimeout(ok, lent)); await r.fallback(); });
  await page.goto('/#/reglages/compte');
  await page.getByLabel('Identifiant client Google').fill(CLIENT);
  await page.getByLabel('Identifiant client Google').blur();
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  pdfDe('FC actu 5 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(5, 5, '1sur2')));
  pdfDe('FC actu 6 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(6, 5, '1sur2')));
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${RACINE}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(4);
  const verif = page.locator('[data-etat-verif]');
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(verif).toContainText('Dernière vérification', { timeout: 60_000 });
  const ligne = (n: number) => page.locator('[data-attente="a-confirmer"]').filter({ hasText: `FC actu ${n} partie 2` });
  await expect(page.locator('[data-attente="a-confirmer"]')).toHaveCount(2);

  // Quatre fiches de plus, lues lentement.
  for (const n of [7, 8, 9, 10]) pdfDe(`FC actu ${n} - Chapitre fictif.pdf`, bca, pdf(fichier(n, 3)));
  lent = 1200;
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(verif).toContainText('Lecture des fiches : 1 sur 4', { timeout: 20_000 });
  // 1. Je commence une correction, puis je range le clavier.
  await ligne(5).getByText('Corriger', { exact: true }).click();
  await ligne(5).getByLabel('n° de fiche').fill('15');
  await ligne(5).getByLabel('n° de fiche').blur();
  // 2. Je tiens « Confirmer » de l'autre pendant qu'une fiche finit d'être lue.
  const b = ligne(6).getByRole('button', { name: 'Confirmer' });
  await b.scrollIntoViewIfNeeded();
  const bt = (await b.boundingBox())!;
  const tenu = (await b.elementHandle())!;
  await page.mouse.move(bt.x + bt.width / 2, bt.y + bt.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2000);
  expect(await tenu.evaluate((e) => e.isConnected)).toBe(true);
  await page.mouse.up();
  await expect(ligne(6)).toHaveCount(0);
  // 3. La vérification avance à l'écran et se termine ; ma correction commencée est toujours là, et s'enregistre.
  await expect(verif).toContainText('Dernière vérification', { timeout: 60_000 });
  await expect(ligne(5).getByLabel('n° de fiche')).toBeVisible();
  await expect(ligne(5).getByLabel('n° de fiche')).toHaveValue('15');
  await ligne(5).getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(page.locator('[data-chapitre="bca:15"]')).toBeAttached();
  await expect(page.locator('[data-chapitre="bca:6"]')).toBeAttached();
  await expect(page.locator('[data-chapitre="bca:10"]')).toBeAttached();
});

// Relecture du lot : l'affichage attend la fin de ma saisie, donc il peut dater d'avant la lecture d'une nouvelle version.
test('fiche relue pendant que j\'écris ailleurs : « Confirmer » ne remet pas l\'ancienne version', async ({ page }) => {
  const drive = new FauxDrive();
  const { bca, pdfDe } = coursFictifs(drive);
  await simuler(page, drive, []);
  await page.goto('/#/reglages/compte');
  await page.getByLabel('Identifiant client Google').fill(CLIENT);
  await page.getByLabel('Identifiant client Google').blur();
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  pdfDe('FC actu 5 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(5, 5, '1sur2')));
  const six = pdfDe('FC actu 6 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(6, 5, '1sur2')));
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${RACINE}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(4);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  const ligne = (n: number) => page.locator('[data-attente="a-confirmer"]').filter({ hasText: `FC actu ${n} partie 2` });
  await expect(ligne(6)).toContainText('fiche 6', { timeout: 60_000 });
  // Nouvelle version du fichier 6, lue pendant que j'écris dans la correction du fichier 5.
  drive.fichiers.delete(six.id);
  const neuf = pdf(fichier(16, 5, '1sur2'));
  drive.ajouter({ ...six, contenu: neuf, modifiedTime: '2027-02-02T10:00:00Z' });
  await ligne(5).getByText('Corriger', { exact: true }).click();
  let lus = 0;
  await page.route('https://www.googleapis.com/**alt=media**', async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.fallback(); lus++; });
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await ligne(5).getByLabel('n° de fiche').click();
  await expect.poll(() => lus, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(3000);
  await expect(ligne(6)).toContainText('· fiche 6 '); // l'affichage attend
  await ligne(6).getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByText('vient d\'être relu')).toBeVisible();
  await expect(ligne(6)).toContainText('· fiche 16 ');
  await ligne(6).getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('[data-chapitre="bca:16"]')).toBeAttached();
  await expect(page.locator('[data-chapitre="bca:6"]')).toHaveCount(0);
});

// Test iPad du 24/12/2026, dossier de biostatistique 2024-2025 : première page que Gemini ne lit pas, parties annoncées, partie unique.
test('première page illisible : deux modèles, proposition tirée du nom, « Réessayer », « Corriger » avec le titre, seule partie', async ({ page }, info) => {
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  const dossier = (nom: string, parent?: string, id?: string) => drive.ajouter({ ...(id ? { id } : {}), name: nom, mimeType: DOSSIER, ...(parent ? { parents: [parent] } : {}) }).id;
  const biostat = dossier('Biostatistiques', dossier('S2', dossier('Supmed', dossier('PREPA 2024-2025'))), RACINE);
  const cours = dossier('Cours', biostat);
  const pages = (nb: number, ...l: string[]) => fichier(3, nb).map((x, i) => (i ? x : { ...x, lignes: [...x.lignes.map((t) => t.replace('2026-2027', '2024-2025')), ...l] }));
  const ajouter = (nom: string, contenu: Uint8Array) => drive.ajouter({ name: nom, mimeType: 'application/pdf', parents: [cours], contenu });
  ajouter('FC actualisée - N°3 - Partie 2 sur 2 - Chapitre Lois fictives.pdf', pdf(pages(8, 'Partie 1 : jusqu\'à la page 4 incluse', 'Partie 2 : de la page 5 jusqu\'à la fin')));
  ajouter('FC actualisée - N°7 - Partie 1 - Chapitre Titre fictif.pdf', creerPdf(pages(12).map((x, i) => ({ lignes: i ? x.lignes : [], image: !i }))));
  await simuler(page, drive, erreurs);
  const appels: string[] = [];
  let quota = false; // après une première réponse inutilisable, plus aucun modèle libre
  await page.route('https://generativelanguage.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const json = (o: unknown) => r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(o) });
    const modele = /models\/([^:]+):/.exec(req.url())?.[1];
    if (!modele) return json({ models: [['gemini-helium', 'Gemini Helium'], ['gemini-4-hydrogen', 'Gemini 4 Hydrogen'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite']].map(([id, displayName]) => ({ name: `models/${id}`, displayName, supportedGenerationMethods: ['generateContent'] })) });
    appels.push(modele);
    if (quota && appels.length > 5) return r.fulfill({ status: 429, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }) });
    return json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"couverture": "peut-être"}' }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } });
  });
  await page.goto('/#/reglages/compte');
  await page.getByLabel('Identifiant client Google').fill(CLIENT);
  await page.getByLabel('Identifiant client Google').blur();
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await calme(page); // même adresse : la page est rechargée, ce qui couperait la copie de sécurité en cours
  await page.goto('/#/reglages/compte');
  await page.getByLabel('Clé Gemini', { exact: true }).fill('AIza' + 'x'.repeat(35));
  await page.getByRole('button', { name: 'Enregistrer la clé' }).first().click();
  await expect(page.locator('[data-modele]').first()).toBeVisible();
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${RACINE}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(2);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Dernière vérification', { timeout: 60_000 });

  // Partie 2 sur 2, parties annoncées par « jusqu'à » : rangée sans question, chaque page une seule fois.
  await expect(page.locator('[data-chapitre="biostat:202403"] [data-sommaire]')).toHaveText('Partie 1 : p. 2 à 5 · Partie 2 : p. 6 à 9');
  // L'autre : deux modèles différents, puis une proposition à confirmer.
  expect(appels).toHaveLength(2);
  expect(new Set(appels).size).toBe(2);
  const attente = page.locator('[data-attente]');
  await expect(attente).toHaveCount(1);
  await expect(attente).toContainText('À confirmer : première page illisible par Gemini');
  await expect(attente).toContainText('fiche 7 · partie 1 · 2024-2025 — Titre fictif');
  await expect(page.locator('[data-chapitre="biostat:202407"]')).toHaveCount(0);
  for (const b of ['Confirmer', 'Réessayer', 'Ignorer ce fichier']) await expect(attente.getByRole('button', { name: b, exact: true })).toBeVisible();
  await attente.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByText('n\'est toujours pas lu')).toBeVisible({ timeout: 30_000 });
  expect(appels).toHaveLength(4);

  await attente.getByText('Corriger', { exact: true }).click();
  await expect(attente.getByLabel('n° de fiche')).toHaveValue('7');
  await expect(attente.getByLabel('titre')).toHaveValue('Titre fictif');
  await expect(attente.getByLabel('partie', { exact: true })).toHaveValue('1');
  await expect(attente.getByLabel('édition (2026-2027)')).toHaveValue('2024-2025');
  await attente.getByLabel('titre').fill('Mon titre fictif');
  await attente.getByLabel('C\'est la seule partie (ou la dernière)').check();
  await attente.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('corriger.png') });
  await attente.getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(attente).toHaveCount(0);
  const rangee = page.locator('[data-chapitre="biostat:202407"]');
  await expect(rangee).toContainText('Mon titre fictif');
  await expect(rangee).not.toContainText('incomplète');

  // Retenu après une réouverture, et modifiable depuis la fiche rangée. 
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 30_000 });
  await calme(page);
  await page.reload();
  await page.getByText('Fiches rangées sans rien à vérifier (2)').click();
  await rangee.getByText('Corriger', { exact: true }).click();
  const box = rangee.getByLabel('C\'est la seule partie (ou la dernière)');
  await expect(box).toBeChecked();
  await rangee.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('rangee.png') });
  await box.uncheck();
  await expect(page.getByText('n\'est peut-être pas la dernière')).toBeVisible();
  expect(appels).toHaveLength(4);

  // Autre fichier, mais plus aucun autre modèle libre : il attend, sans rappeler le premier modèle, et je peux déjà confirmer la proposition.
  quota = true;
  ajouter('FC actualisée - N°9 - Chapitre Autre titre fictif.pdf', creerPdf(pages(6).map((x, i) => ({ lignes: i ? x.lignes : [], image: !i }))));
  for (let k = 0; k < 2; k++) {
    await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled({ timeout: 30_000 });
    await expect(attente).toContainText('En attente de Gemini');
    await expect(attente).toContainText('fiche 9 · 2024-2025 — Autre titre fictif');
  }
  expect(appels.slice(5)).not.toContain(appels[4]);
  await expect(attente.getByRole('button', { name: 'Ignorer ce fichier' })).toBeVisible();
  await expect(attente.getByText('Corriger', { exact: true })).toBeVisible();
  await attente.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await expect(attente).toHaveCount(0);
  await expect(page.locator('[data-chapitre="biostat:202409"]')).toContainText('Autre titre fictif');
  expect(erreurs.filter((e) => !/favicon|status of 429/.test(e))).toEqual([]);
});
