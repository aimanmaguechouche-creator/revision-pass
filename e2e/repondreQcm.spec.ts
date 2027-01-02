import { expect, test } from '@playwright/test';
import { aller, preparer } from '../tests/aides/qcmPage';
import { montrerBoutons, verifierZones } from '../tests/aides/zones';

// Étape 7, partie A : répondre aux QCM dans l'onglet, dans le vrai navigateur. Annales inventées, Google simulé, aucun appel à Gemini.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });

test('une séance entière : fenêtre, cases, réouverture, bilan, correction, type d’erreur, cours et retour', async ({ page }) => {
  test.setTimeout(120_000);
  const { erreurs } = await preparer(page);
  await page.locator('[data-nav="qcm"]').click();
  await page.locator('[data-puce-matiere="bca"]').click();
  const bloc = page.locator('[data-document]');
  await expect(bloc).toHaveCount(1);
  // Pas encore lu : le toucher mène à « Options », où il se lit.
  await bloc.click();
  await expect(page.locator('[data-annee]')).toHaveCount(2, { timeout: 30_000 });
  await page.locator('[data-nav="qcm"]').click();
  await expect(bloc).toContainText('0 sur 2 faites');
  await expect(bloc).toContainText('2024 à 2025');
  await verifierZones(page, 'QCM onglet');

  await bloc.click();
  const f = page.locator('[data-fenetre="lancer-qcm"]');
  await expect(f.locator('[data-segment="jamais"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(f.locator('[data-segment="fin"]')).toHaveAttribute('aria-pressed', 'true');
  await f.locator('[data-options-depart]').click();
  await verifierZones(page, 'QCM fenêtre de départ');
  await f.locator('[data-annee-choix="2024"]').click();
  await expect(f.locator('[data-commencer-qcm]')).toHaveText('Commencer (1)');
  await f.locator('[data-annee-choix="2024"]').click();
  await f.locator('[data-commencer-qcm]').click();

  // La question, en plein écran. Les annales sont mélangées : on répond selon l'année montrée.
  await expect(page.locator('[data-question]')).toBeVisible();
  await expect(page.locator('[data-nav="qcm"]')).toBeHidden();
  const enCours = async (): Promise<string> => (await page.locator('[data-question]').getAttribute('data-question'))!;
  const coche = (l: string) => page.locator(`[data-proposition="${l}"]`), doute = (l: string) => page.locator(`[data-hesite="${l}"]`);
  const premiere = await enCours();
  // 2025 question 4 : A et C. 2024 question 7 : B et D. Chaque fois : la première juste, hésitée, et E cochée à tort.
  const juste = (id: string): string => (id === 'bca:2025:4' ? 'A' : 'B'), oubliee = (id: string): string => (id === 'bca:2025:4' ? 'C' : 'D');
  await coche(juste(premiere)).click();
  await expect(coche(juste(premiere))).toHaveAttribute('aria-pressed', 'true');
  await doute(juste(premiere)).click();
  await expect(doute(juste(premiere))).toHaveAttribute('aria-pressed', 'true');
  await coche('E').click();
  await expect(coche('E')).toHaveAttribute('aria-pressed', 'true');
  await montrerBoutons(page);
  await verifierZones(page, 'QCM question');

  // App fermée : même question, mes cases et mon doute.
  await page.reload();
  await expect(page.locator(`[data-question="${premiere}"]`)).toBeVisible();
  await expect(coche('E')).toHaveAttribute('aria-pressed', 'true');
  await expect(doute(juste(premiere))).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(350);
  await page.locator('[data-valider]').click();
  await expect(page.locator(`[data-question="${premiere}"]`)).toHaveCount(0);
  const seconde = await enCours();
  await page.waitForTimeout(350);
  await page.locator('[data-terminer]').click();
  await expect(page.locator('[data-fenetre="finir-qcm"]')).toContainText('Une question n\'a aucune case cochée\u00a0: elle ne comptera pas');
  await page.locator('[data-fenetre="finir-qcm"]').getByRole('button', { name: 'Continuer' }).click();
  await coche(juste(seconde)).click(); await coche(oubliee(seconde)).click();
  await page.locator('[data-terminer]').click();

  // 3 cinquièmes + 5 cinquièmes : 16 sur 20.
  await expect(page.locator('[data-note]')).toHaveText('16 / 20');
  await expect(page.locator('[data-bilan-qcm]')).toContainText('2 questions, 1 à revoir');
  await verifierZones(page, 'QCM bilan');
  await page.locator('[data-voir-erreurs]').click();
  await expect(page.locator('[data-points]')).toHaveText('0,6 / 1');
  const item = (l: string) => page.locator(`[data-item="${l}"]`), fond = (l: string) => item(l).evaluate((x) => getComputedStyle(x).backgroundColor), trait = (l: string) => item(l).evaluate((x) => getComputedStyle(x).borderStyle);
  expect([await fond(juste(premiere)), await trait(juste(premiere))]).toEqual(['rgb(18, 55, 42)', 'solid']);
  expect([await fond(oubliee(premiere)), await trait(oubliee(premiere))]).toEqual(['rgba(0, 0, 0, 0)', 'dashed']);
  expect(await fond('E')).toBe('rgb(68, 24, 36)');
  await expect(item(juste(premiere))).toContainText('Hésité');
  await expect(item(oubliee(premiere))).toContainText('Oubliée');
  await expect(item('E')).toContainText('FAUX');
  await expect(item('E')).toContainText('Cochée à tort');
  await expect(page.locator('[data-hesite]')).toHaveCount(0);
  await expect(page.locator('[data-type-erreur]')).toHaveCount(2); // seulement les deux propositions ratées
  await page.locator('[data-type-erreur="E"]').click();
  await verifierZones(page, 'QCM type d’erreur');
  await page.locator('[data-erreur="confusion"]').click();
  await expect(page.locator('[data-type-choisi="confusion"]')).toHaveText('Confusion');
  await verifierZones(page, 'QCM correction');
  await page.reload();
  await expect(page.locator('[data-type-choisi="confusion"]')).toBeVisible();

  // Le site s'est trompé de réponse : je la corrige ici, ma note suit ; je peux reprendre celle du corrigé.
  const changer = page.locator('[data-changer-reponse]'), fenetre = page.locator('[data-fenetre="corriger-reponse"]');
  await changer.click();
  await fenetre.locator(`[data-lettre="${oubliee(premiere)}"]`).click();
  await fenetre.locator('[data-lettre="E"]').click();
  await verifierZones(page, 'QCM corriger la réponse');
  await fenetre.locator('[data-enregistrer-reponse]').click();
  await expect(fenetre).toHaveCount(0);
  await expect(page.locator('[data-points]')).toHaveText('1 / 1');
  await changer.click();
  await expect(fenetre.locator('[data-origine-reponse="moi"]')).toContainText('Mise par toi.');
  await fenetre.locator('[data-reprendre-corrige]').click();
  await expect(page.locator('[data-points]')).toHaveText('0,6 / 1');

  // « Lire le cours » ouvre la fiche et ramène exactement ici.
  const ici = await page.evaluate(() => location.hash);
  await page.locator('[data-lire-cours]').click();
  await expect(page.locator('[data-ecran="cours"]')).toBeVisible();
  await page.getByRole('link', { name: 'QCM', exact: true }).first().click();
  await expect(page.locator(`[data-correction="${premiere}"]`)).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe(ici);
  // Le même appui une autre fois l'enlève.
  await page.locator('[data-type-erreur="E"]').click();
  await page.locator('[data-erreur="confusion"]').click();
  await expect(page.locator('[data-type-choisi]')).toHaveCount(0);

  await aller(page, '#/qcm');
  await expect(bloc).toContainText('2 sur 2 faites');
  await expect(bloc).toContainText('16 / 20');
  await expect(page.locator('[data-a-refaire]')).toHaveCount(0); // ratée aujourd'hui : dans 14 jours
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(erreurs).toEqual([]);
});

test('question en image, réponse unique, « Voir la réponse », partage avec l’image, puis « Copier le texte »', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __parts: unknown[]; __panne?: boolean }; w.__parts = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => { if (w.__panne) throw new TypeError('non'); w.__parts.push({ text: d.text, titre: d.title, images: d.files?.map((x) => x.type) }); } });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { w.__parts.push({ copie: t }); } } });
  });
  const { erreurs } = await preparer(page);
  await aller(page, '#/qcm');
  await page.locator('[data-puce-matiere="biostat"]').click();
  await page.locator('[data-document]').click();
  await expect(page.locator('[data-annee="2012"]')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-nav="qcm"]').click();
  await page.locator('[data-document]').click();
  await page.locator('[data-commencer-qcm]').click();
  for (let i = 0; i < 2; i++) {
    const id = (await page.locator('[data-question]').getAttribute('data-question'))!;
    await expect(page.locator('[data-images="Question"] img')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-proposition]')).toHaveText(['A', 'B', 'C', 'D', 'E']);
    const bonne = id === 'biostat:2012:2' ? 'E' : 'B';
    await page.locator('[data-proposition="A"]').click();
    await expect(page.locator('[data-proposition="A"]')).toHaveAttribute('aria-pressed', 'true');
    if (id === 'biostat:2012:3') { // une seule réponse : la nouvelle case remplace l'ancienne
      await page.locator(`[data-proposition="${bonne}"]`).click();
      await expect(page.locator('[data-proposition="A"]')).toHaveAttribute('aria-pressed', 'false');
    }
    await page.locator('[data-voir-reponse]').click();
    await expect(page.locator('[data-correction]')).toBeVisible();
    await expect(page.locator('[data-proposition]')).toHaveCount(0); // verrouillée
    if (id === 'biostat:2012:2') await expect(page.locator('[data-corrige-image] img')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-lire-cours]')).toHaveCount(0); // chapitre sans fiche : pas de bouton
    await page.locator('[data-demander]').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __parts: unknown[] }).__parts.length)).toBe(i + 1);
    await page.waitForTimeout(350);
    if (!i) await page.locator('[data-suivante]').click();
  }
  const parts = await page.evaluate(() => (window as unknown as { __parts: { text: string; titre?: string; images: string[] }[] }).__parts);
  for (const x of parts) { expect(x.titre).toBeUndefined(); expect(x.images).toEqual(['image/png']); expect(x.text).toContain('Biostatistique'); }
  await page.evaluate(() => { (window as unknown as { __panne: boolean }).__panne = true; });
  await page.locator('[data-demander]').click();
  await page.locator('[data-copier]').click();
  await expect(page.locator('.qcm-copie')).toContainText('Texte copié');
  expect(await page.evaluate(() => (window as unknown as { __parts: { copie?: string }[] }).__parts.at(-1)!.copie)).toContain('Biostatistique');
  expect(erreurs).toEqual([]);
});

