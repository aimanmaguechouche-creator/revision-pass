import { expect, test, type Page } from '@playwright/test';
import { allerAgenda, avecAgenda, chargee, COURS, ecrireBase, erreurs, J as JOUR, EVT, consignes, FAIT, LIGNE, MARDI, PLAGES, preparer, SEMAINE } from '../tests/aides/agenda';
import { FauxAgenda } from '../tests/aides/fauxAgenda';
import { lireBase } from '../tests/aides/planning';
import { montrerBoutons, verifierZones } from '../tests/aides/zones';
import { sansRetourAccueil } from '../tests/aides/reouverture';

// Étape 14 : l'onglet Agenda. Tout est inventé ; Google Agenda est un faux. Mardi 12 janvier 2027, 14 h 05.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174', viewport: { width: 1180, height: 820 } });
test.afterEach(() => { expect(erreurs).toEqual([]); });

const google = (): FauxAgenda => {
  const f = new FauxAgenda();
  const site = (type: string, objet: string) => ({ extendedProperties: { private: { passVersion: 'test', passType: type, passObjet: objet } } });
  f.contenu.primary = [EVT('a', '2027-01-12', '17:00', '18:00', 'Anniversaire inventé', { transparency: 'transparent' }), EVT('td', '2027-01-15', '14:00', '15:00', 'TD inventé'),
    { id: 'jour', summary: 'Journée inventée', start: { date: '2027-01-13' }, end: { date: '2027-01-14' } },
    EVT('copie-cm', '2027-01-13', '08:00', '10:00', 'Copie du CM', site('cours', 'edt:2027-01-13T480')), // le cours importé, que le site a mis dans mon agenda
    EVT('copie-j', '2027-01-12', '14:00', '15:00', 'Copie d\'un J', site('j', 'a:0')), EVT('lundi', '2027-01-11', '18:00', '19:00', 'Rendez-vous de lundi')];
  return f;
};
const ouvrir = async (page: Page, faux = google()): Promise<void> => { await avecAgenda(page, MARDI, faux, chargee()); await allerAgenda(page); };
const blocs = (page: Page): Promise<string[]> => page.locator('[data-bloc]').evaluateAll((l) => l.map((x) => x.getAttribute('data-bloc')!).sort());
const bloc = (page: Page, cle: string) => page.locator(`[data-bloc="${cle}"]`).first();
const colonne = (page: Page, iso: string) => page.locator(`[data-colonne="${iso}"]`);
const journee = (page: Page, iso: string) => page.locator(`[data-journee-jour="${iso}"]`);
const fiche = (page: Page) => page.locator('[data-fenetre="agenda-fiche"]');
const fermer = (page: Page) => page.locator('[data-fermer-fenetre]').click();
const toucher = async (page: Page, cle: string): Promise<void> => { await bloc(page, cle).click(); await expect(page.locator('[data-fenetre]')).toBeVisible(); await page.waitForTimeout(400); };
const grille = (page: Page) => page.getByRole('button', { name: 'Grille', exact: true }).click();
const J = (id: string) => `[data-bloc="j:${id}"]`;

test('la semaine : 7 jours, les mêmes blocs en Liste et en Grille, légende, captures', async ({ page }, info) => {
  await ouvrir(page);
  await expect(page.locator('[data-jour]')).toHaveCount(7);
  await expect(page.locator('[data-titre-semaine]')).toHaveText('11 – 17 janvier');
  await expect(page.locator('[data-jour="2027-01-12"]')).toHaveText('Mar. 12 · auj.');
  await expect(page.locator('[data-legende] > span')).toHaveCount(12);
  await expect(page.locator('[data-pied]')).toContainText('Google Agenda lu à');
  await expect(page.locator('[data-pied]')).toContainText('Après aujourd\'hui, les heures sont indicatives.');
  const enListe = await blocs(page);
  await page.screenshot({ path: info.outputPath('liste.png') });
  await grille(page);
  await expect(page.locator('[data-vue-agenda="grille"]')).toBeVisible();
  expect(await blocs(page)).toEqual(enListe);
  await page.screenshot({ path: info.outputPath('grille.png') });
  await page.locator('[data-semaine-apres]').click();
  await expect(page.locator('[data-titre-semaine]')).toHaveText('18 – 24 janvier');
  await page.locator('[data-semaine-avant]').click();
  await page.locator('[data-semaine-avant]').click();
  await expect(page.locator('[data-titre-semaine]')).toHaveText('4 – 10 janvier');
  await page.locator('[data-cette-semaine]').click();
  await expect(page.locator('[data-titre-semaine]')).toHaveText('11 – 17 janvier');
});

