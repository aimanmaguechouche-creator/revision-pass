import { expect, test, type Page } from '@playwright/test';
import { calme } from '../tests/aides/calme';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { creerPdf } from '../tests/aides/pdf';
import { fichier } from '../tests/aides/fiches';
import { fichesDe, ouvrirDetail, fermerReglage, mettreCle, mettreClient, ouvrirReglage, suivreDossier } from '../tests/aides/reglages';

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
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });

  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(2);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 30_000 });

  // Rien à vérifier : une case par matière, avec le nombre de ses chapitres ; la toucher les montre.
  const chapitres = page.locator('[data-chapitre]');
  await expect(page.locator('[data-ouvre="fiches-rangees"]')).toContainText('2 chapitres');
  await ouvrirReglage(page, 'fiches-rangees');
  await expect(page.locator('[data-a-verifier]')).toHaveCount(0);
  await expect(page.locator('[data-fiches-matiere]')).toHaveCount(2);
  await expect(page.locator('[data-fiches-matiere="bca"]')).toContainText('1 chapitre');
  await fichesDe(page, 'bca');
  await expect(chapitres).toHaveCount(1);
  await expect(chapitres).toContainText('3. Chapitre fictif');
  await expect(chapitres).toContainText('2026-2027');
  await fichesDe(page, 'anat-tete');
  await chapitres.click();
  await page.locator('.fen:visible summary').click();
  await expect(page.locator('.fen:visible [data-technique]')).toContainText('lu par le texte'); // Tête et cou : tapée malgré le filigrane
  await expect(page.locator('.fen:visible [data-technique]')).toContainText('FC actu 1 - Chapitre fictif.pdf');
  await ouvrirReglage(page, 'dossier');
  await expect(page.locator('[data-dossier-matiere]')).toHaveCount(2);
  await fermerReglage(page);

  // Partie 2 : un seul document, la partie 2 n'apporte que ses 4 pages nouvelles.
  pdfDe('FC actu 3 - Chapitre fictif 2sur2.pdf', bca, pdf(fichier(3, 9, '2sur2')));
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await fichesDe(page, 'bca', 3);
  await expect(page.locator('[data-sommaire] > div')).toHaveText(['Partie 1p. 2 à 6', 'Partie 2p. 7 à 10'], { timeout: 30_000 });
  await expect(page.locator('[data-ouvre="fiches-rangees"]')).toContainText('2 chapitres');
  await expect(page.locator('[data-attente]')).toHaveCount(0);

  // La page Diagnostic lit un fichier choisi et montre le type de chaque page.
  await page.goto('/#/reglages/diagnostic');
  await ouvrirReglage(page, 'diagnostic-lecture');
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
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(3);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 30_000 });
  await expect(page.locator('[data-ouvre="fiches-rangees"]')).toContainText('3 chapitres');
  await ouvrirReglage(page, 'fiches-rangees');
  for (const m of await page.locator('[data-fiches-matiere]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.fichesMatiere!))) {
    await fichesDe(page, m);
    for (let k = 0; k < await page.locator('button[data-chapitre]').count(); k++) { await page.locator('button[data-chapitre]').nth(k).click(); expect(await page.locator('.reglages-contenu img').count()).toBe(0); await page.locator('.fen:visible [data-retour-fenetre]').click(); }
  }
  expect(await page.locator('.reglages-contenu img').count()).toBe(0);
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
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  pdfDe('FC actu 5 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(5, 5, '1sur2')));
  pdfDe('FC actu 6 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(6, 5, '1sur2')));
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(4);
  const verif = page.locator('[data-etat-verif]');
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(verif).toContainText('Vérifié', { timeout: 60_000 });
  const ligne = (n: number) => page.locator('[data-attente="a-confirmer"]').filter({ hasText: `${n}. Chapitre fictif` });
  await expect(page.locator('[data-attente="a-confirmer"]')).toHaveCount(2);

  // Quatre fiches de plus, lues lentement.
  for (const n of [7, 8, 9, 10]) pdfDe(`FC actu ${n} - Chapitre fictif.pdf`, bca, pdf(fichier(n, 3)));
  lent = 1200;
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(verif).toContainText('Lecture des fiches : 1 sur 4', { timeout: 20_000 });
  // 1. Je commence une correction, puis je reviens à la liste.
  await ouvrirReglage(page, 'fichiers-a-confirmer');
  const ouverte = page.locator('.fen:visible div[data-attente]');
  await ligne(5).click();
  await ouverte.getByText('Corriger', { exact: true }).click();
  await ouverte.getByLabel('n° de fiche').fill('15');
  await ouverte.getByLabel('n° de fiche').blur();
  await page.locator('.fen:visible [data-retour-fenetre]').click(); // le détail de cette fiche
  await page.locator('.fen:visible [data-retour-fenetre]').click(); // la liste
  // 2. Je tiens « Confirmer » de l'autre pendant qu'une fiche finit d'être lue.
  await ligne(6).click();
  const b = ouverte.getByRole('button', { name: 'Confirmer' });
  await b.scrollIntoViewIfNeeded();
  const bt = (await b.boundingBox())!;
  const tenu = (await b.elementHandle())!;
  await page.mouse.move(bt.x + bt.width / 2, bt.y + bt.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2000);
  expect(await tenu.evaluate((e) => e.isConnected)).toBe(true);
  await page.mouse.up();
  await expect(ligne(6)).toHaveCount(0);
  await ligne(5).click();
  await ouverte.getByText('Corriger', { exact: true }).click();
  // 3. La vérification avance à l'écran et se termine ; ma correction commencée est toujours là, et s'enregistre.
  await expect(verif).toContainText('Vérifié', { timeout: 60_000 });
  await expect(ouverte.getByLabel('n° de fiche')).toBeVisible();
  await expect(ouverte.getByLabel('n° de fiche')).toHaveValue('15');
  await ouverte.getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(ligne(5)).toHaveCount(0);
  await fichesDe(page, 'bca');
  for (const n of [15, 6, 10]) await expect(page.locator(`[data-chapitre="bca:${n}"]`)).toBeVisible();
});

// Une vérification lente, après un premier rangement : la rubrique se redessine à chaque fiche lue. `dessins` : combien de fois depuis le début.
async function verificationLente(page: Page, fiches: number, attente: number): Promise<{ dessins: () => Promise<number> }> {
  const drive = new FauxDrive();
  const { bca, pdfDe } = coursFictifs(drive);
  await simuler(page, drive, []);
  let lent = 0;
  await page.route('https://www.googleapis.com/**alt=media**', async (r) => { if (lent) await new Promise((ok) => setTimeout(ok, lent)); await r.fallback(); });
  await page.goto('/#/reglages/compte');
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.locator('[data-nuage]').click(); // refermé : il recouvrirait des cases
  for (const n of [5, 6]) pdfDe(`FC actu ${n} partie 2 - Chapitre fictif.pdf`, bca, pdf(fichier(n, 5, '1sur2')));
  const parti = pdfDe('FC actu 20 - Chapitre fictif.pdf', bca, pdf(fichier(20, 3)));
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(5);
  const actualiser = page.getByRole('button', { name: 'Actualiser', exact: true }), verif = page.locator('[data-etat-verif]');
  await actualiser.click();
  await expect(verif).toContainText('Vérifié', { timeout: 60_000 });
  drive.fichiers.delete(parti.id); // « Fichiers disparus »
  for (let n = 30; n < 30 + fiches; n++) pdfDe(`FC actu ${n} - Chapitre fictif.pdf`, bca, pdf(fichier(n, 3)));
  lent = attente;
  await page.evaluate(() => { const w = window as unknown as { __dessins: number }; w.__dessins = 0; new MutationObserver(() => { w.__dessins++; }).observe(document.querySelector('[data-bloc="cours"]')!, { childList: true }); });
  await actualiser.click();
  await expect(verif).toContainText(`Lecture des fiches : 1 sur ${fiches}`, { timeout: 20_000 });
  return { dessins: () => page.evaluate(() => (window as unknown as { __dessins: number }).__dessins) };
}

// Sur l'iPad, le « clic » est envoyé à part, un peu après le doigt levé, et plus tard encore si la page travaille : un dessin qui attendait ne doit pas passer entre les deux.
test('vérification du Drive : un appui dont le « clic » arrive après le doigt levé n\'est pas perdu', async ({ page }) => {
  await verificationLente(page, 4, 900);
  await ouvrirReglage(page, 'fichiers-a-confirmer');
  const ligne = page.locator('[data-attente="a-confirmer"]').filter({ hasText: '6. Chapitre fictif' });
  await ligne.click();
  const recu = await page.evaluate(async () => {
    const pause = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
    const b = [...document.querySelectorAll<HTMLButtonElement>('.fen button')].find((x) => x.textContent === 'Confirmer' && x.getClientRects().length)!;
    const doigt = (t: string): boolean => b.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: 'touch', isPrimary: true }));
    doigt('pointerdown');
    await pause(1800); // une fiche au moins finit d'être lue : un dessin attend
    const tenu = b.isConnected;
    doigt('pointerup');
    await pause(250); // l'iPad occupé
    const encore = b.isConnected; // un bouton retiré de la page ne reçoit plus rien
    if (encore) b.click();
    return { tenu, encore };
  });
  expect(recu).toEqual({ tenu: true, encore: true });
  await expect(ligne).toHaveCount(0);
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 60_000 }); // l'affichage reprend
});

