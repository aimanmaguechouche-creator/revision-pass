import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { TAILLES, montrerBoutons, verifierZones, vraiIpad } from '../tests/aides/zones';
import type { Carte } from '../src/domain/flashcards';

// Zones de toucher (refonte du style, 26/12/2026) : le bouton que je vois est celui qui reçoit l'appui, dans chaque état de la page d'un chapitre et
// de la séance de flashcards, et pour la barre du bas partout. Outil réutilisable : tests/aides/zones.ts. Les états qui demandent Google ou Gemini sont
// vérifiés dans e2e/flashcards.spec.ts, ceux d'un J dans e2e/planning.spec.ts. Fiches et cartes inventées.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const BASE = 'revision-pass-preview';
const MARDI = '2027-01-12T18:00:00Z';
const J = Math.floor(Date.parse(MARDI) / 86_400_000);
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
const calme = (page: Page): Promise<void> => page.waitForTimeout(420); // au-delà du délai contre le double appui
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
const PHRASE = 'Cette réponse inventée est une longue phrase : elle décrit un mécanisme imaginaire en plusieurs étapes, avec assez de mots pour remplir plusieurs lignes de la carte. ';
const boutPhrase = (n: number): string => PHRASE.repeat(n).trim();

// ---- page d'un chapitre ----------------------------------------------------------------------------------------------------------
const bandeauMaj = (page: Page, visible: boolean): Promise<void> => page.evaluate((v) => {
  const b = document.querySelector<HTMLElement>('.bandeau-maj')!; b.hidden = !v;
}, visible);

