import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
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
  if (!(await nuage(page).isVisible())) await page.goto('/#/'); // tout va bien : le nuage n'est plus que sur l'Accueil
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

test('nuage redessiné entre l\'appui et le relâchement du doigt : le toucher n\'est pas perdu', async ({ page }) => {
  const drive = new FauxDrive();
  await simuler(page, drive);
  // Le Drive ne répond qu'une fois le doigt posé sur le nuage.
  let repondre = (): void => undefined;
  const doigtPose = new Promise<void>((ok) => { repondre = ok; });
  await page.route('https://www.googleapis.com/drive/v3/files?**', async (r) => { await doigtPose; await r.fallback(); });
  await connecter(page);
  await page.goto('/#/'); // quand tout va bien, le nuage n'est plus que sur l'Accueil
  await expect(nuage(page)).not.toHaveAttribute('aria-label', /en attente de ta réponse/);
  const b = (await nuage(page).locator('svg').boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  repondre();
  await expect(nuage(page)).toHaveAttribute('aria-label', /en attente de ta réponse/);
  await page.mouse.up();
  await expect(nuage(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('c\'est bien ta première utilisation ?')).toBeVisible();
});

test('un second onglet est en lecture seule : il n\'écrit rien et le dit', async ({ page, context }) => {
  const drive = new FauxDrive();
  await simuler(page, drive);
  await connecter(page);
  await ouvrirPanneau(page);
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  const base = () => page.evaluate(() => new Promise<string>((ok, ko) => {
    const o = indexedDB.open('revision-pass-preview');
    o.onerror = () => ko(o.error);
    o.onsuccess = () => {
      const noms = [...o.result.objectStoreNames];
      const t = o.result.transaction(noms);
      const tout: Record<string, unknown> = {};
      for (const n of noms) { const q = t.objectStore(n).getAll(); q.onsuccess = () => { tout[n] = q.result; }; }
      t.oncomplete = () => { o.result.close(); ok(JSON.stringify(tout)); };
    };
  }));
  const ecritures = () => drive.journal.filter((j) => j.methode !== 'GET').length;
  // Le premier onglet finit d'abord son travail (copies du jour et de la semaine) : plus rien ne bouge pendant une seconde.
  await expect(async () => {
    const [b, n] = [await base(), ecritures()];
    await page.waitForTimeout(1000);
    expect([await base(), ecritures()]).toEqual([b, n]);
  }).toPass({ timeout: 15_000 });
  const avant = await base();
  const envois = ecritures();
  const autre = await context.newPage();
  await simuler(autre, drive);
  await autre.goto('/#/reglages/compte');
  await expect(autre.locator('[data-bandeau-base]')).toContainText('déjà ouvert dans un autre onglet', { timeout: 10_000 });
  await expect(page.locator('[data-bandeau-base]')).toBeHidden();
  // Un changement essayé dans le second onglet est refusé : la base du navigateur et le Drive restent exactement les mêmes.
  await autre.getByLabel('Marge de sécurité').fill('9');
  await expect(autre.locator('[data-enregistre="non"]')).toContainText('lecture seule');
  await autre.close({ runBeforeUnload: false });
  expect(await base()).toBe(avant);
  expect(ecritures()).toBe(envois);
});

test('sauvegarde qui se bloque en pleine séance : l\'en-tête et la barre reviennent tout seuls, avec le nuage rouge', async ({ page }) => {
  test.setTimeout(60_000);
  await simuler(page, new FauxDrive());
  await page.goto('/#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toBeVisible();
  const cartes = (f: { mettre?: unknown[]; oter?: string[] }): Promise<void> => page.evaluate(async (x) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('revision-pass-preview'); r.onsuccess = () => ok(r.result); });
    const t = db.transaction('flashcards', 'readwrite');
    for (const c of x.mettre ?? []) t.objectStore('flashcards').put(c);
    for (const id of x.oter ?? []) t.objectStore('flashcards').delete(id);
    await new Promise<void>((ok) => { t.oncomplete = () => ok(); });
    db.close();
  }, f);
  const ids = Array.from({ length: 30 }, (_, i) => `c${i + 1}`);
  await cartes({ mettre: ids.map((id) => carteDe(id, {})) });
  await page.reload();
  await connecter(page);
  await ouvrirPanneau(page);
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/flashcards');
  await page.locator('[data-lancer-chapitre]').first().click();
  await expect(page.locator('[data-carte-seance]')).toBeVisible();
  await expect(page.locator('.entete-seance')).toBeHidden();
  // Un tiers des cartes disparaît de ce navigateur : le garde-fou refuse l'envoi suivant.
  await cartes({ oter: ids.slice(20) });
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="4"]').click();
  await expect(page.locator('[data-ligne-progression]')).toHaveText('2 / 30');
  await page.evaluate(() => { window.dispatchEvent(new Event('online')); });
  await expect(nuage(page)).toHaveAttribute('data-etat', 'bloquee', { timeout: 15_000 });
  await expect(page.locator('.entete-seance')).toBeVisible();
  await expect(nuage(page)).toBeVisible();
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

async function demarrerPret(page: Page, drive: FauxDrive): Promise<void> {
  await simuler(page, drive);
  await connecter(page);
  await ouvrirPanneau(page);
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
}

test('panneau du nuage : « Sauvegarder maintenant » est grisé pendant la sauvegarde, puis le panneau dit que tout est à jour', async ({ page }) => {
  const drive = new FauxDrive();
  await demarrerPret(page, drive);
  await page.waitForTimeout(1500); // les copies du premier envoi se terminent
  // Drive est tenu fermé : la sauvegarde qui suit une modification reste en cours tant que je ne l'ouvre pas
  let ouvrir!: () => void;
  const porte = new Promise<void>((ok) => { ouvrir = ok; });
  const ancien = drive.fetch;
  drive.fetch = async (...a) => { await porte; return ancien(...a); };
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(LIEN);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click(); // une modification à sauvegarder
  await expect(page.locator('.fichier-nom')).toHaveCount(1);
  await ouvrirPanneau(page);
  const bouton = page.getByRole('button', { name: 'Sauvegarder maintenant' });
  await expect(etat(page)).toContainText('Sauvegarde en cours', { timeout: 15_000 });
  await expect(bouton).toBeDisabled(); // pendant une sauvegarde, le bouton est grisé
  ouvrir();
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 30_000 }); // et le panneau suit la fin de la sauvegarde
  await expect(page.getByText('Sauvegarde en cours')).toHaveCount(0);
  await expect(bouton).toBeEnabled();
  await bouton.click();
  await expect(page.getByText('C\'est fait : ta sauvegarde est à jour sur le Drive.')).toBeVisible({ timeout: 15_000 });
});