test('J fait en gris, retard sans mot, prévu en pointillés, « vers » après aujourd\'hui, tutorat étiqueté, une seule étiquette', async ({ page }) => {
  await ouvrir(page);
  await expect(journee(page, '2027-01-11').locator('[data-style="fait"]')).toHaveText('Fait : J3 · Paroi inventée');
  const retard = page.locator(J('a:0'));
  await expect(retard).toHaveAttribute('data-retard', '');
  await expect(retard).toHaveText(/^14:05J0 · Radioactivité inventée$/);
  await expect(page.locator('[data-bloc][data-style="prevu"]').first()).toContainText('vers ');
  await expect(page.locator('[data-bloc][data-style="prevu"]').first()).toHaveCSS('border-top-style', 'dashed');
  await expect(colonne(page, '2027-01-12').locator('[data-genre="j"]').first()).not.toContainText('vers');
  await expect(colonne(page, '2027-01-13').locator('[data-genre="j"]').first()).toContainText('vers ');
  await expect(page.locator('[data-etiquette-tutorat]')).toHaveCount(1);
  await expect(page.locator('.ag-table')).not.toContainText(/≈|auto|validé|prévu d'après/i);
  // Le cours du lundi, déjà passé et ajouté tout seul : montré comme les autres.
  await expect(bloc(page, 'cours:2027-01-11T480')).toHaveText('8:00 – 10:00CM · Optique inventée');
  expect(await page.locator('[data-attente]').count()).toBe(0); // tout a une place : pas de pastille
});

test('aucun doublon : le cours importé et sa copie dans Google ne font qu\'un bloc ; les J de « Révisions » ne sont jamais dessinés ; le lundi passé est lu', async ({ page }) => {
  await ouvrir(page);
  await expect(page.getByText('Copie du CM')).toHaveCount(0);
  await expect(page.getByText('Copie d\'un J')).toHaveCount(0);
  await expect(colonne(page, '2027-01-13').locator('[data-genre="cours"]')).toHaveCount(1);
  await expect(colonne(page, '2027-01-11').getByText('Rendez-vous de lundi')).toBeVisible();
});

test('Liste : une seule ligne « Midi » à la même hauteur, le matin au-dessus, aucune durée écrite', async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator('[data-midi]')).toHaveCount(1);
  const midi = (await page.locator('[data-midi]').boundingBox())!;
  const places = await page.locator('[data-colonne] [data-bloc]').evaluateAll((l) => l.map((x) => ({ y: x.getBoundingClientRect().y, h: x.getBoundingClientRect().height, t: x.textContent! })));
  expect(places.length).toBeGreaterThan(10);
  for (const p of places) {
    const debut = /(\d{1,2}):(\d\d)/.exec(p.t)!;
    if (Number(debut[1]) < 12) expect(p.y + p.h).toBeLessThanOrEqual(midi.y + 1); else expect(p.y).toBeGreaterThanOrEqual(midi.y + midi.height - 1);
    expect(p.h).toBeGreaterThanOrEqual(44);
    expect(p.t).not.toMatch(/≈|\d+ min|\d h \d\d/);
  }
});

test('Grille : à l\'échelle des heures, « Midi » seule pause, côte à côte sans recouvrement, « +1 » à trois, ouverture sur l\'heure utile', async ({ page }) => {
  test.setTimeout(90_000);
  const donnees = chargee();
  donnees.reglages!.push({ id: 'journee:2027-01-16', valeur: { occupes: [1, 2, 3].map((i) => ({ id: `o${i}`, debut: 600, fin: 660, type: 'autre' })), finis: {}, soir: [] } });
  await avecAgenda(page, MARDI, google(), donnees);
  await allerAgenda(page);
  await grille(page);
  await expect(page.locator('[data-midi]')).toHaveCount(1);
  await expect(page.locator('[data-midi]')).toHaveCSS('height', '96px');
  // À 14 h 05 : entre 12 h et 15 h, la bande « Midi » est en haut.
  const haut = (await page.locator('[data-defile]').boundingBox())!.y;
  expect(Math.abs((await page.locator('[data-midi]').boundingBox())!.y - haut)).toBeLessThanOrEqual(2);
  await expect(bloc(page, 'cours:2027-01-13T480')).toHaveCSS('height', '192px');
  const rects = await page.locator('[data-colonne]').evaluateAll((cols) => cols.map((c) => [...c.querySelectorAll('[data-bloc]')].map((x) => x.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom, r.height])));
  for (const col of rects) for (const [i, a] of col.entries()) {
    expect(a[4]).toBeGreaterThanOrEqual(44);
    for (const b of col.slice(i + 1)) expect(a[0]! < b[2]! - 1 && b[0]! < a[2]! - 1 && a[1]! < b[3]! - 1 && b[1]! < a[3]! - 1, 'deux blocs se recouvrent').toBe(false);
  }
  await expect(colonne(page, '2027-01-16').locator('[data-plus]')).toHaveText('+1');
  await page.locator('[data-plus]').click();
  await expect(page.locator('[data-fenetre="agenda-plus"] [data-choix]')).toHaveCount(3);
  await fermer(page);
  await page.locator('[data-semaine-apres]').click(); // autre semaine : 8 h
  const t = await page.locator('[data-defile]').evaluate((x) => [x.scrollTop, Number((x as HTMLElement).dataset.debutGrille)]);
  expect(t[0]).toBe(((8 * 60 - t[1]!) * 96) / 60);
});

