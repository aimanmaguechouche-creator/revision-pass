import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import type { Carte } from '../src/domain/flashcards';
import { fermerFenetre, options } from '../tests/aides/chapitre';
import { autreEtat, montrerBoutons, verifierZones } from '../tests/aides/zones';
import { ouvrirReglage } from '../tests/aides/reglages';
import { sansRetourAccueil } from '../tests/aides/reouverture';

// Étape 10 : réviser les flashcards dans le vrai navigateur, au format de l'iPad, sans réseau ni compte Google : tout doit marcher hors ligne.
// Cartes et chapitres fictifs, écrits directement dans la base ; l'heure de l'app est simulée (`page.clock`).
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const BASE = 'revision-pass-preview';
const MARDI = '2027-01-12T18:00:00Z';
const PIEGE = '<img src=x onerror="window.__xss=1">';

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
const lireBase = (page: Page, store: string): Promise<Record<string, unknown>[]> => page.evaluate(async ([nom, s]) => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(nom!); r.onsuccess = () => ok(r.result); });
  const l = await new Promise<Record<string, unknown>[]>((ok) => { const r = db.transaction(s!).objectStore(s!).getAll(); r.onsuccess = () => ok(r.result as Record<string, unknown>[]); });
  db.close();
  return l;
}, [BASE, store] as const);
const fiche = (n: number, partie: number, total: number, matiere = 'bca') => ({
  id: `f${n}p${partie}`, drive: `f${n}p${partie}`, canCopy: true, nom: `Chapitre fictif ${n} ${partie}sur${total}.pdf`, chemin: 'Matière fictive/Cours', racine: 'r0', md5: `m${n}${partie}`, modifie: '2027-01-02T08:00:00.000Z', taille: 1000, genre: 'fiche', matiere, annee: null,
  statut: 'range', raison: null, identification: { numero: n, titre: `Chapitre fictif ${n}`, edition: '2026-2027', partie: { n: partie, total, fin: partie === total }, plages: [] }, confirme: false, lecture: 'texte', modele: null,
  pages: Array.from({ length: 6 }, (_, p) => ({ type: 'tapee', numero: p || null, empreinte: `${n}${partie}${p}`, mots: 80, sig: Array.from({ length: 10 }, (_, k) => `s${n}x${partie}x${p}x${k}`).join(' ') })), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 1,
});
const carte = (id: string, plus: Partial<Carte> = {}): Carte => { const c = carteDe(id, plus); return { ...c, source: { ...c.source, fichier: `f${c.chapitre}p${c.partie}`, md5: `m${c.chapitre}${c.partie}`, page: 3 } }; };
const erreurs: string[] = [];
async function preparer(page: Page, cartes: Carte[], plus: Lignes = {}, quand = MARDI): Promise<void> {
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|access control/i.test(m.text())) erreurs.push(m.text()); });
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await page.clock.setFixedTime(new Date(quand));
  await page.goto('/#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toBeVisible();
  const fiches = [...new Map(cartes.map((c) => [c.source.fichier, fiche(c.chapitre, c.partie, Math.max(...cartes.filter((x) => x.chapitre === c.chapitre && x.matiere === c.matiere).map((x) => x.partie)), c.matiere)])).values()];
  await ecrireBase(page, { flashcards: cartes as unknown as Record<string, unknown>[], 'fichiers-drive': fiches, ...plus });
  await page.reload();
  await expect(page.locator('[data-bloc-chapitres]')).toBeVisible();
}
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); };
const calme = (page: Page): Promise<void> => page.waitForTimeout(420); // au-delà du délai contre le double appui
async function repondre(page: Page, niveau: number): Promise<void> {
  const id = await page.locator('[data-carte-seance]').getAttribute('data-carte-seance');
  await calme(page);
  if (await page.locator('[data-voir-reponse]').count()) { await page.locator('[data-voir-reponse]').click(); await calme(page); }
  const avant = (await lireBase(page, 'seances')).find((s) => s.id === 'derniere')?.carte;
  await page.locator(`[data-niveau="${niveau}"]`).click();
  if (avant !== id) await expect.poll(async () => (await lireBase(page, 'seances')).find((s) => s.id === 'derniere')?.carte).toBe(id);
  await expect(page.locator('[data-cote="verso"]')).toHaveCount(0);
}
const place = (page: Page) => page.locator('[data-place]');
const finTour = (page: Page) => page.locator('[data-fin-tour] [data-reussies]');
async function refaire(page: Page, texte: string): Promise<void> {
  await expect(page.locator('[data-tour-suivant]')).toHaveText(texte);
  await calme(page);
  await page.locator('[data-tour-suivant]').click();
}
const retours = (page: Page): Promise<string[]> => page.locator('[data-retour-niveau]').allTextContents();
const dix = Array.from({ length: 10 }, (_, i) => carte(`c${i + 1}`));
test.afterEach(() => { expect(erreurs).toEqual([]); });

