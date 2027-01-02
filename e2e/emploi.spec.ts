import { expect, test, type Page } from '@playwright/test';
import { pageFac, pageMineure, pdfEmploi, TIRETS, type CaseFac } from '../tests/aides/emploi';
import { ecrireBase, erreurs, FICHES, lireBase, preparer } from '../tests/aides/planning';
import { verifierZones } from '../tests/aides/zones';
import { jourDe } from '../src/domain/revision';
import { sansRetourAccueil } from '../tests/aides/reouverture';

// Étape 13 bis, partie 1 : importer mon emploi du temps, puis mes cours dans « Ma journée ». Tout est inventé ; les vrais PDF : tests-prives.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
test.afterEach(() => { expect(erreurs).toEqual([]); });
const c = (h: string, ue: string, sous: string, titre: string, x: Partial<CaseFac> = {}): CaseFac => ({ h, ue, sous, titre, prof: 'Pr INVENTE', ...x });
const BCA = 'UE Biologie cellulaire approfondie', PHY = 'UE Biophysique', ANAT = 'UE Anatomie';
// Aujourd'hui : mercredi 13 janvier 2027, 13 h 30 à Paris.
const MERCREDI = '2027-01-13T12:30:00Z';
const semaine = (lundi: string, semaine: string, mercredi8 = c('8h00-9h00', BCA, 'Cours', 'Lois fictives - Partie 1')) => pageFac(lundi, [
  [c('8h00-9h00', BCA, 'Cours', 'Cycle inventé'), c('8h00-10h00', PHY, 'Cours', 'Rayons inventés'), mercredi8, c('8h00-9h00', PHY, 'Cours', 'Ondes inventées')],
  [c('9h00-10h00', ANAT, 'Tronc', TIRETS), { h: '10h00-11h00', med: 'OUI', ue: TIRETS, sous: TIRETS, titre: TIRETS, prof: TIRETS }, c('9h00-10h00', PHY, 'Cours', 'Ondes inventées'), c('9h00-10h00', BCA, 'Cours', 'Non concerné', { med: 'NON' })],
  [c('11h00-12h00', 'UE Inconnue', 'Cours', 'Sujet mystère'), null, c('10h00-11h00', ANAT, 'Tronc', TIRETS), null],
], { semaine });
const fichier = (nom: string, octets: Uint8Array | string) => ({ name: nom, mimeType: 'application/pdf', buffer: Buffer.from(octets as Uint8Array) });
async function choisirPdf(page: Page, ...f: ReturnType<typeof fichier>[]): Promise<void> {
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-importer-edt], [data-choisir-pdf]').first().click()]);
  expect(choix.isMultiple()).toBe(true);
  await choix.setFiles(f);
}
const edt = async (page: Page) => (await lireBase(page, 'reglages')).filter((l) => String(l.id).startsWith('edt:')).flatMap((l) => (l.valeur as { cours: { id: string; ag?: true; exclu?: true; suivi?: true; corr?: Record<string, unknown> }[] }).cours);
const importer = async (page: Page, ...f: ReturnType<typeof fichier>[]): Promise<void> => { await choisirPdf(page, ...f); await page.locator('[data-importer]').click(); await expect(page.locator('[data-ecran="planning"]')).toBeVisible(); };
// « Annuler » reste 8 secondes en haut de l'écran : les zones se vérifient une fois le message parti.
const messageParti = (page: Page): Promise<void> => expect(page.locator('[data-message-annulable]')).toBeHidden({ timeout: 12_000 });
const detail = (page: Page) => page.locator('[data-detail-jour]');
const bloc = (page: Page, id: string) => page.locator(`[data-cours-edt="${id}"]`);

