import { expect, test, type Page } from '@playwright/test';
import { FauxAgenda } from '../tests/aides/fauxAgenda';
import { fermerReglage, mettreClient, neplusSuivre, ouvrirReglage, suivreDossier } from '../tests/aides/reglages';

// Google est simulé : faux script Google Identity Services et fausse API Drive. Aucune vraie connexion.
test.use({ serviceWorkers: 'block' });
const CLIENT = '123456789-testtesttest.apps.googleusercontent.com';
const DOSSIER = 'application/vnd.google-apps.folder';
const LIEN = 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv';

const FAUX_GIS = `
window.__gis = { calls: [] };
window.google = { accounts: { oauth2: { initTokenClient(cfg) {
  return { requestAccessToken(o) {
    window.__gis.calls.push(o || {});
    if (window.__gis.ferme) return cfg.error_callback({ type: 'popup_closed' });
    setTimeout(() => cfg.callback({ access_token: 'tok' + window.__gis.calls.length, expires_in: window.__expires || 3600 }), 0);
  } };
} } } };`;

async function simulerGoogle(page: Page, etat: { compte: { emailAddress: string; permissionId: string }; ecartDrive?: (u: URL) => number | null }): Promise<FauxAgenda> {
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
  const agenda = new FauxAgenda();
  await page.route('https://www.googleapis.com/calendar/v3/**', (r) => { const x = agenda.repondre(r.request().url(), r.request().method(), r.request().postData())!; return r.fulfill({ status: x.status, contentType: 'application/json', body: x.body }); });
  await page.route('https://www.googleapis.com/drive/v3/**', (r) => {
    const u = new URL(r.request().url());
    const code = etat.ecartDrive?.(u);
    if (code) return r.fulfill({ status: code, body: 'erreur' });
    const json = (o: unknown) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
    if (u.pathname.endsWith('/about')) return json({ user: etat.compte });
    if (u.pathname.includes('/files/1AbC')) return json({ name: 'Biologie cellulaire', mimeType: DOSSIER });
    const q = u.searchParams.get('q') ?? '';
    if (q.includes("'1AbCdEfGhIjKlMnOpQrStUv' in parents")) {
      return json({ files: [
        { id: 'f1', name: 'FC actu chapitre 1.pdf', mimeType: 'application/pdf' },
        { id: 'd2', name: 'S2', mimeType: DOSSIER },
        { id: 'd1', name: 'S1', mimeType: DOSSIER },
      ] });
    }
    if (q.includes("'d2' in parents")) return json({ files: [{ id: 'f2', name: 'ACC sujet 2024.pdf', mimeType: 'application/pdf' }] });
    return json({ files: [{ id: 'fS1', name: 'ne-doit-pas-apparaitre.pdf', mimeType: 'application/pdf' }] });
  });
  return agenda;
}
const MOI = { emailAddress: 'moi@gmail.com', permissionId: 'P1' };
const appels = (page: Page) => page.evaluate(() => (window as unknown as { __gis: { calls: { prompt?: string; hint?: string }[] } }).__gis.calls);

async function connecter(page: Page) {
  await page.goto('/#/reglages/compte');
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
}

