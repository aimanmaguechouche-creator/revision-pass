import { gunzipSync, gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { calme } from '../tests/aides/calme';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { fichier } from '../tests/aides/fiches';
import { creerPdf } from '../tests/aides/pdf';
import { bilanGarde, dansOptions, fermerFenetre, options, voirBilan } from '../tests/aides/chapitre';
import { montrerBoutons, verifierZones } from '../tests/aides/zones';
import { ecrireBase, lireBase } from '../tests/aides/planning';
import { ouvrirDetail, fermerReglage, mettreCle, mettreClient, ouvrirReglage, suivreDossier } from '../tests/aides/reglages';

// Étape 9 : génération des flashcards, dans le vrai navigateur. Google, le Drive et Gemini sont simulés ; fiches fictives.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const DOSSIER = 'application/vnd.google-apps.folder';
const RACINE = '1AbCdEfGhIjKlMnOpQrStUv';
const FAUX_GIS = `
window.google = { accounts: { oauth2: { initTokenClient(cfg) {
  return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 0); } };
} } } };`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const PIEGE = '<img src=x onerror="window.__xss=1">';

interface Gemini { porte?: Promise<void>; deux?: boolean; troisieme?: boolean; appels: { genre: string; texte: string }[]; mode: 'normal' | 'quota' | 'panne' | 'relais' | 'surcharge' | 'lente' | 'principaux-epuises' | 'relecture-impossible'; modeles?: string[]; couper?: () => Promise<void> }
// Gemini simulé : une carte par notion étoilée, sauf la première fois où il en oublie une ; il ajoute un doublon et une carte sans étoile.
function repondre(g: Gemini, corps: { contents: { parts: { text?: string }[] }[] }): unknown {
  const texte = corps.contents[0]!.parts.map((p) => p.text ?? '').join('\n');
  const ciblee = /N\d+ \(/.test(texte.split('=== CARTES DÉJÀ')[1] ?? '');
  const genre = texte.includes('=== CARTES À RELIRE') ? 'relecture' : ciblee ? 'ciblee' : 'cartes';
  g.appels.push({ genre, texte });
  if (genre === 'relecture') {
    const l = JSON.parse(/=== CARTES À RELIRE ===\n(.*)/.exec(texte)![1]!) as { id: string; etoiles: number }[];
    const vague = l.filter((c) => c.etoiles)[1]?.id; // la deuxième carte à étoiles, toujours montrée (les cartes arrivent dans l'ordre des pages)
    return { cartes: l.map((c) => ({ id: c.id, avis: c.id === vague ? 'douteuse' : 'bonne', recto: '', verso: '', raison: c.id === vague ? 'question trop vague' : '', doublonDe: '' })) };
  }
  const nums = ciblee ? [...texte.split('=== CARTES DÉJÀ')[1]!.matchAll(/N(\d+) \(/g)].map((x) => Number(x[1])) : [...texte.matchAll(/⟦N(\d+) /g)].map((x) => Number(x[1]));
  const cartes = nums.filter((n) => ciblee || n !== nums.at(-1)).map((n) => {
    const i = texte.indexOf(`⟦N${n} `);
    const extrait = texte.slice(0, i).split('\n').at(-1)!.trim();
    return { paquet: 'cours', recto: `Question fictive sur ${extrait} ?`, verso: !ciblee && n === nums[0] ? `Réponse ${PIEGE} avec $\\frac{a}{b}$` : `Réponse ${n}`, detail: 3, notions: [n], page: Number([...texte.slice(0, i).matchAll(/=== PAGE (\d+)/g)].at(-1)![1]), extrait };
  });
  return { cartes: ciblee ? cartes : [...cartes, { ...cartes[0]!, notions: [] }, { paquet: 'cours', recto: 'Détail sans étoile ?', verso: 'Oui', detail: 3, notions: [], page: 2, extrait: '' }], dejaCouvertes: [] };
}
async function simuler(page: Page, drive: FauxDrive, g: Gemini, erreurs: string[]): Promise<void> {
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (4(29|04)|503)|ERR_FAILED/.test(m.text())) erreurs.push(m.text()); });
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const rep = await drive.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ? new Uint8Array(req.postDataBuffer()!) : undefined });
    await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...CORS }, body: Buffer.from(await rep.arrayBuffer()) });
  });
  await page.route('https://generativelanguage.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const json = (o: unknown, status = 200) => r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(o) });
    if (!/:(streamG|g)enerateContent/.test(req.url())) return json({ models: [['gemini-helium', 'Gemini Helium'], ...(g.deux ? [['gemini-4-hydrogen', 'Gemini 4 Hydrogen'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite']] : []), ...(g.troisieme ? [['gemini-3.8-flash', 'Gemini 3.8 Flash']] : [])].map(([id, nom]) => ({ name: `models/${id}`, displayName: nom, supportedGenerationMethods: ['generateContent'] })) });
    (g.modeles ??= []).push(/models\/([^:]+):/.exec(req.url())![1]!);
    await g.porte; // réponse retenue par le test
    if (g.mode === 'lente') return new Promise<void>((ok) => { g.couper = async () => { await r.abort().catch(() => undefined); ok(); }; });
    if (g.mode === 'surcharge') return json({ error: { code: 503, status: 'UNAVAILABLE', message: 'The model is overloaded. Please try again later.' } }, 503);
    if (g.mode === 'relais' && req.url().includes('gemini-helium')) return json({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '20' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '31s' }] } }, 429);
    if (g.mode === 'relais') await new Promise((ok) => setTimeout(ok, 1500));
    if (g.mode === 'quota' || (g.mode === 'principaux-epuises' && !req.url().includes('gemini-3.8-flash')) || (g.mode === 'relecture-impossible' && (req.postData() ?? '').includes('CARTES À RELIRE'))) return json({ error: { details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }, 429);
    if (g.mode === 'panne') return json({ error: { message: 'refus fictif' } }, 404);
    // Réponse au fil de l'eau, comme Google : des morceaux de réflexion, puis le texte coupé n'importe où.
    const t = JSON.stringify(repondre(g, req.postDataJSON()));
    if (!req.url().includes('alt=sse')) return json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: t }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } });
    const m = Math.ceil(t.length / 2);
    const morceaux = [{ content: { parts: [{ text: 'réflexion é', thought: true }] } }, { content: { parts: [{ text: t.slice(0, m) }] } }, { content: { parts: [{ text: t.slice(m) }] }, finishReason: 'STOP' }];
    return r.fulfill({ status: 200, headers: CORS, contentType: 'text/event-stream', body: morceaux.map((c) => `data: ${JSON.stringify({ candidates: [c], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } })}\r\n\r\n`).join('') });
  });
}
// Panneau de sauvegarde ouvert par `preparer` : fermé comme je le ferais, avant de mesurer les zones de toucher.
async function fermerPanneau(page: Page): Promise<void> {
  const panneau = page.locator('[data-panneau-sauvegarde]');
  if (await panneau.isVisible()) await page.locator('[data-nuage]').click();
  await expect(panneau).toBeHidden();
}
// Recharge une fois les échanges finis (fichiers du chapitre, sauvegarde) : WebKit signale comme une erreur une requête coupée.
async function recharger(page: Page): Promise<void> {
  await expect(page.locator('[data-fichiers-origine] [data-telecharger-fichier]').first()).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  await calme(page);
  await page.reload();
}
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); };
// Fiche fictive : 5 pages, une notion étoilée sur chaque page tapée (la 4e page est une image).
const fiche = (nb = 5, partie?: string) => creerPdf(fichier(3, nb, partie).map((p, i) => ({ lignes: p.lignes.map((l, k) => (i > 0 && k === 2 && p.lignes.length > 4 ? `${l} ${'✪'.repeat(1 + (i % 3))}` : l)), image: p.images > 1 && i === 0 })));