test('échec d’enregistrement : dit à l’écran, la case ne change pas ; les flashcards marchent avec une séance de QCM en cours', async ({ page }) => {
  await preparer(page);
  await aller(page, '#/qcm');
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-document]').click();
  await expect(page.locator('[data-annee]')).toHaveCount(2, { timeout: 30_000 });
  await page.locator('[data-nav="qcm"]').click();
  await page.locator('[data-document]').click();
  await page.locator('[data-commencer-qcm]').click();
  const a = page.locator('[data-proposition="A"]');
  await expect(a).toBeVisible();
  await page.evaluate(() => { const w = window as unknown as { __put?: unknown }; const p = IDBObjectStore.prototype; w.__put = p.put; p.put = function () { throw new DOMException('plein', 'QuotaExceededError'); }; });
  await a.click();
  await expect(page.locator('[data-erreur-qcm]')).toContainText('Pas enregistré');
  await expect(a).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => { IDBObjectStore.prototype.put = (window as unknown as { __put: typeof IDBObjectStore.prototype.put }).__put; });
  await a.click();
  await expect(a).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-erreur-qcm]')).toHaveCount(0);
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-ecran="flashcards"]')).toBeVisible();
  await expect(page.locator('[data-ecran="flashcards"]')).not.toContainText('Chargement');
  await page.reload();
  await expect(page.locator('[data-ecran="flashcards"]')).not.toContainText('Chargement');
  await aller(page, '#/qcm');
  await page.locator('[data-en-cours] [data-reprendre]').click();
  await expect(a).toHaveAttribute('aria-pressed', 'true');
});

