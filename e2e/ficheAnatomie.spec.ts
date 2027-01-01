import { expect, test, type Page } from '@playwright/test';
import { FICHES, ecrireBase, erreurs, lireBase, preparer } from '../tests/aides/planning';
import { verifierZones } from '../tests/aides/zones';
import { jourDe } from '../src/domain/revision';

// Le J0 d'anatomie attend la fiche (01/01/2027), dans le vrai navigateur. Cours et fiches inventés, aucun appel à Google ni à Gemini.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
test.afterEach(() => { expect(erreurs).toEqual([]); });
const LUNDI = jourDe('2027-01-11')!;
const cours = (id: string, avant: number, titre: string) => ({ id, m: 'anat-tronc', c: null, titre, j0: LUNDI - avant, pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: 1_799_000_000_000 });
const SANS_FICHE = FICHES.filter((f) => (f as { id: string }).id !== 't1'), SA_FICHE = FICHES.filter((f) => (f as { id: string }).id === 't1');
const ligne = async (page: Page, id: string) => (await lireBase(page, 'lignes')).find((l) => l.id === id)!;

test('en attente, puis la fiche arrive : un appui, J0 aujourd\'hui, toujours là à la réouverture ; « Ce n\'est pas sa fiche » et « Annuler »', async ({ page }, info) => {
  await preparer(page, '2027-01-11T12:30:00Z', { 'fichiers-drive': SANS_FICHE, lignes: [cours('x', 6, 'Paroi inventée antérieure')] });
  await expect(page.locator('[data-entree]')).toHaveCount(0);
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne="x"]')).toContainText('En attente de la fiche');
  await expect(page.locator('[data-ligne="x"]')).not.toContainText(/terminés|J0/);
  await page.screenshot({ path: info.outputPath('en-attente.png') });
  await verifierZones(page, 'en attente de la fiche');
  await ecrireBase(page, { 'fichiers-drive': SA_FICHE });
  await page.reload();
  await expect(page.locator('[data-fiche-arrivee="x"]')).toContainText('Est-ce la fiche de ce cours ?');
  await page.screenshot({ path: info.outputPath('fiche-arrivee.png') });
  await verifierZones(page, 'fiche arrivée');
  await page.locator('[data-confirmer-fiche]').click();
  await expect(page.locator('[data-fiche-arrivee]')).toHaveCount(0);
  await expect(page.locator('[data-entree="x:0"]')).toBeVisible();
  expect(await ligne(page, 'x')).toMatchObject({ j0: LUNDI - 6, dep: LUNDI });
  await page.reload();
  await expect(page.locator('[data-entree="x:0"]')).toBeVisible();
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="x"]').click();
  await page.locator('[data-pas-sa-fiche]').click();
  await expect(page.locator('[data-ligne="x"]')).toContainText('En attente de la fiche');
  expect(await ligne(page, 'x')).toMatchObject({ pages: [], dep: [1] });
  await page.locator('[data-message-annulable]').getByRole('button').click();
  await expect.poll(async () => (await ligne(page, 'x')).dep).toBe(LUNDI);
});
test('« Faire quand même » : 14 jours après le CM seulement ; « Annuler »', async ({ page }, info) => {
  await preparer(page, '2027-01-11T12:30:00Z', { lignes: [cours('x', 14, 'Paroi inventée'), cours('y', 13, 'Loge inventée')] });
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="y"]').click();
  await expect(page.locator('[data-detail="y"]')).toBeVisible();
  await expect(page.locator('[data-quand-meme]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('[data-ligne="x"]').click();
  await page.screenshot({ path: info.outputPath('quand-meme.png') });
  await verifierZones(page, 'faire quand même');
  await page.locator('[data-quand-meme]').click();
  await expect.poll(async () => (await ligne(page, 'x')).dep).toBe(LUNDI);
  await expect(page.locator('[data-ligne="x"]')).toContainText('J0');
  await page.locator('[data-message-annulable]').getByRole('button').click();
  await expect.poll(async () => 'dep' in (await ligne(page, 'x'))).toBe(false);
});
test('« Relire le CM d\'anatomie » : Ma journée et Agenda, facultatif, sans rien à noter ; sauté, il disparaît', async ({ page }, info) => {
  await preparer(page, '2027-01-11T12:30:00Z', { lignes: [cours('x', 0, 'Paroi inventée'), cours('y', 0, 'Loge inventée')] });
  const bloc = page.locator('[data-place-relire]');
  await expect(bloc).toHaveCount(1);
  await expect(bloc).toContainText('Relire le CM d\'anatomie');
  await expect(bloc).not.toContainText('abdomen'); // une autre anatomie que celle du cours était nommée
  await bloc.locator('[data-choisir]').click();
  await expect(page.locator('[data-detail-jour]')).toContainText('rien à noter');
  await expect(page.locator('[data-detail-jour]').getByRole('button', { name: /Commencer|Déjà fait/ })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('relire.png') });
  await verifierZones(page, 'relire le CM');
  const debut = Number(await bloc.getAttribute('data-place-relire'));
  await page.evaluate(() => { location.hash = '#/agenda'; });
  await page.getByText('Relire le CM d\'anatomie').first().click();
  await expect(page.getByText('rien à noter').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('relire-agenda.png') });
  await page.clock.setFixedTime(new Date(Date.parse('2027-01-10T23:00:00Z') + (debut + 16) * 60_000));
  await page.goto('/#/planning');
  await page.reload();
  await expect(page.locator('[data-ajouter-cours]')).toBeEnabled();
  await expect(bloc).toHaveCount(0);
});