async function preparer(page: Page, avecCle = true, deux = false, troisieme = false, parties = false): Promise<{ g: Gemini; erreurs: string[]; drive: FauxDrive }> {
  const drive = new FauxDrive();
  const g: Gemini = { appels: [], mode: 'normal', deux, troisieme };
  const erreurs: string[] = [];
  drive.ajouter({ id: RACINE, name: 'PREPA 2026-2027', mimeType: DOSSIER });
  const dossier = (nom: string, parent: string) => drive.ajouter({ name: nom, mimeType: DOSSIER, parents: [parent] }).id;
  const cours = dossier('Cours', dossier('Biologie cellulaire approfondie', dossier('S2', dossier('Supmed', RACINE))));
  const ajouter = (nom: string, contenu: Uint8Array) => drive.ajouter({ name: nom, mimeType: 'application/pdf', parents: [cours], contenu });
  if (parties) for (const [nb, p] of [[5, '1sur2'], [9, '2sur2']] as const) ajouter(`FC actu 3 - Chapitre fictif ${p}.pdf`, fiche(nb, p));
  else ajouter('FC actu 3 - Chapitre fictif.pdf', fiche());
  await simuler(page, drive, g, erreurs);
  await page.goto('/#/reglages/compte');
  await mettreClient(page, '123456789-testtesttest.apps.googleusercontent.com');
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount(parties ? 2 : 1);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 60_000 });
  if (avecCle) await saisirCle(page);
  return { g, erreurs, drive };
}
async function saisirCle(page: Page): Promise<void> {
  await aller(page, '#/reglages/compte');
  await mettreCle(page, 'AIza' + 'x'.repeat(35));
  await expect(page.locator('[data-modele]').first()).toBeAttached();
}

