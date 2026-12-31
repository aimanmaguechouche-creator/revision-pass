import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { erreurs, FICHES, lireBase, preparer } from '../tests/aides/planning';
import { verifierZones } from '../tests/aides/zones';

// Étape 13 bis, partie 2 : colles et séances du tutorat. Tout est inventé. Aujourd'hui : mercredi 13 janvier 2027, 13 h 30 à Paris.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
test.afterEach(() => { expect(erreurs).toEqual([]); });
const MERCREDI = '2027-01-13T12:30:00Z', J = Math.floor(Date.parse(MERCREDI) / 86_400_000);
const message = (page: Page): Promise<void> => expect(page.locator('[data-message-annulable]:visible, [data-message-discret]:visible')).toHaveCount(0, { timeout: 12_000 });
const creneaux = async (page: Page) => (await lireBase(page, 'reglages')).filter((l) => String(l.id).startsWith('tutorat:')).map((l) => l.valeur as Record<string, unknown>);
const CARTES = { flashcards: [carteDe('b1', { matiere: 'biostat' }), carteDe('p1', { matiere: 'biophysique', chapitre: 1 }), carteDe('p2', { matiere: 'biophysique', chapitre: 2 })] as never,
  'niveaux-cartes': [{ id: 'b1', h: [[J - 1, 1, 1]] }, { id: 'p1', h: [[J - 20, 4, 7]] }, { id: 'p2', h: [[J - 20, 4, 7]] }] };

test('ajouter une colle et une séance, les changer, les supprimer et les retrouver ; tout reste après une réouverture hors ligne', async ({ page, context }, info) => {
  test.setTimeout(90_000); // deux fois 8 s d'attente que le message parte
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES });
  await expect(page.locator('[data-tutorat-bouton]')).toHaveCount(0);
  await page.locator('[data-vue-planning="tutorat"]').click();
  await expect(page.locator('[data-vue-planning][aria-pressed="true"]')).toHaveText('Tutorat');
  await expect(page.locator('h2')).toHaveText('Tutorat · semaine du 11 janvier');
  await verifierZones(page, 'tutorat, vide');
  await page.locator('[data-ajouter-tutorat]').click();
  await verifierZones(page, 'tutorat, ajouter');
  await page.locator('[data-valider-tutorat]').click();
  await expect(page.locator('[data-fenetre="tutorat"]')).toContainText('Choisis la matière.');
  await page.locator('[data-fenetre="tutorat"] [data-puce-matiere="biophysique"]').click();
  await expect(page.locator('[data-jour-tutorat]')).toHaveText([/^Lun/, /^Mar/, /^Mer/, /^Jeu/]); // ni vendredi, ni samedi, ni dimanche
  await page.locator('[data-jour-tutorat="3"]').click();
  await expect(page.locator('[data-heure]')).toHaveText(['13 h', '14 h', '15 h', '16 h', '17 h', '18 h']);
  await expect(page.locator('[data-minute]')).toHaveText(['pile', '15', '30']);
  await expect(page.locator('[data-fenetre="tutorat"] input[type="time"]')).toHaveCount(0); // plus de minute libre
  await page.locator('[data-heure="17"]').click();
  await page.locator('[data-minute="15"]').click();
  await expect(page.locator('[data-duree-tutorat]')).toHaveText('1 h 30');
  await expect(page.locator('[data-fin-tutorat]')).toHaveText('jusqu\'à 18 h 45');
  await page.screenshot({ path: info.outputPath('ajouter.png') });
  await page.locator('[data-valider-tutorat]').click();
  await expect(page.locator('[data-tutorat="1"]')).toContainText('17 h 15 – 18 h 45 · tous les chapitres vus');
  await expect(page.locator('[data-veille]')).toHaveText('J éclair ce soir');
  await page.locator('[data-ajouter-tutorat]').click();
  await page.locator('[data-fenetre="tutorat"] [data-segment="seance"]').click();
  await expect(page.getByText('Chapitres de la colle')).toHaveCount(0);
  await page.locator('[data-fenetre="tutorat"] [data-puce-matiere="bca"]').click();
  await page.locator('[data-jour-tutorat="2"]').click();
  await page.getByLabel('Un quart d\'heure de plus').click();
  await page.locator('[data-heure="18"]').click();
  await page.locator('[data-valider-tutorat]').click();
  await expect(page.locator('[data-creneau]').first()).toContainText('18 h – 19 h 45 · exercices');
  await message(page);
  await verifierZones(page, 'tutorat, deux créneaux');
  await page.screenshot({ path: info.outputPath('tutorat.png') });
  // Choisir les chapitres.
  await page.locator('[data-creneau]').nth(1).click();
  await page.locator('[data-fenetre="tutorat"] [data-segment="choix"]').click();
  await expect(page.locator('[data-chapitres-colle]')).toHaveAttribute('data-chapitres-colle', '2');
  await page.locator('[data-chapitre-colle="biophysique:2"]').click();
  await page.locator('[data-fenetre="tutorat"] .fenetre-corps').evaluate((e) => { e.scrollTop = 0; }); // docs/style.md : fenêtre remise en haut avant la mesure
  await verifierZones(page, 'tutorat, mes chapitres');
  await page.screenshot({ path: info.outputPath('chapitres.png') });
  await page.locator('[data-valider-tutorat]').click();
  await expect(page.locator('[data-creneau]').nth(1)).toContainText('1 chapitre');
  expect((await creneaux(page)).find((c) => c.genre === 'colle')).toEqual({ genre: 'colle', m: 'biophysique', jour: J + 1, debut: 1035, duree: 90, chapitres: [2] });
  await context.route('**/*', (r) => (r.request().url().includes('localhost') ? r.continue() : r.abort()));
  await page.reload();
  await expect(page.locator('[data-tutorat="2"]')).toBeVisible();
  // Supprimer, annuler, supprimer, restaurer depuis les réglages.
  await page.locator('[data-creneau]').nth(1).click();
  await page.locator('[data-supprimer-tutorat]').click();
  await expect(page.locator('[data-tutorat="1"]')).toBeVisible();
  await page.locator('[data-message-annulable] button').click();
  await expect(page.locator('[data-tutorat="2"]')).toBeVisible();
  await page.locator('[data-creneau]').nth(1).click();
  await page.locator('[data-supprimer-tutorat]').click();
  await expect(page.locator('[data-tutorat="1"]')).toBeVisible();
  await message(page);
  await page.evaluate(() => { location.hash = '#/reglages/sauvegardes'; });
  await page.locator('[data-voir-corbeille="corbeille-tutorat"]').click();
  await verifierZones(page, 'corbeille du tutorat');
  await page.locator('[data-tutorat-supprime] button').click();
  await expect(page.locator('.fen[data-fenetre="corbeille-tutorat"]')).toContainText('Aucun créneau supprimé.');
  expect(await creneaux(page)).toHaveLength(2);
});