test('réviser un chapitre : bouton principal, carte retournée, prochains retours, app fermée puis reprise sur la même carte', async ({ page }, info) => {
  await preparer(page, [carte('c1', { etoiles: 3, recto: `Question ${PIEGE} ?`, verso: `Réponse ${PIEGE} : $\\frac{a}{b}$` }), ...dix.slice(1, 5)]);
  await aller(page, '#/cours/bca/1');
  const reviser = page.locator('[data-reviser]');
  await expect(reviser).toHaveText('Réviser');
  await expect(reviser).toHaveClass(/principal/);
  await expect(page.locator('.bouton.principal')).toHaveCount(1);
  await expect(page.locator('[data-gerer-cartes]')).toBeHidden(); // rangé dans « Options »
  await expect(page.locator('[data-lire]')).not.toHaveClass(/principal/); // un seul bouton principal
  await options(page);
  expect((await reviser.boundingBox())!.height).toBeGreaterThan((await page.locator('[data-gerer-cartes]').boundingBox())!.height + 8);
  await fermerFenetre(page);
  await page.screenshot({ path: info.outputPath('chapitre.png') });
  await reviser.click();

  await expect(place(page)).toHaveText('Tour 1 · 1 sur 5');
  await expect(page.locator('.seance-recto')).toHaveText(`Question ${PIEGE} ?`);
  await expect(page.locator('.seance-verso')).toHaveCount(0); // la réponse n'est pas dans la page avant d'être demandée
  await expect(page.locator('[data-niveau]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('recto.png') });
  await calme(page);
  await page.locator('[data-carte-seance]').click(); // toucher la carte la retourne
  expect(await retours(page)).toEqual(['demain', 'dans 2 jours', 'dans 4 jours', 'dans 7 jours']);
  await expect(page.locator('.carte-tournante.posee')).toBeVisible();
  await expect(page.locator('.seance-verso [data-formule="dessinee"]')).toBeVisible();
  await expect(page.locator('.face')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  await page.screenshot({ path: info.outputPath('verso.png') });
  await calme(page);
  await page.locator('[data-niveau="4"]').click();
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 5');
  await expect(page.locator('[data-carte-seance="c2"]')).toBeVisible();
  await repondre(page, 1);
  await expect(page.locator('[data-seance-infos]')).toContainText('1 carte à revoir au tour suivant');
  expect((await lireBase(page, 'niveaux-cartes')).map((s) => [s.id, (s.h as number[][]).map((e) => e.slice(1))])).toEqual([['c1', [[4, 7]]], ['c2', [[1, 1]]]]);

  // App fermée en pleine séance : l'adresse est la même, la carte aussi.
  await page.reload();
  await expect(place(page)).toHaveText('Tour 1 · 3 sur 5');
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre (3 sur 5)');
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  for (let k = 0; k < 3; k++) await repondre(page, 3);
  // Fin du tour 1, puis la carte notée 1 : quoi que je réponde, elle revient demain.
  await expect(finTour(page)).toHaveText('4 réussies, 1 à refaire');
  await page.screenshot({ path: info.outputPath('fin-tour.png') });
  await refaire(page, 'Refaire la carte');
  await expect(page.locator('[data-carte-seance="c2"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 2 · 1 sur 1');
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  expect(await retours(page)).toEqual(['demain', 'demain', 'demain', 'demain']);
  await expect(page.locator('[data-note-jour]')).toHaveText('Déjà notée « Pas du tout » aujourd\'hui : la moins bonne note du jour fixe la date.');
  await calme(page);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-fin-seance="5"]')).toBeVisible();
  await expect(page.locator('[data-tours]')).toHaveText('4 réussies du premier coup · 2 tours');
  expect(await page.locator('[data-bilan-niveau] .niveau-compte').allTextContents()).toEqual(['1', '0', '3', '1']);
  await page.screenshot({ path: info.outputPath('fin.png') });
  await page.locator('[data-fini]').click();
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser');
  await aller(page, '#/flashcards/bca/1');
  await expect(page.locator('[data-carte="c2"] [data-maitrise="1"]')).toHaveText('Pas du tout · revient le 13 janvier');
  await expect(page.locator('[data-carte="c1"] [data-maitrise="4"]')).toHaveText('Tout à fait · revient le 19 janvier');
});

test('double appui : la réponse de la carte suivante n\'est jamais montrée, un niveau n\'est compté qu\'une fois', async ({ page }) => {
  await preparer(page, dix.slice(0, 4));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await calme(page);
  // Double appui sur « Voir la réponse » : le second tombe sur un bouton de niveau.
  const b = (await page.locator('[data-voir-reponse]').boundingBox())!;
  const [x, y] = [b.x + b.width * 0.1, b.y + b.height / 2];
  await page.mouse.click(x, y); await page.mouse.click(x, y);
  await expect(page.locator('[data-niveau]')).toHaveCount(4);
  await calme(page);
  expect(await lireBase(page, 'niveaux-cartes')).toEqual([]);
  // Triple appui sur un niveau : une seule réponse, et la carte suivante reste côté question.
  await page.mouse.click(x, y); await page.mouse.click(x, y); await page.mouse.click(x, y);
  await expect(page.locator('[data-carte-seance="c2"]')).toBeVisible();
  await calme(page);
  await expect(page.locator('.seance-verso')).toHaveCount(0);
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 4');
  expect((await lireBase(page, 'niveaux-cartes')).map((s) => s.id)).toEqual(['c1']);
});

test('annuler la dernière réponse : pendant la séance, après une réouverture, et après la fin', async ({ page }) => {
  await preparer(page, dix.slice(0, 3));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-annuler-reponse]')).toBeDisabled();
  await repondre(page, 4);
  await repondre(page, 1); // erreur de doigt
  await page.reload();
  await calme(page);
  await montrerBoutons(page);
  await page.locator('[data-annuler-reponse]').click();
  await expect(page.locator('[data-carte-seance="c2"]')).toHaveAttribute('data-cote', 'verso'); // je l'ai déjà vue : je peux la noter tout de suite
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 3');
  await expect(page.locator('[data-annuler-reponse]')).toBeDisabled(); // la dernière seulement
  expect((await lireBase(page, 'niveaux-cartes')).map((s) => s.id)).toEqual(['c1']);
  await repondre(page, 3);
  await repondre(page, 3);
  await expect(page.locator('[data-fin-seance="3"]')).toBeVisible();
  // Séance finie, app fermée : le bilan est toujours là avec l'annulation ; elle est aussi dans l'onglet.
  await page.reload();
  await expect(page.locator('[data-fin-seance="3"] ~ *, [data-annuler-reponse]').first()).toBeVisible();
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-derniere-reponse]')).toContainText('Dernière réponse : Maîtrisé · Question fictive c3 ?');
  await page.locator('[data-annuler-reponse]').click();
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 1 · 3 sur 3');
});

test('modifier et supprimer pendant la séance ; la carte supprimée sort, « Remettre la carte » la rend ; texte gardé si l\'app se ferme', async ({ page }) => {
  await preparer(page, dix.slice(0, 4));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await repondre(page, 3);
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-modifier]').click();
  await page.locator('[data-champ-verso]').fill('Réponse corrigée');
  await page.reload();
  await expect(page.locator('[data-champ-verso]')).toHaveValue('Réponse corrigée'); // app fermée en route
  await page.locator('[data-enregistrer-carte]').click();
  await expect(page.locator('.seance-verso')).toHaveText('Réponse corrigée');
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 4');
  await calme(page);
  await page.locator('[data-supprimer]').click();
  await expect(page.locator('[data-message-seance]')).toContainText('Carte supprimée');
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 3');
  await page.locator('[data-remettre]').click();
  await expect(page.locator('[data-carte-seance="c2"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 4');
  // Une carte déjà notée, supprimée puis restaurée depuis la corbeille, retrouve son niveau.
  await aller(page, '#/flashcards/bca/1');
  await page.locator('[data-carte="c1"] [data-supprimer]').click();
  await expect(page.locator('[data-carte="c1"]')).toHaveCount(0);
  await aller(page, '#/reglages/sauvegardes');
  await page.locator('[data-voir-corbeille="corbeille"]').click();
  await page.locator('[data-supprimee="c1"]').getByRole('button', { name: 'Restaurer' }).click();
  await aller(page, '#/flashcards/bca/1');
  await expect(page.locator('[data-carte="c1"] [data-maitrise="3"]')).toBeVisible();
  // Toutes les cartes qui restent sont supprimées : la séance se termine d'elle-même.
  await aller(page, '#/flashcards/bca/1/seance');
  for (let k = 0; k < 3; k++) { await calme(page); await page.locator('[data-voir-reponse]').click(); await calme(page); await page.locator('[data-supprimer]').click(); }
  await expect(page.locator('[data-fin-seance="1"]')).toBeVisible();
});

test('dernière carte supprimée : « Remettre la carte » la rend dans la même séance', async ({ page }) => {
  await preparer(page, dix.slice(0, 2));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await repondre(page, 3);
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-supprimer]').click();
  await expect(page.locator('[data-fin-seance="1"]')).toBeVisible();
  await page.locator('[data-remettre]').click();
  await expect(page.locator('[data-carte-seance="c2"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 2');
  // Supprimée pour de bon : la séance est terminée en quittant l'écran.
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-supprimer]').click();
  await page.locator('[data-fini]').click();
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser');
  await expect.poll(async () => (await lireBase(page, 'seances')).filter((s) => s.id !== 'derniere').map((s) => [s.faits, s.fin !== null])).toEqual([[1, true]]);
});