test('vérification du Drive : dans la page et dans chaque petite fenêtre, un redessin garde les boutons qui n\'ont pas changé, et le curseur', async ({ page }) => {
  test.setTimeout(120_000);
  const { dessins } = await verificationLente(page, 34, 350);
  const vus: string[] = [], perdus: string[] = [];
  const verifier = async (nom: string): Promise<void> => {
    const zone = nom === 'page' ? '[data-bloc="cours"]' : '.fen';
    await page.evaluate((z) => {
      const l = [...document.querySelectorAll<HTMLElement>(`${z} button, ${z} a[href]`)].filter((b) => b.getClientRects().length && !(z !== '.fen' && b.closest('.fen')));
      Object.assign(window, { __boutons: l.map((b) => ({ b, html: b.outerHTML })) });
      l.at(-1)?.focus();
    }, zone);
    const avant = await dessins();
    await expect.poll(dessins, { timeout: 10_000 }).toBeGreaterThan(avant + 1);
    const r = await page.evaluate((z) => {
      const l = (window as unknown as { __boutons: { b: HTMLElement; html: string }[] }).__boutons;
      const la = new Set([...document.querySelectorAll(`${z} button, ${z} a[href]`)].map((x) => x.outerHTML));
      const perdus = l.filter((x) => !x.b.isConnected && la.has(x.html)).map((x) => x.b.getAttribute('aria-label') ?? x.b.textContent);
      const dernier = l.at(-1)!.b;
      if (dernier.isConnected && document.activeElement !== dernier) perdus.push('curseur');
      return { n: l.length, perdus };
    }, zone);
    expect(r.n, nom).toBeGreaterThan(0);
    vus.push(nom);
    perdus.push(...r.perdus.map((x) => `${nom} : ${x}`));
  };
  const retour = async (): Promise<void> => { await page.locator('.fen:visible [data-retour-fenetre]').click(); };
  await verifier('page');
  await page.locator('[data-dossier]').click();
  await verifier('dossier');
  await page.getByRole('button', { name: 'Ne plus suivre', exact: true }).click();
  await verifier('dossier, question');
  await ouvrirReglage(page, 'ajouter-dossier');
  await verifier('ajouter-dossier');
  await ouvrirReglage(page, 'fichiers-a-confirmer');
  await verifier('fichiers-a-confirmer');
  await page.locator('.fen:visible button[data-attente]').first().click();
  await verifier('fichiers-a-confirmer, détail');
  await page.locator('.fen:visible').getByText('Corriger', { exact: true }).click();
  await verifier('fichiers-a-confirmer, corriger');
  await ouvrirReglage(page, 'fiches-principales');
  await verifier('fiches-principales');
  await ouvrirReglage(page, 'fiches-rangees');
  await verifier('fiches-rangees');
  await page.locator('[data-fiches-matiere="bca"]').click();
  await verifier('fiches-rangees, matière');
  await page.locator('.fen:visible button[data-chapitre]').first().click();
  await verifier('fiches-rangees, détail');
  await retour();
  await ouvrirReglage(page, 'place');
  await verifier('place');
  await ouvrirReglage(page, 'liste-fichiers');
  await verifier('liste-fichiers');
  await page.locator('.fen:visible .fichier').first().click();
  await verifier('liste-fichiers, détail');
  await ouvrirReglage(page, 'fichiers-disparus');
  await verifier('fichiers-disparus');
  await page.locator('.fen:visible [data-disparu]').first().click();
  await verifier('fichiers-disparus, détail');
  await ouvrirReglage(page, 'import-precedente');
  await verifier('import-precedente');
  await page.locator('.fen:visible').getByRole('button', { name: 'Valeurs par défaut' }).click();
  await verifier('import-precedente, question');
  await expect(page.locator('.defaut-question')).toBeVisible();
  expect(perdus).toEqual([]);
  expect(vus).toHaveLength(18);
});