test('J sans place aucun jour : une seule pastille, sa liste, et la fiche avec ses boutons', async ({ page }) => {
  const donnees = chargee();
  donnees.reglages![0] = PLAGES([]);
  await avecAgenda(page, MARDI, new FauxAgenda(), donnees);
  await allerAgenda(page);
  const pastille = page.locator('[data-attente]');
  await expect(pastille).toHaveCount(1);
  const n = Number(await pastille.getAttribute('data-attente'));
  await expect(pastille).toHaveText(`${n} en attente`);
  await expect(journee(page, '2027-01-12').locator('[data-attente]')).toHaveCount(1);
  await pastille.click();
  await expect(page.locator('[data-fenetre="agenda-attente"] [data-choix]')).toHaveCount(n);
  await page.waitForTimeout(400);
  await page.locator('[data-choix="a:0"]').click();
  await expect(fiche(page).locator('h2')).toHaveText('J0 · Radioactivité inventée');
  await expect(fiche(page).locator('[data-commencer-j="a:0"]')).toBeVisible();
  await expect(fiche(page).locator('[data-fait]')).toBeVisible();
});

test('fiche d\'un J : aujourd\'hui, plus tard, prévu, fait, renfort, cartes', async ({ page }, info) => {
  await ouvrir(page);
  await toucher(page, 'j:l:0');
  await expect(fiche(page).locator('[data-fiche-quand]')).toContainText(/BioCell|Biologie.* · aujourd'hui \d{1,2}:\d\d – \d{1,2}:\d\d · /);
  await expect(fiche(page).locator('[data-tache="relire"]')).toContainText('p. 2 à 4');
  await expect(fiche(page).locator('[data-tache="cartes"]')).toContainText('3 cartes');
  for (const s of ['[data-commencer-j="l:0"]', '[data-lire-cours]', '[data-fait]']) await expect(fiche(page).locator(s)).toBeVisible();
  await page.screenshot({ path: info.outputPath('fiche-j.png') });
  await fermer(page);
  // Demain : ni « Commencer » ni « Déjà fait ».
  await toucher(page, 'j:a:3');
  await expect(fiche(page).locator('[data-fiche-quand]')).toContainText(/jeudi 14 vers /);
  await expect(fiche(page).locator('[data-a-partir-du]')).toHaveText('À faire à partir du jeudi 14 janvier.');
  await expect(fiche(page).locator('[data-commencer-j], [data-fait]')).toHaveCount(0);
  await fermer(page);
  await toucher(page, 'j:l:1'); // demain : pas encore de « Commencer », mais la fiche se lit
  await expect(fiche(page).locator('[data-lire-cours]')).toBeVisible();
  await fermer(page);
  // Prévu.
  await toucher(page, 'j:prevu-2027-01-14T600:0');
  await expect(fiche(page).locator('[data-detail-prevu]')).toContainText('emploi du temps');
  await expect(fiche(page).locator('[data-commencer-j], [data-ajouter-depuis]')).toHaveCount(0);
  await fermer(page);
  // Fait : « Annuler le J » seulement pour le dernier travail du cours.
  await toucher(page, 'fait:e:3');
  await expect(fiche(page)).toContainText('Fait');
  await expect(fiche(page).locator('[data-annuler-fait="e:3"]')).toHaveText('Annuler le J3');
  await fermer(page);
  await toucher(page, 'j:c:R7');
  await expect(fiche(page)).toContainText('Renfort du J7 : au chronomètre.');
  await fermer(page);
  await toucher(page, 'cartes:' + (await page.locator('[data-bloc^="cartes:"]').first().getAttribute('data-bloc'))!.slice(7));
  await expect(fiche(page).locator('[data-commencer-cartes="bca"]')).toHaveText('Commencer');
  await fermer(page);
});

test('« Déjà fait » puis « Annuler » : pareil dans l\'Agenda et dans le Planning', async ({ page }) => {
  await ouvrir(page);
  await toucher(page, 'j:a:0');
  await fiche(page).locator('[data-fait]').click();
  await fiche(page).locator('[data-ressenti-valeur="67"]').click();
  await expect(page.locator(J('a:0'))).toHaveCount(0);
  await expect(bloc(page, 'fait:a:0')).toContainText('J0 · Radioactivité inventée');
  await expect(bloc(page, 'fait:a:0')).toHaveAttribute('data-style', 'fait');
  await page.evaluate(() => { location.hash = '#/planning'; });
  await expect(page.locator('[data-fait-jour="a:0"]')).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/agenda'; });
  await toucher(page, 'fait:a:0');
  await fiche(page).locator('[data-annuler-fait="a:0"]').click();
  await expect(page.locator(J('a:0'))).toHaveCount(1);
  await page.evaluate(() => { location.hash = '#/planning'; });
  await expect(page.locator('[data-entree="a:0"]')).toHaveCount(1);
});

test('J éclair et cartes à revoir : à lancer le jour même seulement', async ({ page }) => {
  const donnees = chargee();
  donnees['niveaux-cartes'] = (donnees['niveaux-cartes'] as { id: string }[]).map((x, i) => (i ? x : { id: x.id, h: [[JOUR('2027-01-11'), 1, 1]] }));
  await avecAgenda(page, MARDI, google(), donnees);
  await allerAgenda(page);
  expect(await page.locator('[data-bloc^="eclair:"]').count()).toBeGreaterThan(0);
  for (const cle of await page.locator('[data-bloc^="cartes:"], [data-bloc^="eclair:"]').evaluateAll((l) => l.map((x) => x.getAttribute('data-bloc')!))) {
    await toucher(page, cle);
    const auj = cle.includes(`:${Math.floor(Date.parse(MARDI) / 86_400_000)}:`);
    await expect(fiche(page).locator('[data-a-lancer]')).toHaveCount(auj ? 0 : 1);
    await expect(fiche(page).locator('[data-commencer-cartes], [data-commencer-eclair]')).toHaveCount(auj ? 1 : 0);
    if (!auj) await expect(fiche(page).locator('[data-a-lancer]')).toContainText('À lancer ');
    await fermer(page);
  }
});

test('« Commencer » puis « Lire le cours » : le retour ramène à l\'Agenda, sur la même semaine', async ({ page }) => {
  await ouvrir(page);
  await toucher(page, 'j:l:0');
  await fiche(page).locator('[data-commencer-j="l:0"]').click();
  await expect(page.locator('[data-quitter]')).toContainText('Agenda');
  await page.waitForTimeout(400);
  await page.locator('[data-deja-relu]').click();
  await expect(page.locator('[data-deja-relu]')).toHaveCount(0);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await expect(page.locator('[data-ecran="agenda"]')).toBeVisible();
  await expect(page.locator('[data-titre-semaine]')).toHaveText('11 – 17 janvier');
  await expect(fiche(page)).toHaveCount(0);
  await toucher(page, 'j:l:0');
  await expect(fiche(page).locator('[data-reprendre-j="l:0"]')).toBeVisible();
  await fermer(page);
  await page.locator('[data-semaine-apres]').click();
  const avecFiche = page.locator('[data-bloc^="j:l:"]').first();
  const cle = (await avecFiche.getAttribute('data-bloc'))!;
  await toucher(page, cle);
  await fiche(page).locator('[data-lire-cours]').click();
  await page.getByRole('link', { name: 'Agenda' }).first().click();
  await expect(page.locator('[data-titre-semaine]')).toHaveText('18 – 24 janvier');
  await expect(fiche(page)).toBeVisible();
});

test('cours, tutorat, événement Google, « Occupé » : chacun son détail et ses gestes', async ({ page }) => {
  await ouvrir(page);
  await toucher(page, 'cours:2027-01-13T480');
  await expect(page.locator('[data-changer-cours="2027-01-13T480"]')).toBeVisible();
  await page.locator('[data-changer-cours]').click();
  await expect(page.locator('[data-fenetre="changer-cours"]')).toBeVisible();
  await fermer(page);
  await toucher(page, 'tutorat:t1');
  await page.locator('[data-modifier-creneau="t1"]').click();
  await expect(page.locator('[data-fenetre="tutorat"]')).toBeVisible();
  await fermer(page);
  const td = page.locator('[data-genre="google"]', { hasText: 'TD inventé' });
  await td.click();
  await page.waitForTimeout(400);
  await page.locator('[data-fenetre] [data-ne-pas-compter]').click();
  if (await page.locator('[data-fenetre]').count()) await fermer(page);
  await td.click();
  await page.waitForTimeout(400);
  await expect(page.locator('[data-fenetre]')).toContainText('Non compté');
  await page.locator('[data-fenetre] [data-compter]').click();
  await page.locator('[data-occupe]').click({ timeout: 10_000 });
  await page.getByLabel('Jour occupé').fill('2027-01-16');
  await page.locator('[data-ajouter-occupe]').click();
  await expect(colonne(page, '2027-01-16').locator('[data-genre="occupe"]')).toHaveCount(1);
  await colonne(page, '2027-01-16').locator('[data-genre="occupe"]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-fenetre] [data-supprimer-occupe]').click();
  await expect(page.locator('[data-genre="occupe"]')).toHaveCount(0);
});

test('« Importer » ouvre le choix du PDF ; « Afficher les J » cache les J, pas les cartes ni les cours, sans rien écrire', async ({ page }) => {
  await ouvrir(page);
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-importer-edt]').click()]);
  expect(choix.isMultiple()).toBe(true);
  const avant = [await lireBase(page, 'lignes'), await lireBase(page, 'jours'), await lireBase(page, 'reglages')];
  const ecrites = consignes.length;
  await page.locator('[data-afficher-j]').click();
  await expect(page.locator('[data-genre="j"], [data-genre="fait"], [data-attente]')).toHaveCount(0);
  await expect(page.locator('[data-genre="cours"]')).toHaveCount(3);
  await expect(page.locator('[data-bloc^="cartes:"]').first()).toBeVisible();
  await page.waitForTimeout(1500);
  expect([await lireBase(page, 'lignes'), await lireBase(page, 'jours'), await lireBase(page, 'reglages')]).toEqual(avant);
  expect(consignes.length).toBe(ecrites);
  await page.reload();
  await expect(page.locator('[data-genre="j"]').first()).toBeVisible();
});