test('flashcards : générer un chapitre, toutes les étoiles couvertes sans doublon, cartes, curseur, modifier, supprimer, restaurer', async ({ page }, info) => {
  const { g, erreurs } = await preparer(page);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toContainText('Aucune flashcard pour l\'instant');

  // Depuis le lecteur (chapitre en un seul PDF) jusqu'au bouton de la page chapitre.
  await aller(page, '#/cours/bca');
  await page.locator('[data-chapitre-cours="3"]').click();
  await expect(page.locator('a.bouton.accent[data-details-chapitre]')).toBeVisible();
  await expect(page.locator('.lecteur-page canvas').first()).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: info.outputPath('lecteur.png') });
  await page.locator('[data-details-chapitre]').click();
  await expect(page.locator('[data-flashcards-chapitre]')).toContainText('Pas encore de cartes');
  // Les flashcards sont en haut de la page du chapitre, et « Refaire » n'a pas de sens sans carte.
  expect(await page.locator('[data-flashcards-chapitre]').evaluate((e) => !!(e.compareDocumentPosition(document.querySelector('[data-partie]')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(page.locator('[data-refaire]')).toHaveCount(0);
  await fermerPanneau(page);
  await verifierZones(page, 'chapitre prêt à créer');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  await expect(page.locator('[data-bilan]')).toHaveText('Cartes écrites par Gemini Helium');
  expect(await bilanGarde(page)).toMatchObject({ texte: '3 appels à Gemini réussis (3 Gemini Helium), aucun raté', cartes: 5 });
  expect(g.appels.map((a) => a.genre)).toEqual(['cartes', 'ciblee', 'relecture']); // la notion oubliée a été redemandée seule
  const notions = [...g.appels[0]!.texte.matchAll(/⟦N\d+ (✪+)⟧/g)].map((x) => x[1]!.length);
  expect(notions).toEqual([2, 3, 1, 3]); // les pages 2, 3, 4 et 6 du PDF
  await expect(page.locator('[data-manquantes]')).toHaveCount(0);
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '5'); // 4 notions et 1 détail, sans le doublon
  await options(page);
  await expect(page.locator('[data-tout-genere]')).toHaveCount(0); // des cartes : plus la peine de le dire
  await expect(page.locator('[data-detail-cartes]')).toHaveText('4 affichées sur 5, dont 4 à étoiles');
  await fermerFenetre(page);
  await expect(page.locator('[data-resultats]')).toHaveAttribute('aria-label', 'Pas encore de score pour ce chapitre'); // rond vide

  // Les cartes : la douteuse d'abord, étoiles, source avec sa page, texte de Gemini jamais interprété, formule dessinée.
  await expect(page.locator('a[data-gerer-cartes]')).toHaveText('Gérer les cartes');
  await dansOptions(page, 'a[data-gerer-cartes]');
  await expect(page.locator('[data-carte]')).toHaveCount(4); // le détail (niveau 3) est masqué au niveau 2
  await expect(page.locator('[data-carte]').first().locator('[data-signe="douteuse"]')).toContainText('question trop vague');
  await expect(page.locator('[data-etoiles="3"]')).toHaveCount(2);
  const formule = page.locator('[data-carte]', { hasText: PIEGE });
  await expect(formule).toHaveCount(1);
  await expect(formule.locator('[data-formule="dessinee"] math mfrac')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  await expect(formule.locator('[data-source]')).toContainText('Chapitre fictif, partie 1');
  await expect(page.locator('[data-modele-carte]').first()).toHaveText('· écrite par Gemini Helium');
  await formule.screenshot({ path: info.outputPath('formule.png') });
  await page.locator('[data-voir-masquees]').click();
  await expect(page.locator('[data-carte]')).toHaveCount(5);

  // Modifier valide la carte ; un champ vide est refusé.
  const douteuse = page.locator('[data-carte]').first();
  await douteuse.locator('[data-modifier]').click();
  await page.locator('[data-champ-verso]').fill('  ');
  await page.locator('[data-enregistrer-carte]').click();
  await expect(page.locator('.flashcard').filter({ hasText: 'ne peuvent pas être vides' })).toHaveCount(1);
  await page.locator('[data-champ-verso]').fill('Réponse revue par moi');
  await page.locator('[data-enregistrer-carte]').click();
  await expect(page.locator('[data-carte]', { hasText: 'Réponse revue par moi' })).toHaveCount(1);
  await expect(page.locator('[data-signe]')).toHaveCount(0);

  // Supprimer : récupérable dans la corbeille.
  await page.locator('[data-carte]', { hasText: 'Réponse revue par moi' }).locator('[data-supprimer]').click();
  await expect(page.locator('[data-carte]')).toHaveCount(4);
  await expect(page.locator('[data-message-cartes]')).toContainText('30 jours');
  await aller(page, '#/reglages/sauvegardes');
  await expect(page.locator('[data-voir-corbeille="corbeille"]')).toContainText('1, gardée 30 jours');
  await page.locator('[data-voir-corbeille="corbeille"]').click();
  await expect(page.locator('[data-supprimee]')).toHaveCount(1);
  await page.locator('[data-supprimee]').getByRole('button', { name: 'Restaurer' }).click();
  await expect(page.locator('[data-voir-corbeille="corbeille"]')).toContainText('aucune');
  await expect(page.locator('[data-fenetre="corbeille"]')).toContainText('Aucune carte supprimée.');

  // Curseur du chapitre, gardé après un rechargement ; la source ouvre le PDF à la bonne page.
  await aller(page, '#/cours/bca/3');
  await dansOptions(page, '[data-cran="3"]');
  await expect(page.locator('[data-detail-cartes]')).toHaveText(/^5 cartes, dont \d à étoiles$/);
  await recharger(page);
  await expect(page.locator('[data-detail-cartes]')).toHaveText(/^5 cartes, dont \d à étoiles$/);
  await options(page);
  await page.getByRole('button', { name: 'Comme la matière' }).click();
  await expect(page.locator('[data-detail-cartes]')).toHaveText(/^4 affichées sur 5, dont \d à étoiles$/);
  await aller(page, '#/flashcards/bca/3');
  await expect(page.locator('[data-carte]')).toHaveCount(4);
  const lien = page.locator('[data-carte]', { hasText: 'Réponse revue par moi' }).locator('[data-voir-cours]');
  const n = Number(/page (\d+)/.exec(await lien.innerText())![1]);
  await lien.click();
  await expect(page.locator('[data-numero-page]')).toHaveValue(String(n), { timeout: 20_000 });
  expect(g.appels).toHaveLength(3); // rien n'a été redemandé
  await expect(page.locator('[data-retour]')).toHaveText('Flashcards');
  await page.locator('[data-retour]').click();
  await expect(page).toHaveURL(/#\/flashcards\/bca\/3$/);
  expect(erreurs).toEqual([]);
});

// Audit du 22/12/2026, n° 14 : jamais de texte tapé perdu sans me prévenir.
test('texte tapé dans une carte : gardé si j\'en enregistre ou supprime une autre, si je quitte l\'onglet ou ferme l\'app', async ({ page }) => {
  const { erreurs } = await preparer(page);
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  await aller(page, '#/flashcards/bca/3');
  const cartes = page.locator('[data-carte]');
  await expect(cartes).toHaveCount(4);
  const ids = await cartes.evaluateAll((l) => l.map((x) => x.getAttribute('data-carte')!));
  const carte = (k: number) => page.locator(`[data-carte="${ids[k]}"]`);
  const verso = (k: number) => carte(k).locator('[data-champ-verso]');

  await carte(0).locator('[data-modifier]').click();
  await verso(0).fill('mon long texte');
  await carte(1).locator('[data-modifier]').click();
  await verso(1).fill('autre carte');
  await carte(1).locator('[data-enregistrer-carte]').click();
  await expect(carte(1).locator('.flashcard-verso')).toHaveText('autre carte');
  await expect(verso(0)).toHaveValue('mon long texte');
  await carte(2).locator('[data-supprimer]').click();
  await expect(carte(2)).toHaveCount(0);
  await expect(page.locator('[data-message-cartes]')).toContainText('30 jours');
  await expect(verso(0)).toHaveValue('mon long texte');
  await page.locator('[data-voir-masquees]').click();
  await expect(cartes).toHaveCount(4);
  await expect(verso(0)).toHaveValue('mon long texte');

  // Autre onglet, puis app fermée et rouverte.
  await aller(page, '#/cours/bca/3');
  await aller(page, '#/flashcards/bca/3');
  await expect(verso(0)).toHaveValue('mon long texte');
  await aller(page, '#/cours/bca/3');
  await recharger(page);
  await aller(page, '#/flashcards/bca/3');
  await expect(verso(0)).toHaveValue('mon long texte');
  await expect(carte(0)).toContainText('Texte pas encore enregistré.');
  await expect(page.locator('h1')).toContainText('Chapitre fictif');
  // Carte changée ailleurs depuis (ici, la version de départ gardée avec mon texte n'est plus la sienne) : je suis prévenu avant de la remplacer.
  await expect(page.locator('[data-carte-changee]')).toHaveCount(0);
  await aller(page, '#/cours/bca/3');
  await page.evaluate(() => {
    const cle = 'preview.pass.brouillons';
    const b = JSON.parse(localStorage.getItem(cle)!) as Record<string, { de: { verso: string } }>;
    for (const x of Object.values(b)) x.de.verso = 'ancienne réponse';
    localStorage.setItem(cle, JSON.stringify(b));
  });
  await aller(page, '#/flashcards/bca/3');
  await expect(carte(0).locator('[data-carte-changee]')).toContainText('Réponse');
  await expect(verso(0)).toHaveValue('mon long texte');
  await carte(0).locator('[data-enregistrer-carte]').click();
  await expect(carte(0).locator('.flashcard-verso')).toHaveText('mon long texte');

  // « Annuler » abandonne vraiment ; une carte ouverte sans rien taper ne laisse rien.
  await carte(0).locator('[data-modifier]').click();
  await verso(0).fill('à oublier');
  await carte(0).getByRole('button', { name: 'Annuler' }).click();
  await carte(1).locator('[data-modifier]').click();
  await aller(page, '#/cours/bca/3');
  await aller(page, '#/flashcards/bca/3');
  await expect(carte(0).locator('.flashcard-verso')).toHaveText('mon long texte');
  await expect(page.locator('[data-champ-verso]')).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test('carte remplacée pendant que je la modifie : « Enregistrer » ne fait jamais semblant, mon texte reste lisible', async ({ page }) => {
  const { g, erreurs } = await preparer(page, true, true);
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  const n = g.appels.length;
  g.mode = 'relais'; // chaque réponse prend un moment
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  await aller(page, '#/flashcards/bca/3');
  const premiere = page.locator('[data-carte]').first();
  const id = await premiere.getAttribute('data-carte');
  await premiere.locator('[data-modifier]').click();
  await page.locator('[data-champ-verso]').fill('mon texte à moi');
  await expect.poll(() => g.appels.length, { timeout: 20_000 }).toBeGreaterThan(n + 1);
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 20_000 });
  await expect(page.locator('[data-champ-verso]')).toHaveValue('mon texte à moi'); // jamais retiré pendant que j'écris
  await page.locator('[data-enregistrer-carte]').click();
  const garde = page.locator('[data-brouillon-orphelin]');
  await expect(garde).toContainText('supprimée ou remplacée');
  await expect(garde).toContainText('mon texte à moi');
  await expect(page.locator(`[data-carte="${id}"]`)).toHaveCount(0);
  await aller(page, '#/flashcards');
  await expect(garde).toContainText('mon texte à moi'); // signalé aussi dans la liste des chapitres

  // La carte restaurée depuis la corbeille retrouve mon texte.
  await aller(page, '#/reglages/sauvegardes');
  if (await page.locator('[data-panneau-sauvegarde]').isVisible()) await page.locator('[data-nuage]').click(); // le panneau de la sauvegarde cache le bas de la page
  await page.locator('[data-voir-corbeille="corbeille"]').click();
  await page.locator(`[data-supprimee="${id}"]`).getByRole('button', { name: 'Restaurer' }).click();
  await expect(page.locator(`[data-supprimee="${id}"]`)).toHaveCount(0);
  await aller(page, '#/flashcards/bca/3');
  await expect(garde).toHaveCount(0);
  await expect(page.locator('[data-carte-changee]')).toHaveCount(0);
  await page.locator('[data-enregistrer-carte]').click();
  await expect(page.locator(`[data-carte="${id}"] .flashcard-verso`)).toHaveText('mon texte à moi');
  expect(erreurs).toEqual([]);
});

test('carte changée par l\'autre appareil pendant que j\'écris : « Enregistrer » me prévient d\'abord, puis enregistre', async ({ page }) => {
  const { erreurs, drive } = await preparer(page);
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 20_000 });
  await aller(page, '#/flashcards/bca/3');
  const id = (await page.locator('[data-carte]').first().getAttribute('data-carte'))!;
  const carte = page.locator(`[data-carte="${id}"]`);
  await carte.locator('[data-modifier]').click();
  const champ = carte.locator('[data-champ-verso]');
  await champ.fill('mon texte');

  // L'autre appareil a changé la même carte : nouvelle version des trois fichiers sur le Drive.
  const courants = drive.courants();
  const rev = Math.max(...courants.map((f) => Number(f.appProperties.rv))) + 1;
  for (const f of courants) {
    const e = JSON.parse(gunzipSync(f.contenu!).toString()) as { fichier: string; rev: number; version: number; cv?: number; tables: Record<string, { id: string; verso: string }[]> };
    if (e.fichier === 'contenu') { e.version++; e.tables.flashcards!.find((c) => c.id === id)!.verso = 'texte de l\'autre appareil'; }
    if (e.cv !== undefined) e.cv++;
    f.contenu = new Uint8Array(gzipSync(JSON.stringify({ ...e, rev })));
    f.appProperties = { ...f.appProperties, rv: String(rev), cx: 'autre-appareil', ...(f.appProperties.cv ? { cv: String(Number(f.appProperties.cv) + 1) } : {}) };
  }
  const relu = page.waitForResponse((r) => r.url().includes('alt=media') && r.url().includes(courants.find((f) => f.appProperties.fi === 'progression')!.id));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await relu;
  await page.waitForTimeout(1_000);
  await expect(champ).toHaveValue('mon texte'); // jamais retiré pendant que j'écris
  await carte.locator('[data-enregistrer-carte]').click();
  await expect(carte.locator('[data-carte-changee]')).toContainText('texte de l\'autre appareil');
  await expect(champ).toHaveValue('mon texte');
  await carte.locator('[data-enregistrer-carte]').click();
  await expect(carte.locator('.flashcard-verso')).toHaveText('mon texte');
  expect(erreurs).toEqual([]);
});

test('« Refaire » terminé pendant une séance : la carte retournée s\'en va, la suivante se montre côté question, jamais déjà retournée', async ({ page }) => {
  const { g, erreurs } = await preparer(page, true, true);
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  await dansOptions(page, '[data-gerer-cartes]');
  const deuxieme = page.locator('[data-carte]').nth(1);
  await deuxieme.locator('[data-modifier]').click();
  await page.locator('[data-champ-verso]').fill('Réponse revue par moi'); // modifiée : « Refaire » la garde, elle reste dans la séance
  await page.locator('[data-enregistrer-carte]').click();
  await aller(page, '#/cours/bca/3');
  g.mode = 'relais'; // l'autre modèle répond : pas d'attente due à la limite d'appels par minute
  let ouvrir = (): void => undefined;
  g.porte = new Promise((ok) => { ouvrir = ok; });
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  await page.locator('[data-reviser]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('.carte-tournante.posee')).toBeVisible();
  const avant = await page.locator('[data-carte-seance]').getAttribute('data-carte-seance');
  ouvrir();
  await expect(page.locator('[data-carte-seance]')).not.toHaveAttribute('data-carte-seance', avant!, { timeout: 30_000 });
  await expect(page.locator('[data-carte-seance]')).toHaveAttribute('data-cote', 'recto');
  await expect(page.locator('[data-niveau], .seance-verso')).toHaveCount(0);
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('.seance-verso')).toHaveText('Réponse revue par moi');
  expect(erreurs).toEqual([]);
});

test('« Refaire » après une réponse : la carte garde son niveau, et les autres cartes de la partie restent dans le paquet du jour', async ({ page }) => {
  const { g, erreurs } = await preparer(page, true, true);
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  await page.locator('[data-nuage]').click(); // ferme le panneau de sauvegarde ouvert par `preparer`
  await expect(page.locator('[data-panneau-sauvegarde]')).toBeHidden();
  await page.locator('[data-reviser]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-cote="verso"]')).toHaveCount(0);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  g.mode = 'relais';
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  const lignes = (): Promise<number[]> => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('revision-pass-preview'); r.onsuccess = () => ok(r.result); });
    const lire = (s: string) => new Promise<{ id: string; h: unknown[] }[]>((ok) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result as { id: string; h: unknown[] }[]); });
    const [cartes, niveaux] = [await lire('flashcards'), await lire('niveaux-cartes')];
    db.close();
    return niveaux.filter((n) => cartes.some((c) => c.id === n.id)).map((n) => n.h.length).sort();
  });
  await expect.poll(lignes, { timeout: 30_000 }).toEqual([0, 0, 0, 0, 1]);
  // Sans recharger : une carte refaite accepte tout de suite une réponse.
  await page.locator('[data-reviser]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="3"]').click();
  await expect.poll(lignes).toEqual([0, 0, 0, 1, 1]);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await recharger(page);
  // Date simulée hors vacances : le résultat ne dépend pas du jour où ce test est lancé. Deux à revoir, 2 nouvelles (une 3e est cachée par le niveau de détail).
  await aller(page, '#/reglages/diagnostic');
  await ouvrirReglage(page, 'simuler-date');
  await page.getByLabel('Date à simuler').fill('2030-01-10');
  await expect(page.locator('[data-simulation-matiere="bca"] td').nth(1)).toHaveText('2');
  await expect(page.locator('[data-simulation-matiere="bca"] td').nth(2)).toHaveText('2');
  await expect(page.locator('[data-simulation-matiere="bca"] td').nth(3)).toHaveText('0');
  expect(erreurs).toEqual([]);
});