test('zones de toucher : chapitre à plusieurs parties, « Options », téléchargements, vidéos, bandeau de mise à jour', async ({ page }) => {
  test.setTimeout(120_000);
  const fiches = [1, 2, 3, 4, 5].map((p) => fiche('bca', 1, p, 6, LONG));
  const cartes = [1, 2, 3].flatMap((p) => [1, 2, 3, 4].map((i) => carte(`p${p}c${i}`, 'bca', p, { etoiles: i === 1 ? 2 : 0, detail: i === 4 ? 3 : 1 })));
  await preparer(page, {
    'fichiers-drive': [...fiches, video('v1', 'bca', 'Cours filmé inventé, première séance'), video('v2', 'bca', 'Cours filmé inventé, un nom de vidéo beaucoup plus long que les autres')], flashcards: cartes as never,
    'niveaux-cartes': [{ id: 'p1c1', h: [[J - 9, 1, 1]] }, { id: 'p1c2', h: [[J - 9, 2, 2]] }, { id: 'p2c1', h: [[J - 1, 4, 7]] }],
    lignes: [1, 2].map((n) => ({ id: `l${n}`, m: 'bca', c: 1, titre: LONG, j0: J - 3, pages: [{ fichier: `bca-1-${n}`, md5: `mbca-1-${n}`, ed: '2026-2027', de: 2, a: 7 }], ed: '2026-2027', dif: 'moyen', long: 'moyenne', attente: false, cree: n })),
    jours: [1, 2].map((n) => ({ id: `l${n}:0`, ligne: `l${n}`, r: 0, etat: 'fait', d: J - 3, s: 67, f: [2, 3], ct: 'normal', prev: 30 })),
  });
  await aller(page, '#/cours/bca/1');
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser');
  await expect(page.locator('[data-bloc-partie]')).toHaveCount(5);
  await expect(page.locator('[data-dues-partie]')).toHaveText(['2 à revoir', '2 nouvelles', '3 nouvelles']);
  await expect(page.locator('[data-a-revoir]')).toHaveText('2 à revoir aujourd\'hui, 6 nouvelles');
  await expect(page.locator('[data-resultats]')).toContainText('moyenne de 2 cours');
  await verifierZones(page, 'chapitre');
  await bandeauMaj(page, true);
  await verifierZones(page, 'chapitre avec bandeau de mise à jour');
  await page.locator('[data-options]').click();
  await verifierZones(page, 'chapitre options et bandeau');
  await bandeauMaj(page, false);
  await verifierZones(page, 'chapitre options');
  await page.locator('[data-cran="1"]').click();
  await expect(page.locator('[data-cran="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-curseur-defaut]')).toBeVisible(); // la fenêtre reste ouverte
  await verifierZones(page, 'chapitre options comme la matière');
  await page.locator('[data-fenetre="options"] [data-fermer-fenetre]').click();
  await expect(page.locator('[data-fenetre="options"]')).toBeHidden();
  await page.locator('[data-telecharger]').click();
  await verifierZones(page, 'chapitre téléchargements');
  await page.mouse.click(5, 400); // un appui à côté ferme, et n'ouvre rien d'autre
  await expect(page.locator('[data-fenetre="telecharger"]')).toBeHidden();
  await expect(page).toHaveURL(/#\/cours\/bca\/1$/);
  await page.locator('[data-plus-video]').first().click();
  await verifierZones(page, 'chapitre vidéo points');
  await page.locator('[data-fenetre^="video"] [data-renommer]:visible').click();
  await expect(page.locator('[data-champ-nom]')).toBeFocused();
  await verifierZones(page, 'chapitre vidéo renommer');
  await page.locator('[data-annuler-nom]').click();
  await expect(page.locator('[data-champ-nom]')).toHaveCount(0);
  await expect(page.locator('[data-video]').first()).toContainText('Cours filmé inventé, première séance');
  // Mentions courtes dans l'en-tête, détail dans « Options ».
  await expect(page.locator('[data-incomplete]')).toBeVisible();
  await expect(page.locator('[data-edition]')).toHaveText('édition 2026-2027');
  await page.locator('[data-options]').click();
  await expect(page.locator('[data-detail-incomplete]')).toBeVisible();
  await page.keyboard.press('Escape');
  // « Lire » d'une partie et « Lire la fiche » mènent au lecteur, à la bonne page.
  await expect(page.locator('[data-partie="2"]')).toHaveAttribute('href', '#/cours/bca/1/lire/bca-1-2/2');
  await expect(page.locator('[data-lire]')).toHaveAttribute('href', /^#\/cours\/bca\/1\/lire\/bca-1-\d/);
  // Séance commencée : « Reprendre » avec la place exacte, pour le chapitre et pour une partie.
  await aller(page, '#/flashcards');
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser-partie="1"]').click();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-niveau="3"]').click();
  await expect(page.locator('[data-place]')).toContainText('2 sur 3');
  await aller(page, '#/cours/bca/1');
  await expect(page.locator('[data-reviser-partie="1"]')).toHaveText('Reprendre (2 sur 3)');
  await verifierZones(page, 'chapitre séance commencée');
});