test('une seule carte, notée « Pas du tout » : elle revient au tour suivant, côté question', async ({ page }) => {
  await preparer(page, dix.slice(0, 1));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await repondre(page, 1);
  await expect(finTour(page)).toHaveText('0 réussie, 1 à refaire');
  for (const tour of [2, 3]) {
    await refaire(page, 'Refaire la carte');
    await expect(page.locator('[data-carte-seance="c1"]')).toHaveAttribute('data-cote', 'recto');
    await expect(page.locator('.seance-verso')).toHaveCount(0);
    await expect(place(page)).toHaveText(`Tour ${tour} · 1 sur 1`);
    if (tour === 2) await repondre(page, 2);
  }
  await repondre(page, 4);
  await expect(page.locator('[data-fin-seance="1"]')).toBeVisible();
  await page.locator('[data-nouvelle-seance]').click();
  await expect(page.locator('[data-carte-seance="c1"]')).toHaveAttribute('data-cote', 'recto');
});

// Décision de l'utilisateur du 23/12/2026 : je ne m'arrête que lorsque toutes les cartes sont réussies.
test('les tours : fin de tour, app fermée au milieu et à la fin d\'un tour, double appui sur « Refaire les 3 cartes », bilan', async ({ page }, info) => {
  await preparer(page, dix.slice(0, 5));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  for (const n of [1, 4, 2, 3]) await repondre(page, n);
  await expect(page.locator('[data-seance-infos]')).toHaveText('2 cartes à revoir au tour suivant');
  // Double appui sur le niveau de la dernière carte du tour : l'écran de fin de tour ne se fait pas toucher.
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  const n1 = (await page.locator('[data-niveau="1"]').boundingBox())!;
  for (let k = 0; k < 3; k++) await page.mouse.click(n1.x + n1.width / 2, n1.y + n1.height / 2);
  await expect(page.locator('[data-fin-tour="1"] h2')).toHaveText('Tour 1 terminé');
  await expect(finTour(page)).toHaveText('2 réussies, 3 à refaire');
  await expect(page.locator('[data-tour-suivant]')).toHaveClass(/principal grand/);
  await expect(page.locator('[data-terminer]')).toHaveText('Terminer');
  // App fermée sur cet écran, puis quittée : rien ne se termine tout seul.
  await page.reload();
  await expect(finTour(page)).toHaveText('2 réussies, 3 à refaire');
  await page.screenshot({ path: info.outputPath('fin-tour.png') });
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre (3 cartes à refaire)');
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-a-reprendre="bca:1"] button')).toHaveText('Reprendre (3 cartes à refaire)');
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  await expect(finTour(page)).toHaveText('2 réussies, 3 à refaire');
  // Double appui : un seul tour commence, la première carte reste côté question.
  await calme(page);
  await page.locator('[data-tour-suivant]').dblclick();
  await expect(place(page)).toHaveText('Tour 2 · 1 sur 3');
  await calme(page);
  await expect(page.locator('[data-carte-seance="c1"]')).toHaveAttribute('data-cote', 'recto');
  await expect(page.locator('.seance-verso')).toHaveCount(0);
  await repondre(page, 3);
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  await page.reload(); // app fermée au milieu du tour 2
  await expect(place(page)).toHaveText('Tour 2 · 2 sur 3');
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  expect(await retours(page)).toEqual(['demain', 'dans 2 jours', 'dans 2 jours', 'dans 2 jours']);
  await expect(page.locator('[data-note-jour]')).toHaveText('Déjà notée « Partiellement » aujourd\'hui : la moins bonne note du jour fixe la date.');
  await expect(page.locator('.carte-tournante.posee')).toBeVisible();
  await page.screenshot({ path: info.outputPath('tour-2.png') });
  await repondre(page, 4);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-lancer-chapitre="bca:1"]')).toContainText('Reprendre (tour 2, 3 sur 3)');
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  await repondre(page, 2);
  await expect(page.locator('[data-fin-tour="2"] h2')).toHaveText('Tour 2 terminé');
  await expect(finTour(page)).toHaveText('2 réussies, 1 à refaire');
  await refaire(page, 'Refaire la carte');
  await repondre(page, 4);
  await expect(page.locator('[data-fin-seance="5"]')).toBeVisible();
  expect(await page.locator('[data-bilan-niveau] .niveau-compte').allTextContents()).toEqual(['2', '1', '1', '1']); // les notes du tour 1
  await expect(page.locator('[data-tours]')).toHaveText('2 réussies du premier coup · 3 tours');
  await page.screenshot({ path: info.outputPath('bilan.png') });
  const jour = Date.UTC(2027, 0, 12) / 86_400_000;
  expect((await lireBase(page, 'niveaux-cartes')).map((x) => x.h)).toEqual([[[jour, 1, 1]], [[jour, 4, 7]], [[jour, 2, 2]], [[jour, 3, 4]], [[jour, 1, 1]]]);
});

test('les tours, annuler : à la fin d\'un tour, puis sur la première carte du suivant, la dernière carte du tour revient', async ({ page }) => {
  await preparer(page, dix.slice(0, 3));
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  for (const n of [1, 4, 2]) await repondre(page, n);
  await calme(page);
  await montrerBoutons(page);
  await page.locator('[data-annuler-reponse]').click();
  await expect(page.locator('[data-carte-seance="c3"]')).toHaveAttribute('data-cote', 'verso');
  await expect(place(page)).toHaveText('Tour 1 · 3 sur 3');
  expect((await lireBase(page, 'niveaux-cartes')).map((x) => x.id)).toEqual(['c1', 'c2']);
  await repondre(page, 1);
  await refaire(page, 'Refaire les 2 cartes');
  await expect(place(page)).toHaveText('Tour 2 · 1 sur 2');
  await page.reload();
  await calme(page);
  await montrerBoutons(page);
  await page.locator('[data-annuler-reponse]').click();
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 1 · 3 sur 3');
  await repondre(page, 4); // finalement réussie
  await expect(finTour(page)).toHaveText('2 réussies, 1 à refaire');
});