test('Ma journée : la colle bloque le temps, la bande dit « colle », la veille le J éclair porte sur ses chapitres', async ({ page }, info) => {
  const valeur = { genre: 'colle', m: 'biophysique', jour: J + 1, debut: 1020, duree: 90, chapitres: null };
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES, ...CARTES, reglages: [{ id: 'tutorat:t1', valeur }] });
  await expect(page.locator('[data-bande] [data-jour="2027-01-14"]')).toContainText('colle');
  await expect(page.locator('.quatre-boutons')).not.toContainText('Tutorat');
  // Les trois onglets, dans les deux sens.
  await page.locator('[data-vue-planning="tutorat"]').click();
  await expect(page.locator('[data-creneau="t1"] [data-etiquette-tutorat]')).toHaveText('TUTORAT');
  await expect(page.locator('[data-creneau="t1"]')).toHaveCSS('background-color', 'rgb(22, 27, 46)');
  await expect(page.locator('[data-creneau="t1"]')).toHaveCSS('border-top-width', '4px');
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-tutorat]')).toHaveCount(0);
  await expect(page.locator('[data-vue-planning][aria-pressed="true"]')).toHaveText('Mes cours');
  await page.locator('[data-vue-planning="tutorat"]').click();
  await page.locator('[data-vue-planning="journee"]').click();
  await expect(page.locator('[data-journee] [data-place-eclair]')).toContainText('Biophysique');
  await page.locator('[data-bande] [data-jour="2027-01-14"]').click();
  const aspect = (x: string) => page.locator(x).evaluate((e) => { const s = getComputedStyle(e); const t = document.createElement('i'); t.style.color = 'var(--c)'; e.append(t); const c = getComputedStyle(t).color; t.remove(); return [s.backgroundColor, s.borderTopWidth, s.borderTopColor === c]; }); // le bord : la couleur de la matière
  expect(await aspect('[data-creneau-jour="t1"] .bj-bloc')).toEqual(['rgb(22, 27, 46)', '4px', true]);
  await expect(page.locator('[data-creneau-jour="t1"] [data-etiquette-tutorat]')).toHaveText('TUTORAT');
  await page.locator('[data-creneau-jour="t1"] [data-choisir]').click();
  await expect(page.locator('[data-detail-jour]')).toContainText('Tous les chapitres déjà vus');
  await expect(page.locator('[data-detail-jour]')).toContainText('J éclair ce soir');
  await verifierZones(page, 'Ma journée, une colle');
  await page.screenshot({ path: info.outputPath('journee.png') });
  await page.locator('[data-modifier-creneau]').click();
  await expect(page.locator('[data-supprimer-tutorat]')).toBeVisible();
  await verifierZones(page, 'Ma journée, modifier une colle');
  await page.evaluate(() => { location.hash = '#/flashcards'; });
  await expect(page.locator('[data-eclair="pret"]')).toContainText('Colle demain, Biophysique : 2 cartes de ses chapitres');
  await page.locator('[data-reviser-eclair]').click();
  await expect(page.locator('[data-ecran="seance"]')).toContainText('veille de colle');
  expect((await lireBase(page, 'seances')).find((s) => s.g === 'eclair')).toMatchObject({ vc: true, m: 'biophysique' });
});

test('une séance déjà enregistrée un vendredi : elle garde son jour quand je la modifie', async ({ page }) => {
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES, reglages: [{ id: 'tutorat:v', valeur: { genre: 'seance', m: 'bca', jour: J + 2, debut: 1000, duree: 60, chapitres: null } }] });
  await page.evaluate(() => { location.hash = '#/planning/tutorat'; });
  await page.locator('[data-creneau="v"]').click();
  await expect(page.locator('[data-jour-tutorat]')).toHaveCount(5);
  await expect(page.locator('[data-jour-tutorat="4"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-ancienne-heure]')).toContainText('16 h 40');
  await verifierZones(page, 'tutorat, ancien créneau');
  await page.getByLabel('Un quart d\'heure de plus').click();
  await page.locator('[data-valider-tutorat]').click();
  await expect(page.locator('[data-fenetre="tutorat"]')).toHaveCount(0);
  expect(await creneaux(page)).toEqual([{ genre: 'seance', m: 'bca', jour: J + 2, debut: 1000, duree: 75, chapitres: null }]);
});