test('importer : aperçu de deux semaines, cocher, corriger, puis Ma journée ; réimporter ne double rien', async ({ page }, info) => {
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES });
  await expect(page.locator('[data-tableau-vide]')).toBeVisible();
  await choisirPdf(page, fichier('a.pdf', pdfEmploi([semaine('2027-01-11', '03')])), fichier('b.pdf', pdfEmploi([semaine('2027-01-18', '04'), semaine('2027-01-25', '05')])),
    fichier('mineure.pdf', pdfEmploi([pageMineure([{ date: '2027-01-08', cases: ['8H-12H'] }, { date: '2027-01-15', cases: ['8H-12H'] }, { date: '2027-01-22', cases: ['14H-18H'] }])])));
  await expect(page.locator('[data-quelles-semaines]')).toHaveText('Semaines 1 et 2 sur 3');
  await expect(page.locator('.coque.sans-barre')).toHaveCount(1);
  await expect(page.locator('[data-semaines-passees]')).toContainText('Une semaine déjà passée');
  const s1 = page.locator('[data-semaine="2027-01-11"]');
  await expect(s1.locator('h2')).toHaveText('Semaine 03 · en cours');
  await expect(s1.locator('[data-signale="vide"]')).toContainText('10 h – 11 h : case vide dans le PDF, rien n\'est créé');
  await expect(s1.getByText('Non concerné')).toHaveCount(0);
  await expect(s1.locator('[data-cours-import="2027-01-14T480"]')).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: info.outputPath('importer.png'), scale: 'device' });
  await verifierZones(page, 'importer, deux semaines');
  // Une matière inconnue : dite une fois, elle vaut pour toutes les semaines.
  await s1.locator('[data-dire-matiere="2027-01-11T660"]').click();
  await verifierZones(page, 'importer, quelle matière');
  await page.locator('[data-fenetre="matiere-ue"] [data-puce-matiere="biostat"]').click();
  await page.locator('[data-enregistrer-matiere]').click();
  await expect(page.locator('[data-dire-matiere]')).toHaveCount(0);
  // Le chapitre d'un cours passé se corrige ici.
  await s1.locator('[data-corriger-chapitre="2027-01-11T480"]').click();
  await expect(page.locator('[data-liste-chapitres]')).toHaveAttribute('data-liste-chapitres', '8');
  await page.locator('[data-cherche-chapitre]').fill('noyau');
  await expect(page.locator('.liste-chapitres li:visible')).toHaveCount(2); // le chapitre et « Un autre titre »
  await verifierZones(page, 'importer, chapitre d\'un cours passé');
  await page.locator('.choix-chapitre', { hasText: 'Noyau inventé' }).click();
  await page.screenshot({ path: info.outputPath('chapitre.png') });
  await page.locator('[data-valider-chapitre]').click();
  await expect(s1.locator('[data-cours-import="2027-01-11T480"]')).toContainText('Noyau inventé');
  await s1.locator('[data-cours-import="2027-01-12T480"]').click(); // un cours passé que je ne veux pas
  await s1.locator('[data-cours-import="2027-01-14T480"]').click(); // un cours à venir que je décoche
  await page.getByLabel('Semaines suivantes').click();
  await expect(page.locator('[data-quelles-semaines]')).toHaveText('Semaine 3 sur 3');
  await expect(page.locator('[data-importer]')).toHaveText('Importer les 3 semaines');
  await page.locator('[data-importer]').click();
  await expect(page.locator('[data-ecran="planning"]')).toBeVisible();
  await expect(page.locator('.coque.sans-barre')).toHaveCount(0);
  const l = await edt(page);
  expect(l.find((x) => x.id === '2027-01-11T480')).toMatchObject({ suivi: true, corr: { m: 'bca', titre: 'Noyau inventé' } });
  expect(l.find((x) => x.id === '2027-01-11T480')!.ag).toBeUndefined(); // passé : rien dans Google Agenda
  expect(l.find((x) => x.id === '2027-01-14T480')).toMatchObject({ exclu: true });
  expect(l.find((x) => x.id === '2027-01-19T480')).toMatchObject({ ag: true });
  expect(l.filter((x) => x.id === '2027-01-15T480')).toHaveLength(1);
  // Le même PDF encore : aucun doublon, ma correction et ma case décochée restent.
  await page.locator('[data-importer-edt]').first().waitFor();
  await importer(page, fichier('a.pdf', pdfEmploi([semaine('2027-01-11', '03')])));
  expect(await edt(page)).toEqual(l);
  // Une nouvelle version sans le cours de jeudi 18/01, et app rouverte.
  await page.reload();
  await expect(page.locator('[data-cours-a-ajouter]')).toBeVisible();
  expect(await edt(page)).toEqual(l);
});