test('les tours : cartes supprimée, modifiée ou refaite entre deux tours ; toutes parties, la séance se termine', async ({ page }) => {
  await preparer(page, dix.slice(0, 4));
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  for (const n of [1, 2, 1, 4]) await repondre(page, n);
  await expect(finTour(page)).toHaveText('1 réussie, 3 à refaire');
  await aller(page, '#/flashcards/bca/1');
  await page.locator('[data-carte="c1"] [data-supprimer]').click();
  await page.locator('[data-carte="c2"] [data-modifier]').click();
  await page.locator('[data-champ-verso]').fill('Réponse corrigée');
  await page.locator('[data-enregistrer-carte]').click();
  await expect(page.locator('[data-champ-verso]')).toHaveCount(0);
  // c3 refaite par « Refaire les flashcards » : l'ancienne est archivée, la nouvelle a un autre identifiant.
  await ecrireBase(page, { flashcards: [{ ...dix[2]!, etat: 'archivee' }, carte('n3')] as unknown as Record<string, unknown>[] });
  await aller(page, '#/flashcards/bca/1/seance');
  await page.reload();
  await expect(finTour(page)).toHaveText('1 réussie, 1 à refaire');
  await refaire(page, 'Refaire la carte');
  await expect(page.locator('[data-carte-seance="c2"]')).toHaveAttribute('data-cote', 'recto');
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('.seance-verso')).toHaveText('Réponse corrigée');
  await calme(page);
  await page.locator('[data-niveau="1"]').click();
  await expect(page.locator('[data-fin-tour="2"]')).toBeVisible();
  await aller(page, '#/flashcards/bca/1');
  await page.locator('[data-carte="c2"] [data-supprimer]').click();
  await expect(page.locator('[data-carte="c2"]')).toHaveCount(0);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-a-reprendre]')).toHaveCount(0);
  await expect(page.locator('[data-lancer-chapitre="bca:1"]')).toHaveAttribute('data-seance', 'commencer');
  await expect(page.locator('[data-lancer-chapitre="bca:1"]')).not.toContainText('Reprendre');
});

test('les tours : dernière carte du tour supprimée, l\'écran de fin de tour propose de la remettre', async ({ page }) => {
  await preparer(page, dix.slice(0, 2));
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  await repondre(page, 1);
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await calme(page);
  await page.locator('[data-supprimer]').click();
  await expect(finTour(page)).toHaveText('0 réussie, 1 à refaire');
  await calme(page);
  await page.locator('[data-remettre]').click();
  await expect(page.locator('[data-carte-seance="c2"]')).toHaveAttribute('data-cote', 'recto');
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 2');
});