test('Diagnostic : la confirmation d\'effacement passe à la ligne et laisse voir le bouton « Effacer »', async ({ page }) => {
  await page.goto('/#/reglages/diagnostic');
  await page.locator('[data-effacer-local]').click();
  const confirmation = page.locator('[data-confirmation-effacer]');
  await expect(confirmation).toBeVisible();
  const bouton = confirmation.getByRole('button', { name: 'Effacer', exact: true });
  await expect(bouton).toBeVisible();
  // Choix de l'utilisateur (exception à 4.1) : rouge foncé un peu transparent, plus l'orange d'accent.
  const [fond, bord] = await bouton.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderColor]);
  expect(fond).toBe('rgba(170, 44, 40, 0.8)');
  expect(bord).toBe('rgba(170, 44, 40, 0.8)');
  const l = page.viewportSize()!.width;
  for (const el of [confirmation, confirmation.locator('p'), bouton, confirmation.getByRole('button', { name: 'Annuler' })]) {
    const r = (await el.boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(l);
  }
  expect(await page.evaluate(() => document.querySelector('.reglages-contenu')!.scrollWidth <= document.querySelector('.reglages-contenu')!.clientWidth)).toBe(true);
  await confirmation.getByRole('button', { name: 'Annuler' }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.locator('[data-effacer-local]')).toBeVisible();
});