// Juste après l'ouverture, le site relit d'abord la sauvegarde : « Actualiser » touché à ce moment-là attend, puis part tout seul.
test('vérification du Drive : « Actualiser » touché avant que la sauvegarde soit lue part dès qu\'elle l\'est', async ({ page }) => {
  const drive = new FauxDrive();
  coursFictifs(drive);
  await simuler(page, drive, []);
  let lent = 0;
  await page.route('https://www.googleapis.com/**', async (r) => { if (lent) await new Promise((ok) => setTimeout(ok, lent)); await r.fallback(); });
  await page.goto('/#/reglages/compte');
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(2);
  const actualiser = page.getByRole('button', { name: 'Actualiser', exact: true }), verif = page.locator('[data-etat-verif]');
  await actualiser.click();
  await expect(verif).toContainText('Vérifié', { timeout: 60_000 });
  lent = 700;
  await page.reload();
  await actualiser.click();
  await expect(verif).toContainText('partira dès que ta sauvegarde sera lue');
  await expect(page.locator('[data-etat-verif="liste"], [data-etat-verif="fichiers"]')).toHaveCount(1, { timeout: 20_000 }); // elle part vraiment
  lent = 0;
  await expect(verif).toContainText('Vérifié', { timeout: 60_000 });
});

// Relecture du lot : l'affichage attend la fin de mon geste, donc il peut dater d'avant la lecture d'une nouvelle version.
test('fiche relue pendant que je tiens son bouton : « Confirmer » ne remet pas l\'ancienne version', async ({ page }) => {
  const drive = new FauxDrive();
  const { bca, pdfDe } = coursFictifs(drive);
  await simuler(page, drive, []);
  await page.goto('/#/reglages/compte');
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  pdfDe('FC actu 5 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(5, 5, '1sur2')));
  const six = pdfDe('FC actu 6 partie 2 - Chapitre fictif.pdf', bca, pdf(fichier(6, 5, '1sur2')));
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(4);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  const ligne = (n: number) => page.locator('[data-attente="a-confirmer"]').filter({ hasText: `${n}. Chapitre fictif` });
  await expect(ligne(6)).toHaveCount(1, { timeout: 60_000 });
  // Nouvelle version du fichier 6, lue pendant que mon doigt est sur « Confirmer ».
  drive.fichiers.delete(six.id);
  const neuf = pdf(fichier(16, 5, '1sur2'));
  drive.ajouter({ ...six, contenu: neuf, modifiedTime: '2027-02-02T10:00:00Z' });
  let lus = 0;
  await page.route('https://www.googleapis.com/**alt=media**', async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.fallback(); lus++; });
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await ouvrirReglage(page, 'fichiers-a-confirmer');
  const ouverte = page.locator('.fen:visible div[data-attente]'), numero = ouverte.locator('[data-proposition] > div').filter({ hasText: /^Fiche/ });
  await ligne(6).click();
  const b = ouverte.getByRole('button', { name: 'Confirmer' });
  await b.scrollIntoViewIfNeeded();
  const bt = (await b.boundingBox())!;
  await page.mouse.move(bt.x + bt.width / 2, bt.y + bt.height / 2);
  await page.mouse.down();
  await expect.poll(() => lus, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(3000);
  await expect(numero).toHaveText('Fiche6'); // l'affichage attend
  await page.mouse.up();
  await expect(page.getByText('vient d\'être relu')).toBeVisible();
  await expect(numero).toHaveText('Fiche16');
  await ouverte.getByRole('button', { name: 'Confirmer' }).click();
  await expect(ligne(16)).toHaveCount(0);
  await fichesDe(page, 'bca');
  await expect(page.locator('[data-chapitre="bca:16"]')).toBeVisible();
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
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await calme(page); // même adresse : la page est rechargée, ce qui couperait la copie de sécurité en cours
  await page.goto('/#/reglages/compte');
  await mettreCle(page, 'AIza' + 'x'.repeat(35));
  await expect(page.locator('[data-modele]').first()).toBeAttached();
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(2);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 60_000 });

  // Partie 2 sur 2, parties annoncées par « jusqu'à » : rangée sans question, chaque page une seule fois.
  await fichesDe(page, 'biostat', 202403);
  await expect(page.locator('[data-sommaire] > div')).toHaveText(['Partie 1p. 2 à 5', 'Partie 2p. 6 à 9']);
  // L'autre : deux modèles différents, puis une proposition à confirmer.
  expect(appels).toHaveLength(2);
  expect(new Set(appels).size).toBe(2);
  const attente = page.locator('[data-attente]');
  await expect(attente).toHaveCount(1);
  await expect(attente).toContainText('7. Titre fictif');
  await expect(attente).toContainText('à confirmer');
  await fichesDe(page, 'biostat');
  await expect(page.locator('[data-chapitre="biostat:202407"]')).toHaveCount(0);
  await ouvrirDetail(page, 'fichiers-a-confirmer', '[data-attente]');
  await expect(attente.locator('[data-proposition] > div')).toHaveText(['MatièreBiostatistique', 'Fiche7', 'TitreTitre fictif', 'Partie1', 'Année2024-2025']);
  await expect(attente.locator('[data-technique]')).toContainText('première page illisible par Gemini');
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
  await fichesDe(page, 'biostat');
  await expect(rangee).toContainText('Mon titre fictif');
  await rangee.click();
  await expect(rangee).not.toContainText('incomplète');

  // Retenu après une réouverture, et modifiable depuis la fiche rangée. 
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 30_000 });
  await calme(page);
  await page.reload();
  await fichesDe(page, 'biostat', 202407);
  const box = page.locator('.fen:visible').getByLabel('C\'est la seule partie (ou la dernière)');
  await expect(box).toBeChecked();
  await rangee.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('rangee.png') });
  await box.uncheck();
  await expect(page.getByText('n\'est peut-être pas la dernière')).toBeVisible();
  expect(appels).toHaveLength(4);

  // Autre fichier, mais plus aucun autre modèle libre : il attend, sans rappeler le premier modèle, et je peux déjà confirmer la proposition.
  quota = true;
  await fermerReglage(page);
  ajouter('FC actualisée - N°9 - Chapitre Autre titre fictif.pdf', creerPdf(pages(6).map((x, i) => ({ lignes: i ? x.lignes : [], image: !i }))));
  for (let k = 0; k < 2; k++) {
    await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled({ timeout: 30_000 });
    await expect(attente).toContainText('en attente');
    await expect(attente).toContainText('9. Autre titre fictif');
  }
  await ouvrirDetail(page, 'fichiers-a-confirmer', '[data-attente]');
  await expect(attente.locator('[data-proposition]')).toContainText('2024-2025');
  expect(appels.slice(5)).not.toContain(appels[4]);
  await expect(attente.getByRole('button', { name: 'Ignorer ce fichier' })).toBeVisible();
  await expect(attente.getByText('Corriger', { exact: true })).toBeVisible();
  await attente.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await expect(attente).toHaveCount(0);
  await fichesDe(page, 'biostat');
  await expect(page.locator('[data-chapitre="biostat:202409"]')).toContainText('Autre titre fictif');
  expect(erreurs.filter((e) => !/favicon|status of 429/.test(e))).toEqual([]);
});