test('« Refaire les cartes » : confirmation, anciennes cartes en place jusqu\'à la fin puis dans la corbeille, carte modifiée gardée', async ({ page }, info) => {
  const { g, erreurs } = await preparer(page);
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  await dansOptions(page, '[data-gerer-cartes]');
  await page.locator('[data-carte]').first().locator('[data-modifier]').click();
  await page.locator('[data-champ-verso]').fill('Réponse revue par moi');
  await page.locator('[data-enregistrer-carte]').click();
  await expect(page.locator('[data-carte]', { hasText: 'Réponse revue par moi' })).toHaveCount(1);
  await aller(page, '#/cours/bca/3');

  // Annuler ne fait rien.
  await dansOptions(page, '[data-refaire]');
  await expect(page.locator('[data-confirmer-refaire]')).toContainText('environ 2 appels');
  await expect(page.locator('[data-avis-progression]')).toContainText('garde son niveau. Les autres repartent de zéro'); // étape 10
  await page.screenshot({ path: info.outputPath('refaire.png') });
  await verifierZones(page, 'chapitre options refaire');
  await page.locator('[data-refaire-non]').click();
  await expect(page.locator('[data-confirmer-refaire]')).toHaveCount(0);
  expect(g.appels).toHaveLength(3);

  // Gemini en panne en route : les cartes actuelles sont toujours là, même après un rechargement.
  g.mode = 'panne';
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  await expect(page.locator('[data-erreur-generation="refus"]')).toBeVisible();
  await recharger(page);
  await expect(page.locator('[data-erreur-generation="refus"]')).toBeVisible();
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '5');
  await expect(page.locator('[data-refaire]')).toHaveCount(0);

  // Abandonner rend la page comme avant ; puis on recommence, jusqu'au bout.
  await page.getByRole('button', { name: 'Garder les cartes actuelles' }).click();
  await expect(page.locator('[data-bilan]')).toHaveText('Cartes écrites par Gemini Helium');
  expect((await bilanGarde(page)).texte).toContain('3 appels à Gemini');
  await expect(page.locator('[data-nb-cartes]')).toHaveAttribute('data-nb-cartes', '5');
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  await expect(page.locator('[data-erreur-generation="refus"]')).toBeVisible();

  g.mode = 'normal';
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.locator('[data-bilan]')).toBeAttached({ timeout: 30_000 });
  expect((await bilanGarde(page)).remplacees).toBe(4);
  await aller(page, '#/flashcards/bca/3');
  await expect(page.locator('[data-carte]', { hasText: 'Réponse revue par moi' })).toHaveCount(1);
  await aller(page, '#/reglages/sauvegardes');
  await page.locator('[data-voir-corbeille="corbeille"]').click();
  await expect(page.locator('[data-supprimee]')).toHaveCount(4);
  expect(erreurs).toEqual([]);
});

