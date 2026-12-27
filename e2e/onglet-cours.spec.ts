import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { creerPdf } from '../tests/aides/pdf';
import { fichier } from '../tests/aides/fiches';
import { fermerFenetre } from '../tests/aides/chapitre';

// Étape 5 : onglet Cours (matières, chapitres, lecteur pdf.js, téléchargement, vidéos, fonds de schéma), dans le vrai navigateur
// (WebKit au format iPad). Version de test (port 4174). Google et le Drive sont simulés ; PDF fictifs, aucun contenu de cours.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const CLIENT = '123456789-testtesttest.apps.googleusercontent.com';
const DOSSIER = 'application/vnd.google-apps.folder';
const RACINE = '1AbCdEfGhIjKlMnOpQrStUv';
const FAUX_GIS = `
window.google = { accounts: { oauth2: { initTokenClient(cfg) {
  return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 0); } };
} } } };`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const pdf = (pages: { lignes: string[]; images: number }[]) => creerPdf(pages.map((p) => ({ lignes: p.lignes, image: p.images > 1 })));
const PIEGE = '<img src=x onerror="window.__xss=1">';

function coursFictifs(drive: FauxDrive) {
  drive.ajouter({ id: RACINE, name: 'PREPA 2026-2027', mimeType: DOSSIER });
  const dossier = (nom: string, parent: string) => drive.ajouter({ name: nom, mimeType: DOSSIER, parents: [parent] }).id;
  const s2 = dossier('S2', dossier('Supmed', RACINE));
  const bcaMatiere = dossier('Biologie cellulaire approfondie', s2);
  const bca = dossier('Cours', bcaMatiere);
  const videos = dossier('Vidéos', bcaMatiere);
  const tete = dossier('Cours', dossier('Tête et cou', dossier('Anatomie par module', s2)));
  const fonds = dossier('Fonds de schéma', dossier('Tête et cou', dossier('Anatomie par module', s2)));
  const pdfDe = (nom: string, parent: string, octets: Uint8Array) => drive.ajouter({ name: nom, mimeType: 'application/pdf', parents: [parent], contenu: octets });
  pdfDe('FC actu 3 - Chapitre fictif 1sur2.pdf', bca, pdf(fichier(3, 5, '1sur2')));
  pdfDe('FC actu 3 - Chapitre fictif 2sur2.pdf', bca, pdf(fichier(3, 9, '2sur2')));
  pdfDe('FC actu 4 - Chapitre fictif.pdf', bca, pdf(fichier(4, 60))); // 61 pages : la couverture et 60 pages
  pdfDe('FC actu 1 - Chapitre fictif.pdf', tete, pdf(fichier(1, 4)));
  const video = (nom: string, octets: number) => drive.ajouter({ name: nom, mimeType: 'video/mp4', parents: [videos], contenu: new Uint8Array(octets).fill(7) });
  video('VID_0042.mp4', 300);
  video(`VID_0043 ${PIEGE}.mp4`, 301);
  const fond = (nom: string) => pdfDe(nom, fonds, pdf([{ lignes: ['Fond de schema fictif'], images: 2 }]));
  fond('F1 - fond de schema crane.pdf');
  fond('Fonds de schema divers.pdf');
  return { pdfDe };
}

interface Etat { coupe: boolean }
async function simuler(page: Page, drive: FauxDrive, erreurs: string[], etat: Etat = { coupe: false }): Promise<void> {
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (etat.coupe) return r.abort('failed'); // réseau coupé
    const rep = await drive.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ? new Uint8Array(req.postDataBuffer()!) : undefined });
    await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...CORS }, body: Buffer.from(await rep.arrayBuffer()) });
  });
}
// Le partage de l'iPad est simulé : le test relève le fichier reçu (nom, type, taille) et si l'appel est venu tout de suite.
async function simulerPartage(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __partages: { nom: string; type: string; taille: number; cles: string[]; sha: string }[] };
    w.__partages = [];
    Object.defineProperty(navigator, 'canShare', { value: (d: { files?: File[] }) => !!d.files?.length, configurable: true });
    Object.defineProperty(navigator, 'share', { value: async (d: { files?: File[] }) => {
      for (const f of d.files ?? []) {
        const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].map((x) => x.toString(16).padStart(2, '0')).join('');
        w.__partages.push({ nom: f.name, type: f.type, taille: f.size, cles: Object.keys(d), sha });
      }
    }, configurable: true });
  });
}
// Octets du fichier d'origine sur le faux Drive : ce que le partage doit contenir, ni plus ni moins.
const shaDrive = (drive: FauxDrive, nom: string): string => createHash('sha256').update([...drive.fichiers.values()].find((f) => f.name === nom)!.contenu!).digest('hex');
type Partage = { nom: string; type: string; taille: number; cles: string[]; sha: string };
const partages = (page: Page) => page.evaluate(() => (window as unknown as { __partages: Partage[] }).__partages);