test('zones de toucher : sans carte, une seule partie, fonds de schéma, génération arrêtée, fiche à choisir, deux fiches du même numéro', async ({ page }) => {
  test.setTimeout(120_000);
  const lot = { partie: 1, etape: null, edition: '2026-2027', fichier: 'biophysique-1-1', md5: 'mbiophysique-1-1', pages: [2, 3] };
  const travail = { lots: [], total: 1, etape: 'relecture', essais: 0, appels: { 1: 1, 2: 0, 3: 0 }, cartes: 2, pages: 2, parties: [1], debut: 1, erreur: { code: 'attente', message: 'Quota du jour atteint.', reprise: Date.parse('2027-01-13T08:00:00Z') } };
  const modele = (id: string, niveau: number) => ({ id, niveau });
  await preparer(page, {
    'fichiers-drive': [
      fiche('anat-tete', 1, 1, 1, 'Os inventés'), { ...fiche('anat-tete', 1, 1, 1, ''), id: 'fond1', drive: 'fond1', nom: '1. Os inventés.pdf', genre: 'fond', identification: null, statut: 'autre' }, video('v3', 'anat-tete', 'Une seule vidéo inventée'),
      fiche('biophysique', 1, 1, 1, 'Ondes imaginaires'), fiche('biophysique', 2, 1, 1, 'Optique imaginaire'),
      fiche('biostat', 3, null, null, 'Lois fictives', { annee: 'precedente', suffixe: 'p' }, { edition: '2025-2026' }), fiche('biostat', 3, null, null, 'Loi fictive', { annee: 'ancienne', suffixe: 'a' }, { edition: '2024-2025' }),
      fiche('reproduction', 5, null, null, 'Membranes fictives', { annee: 'precedente', suffixe: 'p' }, { edition: '2025-2026' }), fiche('reproduction', 5, null, null, 'Noyau inventé'),
    ],
    flashcards: [...[1, 2].map((i) => carte(`g${i}`, 'biophysique', 1, { etat: 'en-relecture' })), ...[1, 2].map((i) => carte(`m${i}`, 'biophysique', 1, { chapitre: 2 })), ...[1, 2].map((i) => carte(`b${i}`, 'biostat', 1, { chapitre: 3 }))] as never,
    generations: [{ id: 'biophysique:1', matiere: 'biophysique', chapitre: 1, faites: [], lectures: {}, bilans: [], manquantes: [], travail },
      { id: 'biophysique:2', matiere: 'biophysique', chapitre: 2, faites: [2, 3, 4, 5, 6, 7].map((p) => ({ partie: 1, fichier: 'biophysique-2-1', md5: 'mbiophysique-2-1', page: p, sig: null })), lectures: {}, travail: null,
        bilans: [{ date: 1, cartes: 2, pages: 6, appels: { 1: 3, 2: 0, 3: 0 }, rates: 0 }], manquantes: [1, 2].map((k) => ({ lot: { ...lot, fichier: 'biophysique-2-1' }, page: 3, texte: `Notion inventée ${k}`, etoiles: k })) }],
    reglages: [{ id: 'gemini', valeur: { classement: [modele('gemini-4-hydrogen', 1), modele('gemini-3.8-flash', 2)] } }],
  });
  await aller(page, '#/cours/anat-tete/1');
  await expect(page.locator('.grand-nombre')).toHaveText('Pas encore de cartes');
  await expect(page.locator('[data-manque-gemini="cle"]')).toBeVisible();
  await expect(page.locator('[data-resultats]')).toHaveCount(0);
  await verifierZones(page, 'chapitre sans carte');
  await aller(page, '#/cours/biophysique/1');
  await expect(page.locator('[data-erreur-generation]')).toBeVisible();
  await verifierZones(page, 'chapitre génération arrêtée');
  await aller(page, '#/cours/biophysique/2');
  await expect(page.locator('[data-manquantes="2"]')).toBeVisible();
  await verifierZones(page, 'chapitre notions sans carte');
  await page.locator('[data-options]').click();
  await expect(page.locator('[data-profil]')).toBeVisible();
  await verifierZones(page, 'chapitre options biophysique');
  await page.locator('[data-profil]').selectOption('cours');
  await expect.poll(() => page.evaluate(async (nom) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(nom); r.onsuccess = () => ok(r.result); });
    const l = await new Promise<{ valeur: { profils?: Record<string, string> } }[]>((ok) => { const r = db.transaction('reglages').objectStore('reglages').getAll(); r.onsuccess = () => ok(r.result); });
    db.close();
    return l.map((x) => x.valeur?.profils?.['biophysique:2']).filter(Boolean);
  }, BASE)).toEqual(['cours']);
  await aller(page, '#/cours/biostat/3');
  await expect(page.locator('[data-cocher-fiche]')).toBeVisible();
  await page.locator('[data-savoir-plus] summary').click();
  await verifierZones(page, 'chapitre fiche à cocher');
  await page.locator('[data-version="2024-2025"]').click();
  await expect(page.locator('[data-sommeil]')).toBeVisible();
  await verifierZones(page, 'chapitre fiche à cocher avec sommeil');
  await aller(page, '#/cours/reproduction/5');
  await expect(page.locator('[data-meme-cours]')).toBeVisible();
  await verifierZones(page, 'chapitre deux fiches du même numéro');
  await aller(page, '#/cours/bca/77');
  await verifierZones(page, 'chapitre absent', { barreSeule: true });
});