test('import : le bouton de confirmation s\'appelle « Confirmer l\'import » et est vert ; la copie de sécurité s\'appelle « Avant import »', async ({ page }) => {
  const drive = new FauxDrive();
  await demarrerPret(page, drive);
  await page.getByRole('button', { name: 'Fermer' }).click(); // le panneau du nuage se ferme
  await page.goto('/#/reglages/sauvegardes');
  const lien = page.locator('a[download]');
  await expect(lien).toBeVisible({ timeout: 10_000 });
  const [telechargement] = await Promise.all([page.waitForEvent('download'), lien.click()]);
  const exportTexte = readFileSync((await telechargement.path())!, 'utf8');
  await page.getByLabel('Fichier à importer').setInputFiles({ name: 'export.json', mimeType: 'application/json', buffer: Buffer.from(exportTexte) });
  const confirmer = page.getByRole('button', { name: 'Confirmer l\'import' });
  await expect(confirmer).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importer', exact: true })).toHaveCount(0);
  const [fond, bord] = await confirmer.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderColor]);
  expect(fond).toBe('rgb(67, 160, 110)'); // un peu plus foncé que --juste (choix de l'utilisateur, 19/12/2026)
  expect(bord).toBe('rgb(67, 160, 110)');
  await confirmer.click();
  await expect(page.getByText('Import terminé')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Afficher mes copies' }).click();
  await expect(page.locator('[data-copie]').filter({ hasText: 'Avant import' })).toHaveCount(1);
  const titres = await page.locator('.copie-titre strong').allInnerTexts();
  for (const t of titres) expect(t).toMatch(/ \d{2}h\d{2} — /);
});

// Audit du 22/12/2026, n° 4.
test('export : prêt aussi quand l\'app est rouverte sur cette rubrique, et toujours avec mes dernières modifications', async ({ page }) => {
  await demarrerPret(page, new FauxDrive());
  await page.goto('/#/reglages/sauvegardes');
  const lien = page.locator('a[download]');
  await expect(lien).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await expect(lien).toBeVisible({ timeout: 10_000 });
  // Touché pendant que le fichier se refait : rien ne se télécharge, l'écran le dit, et je touche encore.
  const exporter = async (): Promise<string> => {
    let texte = '';
    await expect(async () => {
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 1_500 }), lien.click()]);
      texte = readFileSync((await d.path())!, 'utf8');
    }).toPass({ timeout: 10_000 });
    return texte;
  };
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(LIEN);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier-nom')).toHaveCount(1);
  // Une vérification du Drive lente : elle se termine quand la rubrique « Sauvegardes et données » est déjà affichée, fichier prêt.
  let finir = (): void => undefined;
  const lente = new Promise<void>((ok) => { finir = ok; });
  await page.route((u) => (u.searchParams.get('q') ?? '').includes("'1AbCdEfGhIjKlMnOpQrStUv' in parents"), async (r) => { await lente; await r.fallback(); });
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await page.goto('/#/reglages/sauvegardes');
  await expect(lien).toBeVisible();
  const avant = await exporter();
  expect(avant).not.toContain('FC actu chapitre 1.pdf');
  await page.getByLabel('Nom de la copie').fill('je tape un nom'); // la rubrique ne se redessine pas pendant la frappe
  finir();
  const ancien = await lien.getAttribute('href');
  await expect(lien).not.toHaveAttribute('href', ancien!, { timeout: 15_000 });
  expect(await exporter()).toContain('FC actu chapitre 1.pdf');
  await expect(page.getByLabel('Nom de la copie')).toHaveValue('je tape un nom');
});