test.describe('connexion Google (simulée)', () => {
  test('première connexion : sélecteur de compte normal, puis compte lié affiché', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await connecter(page);
    await expect(page.locator('[data-statut]')).toHaveText('Connecté');
    expect(await appels(page)).toEqual([{ prompt: 'select_account' }]);
    await page.reload();
    await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  });

  test('renouvellement : au prochain appui ordinaire, avec l\'adresse enregistrée, sans choix de compte, une seule fois', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await page.addInitScript(() => { (window as unknown as { __expires: number }).__expires = 300; }); // moins de 10 minutes
    await connecter(page);
    await page.locator('.reglages-version').click(); // appui ordinaire
    await page.waitForFunction(() => (window as unknown as { __gis: { calls: unknown[] } }).__gis.calls.length >= 2);
    const c = await appels(page);
    expect(c[1]).toEqual({ prompt: '', hint: 'moi@gmail.com' });
    await page.addInitScript(() => undefined);
    await page.evaluate(() => { (window as unknown as { __expires: number }).__expires = 3600; });
    await page.locator('.reglages-version').click();
    await page.locator('.reglages-version').click();
    await page.waitForTimeout(300);
    expect((await appels(page)).length).toBe(3); // un seul renouvellement de plus, puis le jeton est frais
  });

  test('un bouton qui a besoin du geste ne déclenche pas le renouvellement', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await page.addInitScript(() => { (window as unknown as { __expires: number }).__expires = 300; });
    await connecter(page);
    await page.goto('/#/reglages/cours');
    await suivreDossier(page, LIEN);
    await page.waitForTimeout(300);
    await ouvrirReglage(page, 'liste-fichiers');
    await page.waitForTimeout(300);
    const avant = (await appels(page)).length;
    await page.getByRole('button', { name: 'Actualiser la liste' }).click();
    await page.waitForTimeout(300);
    expect((await appels(page)).length).toBe(avant);
  });

  // Décision de l'utilisateur : le jeton est gardé sur l'appareil pendant son heure de vie, pour ne pas rouvrir la fenêtre Google à chaque réouverture.
  const CLE_JETON = 'pass.google.jeton';
  const jetonGarde = (page: Page) => page.evaluate((k) => localStorage.getItem(k), CLE_JETON);

  test('réouverture de l\'app dans l\'heure : aucune nouvelle fenêtre Google, la connexion est reprise', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await connecter(page);
    expect(JSON.parse((await jetonGarde(page))!)).toMatchObject({ jeton: 'tok1', permissionId: 'P1', clientId: CLIENT });
    await page.reload(); // réouverture : la mémoire de la page est vide
    await expect(page.locator('[data-statut]')).toHaveText('Connecté');
    await page.locator('.reglages-version').click(); // un appui ordinaire
    await page.waitForTimeout(400);
    expect(await appels(page)).toEqual([]); // le script Google est rechargé à neuf : aucune demande de jeton
  });

  test('un jeton expiré est effacé à la réouverture, et le renouvellement reste demandé au prochain appui', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await connecter(page);
    await page.evaluate((k) => { const j = JSON.parse(localStorage.getItem(k)!); j.expiration = Date.now() - 1000; localStorage.setItem(k, JSON.stringify(j)); }, CLE_JETON);
    await page.reload();
    expect(await jetonGarde(page)).toBeNull(); // effacé dès qu'il est trouvé expiré
    await page.locator('.reglages-version').click();
    await page.waitForFunction(() => (window as unknown as { __gis: { calls: unknown[] } }).__gis.calls.length >= 1);
  });

  test('un jeton gardé pour un autre compte n\'est jamais repris', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await connecter(page);
    await page.evaluate((k) => { const j = JSON.parse(localStorage.getItem(k)!); j.permissionId = 'P9'; localStorage.setItem(k, JSON.stringify(j)); }, CLE_JETON);
    await page.reload();
    expect(await jetonGarde(page)).toBeNull();
    await expect(page.locator('[data-statut]')).not.toHaveText('Connecté');
  });

  test('changer d\'identifiant client efface le jeton gardé', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await connecter(page);
    expect(await jetonGarde(page)).not.toBeNull();
    await mettreClient(page, '987654321-autreautreautre.apps.googleusercontent.com');
    expect(await jetonGarde(page)).toBeNull();
  });

  test('une session expirée (401) efface le jeton gardé', async ({ page }) => {
    let expire = false;
    await simulerGoogle(page, { compte: MOI, ecartDrive: (u) => (expire && u.pathname.includes('/files') && (u.searchParams.get('q') ?? '').includes(' in parents') ? 401 : null) });
    await connecter(page);
    expire = true;
    await page.goto('/#/reglages/cours');
    await suivreDossier(page, LIEN);
    await expect(page.locator('.bandeau-google')).toBeVisible();
    expect(await jetonGarde(page)).toBeNull();
  });

  test('un autre compte est refusé, dit clairement, et la lecture du Drive est suspendue', async ({ page }) => {
    const etat = { compte: MOI };
    await simulerGoogle(page, etat);
    await connecter(page);
    etat.compte = { emailAddress: 'autre@gmail.com', permissionId: 'P2' };
    await ouvrirReglage(page, 'connexion-avancee');
    await page.getByRole('button', { name: 'Tester un autre compte' }).click();
    await expect(page.locator('.message.alerte')).toHaveText('Mauvais compte Google. Reconnecte-toi avec moi@gmail.com.');
    await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
    await expect(page.locator('.bandeau-google')).toBeVisible();
    await expect(page.locator('.bandeau-google')).toContainText('Mauvais compte Google. Reconnecte-toi avec moi@gmail.com.');
  });

  test('onglet Agenda avec un autre compte : dit clairement, et la dernière lecture reste montrée avec son heure', async ({ page }) => {
    const etat = { compte: MOI };
    const agenda = await simulerGoogle(page, etat);
    await connecter(page);
    await expect.poll(() => agenda.lectures).toBe(1);
    etat.compte = { emailAddress: 'autre@gmail.com', permissionId: 'P2' };
    await ouvrirReglage(page, 'connexion-avancee');
    await page.getByRole('button', { name: 'Tester un autre compte' }).click();
    await expect(page.locator('.message.alerte')).toContainText('Mauvais compte Google.');
    await page.evaluate(() => { location.hash = '#/agenda'; });
    await expect(page.locator('[data-pied]')).toContainText('Google Agenda pas relu : événements lus');
    await expect(page.locator('[data-pied] [data-agenda-alerte]')).toHaveText('Mauvais compte Google. Reconnecte-toi avec moi@gmail.com.');
  });

  test('Google Agenda : lu une fois par connexion, jamais avec un mauvais compte, relu tout de suite après « Changer de compte »', async ({ page }) => {
    const etat = { compte: MOI };
    const agenda = await simulerGoogle(page, etat);
    await connecter(page);
    await expect.poll(() => agenda.lectures).toBe(1);
    await page.waitForTimeout(500);
    expect(agenda.lectures).toBe(1); // aucune boucle
    etat.compte = { emailAddress: 'autre@gmail.com', permissionId: 'P2' };
    await ouvrirReglage(page, 'connexion-avancee');
    await page.getByRole('button', { name: 'Tester un autre compte' }).click();
    await expect(page.locator('.message.alerte')).toContainText('Mauvais compte Google.');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(500);
    expect(agenda.lectures).toBe(1); // l'agenda de l'autre compte n'est jamais lu
    await fermerReglage(page);
    await page.getByRole('button', { name: 'Changer de compte' }).last().click();
    await page.getByRole('button', { name: 'Choisir un autre compte' }).click();
    await expect(page.locator('[data-compte]')).toHaveText('Compte lié : autre@gmail.com');
    await expect.poll(() => agenda.lectures).toBe(2);
    await page.waitForTimeout(500);
    expect([agenda.lectures, agenda.ecritures]).toEqual([2, []]);
  });

  test('« Changer de compte » demande confirmation puis lie le nouveau compte', async ({ page }) => {
    const etat = { compte: MOI };
    await simulerGoogle(page, etat);
    await connecter(page);
    etat.compte = { emailAddress: 'nouveau@gmail.com', permissionId: 'P3' };
    await page.getByRole('button', { name: 'Changer de compte' }).click();
    await page.getByRole('button', { name: 'Choisir un autre compte' }).click();
    await expect(page.locator('[data-compte]')).toHaveText('Compte lié : nouveau@gmail.com');
  });

  test('fenêtre fermée : bandeau « Session Google expirée », pas de nouvel essai à chaque appui, reconnexion par le bandeau', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await page.addInitScript(() => { (window as unknown as { __expires: number }).__expires = 300; });
    await connecter(page);
    await page.evaluate(() => { (window as unknown as { __gis: { ferme: boolean } }).__gis.ferme = true; });
    await page.locator('.reglages-version').click();
    await expect(page.locator('.bandeau-google')).toHaveText('Session Google expirée — toucher pour reconnecter');
    const n = (await appels(page)).length;
    await page.locator('.reglages-version').click();
    await page.locator('.reglages-version').click();
    await page.waitForTimeout(200);
    expect((await appels(page)).length).toBe(n);
    await page.evaluate(() => { (window as unknown as { __gis: { ferme: boolean } }).__gis.ferme = false; });
    await page.locator('.bandeau-google').click();
    await expect(page.locator('.bandeau-google')).toBeHidden();
  });
});

