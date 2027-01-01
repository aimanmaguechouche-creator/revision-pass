import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { FauxDrive } from '../tests/aides/fauxDrive';
import { verifierZones } from '../tests/aides/zones';
import { debutListe, ouvrirDetail, fermerReglage, mettreCle, mettreClient, ouvrirReglage, suivreDossier } from '../tests/aides/reglages';

// Les réglages ne se perdent jamais : gardés après une fermeture complète de l'app, et jamais écrasés pendant le démarrage,
// même quand Google répond lentement (test iPad du 22/12/2026). Google, le Drive et Gemini sont simulés.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const CLIENT = '123456789-testtesttest.apps.googleusercontent.com';
const DOSSIER = 'application/vnd.google-apps.folder';
const RACINE = '1AbCdEfGhIjKlMnOpQrStUv';
const FAUX_GIS = `
window.google = { accounts: { oauth2: { initTokenClient(cfg) {
  return { requestAccessToken() { setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 0); } };
} } } };`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const MODELES = [['gemini-helium', 'Gemini Helium'], ['gemini-4-hydrogen', 'Gemini 4 Hydrogen']];

class Monde {
  drive = new FauxDrive();
  listes = 0; // demandes de la liste des modèles
  private porte: Promise<void> | null = null;
  private ouvrirPorte: () => void = () => undefined;
  retenirGoogle(): void { this.porte = new Promise((ok) => { this.ouvrirPorte = ok; }); }
  laisserPasser(): void { this.ouvrirPorte(); this.porte = null; }
  async installer(c: BrowserContext): Promise<void> {
    await c.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'application/javascript', body: FAUX_GIS }));
    await c.route('https://www.googleapis.com/**', async (r) => {
      const req = r.request();
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      if (this.porte) await this.porte;
      const rep = await this.drive.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ? new Uint8Array(req.postDataBuffer()!) : undefined });
      await r.fulfill({ status: rep.status, headers: { ...Object.fromEntries(rep.headers), ...CORS }, body: Buffer.from(await rep.arrayBuffer()) }).catch(() => undefined); // page fermée entre-temps
    });
    await c.route('https://generativelanguage.googleapis.com/**', async (r) => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      this.listes++;
      return r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ models: MODELES.map(([id, nom]) => ({ name: `models/${id}`, displayName: nom, supportedGenerationMethods: ['generateContent'] })) }) });
    });
  }
}
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); };
const sauvegardee = (page: Page) => expect(page.locator('[data-nuage]')).toHaveAttribute('data-etat', 'ok', { timeout: 15_000 });
const enregistre = (page: Page) => page.locator('[data-enregistre="oui"]', { hasText: /^Enregistré$/ });
// Le signe précédent est caché avant chaque changement : celui qui apparaît est bien le sien.
async function changerSur(page: Page, f: () => Promise<unknown>): Promise<void> {
  await page.evaluate(() => { const s = document.querySelector<HTMLElement>('[data-enregistre]'); if (s) s.hidden = true; });
  await f();
  await expect(enregistre(page)).toBeVisible();
}
async function preparer(context: BrowserContext, page: Page): Promise<Monde> {
  const m = new Monde();
  m.drive.agenda.agendas.push({ id: 'sport@exemple', summary: 'Sport fictif' });
  m.drive.ajouter({ id: RACINE, name: 'PREPA 2026-2027', mimeType: DOSSIER });
  await m.installer(context);
  await page.goto('/#/reglages/compte');
  await mettreClient(page, CLIENT);
  await page.getByRole('button', { name: 'Se connecter à Google' }).click();
  await expect(page.locator('[data-compte]')).toHaveText('Compte lié : moi@gmail.com');
  await page.locator('[data-nuage]').click();
  await page.getByRole('button', { name: 'Oui, c\'est ma première utilisation' }).click();
  await expect(page.locator('[data-etat-sauvegarde]')).toContainText('Tout est sauvegardé', { timeout: 15_000 });
  await page.locator('[data-nuage]').click(); // referme le panneau de la sauvegarde, qui cache une partie de la page
  await aller(page, '#/reglages/compte');
  await mettreCle(page, 'AIza' + 'x'.repeat(35));
  await expect(page.locator('[data-modele]')).toHaveCount(2);
  return m;
}
// La rubrique Gemini se redessine encore plusieurs fois après l'apparition des modèles, et parfois encore après : le site cherche en même temps
// mon ancien choix dans la sauvegarde. Une case mesurée à ce moment peut être déjà remplacée (essai n° 58 de GitHub, 23/12/2026 : largeur
// « NaN »). Attend une seconde entière sans aucun dessin ; échoue si ça n'arrive jamais.
async function dessinFini(page: Page): Promise<void> {
  await page.locator('[data-bloc="gemini"]').evaluate((zone) => new Promise<void>((ok, ko) => {
    const limite = setTimeout(() => ko(new Error('la rubrique Gemini se redessine sans arrêt')), 15_000);
    const fini = (): void => { clearTimeout(limite); o.disconnect(); ok(); };
    let calme = setTimeout(fini, 1000);
    const o = new MutationObserver(() => { clearTimeout(calme); calme = setTimeout(fini, 1000); });
    o.observe(zone, { childList: true });
  }));
}
// Fermeture complète de l'app, puis réouverture (la page est détruite, la base du navigateur reste).
async function rouvrir(context: BrowserContext, page: Page, ancre: string): Promise<Page> {
  await page.close();
  const p = await context.newPage();
  await p.goto(`/${ancre}`);
  return p;
}