test('les tours, « Terminer » : au milieu du tour 2 et à la fin d\'un tour, les notes sont gardées ; paquet par matière, même règle', async ({ page }) => {
  await preparer(page, dix.slice(0, 3));
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  for (const n of [1, 2, 4]) await repondre(page, n);
  await refaire(page, 'Refaire les 2 cartes');
  await repondre(page, 4);
  const notes = await lireBase(page, 'niveaux-cartes');
  await calme(page);
  await montrerBoutons(page);
  await page.locator('[data-terminer]').click();
  await expect(page.locator('[data-fin-seance="3"]')).toBeVisible();
  await expect(page.locator('[data-tours]')).toHaveText('1 réussie du premier coup · 2 tours');
  expect(await lireBase(page, 'niveaux-cartes')).toEqual(notes);
  await page.locator('[data-fini]').click();
  await expect(page.locator('[data-a-reprendre]')).toHaveCount(0);
  // Deux jours plus tard : c1 et c2 sont dues.
  await page.clock.setFixedTime(new Date('2027-01-14T18:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await page.locator('[data-reviser-matiere="bca"]').click();
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 2');
  await repondre(page, 2);
  await repondre(page, 1);
  await refaire(page, 'Refaire les 2 cartes');
  await expect(place(page)).toHaveText('Tour 2 · 1 sur 2');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-a-reprendre="bca"] button')).toHaveText('Reprendre (tour 2, 1 sur 2)');
  await page.locator('[data-a-reprendre="bca"] button').click();
  await repondre(page, 3);
  await repondre(page, 1);
  await calme(page);
  await montrerBoutons(page);
  await page.locator('[data-terminer]').click();
  await expect(page.locator('[data-tours]')).toHaveText('Aucune réussie du premier coup · 2 tours');
});

test('J éclair : arrêt à 20 minutes au milieu du tour 2', async ({ page }) => {
  const jour = Date.UTC(2027, 0, 12) / 86_400_000;
  await preparer(page, dix.slice(0, 3), { 'niveaux-cartes': ['c1', 'c2', 'c3'].map((id) => ({ id, h: [[jour - 1, 1, 1]] })) });
  await page.locator('[data-reviser-eclair]').click();
  for (const n of [1, 1, 3]) await repondre(page, n);
  await refaire(page, 'Refaire les 2 cartes');
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await page.clock.setFixedTime(new Date('2027-01-12T18:20:30Z'));
  await calme(page);
  await page.locator('[data-niveau="1"]').click();
  await expect(page.locator('[data-fin-seance="3"]')).toBeVisible();
  await expect(page.locator('[data-tours]')).toHaveText('1 réussie du premier coup · 2 tours');
  await expect(page.locator('[data-fin-eclair]')).toHaveText('Les 20 minutes sont passées.');
  await expect(page.locator('[data-gardees]')).toHaveCount(0); // toutes ont été vues
});

test('séance commencée avec la version d\'avant les tours : elle continue, sans perdre de réponse', async ({ page }) => {
  const jour = Date.UTC(2027, 0, 12) / 86_400_000;
  const t = Date.parse(MARDI) - 600_000;
  await preparer(page, dix.slice(0, 5), {
    'niveaux-cartes': [{ id: 'c1', h: [[jour, 1, 1]] }, { id: 'c2', h: [[jour, 2, 2]] }, { id: 'c3', h: [[jour, 3, 4]] }],
    seances: [{ id: 'v1', g: 'chapitre', m: 'bca', c: 1, p: null, jour, debut: t, dernier: t + 60_000, file: ['c4', 'c1', 'c5'], revoir: ['c1'], faits: 3, niv: [1, 1, 1, 0], ms: 60_000, fin: null }],
  });
  await expect(page.locator('[data-a-reprendre="bca:1"] button')).toHaveText('Reprendre (4 sur 5)');
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  await expect(page.locator('[data-carte-seance="c4"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 1 · 4 sur 5');
  await repondre(page, 4);
  await repondre(page, 4);
  await expect(finTour(page)).toHaveText('3 réussies, 2 à refaire');
  await refaire(page, 'Refaire les 2 cartes');
  await repondre(page, 3);
  await repondre(page, 3);
  expect(await page.locator('[data-bilan-niveau] .niveau-compte').allTextContents()).toEqual(['1', '1', '1', '2']);
  expect((await lireBase(page, 'niveaux-cartes')).map((x) => x.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
});

test('carte douteuse : la raison, qui peut contenir la réponse, ne s\'affiche qu\'au verso', async ({ page }) => {
  await preparer(page, [carte('c1', { signe: 'douteuse', raison: 'la réponse serait plutôt zêta' }), carte('c2')]);
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-signe]')).toHaveText('Douteuse');
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('.face.dos [data-signe]')).toHaveText('Douteuse : la réponse serait plutôt zêta');
});

test('second onglet en lecture seule : la séance le dit, rien n\'est noté', async ({ context, page }) => {
  await preparer(page, dix.slice(0, 2));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await repondre(page, 3);
  const second = await context.newPage();
  await second.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  await second.clock.setFixedTime(new Date(MARDI));
  await second.goto('/#/flashcards/bca/1/seance');
  await expect(second.locator('[data-carte-seance="c2"]')).toBeVisible();
  await expect(second.locator('[data-lecture-seule]')).toContainText(/autre onglet|lecture seule/i);
  await verifierZones(second, 'séance lecture seule');
  await calme(second);
  await second.locator('[data-voir-reponse]').click();
  await expect(second.locator('[data-niveau="4"]')).toBeDisabled();
  await aller(second, '#/flashcards');
  await expect(second.locator('[data-lancer-chapitre="bca:1"]')).toBeDisabled();
});

// Trouvé par le relecteur le 23/12/2026 : ces deux boutons remettaient le chronomètre de la séance à zéro sans rien écrire.
test('temps de la séance : celui passé avant « Carte correcte » ou « Supprimer » reste compté', async ({ page }) => {
  await preparer(page, [carte('c1', { signe: 'douteuse' }), ...dix.slice(1, 4)]);
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  let t = Date.parse(MARDI);
  const passer = async (s: number): Promise<void> => { t += s * 1000; await page.clock.setFixedTime(new Date(t)); };
  const toucher = async (cible: string): Promise<void> => { await calme(page); await page.locator(cible).click(); };
  await toucher('[data-voir-reponse]');
  await passer(40);
  await toucher('[data-carte-correcte]');
  await expect(page.locator('[data-signe]')).toHaveCount(0);
  await passer(10);
  await toucher('[data-niveau="4"]');
  await expect(page.locator('[data-carte-seance="c2"]')).toBeVisible();
  await toucher('[data-voir-reponse]');
  await passer(30);
  await toucher('[data-supprimer]');
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  await passer(10);
  await repondre(page, 4);
  expect((await lireBase(page, 'seances')).find((s) => s.id !== 'derniere')!.ms).toBe(90_000);
});

// Retour de l'utilisateur après un essai sur l'iPad (23/12/2026) : toucher un chapitre ouvrait la liste de ses 171 cartes.
test('onglet Flashcards : trois blocs, un appui sur un chapitre lance sa séance ou la reprend, et on y revient', async ({ page }, info) => {
  await preparer(page, [...dix.slice(0, 3), carte('c4', { chapitre: 2 }), carte('c5', { chapitre: 2, partie: 2 }), carte('c6', { chapitre: 2, partie: 2 }), carte('v1', { matiere: 'biostat', chapitre: 3 })]);
  await expect(page.locator('[data-ecran="flashcards"] h2')).toHaveText(['J éclair', 'À réviser aujourd\'hui', 'Tous les chapitres']);
  await expect(page.locator('.fc-eclair > h2')).toHaveText('J éclair');
  await expect(page.locator('[data-bloc-chapitres] .puce-matiere')).toHaveText(['Biomarqueurs', 'Biostat', 'Biophysique', 'Reproduction', 'BioCell', 'Abdomen', 'Tronc', 'Tête et cou']); // l'ordre des matières du cahier
  await page.locator('[data-puce-matiere="biostat"]').click();
  await expect(page.locator('[data-chapitres-matiere="biostat"] [data-lancer-chapitre]')).toHaveCount(1);
  await page.locator('[data-puce-matiere="bca"]').click();
  await expect(page.locator('[data-puce-matiere="bca"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-a-jour]')).toContainText('Tu es à jour');
  await expect(page.locator('[data-a-jour]')).toContainText('Aucune carte à revoir aujourd\'hui');
  const ligne = page.locator('[data-lancer-chapitre="bca:1"]');
  await expect(ligne).toContainText('Chapitre fictif 1');
  await expect(ligne.locator('.numero-chap')).toHaveText('1');
  await expect(ligne).toContainText('3 cartes');
  expect((await ligne.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // Double appui : une seule séance, à la première carte, jamais la liste des cartes.
  await ligne.dblclick();
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 3');
  await expect(page.locator('[data-carte-seance="c1"]')).toHaveAttribute('data-cote', 'recto');
  await expect(page.locator('[data-carte]')).toHaveCount(0);
  // Quittée sans répondre : aucune trace.
  await expect(page.locator('[data-quitter]')).toHaveText('Flashcards');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await page.locator('[data-puce-matiere="bca"]').click(); // la matière montrée est celle qui a des cartes à revoir
  await expect(ligne).toHaveAttribute('data-seance', 'commencer');
  await expect(page.locator('[data-a-reprendre]')).toHaveCount(0);
  await ligne.click();
  await repondre(page, 4);
  await page.reload(); // app fermée : la séance sait toujours d'où elle vient
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 3');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-seance-commencee]')).toHaveAttribute('data-a-reprendre', 'bca:1');
  await expect(page.locator('[data-seance-commencee]')).toContainText('2 sur 3');
  await expect(page.locator('[data-a-reprendre="bca:1"] button')).toHaveText('Reprendre (2 sur 3)');
  await expect(ligne).toContainText('Reprendre (2 sur 3)');
  await page.screenshot({ path: info.outputPath('onglet-blocs.png'), fullPage: true });
  await ligne.click();
  await expect(page.locator('[data-carte-seance="c2"]')).toBeVisible();
  await calme(page);
  await montrerBoutons(page);
  await page.locator('[data-terminer]').click();
  await expect(page.locator('[data-fini]')).toHaveText('Retour aux flashcards');
  await page.locator('[data-fini]').click();
  await expect(page.locator('[data-bloc-chapitres]')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe('#/flashcards');
  // Chapitre en plusieurs parties : une seule, au choix.
  await page.locator('[data-lancer-chapitre="bca:2"]').click(); // plusieurs parties : une petite fenêtre
  await expect(page.locator('[data-reviser-chapitre="bca:2"]')).toContainText('Tout le chapitre, 3 cartes');
  await page.locator('[data-parties-seance] [data-reviser-partie="2"]').click();
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 2');
  await expect(page.locator('h1')).toHaveText('2. Chapitre fictif 2, partie 2');
  await repondre(page, 4);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-a-reprendre="bca:2:2"]')).toContainText('2. Chapitre fictif 2, partie 2');
  await page.locator('[data-lancer-chapitre="bca:2"]').click();
  await expect(page.locator('[data-parties-seance] [data-reviser-partie="2"]')).toContainText('Reprendre (2 sur 2)');
});

test('séance lancée depuis la page du chapitre : on y revient ; reprise depuis l\'onglet, on revient à l\'onglet', async ({ page }) => {
  await preparer(page, dix.slice(0, 3));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await repondre(page, 4);
  await expect(page.locator('[data-quitter]')).toHaveText('Page du chapitre');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-reviser]')).toHaveText('Reprendre (2 sur 3)');
  await aller(page, '#/flashcards');
  await page.locator('[data-a-reprendre="bca:1"] button').click();
  await expect(place(page)).toHaveText('Tour 1 · 2 sur 3');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  expect(await page.evaluate(() => location.hash)).toBe('#/flashcards');
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await calme(page);
  await montrerBoutons(page);
  await page.locator('[data-terminer]').click();
  await page.locator('[data-fini]').click();
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser');
});

test('« Gérer les cartes » : discret, tout en bas de l\'onglet, puis le choix du chapitre ; aucun autre chemin vers la liste', async ({ page }, info) => {
  await preparer(page, [...dix.slice(0, 3), carte('c4', { chapitre: 2 })]);
  await expect(page.locator('[data-ecran="flashcards"] a[href^="#/flashcards/bca"]')).toHaveCount(0);
  const gerer = page.locator('[data-gerer-cartes]');
  await expect(gerer).toHaveText('Gérer les cartes');
  await expect(page.locator('[data-ecran="flashcards"] .entete [data-gerer-cartes]')).toBeVisible(); // bouton simple, dans l'en-tête
  await gerer.click();
  await expect(page.locator('h1')).toHaveText('Gérer les cartes');
  await page.screenshot({ path: info.outputPath('gerer.png') });
  await page.locator('[data-cartes-chapitre="bca:1"]').click(); // la matière choisie au départ est la première qui a des cartes
  await expect(page.locator('[data-carte]')).toHaveCount(3);
  await page.locator('[data-carte="c1"] [data-supprimer]').click();
  await expect(page.locator('[data-carte]')).toHaveCount(2);
  await expect(page.locator('[data-carte="c2"] [data-modifier]')).toBeVisible();
  await page.locator('[data-retour]').click();
  await expect(page.locator('h1')).toHaveText('Gérer les cartes');
  await page.locator('[data-retour]').click();
  await expect(page.locator('[data-lancer-chapitre="bca:1"]')).toContainText('2 cartes');
});

test('cartes « Douteuse » et « À vérifier » : en tête de la première séance, « Carte correcte » les valide sans rien changer d\'autre', async ({ page }, info) => {
  await preparer(page, [...dix.slice(0, 2), carte('c3', { signe: 'a-verifier', raison: 'pas relue' }), carte('c4', { signe: 'douteuse', raison: 'ambiguë' })]);
  await expect(page.locator('[data-lancer-chapitre="bca:1"]')).toContainText('2 à vérifier');
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  await expect(page.locator('[data-carte-seance="c4"] [data-signe]')).toHaveText('Douteuse');
  await expect(page.locator('[data-carte-correcte]')).toHaveCount(0); // après avoir vu la réponse seulement
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('.carte-tournante.posee .face-bas button')).toHaveText(['Carte correcte', 'Modifier', 'Supprimer']);
  await page.screenshot({ path: info.outputPath('douteuse.png') });
  await calme(page);
  await page.locator('[data-carte-correcte]').click();
  await expect(page.locator('[data-signe]')).toHaveCount(0);
  await expect(page.locator('[data-carte-seance="c4"]')).toHaveAttribute('data-cote', 'verso'); // la carte reste là, à noter
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 4');
  expect((await lireBase(page, 'flashcards')).find((c) => c.id === 'c4')).toMatchObject({ signe: null, raison: null, recto: 'Question fictive c4 ?', verso: 'Réponse fictive c4', etat: 'active' });
  await calme(page);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-carte-seance="c3"] [data-signe]')).toHaveText('À vérifier');
  await repondre(page, 3);
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('.carte-tournante.posee .face-bas button')).toHaveText(['Modifier', 'Supprimer']);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-lancer-chapitre="bca:1"]')).toContainText('1 à vérifier'); // c3, vue mais pas tranchée
});