test('aucune écriture due à l\'onglet : ni dans Google, ni dans la base', async ({ page }) => {
  await avecAgenda(page, MARDI, google(), chargee());
  await page.clock.runFor(1).catch(() => undefined);
  await page.waitForTimeout(3000); // l'envoi normal des J, depuis le Planning, est fini
  await expect.poll(async () => (await lireBase(page, 'reglages')).some((l) => l.id === 'google')).toBe(true); // la copie que le site fait au démarrage
  const stores = ['lignes', 'jours', 'reglages', 'flashcards', 'niveaux-cartes', 'seances', 'corbeille'];
  const lire = async () => Promise.all(stores.map((s) => lireBase(page, s)));
  const avant = await lire();
  const ecrites = [...consignes];
  await allerAgenda(page);
  await grille(page);
  await toucher(page, 'j:l:0');
  await fermer(page);
  await page.locator('[data-semaine-apres]').click();
  await page.locator('[data-semaine-avant]').click();
  await page.locator('[data-semaine-avant]').click();
  await page.waitForTimeout(2000);
  const apres = await lire();
  stores.forEach((s, i) => expect(apres[i], s).toEqual(avant[i]));
  expect(consignes).toEqual(ecrites);
});

test('à la réouverture : la semaine d\'aujourd\'hui, aucune fiche, la vue choisie, les J montrés, « Reprendre », hors connexion avec l\'heure', async ({ page }) => {
  await ouvrir(page);
  await toucher(page, 'j:l:0');
  await fiche(page).locator('[data-commencer-j="l:0"]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-deja-relu]').click();
  await expect(page.locator('[data-deja-relu]')).toHaveCount(0);
  await montrerBoutons(page);
  await page.locator('[data-quitter]').click();
  await grille(page);
  await page.locator('[data-semaine-apres]').click();
  await page.locator('[data-afficher-j]').click();
  await page.evaluate(() => { location.hash = '#/agenda'; });
  await page.route(/googleapis\.com/, (r) => r.abort());
  await page.reload();
  await expect(page.locator('[data-vue-agenda="grille"]')).toBeVisible();
  await expect(page.locator('[data-titre-semaine]')).toHaveText('11 – 17 janvier');
  await expect(page.locator('[data-fenetre]')).toHaveCount(0);
  await expect(page.locator('[data-afficher-j]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('TD inventé')).toBeVisible();
  await expect(page.locator('[data-pied]')).toContainText(/événements lus à 14 h 05|Google Agenda lu à 14 h 05/);
  await toucher(page, 'j:l:0');
  await expect(fiche(page).locator('[data-reprendre-j="l:0"]')).toBeVisible();
});

test('messages : jamais lu, hors connexion, session expirée, refus de Google, après le 18 avril', async ({ page }) => {
  const faux = google();
  await ouvrir(page, faux);
  await page.context().setOffline(true);
  await expect(page.locator('[data-pied]')).toContainText('Hors connexion : événements lus à 14 h 05.');
  await page.context().setOffline(false);
  faux.panne = { status: 403, corps: 'accessNotConfigured' } as never;
  await page.route(/googleapis\.com\/calendar/, (r) => r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 403, message: 'Google Calendar API has not been used in project 1 before or it is disabled.', errors: [{ reason: 'accessNotConfigured' }] } }) }));
  await page.locator('[data-actualiser-agenda]').click();
  await expect(page.locator('[data-agenda-alerte]').first()).toContainText('n\'est pas activée');
  await expect(page.locator('[data-pied]')).toContainText('Google Agenda pas relu : événements lus à 14 h 05.');
  await expect(page.getByText('TD inventé')).toBeVisible(); // la lecture ratée garde l'ancienne
  await page.route(/googleapis\.com\/calendar/, (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":{"code":401}}' }));
  await page.locator('[data-actualiser-agenda]').click();
  await expect(page.locator('[data-pied]')).toContainText('Session Google expirée');
  await expect(page.getByText('TD inventé')).toBeVisible();
  await ecrireBase(page, { jours: [FAIT('a', 0, '2027-01-12'), FAIT('l', 0, '2027-01-12')] }); // leurs J0, encore dus, sont faits
  await page.clock.setFixedTime(new Date('2027-04-20T10:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-apres-concours]')).toHaveText('Depuis le 19 avril, plus aucun J.');
  await expect(page.locator('[data-genre="j"]')).toHaveCount(0);
});