test('« Choisir mes questions » : par année, celles que je touche et rien d’autre, réponse cachée ; « Reprendre » seulement dans sa matière', async ({ page }) => {
  const { erreurs } = await preparer(page);
  await aller(page, '#/qcm');
  await page.locator('[data-puce-matiere="bca"]').click();
  const bloc = page.locator('[data-document]');
  await bloc.click(); // pas encore lu : mène à « Options », où il se lit
  await expect(page.locator('[data-annee]')).toHaveCount(2, { timeout: 30_000 });
  await page.locator('[data-retour]').click();
  await expect(page.locator('[data-total-a-verifier="0"]')).toHaveText('Aucune question à vérifier.');
  await aller(page, '#/qcm');
  await bloc.click();

  // La fenêtre habituelle d'abord, entière ; la liste seulement par son bouton, et « Retour » y ramène.
  const f = page.locator('[data-fenetre="lancer-qcm"]'), liste = f.locator('[data-choisir-questions]'), commencer = f.locator('[data-commencer-qcm]');
  await expect(commencer).toHaveText('Commencer (2)');
  await expect(f.locator('[data-segment="jamais"]')).toBeVisible();
  await expect(liste).toHaveCount(0);
  await f.locator('[data-choisir-mes-questions]').click();
  await expect(f.locator('[data-annee-questions]')).toHaveCount(2);
  await expect(f.locator('[data-annee-questions="2025"] [data-prendre]')).toHaveText(['Q4']);
  await expect(f.locator('[data-annee-questions="2024"] [data-prendre]')).toHaveText(['Q7']);
  await expect(commencer).toBeDisabled();
  await f.locator('[data-prendre="bca:2025:4"]').click();
  await f.locator('[data-prendre="bca:2024:7"]').click();
  await expect(commencer).toHaveText('Commencer (2)');
  await verifierZones(page, 'QCM choisir mes questions');
  await f.locator('[data-prendre="bca:2025:4"]').click();
  await expect(f.locator('[data-prendre="bca:2025:4"]')).toHaveAttribute('aria-pressed', 'false');
  await f.locator('[data-retour-depart]').click();
  await expect(commencer).toHaveText('Commencer (2)'); // le choix du site, inchangé
  await f.locator('[data-choisir-mes-questions]').click();
  await expect(commencer).toHaveText('Commencer (1)');
  await commencer.click();

  // Seulement la question touchée, et pas un mot de sa réponse avant de valider.
  await expect(page.locator('[data-question="bca:2024:7"]')).toBeVisible();
  await expect(page.locator('[data-correction], [data-item], [data-reponses]')).toHaveCount(0);
  await expect(page.locator('[data-question]')).not.toContainText('raison inventée');
  await page.locator('[data-proposition="B"]').click();
  await expect(page.locator('[data-proposition="B"]')).toHaveAttribute('aria-pressed', 'true');

  // La séance en cours : dans sa matière seulement, et c'est elle qui s'affiche à l'ouverture de l'app.
  await aller(page, '#/qcm');
  const enCours = page.locator('[data-en-cours]');
  await expect(enCours).toHaveCount(1);
  for (const m of ['biomarqueurs', 'biostat']) { await page.locator(`[data-puce-matiere="${m}"]`).click(); await expect(page.locator(`[data-puce-matiere="${m}"]`)).toHaveAttribute('aria-pressed', 'true'); await expect(enCours).toHaveCount(0); }
  await page.reload();
  await expect(enCours).toHaveCount(1);
  await expect(page.locator('[data-puce-matiere="bca"]')).toHaveAttribute('aria-pressed', 'true');
  await enCours.locator('[data-reprendre]').click();
  await expect(page.locator('[data-question="bca:2024:7"]')).toBeVisible();
  expect(erreurs).toEqual([]);
});