test('chapitre en plusieurs parties, paquet par matière et cartes jamais vues comptées à part', async ({ page }, info) => {
  await preparer(page, [carte('c1'), carte('c2'), carte('c3', { partie: 2 }), carte('c4', { partie: 2 }), carte('c5', { partie: 2 }), carte('c6', { chapitre: 2 }), carte('c7', { chapitre: 2 })]);
  const paquet = page.locator('[data-paquet-jour="bca"]');
  const [aujourdhui, aPart] = [page.locator('[data-bloc-aujourdhui]'), page.locator('[data-a-part="bca"]')];
  await expect(aujourdhui).toContainText('Tu es à jour');
  await expect(aujourdhui).toContainText('Aucune carte à revoir aujourd\'hui');
  await expect(aPart).toHaveText('Biologie cellulaire : 7 nouvelles à part (chapitre ou partie pas encore commencé).');
  await aller(page, '#/cours/bca/1');
  await expect(page.locator('[data-reviser-partie]')).toHaveText(['Réviser', 'Réviser']);
  await expect(page.locator('[data-bloc-partie] .partie-nom strong')).toHaveText(['Partie 1', 'Partie 2']);
  await expect(page.locator('[data-cartes-partie]')).toHaveText(['2 cartes', '3 cartes']);
  await page.locator('[data-reviser-partie="2"]').click();
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 3');
  await expect(page.locator('h1')).toHaveText('1. Chapitre fictif 1, partie 2');
  await repondre(page, 1);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-reviser-partie="2"]')).toHaveText('Reprendre (2 sur 3)');
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser'); // le chapitre entier est une autre séance
  await page.screenshot({ path: info.outputPath('parties.png') });
  // Partie 2 du chapitre 1 commencée : ses cartes jamais vues entrent dans le paquet ; la partie 1 et le chapitre 2 restent à part.
  await aller(page, '#/flashcards');
  await expect(paquet).toContainText('2cartes');
  await expect(paquet).toContainText('0 à revoir, 2 nouvelles');
  await expect(aPart).toHaveText('Biologie cellulaire : 4 nouvelles à part (chapitre ou partie pas encore commencé).');
  await page.clock.setFixedTime(new Date('2027-01-13T08:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(paquet).toContainText('3cartes');
  await expect(paquet).toContainText('1 à revoir, 2 nouvelles');
  await expect(aPart).toHaveText('Biologie cellulaire : 4 nouvelles à part (chapitre ou partie pas encore commencé).');
  await page.screenshot({ path: info.outputPath('onglet.png') });
  await page.locator('[data-reviser-matiere="bca"]').click();
  await expect(page.locator('h1')).toHaveText('Paquet par matière');
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible(); // la carte due d'abord
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 3');
  await repondre(page, 3);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-seance-commencee]')).toHaveAttribute('data-a-reprendre', 'bca'); // la dernière séance commencée, en premier
  await expect(page.locator('[data-a-reprendre="bca"] button')).toHaveText('Reprendre (2 sur 3)');
  await expect(page.locator('[data-a-reprendre="bca:1:2"]')).toContainText('1. Chapitre fictif 1, partie 2'); // juste sous la séance en grand
  await expect(paquet).toHaveCount(0); // jamais deux lignes pour la même matière
});