test('flashcards : sans clé, refus de Gemini, quota atteint, app fermée puis rouverte', async ({ page }) => {
  const { g } = await preparer(page, false);
  await aller(page, '#/cours/bca/3');
  await expect(page.getByRole('button', { name: 'Créer les flashcards' })).toBeDisabled();
  await expect(page.locator('[data-flashcards-chapitre]')).toContainText('Il faut d\'abord ta clé Gemini');
  await saisirCle(page);
  await aller(page, '#/cours/bca/3');
  g.mode = 'panne';
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-erreur-generation="refus"]')).toContainText('n\'existe plus chez Google');
  g.mode = 'quota';
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.locator('[data-erreur-generation="attente"]')).toContainText(/Quota Gemini du jour atteint, reprise (demain|aujourd'hui) vers \d+ h/);
  await page.locator('[data-nuage]').click();
  await expect(page.locator('body')).toContainText(/Flashcards de Chapitre fictif : quota Gemini du jour atteint, reprise/);
  await page.reload(); // le travail en attente est gardé
  await expect(page.locator('[data-erreur-generation="attente"]')).toBeVisible();
  expect(g.appels).toHaveLength(0);
});

test('aucun modèle choisi : dit clairement avec un lien ; les modèles retrouvés, la génération arrêtée repart toute seule', async ({ page }) => {
  const { g } = await preparer(page);
  await ouvrirDetail(page, 'modeles-gemini', '[data-modele]');
  await page.getByRole('button', { name: /^Retirer / }).click();
  await expect(page.locator('[data-suppression]')).toContainText('Tu pourras l\'ajouter de nouveau');
  await expect(page.locator('[data-detail-modele]')).toHaveCount(1); // rien n'est retiré avant ma réponse
  await page.locator('[data-suppression] .effacer-danger').click();
  await expect(page.locator('[data-modele]')).toHaveCount(0);
  await expect(page.locator('[data-sans-modele]')).toContainText('Aucun modèle choisi');
  await page.waitForTimeout(4500); // le temps d'une sauvegarde : retiré par moi, le modèle n'est pas remis tout seul
  await expect(page.locator('[data-modele]')).toHaveCount(0);
  await aller(page, '#/cours/bca/3');
  await expect(page.locator('[data-manque-gemini="modele"]')).toContainText('Aucun modèle Gemini n\'est choisi');
  await expect(page.getByRole('button', { name: 'Créer les flashcards' })).toBeDisabled();
  await page.locator('[data-manque-gemini="modele"] a').click();
  await expect(page.locator('[data-rubrique="compte"]')).toBeVisible();
  // Les modèles retrouvés pendant que la page du chapitre est ouverte : le bouton se débloque sans quitter la page.
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  await aller(page, '#/cours/bca/3');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Créer les flashcards' })).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('[data-manque-gemini]')).toHaveCount(0);
  g.mode = 'quota';
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-erreur-generation="attente"]')).toBeVisible();
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  // État laissé sur l'iPad par le défaut du 22/12 : modèles effacés, travail noté « en attente » jusqu'au lendemain.
  await page.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open('revision-pass-preview');
    r.onsuccess = () => {
      const t = r.result.transaction(['reglages', 'generations'], 'readwrite');
      t.objectStore('reglages').put({ id: 'gemini', valeur: { classement: [], limites: {}, voix: [], conversation: [], marge: 2, plafondTest: 4 } });
      t.objectStore('reglages').delete('usage-gemini');
      const l = t.objectStore('generations').getAll();
      l.onsuccess = () => { for (const x of l.result) { x.travail.erreur.message = 'Aucun modèle Gemini choisi : ouvre Réglages > Compte et Gemini.'; t.objectStore('generations').put(x); } };
      t.oncomplete = () => { r.result.close(); ok(); };
    };
  }));
  g.mode = 'normal';
  await page.reload();
  await voirBilan(page, { timeout: 30_000 });
  await expect(page.locator('[data-erreur-generation]')).toHaveCount(0);
});