// Une partie est un PDF ; ses morceaux n'ont jamais de lettre, seulement leurs pages (demande du 26/12/2026).
test('parties : un bouton par morceau de pages, aucune lettre, blocs de même hauteur, dernier bouton en bas', async ({ page }) => {
  test.setTimeout(60_000);
  const debut = fiche('bca', 1, 1, 2, 'Tissus inventés'), cumul = fiche('bca', 1, 1, 2, 'Tissus inventés', { suffixe: 'b', ajoute: 2, modifie: '2027-01-04T08:00:00.000Z' });
  const suite = fiche('x', 1, 9, 9, '').pages.slice(1, 6).map((p, i) => ({ ...p, numero: 7 + i }));
  const vieux = (n: number) => fiche('bca', 2, n, 2, 'Cellules inventées', { annee: 'precedente', suffixe: 'v' }, { edition: '2025-2026' });
  await preparer(page, {
    'fichiers-drive': [debut, { ...cumul, pages: [...debut.pages, ...suite] }, fiche('bca', 1, 2, 2, 'Tissus inventés'), fiche('bca', 2, 1, 2, 'Cellules inventées'), vieux(1), vieux(2)],
    flashcards: [1, 2, 3].map((i) => carte(`c${i}`, 'bca', 1)) as never,
  });
  await aller(page, '#/cours/bca/1');
  const lire = page.locator('[data-partie]');
  await expect(lire).toHaveText(['p. 2 à 7', 'p. 8 à 12', 'p. 2 à 7']);
  expect(await lire.evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')))).toEqual(['Lire la partie 1, pages 2 à 7', 'Lire la partie 1, pages 8 à 12', 'Lire la partie 2, pages 2 à 7']);
  await expect(lire.nth(1)).toHaveAttribute('href', /\/8$/);
  await expect(page.locator('[data-bloc-partie] strong')).toHaveText(['Partie 1', 'Partie 2']);
  await expect(page.locator('[data-dues-partie]')).toHaveText(['3 nouvelles']);
  await expect(page.locator('[data-a-revoir]')).toHaveText('3 nouvelles');
  const couleur = (sel: string): Promise<string> => page.locator(sel).first().evaluate((e) => getComputedStyle(e).color);
  expect([await couleur('[data-partie] svg'), await couleur('[data-reviser-partie] svg')]).toEqual(['rgb(143, 220, 255)', 'rgb(255, 156, 201)']);
  await expect(page.locator('[data-reviser] svg')).toHaveCount(1); // triangle de lecture
  const blocs = (await page.locator('[data-bloc-partie]').evaluateAll((l) => l.map((x) => { const r = x.getBoundingClientRect(), d = [...x.querySelectorAll('.bouton')].at(-1)!.getBoundingClientRect(); return { haut: r.top, hauteur: r.height, bas: r.bottom, dernier: d.bottom, seul: d.width > r.width - 40 }; })));
  expect([blocs[0]!.haut, blocs[0]!.hauteur]).toEqual([blocs[1]!.haut, blocs[1]!.hauteur]);
  expect(blocs[0]!.seul).toBe(true); // « Réviser » prend toute sa ligne
  expect(blocs.map((b) => Math.round(b.bas - b.dernier))[0]).toBe(15); // 14 px et le bord
  await verifierZones(page, 'chapitre parties en morceaux');
  await aller(page, '#/cours/bca/2'); // la partie 2 n'est pas encore arrivée cette année
  await expect(lire).toHaveText(['p. 2 à 7', 'p. 2 à 72025-2026']);
  await expect(lire.nth(1)).toHaveAttribute('aria-label', 'Lire la partie 2, pages 2 à 7, fiche 2025-2026');
  await verifierZones(page, 'chapitre partie de l\'an dernier');
});

// Demande du 26/12/2026 : un troisième morceau passait seul à la ligne et prenait toute la largeur.
test('boutons de pages : toujours la même largeur, de 1 à 5 morceaux', async ({ page }) => {
  test.setTimeout(60_000);
  // Des versions cumulatives d'une même partie : chacune ajoute des pages.
  const fiches = [1, 2, 3, 4, 5].flatMap((p) => {
    const l = [] as ReturnType<typeof fiche>[];
    let pages = fiche('bca', 1, p, 5, 'Tissus inventés').pages;
    for (let m = 1; m <= p; m++) {
      if (m > 1) { const d = pages.length; pages = [...pages, ...fiche('x', 1, 10 * p + m, 9, '').pages.slice(1, m === 2 ? 6 : 1 + m).map((x, i) => ({ ...x, numero: d + 1 + i }))]; }
      l.push({ ...fiche('bca', 1, p, 5, 'Tissus inventés', { suffixe: String(m), ajoute: m, modifie: `2027-01-0${m}T08:00:00.000Z` }), pages });
    }
    return l;
  });
  await preparer(page, { 'fichiers-drive': fiches });
  await aller(page, '#/cours/bca/1');
  await expect(page.locator('[data-bloc-partie]')).toHaveCount(5);
  type Mesure = { n: number; largeurs: number; coupe: boolean; petit: boolean };
  // La page se redessine une fois après son ouverture : des boutons déjà retirés de la page n'ont plus de taille, il faut mesurer ceux qui les remplacent.
  const lignes = async (): Promise<Mesure[]> => { for (;;) { const m = await mesurer(); if (m) return m; } };
  const mesurer = (): Promise<Mesure[] | null> => page.locator('.partie-pages').evaluateAll((l) => l.some((x) => !x.isConnected) ? null : l.map((x) => {
    const b = [...x.querySelectorAll<HTMLElement>('.bouton')], r = b.map((y) => y.getBoundingClientRect());
    return { n: b.length, parLigne: r.filter((y) => Math.abs(y.top - r[0]!.top) < 2).length, largeurs: new Set(r.map((y) => Math.round(y.width))).size, coupe: b.some((y) => y.scrollWidth > y.clientWidth || y.scrollHeight > y.clientHeight), petit: r.some((y) => y.height < 44 || y.width < 44) };
  }));
  expect(await lignes()).toEqual([[1, 1], [2, 2], [3, 3], [4, 2], [5, 3]].map(([n, parLigne]) => ({ n, parLigne, largeurs: 1, coupe: false, petit: false })));
  await page.setViewportSize({ width: 375, height: 700 });
  await page.waitForTimeout(300);
  for (const x of await lignes()) expect(x).toMatchObject({ largeurs: 1, coupe: false, petit: false });
  await page.setViewportSize({ width: 1210, height: 834 });
  await page.locator('.parties').evaluate((e) => e.scrollIntoView());
  await verifierZones(page, 'chapitre un à cinq morceaux');
});

test('« Télécharger » : une rangée par fichier, 60 % de la hauteur au plus, à droite et au milieu', async ({ page }) => {
  await preparer(page, { 'fichiers-drive': [1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => fiche('bca', 1, p, 9, LONG)) });
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-telecharger]').click();
  const f = page.locator('[data-fenetre="telecharger"]');
  let r = (await f.boundingBox())!;
  expect(r.width).toBe(480);
  expect(r.height).toBeLessThanOrEqual(834 * 0.6 + 1);
  expect(Math.round(1210 - r.x - r.width)).toBe(28); // la marge de la page
  expect(Math.abs(r.y + r.height / 2 - 417)).toBeLessThan(2);
  const rangee = await f.locator('li').first().evaluate((l) => [...l.children].map((x) => { const y = x.getBoundingClientRect(); return { milieu: Math.round(y.top + y.height / 2), l: Math.round(y.width), h: Math.round(y.height), texte: x.textContent }; }));
  expect(rangee).toHaveLength(3);
  expect(rangee.slice(1).map(({ l, h, texte }) => ({ l, h, texte }))).toEqual([{ l: 44, h: 44, texte: '' }, { l: 44, h: 44, texte: '' }]);
  expect(Math.abs(rangee[0]!.milieu - rangee[1]!.milieu)).toBeLessThan(2);
  await expect(f.locator('.fichier-nom').first()).not.toContainText('.pdf');
  await expect(f.locator('[data-telecharger-fichier]').first()).toHaveAttribute('aria-label', /^Télécharger « .*\.pdf »$/);
  await expect(f.locator('[data-ouvrir-drive-fichier]').first()).toHaveAttribute('aria-label', /^Ouvrir « .*\.pdf » dans le Drive$/);
  await expect(f.locator('[data-etat-fichier]').first()).toHaveText('Pas disponible'); // pas de Drive dans ce test
  await page.setViewportSize({ width: 375, height: 700 });
  await page.waitForTimeout(300);
  r = (await f.boundingBox())!;
  expect(Math.abs(r.x + r.width / 2 - 375 / 2)).toBeLessThan(2); // étroit : au milieu
});