test('séance sur tout le chapitre arrêtée avant la partie 2 : ses cartes, même douteuses, passent après la partie 1 et restent à part', async ({ page }) => {
  await preparer(page, [carte('c1'), carte('c2'), carte('c3', { partie: 2, signe: 'douteuse' }), carte('c4', { partie: 2 })]);
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await repondre(page, 4);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await aller(page, '#/flashcards');
  const paquet = page.locator('[data-paquet-jour="bca"]');
  await expect(paquet).toContainText('1carte');
  await expect(paquet).toContainText('0 à revoir, 1 nouvelle');
  await expect(page.locator('[data-a-part="bca"]')).toHaveText('Biologie cellulaire : 2 nouvelles à part (chapitre ou partie pas encore commencé).');
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await repondre(page, 4);
  await expect(page.locator('[data-carte-seance="c3"]')).toBeVisible();
  await repondre(page, 4); // première carte de la partie 2
  await aller(page, '#/flashcards');
  await expect(paquet).toContainText('1carte');
  await expect(paquet).toContainText('0 à revoir, 1 nouvelle');
  await expect(page.locator('[data-a-part]')).toHaveCount(0);
});

test('carte réussie en avance : les boutons annoncent la date déjà prévue, jamais plus tôt, et c\'est elle qui est gardée', async ({ page }) => {
  const premier = Date.UTC(2027, 1, 1) / 86_400_000; // 1er février, 30 jours : prévue le 3 mars
  await preparer(page, dix.slice(0, 2), { 'niveaux-cartes': [{ id: 'c1', h: [[premier, 4, 30]] }, { id: 'c2', h: [[premier, 4, 30]] }] }, '2027-02-04T18:00:00Z');
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  expect(await retours(page)).toEqual(['demain', 'dans 2 jours', 'dans 27 jours', 'dans 27 jours']);
  await calme(page);
  await page.locator('[data-niveau="3"]').click();
  await expect(page.locator('[data-carte-seance="c2"]')).toHaveAttribute('data-cote', 'recto');
  await repondre(page, 2);
  expect((await lireBase(page, 'niveaux-cartes')).map((x) => x.h)).toEqual([[[premier, 4, 30], [premier + 3, 3, 27]], [[premier, 4, 30], [premier + 3, 2, 2]]]);
  await aller(page, '#/flashcards/bca/1');
  await expect(page.locator('[data-carte]').first()).toContainText('revient le 3 mars');
});

test('séance ouverte sans répondre : aucune trace ; ouvrir l\'adresse ne commence rien', async ({ page }) => {
  await preparer(page, dix.slice(0, 2));
  await aller(page, '#/flashcards/bca/1/seance');
  await expect(page.locator('[data-commencer]')).toBeVisible();
  expect(await lireBase(page, 'seances')).toEqual([]);
  await verifierZones(page, 'séance départ');
  await page.locator('[data-commencer]').click();
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 2');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-reviser]')).toHaveText('Réviser');
  await expect.poll(() => lireBase(page, 'seances')).toEqual([]);
});

test('« Voir dans le cours » pendant la séance, puis retour à la même carte', async ({ page }) => {
  await preparer(page, dix.slice(0, 3));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('[data-voir-cours]')).toHaveText('Voir dans le cours, p. 3');
  await calme(page);
  await page.locator('[data-voir-cours]').click();
  await expect(page.locator('[data-retour]')).toHaveText('Séance');
  await page.locator('[data-retour-seance]').click();
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await expect(place(page)).toHaveText('Tour 1 · 1 sur 3');
  await expect(page.locator('[data-carte-seance="c1"]')).toHaveAttribute('data-cote', 'verso'); // comme je l'ai quittée
  await expect(page.locator('[data-niveau="4"]')).toBeVisible();
});