// Test iPad du 23/12/2026 (f6b18d8) : tout écrit, il manque la relecture ; 7 ratés, le site attendait le lendemain alors qu'il restait du quota.
test('arrêt noté par l\'ancienne version après trop de ratés : un essai dès la mise à jour, puis un par heure, dit simplement ; les cartes écrites sont gardées et relues', async ({ page }, info) => {
  const { g, erreurs } = await preparer(page, true, true, true);
  await aller(page, '#/cours/bca/3');
  g.mode = 'relecture-impossible';
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-erreur-generation="attente"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  // Change l'arrêt enregistré ; rend les cartes écrites.
  const enregistre = (o: { ancien?: boolean; heure?: boolean }) => page.evaluate((x) => new Promise<{ cartes: string[]; reprise: number }>((ok) => {
    const r = indexedDB.open('revision-pass-preview');
    r.onsuccess = () => {
      const t = r.result.transaction(['reglages', 'generations', 'flashcards'], 'readwrite');
      let reprise = 0;
      if (x.ancien) t.objectStore('reglages').delete('usage-gemini');
      const l = t.objectStore('generations').getAll();
      l.onsuccess = () => { for (const y of l.result) {
        if (x.ancien) {
          y.rates = { jour: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(Date.now()), n: 7, coupees: 0 };
          y.travail.erreur = { code: 'surcharge', reprise: Date.now() + 16 * 3_600_000, message: 'Google est surchargé, ton quota n\'est pas épuisé (Gemini Helium, Gemini 4 Hydrogen). Déjà 7 appels ratés aujourd\'hui pour ce chapitre : pour ne pas vider ton quota, le site attend la remise à zéro.' };
        }
        reprise = y.travail.erreur.reprise;
        if (x.heure) y.travail.erreur.reprise = Date.now() - 1000;
        t.objectStore('generations').put(y);
      } };
      const c = t.objectStore('flashcards').getAllKeys();
      t.oncomplete = () => { r.result.close(); ok({ cartes: c.result as string[], reprise }); };
    };
  }), o);
  const { cartes } = await enregistre({ ancien: true });
  expect(cartes.length).toBeGreaterThan(3);
  g.mode = 'surcharge';
  const avant = g.modeles!.length;
  await page.reload();
  const arret = page.locator('[data-erreur-generation="surcharge"]');
  await expect(arret).toHaveText(/^Google est surchargé, ton quota n'est pas épuisé \(Gemini Helium\)\. Pour ménager ton quota, le site fait un seul essai par heure, quand l'app est ouverte\. Prochain essai à \d\d h \d\d\. Ce qui est déjà fait est gardé ; tu peux aussi toucher « Réessayer »\.$/, { timeout: 30_000 });
  expect(g.modeles!.length - avant).toBe(1);
  for (const nom of ['Attendre', 'Continuer avec un modèle moins bon', 'Voir les cartes sans relecture', 'Réessayer']) await expect(page.getByRole('button', { name: nom, exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('essai-par-heure.png') });
  // App rouverte avant l'heure : rien ne part. Une fois l'heure passée : la relecture se fait, sans rien réécrire.
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  g.mode = 'normal';
  await page.reload();
  await expect(arret).toContainText('Prochain essai à', { timeout: 15_000 });
  await page.waitForTimeout(3000);
  expect(g.modeles!.length - avant).toBe(1);
  const apres = await enregistre({ heure: true });
  expect(apres.cartes).toEqual(cartes);
  expect(apres.reprise - Date.now()).toBeGreaterThan(58 * 60_000);
  g.appels = [];
  g.mode = 'lente';
  await page.reload();
  await expect.poll(() => !!g.couper, { timeout: 15_000 }).toBe(true);
  await expect(page.locator('[data-avancement]')).toBeVisible(); // pendant l'essai : l'avancement, pas l'arrêt déjà noté pour le suivant
  await expect(page.locator('[data-erreur-generation]')).toHaveCount(0);
  const visible = (etat: string) => page.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, etat);
  await visible('hidden');
  g.mode = 'normal';
  await g.couper!(); // iPadOS coupe la demande : le suivant attend son heure, même quand je reviens
  await expect(page.locator('[data-erreur-generation="plafond"]')).toHaveText(/^Le dernier essai a été coupé, parce que tu as quitté l'app\. Pour ménager ton quota, .* Prochain essai à \d\d h \d\d\./);
  await visible('visible');
  await page.waitForTimeout(3000);
  expect(g.modeles!.length - avant).toBe(2);
  await expect(page.getByRole('button', { name: 'Voir les cartes sans relecture' })).toBeVisible();
  await page.getByRole('button', { name: 'Réessayer' }).click(); // sans attendre l'heure
  await voirBilan(page, { timeout: 30_000 });
  expect(g.appels.map((a) => a.genre)).toEqual(['relecture']);
  expect((await page.locator('[data-nb-cartes]').getAttribute('data-nb-cartes'))).toBe(String(cartes.length));
  expect(erreurs).toEqual([]);
});

test('réglages des flashcards : niveaux, relecture automatique, valeurs par défaut', async ({ page }) => {
  await page.goto('/#/reglages/flashcards');
  await page.locator('[data-curseur="general"] [data-segment="1"]').click();
  await expect(page.locator('[data-detail-matiere="bca"]')).toContainText('comme en haut');
  await page.locator('[data-detail-matiere="bca"]').click();
  await expect(page.locator('[data-niveau-matiere="general"]')).toHaveText('Comme en haut (L\'essentiel)');
  await expect(page.locator('[data-niveau-matiere="general"]')).toHaveAttribute('aria-pressed', 'true');
  await fermerReglage(page);
  await page.locator('[data-detail-matiere="anat-tete"]').click();
  await page.locator('[data-niveau-matiere="3"]').click();
  await expect(page.locator('[data-detail-matiere="anat-tete"]')).toContainText('Tout le cours');
  await expect(page.locator('.fen:visible')).toHaveCount(0); // enregistré : le petit choix se ferme
  await page.reload();
  await expect(page.locator('[data-detail-matiere="anat-tete"]')).toContainText('Tout le cours');
  // Deux matières réglées coup sur coup : aucun n'écrase l'autre.
  await page.evaluate(() => { for (const id of ['bca', 'biostat']) { document.querySelector<HTMLElement>(`[data-detail-matiere="${id}"]`)!.click(); document.querySelector<HTMLElement>('[data-niveau-matiere="3"]')!.click(); } });
  await expect(page.locator('[data-detail-matiere="biostat"]')).toContainText('Tout le cours');
  await expect(page.locator('[data-detail-matiere="bca"]')).toContainText('Tout le cours');
  await page.getByRole('button', { name: 'Valeurs par défaut' }).click();
  await page.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('[data-etat-defaut]')).toContainText('remis à leur valeur par défaut');
  await expect(page.locator('[data-detail-matiere="anat-tete"]')).toContainText('comme en haut');
  await expect(page.locator('[data-curseur="general"] [data-segment="2"]')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/#/reglages/fonctions/flashcards');
  const interrupteur = await page.locator('[data-relecture]').elementHandle();
  await page.locator('[data-relecture]').click();
  await expect.poll(() => interrupteur!.evaluate((e) => e.isConnected)).toBe(false); // redessiné une fois le réglage enregistré
  await page.reload();
  await expect(page.locator('[data-relecture]')).not.toBeChecked();
});

test('flashcards : quota du jour de Helium, puis surcharge de tous les modèles : relais, vraie raison, compteur et journal', async ({ page }) => {
  test.setTimeout(150_000); // vraies attentes entre deux essais (10 s, puis 30 s)
  const { g, erreurs } = await preparer(page, true, true);
  await ouvrirDetail(page, 'limites-gemini', '[data-limites="gemini-4-hydrogen"]');
  await page.getByLabel('Par minute gemini-4-hydrogen', { exact: true }).fill('60'); // sans l'attente du débit par minute
  await expect(page.locator('[data-enregistre]')).toBeVisible();
  await aller(page, '#/cours/bca/3');
  g.mode = 'relais';
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-relais]')).toHaveText('Gemini Helium : quota du jour atteint. Gemini 4 Hydrogen prend le relais.');
  await voirBilan(page, { timeout: 30_000 });
  await expect(page.locator('[data-detail-cartes]')).toContainText(/, dont \d+ à étoiles$/);

  g.mode = 'surcharge';
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  await expect(page.locator('[data-avancement]')).toContainText('Google est surchargé, ce n\'est pas ton quota. Gemini 4 Hydrogen : nouvel essai dans 10 s (2 sur 3)…');
  await expect(page.locator('[data-duree]')).toContainText('Durée impossible à prévoir tant que Google est surchargé.');
  await expect(page.locator('[data-rester]')).toContainText('la quitter interrompt la génération');
  const arret = page.locator('[data-erreur-generation="surcharge"]');
  await expect(arret).toContainText('Gemini Helium : quota du jour atteint. Google est surchargé sur Gemini 4 Hydrogen (ce n\'est pas ton quota). Aucun modèle n\'est libre', { timeout: 60_000 });
  expect(g.modeles!.filter((m) => m.includes('lite'))).toEqual([]); // jamais Flash-Lite pour les cartes
  await expect(arret).toContainText(/La génération reprendra toute seule à \d+ h \d+\. Ce qui est déjà fait est gardé/);

  await aller(page, '#/reglages/compte');
  await expect(page.locator('[data-usage="gemini-helium"]')).toContainText(/1 appel .*dont 1 en échec.*épuisé jusqu'à la remise à zéro/);
  await expect(page.locator('[data-usage="gemini-4-hydrogen"]')).toContainText(/dont 3 en échec.*mis de côté jusqu'à \d+ h \d+ \(surchargé chez Google\)/);
  const journal = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.endsWith('pass.journal')).map(([, v]) => v).join());
  expect(journal).toContain('GenerateRequestsPerDayPerProjectPerModel-FreeTier (20) · attente demandée par Google : 31 s');
  expect(journal).toMatch(/gemini-4-hydrogen : code 503 UNAVAILABLE.*essai 3.*demande de \d+ Ko.*chapitre bca:3, morceau 1 sur 1/);
  expect(journal).not.toMatch(/AIza|=== PAGE|Question fictive/);

  g.mode = 'normal';
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Réessayer' }).click(); // sans attendre l'heure
  await expect(page.locator('[data-bilan]')).toBeAttached({ timeout: 30_000 });
  expect((await bilanGarde(page)).remplacees).toBeGreaterThan(0);
  expect(erreurs).toEqual([]);
});

test('flashcards : app quittée pendant une demande : reprise au retour, sans accuser le modèle', async ({ page }) => {
  const { g } = await preparer(page);
  await aller(page, '#/cours/bca/3');
  g.mode = 'lente';
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-relais]')).toHaveText('Modèle utilisé : Gemini Helium.');
  await expect.poll(() => !!g.couper).toBe(true);
  await fermerPanneau(page);
  await verifierZones(page, 'chapitre génération en cours');
  const visible = (etat: string) => page.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, etat);
  await visible('hidden');
  g.mode = 'normal';
  await g.couper!(); // iPadOS coupe la demande en cours
  await expect(page.locator('[data-erreur-generation="interrompue"]')).toContainText('Tu as quitté l\'app : la demande en cours a été coupée. Ce n\'est pas une panne de Gemini.');
  await page.waitForTimeout(6500);
  expect(g.modeles).toHaveLength(1); // rien ne part tant que l'app est cachée
  await visible('visible');
  await voirBilan(page, { timeout: 15_000 });
  await aller(page, '#/reglages/compte');
  await expect(page.locator('[data-usage="gemini-helium"]')).not.toContainText(/en échec|mis de côté/);
});