async function connecterEtActualiser(page: Page, nbFichiers: number): Promise<void> {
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
  await expect(page.locator('.fichier')).toHaveCount(nbFichiers);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Dernière vérification', { timeout: 60_000 });
}
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); };
const dessinees = (page: Page) => page.locator('.lecteur-canvas');

test('onglet Cours : matières, chapitres, lecteur (pages à la demande, texte, zoom), partie, téléchargement', async ({ page }) => {
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  coursFictifs(drive);
  await simuler(page, drive, erreurs);
  await simulerPartage(page);
  await connecterEtActualiser(page, 8);

  // 1. Liste des matières (noms seuls), puis la page d'une matière.
  await page.getByRole('link', { name: 'Cours', exact: true }).click();
  await expect(page.locator('[data-matiere]')).toHaveCount(8);
  await expect(page.locator('[data-matiere="bca"]')).toContainText('Biologie cellulaire');
  await expect(page.locator('[data-matiere="bca"]')).toContainText('2 chapitres');
  await page.locator('[data-matiere="bca"]').click();
  await expect(page.locator('[data-chapitre-cours]')).toHaveCount(2);
  await expect(page.locator('[data-chapitre-cours="3"]')).toContainText('2 parties');
  await expect(page.locator('[data-chapitre-cours="3"]')).not.toContainText('incomplète'); // 1sur2 et 2sur2 sont arrivés
  await expect(page.locator('[data-sous-onglet]')).toHaveCount(0); // pas de fonds de schéma hors anatomie

  // 2. Un chapitre en un seul PDF s'ouvre directement dans le lecteur : première page vite visible.
  await page.locator('[data-chapitre-cours="4"]').click();
  await expect(page.locator('[data-total-pages]')).toHaveText('/ 61', { timeout: 20_000 });
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toBeVisible();
  await expect(page.locator('.lecteur-page[data-page="1"] .textLayer span').first()).toBeAttached();
  const lienLecteur = page.url();
  expect(lienLecteur).toMatch(/#\/cours\/bca\/4\/lire\//);

  // Fiche déjà sur l'iPad (cache) : de nouveau ouverte, sa première page est visible en moins d'une seconde et demie (cahier : 1 s).
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-chapitre-cours]')).toHaveCount(2);
  const t0 = Date.now();
  await page.locator('[data-chapitre-cours="4"]').click();
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toBeVisible();
  const duree = Date.now() - t0;
  console.log(`première page d'un PDF de 61 pages, depuis le cache : ${duree} ms`);
  expect(duree).toBeLessThan(1500);

  // 3. Seules les pages proches de l'écran sont dessinées ; les autres sont libérées en défilant.
  await expect.poll(() => dessinees(page).count()).toBeLessThanOrEqual(5);
  const champ = page.locator('[data-numero-page]');
  await champ.fill('30');
  await champ.press('Enter');
  await expect(page.locator('.lecteur-page[data-page="30"] canvas')).toBeVisible();
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toHaveCount(0); // libérée
  await expect.poll(() => dessinees(page).count()).toBeLessThanOrEqual(5);
  expect(await dessinees(page).count()).toBeGreaterThanOrEqual(1);
  // Texte sélectionnable : la couche de texte de la page contient les mots de la fiche, et le texte est bien sélectionnable.
  const texte = page.locator('.lecteur-page[data-page="30"] .textLayer');
  await expect(texte).toContainText('mot', { timeout: 10_000 });
  expect(await texte.evaluate((e) => getComputedStyle(e.querySelector('span')!).userSelect)).toBe('text');

  // Défilement à la main : toujours au plus 5 pages dessinées (pas de fuite de mémoire).
  let maxi = 0;
  for (let i = 0; i < 12; i++) {
    await page.locator('[data-defilement]').evaluate((e, d) => { e.scrollTop += d; }, 900);
    await page.waitForTimeout(120);
    maxi = Math.max(maxi, await dessinees(page).count());
  }
  expect(maxi).toBeLessThanOrEqual(5);
  // Page quittée pendant son dessin : simplement libérée, jamais notée « n'a pas pu être dessinée ».
  await expect(page.locator('.lecteur-page[data-etat="erreur"]')).toHaveCount(0);
  // Le numéro affiché rejoint la page réellement à l'écran (calculée ici d'après les positions), même quand la machine est chargée.
  const num = await page.locator('[data-defilement]').evaluate((d) => {
    const repere = d.scrollTop + d.clientHeight * 0.35;
    return Number([...d.querySelectorAll<HTMLElement>('.lecteur-page')].filter((c) => c.offsetTop <= repere).at(-1)!.dataset.page);
  });
  await expect(champ).toHaveValue(String(num));
  expect(num).toBeGreaterThan(30);

  // Zoom : la page courante reste à l'écran, le pourcentage change, les pages sont redessinées à la nouvelle taille.
  const avant = await page.locator(`.lecteur-page[data-page="${num}"]`).evaluate((e) => e.getBoundingClientRect().width);
  await page.locator('[data-zoom-plus]').click();
  await expect(page.locator('[data-zoom]')).toHaveText('125 %');
  await expect.poll(() => page.locator(`.lecteur-page[data-page="${num}"]`).evaluate((e) => e.getBoundingClientRect().width)).toBeGreaterThan(avant * 1.2);
  await expect(page.locator(`.lecteur-page[data-page="${num}"] canvas`)).toBeVisible();
  expect(Math.abs(Number(await champ.inputValue()) - num)).toBeLessThanOrEqual(1);
  await page.locator('[data-zoom-moins]').click();
  await expect(page.locator('[data-zoom]')).toHaveText('100 %');

  // Trackpad (Ctrl + molette) : plus de prise en charge, le zoom ne bouge pas.
  const zone = await page.locator('[data-defilement]').boundingBox();
  await page.mouse.move(zone!.x + zone!.width / 2, zone!.y + zone!.height / 2);
  await page.evaluate(() => {
    const d = document.querySelector('[data-defilement]')!;
    for (let i = 0; i < 3; i++) d.dispatchEvent(new WheelEvent('wheel', { deltaY: -10, ctrlKey: true, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(400);
  await expect(page.locator('[data-zoom]')).toHaveText('100 %');
  // Pincement à deux doigts sur l'écran tactile : seul le PDF est agrandi ; les boutons restent utilisables.
  const echelleSite = await page.evaluate(() => window.visualViewport?.scale ?? 1);
  const pince = await page.evaluate(() => {
    const d = document.querySelector('[data-defilement]') as HTMLElement;
    const r = d.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    try {
      const pt = (id: number, x: number) => new Touch({ identifier: id, target: d, clientX: x, clientY: cy });
      const envoyer = (type: string, a: number) => d.dispatchEvent(new TouchEvent(type, { touches: [pt(1, cx - a), pt(2, cx + a)], changedTouches: [pt(1, cx - a), pt(2, cx + a)], bubbles: true, cancelable: true }));
      envoyer('touchstart', 50); envoyer('touchmove', 65); envoyer('touchmove', 70);
      d.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [pt(1, cx - 70), pt(2, cx + 70)], bubbles: true, cancelable: true }));
      return true;
    } catch { return false; }
  });
  if (pince) {
    await expect.poll(async () => Number((await page.locator('[data-zoom]').textContent())!.replace(/\D/g, ''))).toBe(140);
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(echelleSite);
    await page.locator('[data-zoom-moins]').click(); // cran inférieur à 140 % : 125 %
    await expect(page.locator('[data-zoom]')).toHaveText('125 %');
    await page.locator('[data-zoom-moins]').click();
    await expect(page.locator('[data-zoom]')).toHaveText('100 %');
  }

  await expect(page.locator('[data-ouvrir-drive-lecteur]')).toHaveAttribute('href', /^https:\/\/drive\.google\.com\/file\/d\/[^/]+\/view$/);
  await expect(page.locator('[data-ouvrir-drive-lecteur]')).toHaveAttribute('target', '_blank');

  // 4. Télécharger : la feuille de partage reçoit le fichier PDF (nom du fichier d'origine), sans attente.
  await page.locator('[data-telecharger]').click();
  await expect.poll(async () => (await partages(page)).length).toBe(1); // le test calcule l'empreinte, c'est asynchrone
  const p1 = await partages(page);
  expect(p1).toHaveLength(1);
  expect(p1[0]).toMatchObject({ nom: 'FC actu 4 - Chapitre fictif.pdf', type: 'application/pdf', cles: ['files'] }); // seulement le fichier : ni titre ni texte
  expect(p1[0]!.sha).toBe(shaDrive(drive, 'FC actu 4 - Chapitre fictif.pdf')); // exactement les octets du PDF d'origine

  // 5. Chapitre en deux parties : sa page, le sommaire, une partie ouvre le lecteur à sa première page.
  await aller(page, '#/cours/bca');
  await page.locator('[data-chapitre-cours="3"]').click();
  await expect(page.locator('[data-sommaire-cours]')).toHaveAttribute('data-sommaire-cours', 'Partie 1 : p. 2 à 6 · Partie 2 : p. 7 à 10');
  await expect(page.locator('[data-partie]')).toHaveCount(2);
  await expect(page.locator('[data-resultats]')).toHaveCount(0); // ni carte ni score : pas de rond
  const raccourcis = page.locator('[data-raccourcis] a');
  await expect(raccourcis).toHaveText(['QCM', 'Annales', 'Carnet']); // « Flashcards » : l'onglet est juste en dessous
  await expect(page.locator('[data-raccourcis] a[href="#/carnet/bca/3"]')).toBeVisible();
  // Fichiers d'origine : chacun est préparé dès l'ouverture de la page, « Télécharger » encore fermé, puis téléchargeable un par un.
  await expect(page.locator('[data-fichiers-origine] button').first()).toBeEnabled({ timeout: 20_000 });
  await expect(page.locator('[data-fichiers-origine] button').nth(1)).toBeEnabled({ timeout: 20_000 });
  await expect(page.locator('[data-fichiers-origine]')).toBeHidden();
  await expect(page.locator('[data-telecharger]')).toHaveText('Télécharger, 2 PDF');
  await page.locator('[data-telecharger]').click();
  await expect(page.locator('[data-ouvrir-drive-fichier]')).toHaveCount(await page.locator('[data-fichiers-origine] li').count());
  await expect(page.locator('[data-ouvrir-drive-fichier]').first()).toHaveAttribute('href', /^https:\/\/drive\.google\.com\/file\/d\/[^/]+\/view$/);
  await page.locator('[data-fichiers-origine] button').nth(1).click();
  await expect.poll(async () => (await partages(page)).length).toBe(2); // le test calcule l'empreinte, c'est asynchrone
  const p2 = await partages(page);
  expect(p2.at(-1)).toMatchObject({ nom: 'FC actu 3 - Chapitre fictif 2sur2.pdf', cles: ['files'] });
  expect(p2.at(-1)!.sha).toBe(shaDrive(drive, 'FC actu 3 - Chapitre fictif 2sur2.pdf'));
  await page.locator('[data-fichiers-origine] button').first().click();
  await expect.poll(async () => (await partages(page)).length).toBe(3);
  const p3 = (await partages(page)).at(-1)!;
  expect(p3.nom).toBe('FC actu 3 - Chapitre fictif 1sur2.pdf');
  expect(p3.sha).toBe(shaDrive(drive, 'FC actu 3 - Chapitre fictif 1sur2.pdf'));
  await fermerFenetre(page);
  await page.locator('[data-partie="2"]').click();
  await expect(page.locator('[data-total-pages]')).toHaveText('/ 10', { timeout: 20_000 });
  await expect(page.locator('[data-numero-page]')).toHaveValue('7');
  await expect(page.locator('.lecteur-page[data-page="7"] canvas')).toBeVisible();
  // « Retour » ramène au chapitre ; sortir du lecteur libère tout.
  await page.locator('[data-retour]').first().click();
  await expect(page.locator('[data-sommaire-cours]')).toBeVisible();
  await expect(page.locator('[data-lecteur]')).toHaveCount(0);
  expect(erreurs.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test('vidéos : nom lisible, rattachement à un chapitre, lien Drive ; tout est gardé après un rechargement', async ({ page }) => {
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  coursFictifs(drive);
  await simuler(page, drive, erreurs);
  await connecterEtActualiser(page, 8);

  await aller(page, '#/cours/bca');
  const videos = page.locator('[data-videos] [data-video]');
  await expect(videos).toHaveCount(2);
  // Le nom piégé s'affiche comme du texte, jamais comme du HTML.
  await expect(page.locator('[data-videos]')).toContainText(PIEGE.slice(0, 10));
  expect(await page.locator('[data-videos] img').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();

  // Nom lisible, puis rattachement : la vidéo quitte la liste de la matière.
  const idV1 = (await videos.filter({ hasText: 'VID 0042' }).getAttribute('data-video'))!;
  const v1 = page.locator(`[data-video="${idV1}"]`); // le nom change pendant la saisie : repérée par son identifiant
  await v1.locator('[data-classer]').click(); // « Classer » ouvre une petite fenêtre : renommer, rattacher, ouvrir dans le Drive
  await v1.getByRole('button', { name: /Renommer/ }).click();
  await v1.getByLabel('Nom lisible').fill('Cours de Mme  X, chapitre 4');
  await v1.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-video] [data-nom]').filter({ hasText: 'Cours de Mme X, chapitre 4' })).toBeVisible();
  const lien = page.locator('[data-video]').filter({ hasText: 'Cours de Mme X' }).locator('[data-ouvrir-drive]');
  await expect(lien).toHaveAttribute('href', /^https:\/\/drive\.google\.com\/file\/d\/.+\/view$/);
  await expect(lien).toHaveAttribute('target', '_blank');
  // Sur l'iPad, le menu garde le curseur après mon choix (audit complémentaire, n° 11) : la vidéo change de place tout de suite quand même.
  const menu = page.locator('[data-video]').filter({ hasText: 'Cours de Mme X' }).locator('[data-rattacher]');
  await menu.focus();
  await menu.selectOption('4');
  await expect(page.locator('[data-videos] [data-video]')).toHaveCount(1);

  // Dans la page du chapitre ; après un rechargement de l'app, rien n'est perdu.
  await aller(page, '#/cours/bca/4');
  await expect(page.locator('[data-videos-chapitre] [data-video]')).toHaveCount(1);
  await expect(page.locator('[data-videos-chapitre]')).toContainText('Cours de Mme X, chapitre 4');
  // Fichiers d'origine téléchargés d'abord : WebKit signale comme une erreur un téléchargement coupé par le rechargement.
  await expect(page.locator('[data-fichiers-origine] [data-telecharger-fichier]').first()).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('[data-fichiers-origine]')).not.toContainText('Préparation…', { timeout: 15_000 });
  await expect(page.locator('[data-fichiers-origine] [aria-busy]')).toHaveCount(0, { timeout: 15_000 });
  await page.reload();
  await expect(page.locator('[data-videos-chapitre] [data-video]')).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator('[data-videos-chapitre]')).toContainText('Cours de Mme X, chapitre 4');

  // Une « Actualiser » après coup (la vidéo est renommée sur le Drive) garde mon nom et mon rattachement.
  const racine = [...drive.fichiers.values()].find((f) => f.name === 'VID_0042.mp4')!;
  racine.name = 'VID_0042_renommee.mp4';
  racine.modifiedTime = '2027-01-20T10:00:00Z';
  await page.goto('/#/reglages/cours');
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Dernière vérification', { timeout: 60_000 });
  await aller(page, '#/cours/bca/4');
  await expect(page.locator('[data-videos-chapitre]')).toContainText('Cours de Mme X, chapitre 4');

  // « … » : renommer depuis la page du chapitre aussi, puis remettre dans la matière.
  await page.locator('[data-plus-video]').click();
  await page.locator('[data-renommer]:visible').click();
  await page.locator('[data-champ-nom]').fill('Cours de Mme Y');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-videos-chapitre] [data-video]')).toContainText('Cours de Mme Y');
  await expect(page.locator('[data-videos-chapitre] [data-ouvrir-drive]')).toHaveAttribute('href', /^https:\/\/drive\.google\.com\/file\/d\/.+\/view$/);
  await page.locator('[data-plus-video]').click();
  await page.locator('[data-detacher]').click();
  await expect(page.locator('[data-videos-chapitre] [data-video]')).toHaveCount(0);
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-videos] [data-video]')).toHaveCount(2);
  expect(erreurs.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test('anatomie : onglet « Fonds de schéma » (aperçu, chapitre ou « Autres », renommer, ouvrir dans le lecteur)', async ({ page }) => {
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  coursFictifs(drive);
  await simuler(page, drive, erreurs);
  await connecterEtActualiser(page, 8);

  await aller(page, '#/cours/anat-tete');
  await expect(page.locator('[data-sous-onglet]')).toHaveCount(2);
  await expect(page.locator('[data-sous-onglet="fonds"]')).toContainText('Fonds de schéma');
  await expect(page.locator('[data-sous-onglet="fonds"] .nb')).toHaveText('2');
  await page.locator('[data-sous-onglet="fonds"]').click();
  await expect(page.locator('[data-fond]')).toHaveCount(2);
  await expect(page.locator('[data-groupe-fonds="1"]')).toContainText('1. Chapitre fictif');
  await expect(page.locator('[data-groupe-fonds="autres"]')).toContainText('Autres');
  // Aperçu miniature, fabriqué par pdf.js, un à la fois.
  await expect(page.locator('[data-fond] [data-pret] img')).toHaveCount(2, { timeout: 30_000 });
  // Titre lisible renommable.
  const premier = page.locator('[data-fond]').first();
  await premier.getByRole('button', { name: /Renommer/ }).click();
  await premier.getByLabel('Nom lisible').fill('Crâne, vue de face');
  await premier.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-fond] [data-nom]').filter({ hasText: 'Crâne, vue de face' })).toBeVisible();
  // Ouvrir : le lecteur, avec « Télécharger ».
  await page.locator('[data-fond]').filter({ hasText: 'Crâne, vue de face' }).locator('[data-ouvrir-fond]').click();
  await expect(page.locator('[data-total-pages]')).toHaveText('/ 1', { timeout: 20_000 });
  await expect(page.locator('[data-telecharger]')).toBeVisible();
  await expect(page.locator('[data-retour]').first()).toContainText('Fonds de schéma');
  // Pas de boutons « Dessiner dessus » ni « Générer un exercice » avant l'étape 10 ter.
  await expect(page.getByRole('button', { name: /Dessiner dessus|Générer un exercice/ })).toHaveCount(0);
  // Le raccourci « Fonds de schéma du chapitre » existe dans la page du chapitre.
  await aller(page, '#/cours/anat-tete/1');
  await expect(page.locator('[data-fonds-chapitre]')).toBeVisible();
  expect(erreurs.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test('lecteur : fiche gardée sur l\'iPad (lue sans réseau), message clair sans réseau ni cache, « Réessayer »', async ({ page }) => {
  const drive = new FauxDrive();
  const erreurs: string[] = [];
  const etat: Etat = { coupe: false };
  coursFictifs(drive);
  await simuler(page, drive, erreurs, etat);
  await connecterEtActualiser(page, 8);

  await aller(page, '#/cours/bca');
  await page.locator('[data-chapitre-cours="4"]').click();
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toBeVisible({ timeout: 20_000 });
  const adresse = page.url();

  // Réseau coupé : la fiche déjà ouverte s'ouvre depuis l'iPad.
  etat.coupe = true;
  await page.goto('/#/cours');
  await page.goto(adresse);
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-erreur-lecteur]')).toHaveCount(0);

  // Une fiche jamais ouverte, réseau coupé : message en français, rien de technique, et « Réessayer » quand le réseau revient.
  await aller(page, '#/cours/bca/3');
  await expect(page.locator('[data-partie="1"]')).toBeVisible();
  const href = await page.locator('[data-partie="1"]').getAttribute('href');
  await page.goto(href!);
  await expect(page.locator('[data-erreur-lecteur]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-erreur-lecteur]')).toContainText(/Google ne répond pas|Pas de réseau/);
  etat.coupe = false;
  await page.locator('[data-reessayer]').click();
  await expect(page.locator('[data-total-pages]')).toHaveText('/ 10', { timeout: 30_000 });
  expect(erreurs.filter((e) => !/favicon|Failed to load resource|net::ERR|googleapis/.test(e))).toEqual([]);
});

test('nouvelle version d\'une fiche pas encore lisible : le chapitre reste, avec la mention « nouvelle version pas encore lue », puis elle est lue', async ({ page }) => {
  const drive = new FauxDrive();
  coursFictifs(drive);
  await simuler(page, drive, []);
  await connecterEtActualiser(page, 8);
  const f = drive.parNom('FC actu 4 - Chapitre fictif.pdf')[0]!;
  const deposer = (contenu: Uint8Array, date: string): void => { f.contenu = contenu; f.modifiedTime = date; };
  const actualiser = async (): Promise<void> => {
    await aller(page, '#/reglages/cours');
    await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled({ timeout: 30_000 });
  };
  await aller(page, '#/cours/bca/4'); // l'ancienne version est gardée sur l'iPad
  await expect(page.locator('[data-telecharger-fichier]')).toBeEnabled({ timeout: 15_000 });

  deposer(new TextEncoder().encode('pas un PDF'), '2027-01-10T09:00:00Z');
  await actualiser();
  await expect(page.locator('[data-attente="nouvelle-version"]')).toContainText('nouvelle version pas encore lue (déposée le 10/01/2027 10:00) : PDF illisible');
  await aller(page, '#/cours/bca/4');
  await expect(page.locator('[data-nouvelle-version]')).toHaveText('nouvelle version pas encore lue');
  await expect(page.locator('[data-telecharger-fichier]')).toBeEnabled({ timeout: 15_000 }); // l'ancienne s'ouvre encore
  await page.goto('/#/cours/bca');
  await page.locator('[data-chapitre-cours="4"]').click();
  await expect(page.locator('[data-total-pages]')).toHaveText('/ 61', { timeout: 20_000 });
  await expect(page.locator('[data-note-lecteur]')).toContainText('tu lis l\'ancienne en attendant');

  deposer(pdf(fichier(4, 6)), '2027-01-11T09:00:00Z');
  await actualiser();
  await expect(page.locator('[data-attente]')).toHaveCount(0);
  await aller(page, '#/cours/bca/4');
  await expect(page.locator('[data-telecharger-fichier]')).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('[data-nouvelle-version]')).toHaveCount(0);
});

test('plus de 10 fichiers disparus : le site demande, « C\'est normal » laisse arriver les nouvelles fiches ; ne plus suivre un dossier ne demande rien', async ({ page }) => {
  const drive = new FauxDrive();
  coursFictifs(drive);
  const s2 = [...drive.fichiers.values()].find((f) => f.name === 'Biologie cellulaire approfondie')!;
  const sujets = drive.ajouter({ name: 'QE', mimeType: DOSSIER, parents: [s2.id] });
  for (let i = 0; i < 11; i++) drive.ajouter({ name: `QE_${i}_sujet.pdf`, mimeType: 'application/pdf', parents: [sujets.id], contenu: new Uint8Array([i]) });
  const AUTRE = '1ZzCdEfGhIjKlMnOpQrStUv';
  drive.ajouter({ id: AUTRE, name: 'Autre dossier', mimeType: DOSSIER });
  for (let i = 0; i < 12; i++) drive.ajouter({ name: `Autre ${i}.pdf`, mimeType: 'application/pdf', parents: [AUTRE], contenu: new Uint8Array([i, i]) });
  await simuler(page, drive, []);
  await connecterEtActualiser(page, 19);
  const actualiser = page.getByRole('button', { name: 'Actualiser', exact: true });
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${AUTRE}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(31);
  await actualiser.click();
  await expect(page.getByText('Vérification terminée.')).toBeVisible({ timeout: 30_000 });

  // 1. Dossier que je ne suis plus : ni question ni alerte.
  const bca = [...drive.fichiers.values()].find((f) => f.name === 'Cours' && f.parents.includes(s2.id))!;
  await page.getByRole('button', { name: 'Ne plus suivre' }).nth(1).click();
  await expect(page.locator('.fichier')).toHaveCount(19);
  drive.ajouter({ name: 'FC actu 5 - Chapitre fictif.pdf', mimeType: 'application/pdf', parents: [bca.id], contenu: pdf(fichier(5, 4)) });
  await actualiser.click();
  await expect(page.locator('[data-chapitre="bca:5"]')).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('[data-disparus-masse]')).toHaveCount(0);

  // 2. Dossier de 11 fichiers retiré par son propriétaire : la vérification s'arrête et demande.
  drive.fichiers.delete(sujets.id);
  drive.ajouter({ name: 'FC actu 6 - Chapitre fictif.pdf', mimeType: 'application/pdf', parents: [bca.id], contenu: pdf(fichier(6, 4)) });
  await actualiser.click();
  await expect(page.getByText('Vérification arrêtée : beaucoup de fichiers ont disparu d\'un coup.')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-disparus-masse]')).toContainText('11 fichiers ne sont plus dans tes dossiers suivis');
  await page.getByRole('button', { name: 'C\'est normal : continuer sans ces 11 fichiers' }).click();
  await expect(page.getByText('Vérification terminée.')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-disparus-masse]')).toHaveCount(0);
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-chapitre-cours]')).toHaveCount(4); // 3, 4, 5 et 6
});

test('app rouverte pendant la lecture d\'une fiche : la fiche se rouvre toute seule, à la même page', async ({ page }) => {
  const drive = new FauxDrive();
  coursFictifs(drive);
  await simuler(page, drive, []);
  await connecterEtActualiser(page, 8);
  await aller(page, '#/cours/bca');
  await page.locator('[data-chapitre-cours="4"]').click();
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  const adresse = page.url();
  await page.reload();
  await expect(page.locator('.lecteur-page[data-page="1"] canvas')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-fiche-absente]')).toHaveCount(0);
  // Une fiche qui n'existe pas (ou plus) : le message reste clair, sans attendre pour rien.
  await page.goto(adresse.replace(/lire\/[^/]+/, 'lire/INCONNUE'));
  await page.reload();
  await expect(page.locator('[data-fiche-absente]')).toHaveText('Cette fiche n\'est pas (ou plus) dans la liste des fichiers du site.', { timeout: 15_000 });
});

test('page du chapitre pendant une vérification : le doigt posé sur « Lire la fiche » n\'est pas perdu', async ({ page }) => {
  const drive = new FauxDrive();
  coursFictifs(drive);
  await simuler(page, drive, []);
  await connecterEtActualiser(page, 8);
  const s2 = [...drive.fichiers.values()].find((f) => f.name === 'Biologie cellulaire approfondie')!;
  const bca = [...drive.fichiers.values()].find((f) => f.name === 'Cours' && f.parents.includes(s2.id))!;
  for (const n of [5, 6]) drive.ajouter({ name: `FC actu ${n} - Chapitre fictif.pdf`, mimeType: 'application/pdf', parents: [bca.id], contenu: pdf(fichier(n, 4)) });
  let lus = 0;
  await page.route('https://www.googleapis.com/**alt=media**', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.fallback(); lus++; });
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await aller(page, '#/cours/bca/3');
  const x = page.locator('[data-lire]');
  await x.scrollIntoViewIfNeeded();
  const b = (await x.boundingBox())!;
  const tenu = (await x.elementHandle())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await expect.poll(() => lus, { timeout: 20_000 }).toBeGreaterThan(1);
  await page.waitForTimeout(800);
  expect(await tenu.evaluate((e) => e.isConnected)).toBe(true);
  await page.mouse.up();
  await expect(page.locator('.lecteur-page canvas').first()).toBeVisible({ timeout: 20_000 });
});

test('un dossier suivi devient inaccessible : il est nommé, ses fiches restent, et les nouvelles fiches des autres dossiers arrivent', async ({ page }) => {
  const drive = new FauxDrive();
  coursFictifs(drive);
  const AUTRE = '1ZzCdEfGhIjKlMnOpQrStUv';
  drive.ajouter({ id: AUTRE, name: 'Dossier fictif bientôt perdu', mimeType: DOSSIER });
  for (let i = 0; i < 3; i++) drive.ajouter({ name: `Autre ${i}.pdf`, mimeType: 'application/pdf', parents: [AUTRE], contenu: new Uint8Array([i, i]) });
  await simuler(page, drive, []);
  await connecterEtActualiser(page, 8);
  const actualiser = page.getByRole('button', { name: 'Actualiser', exact: true });
  await page.getByLabel('Lien du dossier à suivre').fill(`https://drive.google.com/drive/folders/${AUTRE}`);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier')).toHaveCount(11);
  await actualiser.click();
  await expect(page.getByText('Vérification terminée.')).toBeVisible({ timeout: 30_000 });

  drive.fichiers.get(AUTRE)!.trashed = true; // mis à la corbeille par son propriétaire
  const bca = [...drive.fichiers.values()].find((f) => f.name === 'Cours')!;
  drive.ajouter({ name: 'FC actu 5 - Chapitre fictif.pdf', mimeType: 'application/pdf', parents: [bca.id], contenu: pdf(fichier(5, 4)) });
  await actualiser.click();
  await expect(page.locator('[data-chapitre="bca:5"]')).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('.etat-liste')).toContainText('Dossier du Drive inaccessible, laissé de côté (supprimé, déplacé ou partage retiré ?) : « Dossier fictif bientôt perdu »');
  await expect(page.locator('.fichier')).toHaveCount(12); // 9 lus, et les 3 du dossier perdu toujours affichés
  const disparus = await page.evaluate(() => new Promise((ok) => {
    const o = indexedDB.open('revision-pass-preview');
    o.onsuccess = () => { const q = o.result.transaction('fichiers-drive').objectStore('fichiers-drive').getAll(); q.onsuccess = () => { o.result.close(); ok(q.result.map((f) => f.disparu)); }; };
  }));
  expect(disparus).toEqual(Array(12).fill(null));

  drive.fichiers.get(AUTRE)!.trashed = false; // il revient
  await actualiser.click();
  await expect(page.locator('.etat-liste')).not.toContainText('inaccessible', { timeout: 30_000 });
});