test('carte très longue : la page ne bouge pas, la carte défile, les niveaux restent à l\'écran', async ({ page }, info) => {
  await preparer(page, [carte('c1', { recto: 'Question fictive très longue '.repeat(12), verso: Array.from({ length: 30 }, (_, i) => `- élément fictif numéro ${i + 1} de la liste`).join('\n') }), carte('c2')]);
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await calme(page);
  const y = (await page.locator('.seance-bas').boundingBox())!.y;
  await page.locator('[data-voir-reponse]').click();
  await expect(page.locator('.carte-tournante.posee')).toBeVisible();
  const n = (await page.locator('[data-niveau="4"]').boundingBox())!;
  expect(Math.abs(n.y - y)).toBeLessThan(2);
  const bas = (): Promise<number> => page.locator('.centre').evaluate((e) => e.getBoundingClientRect().bottom); // au-dessus de la barre, si elle est là
  expect(n.y + n.height).toBeLessThan(await bas());
  await autreEtat(page);
  const avecBarre = (await page.locator('[data-niveau="4"]').boundingBox())!;
  expect(avecBarre.y + avecBarre.height).toBeLessThan(await bas());
  expect(await bas()).toBe(834 - 52);
  await autreEtat(page);
  expect(await page.locator('.face-centre').evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await page.locator('.face-centre').evaluate((e) => { e.scrollTop = 0; });
  await expect(page.locator('.seance-recto')).toBeInViewport(); // le haut d'une carte longue n'est pas coupé
  await page.screenshot({ path: info.outputPath('longue.png') });
});

test('« Réduire les animations » : un fondu, pas de rotation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preparer(page, dix.slice(0, 2));
  await aller(page, '#/cours/bca/1');
  await page.locator('[data-reviser]').click();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  expect(await page.locator('.carte-tournante').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  await expect(page.locator('.seance-verso')).toBeVisible();
});

test('intervalles et vacances : prochains retours, cartes à part, date simulée sans rien enregistrer', async ({ page }) => {
  const jour = Date.UTC(2027, 0, 12) / 86_400_000;
  await preparer(page, [...dix.slice(0, 4), carte('v1', { matiere: 'biostat' })], { 'niveaux-cartes': [{ id: 'c1', h: [[jour - 4, 3, 4]] }, { id: 'c2', h: [[jour, 1, 1]] }, { id: 'v1', h: [[jour - 1, 3, 4]] }], reglages: [{ id: 'vacances', valeur: [{ debut: '2027-01-15', fin: '2027-01-20' }] }] });
  // Simuler une date : demain, c2 aussi est due ; pendant les vacances, rien ; rien n'est écrit.
  const avant = JSON.stringify([await lireBase(page, 'niveaux-cartes'), await lireBase(page, 'seances'), await lireBase(page, 'reglages')]);
  await aller(page, '#/reglages/diagnostic');
  await ouvrirReglage(page, 'simuler-date');
  const ligne = page.locator('[data-simulation-matiere="bca"] td');
  await page.getByLabel('Date à simuler').fill('2027-01-12');
  await expect(ligne).toHaveText(['Biologie cellulaire', '1', '2', '0']);
  await page.getByRole('button', { name: 'Demain' }).click();
  await expect(ligne).toHaveText(['Biologie cellulaire', '2', '2', '0']);
  await expect(page.locator('[data-simulation-eclair]')).toHaveText('J éclair : Biologie cellulaire, 1 carte.');
  await page.getByLabel('Date à simuler').fill('2027-01-16');
  await expect(page.locator('[data-simulation]')).toContainText('vacances');
  await expect(page.locator('[data-simulation-eclair]')).toHaveText('J éclair : aucun pendant les vacances.');
  // Dues avant les vacances et pas revues : elles restent à revoir. Les jamais vues attendent la rentrée.
  await expect(ligne).toHaveText(['Biologie cellulaire', '2', '0', '2']);
  // v1 devait revenir le 15 janvier, premier jour des vacances : elle revient le premier jour qui suit.
  const v1 = page.locator('[data-simulation-matiere="biostat"] td').nth(1);
  await page.getByLabel('Date à simuler').fill('2027-01-20');
  await expect(v1).toHaveText('0');
  await page.getByLabel('Date à simuler').fill('2027-01-21');
  await expect(v1).toHaveText('1');
  expect(JSON.stringify([await lireBase(page, 'niveaux-cartes'), await lireBase(page, 'seances'), await lireBase(page, 'reglages')])).toBe(avant);
  // c1 revue à sa date (4 jours) et notée 4 : 2,5 fois 4 = 10 jours ; les 6 jours de vacances s'y ajoutent.
  await aller(page, '#/flashcards/bca/seance');
  await page.locator('[data-commencer]').click();
  await expect(page.locator('[data-carte-seance="c1"]')).toBeVisible();
  await calme(page);
  await page.locator('[data-voir-reponse]').click();
  expect(await retours(page)).toEqual(['demain', 'dans 2 jours', 'dans 14 jours', 'dans 16 jours']);
});

test('J éclair : proposé, terminé, « fait aujourd\'hui », désactivable', async ({ page }) => {
  const jour = Date.UTC(2027, 0, 12) / 86_400_000;
  await preparer(page, dix.slice(0, 5), { 'niveaux-cartes': [{ id: 'c1', h: [[jour - 1, 1, 1]] }, { id: 'c2', h: [[jour - 2, 2, 2]] }, { id: 'c3', h: [[jour - 2, 4, 7]] }] });
  const eclair = page.locator('[data-eclair]');
  await expect(eclair).toContainText('20 min');
  await expect(page.locator('.fc-eclair > h2')).toHaveText('J éclair');
  const commeLesMatieres = async (): Promise<void> => {
    const [boite, matiere] = [(await eclair.boundingBox())!, (await page.locator('[data-paquet-jour]').first().boundingBox())!];
    expect([Math.round(boite.y), Math.round(boite.height)]).toEqual([Math.round(matiere.y), Math.round(matiere.height)]);
  };
  await commeLesMatieres();
  await expect(eclair).toContainText('Biologie cellulaire, 2 cartes');
  await page.locator('[data-reviser-eclair]').click();
  await expect(page.locator('h1')).toHaveText('J éclair');
  await expect(page.locator('.nav')).toBeHidden(); // plein écran
  await expect(page.locator('[data-seance-infos]')).toHaveText('encore 20 min');
  await repondre(page, 3);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-reviser-eclair]')).toHaveText('Reprendre le J éclair (2 sur 2)');
  await page.locator('[data-reviser-eclair]').click();
  await repondre(page, 2);
  // Même règle des tours : quitté à la fin du tour 1, il se reprend là.
  await expect(finTour(page)).toHaveText('1 réussie, 1 à refaire');
  await expect(page.locator('[data-seance-infos]')).toHaveText('encore 20 min');
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-reviser-eclair]')).toHaveText('Reprendre le J éclair (1 carte à refaire)');
  await commeLesMatieres();
  await page.locator('[data-reviser-eclair]').click();
  await refaire(page, 'Refaire la carte');
  await repondre(page, 3);
  await expect(page.locator('[data-fin-seance="2"]')).toBeVisible();
  await expect(page.locator('.nav')).toBeVisible();
  await page.locator('[data-fini]').click();
  await expect(eclair).toHaveAttribute('data-eclair', 'fait');
  await expect(eclair).toContainText('Biologie cellulaire : fait aujourd\'hui.');
  await aller(page, '#/reglages/fonctions/flashcards');
  await page.locator('[data-j-eclair]').click();
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-paquet-jour="bca"]')).toBeVisible();
  await expect(eclair).toHaveCount(0);
});