test('restauration sans réseau : l\'écran dit que rien n\'a été changé, jamais « Copie restaurée »', async ({ page }) => {
  await simuler(page, new FauxDrive());
  await connecter(page);
  await ouvrirPanneau(page);
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(etat(page)).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.goto('/#/reglages/sauvegardes');
  await page.getByLabel('Nom de la copie').fill('essai');
  await page.getByRole('button', { name: 'Créer la copie' }).click();
  const message = page.locator('[data-message-sauvegardes]');
  await expect(message).toHaveText('Copie « essai » créée sur ton Drive.', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Afficher mes copies' }).click();
  const copie = page.locator('[data-copie]').filter({ hasText: 'essai' });
  await copie.getByRole('button', { name: 'Restaurer', exact: true }).click();
  await page.route('https://www.googleapis.com/**', (r) => r.abort());
  await page.getByRole('button', { name: 'Restaurer cette copie' }).click();
  await expect(message).toHaveText(/Google n'a pas répondu.*Rien n'a été changé\.$/, { timeout: 25_000 });
});

test('l\'app rouverte sans adresse de page revient à la dernière page ouverte, pas à l\'Accueil', async ({ page }) => {
  await page.goto('/#/cours');
  await expect(page.locator('h1')).toHaveText('Cours');
  await page.goto('about:blank');
  await page.goto('/'); // ouverture depuis l'écran d'accueil de l'iPad : aucune page dans l'adresse
  await expect(page.locator('h1')).toHaveText('Cours');
  expect(new URL(page.url()).hash).toBe('#/cours');
  await page.goto('/#/planning'); // une page demandée explicitement reste prioritaire
  await expect(page.locator('h1')).toHaveText('Planning');
});

test('retour de la connexion Google par redirection : l\'app revient sur la page où j\'étais, pas sur l\'Accueil', async ({ page }) => {
  const drive = new FauxDrive();
  await simuler(page, drive);
  await page.goto('/#/flashcards');
  await expect(page.locator('h1')).toHaveText('Flashcards');
  await page.evaluate(() => {
    localStorage.setItem('preview.pass.google.state', 'etat-test');
    localStorage.setItem('preview.pass.google', JSON.stringify({ clientId: 'x', methode: 'redirection', compte: null, dossiers: [] }));
  });
  await page.goto('about:blank'); // la vraie connexion quitte le site pour accounts.google.com
  await page.goto('/#access_token=tokredir&expires_in=3599&state=etat-test&token_type=Bearer'); // Google renvoie sur le site avec le jeton
  await expect(page.locator('h1')).toHaveText('Flashcards');
  expect(new URL(page.url()).hash).toBe('#/flashcards');
});

test('le jeton Google n\'est jamais dans une sauvegarde : ni dans les fichiers du Drive, ni dans l\'export', async ({ page }) => {
  const drive = new FauxDrive();
  await demarrerPret(page, drive);
  await page.goto('/#/reglages/cours');
  await page.getByLabel('Lien du dossier à suivre').fill(LIEN);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
  await expect(page.locator('.fichier-nom')).toHaveCount(1);
  await page.waitForTimeout(4500); // l'envoi suit la modification
  const stocke = await page.evaluate(() => localStorage.getItem('preview.pass.google.jeton'));
  expect(stocke).toContain('"jeton":"tok"'); // il est bien gardé sur l'appareil...
  const fichiers = [...drive.fichiers.values()].filter((f) => f.contenu);
  expect(fichiers.length).toBeGreaterThan(0);
  for (const f of fichiers) {
    const texte = gunzipSync(f.contenu!).toString('utf8');
    expect(texte, f.name).not.toContain('"tok"'); // ...mais jamais dans ce qui part sur le Drive
    expect(texte, f.name).not.toMatch(/jeton|access_token/i);
  }
});