test('démarrage lent de Google : les vrais réglages s\'affichent tout de suite, et en changer un n\'efface pas les autres', async ({ context, page }) => {
  const m = await preparer(context, page);
  await ouvrirReglage(page, 'limites-gemini');
  await page.getByLabel('Marge de sécurité').fill('5');
  await page.getByLabel('Marge de sécurité').blur();
  await sauvegardee(page);

  m.retenirGoogle();
  let p = await rouvrir(context, page, '#/reglages/compte');
  await expect.soft(p.locator('[data-modele]')).toHaveCount(2);
  await expect.soft(p.getByLabel('Marge de sécurité')).toHaveValue('5');
  await ouvrirReglage(p, 'limites-gemini');
  await p.getByLabel('Plafond de la version de test').fill('12');
  await p.getByLabel('Plafond de la version de test').blur();
  m.laisserPasser();
  await sauvegardee(p);
  p = await rouvrir(context, p, '#/reglages/compte');
  await sauvegardee(p);
  await expect(p.getByLabel('Plafond de la version de test')).toHaveValue('12');
  await expect.soft(p.locator('[data-modele]')).toHaveCount(2);
  await expect.soft(p.getByLabel('Marge de sécurité')).toHaveValue('5');
});

test('app fermée sans quitter le champ : le nombre tapé est quand même gardé', async ({ context, page }) => {
  await preparer(context, page);
  await ouvrirReglage(page, 'limites-gemini');
  await changerSur(page, () => page.getByLabel('Marge de sécurité').fill('7'));
  const p = await rouvrir(context, page, '#/reglages/compte');
  await sauvegardee(p);
  await expect(p.getByLabel('Marge de sécurité')).toHaveValue('7');
});