// Bug vu sur l'iPad (26/12/2026) : « Télécharger » ouvert, une autre app, retour, et la fenêtre était en bas, en partie dehors. En arrière-plan, iPadOS
// change la taille de la page (il prend ses photos dans les deux sens), et la page n'est pas toujours prévenue du dernier changement.
test('fenêtre ouverte, app quittée puis reprise : elle est restée à sa place, entière', async ({ page }) => {
  const fiches = [1, 2, 3, 4, 5, 6].map((p) => fiche('bca', 1, p, 6, LONG));
  await preparer(page, { 'fichiers-drive': fiches });
  await aller(page, '#/cours/bca/1');
  for (const [bouton, id] of [['[data-telecharger]', 'telecharger'], ['[data-options]', 'options']] as const) {
    await page.locator('.centre').evaluate((e) => { e.scrollTop = 0; });
    await page.locator(bouton).click();
    const boite = page.locator(`[data-fenetre="${id}"]`);
    const place = await boite.boundingBox();
    const avant = page.viewportSize()!;
    await page.evaluate(() => { (window as never as { muet: boolean }).muet = false; window.addEventListener('resize', (e) => { if ((window as never as { muet: boolean }).muet) e.stopImmediatePropagation(); }, true); });
    await page.setViewportSize({ width: 834, height: 1210 });
    await page.waitForTimeout(300);
    await page.evaluate(() => { (window as never as { muet: boolean }).muet = true; });
    await page.setViewportSize(avant);
    await page.waitForTimeout(300);
    expect(await boite.boundingBox(), id).toEqual(place);
    const r = (await boite.boundingBox())!;
    expect(r.y >= 0 && r.y + r.height <= avant.height && r.x >= 0 && r.x + r.width <= avant.width, `${id} entière`).toBe(true);
    await page.locator(`[data-fenetre="${id}"] [data-fermer-fenetre]`).click();
  }
});