test('Google pas connecté, puis semaine vide : dit en clair, jamais « vide » à tort', async ({ page }) => {
  await preparer(page, MARDI, { lignes: [LIGNE('a', '2027-01-11')], jours: [FAIT('a', 0, '2027-01-11')] });
  await allerAgenda(page);
  await expect(page.locator('[data-pied]')).toContainText('Google n\'est pas connecté : tes rendez-vous ne sont pas dans cette semaine.');
  await page.locator('[data-semaine-apres]').click();
  await page.locator('[data-semaine-apres]').click();
  await verifierZones(page, 'Agenda, semaine presque vide');
});

test('zones de toucher : semaine chargée, fiche, chaque détail ; un double appui ne lance rien', async ({ page }) => {
  test.setTimeout(240_000);
  await ouvrir(page);
  await verifierZones(page, 'Agenda, Liste chargée');
  await grille(page);
  await verifierZones(page, 'Agenda, Grille chargée');
  for (const cle of ['j:l:0', 'cours:2027-01-13T480', 'tutorat:t1', 'fait:e:3']) {
    await page.getByRole('button', { name: 'Liste', exact: true }).click();
    await toucher(page, cle);
    await verifierZones(page, `Agenda, détail ${cle}`);
    await fermer(page);
  }
  await page.locator('[data-occupe]').click();
  await verifierZones(page, 'Agenda, « Occupé »');
  await fermer(page);
  // Deux appuis de suite au même endroit : la fiche s'ouvre, rien ne part.
  await bloc(page, 'j:l:0').click();
  const b = (await fiche(page).locator('[data-commencer-j]').boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(fiche(page)).toBeVisible();
  expect(page.url()).toContain('#/agenda');
});

test('un J fait dans le site garde son heure', async ({ page }) => {
  await ouvrir(page);
  await toucher(page, 'j:l:0');
  await fiche(page).locator('[data-commencer-j="l:0"]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-deja-relu]').click();
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(400);
    await page.locator('[data-voir-reponse]').click();
    await page.waitForTimeout(400);
    await page.locator('[data-niveau="4"]').click();
  }
  await expect.poll(async () => JSON.stringify(await lireBase(page, 'jours'))).toContain('"id":"l:0"');
  await page.evaluate(() => { location.hash = '#/agenda'; });
  await expect(bloc(page, 'fait:l:0')).toHaveText(/^\d{1,2}:\d\dJ0 · Lois fictives$/);
});