test.describe('dossiers suivis et liste des fichiers (simulés)', () => {
  test('liste les fichiers des dossiers suivis, sous-dossiers compris, sans le S1 ; retirer un dossier ne touche à rien', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await connecter(page);
    await page.goto('/#/reglages/cours');
    await expect(page.locator('.vide').first()).toContainText('Aucun dossier suivi');
    await suivreDossier(page, 'https://exemple.com/pas-un-dossier');
    await expect(page.locator('.message').first()).toContainText('n\'est pas celui d\'un dossier Google Drive');
    await suivreDossier(page, LIEN);
    await expect(page.locator('.etat-liste')).toContainText('2 fichiers');
    await expect(page.locator('.fichier-nom')).toHaveText(['FC actu chapitre 1.pdf', 'ACC sujet 2024.pdf']);
    await expect(page.locator('[data-dossier] .case-nom')).toHaveText('Biologie cellulaire');
    await expect(page.locator('.fichier small').nth(1)).toHaveText('Biologie cellulaire / S2');
    // Liste fermée par défaut : seule sa case, avec le nombre de fichiers, se voit, et elle l'ouvre.
    await expect(page.locator('.fichier-nom').first()).toBeHidden();
    await expect(page.getByLabel('Filtrer les fichiers')).toBeHidden();
    await ouvrirReglage(page, 'liste-fichiers');
    await expect(page.locator('.fichier-nom').first()).toBeVisible();
    await page.getByLabel('Filtrer les fichiers').fill('acc');
    await expect(page.locator('.fichier-nom')).toHaveText(['ACC sujet 2024.pdf']);
    await neplusSuivre(page);
    await expect(page.locator('.fichier')).toHaveCount(0);
    await expect(page.locator('.message').first()).toContainText('Rien n\'a été modifié sur ton Drive');
  });

  test('un nom de fichier piégé s\'affiche comme du texte, jamais comme du HTML', async ({ page }) => {
    await simulerGoogle(page, { compte: MOI });
    await page.route('https://www.googleapis.com/drive/v3/files?**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ files: [{ id: 'x', name: '<img src=x onerror=alert(1)>.pdf', mimeType: 'application/pdf' }] }) }));
    await connecter(page);
    await page.goto('/#/reglages/cours');
    await suivreDossier(page, LIEN);
    await expect(page.locator('.fichier-nom')).toHaveText('<img src=x onerror=alert(1)>.pdf');
    await expect(page.locator('.fichier-nom img')).toHaveCount(0);
    await ouvrirReglage(page, 'liste-fichiers');
    await page.locator('.fichier').click(); // et dans son détail
    await expect(page.locator('.fen:visible .faits')).toContainText('<img src=x onerror=alert(1)>.pdf');
    await expect(page.locator('.fen:visible img')).toHaveCount(0);
  });

  test('session expirée pendant la lecture : la lecture attend, rien n\'est affiché comme « vide », puis reprend après reconnexion', async ({ page }) => {
    let expire = true;
    await simulerGoogle(page, { compte: MOI,
      // seule la lecture du dossier suivi expire ici : la sauvegarde (étape 3) fait ses propres lectures, avec ses propres règles
      ecartDrive: (u) => (expire && u.pathname.includes('/files') && (u.searchParams.get('q') ?? '').includes(' in parents') ? 401 : null) });
    await connecter(page);
    await page.goto('/#/reglages/cours');
    await suivreDossier(page, LIEN);
    await expect(page.locator('.bandeau-google')).toHaveText('Session Google expirée — toucher pour reconnecter');
    await expect(page.locator('.etat-liste')).toContainText('La lecture reprend toute seule');
    expire = false;
    await page.locator('.bandeau-google').click();
    await expect(page.locator('.fichier-nom')).toHaveText(['FC actu chapitre 1.pdf', 'ACC sujet 2024.pdf']);
  });

  test('Google en panne passagère : la dernière liste reste, avec un message', async ({ page }) => {
    let panne = false;
    await simulerGoogle(page, { compte: MOI, ecartDrive: (u) => (panne && u.pathname.includes('/files') ? 400 : null) });
    await connecter(page);
    await page.goto('/#/reglages/cours');
    await suivreDossier(page, LIEN);
    await expect(page.locator('.fichier')).toHaveCount(2);
    panne = true;
    await ouvrirReglage(page, 'liste-fichiers');
    await page.getByRole('button', { name: 'Actualiser la liste' }).click();
    await expect(page.locator('.etat-liste')).toContainText('La dernière liste connue reste affichée');
    await expect(page.locator('.fichier')).toHaveCount(2);
  });
});