// ---- séance ----------------------------------------------------------------------------------------------------------------------
const VARIEES = [
  carte('s1', 'biophysique', 1, { recto: 'Quelle est la formule inventée ?', verso: '$\\frac{a \\times b}{c^2}$', etoiles: 3, paquet: 'formules' }),
  carte('s2', 'biophysique', 1, { recto: 'Combien de vertèbres imaginaires ?', verso: 'Douze' }),
  carte('s3', 'biophysique', 1, { recto: boutPhrase(1), verso: boutPhrase(2), signe: 'douteuse', raison: 'question inventée trop vague' }),
  carte('s4', 'biophysique', 1, { recto: boutPhrase(2), verso: boutPhrase(14), signe: 'a-verifier' }),
  carte('s5', 'biophysique', 2, { recto: 'Quels sont les quatre éléments de cette liste inventée ?', verso: '- premier élément fictif\n- deuxième élément fictif, un peu plus long\n- troisième élément\n- quatrième élément fictif' }),
];
test('zones de toucher : séance, carte courte, formule, très longue, juste après le retournement, tours, bilan, états sans carte', async ({ page }) => {
  test.setTimeout(150_000);
  await preparer(page, { 'fichiers-drive': [fiche('biophysique', 1, 1, 2, LONG), fiche('biophysique', 1, 2, 2, LONG)], flashcards: VARIEES as never });
  await aller(page, '#/cours/biophysique/1');
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-annuler-reponse]')).toBeDisabled();
  const total = VARIEES.length;
  for (let i = 1; i <= total; i++) {
    await expect(page.locator('[data-place]')).toContainText(`${i} sur ${total}`);
    const id = (await page.locator('[data-carte-seance]').getAttribute('data-carte-seance'))!;
    await verifierZones(page, `séance question ${id}`);
    await calme(page);
    const avant = await page.locator('.seance-bas').boundingBox();
    await page.locator('[data-voir-reponse]').click();
    // Pendant le retournement (0,3 s) : les niveaux répondent déjà, la carte qui tourne ne les recouvre jamais.
    const pendant = await page.evaluate(() => [...document.querySelectorAll('[data-niveau]')].map((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + 4, r.top + 4)); }));
    expect(pendant).toEqual([true, true, true, true]);
    await calme(page);
    expect(await page.locator('.seance-bas').boundingBox()).toEqual(avant); // les boutons ne changent pas de hauteur
    await verifierZones(page, `séance réponse ${id}`);
    if (i === 3) {
      await page.locator('[data-modifier]').click();
      await verifierZones(page, 'séance modifier');
      await page.locator('[data-annuler-carte]').click();
      await calme(page);
    }
    await expect(page.locator('.figee')).toHaveCount(0);
    await page.locator(`[data-niveau="${i === 2 ? 1 : 3}"]`).click();
  }
  await expect(page.locator('[data-reussies]')).toHaveText('4 réussies, 1 à refaire');
  await verifierZones(page, 'séance fin de tour');
  await calme(page);
  await page.locator('[data-tour-suivant]').click();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-supprimer]').click();
  await expect(page.locator('[data-remettre]')).toBeVisible();
  await verifierZones(page, 'séance carte supprimée');
  await calme(page);
  await page.locator('[data-remettre]').click();
  await expect(page.locator('[data-cote="recto"]')).toBeVisible();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-fin-seance]')).toBeVisible();
  await verifierZones(page, 'séance bilan');
  await aller(page, '#/flashcards/bca/9/seance');
  await expect(page.locator('[data-rien]')).toBeVisible();
  await verifierZones(page, 'séance rien à réviser');
});

