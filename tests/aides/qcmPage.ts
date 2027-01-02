// Le site dans un vrai navigateur avec des annales et des séries inventées (étapes 6 et 7) : Google, le Drive et Gemini sont simulés. Partagé par
// e2e/qcm.spec.ts (ce que le site a lu) et e2e/repondreQcm.spec.ts (répondre aux questions).
import { expect, type Page } from '@playwright/test';
import type { ImageAnnale, PageAnnale } from '../../src/domain/annales';
import { FauxDrive } from './fauxDrive';
import { cinq, couverture, ENONCE, page as feuille, vraiFaux, yDeLigne } from './pagesAnnales';
import { creerPdf } from './pdf';
import { fichier } from './fiches';
import { mettreCle, mettreClient, suivreDossier } from './reglages';

const DOSSIER = 'application/vnd.google-apps.folder', RACINE = '1AbCdEfGhIjKlMnOpQrStUv';
const FAUX_GIS = 'window.google = { accounts: { oauth2: { initTokenClient(cfg) { return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: \'tok\', expires_in: 3600 }), 0); } }; } } } };';
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
export const PIEGE = '<img src=x onerror="window.__xss=1">';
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
  poser(stat, 'ACC Loi inventee corrigé.pdf', pdf([couverture('Loi inventée', 'CORRIGE', 'Biostatistique'), grille(['2012', 'Q2 : E'], ['2012', 'Q3 : B']), feuille(['2012', 'Question 2', ...['A', 'B', 'C', 'D'].map((l) => `${l}. FAUX : e-xx k P(X = k) = k !`), 'E. VRAI'])]));
}
// Livraison 2 : Séances (et une seule avec corrigé), QE des deux années, colle, EBC tout en images ; rangés comme sur le Drive.
const SCAN: PageAnnale = feuille([], { nue: true, images: [{ px: '8x8', x0: 0, y0: 0, x1: 595, y1: 842 }] });
function seriesFictives(drive: FauxDrive) {
  const dossier = (nom: string, parent: string) => drive.ajouter({ name: nom, mimeType: DOSSIER, parents: [parent] }).id;
  const poser = (parent: string, name: string, contenu: Uint8Array) => drive.ajouter({ name, mimeType: 'application/pdf', parents: [parent], contenu });
  const bca = [...drive.fichiers.values()].find((f) => f.name === 'Biologie cellulaire approfondie')!.id, qe = dossier('QE', bca);
  const couv = (role: string, ...l: string[]): PageAnnale => feuille([['Biologie inventée', 200], null, ...l.map((t) => [t, 230] as [string, number]), [role, 260]]);
  const serie = (d: string, nom: string, titre: string[], sujets: string[], reps: string[]): void => {
    poser(d, `${nom} sujet.pdf`, pdf([couv('SUJET', ...titre), ...sujets.map((t, i) => feuille([`${i + 1}. ${t} ${ENONCE}`, ...cinq('un item')]))]));
    if (reps.length) poser(d, `${nom} correc.pdf`, pdf([couv('CORRIGE', ...titre), ...reps.map((x, i) => feuille([`Q${i + 1}`, ...vraiFaux(x)]))]));
  };
  serie(qe, 'Seance 45', ['Séance n°45'], [`Selon ${PIEGE},`, 'Autre sujet,'], ['AC', 'E']);
  serie(qe, 'Seance 46', ['Séance n°46'], ['Un,'], []);
  serie(qe, 'QE 3 Chapitre fictif', ['QCM d\'entraînement', 'Fiche de cours n°3', 'Chapitre fictif'], ['Un,'], ['B']);
  serie(qe, 'Colle 52', ['Colle n°52'], ['Un,'], ['D']);
  poser(bca, 'EBC 91 sujet.pdf', pdf([SCAN])); poser(bca, 'EBC 91 correc.pdf', pdf([SCAN]));
}
// incomplet : un chapitre de plus, dont le corrigé ne donne pas la réponse en clair ; `cherchees` : les demandes « retrouve la réponse dans le corrigé ».
export interface FauxGemini { pages: number; ranges: string[]; incomplet?: boolean; decale?: boolean; associations?: number; cherchees?: string[] } // decale : un chapitre où le sujet dit 3 et 4, le corrigé 4 et 5
function repondreGemini(g: FauxGemini, corps: { contents: { parts: { text?: string; inlineData?: unknown }[] }[] }): unknown {
  const parts = corps.contents.flatMap((c) => c.parts), texte = parts.map((p) => p.text ?? '').join('\n');
  if (texte.startsWith('QUESTIONS\n')) { g.associations = (g.associations ?? 0) + 1; return { associations: [1, 2].map((n) => ({ question: n, correction: n, indice: PIEGE })) }; }
  if (texte.includes('Questions à retrouver dans le corrigé')) {
    (g.cherchees ??= []).push(`${parts.filter((p) => p.inlineData).length} images`);
    return { questions: [{ question: 1, statut: 'trouvee', reponses: 'AD', vrais: '', faux: '', extrait: PIEGE }, { question: 2, statut: 'je ne sais pas', reponses: '', vrais: '', faux: '', extrait: '' }].slice(0, texte.slice(texte.indexOf('Questions à retrouver dans le corrigé')).split('\n').filter((x) => /^\d+\. /.test(x)).length) };
  }
  if (parts.some((p) => p.inlineData)) { // première image : le sujet ; seconde : le corrigé
    const corrige = ++g.pages === 2;
    return { couverture: null, questions: [{ numero: 1, commun: null, enonce: `Scannée ${PIEGE}`, items: [...'ABCDE'].map((lettre) => ({ lettre, texte: corrige ? '' : `item ${lettre}`, vrai: corrige ? lettre === 'B' : null, justification: null })), reponse: null, figure: false, haut: 100, bas: 400 }] };
  }
  const l = texte.slice(texte.indexOf('Questions :')).split('\n').filter((x) => /^\d+\. /.test(x));
  g.ranges.push(...l);
  return { questions: l.map((x, i) => ({ question: i + 1, chapitre: x.includes('Selon') ? 1 : null, sur: x.includes('Selon') })) };
}
export async function preparer(page: Page, g?: FauxGemini): Promise<{ erreurs: string[]; lus: string[]; drive: FauxDrive }> {
  const drive = new FauxDrive(), erreurs: string[] = [], lus: string[] = [];
  annalesFictives(drive);
  if (g && !g.incomplet && !g.decale) seriesFictives(drive);
  if (g?.decale) {
    const acc = [...drive.fichiers.values()].find((f) => f.name === 'ACC Chapitre fictif sujet.pdf')!.parents!, couv = (role: string) => feuille([['Matière inventée', 200], null, ['Annales Classées Corrigées', 200], null, ['Dune inventée – Partie 2/3', 200], ['Les oyats', 230], null, [role, 260]]);
    const poser = (name: string, l: PageAnnale[]) => drive.ajouter({ name, mimeType: 'application/pdf', parents: acc, contenu: pdf(l) });
    poser('ACC Dune inventee sujet.pdf', [couv('SUJET'), feuille(['2024', `3. Trois, ${ENONCE}`, ...cinq('un oyat'), `4. Quatre, ${ENONCE}`, ...cinq('un crabe')])]);
    poser('ACC Dune inventee corrigé.pdf', [couv('CORRIGE'), feuille(['2024', 'Question 4', ...vraiFaux('BE'), 'Question 5', ...vraiFaux('ABDE')])]);
  }
  if (g?.incomplet) {
    const acc = [...drive.fichiers.values()].find((f) => f.name === 'ACC Chapitre fictif sujet.pdf')!.parents!, poser = (name: string, l: PageAnnale[]) => drive.ajouter({ name, mimeType: 'application/pdf', parents: acc, contenu: pdf(l) });
    poser('ACC Loutre inventee sujet.pdf', [couverture('Loutre inventée', 'SUJET'), feuille(['2024', `1. Un, ${ENONCE}`, ...cinq('un')]), feuille(['2024', `2. Deux, ${ENONCE}`, ...cinq('deux')])]);
    poser('ACC Loutre inventee corrigé.pdf', [couverture('Loutre inventée', 'CORRIGE'), feuille(['2024', 'Question 1', 'A. VRAI mais pas pour la raison inventée', 'Question 2', 'Voir le cours inventé.'])]);
  }
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  await page.route('https://generativelanguage.googleapis.com/**', (r) => {
    if (!g) { erreurs.push('appel à Gemini'); return r.abort(); }
    const json = (x: unknown) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(x) }), req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    if (!/enerateContent/.test(req.url())) return json({ models: [{ name: 'models/gemini-helium', displayName: 'Gemini Helium', supportedGenerationMethods: ['generateContent'], inputTokenLimit: 1_000_000, outputTokenLimit: 65_536 }] });
    return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(repondreGemini(g, req.postDataJSON())) }] }, finishReason: 'STOP' }] });
  });
  await page.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const id = /files\/([^/?]+)\?.*alt=media/.exec(req.url())?.[1], nom = id && drive.fichiers.get(id)?.name;
    if (nom && !nom.startsWith('FC') && nom.endsWith('.pdf')) lus.push(nom);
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
  // Le panneau se redessine pendant l'envoi : un toucher au mauvais moment est perdu, on touche encore.
  await expect(async () => { const p = page.locator('.panneau-sauvegarde'); if (await p.isVisible()) await p.getByRole('button', { name: 'Fermer' }).click({ timeout: 1000 }); await expect(p).toBeHidden({ timeout: 500 }); }).toPass({ timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`);
  await expect(page.locator('.fichier')).toHaveCount([...drive.fichiers.values()].filter((f) => f.name.endsWith('.pdf')).length);
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.locator('[data-etat-verif]')).toContainText('Vérifié', { timeout: 60_000 });
  if (g) { await page.goto('/#/reglages/compte'); await mettreCle(page, 'AIza' + 'x'.repeat(35)); await expect(page.locator('[data-modele]').first()).toBeAttached(); }
  return { erreurs, lus, drive };
}
export const aller = (page: Page, ancre: string): Promise<void> => page.evaluate((a) => { location.hash = a; }, ancre);
// L'image affichée : taille, et part des pixels presque blancs (le filigrane gris en laisserait très peu), sombres (le texte) et vides (rien de dessiné).
export const mesurer = (page: Page, sel: string) => page.locator(sel).first().evaluate(async (x) => {
  const i = x as HTMLImageElement, c = document.createElement('canvas');
  await i.decode(); // « visible » veut dire chargée, pas encore décodée
  c.width = i.naturalWidth; c.height = i.naturalHeight;
  const ctx = c.getContext('2d')!; ctx.drawImage(i, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data, n = d.length / 4; let blancs = 0, sombres = 0, vides = 0;
  for (let k = 0; k < d.length; k += 4) { if (d[k + 3]! < 10) vides++; else if (d[k]! > 245) blancs++; else if (d[k]! < 90) sombres++; }
  return { large: c.width, blancs: blancs / n, sombres: sombres / n, vides: vides / n };
});
export const verifierImage = async (page: Page, sel: string): Promise<void> => {
  const m = await mesurer(page, sel);
  expect(m.blancs, JSON.stringify(m)).toBeGreaterThan(0.6);
  expect(m.sombres, JSON.stringify(m)).toBeGreaterThan(0.002); // le texte est bien là
};