test('le retour de la connexion par redirection nettoie l\'adresse et lie le compte', async ({ page }) => {
  await simulerGoogle(page, { compte: MOI });
  await page.goto('/');
  await page.evaluate(() => { localStorage.setItem('pass.google.state', 'etat-test'); localStorage.setItem('pass.google', JSON.stringify({ clientId: 'x', methode: 'redirection', compte: null, dossiers: [] })); });
  await page.goto('about:blank'); // le vrai retour de Google est une navigation complète
  await page.goto('/#access_token=tokredir&expires_in=3599&state=etat-test&token_type=Bearer');
  await expect(page.locator('[data-ecran="accueil"] h1')).toBeVisible(); // son titre est la date depuis l'étape 15
  expect(new URL(page.url()).hash).toBe('');
  await page.goto('/#/reglages/compte');
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
});

test('« Tester un autre compte » avec un jeton presque expiré ne demande qu\'un seul jeton', async ({ page }) => {
  await simulerGoogle(page, { compte: MOI });
  await page.addInitScript(() => { (window as unknown as { __expires: number }).__expires = 300; });
  await connecter(page);
  await ouvrirReglage(page, 'connexion-avancee');
  await page.waitForTimeout(300);
  const avant = (await appels(page)).length;
  await page.getByRole('button', { name: 'Tester un autre compte' }).click();
  await page.waitForTimeout(300);
  const c = await appels(page);
  expect(c.length).toBe(avant + 1);
  expect(c[avant]).toEqual({ prompt: 'select_account' });
});

test('un dossier retiré pendant la lecture ne réapparaît pas, un dossier ajouté pendant la lecture est lu', async ({ page }) => {
  await simulerGoogle(page, { compte: MOI });
  await page.route('https://www.googleapis.com/drive/v3/files?**', async (r) => {
    await new Promise((ok) => setTimeout(ok, 400)); // lecture lente
    await r.fallback();
  });
  await connecter(page);
  await page.goto('/#/reglages/cours');
  await suivreDossier(page, LIEN);
  await neplusSuivre(page); // retiré pendant la lecture
  await page.waitForTimeout(2500);
  await expect(page.locator('.fichier')).toHaveCount(0);
  await suivreDossier(page, LIEN);
  await expect(page.locator('.fichier')).toHaveCount(2, { timeout: 10_000 });
});