test('fiches par matière : « FC 4 actu » rangée, fiche mal nommée acceptée en un appui, raison de chaque PDF laissé dehors (31/12/2026)', async ({ page }, info) => {
  test.setTimeout(120_000);
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  const { bca, pdfDe } = coursFictifs(drive);
  const piege = '<img src=x onerror="window.__xss=1">';
  pdfDe('FC 4 actu - Chapitre fictif.pdf', bca, pdf(fichier(4, 4)));
  pdfDe('Cours du mardi.pdf', bca, pdf(fichier(6, 4)));
  pdfDe('Autre cours du mardi.pdf', bca, pdf(fichier(7, 4)));
  pdfDe(`Planning ${piege}.pdf`, bca, pdf(fichier(8, 3).slice(1)));
  await simuler(page, drive, erreurs);
  await page.goto('/#/reglages/compte');
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(6);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 30_000 });

  await expect(page.locator('[data-ouvre="bilan-cours"]')).toContainText('3 PDF non rangés');
  await ouvrirReglage(page, 'bilan-cours');
  await expect(page.locator('[data-bilan]')).toHaveCount(8);
  await expect(page.locator('[data-bilan="bca"]')).toContainText('2 fiches rangées, 3 PDF non rangés');
  await expect(page.locator('[data-bilan="biostat"]')).toContainText('aucune fiche rangée, aucun PDF laissé dehors');
  await page.screenshot({ path: info.outputPath('bilan.png') });
  await page.locator('[data-bilan="bca"]').click();
  await expect(page.locator('[data-dehors]')).toHaveCount(3);
  await expect(page.locator('[data-dehors]').filter({ hasText: 'Planning' })).toContainText('sa première page n\'est pas celle d\'une fiche de cours');
  await expect(page.locator('[data-dehors]').filter({ hasText: 'Planning' })).toContainText(piege); // du texte, jamais du HTML
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  await page.screenshot({ path: info.outputPath('bilan-matiere.png') });

  await ouvrirReglage(page, 'fichiers-a-confirmer');
  await expect(page.locator('[data-attente]')).toHaveCount(2);
  await page.locator('[data-attente]').first().click();
  await expect(page.locator('.fen:visible .a-faire-texte')).toContainText('mais sa première page y ressemble');
  await page.screenshot({ path: info.outputPath('a-confirmer.png') });
  await page.locator('.fen:visible').getByRole('button', { name: 'Confirmer', exact: true }).click();
  await expect(page.locator('[data-attente]')).toHaveCount(1);
  await page.locator('[data-attente]').first().click();
  await page.locator('.fen:visible').getByRole('button', { name: 'Ignorer ce fichier' }).click();
  await expect(page.locator('[data-attente]')).toHaveCount(0);
  await fermerReglage(page);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 30_000 });
  await ouvrirReglage(page, 'bilan-cours');
  await expect(page.locator('[data-bilan="bca"]')).toContainText('3 fiches rangées, 2 PDF non rangés');
  await page.locator('[data-bilan="bca"]').click();
  await expect(page.locator('[data-dehors]').filter({ hasText: 'mardi' })).toContainText('Tu as choisi de l\'ignorer.');
  expect(erreurs.filter((e) => !/favicon/.test(e))).toEqual([]);
});