test('Ma journée : cours en couleur, pause du midi, 2ᵉ appui, ajouter à mes cours, changer ce cours', async ({ page }, info) => {
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES });
  await importer(page, fichier('a.pdf', pdfEmploi([semaine('2027-01-11', '03'), semaine('2027-01-18', '04')])));
  await expect(page.locator('[data-vue-planning="journee"]')).toBeVisible();
  await expect(bloc(page, '2027-01-13T480')).toContainText('Lois fictives');
  await expect(bloc(page, '2027-01-13T600')).toContainText('chapitre à choisir au CM');
  await expect(page.locator('[data-importer-edt]')).toHaveText('Importer');
  // « Ajouter à mes cours » : prérempli.
  await bloc(page, '2027-01-13T480').locator('[data-choisir]').click();
  await expect(detail(page)).toContainText('Cours · 8 h – 9 h');
  await page.screenshot({ path: info.outputPath('journee.png') });
  await messageParti(page);
  await verifierZones(page, 'Ma journée, un cours choisi');
  await bloc(page, '2027-01-13T480').locator('[data-choisir]').click();
  await expect(detail(page)).not.toHaveAttribute('data-detail-jour', 'edt:2027-01-13T480'); // 2e appui : le détail automatique
  await bloc(page, '2027-01-13T480').locator('[data-choisir]').click();
  await page.locator('[data-ajouter-depuis]').click();
  await expect(page.getByLabel('Chapitre', { exact: true })).toHaveValue(/./);
  await expect(page.locator('[data-pages]')).toHaveText('p. 2 à 7');
  await page.screenshot({ path: info.outputPath('ajouter.png') });
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-formulaire]')).toHaveCount(0);
  const [ligne] = await lireBase(page, 'lignes');
  expect(ligne).toMatchObject({ m: 'bca', c: 3, long: 'courte' });
  await expect(page.locator('[data-pause-midi]')).toBeVisible();
  await page.locator('[data-pause-midi]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('pause.png') });
  await expect(page.locator('[data-voir-cours]')).toBeVisible();
  // « Changer ce cours » : un autre chapitre, annuler, puis pas de cours, puis le cours prévu.
  await bloc(page, '2027-01-13T540').locator('[data-choisir]').click();
  await page.locator('[data-changer-cours]').click();
  await verifierZones(page, 'changer ce cours, au départ');
  await expect(page.locator('[data-valider-change]')).toBeDisabled();
  await page.locator('[data-quoi="matiere"]').click();
  await page.locator('[data-changer] [data-puce-matiere="bca"]').click();
  await expect(page.locator('.choix-chapitre', { hasText: 'Lois fictives' })).toContainText('partie 1 déjà vue');
  await page.locator('.choix-chapitre', { hasText: 'Lois fictives' }).click();
  await expect(page.locator('[data-segment="2"][aria-pressed="true"], [aria-pressed="true"]:text("Partie 2")').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('changer.png') });
  await verifierZones(page, 'changer ce cours, une autre matière');
  await page.locator('[data-valider-change]').click();
  await expect(bloc(page, '2027-01-13T540')).toContainText('Lois fictives (2)');
  await page.locator('[data-message-annulable]').getByRole('button').click();
  await expect(bloc(page, '2027-01-13T540')).toContainText('Ondes inventées');
  await page.locator('[data-changer-cours]').click();
  await page.locator('[data-quoi="annule"]').click();
  await page.locator('[data-valider-change]').click();
  await expect(bloc(page, '2027-01-13T540')).toContainText('Pas de cours');
  await page.locator('[data-changer-cours]').click();
  await page.locator('[data-revenir-prevu]').click();
  await expect(bloc(page, '2027-01-13T540')).not.toContainText('Pas de cours');
  expect((await edt(page)).filter((x) => x.corr)).toEqual([]);
});