test('meilleurs modèles épuisés : « Attendre » par défaut, « Continuer avec un modèle moins bon » seulement avec mon accord, jamais Flash-Lite', async ({ page }, info) => {
  const { g, erreurs } = await preparer(page, true, true, true);
  await aller(page, '#/cours/bca/3');
  g.mode = 'principaux-epuises';
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-erreur-generation="attente"]')).toContainText(/Quota du jour atteint pour Gemini Helium et Gemini 4 Hydrogen, reprise (demain|aujourd'hui) vers \d+ h/);
  const choix = page.locator('[data-choix-modele]');
  await expect(choix).toContainText('Tes meilleurs modèles (Gemini Helium et Gemini 4 Hydrogen) ne sont pas disponibles.');
  await expect(choix).toContainText('avec Gemini 3.8 Flash. Les cartes peuvent être moins bonnes.');
  await expect(page.locator('[data-sans-relecture]')).toHaveCount(0); // rien n'est encore écrit
  await page.screenshot({ path: info.outputPath('choix.png') });
  await fermerPanneau(page);
  await verifierZones(page, 'chapitre choix du modèle');
  await choix.getByRole('button', { name: 'Attendre', exact: true }).click();
  await expect(choix).toContainText('C\'est noté, tu n\'as rien d\'autre à faire');
  await page.reload(); // le choix reste proposé après une fermeture, et rien n'est parti tout seul vers un modèle moins bon
  await expect(choix).toContainText('« Attendre » est le choix par défaut');
  expect(g.modeles).toEqual(['gemini-helium', 'gemini-4-hydrogen']);

  await choix.getByRole('button', { name: 'Continuer avec un modèle moins bon' }).click();
  await expect(page.locator('[data-bilan]')).toHaveText('Cartes écrites par Gemini 3.8 Flash', { timeout: 30_000 });
  expect((await bilanGarde(page)).texte).toBe('3 appels à Gemini réussis (3 Gemini 3.8 Flash) et 2 ratés (1 Gemini Helium, 1 Gemini 4 Hydrogen)');
  expect(g.modeles!.filter((m) => m.includes('lite'))).toEqual([]);
  await dansOptions(page, '[data-gerer-cartes]');
  await expect(page.locator('[data-modele-carte]').first()).toHaveText('· écrite par Gemini 3.8 Flash');
  // Pour cette génération seulement : la suivante attend de nouveau mon accord.
  await aller(page, '#/cours/bca/3');
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  await expect(choix).toBeVisible();
  expect(erreurs).toEqual([]);
});

test('relecture impossible : « Voir les cartes sans relecture », marquées « À vérifier : pas relue »', async ({ page }, info) => {
  const { g, erreurs } = await preparer(page);
  await aller(page, '#/cours/bca/3');
  g.mode = 'relecture-impossible';
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await expect(page.locator('[data-erreur-generation="attente"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-choix-modele]')).toHaveCount(0); // aucun modèle moins bon dans le classement
  await expect(page.locator('[data-gerer-cartes]')).toHaveCount(0);
  const bloc = page.locator('[data-sans-relecture]');
  await expect(bloc).toContainText('5 cartes sont écrites, il ne manque que la relecture.');
  await page.reload(); // les cartes écrites sont gardées
  await expect(bloc).toContainText('5 cartes sont écrites');
  await page.screenshot({ path: info.outputPath('sans-relecture.png') });
  await fermerPanneau(page);
  await verifierZones(page, 'chapitre sans relecture');
  await bloc.getByRole('button', { name: 'Voir les cartes sans relecture' }).click();
  await expect(page.locator('[data-bilan]')).toHaveText('Cartes écrites par Gemini Helium');
  expect((await bilanGarde(page)).texte).toBe('2 appels à Gemini réussis (2 Gemini Helium) et 1 raté (1 Gemini Helium)');
  await expect(page.locator('[data-erreur-generation]')).toHaveCount(0);
  await dansOptions(page, '[data-gerer-cartes]');
  await expect(page.locator('[data-signe="a-verifier"]')).toHaveCount(4);
  await expect(page.locator('[data-signe="a-verifier"]').first()).toHaveText(/^À vérifier : .*pas relue/);
  await expect(page.locator('[data-signe="douteuse"]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('cartes.png') });
  expect(g.appels.map((a) => a.genre)).toEqual(['cartes', 'ciblee']); // jamais réécrites
  expect(erreurs).toEqual([]);
});

// Éléments de la page sans test avant la refonte du style (26/12/2026) : créer une seule partie, puis redemander une notion à étoiles sans carte.
test('chapitre en deux parties : « Créer » pour une seule partie, l\'autre reste à créer ; notion à étoiles sans carte : « Réessayer »', async ({ page }) => {
  test.setTimeout(60_000);
  const { g, erreurs } = await preparer(page, true, false, false, true);
  await aller(page, '#/cours/bca/3');
  await fermerPanneau(page);
  await expect(page.locator('[data-bloc-partie]')).toHaveCount(2);
  await expect(page.locator('[data-generer-partie]')).toHaveText(['Créer', 'Créer'], { timeout: 15_000 });
  await verifierZones(page, 'chapitre deux parties à créer');
  await page.locator('[data-generer-partie="1"]').click();
  await expect(page.locator('[data-bilan]')).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('[data-reviser-partie]')).toHaveCount(1); // la partie 1 a ses cartes, la partie 2 rien
  await expect(page.locator('[data-reviser-partie="1"]')).toHaveText('Réviser');
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser');
  await expect(page.locator('.bouton.principal')).toHaveCount(1);
  expect(g.appels.every((a) => !/PARTIE 2/.test(a.texte))).toBe(true);
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  // Une notion restée sans carte (écrite dans la base comme le ferait une génération) : sa carte n'existe pas.
  await page.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open('revision-pass-preview');
    r.onsuccess = () => {
      const t = r.result.transaction(['generations', 'flashcards'], 'readwrite');
      const l = t.objectStore('generations').getAll();
      const cartes = t.objectStore('flashcards').getAll();
      cartes.onsuccess = () => {
        const [x] = l.result;
        const { source, etoiles } = cartes.result.filter((c) => c.etoiles).at(-1);
        for (const c of cartes.result) if (c.source.page === source.page) t.objectStore('flashcards').delete(c.id);
        const f = x.faites.find((y: { page: number }) => y.page === source.page);
        x.manquantes = [{ lot: { partie: f.partie, etape: null, edition: source.edition, fichier: f.fichier, md5: f.md5, pages: [f.page] }, page: f.page, texte: 'Notion oubliée', etoiles }];
        t.objectStore('generations').put(x);
      };
      t.oncomplete = () => { r.result.close(); ok(); };
    };
  }));
  await page.reload();
  await expect(page.locator('[data-manquantes="1"]')).toBeVisible();
  const avant = g.appels.length;
  await expect(page.locator('[data-reessayer-manquantes]')).toBeEnabled();
  await page.locator('[data-reessayer-manquantes]').click();
  await expect.poll(() => g.appels.length, { timeout: 20_000 }).toBeGreaterThan(avant);
  await expect(page.locator('[data-manquantes]')).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