test('ouvrir la semaine avec un semestre : moins de 500 ms', async ({ page }, info) => {
  const lignes = Array.from({ length: 110 }, (_, i) => LIGNE(`s${i}`, new Date(Date.parse('2026-12-14') + Math.floor(i / 4) * 86_400_000).toISOString().slice(0, 10), { titre: `Cours inventé ${i}` }));
  const jours = lignes.flatMap((l, i) => (i < 60 ? [0, 1, 3].map((r) => ({ id: `${l.id}:${r}`, ligne: l.id, r, etat: 'fait', d: l.j0 + r, s: 67, f: null })) : []));
  await avecAgenda(page, MARDI, google(), { reglages: [PLAGES([[9, 21]]), SEMAINE('2027-01-11', [COURS('2027-01-13', 480, 600, 'Ondes inventées', 'biophysique')])], lignes, jours });
  const ms = await page.evaluate(async () => {
    const t = performance.now();
    location.hash = '#/agenda';
    while (!document.querySelector('[data-vue-agenda] [data-bloc]')) await new Promise((ok) => requestAnimationFrame(ok));
    return performance.now() - t;
  });
  console.log(`ouverture de la semaine : ${Math.round(ms)} ms`);
  info.annotations.push({ type: 'mesure', description: `${Math.round(ms)} ms` });
  expect(ms).toBeLessThan(500);
});