test('J prévus : dès l\'importation, dans Ma journée et les jours suivants ; le cours ajouté les remplace ; toujours là à la réouverture', async ({ page }, info) => {
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES });
  await importer(page, fichier('a.pdf', pdfEmploi([semaine('2027-01-11', '03'), semaine('2027-01-18', '04')])));
  await messageParti(page);
  const prevus = page.locator('[data-j-prevu]'), lois = page.locator('[data-j-prevu="prevu-2027-01-13T480:0"]');
  await expect(lois).toContainText('J0 · Lois fictives');
  await expect(lois.locator('[data-prevu]')).toHaveText('prévu');
  const nombre = await prevus.count();
  expect(nombre).toBeGreaterThan(1);
  await lois.locator('[data-choisir]').click();
  await expect(detail(page).locator('[data-detail-prevu]')).toContainText('le site ajoute ce cours tout seul');
  await expect(detail(page).locator('[data-commencer-j], [data-fait]')).toHaveCount(0);
  await verifierZones(page, 'Ma journée, J prévus');
  await page.screenshot({ path: info.outputPath('jprevus.png') });
  // La saisie du soir ne les propose pas.
  await page.getByRole('button', { name: 'Saisie du soir' }).click();
  await expect(page.locator('[data-saisie-soir]')).toContainText('Aucun J à noter');
  await page.keyboard.press('Escape');
  await page.locator('[data-saisie-soir]').getByRole('button', { name: 'Fermer' }).click({ timeout: 1000 }).catch(() => undefined);
  // Demain, puis le lundi suivant, 7 jours après… : ce qui est prévu, avec l'heure de fin.
  await page.locator('[data-bande] [data-jour="2027-01-14"]').click();
  await expect(page.locator('[data-demain^="prevu-2027-01-14"]').first()).toContainText('J0');
  await expect(page.locator('[data-demain^="prevu-2027-01-13T480:1"]')).toContainText('prévu');
  await page.locator('[data-bande] [data-jour="2027-01-19"]').click();
  await expect(page.locator('[data-jours-suivants]')).toContainText('Ta journée finit à');
  await expect(page.locator('[data-jours-suivants]')).toContainText('les J de tes cours importés y sont déjà');
  await expect(page.locator('[data-a-venir="prevu-2027-01-19T480:0"]')).toHaveCount(1);
  await verifierZones(page, 'un jour suivant, J prévus');
  await page.screenshot({ path: info.outputPath('jprevus-suivant.png') });
  // Réouverture : exactement les mêmes, et rien d'écrit dans mes cours.
  await page.reload();
  await expect(prevus).toHaveCount(nombre);
  expect(await lireBase(page, 'lignes')).toEqual([]);
  // Ajouté pour de vrai, depuis le J prévu : un seul J0, le vrai.
  await lois.locator('[data-choisir]').click();
  await detail(page).locator('[data-ajouter-depuis]').click();
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-entree^="edt-2027-01-13T480-x"]')).toHaveCount(1);
  await expect(lois).toHaveCount(0);
  await expect(prevus).toHaveCount(nombre - 1);
  // « Pas de cours » : ses J s'en vont.
  const autre = (await prevus.first().getAttribute('data-j-prevu'))!.slice('prevu-'.length, -2);
  await bloc(page, autre).locator('[data-choisir]').click();
  await detail(page).locator('[data-changer-cours]').click();
  await page.locator('[data-quoi="annule"]').click();
  await page.locator('[data-valider-change]').click();
  await expect(prevus).toHaveCount(nombre - 2);
});
test('cours passés cochés : « Ajouter un cours » s\'ouvre pour chacun, prérempli, avec fait ou pas fait', async ({ page }) => {
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES });
  await importer(page, fichier('a.pdf', pdfEmploi([pageFac('2027-01-04', [[c('8h00-10h00', BCA, 'Cours', 'Cycle inventé'), c('8h00-9h00', PHY, 'Cours', 'Ondes inventées'), null, null]], { semaine: '01' })])));
  await expect(page.locator('[data-cours-a-ajouter]')).toHaveAttribute('data-cours-a-ajouter', '2');
  await messageParti(page);
  await verifierZones(page, 'cours passés à ajouter');
  await page.locator('[data-continuer-ajout]').click();
  await expect(page.locator('[data-formulaire]')).toBeVisible();
  await expect(page.locator('[data-formulaire] select', { hasText: 'Pas fait' })).not.toHaveCount(0); // les J déjà passés : fait ou pas fait
  await verifierZones(page, 'ajouter un cours passé');
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('[data-formulaire]')).toContainText('mardi 5 janvier'); // le suivant s'ouvre tout seul
  await page.locator('[data-passer-cours]').click();
  await expect(page.locator('[data-formulaire]')).toHaveCount(0);
  await expect(page.locator('[data-cours-a-ajouter]')).toHaveCount(0);
  expect(await lireBase(page, 'lignes')).toHaveLength(1);
});

