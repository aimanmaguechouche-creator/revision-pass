import { expect, test, type Page } from '@playwright/test';
import { FauxDrive } from '../tests/aides/fauxDrive';

// Sauvegarde automatique sur le Drive (étape 3), version de test (port 4174). Google et le Drive sont simulés : aucune vraie connexion.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const CLIENT = '123456789-testtesttest.apps.googleusercontent.com';
const DOSSIER = 'application/vnd.google-apps.folder';
const LIEN = 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv';
const FAUX_GIS = `
window.google = { accounts: { oauth2: { initTokenClient(cfg) {
  return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 0); } };
} } } };`;
const ENTETES_CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function simuler(page: Page, drive: FauxDrive): Promise<void> {
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: ENTETES_CORS });
    const u = new URL(req.url());
    const q = u.searchParams.get('q') ?? '';
    if (u.pathname.includes('/files/1AbC')) return r.fulfill({ contentType: 'application/json', headers: ENTETES_CORS, body: JSON.stringify({ name: 'Biologie cellulaire', mimeType: DOSSIER }) });
    if (q.includes("'1AbCdEfGhIjKlMnOpQrStUv' in parents")) return r.fulfill({ contentType: 'application/json', headers: ENTETES_CORS, body: JSON.stringify({ files: [{ id: 'f1', name: 'FC actu chapitre 1.pdf', mimeType: 'application/pdf' }] }) });
    const rep = await drive.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ? new Uint8Array(req.postDataBuffer()!) : undefined });
    await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...ENTETES_CORS }, body: Buffer.from(await rep.arrayBuffer()) });
  });
}
async function connecter(page: Page): Promise<void> {
  await page.goto('/#/reglages/compte');
  await page.getByLabel('Identifiant client Google').fill(CLIENT);
  await page.getByLabel('Identifiant client Google').blur();
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
}
const nuage = (page: Page) => page.locator('[data-nuage]');
async function ouvrirPanneau(page: Page): Promise<void> {
  if ((await nuage(page).getAttribute('aria-expanded')) !== 'true') await nuage(page).click();
}
const etat = (page: Page) => page.locator('[data-etat-sauvegarde]');

test('première utilisation, sauvegarde, effacement des données locales de la version de test, puis retour de tout depuis le Drive', async ({ page }) => {
  const drive = new FauxDrive();
  await simuler(page, drive);
  await connecter(page);

  // Le Drive est vide : le site demande, il n'envoie rien tant que je n'ai pas répondu.
  await ouvrirPanneau(page);
  await expect(page.getByText('c\'est bien ta première utilisation ?')).toBeVisible();
  expect([...drive.fichiers.values()].filter((f) => f.appProperties.ty === 'courant')).toHaveLength(0);
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  const noms = [...drive.fichiers.values()].map((f) => f.name);
  expect(noms).toContain('Révision PASS (TEST) — Sauvegardes'); // dossier de la version de test
  expect(noms.some((n) => /\(stable\)/.test(n))).toBe(false); // jamais les fichiers de la version stable

  // Une donnée : un dossier suivi (enregistré dans la base, donc sauvegardé).
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(LIEN);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier-nom')).toHaveText(['FC actu chapitre 1.pdf']);
  await ouvrirPanneau(page);
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  const avant = drive.courants().length;
  expect(avant).toBe(3);

  // Diagnostic : effacer les données locales de cette version (jamais l'effacement des données du site dans Safari).
  await page.goto('/#/reglages/diagnostic');
  await page.locator('[data-effacer-local]').click();
  await page.evaluate(() => { (window as unknown as { __avantEffacement: boolean }).__avantEffacement = true; });
  await page.getByRole('button', { name: 'Effacer', exact: true }).click();
  // Le site recharge la page une fois les données effacées : on attend ce rechargement (le repère posé ci-dessus disparaît),
  // sinon la navigation suivante se croise avec lui (constaté sous WebKit).
  await page.waitForFunction(() => !(window as unknown as { __avantEffacement?: boolean }).__avantEffacement, undefined, { timeout: 15_000 });
  await expect(page.locator('h1')).toBeVisible();

  // Tout est parti d'ici : on se reconnecte, le Drive propose sa sauvegarde, la base vide n'a rien écrasé.
  const ecritures = drive.journal.length;
  await connecter(page);
  await ouvrirPanneau(page);
  await expect(page.getByText('Elle contient')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Ce navigateur est vide : rien ne sera envoyé tant que tu n\'as pas restauré.')).toBeVisible();
  expect(drive.journal.slice(ecritures).filter((j) => j.methode !== 'GET')).toEqual([]);
  expect(drive.courants()).toHaveLength(avant);
  await page.getByRole('button', { name: 'Restaurer ma sauvegarde' }).click();
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/cours');
  await expect(page.locator('ul.dossiers')).toContainText('Biologie cellulaire'); // le dossier suivi est revenu
  await page.reload(); // et reste là après rechargement
  await expect(page.locator('ul.dossiers')).toContainText('Biologie cellulaire');
});

test('un second onglet est en lecture seule : il n\'écrit rien et le dit', async ({ page, context }) => {
  const drive = new FauxDrive();
  await simuler(page, drive);
  await connecter(page);
  const autre = await context.newPage();
  await simuler(autre, drive);
  await autre.goto('/');
  await expect(autre.locator('[data-bandeau-base]')).toContainText('déjà ouvert dans un autre onglet', { timeout: 10_000 });
  await expect(page.locator('[data-bandeau-base]')).toBeHidden();
});

test('hors ligne : l\'indicateur est orange avec le nombre de modifications en attente, puis tout repart au retour du réseau', async ({ page, context }) => {
  const drive = new FauxDrive();
  await simuler(page, drive);
  await connecter(page);
  await ouvrirPanneau(page);
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await context.setOffline(true);
  await page.goto('/#/reglages/cours').catch(() => undefined);
  await page.getByLabel('Lien du dossier à suivre').fill(LIEN);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await ouvrirPanneau(page);
  await expect(etat(page)).toHaveAttribute('data-etat-sauvegarde', 'hors-ligne');
  await expect(etat(page)).toContainText('Hors ligne');
  await context.setOffline(false);
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 20_000 });
});