test('toutes les rubriques : chaque réglage modifié dit « Enregistré » et reste après une fermeture complète', async ({ context, page }) => {
  const m = await preparer(context, page);
  const dossier = (nom: string, parent: string) => m.drive.ajouter({ name: nom, mimeType: DOSSIER, parents: [parent] }).id;
  const cours = dossier('Cours', dossier('Biologie cellulaire approfondie', dossier('S2', dossier('Supmed', RACINE))));
  m.drive.ajouter({ name: 'FC actu 3 - Chapitre fictif.pdf', mimeType: 'application/pdf', parents: [cours], contenu: new Uint8Array([1]) });
  const changer = (f: () => Promise<unknown>): Promise<void> => changerSur(page, f);
  // Compte et Gemini
  const nombres: [string, string][] = [['Marge de sécurité', '4'], ['Plafond de la version de test', '15'], ['Par jour gemini-helium', '18'], ['Par minute gemini-helium', '3'], ['Jetons par minute gemini-helium', '1000'], ['Plafond mensuel en euros', '1'], ['Tarif entrée gemini-helium', '0.5'], ['Tarif sortie gemini-helium', '2']];
  const secours = (nom: string): boolean => /Plafond mensuel|Tarif/.test(nom);
  // Les limites d'un modèle sont dans son détail.
  const montrer = async (p: Page, nom: string): Promise<void> => { if (secours(nom)) await ouvrirReglage(p, 'cle-secours'); else if (nom.endsWith('gemini-helium')) await ouvrirDetail(p, 'limites-gemini', '[data-limites="gemini-helium"]'); else await debutListe(p, 'limites-gemini'); };
  for (const [nom, v] of nombres) { await montrer(page, nom); await changer(() => page.getByLabel(nom, { exact: true }).fill(v)); }
  await ouvrirDetail(page, 'modeles-gemini', '[data-modele="gemini-4-hydrogen"]');
  await changer(() => page.getByLabel('Niveau de gemini-4-hydrogen').selectOption('2'));
  await ouvrirReglage(page, 'niveaux-taches');
  await changer(() => page.getByLabel('Niveau de départ : Flashcards').selectOption('2'));
  await ouvrirDetail(page, 'modeles-gemini', '[data-modele="gemini-helium"]');
  await changer(() => page.getByRole('button', { name: 'Descendre gemini-helium' }).click());
  await expect(page.locator('[data-detail-modele]')).toContainText('2 sur 2'); // le détail reste ouvert, à sa nouvelle place
  await debutListe(page, 'modeles-gemini');
  await changer(() => page.getByLabel(/^Vérificateur/).check());
  await changer(() => page.getByLabel(/^Dictée/).check());
  await ouvrirReglage(page, 'connexion-avancee');
  await changer(() => page.locator('[data-segment="redirection"]').click());
  await expect(page.locator('[data-segment="redirection"]')).toHaveAttribute('aria-pressed', 'true');
  await changer(() => page.locator('[data-segment="fenetre"]').click());
  await fermerReglage(page);
  // Mes cours et le Drive
  await aller(page, '#/reglages/cours');
  await changer(() => suivreDossier(page, `https://drive.google.com/drive/folders/${RACINE}`));
  await ouvrirReglage(page, 'dossier');
  await expect(page.locator('[data-dossier-matiere]')).toHaveCount(1);
  await changer(() => page.locator('[data-dossier-matiere] select').selectOption('biostat'));
  await ouvrirReglage(page, 'import-precedente');
  const annales = page.getByLabel(/: annales$/).first();
  const allume = (p: Page): Promise<boolean> => p.getByLabel(/: annales$/).first().evaluate((e) => e.getAttribute('aria-pressed') === 'true');
  const etaitCoche = await allume(page);
  await changer(() => annales.click());
  await fermerReglage(page);
  // Flashcards, puis Fonctions par onglet
  await aller(page, '#/reglages/flashcards');
  await changer(() => page.locator('[data-curseur="general"] [data-segment="1"]').click());
  await page.locator('[data-detail-matiere="biostat"]').click();
  await changer(() => page.locator('[data-niveau-matiere="3"]').click());
  const rythme: [string, string][] = [['Jours, Partiellement maîtrisé', '3'], ['Jours, Tout à fait maîtrisé', '10'], ['Multiplicateur, Maîtrisé', '1.5'], ['Plafond en jours', '45']];
  for (const [nom, v] of rythme) {
    if (nom.startsWith('Multiplicateur')) await ouvrirReglage(page, 'reglage-fin');
    await changer(() => page.getByLabel(nom, { exact: true }).fill(v));
    await fermerReglage(page);
  }
  // Nombre impossible : refusé clairement, l'ancien revient.
  await page.getByLabel('Plafond en jours').fill('0');
  await page.getByLabel('Plafond en jours').blur();
  await expect(page.getByLabel('Plafond en jours')).toHaveValue('45');
  // Vacances : Noël est déjà là ; je le corrige, j'ajoute une période, et une période à l'envers est refusée.
  await aller(page, '#/reglages/planning');
  await ouvrirReglage(page, 'vacances');
  await page.locator('[data-changer-periode="vacances"]').click();
  await expect(page.getByLabel('Premier jour, période 1')).toHaveValue('2026-12-17');
  await changer(() => page.getByLabel('Dernier jour, période 1').fill('2027-01-04'));
  await page.getByLabel('Dernier jour, période 1').fill('2026-12-01');
  await expect(page.locator('[data-periode] .alerte-texte').first()).toContainText('17 décembre au 4 janvier gardé');
  await page.getByLabel('Dernier jour, période 1').blur();
  await page.locator('.fen:visible [data-retour-fenetre]').click();
  await page.locator('[data-ouvrir-ajout="vacances"]').click();
  await page.getByLabel('Premier jour de la nouvelle période').fill('2027-02-20');
  await page.getByLabel('Dernier jour de la nouvelle période').fill('2027-02-28');
  await changer(() => page.getByRole('button', { name: 'Ajouter une période' }).click());
  await expect(page.locator('[data-periode]')).toHaveCount(2);
  await ouvrirReglage(page, 'agenda');
  // Google Agenda (étape 13, livraison 2) : l'agenda principal seul coché au départ ; un autre coché, et un événement mis de côté.
  await expect(page.locator('[data-agendas]')).toHaveAttribute('data-agendas', '2');
  await expect(page.getByLabel('Agenda : Agenda principal')).toBeChecked();
  await expect(page.getByLabel('Agenda : Sport fictif')).not.toBeChecked();
  await changer(() => page.getByLabel('Agenda : Sport fictif').check());
  await expect(page.locator('[data-ignores]')).toHaveCount(0);
  // Mes horaires (étape 13) : un jour, copié sur lundi à jeudi, une 2e plage, un jour à part, les jours d'anatomie, les jours de cours. Heures inventées.
  await fermerReglage(page);
  const ouvrirHeures = (p: Page) => p.locator('[data-modifier-horaires="2026-12-14"]').click();
  const fermerHeures = (p: Page) => p.locator('[data-fenetre="horaires"] [data-fermer-fenetre]').click();
  const jour = (p: Page, k: number) => p.locator(`[data-fenetre="horaires"] [data-jour="${k}"]`).click();
  await ouvrirHeures(page);
  await jour(page, 0);
  const plage = (p: Page, nom: string): Locator => p.getByLabel(`${nom}, à partir du 2026-12-14`, { exact: true });
  await changer(() => plage(page, 'Lundi, plage 1, fin').fill('17:45'));
  await plage(page, 'Lundi, plage 1, fin').fill('12:00');
  await expect(page.locator('[data-jour-plages="Lundi"] .alerte-texte').first()).toContainText('Gardé : 13 h à 17 h 45');
  await plage(page, 'Lundi, plage 1, fin').blur();
  await changer(() => page.getByRole('button', { name: 'Ajouter une plage : Lundi, à partir du 2026-12-14', exact: true }).click());
  await changer(() => plage(page, 'Lundi, plage 2, fin').fill('21:15'));
  await changer(() => plage(page, 'Lundi, plage 2, début').fill('19:15'));
  await plage(page, 'Lundi, plage 2, début').blur();
  await changer(() => page.getByRole('button', { name: 'Autres heures les jours de J0 d\'anatomie : Lundi, à partir du 2026-12-14' }).click());
  await expect(plage(page, 'Lundi, soir du J0 d\'anatomie, début')).toHaveValue('19:30');
  await changer(() => page.getByRole('button', { name: 'Supprimer : Lundi, jour d\'anatomie, plage 1, à partir du 2026-12-14' }).click().then(() => page.locator('[data-suppression] .effacer-danger').click()));
  await changer(() => page.locator('[data-copier-semaine]').click());
  await jour(page, 1);
  await changer(() => plage(page, 'Mardi, plage 1, début').fill('14:15'));
  await plage(page, 'Mardi, plage 1, début').blur();
  await fermerHeures(page);
  await ouvrirReglage(page, 'jours-cm');
  await changer(() => page.getByRole('button', { name: 'J\'ai cours le vendredi' }).click());
  await fermerReglage(page);
  await ouvrirHeures(page);
  await page.getByLabel('Date de début des nouvelles heures').fill('2027-03-01');
  await changer(() => page.getByRole('button', { name: 'Ajouter ces heures' }).click());
  await fermerHeures(page);
  await changer(() => page.getByLabel('Rattrapage par jour, en minutes').fill('150'));
  await changer(() => page.getByLabel('Anatomie chaque jour, en minutes').fill('20'));
  await expect(page.getByLabel('Équilibrer les fins de journée')).not.toBeChecked(); // coupé au départ
  await changer(() => page.getByLabel('Équilibrer les fins de journée').click());
  await ouvrirReglage(page, 'vacances');
  await page.locator('[data-ouvrir-ajout="pause"]').click();
  await page.getByLabel('Début d\'une nouvelle pause').fill('2027-03-01');
  await page.getByLabel('Fin d\'une nouvelle pause').fill('2027-03-07');
  await changer(() => page.getByRole('button', { name: 'Ajouter une pause' }).click());
  const reglesJ = [['Durée du J7', '50'], ['Durée du J0 d\'anatomie', '100'], ['Seuil du J complet', '55'], ['Seuil du J court', '85'], ['Seuil du renfort long', '50'], ['Seuil du renfort court', '90'], ['Durée : Renfort court', '12']] as const;
  const groupeJ = (p: Page, nom: string) => p.locator(`[data-fenetre="regles-j"] [data-segment="${/enfort/.test(nom) ? 'renforts' : /Seuil/.test(nom) ? 'contenu' : 'durees'}"]`).click();
  await ouvrirReglage(page, 'regles-j');
  for (const [nom, v] of reglesJ) { await groupeJ(page, nom); await changer(() => page.getByLabel(nom, { exact: true }).fill(v)); }
  await groupeJ(page, 'Seuil');
  await page.getByLabel('Seuil du J complet', { exact: true }).fill('90'); // au-dessus de l'autre seuil : refusé
  await page.getByLabel('Seuil du J complet', { exact: true }).blur();
  await expect(page.getByLabel('Seuil du J complet', { exact: true })).toHaveValue('55');
  await fermerReglage(page);
  await aller(page, '#/reglages/fonctions/flashcards');
  await changer(() => page.locator('[data-relecture]').click());
  await changer(() => page.locator('[data-j-eclair]').click());
  await changer(() => page.locator('[data-cartes-avance]').click());
  await aller(page, '#/reglages/fonctions/qcm');
  await expect(page.locator('[data-placer-questions]')).toBeChecked(); // allumé au départ
  await changer(() => page.locator('[data-placer-questions]').click());
  await aller(page, '#/reglages/flashcards');
  await ouvrirReglage(page, 'matieres-stables');
  await expect(page.locator('[data-stable]:checked')).toHaveCount(0); // aucune au départ
  await expect(page.locator('[data-stable^="anat"]')).toHaveCount(0);
  await changer(() => page.locator('[data-stable="bca"]').click());
  await changer(() => page.locator('[data-fenetre="matieres-stables"] [data-segment="2"]').click());
  await fermerReglage(page);

  const p = await rouvrir(context, page, '#/reglages/compte');
  for (const [nom, v] of nombres) { await montrer(p, nom); await expect(p.getByLabel(nom, { exact: true })).toHaveValue(v); }
  await debutListe(p, 'modeles-gemini');
  await expect(p.locator('[data-modele]').first()).toHaveAttribute('data-modele', 'gemini-4-hydrogen');
  await ouvrirDetail(p, 'modeles-gemini', '[data-modele="gemini-4-hydrogen"]');
  await expect(p.getByLabel('Niveau de gemini-4-hydrogen')).toHaveValue('2');
  await debutListe(p, 'modeles-gemini');
  await expect(p.getByLabel('Niveau de départ : Flashcards')).toHaveValue('2');
  await expect(p.getByLabel(/^Vérificateur/)).toBeChecked();
  await expect(p.getByLabel(/^Dictée/)).toBeChecked();
  await expect(p.getByLabel('Identifiant client Google')).toHaveValue(CLIENT);
  await expect(p.locator('[data-segment="fenetre"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.getByLabel('Clé Gemini', { exact: true })).toHaveAttribute('placeholder', 'Clé enregistrée sur cet appareil');
  await aller(p, '#/reglages/cours');
  await expect(p.locator('[data-dossier]')).toHaveCount(1);
  await ouvrirReglage(p, 'dossier');
  await expect(p.locator('[data-dossier-matiere] select')).toHaveValue('biostat');
  expect(await allume(p)).toBe(!etaitCoche);
  await aller(p, '#/reglages/flashcards');
  await expect(p.locator('[data-curseur="general"] [data-segment="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('[data-detail-matiere="biostat"]')).toContainText('Tout le cours');
  await expect(p.locator('[data-detail-matiere="bca"]')).toContainText('comme en haut');
  await aller(p, '#/reglages/fonctions/flashcards');
  await expect(p.locator('[data-relecture]')).not.toBeChecked();
  await expect(p.locator('[data-j-eclair]')).not.toBeChecked();
  await expect(p.locator('[data-cartes-avance]')).not.toBeChecked();
  await aller(p, '#/reglages/fonctions/qcm');
  await expect(p.locator('[data-placer-questions]')).not.toBeChecked();
  await aller(p, '#/reglages/flashcards');
  await ouvrirReglage(p, 'matieres-stables');
  await expect(p.locator('[data-stable="bca"]')).toBeChecked();
  await expect(p.locator('[data-stable]:checked')).toHaveCount(1);
  await expect(p.locator('[data-fenetre="matieres-stables"] [data-segment="2"]')).toHaveAttribute('aria-pressed', 'true');
  await fermerReglage(p);
  await aller(p, '#/reglages/flashcards');
  for (const [nom, v] of rythme) await expect(p.getByLabel(nom, { exact: true })).toHaveValue(v);
  await aller(p, '#/reglages/planning');
  await expect(p.getByLabel('Agenda : Sport fictif')).toBeChecked();
  await expect(p.getByLabel('Agenda : Agenda principal')).toBeChecked();
  await expect(p.locator('[data-periode]')).toHaveCount(2);
  await ouvrirReglage(p, 'vacances');
  await expect(p.locator('[data-periode="2026-12-17/2027-01-04"]')).toBeVisible();
  await expect(p.locator('[data-periode="2027-02-20/2027-02-28"]')).toBeVisible();
  await expect(p.locator('[data-pause="2027-03-01/2027-03-07"]')).toBeVisible();
  await fermerReglage(p);
  await ouvrirHeures(p);
  for (const [k, j] of [[0, 'Lundi'], [2, 'Mercredi'], [3, 'Jeudi']] as const) { await jour(p, k); for (const [nom, v] of [['plage 1, début', '13:00'], ['plage 1, fin', '17:45'], ['plage 2, début', '19:15'], ['plage 2, fin', '21:15'], ['soir du J0 d\'anatomie, début', '19:30']] as const) await expect(plage(p, `${j}, ${nom}`)).toHaveValue(v); }
  await jour(p, 1);
  await expect(plage(p, 'Mardi, plage 1, début')).toHaveValue('14:15');
  await jour(p, 0);
  await expect(plage(p, 'Lundi, jour d\'anatomie, plage 1, début')).toHaveCount(0);
  await jour(p, 4);
  await expect(plage(p, 'Vendredi, plage 1, fin')).toHaveValue('21:00');
  await expect(p.locator('[data-horaires="2027-03-01"]')).toBeVisible();
  await fermerHeures(p);
  await expect(p.locator('[aria-label="J\'ai cours le vendredi"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.getByLabel('Rattrapage par jour, en minutes')).toHaveValue('150');
  await expect(p.getByLabel('Anatomie chaque jour, en minutes')).toHaveValue('20');
  await expect(p.getByLabel('Équilibrer les fins de journée')).toBeChecked();
  await ouvrirReglage(p, 'regles-j');
  for (const [nom, v] of reglesJ) { await groupeJ(p, nom); await expect(p.getByLabel(nom, { exact: true })).toHaveValue(v); }
  await p.locator('[data-j-depart]').click();
  for (const [nom, v] of [['Durée du J7', '60'], ['Durée du J0 d\'anatomie', '120'], ['Seuil du J court', '80'], ['Durée : Renfort court', '10']] as const) { await groupeJ(p, nom); await expect(p.getByLabel(nom, { exact: true })).toHaveValue(v); }
  await fermerReglage(p);
  // « Valeurs par défaut » : les vacances de Noël reviennent.
  await p.getByRole('button', { name: 'Valeurs par défaut' }).click();
  await p.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await expect(p.locator('[data-periode]')).toHaveCount(1);
  await ouvrirReglage(p, 'vacances');
  await expect(p.locator('[data-periode="2026-12-17/2027-01-03"]')).toBeVisible();
  await expect(p.locator('[data-pause]')).toHaveCount(0);
  await fermerReglage(p);
  await expect(p.getByLabel('Agenda : Sport fictif')).not.toBeChecked();
  await expect(p.getByLabel('Agenda : Agenda principal')).toBeChecked();
  await ouvrirHeures(p);
  for (const [k, j] of ['Lundi', 'Mardi', 'Mercredi', 'Jeudi'].entries()) { await jour(p, k); await expect(plage(p, `${j}, plage 1, fin`)).toHaveValue('21:00'); }
  await fermerHeures(p);
  await expect(p.locator('[aria-label="J\'ai cours le vendredi"]')).toHaveAttribute('aria-pressed', 'false');
  // « Valeurs par défaut » remet vraiment la rubrique « Compte et Gemini », sans vider la liste des modèles ni toucher la clé.
  await aller(p, '#/reglages/compte');
  await ouvrirReglage(p, 'limites-gemini');
  await p.getByRole('button', { name: 'Valeurs par défaut' }).click();
  await p.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await expect(p.locator('[data-etat-defaut]')).toContainText('remis à leur valeur par défaut');
  await expect(p.getByLabel('Marge de sécurité')).toHaveValue('2');
  await expect(p.getByLabel('Plafond de la version de test')).toHaveValue('20');
  await expect(p.locator('[data-modele]').first()).toHaveAttribute('data-modele', 'gemini-helium');
  await expect(p.getByLabel('Clé Gemini', { exact: true })).toHaveAttribute('placeholder', 'Clé enregistrée sur cet appareil');
});

test('limites des modèles : 250000 jetons par minute s\'affiche en entier', async ({ context, page }, info) => {
  await preparer(context, page);
  await dessinFini(page);
  await ouvrirDetail(page, 'limites-gemini', '[data-limites="gemini-helium"]');
  const champ = page.getByLabel('Jetons par minute gemini-helium', { exact: true });
  await expect(champ).toHaveValue('250000');
  // Largeur du nombre dessiné, comparée à la place dans la case (avec les petites flèches de certains navigateurs).
  const place = await champ.evaluate((e: HTMLInputElement) => {
    const s = getComputedStyle(e);
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = `${s.fontSize} ${s.fontFamily}`;
    return e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 16 - c.measureText('1000000').width;
  });
  expect(place).toBeGreaterThanOrEqual(0);
  await page.locator('[data-fenetre="limites-gemini"]').screenshot({ path: info.outputPath('limites.png') });
  // Le tableau ne déborde pas de l'écran pour autant.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

// Remet la base dans l'état laissé par le défaut : réglages Gemini écrasés par les valeurs par défaut (et l'ancien plafond de 4).
const effacerModeles = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((ok, ko) => {
  const r = indexedDB.open('revision-pass-preview');
  r.onerror = () => ko(r.error);
  r.onsuccess = () => {
    const t = r.result.transaction(['reglages'], 'readwrite');
    t.objectStore('reglages').put({ id: 'gemini', valeur: { classement: [], limites: {}, voix: [], conversation: [], marge: 6, plafondTest: 4 } });
    t.oncomplete = () => { r.result.close(); ok(); };
  };
}));

test('modèles effacés : mon ancien choix est retrouvé dans une copie de la sauvegarde, ce que j\'ai réglé depuis est gardé', async ({ context, page }) => {
  const m = await preparer(context, page);
  await ouvrirDetail(page, 'modeles-gemini', '[data-modele="gemini-helium"]');
  await page.getByRole('button', { name: 'Descendre gemini-helium' }).click();
  await expect(page.locator('[data-detail-modele]')).toContainText('2 sur 2');
  await debutListe(page, 'modeles-gemini');
  await expect(page.locator('[data-modele]').first()).toHaveAttribute('data-modele', 'gemini-4-hydrogen');
  await aller(page, '#/reglages/sauvegardes');
  await ouvrirReglage(page, 'copie-nommee');
  await page.getByLabel('Nom de la copie').fill('Bonne');
  await page.getByRole('button', { name: 'Créer la copie' }).click();
  await expect(page.locator('body')).toContainText('Copie « Bonne » créée', { timeout: 15_000 });
  await effacerModeles(page);
  const listes = m.listes;
  const p = await rouvrir(context, page, '#/reglages/compte');
  await expect(p.locator('[data-note-modeles]')).toContainText('retrouvé dans ta sauvegarde', { timeout: 15_000 });
  await expect(p.locator('[data-modele]')).toHaveCount(2);
  await expect(p.locator('[data-modele]').first()).toHaveAttribute('data-modele', 'gemini-4-hydrogen');
  await expect(p.getByLabel('Marge de sécurité')).toHaveValue('6');
  await expect(p.getByLabel('Plafond de la version de test')).toHaveValue('20');
  await expect(p.locator('[data-usage="gemini-helium"]')).toContainText('0 appel');
  expect(m.listes).toBe(listes);
});

test('modèles effacés et aucune copie ne les contient : les modèles par défaut sont présélectionnés, sans redemander la clé', async ({ context, page }) => {
  const m = await preparer(context, page);
  for (const f of m.drive.fichiers.values()) if (/copie/i.test(JSON.stringify(f.appProperties ?? {}))) f.trashed = true;
  await effacerModeles(page);
  const p = await rouvrir(context, page, '#/reglages/compte');
  await expect(p.locator('[data-note-modeles]')).toContainText('modèles par défaut ont été présélectionnés', { timeout: 15_000 });
  await expect(p.locator('[data-modele]')).toHaveCount(2);
});

test('sauvegarde plus récente sur le Drive, rubrique « Flashcards » ouverte : les réglages reçus s\'affichent, jamais « Lecture… » sans fin', async ({ context, page, browser }) => {
  const m = await preparer(context, page);
  await aller(page, '#/reglages/flashcards');
  await sauvegardee(page);
  await changerSur(page, () => page.locator('[data-curseur="general"] [data-segment="1"]').click());
  await expect(page.locator('[data-nuage]')).not.toHaveAttribute('data-etat', 'ok');
  await sauvegardee(page);
  await page.goto('about:blank'); // ce navigateur est fermé pendant que l'autre travaille
  // Un autre navigateur reprend la sauvegarde et change un réglage d'une autre rubrique : ceux des flashcards restent identiques.
  const autre = await browser.newContext({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
  await m.installer(autre);
  const b = await autre.newPage();
  await b.goto('/#/reglages/compte');
  await mettreClient(b, CLIENT);
  await b.getByRole('button', { name: 'Se connecter à Google' }).click();
  await b.locator('[data-nuage]').click();
  await b.getByRole('button', { name: /^Restaurer/ }).click();
  await sauvegardee(b);
  await ouvrirReglage(b, 'limites-gemini');
  await changerSur(b, () => b.getByLabel('Marge de sécurité').fill('8'));
  await expect(b.locator('[data-nuage]')).not.toHaveAttribute('data-etat', 'ok');
  await sauvegardee(b);
  await autre.close();

  const p = await rouvrir(context, page, '#/reglages/flashcards');
  await sauvegardee(p);
  await expect(p.locator('[data-curseur="general"] [data-segment="1"]')).toHaveAttribute('aria-pressed', 'true'); // la rubrique ouverte pendant la mise à jour
  await aller(p, '#/reglages/compte');
  await expect(p.getByLabel('Marge de sécurité')).toHaveValue('8'); // la mise à jour est bien arrivée
});

test('second onglet en lecture seule : les vrais réglages sont montrés, un changement est refusé clairement et n\'écrase rien', async ({ context, page }) => {
  await preparer(context, page);
  await ouvrirReglage(page, 'limites-gemini');
  await changerSur(page, () => page.getByLabel('Marge de sécurité').fill('5'));
  const second = await context.newPage();
  await second.goto('/#/reglages/compte');
  await expect(second.getByLabel('Marge de sécurité')).toHaveValue('5');
  await ouvrirReglage(second, 'limites-gemini');
  await second.getByLabel('Marge de sécurité').fill('9');
  await expect(second.locator('[data-enregistre="non"]')).toContainText('lecture seule');
  await expect(second.getByLabel('Marge de sécurité')).toHaveValue('5'); // jamais une valeur pas enregistrée
  for (let k = 0; k < 2; k++) await second.getByRole('button', { name: 'Plus : Marge de sécurité' }).evaluate((b: HTMLElement) => b.click());
  await expect(second.getByLabel('Marge de sécurité')).toHaveValue('5');
  await second.close();
  const p = await rouvrir(context, page, '#/reglages/compte');
  await expect(p.getByLabel('Marge de sécurité')).toHaveValue('5');
  await expect(p.locator('[data-modele]')).toHaveCount(2);
});

// Refonte du style, livraison 2 B : chaque rubrique des réglages, dans chaque taille, rien de coupé et tout se touche.
test('zones de toucher 2 B : les sept rubriques des réglages', async ({ page }) => {
  test.setTimeout(240_000);
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  for (const rubrique of ['planning', 'flashcards', 'cours', 'compte', 'sauvegardes', 'fonctions', 'diagnostic']) {
    await page.goto(`/#/reglages/${rubrique}`);
    await expect(page.locator(`[data-rubrique="${rubrique}"]`)).toBeVisible();
    await page.waitForTimeout(400);
    await verifierZones(page, `Réglages, ${rubrique}`);
  }
});
test('champs heure et date : sans largeur propre à Safari, rien ne déborde de sa colonne ; une date vide dit « Choisir une date »', async ({ page }) => {
  await page.goto('/#/reglages/planning');
  const verifier = async (): Promise<void> => {
    const l = await page.locator('.fen:visible input[type="time"], .fen:visible input[type="date"]').evaluateAll((champs) => champs.map((x) => {
      const s = getComputedStyle(x), r = x.getBoundingClientRect(), p = x.parentElement!.getBoundingClientRect();
      return { nom: x.getAttribute('aria-label'), apparence: s.getPropertyValue('-webkit-appearance') || s.appearance, min: s.minWidth, dedans: r.width > 60 && r.left >= p.left - 1 && r.right <= p.right + 1 };
    }));
    expect(l.length).toBeGreaterThan(0);
    expect(l.filter((x) => x.apparence !== 'none' || x.min !== '0px' || !x.dedans)).toEqual([]);
  };
  await ouvrirReglage(page, 'horaires');
  await verifier();
  await fermerReglage(page);
  await ouvrirReglage(page, 'vacances');
  await page.locator('[data-ouvrir-ajout="vacances"]').click();
  await verifier();
  const neuf = page.locator('[data-nouvelle-periode] input[type="date"]').first();
  await expect(neuf).toHaveAttribute('data-vide', '');
  expect(await neuf.evaluate((x) => getComputedStyle(x).backgroundImage)).toContain('Choisir');
  await neuf.fill('2027-03-01');
  await expect(neuf).not.toHaveAttribute('data-vide');
});