test('de vrais appuis, au centre et près d\'un bord : une seule action à chaque fois', async ({ page }) => {
  await preparer(page, { 'fichiers-drive': [fiche('biophysique', 1, 1, 1, 'Ondes imaginaires')], flashcards: VARIEES.slice(0, 3) as never });
  const taper = async (sel: string, ou: 'centre' | 'bord'): Promise<void> => {
    await expect(page.locator(sel)).toBeVisible();
    let r = await page.locator(sel).boundingBox();
    while (!r) r = await page.locator(sel).boundingBox(); // l'écran se redessinait
    await page.touchscreen.tap(ou === 'centre' ? r.x + r.width / 2 : r.x + r.width - 5, ou === 'centre' ? r.y + r.height / 2 : r.y + r.height - 5);
  };
  const seances = (): Promise<Record<string, unknown>[]> => page.evaluate(async (nom) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(nom); r.onsuccess = () => ok(r.result); });
    const l = await new Promise<Record<string, unknown>[]>((ok) => { const r = db.transaction('seances').objectStore('seances').getAll(); r.onsuccess = () => ok(r.result as Record<string, unknown>[]); });
    db.close();
    return l.filter((s) => s.id !== 'derniere');
  }, BASE);
  await aller(page, '#/cours/biophysique/1');
  // « Options » : ouvert puis fermé ; un niveau touché une fois.
  await taper('[data-options]', 'bord');
  await expect(page.locator('[data-fenetre="options"]')).toBeVisible();
  await taper('[data-cran="3"]', 'bord');
  await expect(page.locator('[data-cran="3"]')).toHaveAttribute('aria-pressed', 'true');
  await taper('[data-fenetre="options"] [data-fermer-fenetre]', 'bord');
  await expect(page.locator('[data-fenetre="options"]')).toBeHidden();
  await taper('[data-reviser]', 'bord');
  await expect(page.locator('[data-place]')).toContainText('1 sur 3');
  await expect.poll(async () => (await seances()).length).toBe(1);
  let n = 0;
  for (const [ou, niveau] of [['bord', 3], ['centre', 1], ['bord', 4]] as const) {
    await calme(page);
    await taper('[data-voir-reponse]', ou);
    await expect(page.locator('[data-cote="verso"]')).toBeVisible();
    await calme(page);
    await taper(`[data-niveau="${niveau}"]`, ou);
    n++;
    await expect.poll(async () => (await seances())[0]!.faits).toBe(n); // une réponse, une seule
  }
  await calme(page);
  await expect(page.locator('[data-reussies]')).toHaveText('2 réussies, 1 à refaire');
  await montrerBoutons(page);
  await calme(page);
  await taper('[data-annuler-reponse]', 'bord');
  await expect(page.locator('[data-place]')).toContainText('3 sur 3');
  await calme(page);
  await taper('[data-niveau="4"]', 'centre');
  await calme(page);
  await taper('[data-tour-suivant]', 'bord');
  await expect(page.locator('[data-place]')).toContainText('Tour 2');
  expect(await seances()).toHaveLength(1);
  // La barre du bas, au bord d'un onglet ; un appui sur la carte la retourne aussi.
  await calme(page);
  await taper('[data-carte-seance]', 'bord');
  await expect(page.locator('[data-cote="verso"]')).toBeVisible();
  await taper('[data-plein-ecran]', 'bord');
  await expect(page.locator('[data-nav="qcm"]')).toBeHidden(); // plein écran
  await calme(page);
  await montrerBoutons(page);
  await calme(page);
  await taper('[data-nav="qcm"]', 'bord');
  await expect(page).toHaveURL(/#\/qcm$/);
});