test('ouvrir la semaine ne la calcule qu\'une fois, et la Grille est quand même placée sur l\'heure utile', async ({ page }) => {
  await ouvrir(page);
  await grille(page);
  const place = await page.locator('[data-defile]').evaluate((x) => x.scrollTop);
  await page.locator('[data-nav="cours"]').click();
  await expect(page.locator('[data-vue-agenda]')).toHaveCount(0);
  await page.waitForTimeout(1500); // plus aucune annonce en attente
  const dessins = await page.evaluate(async () => {
    let n = 0;
    const o = new MutationObserver((l) => { for (const m of l) for (const x of m.addedNodes) if (x instanceof Element && (x.matches('[data-vue-agenda]') || x.querySelector('[data-vue-agenda]'))) n++; });
    // Le premier dessin est fait avant d'être à l'écran : on compte les écrans montrés, puis chaque nouveau dessin.
    o.observe(document.body, { childList: true, subtree: true });
    location.hash = '#/agenda';
    while (!document.querySelector('[data-vue-agenda]')) await new Promise((ok) => requestAnimationFrame(ok));
    await new Promise((ok) => setTimeout(ok, 200));
    o.disconnect();
    return n;
  });
  expect(dessins).toBe(1);
  expect(await page.locator('[data-defile]').evaluate((x) => x.scrollTop)).toBe(place);
});

test('« Chargement… » tant que mes données ne sont pas lues : jamais une semaine vide', async ({ page }) => {
  await preparer(page, MARDI, { lignes: [LIGNE('a', '2027-01-11')] });
  await page.addInitScript(() => {
    const vrai = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a: [string, number?]) {
      const r = vrai.apply(this, a);
      let suite: ((e: Event) => void) | null = null;
      Object.defineProperty(r, 'onsuccess', { set: (f) => { suite = f; }, get: () => suite });
      r.addEventListener('success', (e) => setTimeout(() => suite?.call(r, e), 1500));
      return r;
    };
  });
  await page.goto('/#/agenda');
  await page.reload();
  await expect(page.locator('[data-chargement]')).toHaveText('Chargement…');
  await expect(page.locator('[data-vue-agenda]')).toHaveCount(0);
  await expect(page.locator('[data-vue-agenda] [data-bloc]').first()).toBeVisible({ timeout: 20_000 });
});

test('Google jamais lu : dit en clair', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('preview.pass.google', JSON.stringify({ clientId: 'c.apps.googleusercontent.com', methode: 'fenetre', dossiers: [], compte: { email: 'moi@exemple.fr', permissionId: 'P1' } })); });
  await preparer(page, MARDI, { lignes: [LIGNE('a', '2027-01-11')], reglages: [{ id: 'agenda', valeur: { coches: ['primary'], ignores: [], vu: true } }] });
  await allerAgenda(page);
  await expect(page.locator('[data-pied]')).toContainText('Google Agenda pas encore lu : tes rendez-vous ne sont pas dans cette semaine.');
});