// Audit du 22/12/2026, n° 13 : la page est redessinée à chaque avancée de la génération, jamais sous mon doigt.
for (const cible of ['lien', 'bouton'] as const) test(`page du chapitre pendant une génération : le doigt posé sur le ${cible} n'est pas perdu`, async ({ page }) => {
  const { g } = await preparer(page, true, true);
  await aller(page, '#/cours/bca/3');
  await page.getByRole('button', { name: 'Créer les flashcards' }).click();
  await voirBilan(page, { timeout: 30_000 });
  g.mode = 'relais'; // des appels d'une seconde et demie
  const debut = g.appels.length;
  await dansOptions(page, '[data-refaire]');
  await page.locator('[data-refaire-oui]').click();
  await expect(page.locator('[data-avancement]')).toBeVisible();
  // Juste après un appel : rien ne bouge le temps de poser le doigt, dans « Options » (plusieurs gestes depuis la refonte du style).
  await expect.poll(() => g.appels.length, { timeout: 20_000, intervals: [50] }).toBeGreaterThan(debut);
  await page.waitForTimeout(150);
  const x = page.locator(cible === 'lien' ? '[data-gerer-cartes]' : '[data-cran="3"]');
  await options(page);
  await x.scrollIntoViewIfNeeded();
  const b = (await x.boundingBox())!;
  const tenu = (await x.elementHandle())!;
  const n = g.appels.length;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await expect.poll(() => g.appels.length, { timeout: 20_000 }).toBeGreaterThan(n); // la génération avance pendant que je tiens
  await page.waitForTimeout(500);
  expect(await tenu.evaluate((e) => e.isConnected)).toBe(true);
  await page.mouse.up();
  if (cible === 'lien') {
    await expect(page.locator('[data-ecran="flashcards"]')).toBeVisible();
    expect(await page.evaluate(() => location.hash)).toBe('#/flashcards/bca/3');
    return;
  }
  // L'affichage repart dès que je lâche, même si le bouton garde la sélection : la fin de la génération s'affiche.
  await expect(page.locator('[data-avancement]')).toHaveCount(0, { timeout: 30_000 });
  await voirBilan(page);
  await expect(page.locator('[data-curseur="chapitre"]')).toHaveAttribute('data-valeur', '3');
});

// Test iPad du 23/12/2026 : une bonne réponse, écrite avec des « ; », était signalée « réponse longue ».
test('cartes déjà signalées « réponse longue » à tort : le message s\'en va à l\'ouverture, sans appel à Gemini ni nouvelle sauvegarde', async ({ page }) => {
  let appels = 0;
  await page.route('https://generativelanguage.googleapis.com/**', (r) => { appels++; return r.abort(); });
  await page.goto('/#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toBeVisible();
  const base = (verso: string, id: string) => ({
    id, matiere: 'bca', chapitre: 3, partie: 1, etape: null, paquet: 'cours', recto: `Question ${id} ?`, verso, detail: 1, etoiles: 0, notions: [], source: { fichier: 'f', md5: 'm', page: 2, edition: '2026-2027', extrait: '' },
    etat: 'active', signe: 'a-verifier', raison: 'réponse longue', nouvelle: true, modele: 'gemini-helium', niveauModele: 1, creee: 1, modifiee: null,
  });
  const cartes = [base(Array.from({ length: 3 }, (_, i) => `element fictif numero ${i} avec sa precision`).join(' ; '), 'courte'), base('mot '.repeat(60).trim(), 'longue')];
  const ouvrirBase = (l: object[] | null) => page.evaluate((x) => new Promise<unknown[]>((ok) => {
    const r = indexedDB.open('revision-pass-preview');
    r.onsuccess = () => {
      const t = r.result.transaction('flashcards', x ? 'readwrite' : 'readonly');
      for (const c of x ?? []) t.objectStore('flashcards').put(c);
      const l2 = t.objectStore('flashcards').getAll();
      t.oncomplete = () => { r.result.close(); ok(l2.result); };
    };
  }), l);
  const avant = await ouvrirBase(cartes);
  await page.goto('/#/flashcards/bca/3');
  await page.reload();
  await expect(page.locator('[data-carte="longue"] [data-signe]')).toHaveText('À vérifier : réponse longue');
  await expect(page.locator('[data-carte="courte"]')).toBeVisible();
  await expect(page.locator('[data-carte="courte"] [data-signe]')).toHaveCount(0);
  expect(await ouvrirBase(null)).toEqual(avant); // rien n'est réécrit : pas de fausse « modification en attente »
  expect(appels).toBe(0);
});

// Étape 13 bis, partie 3.
test('cartes préparées d\'avance : rien tout seul en version de test, cachées jusqu\'au cours, puis montrées sans aucun appel, même après avoir rouvert l\'app', async ({ page }, info) => {
  test.setTimeout(150_000);
  const { g, erreurs } = await preparer(page);
  const jour = (n: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(Date.now() + (n * 24 - 4) * 3_600_000);
  const lundi = (iso: string): string => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const cours = (iso: string) => ({ id: `edt:${lundi(iso)}`, valeur: { cours: [{ id: `${iso}T480`, jour: Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000), debut: 480, fin: 28 * 60, genre: 'cours', ue: 'UE inventée', sous: 'Cours', titre: 'Chapitre fictif', prof: '', m: 'bca', ag: true }] } }); // jamais fini, quelle que soit l'heure du test : un CM fini est ajouté tout seul (31/12/2026)
  await ecrireBase(page, { reglages: [cours(jour(1))] });
  await calme(page);
  await page.reload();
  await aller(page, '#/reglages/flashcards');
  await ouvrirReglage(page, 'matieres-stables');
  const fen = page.locator('[data-fenetre="matieres-stables"]');
  await expect(fen).toContainText('Coche d\'abord une matière.');
  await fen.locator('[data-stable="bca"]').click();
  await expect(fen.locator('[data-preparation="a-faire"]')).toContainText('Chapitre fictif');
  await page.waitForTimeout(1500);
  expect(g.appels).toHaveLength(0); // version de test : jamais tout seul
  await expect(fen.locator('[data-preparer]')).toBeEnabled({ timeout: 15_000 });
  await fen.locator('[data-preparer]').click();
  await expect(fen.locator('[data-preparation="prete"]')).toBeVisible({ timeout: 30_000 });
  await fen.locator('[data-preparation]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('avance.png') });
  await fen.locator('[data-stable]').first().scrollIntoViewIfNeeded();
  await fen.evaluate((f) => { for (const e of [f, ...f.querySelectorAll('*')]) e.scrollTop = 0; }); // comme à l'ouverture
  await verifierZones(page, 'cartes préparées d\'avance');
  await fermerReglage(page);
  const appels = g.appels.length;
  const n = (await lireBase(page, 'flashcards')).filter((c) => c.etat === 'preparee').length;
  expect(n).toBeGreaterThan(3);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-ecran="flashcards"], [data-onglet-flashcards]').first()).not.toContainText(`${n} nouvelles`);
  await aller(page, '#/cours/bca/3');
  await expect(page.locator('[data-pages-a-creer]')).toContainText('prêtes d\'avance');
  await expect(page.locator('[data-nb-cartes]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('avance-chapitre.png') });
  await verifierZones(page, 'chapitre, cartes prêtes d\'avance');
  // Le jour du cours, l'app rouverte.
  await expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
  const demain = cours(jour(1)), auj = cours(jour(0));
  auj.valeur.cours[0]!.id = demain.valeur.cours[0]!.id; // le même cours, avancé à aujourd'hui
  await ecrireBase(page, { reglages: demain.id === auj.id ? [auj] : [{ id: demain.id, valeur: { cours: [] } }, auj] });
  await calme(page);
  await page.reload();
  await aller(page, '#/planning');
  await page.locator('[data-cours-edt]').locator('[data-choisir]').click();
  await expect(page.locator('[data-cartes-pretes]')).toHaveAttribute('data-cartes-pretes', String(n));
  await page.screenshot({ path: info.outputPath('avance-jour.png') });
  await verifierZones(page, 'Ma journée, cartes prêtes');
  await page.locator('[data-ajouter-depuis]').click();
  await expect(page.locator('body')).toContainText('déjà prêtes d\'avance pour ces pages');
  await page.screenshot({ path: info.outputPath('avance-ajout.png') });
  await page.locator('[data-valider-cours]').click();
  await expect.poll(async () => (await lireBase(page, 'flashcards')).filter((c) => c.etat === 'active').length).toBe(n);
  expect((await lireBase(page, 'flashcards')).some((c) => c.avance)).toBe(false);
  expect(g.appels).toHaveLength(appels);
  expect(erreurs).toEqual([]);
});