test('mauvais fichiers : un message clair, rien d\'écrit ; hors ligne ensuite, mes cours sont toujours là', async ({ page, context }) => {
  await preparer(page, MERCREDI, { 'fichiers-drive': FICHES });
  await choisirPdf(page, fichier('notes.txt', 'du texte'), fichier('abime.pdf', '%PDF-1.4\nabîmé'));
  await expect(page.locator('[data-pdf-rate]')).toHaveCount(2);
  await expect(page.locator('[data-pdf-rate]').first()).toContainText('notes.txt');
  await verifierZones(page, 'importer, mauvais fichiers');
  await expect(page.locator('[data-importer]')).toHaveCount(0);
  expect(await edt(page)).toEqual([]);
  await page.locator('[data-annuler-import]').click();
  await importer(page, fichier('a.pdf', pdfEmploi([semaine('2027-01-11', '03')])), fichier('notes.txt', 'x'));
  await context.setOffline(true);
  await page.locator('[data-jour="2027-01-14"]').click();
  await expect(bloc(page, '2027-01-14T480')).toContainText('Ondes inventées');
  await bloc(page, '2027-01-14T480').locator('[data-choisir]').click();
  await expect(page.locator('[data-ajouter-depuis]')).toHaveCount(0); // demain : pas encore eu lieu
  await page.locator('[data-changer-cours]').click();
  await page.locator('[data-quoi="chapitre"]').click();
  await page.locator('.choix-chapitre', { hasText: 'Rayons inventés' }).click();
  await page.locator('[data-valider-change]').click();
  await expect(bloc(page, '2027-01-14T480')).toContainText('Rayons inventés');
  expect((await edt(page)).filter((x) => x.corr)).toHaveLength(1);
});

