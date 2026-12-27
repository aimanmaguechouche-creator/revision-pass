import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { verifierZones } from '../tests/aides/zones';
import type { Carte } from '../src/domain/flashcards';

// Zones de toucher, refonte du style livraison 2 A (accueil, onglet Cours, page d'une matière, onglet Flashcards, « Gérer les cartes »), dans chaque état et chaque taille.
// Écrit à partir de e2e/zonesToucher.spec.ts. Outil réutilisable : tests/aides/zones.ts. Les états qui demandent Google ou Gemini sont
// vérifiés dans e2e/flashcards.spec.ts, ceux d'un J dans e2e/planning.spec.ts. Fiches et cartes inventées.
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
const erreurs: string[] = [];
test.afterEach(() => { expect(erreurs).toEqual([]); });
async function preparer(page: Page, lignes: Lignes): Promise<void> {
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|access control/i.test(m.text())) erreurs.push(m.text()); });
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await page.clock.setFixedTime(new Date(MARDI));
  await page.goto('/#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toBeVisible();
  await ecrireBase(page, lignes);
  await page.reload();
}
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); await page.waitForTimeout(80); };
const fiche = (matiere: string, numero: number, partie: number | null, total: number | null, titre: string, plus: Record<string, unknown> = {}, ident: Record<string, unknown> = {}) => {
  const id = `${matiere}-${numero}-${partie ?? 'x'}${String(plus.suffixe ?? '')}`;
  return {
    id, drive: id, canCopy: true, nom: `Fiche fictive ${id}.pdf`, chemin: 'Cours', racine: 'r0', md5: `m${id}`, modifie: '2027-01-02T08:00:00.000Z', taille: 1000, genre: 'fiche', matiere, annee: 'courante',
    statut: 'range', raison: null, identification: { numero, titre, edition: '2026-2027', partie: { n: partie, total, fin: partie !== null && partie === total }, plages: [], ...ident }, confirme: false, lecture: 'texte', modele: null,
    pages: Array.from({ length: 7 }, (_, p) => ({ type: 'tapee', numero: p || null, empreinte: `${id}${p}`, mots: 80, sig: Array.from({ length: 10 }, (_, k) => `${id}x${p}x${k}`).join(' ') })), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 1, ...plus,
  };
};
const video = (id: string, matiere: string, nomAffiche: string) => ({ ...fiche(matiere, 1, null, null, ''), id, drive: id, nom: `${id}.mp4`, genre: 'video', identification: null, pages: null, couverture: false, statut: 'autre', nomAffiche, rattache: 1 });
const carte = (id: string, matiere: string, partie: number, plus: Partial<Carte> = {}): Carte => { const c = carteDe(id, { matiere: matiere as never, partie, ...plus }); return { ...c, source: { ...c.source, fichier: `${matiere}-${c.chapitre}-${partie}`, md5: 'm', page: 3 } }; };
const LONG = 'Un titre de chapitre inventé, volontairement très long, pour vérifier que rien n\'est coupé à l\'écran ni poussé en dehors';


test('zones de toucher 2 A : accueil, onglet Cours, matière, chapitre, Flashcards, Gérer les cartes', async ({ page }) => {
  test.setTimeout(240_000);
  const fiches = [fiche('bca', 1, null, null, 'Un chapitre'), fiche('bca', 2, 1, 2, LONG), fiche('bca', 2, 2, 2, LONG), fiche('biostat', 1, null, null, 'Autre chapitre'), { ...video('v1', 'bca', 'Une vidéo'), rattache: null }, { ...fiche('anat-abdomen', 1, null, null, 'Fond'), genre: 'fond', nomAffiche: 'Un fond' }];
  const cartes = [1, 2].flatMap((p) => [1, 2, 3].map((i) => carte(`b${p}c${i}`, 'bca', p, { chapitre: 2 }))).concat([carte('s1', 'biostat', 1)]);
  await preparer(page, { 'fichiers-drive': fiches as never, flashcards: cartes as never });
  await aller(page, '#/');
  await verifierZones(page, 'accueil');
  await page.locator('[data-nuage]').click();
  await verifierZones(page, 'accueil, état de sauvegarde ouvert');
  await page.locator('[data-nuage]').click();
  await aller(page, '#/cours');
  await verifierZones(page, 'onglet Cours');
  await aller(page, '#/cours/bca');
  await verifierZones(page, 'page matière');
  await page.locator('[data-classer]').first().click();
  await verifierZones(page, 'vidéo à classer, fenêtre');
  await page.keyboard.press('Escape');
  await aller(page, '#/cours/bca/2');
  await verifierZones(page, 'page chapitre');
  await aller(page, '#/cours/anat-abdomen');
  await verifierZones(page, 'page matière sans carte');
  await aller(page, '#/flashcards');
  await verifierZones(page, 'Flashcards');
  await page.locator('[data-puce-matiere="bca"]').click();
  await verifierZones(page, 'Flashcards, matière choisie');
  await page.locator('[data-lancer-chapitre="bca:2"]').click();
  await verifierZones(page, 'Flashcards, chapitre en deux parties');
  await page.keyboard.press('Escape');
  await aller(page, '#/flashcards/gerer');
  await verifierZones(page, 'Gérer les cartes');
  await aller(page, '#/flashcards/bca/2');
  await verifierZones(page, 'cartes d\'un chapitre');
});