test('Google refuse le droit de lire : dit en clair', async ({ page }) => {
  await ouvrir(page);
  await page.route(/googleapis\.com\/calendar/, (r) => r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 403, message: 'Request had insufficient authentication scopes.', errors: [{ reason: 'insufficientPermissions' }] } }) }));
  await page.locator('[data-actualiser-agenda]').click();
  await expect(page.locator('[data-pied] [data-agenda-alerte]')).toContainText('n\'a pas donné au site le droit de lire ton agenda');
});

test('lecture seule (le site déjà ouvert ailleurs) : la semaine se lit, les boutons qui écrivent sont grisés', async ({ page, context }) => {
  await preparer(page, MARDI, { lignes: [LIGNE('a', '2027-01-11')] });
  const second = await context.newPage();
  await second.clock.setFixedTime(new Date(MARDI));
  await second.goto('/#/agenda');
  await expect(second.locator('[data-vue-agenda] [data-bloc]').first()).toBeVisible({ timeout: 20_000 });
  await expect(second.locator('[data-occupe]')).toBeDisabled();
  await expect(second.locator('[data-importer-edt]')).toBeDisabled();
  await toucher(second, 'j:a:0');
  await expect(fiche(second).locator('[data-commencer-j]')).toBeDisabled();
  await expect(fiche(second).locator('[data-fait]')).toBeDisabled();
});

test('« Ajouter à mes cours » depuis l\'Agenda : le formulaire du Planning s\'ouvre', async ({ page }) => {
  const donnees = chargee();
  donnees.reglages!.push(SEMAINE('2027-01-11', [COURS('2027-01-12', 900, 960, 'Gamètes inventés', 'reproduction')]));
  await avecAgenda(page, MARDI, new FauxAgenda(), donnees);
  await allerAgenda(page);
  await toucher(page, 'cours:2027-01-12T900');
  await page.locator('[data-fenetre] [data-ajouter-depuis]').click();
  await expect(page.locator('[data-fenetre="ajouter-cours"]')).toBeVisible();
  await expect(page).toHaveURL(/#\/planning/);
});

test('après le 18 avril, un J0 d\'un cours d\'avant reste montré, sans « plus aucun J » ; le pied dit que Google n\'est plus montré', async ({ page }) => {
  await ouvrir(page);
  await page.clock.setFixedTime(new Date('2027-04-20T10:00:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-genre="j"]').first()).toBeVisible();
  await expect(page.locator('[data-apres-concours]')).toHaveCount(0);
  await expect(page.locator('[data-pied]')).toContainText('À partir du 19 avril, tes rendez-vous Google ne sont pas montrés ici.');
});

test('J éclair sans place aujourd\'hui : sur la ligne « journée », avec son bouton', async ({ page }) => {
  const donnees = chargee();
  donnees.reglages![0] = PLAGES([]);
  donnees['niveaux-cartes'] = (donnees['niveaux-cartes'] as { id: string }[]).map((x, i) => (i ? x : { id: x.id, h: [[JOUR('2027-01-11'), 1, 1]] }));
  await avecAgenda(page, MARDI, new FauxAgenda(), donnees);
  await allerAgenda(page);
  await expect(journee(page, '2027-01-12').locator('[data-bloc="eclair-sans-heure"]')).toHaveText('J éclair (facultatif)');
  await toucher(page, 'eclair-sans-heure');
  await expect(page.locator('[data-fenetre] [data-commencer-eclair]')).toBeVisible();
  await verifierZones(page, 'Agenda, J éclair sans heure');
});

test('zones de toucher : événement Google, cartes à revoir, liste « en attente »', async ({ page }) => {
  test.setTimeout(180_000);
  await ouvrir(page);
  await page.locator('[data-genre="google"]', { hasText: 'TD inventé' }).click();
  await verifierZones(page, 'Agenda, détail Google');
  await fermer(page);
  await page.locator('[data-bloc^="cartes:"]').first().click();
  await verifierZones(page, 'Agenda, détail cartes à revoir');
  await fermer(page);
  await ecrireBase(page, { reglages: [PLAGES([])] });
  await page.reload();
  await page.locator('[data-attente]').click();
  await verifierZones(page, 'Agenda, liste « en attente »');
});