test('CM finis : ajoutés tout seuls, sans J fait ; « Jusqu\'à quelle page ? », la matière et le chapitre à dire ; « Pas de cours » après coup', async ({ page }, info) => {
  test.slow();
  await preparer(page, '2027-01-13T06:30:00Z', { 'fichiers-drive': FICHES }); // mercredi, 7 h 30
  await importer(page, fichier('a.pdf', pdfEmploi([semaine('2027-01-11', '03')])));
  await messageParti(page);
  expect(await lireBase(page, 'lignes')).toEqual([]);
  await page.clock.setFixedTime(new Date('2027-01-13T12:30:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  await expect(page.locator('[data-jusqua-page]')).toBeVisible({ timeout: 40_000 }); // sans session Google, le site attend 20 s
  const lignes = async () => (await lireBase(page, 'lignes')) as { id: string; conf?: string; pages: { de: number; a: number }[] }[];
  await expect.poll(async () => (await lignes()).length).toBe(3); // les trois CM du mercredi matin
  expect(await lireBase(page, 'jours')).toEqual([]);
  await expect(page.locator('[data-jusqua-page]')).toContainText('Lois fictives');
  await expect(page.locator('[data-jusqua-page] [data-pages]')).toHaveText('p. 2 à 7');
  await verifierZones(page, 'jusqu\'à quelle page');
  await page.screenshot({ path: info.outputPath('jusqua-page.png'), fullPage: true });
  await page.locator('[data-derniere-page]').selectOption({ label: 'Jusqu\'à la p. 4' });
  await expect(page.locator('[data-jusqua-page] [data-pages]')).toHaveText('p. 2 à 4');
  await page.locator('[data-confirmer-page]').click();
  await expect(page.locator('[data-jusqua-page]')).toContainText('Ondes inventées'); // le cours suivant, une question à la fois
  await page.locator('[data-confirmer-page]').click();
  await expect(page.locator('[data-jusqua-page]')).toHaveCount(0);
  await expect.poll(async () => (await lignes()).find((l) => l.id.includes('T480'))).toMatchObject({ pages: [{ de: 2, a: 4 }] });
  await expect(page.locator('[data-a-confirmer]')).toHaveCount(0); // l'anatomie de 10 h attend sa fiche, sans question (01/01/2027)
  // Un cours d'une autre matière sans chapitre connu : la question est toujours là.
  await ecrireBase(page, { lignes: [{ id: 'inconnu', m: 'bca', c: null, titre: 'Sujet introuvable', j0: jourDe('2027-01-13')!, pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: 1_800_000_000_000, conf: 'chapitre' }] });
  // Rouvert : rien en double. « Pas de cours » : le cours part, « Annuler » le remet.
  await page.reload();
  await expect(page.locator('[data-chapitre-a-dire]')).toBeVisible({ timeout: 40_000 });
  await page.screenshot({ path: info.outputPath('quel-chapitre.png'), fullPage: true });
  expect(await lignes()).toHaveLength(4);
  await bloc(page, '2027-01-13T480').locator('[data-choisir]').click();
  await page.locator('[data-changer-cours]').click();
  await page.locator('[data-quoi="annule"]').click();
  await page.locator('[data-valider-change]').click();
  await expect(bloc(page, '2027-01-13T480')).toContainText('Pas de cours');
  expect(await lignes()).toHaveLength(3);
  await page.locator('[data-message-annulable]').getByRole('button').click();
  await expect.poll(async () => (await lignes()).length).toBe(4);
  // La fiche n'est pas là : la question s'en va, les J restent.
  await page.locator('[data-fiche-pas-la]').click();
  await expect(page.locator('[data-a-confirmer]')).toHaveCount(0);
  expect(await lignes()).toHaveLength(4);
});
test('CM fini dont la matière est inconnue : elle est demandée, puis le cours est ajouté', async ({ page }, info) => {
  test.slow();
  await preparer(page, '2027-01-11T06:30:00Z', { 'fichiers-drive': FICHES }); // lundi, 7 h 30
  await importer(page, fichier('a.pdf', pdfEmploi([semaine('2027-01-11', '03')])));
  await page.clock.setFixedTime(new Date('2027-01-11T12:30:00Z'));
  await sansRetourAccueil(page);
  await page.reload();
  const cadre = page.locator('[data-matiere-a-dire]');
  await expect(async () => { if (await page.locator('[data-fiche-pas-la]').count()) await page.locator('[data-fiche-pas-la]').first().click(); await expect(cadre).toBeVisible({ timeout: 500 }); }).toPass({ timeout: 40_000 });
  await expect(cadre).toContainText('Sujet mystère');
  await page.locator('[data-dire-matiere]').click();
  await page.locator('[data-changer] [data-puce-matiere="bca"]').click();
  await page.locator('.choix-chapitre', { hasText: 'Lois fictives' }).click();
  await page.screenshot({ path: info.outputPath('quelle-matiere.png') });
  await page.locator('[data-valider-change]').click();
  // Ajouté tout de suite ; sa question vient après celle du premier cours du jour.
  await expect.poll(async () => (await lireBase(page, 'lignes')).map((l) => l.titre), { timeout: 40_000 }).toContain('Lois fictives');
  await page.locator('[data-confirmer-page]').click(); // le cours de 8 h
  await expect(page.locator('[data-chapitre-a-dire]')).toHaveCount(0); // l'anatomie de 9 h attend sa fiche, sans question (01/01/2027)
  expect(await lireBase(page, 'jours')).toEqual([]);
});