test('barre du bas : sur tous les écrans, dans toutes les tailles', async ({ page }) => {
  test.setTimeout(90_000);
  await preparer(page, { 'fichiers-drive': [fiche('bca', 1, 1, 1, 'Cellules inventées')], flashcards: [carte('c1', 'bca', 1)] as never });
  for (const e of ['accueil', 'planning', 'agenda', 'cours', 'cours/bca', 'flashcards', 'flashcards/bca/1', 'qcm', 'carnet', 'moyennes', 'reglages/cours', 'reglages/planning', 'reglages/flashcards', 'reglages/sauvegardes']) {
    await aller(page, `#/${e}`);
    await verifierZones(page, `écran ${e}`, { barreSeule: true });
    if (e === 'accueil') { // 52 px plus la marge de l'iPad ; onglets de 104 × 46
      const mesures = () => page.evaluate(() => { const n = document.querySelector('.nav')!.getBoundingClientRect(), o = document.querySelector('[data-nav="cours"]')!.getBoundingClientRect(); return [n.height, o.width, o.height, document.querySelector('.milieu')!.getBoundingClientRect().bottom === n.top]; });
      expect(await mesures()).toEqual([52, 104, 46, true]);
      await vraiIpad(page, true);
      expect(await mesures()).toEqual([72, 104, 46, true]);
      await vraiIpad(page, false);
    }
  }
  // Largeurs entre les deux : onglets jamais sous le nuage ni l'engrenage.
  for (const width of [1366, 1180, 1133, 1024, 1001, 1000, 834, 761, 760, 700]) {
    await page.setViewportSize({ width, height: TAILLES.paysage.height });
    await verifierZones(page, `largeur ${width}`, { barreSeule: true, tailles: ['paysage'] });
  }
});
