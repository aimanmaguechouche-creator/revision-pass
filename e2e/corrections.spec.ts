import { expect, test, type Page } from '@playwright/test';
import { carteDe } from '../tests/aides/cartes';
import { fichesDe, ouvrirReglage, suivreDossier } from '../tests/aides/reglages';
import { verifierZones } from '../tests/aides/zones';
import type { Carte } from '../src/domain/flashcards';

// Corrections du 27/12/2026 (audit de la refonte du style, 10 défauts et 5 remarques) : un test par défaut, écrit avant la correction. Fiches et cartes inventées.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174' });
const BASE = 'revision-pass-preview';
const MARDI = '2027-01-12T15:00:00Z';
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
const DOSSIER = 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const erreurs: string[] = [];
test.afterEach(() => { expect(erreurs).toEqual([]); });
async function preparer(page: Page, lignes: Lignes, ancre: string, o: { horloge?: boolean } = {}): Promise<void> {
  erreurs.length = 0;
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load|access control/i.test(m.text())) erreurs.push(m.text()); });
  await page.route(/googleapis\.com|accounts\.google\.com/, (r) => r.abort());
  if (o.horloge) await page.clock.install({ time: new Date(MARDI) }); else await page.clock.setFixedTime(new Date(MARDI));
  await page.goto('/#/flashcards');
  await expect(page.locator('[data-aucune-carte]')).toBeVisible();
  await ecrireBase(page, lignes);
  await page.goto('about:blank');
  await page.goto(`/${ancre}`);
}
const aller = async (page: Page, ancre: string): Promise<void> => { await page.evaluate((a) => { location.hash = a; }, ancre); await page.waitForTimeout(80); };
const J = (iso: string): number => Math.floor(Date.parse(`${iso}T12:00:00Z`) / 86_400_000);
const LONG = 'Un titre de chapitre inventé, volontairement très long, pour vérifier que rien n\'est coupé à l\'écran ni poussé en dehors';
const fiche = (matiere: string, numero: number, partie: number | null, total: number | null, titre: string, plus: Record<string, unknown> = {}) => {
  const id = `${matiere}-${numero}-${partie ?? 1}`;
  return {
    id, drive: id, canCopy: true, nom: `Fiche fictive ${id}.pdf`, chemin: 'Cours', racine: 'r0', md5: `m${id}`, modifie: '2027-01-02T08:00:00.000Z', taille: 1000, genre: 'fiche', matiere, annee: 'courante',
    statut: 'range', raison: null, identification: { numero, titre, edition: '2026-2027', partie: { n: partie, total, fin: partie !== null && partie === total }, plages: [] }, confirme: false, lecture: 'texte', modele: null,
    pages: Array.from({ length: 7 }, (_, p) => ({ type: 'tapee', numero: p || null, empreinte: `${id}${p}`, mots: 80, sig: Array.from({ length: 10 }, (_, k) => `${id}x${p}x${k}`).join(' ') })), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: 1, ...plus,
  };
};
const video = (id: string, nomAffiche: string, rattache: number | null = null) => ({ ...fiche('bca', 1, null, null, ''), id, drive: id, nom: `${id}.mp4`, genre: 'video', identification: null, pages: null, couverture: false, statut: 'autre', nomAffiche, rattache });
const carte = (id: string, matiere: string, chapitre: number, partie: number, plus: Partial<Carte> = {}): Carte => { const c = carteDe(id, { matiere: matiere as never, chapitre, partie, ...plus }); return { ...c, source: { ...c.source, fichier: `${matiere}-${chapitre}-${partie}`, md5: `m${matiere}-${chapitre}-${partie}`, page: 3 } }; };
const ligne = (id: string, m: string, c: number, titre: string, j0: string, partie = 1) => ({ id, m, c, titre, j0: J(j0), pages: [{ fichier: `${m}-${c}-${partie}`, md5: `m${m}-${c}-${partie}`, de: 2, a: 7 }], ed: '2026-2027', dif: 'moyen', long: 'moyenne', attente: false, cree: Number(id.slice(1)) });
const jour = (l: string, r: number, d: string, s = 67) => ({ id: `${l}:${r}`, ligne: l, r, etat: 'fait', d: J(d), s });
// Quatre matières, un chapitre en trois parties, des cartes dues, jamais vues, et quatre cours suivis.
function riche(): Lignes {
  const cartes = [1, 2, 3].flatMap((p) => [1, 2, 3, 4].map((i) => carte(`b2p${p}c${i}`, 'bca', 2, p)))
    .concat([1, 2, 3, 4, 5].flatMap((i) => [carte(`b1c${i}`, 'bca', 1, 1), carte(`s1c${i}`, 'biostat', 1, 1), carte(`o1c${i}`, 'biophysique', 1, 1)]));
  return {
    'fichiers-drive': [fiche('bca', 1, null, null, 'Membrane fictive'), fiche('bca', 2, 1, 3, LONG), fiche('bca', 2, 2, 3, LONG), fiche('bca', 2, 3, 3, LONG), fiche('bca', 3, null, null, 'Cytosquelette fictif'),
      fiche('biostat', 1, null, null, 'Lois fictives'), fiche('biophysique', 1, null, null, 'Optique fictive'), video('v1', 'VID_0042'), video('v2', 'VID_0043'), video('v3', 'Cours filmé', 2)],
    flashcards: cartes as never,
    'niveaux-cartes': cartes.filter((x) => /^(b1|b2p1|s1)/.test(x.id)).map((x) => ({ id: x.id, h: [[J('2027-01-08'), 2, 1]] })),
    lignes: [ligne('L1', 'bca', 1, 'Membrane fictive', '2027-01-05'), ligne('L2', 'bca', 2, LONG, '2027-01-11'), ligne('L3', 'biostat', 1, 'Lois fictives', '2027-01-12')],
    jours: [jour('L1', 0, '2027-01-05'), jour('L1', 1, '2027-01-06', 33), jour('L1', 3, '2027-01-08'), jour('L2', 0, '2027-01-11')],
  };
}
// Toutes les écritures échouent, comme sur un iPad plein.
const casserLaBase = (page: Page): Promise<void> => page.evaluate(() => { const w = window as unknown as { vrai?: IDBObjectStore['put'] }; w.vrai ??= IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('plein', 'QuotaExceededError'); }; });
const reparerLaBase = (page: Page): Promise<void> => page.evaluate(() => { IDBObjectStore.prototype.put = (window as unknown as { vrai: IDBObjectStore['put'] }).vrai; });

// ---- n° 1 : la page suit la révision et le tableau ------------------------------------------------------------------------------------------------------
test('n° 1 : app rouverte sur la page d\'une matière, d\'un chapitre ou la liste, les vrais nombres arrivent tout seuls', async ({ page }) => {
  await preparer(page, riche(), '#/cours/bca');
  await expect(page.locator('[data-bloc-revoir]')).toHaveAttribute('data-bloc-revoir', '9');
  await expect(page.locator('[data-chapitre-cours="1"]')).toContainText(/Vu il y a \d+ jours/);
  await page.goto('about:blank');
  await page.goto('/#/cours');
  await expect(page.locator('[data-matiere="bca"] [data-a-revoir-matiere]')).toHaveText('9 à revoir');
  await page.goto('about:blank');
  await page.goto('/#/cours/bca/1');
  await expect(page.locator('[data-etiquette-j]')).toContainText('J7 aujourd\'hui');
});
test('n° 1 : pendant le chargement, « … » et jamais « Tu es à jour », « Jamais vu » ni « À jour aujourd\'hui »', async ({ page }) => {
  // La lecture des cartes, des J et des niveaux est retenue : l'écran du chargement reste sous mes yeux.
  await page.addInitScript(() => {
    if (location.origin === 'null' || !sessionStorage.getItem('retenir')) return;
    const attente = new Promise<void>((ok) => { (window as unknown as { laisser: () => void }).laisser = ok; });
    const lire = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function (this: IDBObjectStore, ...a: []) {
      if (this.name !== 'flashcards') return lire.apply(this, a);
      const faux = { onsuccess: null, onerror: null, result: undefined } as unknown as IDBRequest;
      const nom = this.transaction.db.name;
      void attente.then(() => { const o = indexedDB.open(nom); o.onsuccess = () => { const r = lire.apply(o.result.transaction('flashcards').objectStore('flashcards'), a); r.onsuccess = () => { Object.defineProperty(faux, 'result', { value: r.result }); o.result.close(); faux.onsuccess?.(new Event('success')); }; }; });
      return faux as IDBRequest<unknown[]>;
    } as typeof lire;
  });
  await preparer(page, riche(), '#/cours');
  await page.evaluate(() => sessionStorage.setItem('retenir', '1'));
  for (const [ancre, zone] of [['#/cours', '[data-matieres]'], ['#/cours/bca', '.matiere-colonnes'], ['#/cours/bca/2', '.chapitre-colonnes']] as const) {
    await page.goto('about:blank');
    await page.goto(`/${ancre}`);
    await expect(page.locator(zone)).toBeVisible();
    if (ancre === '#/cours/bca') await expect(page.locator('[data-chapitre-cours="1"]')).toBeVisible(); // les fiches, elles, sont lues
    await page.waitForTimeout(300);
    // Les autres matières n'ont vraiment aucune fiche : seule la mienne compte dans la liste.
    const texte = await page.locator(ancre === '#/cours' ? '[data-matiere="bca"]' : '[data-ecran="cours"]').innerText();
    expect(texte, ancre).not.toMatch(/Tu es à jour|Jamais vu|À jour aujourd'hui|Pas encore de cartes|Pas encore de score|Aucune carte|Aucune fiche/);
    expect(texte, ancre).toContain('…');
    await page.evaluate(() => (window as unknown as { laisser: () => void }).laisser());
    await expect(page.locator('[data-ecran="cours"]')).toContainText(ancre === '#/cours' ? '9 à revoir' : ancre === '#/cours/bca' ? 'Vu il y a' : 'à revoir aujourd\'hui');
  }
});
test('n° 1 : le jour change, écran allumé : la liste, la matière, l\'étiquette J et Flashcards suivent ; fenêtre, saisie et défilement restent', async ({ page }) => {
  await preparer(page, riche(), '#/cours/bca/1', { horloge: true });
  await expect(page.locator('[data-etiquette-j]')).toContainText('J7 aujourd\'hui');
  await page.locator('[data-options]').click();
  await expect(page.locator('[data-fenetre="options"]')).toBeVisible();
  await page.clock.setSystemTime(new Date('2027-01-13T15:00:00Z'));
  await page.clock.runFor(61_000);
  await expect(page.locator('[data-etiquette-j]')).toHaveText('J7 à faire');
  await expect(page.locator('[data-fenetre="options"]')).toBeVisible();

  await aller(page, '#/cours/bca');
  await page.setViewportSize({ width: 1210, height: 420 });
  const vu = page.locator('[data-chapitre-cours="1"]').getByText(/^Vu il y a/);
  await expect(vu).toHaveText('Vu il y a 5 jours');
  // Un nom en cours de saisie dans la petite fenêtre : rien ne bouge.
  await page.locator('[data-classer="v1"]').click();
  await page.locator('[data-video="v1"] [data-renommer]').click();
  await page.locator('[data-video="v1"] [data-champ-nom]').fill('Nom en cours');
  await page.clock.setSystemTime(new Date('2027-01-14T15:00:00Z'));
  await page.clock.runFor(61_000);
  await expect(page.locator('[data-video="v1"] [data-champ-nom]')).toHaveValue('Nom en cours');
  await page.locator('[data-video="v1"] [data-annuler-nom]').click();
  await expect(vu).toHaveText('Vu il y a 6 jours');
  await expect(page.locator('.fenetre:visible')).toHaveCount(1); // toujours ouverte
  await page.locator('[data-fermer-fenetre]:visible').click();
  const y = await page.locator('.centre').evaluate((e) => { e.scrollTop = 160; return e.scrollTop; });
  expect(y).toBeGreaterThan(50);
  await page.clock.setSystemTime(new Date('2027-01-15T15:00:00Z'));
  await page.clock.runFor(61_000);
  await expect(vu).toHaveText('Vu il y a 7 jours');
  expect(await page.locator('.centre').evaluate((e) => e.scrollTop)).toBe(y);

  // Flashcards : une carte vue une seule fois la veille au niveau 3 revient ce jour-là, sans rien toucher.
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-chapitres-matiere]')).toBeVisible();
  const age = page.locator('[data-lancer-chapitre="bca:1"] [data-jours-depuis]');
  await page.locator('[data-puce-matiere="bca"]').click();
  await expect(age).toHaveAttribute('data-jours-depuis', '7');
  await page.clock.setSystemTime(new Date('2027-01-16T15:00:00Z'));
  await page.clock.runFor(61_000);
  await expect(age).toHaveAttribute('data-jours-depuis', '8');
});

// ---- n° 2 : l'erreur dans la fenêtre ouverte, près de ce que j'ai touché ---------------------------------------------------------------------------------
// Visible pour de bon : ce qui est à cet endroit de l'écran est bien le message, et il est juste sous (ou à côté de) ce que j'ai touché.
async function erreurPresDe(page: Page, cible: string): Promise<void> {
  // Chaque champ refusé garde le sien ; celui d'un bouton est seul de son genre. Le bon est le plus proche.
  await expect(page.locator('.fenetre:visible [data-erreur-fenetre]').first()).toContainText('Pas enregistré');
  await page.waitForTimeout(120);
  const pres = await page.evaluate((c) => {
    const b0 = document.querySelector(`.fenetre ${c}`)!.getBoundingClientRect();
    const x = [...document.querySelectorAll('.fenetre [data-erreur-fenetre]')].sort((u, v) => Math.abs(u.getBoundingClientRect().top - b0.bottom) - Math.abs(v.getBoundingClientRect().top - b0.bottom))[0]!;
    const r = x.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), b = document.querySelector(`.fenetre ${c}`)!.getBoundingClientRect();
    return { dessus: t !== null && (t === x || x.contains(t)), ecart: Math.max(0, r.top - b.bottom, b.top - r.bottom) };
  }, cible);
  expect(pres.dessus, `message caché (${cible})`).toBe(true);
  expect(pres.ecart, `message loin de ${cible}`).toBeLessThan(90);
}
test('n° 2 : « Ajouter un cours », titre oublié puis base refusée : l\'erreur est dans la fenêtre, ce qui est tapé reste', async ({ page }) => {
  await preparer(page, riche(), '#/planning');
  await page.locator('[data-ajouter-cours]').click();
  await page.locator('[data-valider-cours]').click();
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('.fenetre [role="alert"]')).toHaveCount(1); // un seul message, même après deux appuis
  await page.locator('[data-formulaire] [data-puce-matiere="bca"]').click();
  await page.getByLabel('Chapitre', { exact: true }).selectOption('autre');
  await page.locator('[data-valider-cours]').click();
  await erreurPresDe(page, '[data-valider-cours]');
  await page.getByLabel('Titre du cours').fill('Un cours tapé');
  await expect(page.locator('.fenetre [role="alert"]')).toHaveCount(0); // corrigé : l'ancien message s'en va
  await casserLaBase(page);
  await page.locator('[data-valider-cours]').click();
  await erreurPresDe(page, '[data-valider-cours]');
  await expect(page.getByLabel('Titre du cours')).toHaveValue('Un cours tapé');
  await reparerLaBase(page);
  await page.locator('[data-valider-cours]').click();
  await expect(page.locator('.fenetre:visible')).toHaveCount(0);
  expect((await lireBase(page, 'lignes')).some((l) => l.titre === 'Un cours tapé')).toBe(true);
});
test('n° 2 : Occupé, Jour de repos, Saisie du soir et Fin des CM : l\'erreur est dans la fenêtre, ce qui est choisi reste', async ({ page }) => {
  await preparer(page, riche(), '#/planning');
  await expect(page.locator('[data-occupe]')).toBeEnabled();
  await casserLaBase(page);
  const fermer = async (): Promise<void> => { await page.locator('[data-fermer-fenetre]:visible').click(); await expect(page.locator('.fenetre:visible')).toHaveCount(0); };
  await page.locator('[data-occupe]').click();
  await page.getByLabel('Type', { exact: true }).selectOption({ index: 1 });
  const type = await page.getByLabel('Type', { exact: true }).inputValue();
  await page.locator('[data-ajouter-occupe]').click();
  await erreurPresDe(page, '[data-ajouter-occupe]');
  await expect(page.getByLabel('Type', { exact: true })).toHaveValue(type);
  await fermer();
  await page.locator('[data-repos]').click();
  await page.getByLabel('Premier jour').fill('2027-01-20');
  await page.getByLabel('Premier jour').blur();
  await page.locator('[data-valider-repos]').click();
  await erreurPresDe(page, '[data-valider-repos]');
  await expect(page.getByLabel('Premier jour')).toHaveValue('2027-01-20');
  await fermer();
  await page.locator('[data-ouvrir-saisie]').click();
  await page.locator('[data-saisie="L1:7"] [data-valeur="67"]').click();
  await page.locator('[data-enregistrer-saisie]').click();
  await erreurPresDe(page, '[data-enregistrer-saisie]');
  await expect(page.locator('[data-saisie="L1:7"] [data-valeur="67"]')).toHaveAttribute('aria-pressed', 'true');
  await fermer();
  await page.locator('[data-fin-cm]').click();
  await page.locator('[data-pas-de-cours="aujourd\'hui"]').click();
  await erreurPresDe(page, '[data-pas-de-cours="aujourd\'hui"]');
  await fermer();
  // Fermée, la fenêtre emporte son message : rien ne reste en haut de l'écran ni dans la suivante.
  await expect(page.locator('[data-erreur-fenetre], [data-erreur-planning]')).toHaveCount(0);
  await page.locator('[data-occupe]').click();
  await expect(page.locator('[data-erreur-fenetre]')).toHaveCount(0);
});
test('n° 2 : le détail d\'un cours : date, difficulté, durée, ressenti, annuler, supprimer', async ({ page }) => {
  await preparer(page, riche(), '#/planning');
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="L1"]').click();
  await casserLaBase(page);
  await page.getByLabel('Date du cours').fill('2027-01-04');
  await page.getByLabel('Date du cours').blur();
  await erreurPresDe(page, '[aria-label="Date du cours"]');
  await expect(page.getByLabel('Date du cours')).toHaveValue('2027-01-04'); // ce que j'ai tapé reste
  await page.getByLabel('Difficulté', { exact: true }).selectOption('difficile');
  await erreurPresDe(page, '[aria-label="Difficulté"]');
  await expect(page.getByLabel('Difficulté', { exact: true })).toHaveValue('difficile');
  await page.getByLabel('Durée du CM', { exact: true }).selectOption('longue');
  await erreurPresDe(page, '[aria-label="Durée du CM"]');
  await page.getByLabel('Ressenti du J3').selectOption('0');
  await erreurPresDe(page, '[aria-label="Ressenti du J3"]');
  await expect(page.getByLabel('Ressenti du J3')).toHaveValue('0');
  await page.locator('[data-annuler-dernier]').click();
  await erreurPresDe(page, '[data-annuler-dernier]');
  await page.locator('[data-supprimer-ligne]').click();
  await page.locator('[data-supprimer-oui]').click();
  await erreurPresDe(page, '[data-supprimer-oui]');
  // La base remarche : « Réessayer » enregistre ce que j'avais choisi.
  await page.locator('[data-confirmer-suppression]').getByRole('button', { name: 'Annuler' }).click();
  await page.getByLabel('Ressenti du J3').selectOption('100');
  await page.waitForTimeout(300); // refusé aussi
  await reparerLaBase(page);
  const encore = page.locator('[data-erreur-fenetre]').getByRole('button', { name: 'Réessayer' });
  await expect(encore).toHaveCount(4); // date, difficulté, durée, ressenti : chacun garde ce que j'ai choisi
  for (let n = 4; n > 0; n--) { await encore.first().click(); await expect(encore).toHaveCount(n - 1); }
  await expect.poll(async () => (await lireBase(page, 'jours')).find((j) => j.id === 'L1:3')!.s).toBe(100);
  expect((await lireBase(page, 'lignes')).find((l) => l.id === 'L1')).toMatchObject({ j0: J('2027-01-04'), dif: 'difficile', long: 'longue' });
  await verifierZones(page, 'détail d\'un cours');
});

// ---- n° 3 : « Mes cours » de 320 à 834 points de large ---------------------------------------------------------------------------------------------------
test('n° 3 : « Mes cours » : rien ne se chevauche ni ne sort de sa ligne, de 320 à 834 points', async ({ page }) => {
  const d = riche();
  d.lignes = d.lignes!.map((l) => (l.id === 'L2' ? { ...l, j0: J('2026-12-20') } : l));
  await preparer(page, d, '#/planning');
  await page.locator('[data-vue-planning="cours"]').click();
  await expect(page.locator('[data-ligne="L1"]')).toBeVisible();
  const defauts: string[] = [];
  for (const largeur of [320, 375, 430, 600, 700, 799, 800, 801, 834, 1100, 1210]) {
    await page.setViewportSize({ width: largeur, height: 834 });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(largeur);
    await page.waitForTimeout(200);
    defauts.push(...await page.evaluate((w) => [...document.querySelectorAll<HTMLElement>('[data-ligne]')].flatMap((l) => {
      const cadre = l.getBoundingClientRect(), r: string[] = [];
      const blocs = ['.tuile', '.suivi-cours', '.puces', '.suivi-etat', '.suivi-rond'].map((c) => ({ c, b: l.querySelector<HTMLElement>(c)!.getBoundingClientRect() }));
      for (const { c, b } of blocs) if (b.left < cadre.left - 0.5 || b.right > cadre.right + 0.5 || b.bottom > cadre.bottom + 0.5) r.push(`${w} : ${c} sort de sa ligne`);
      blocs.forEach((x, i) => blocs.slice(i + 1).forEach((y) => { if (Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left) > 0.5 && Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top) > 0.5) r.push(`${w} : ${x.c} sur ${y.c}`); }));
      if (l.querySelector('.suivi-cours')!.getBoundingClientRect().width < 110) r.push(`${w} : nom du cours illisible`);
      for (const e of l.querySelectorAll<HTMLElement>('.fraicheur, .suivi-prochain')) if (e.scrollWidth > e.clientWidth + 1) r.push(`${w} : texte coupé « ${e.textContent} »`);
      const p = l.querySelector<HTMLElement>('.puces')!;
      if (w <= 834 && p.scrollWidth > p.clientWidth + 1) r.push(`${w} : puces coupées`);
      return r;
    }), largeur));
  }
  expect([...new Set(defauts)]).toEqual([]);
});

// ---- n° 4 : fermer la fenêtre annule la saisie du nom ----------------------------------------------------------------------------------------------------
test('n° 4 : fenêtre fermée pendant la saisie d\'un nom : la page ne reste pas bloquée', async ({ page }) => {
  await preparer(page, riche(), '#/cours/bca');
  await page.locator('[data-classer="v1"]').click();
  await page.locator('[data-video="v1"] [data-renommer]').click();
  await page.locator('[data-video="v1"] [data-champ-nom]').fill('Nom tapé');
  await page.locator('[data-fermer-fenetre]:visible').click();
  await page.waitForTimeout(400);
  await page.locator('[data-classer="v2"]').click();
  await page.locator('[data-video="v2"] [data-rattacher]').selectOption({ index: 1 });
  await expect(page.locator('[data-videos] [data-video="v2"]')).toHaveCount(0);
  await page.locator('[data-classer="v1"]').click();
  await expect(page.locator('[data-video="v1"] [data-champ-nom]')).toHaveCount(0);
  await expect(page.locator('[data-video="v1"] [data-nom]')).toHaveText('VID_0042');
  await page.locator('[data-video="v1"] [data-renommer]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-video="v1"] [data-champ-nom]')).toHaveCount(0);
});

// ---- n° 5, 6, 9 : onglet Flashcards ----------------------------------------------------------------------------------------------------------------------
test('n° 5 : les nouvelles « à part » disent leur matière', async ({ page }) => {
  await preparer(page, riche(), '#/flashcards');
  await expect(page.locator('[data-a-part="bca"]')).toHaveText('Biologie cellulaire : 8 nouvelles à part (chapitre ou partie pas encore commencé).');
  await expect(page.locator('[data-a-part="biophysique"]')).toHaveText(/^Biophysique.*\s: 5 nouvelles à part/);
});
test('n° 6 : la matière choisie dans Flashcards et « Gérer les cartes » est retenue', async ({ page }) => {
  await preparer(page, riche(), '#/flashcards');
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-lancer-chapitre="bca:1"]').click();
  await expect(page.locator('[data-ecran="flashcards"]')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('[data-chapitres-matiere="bca"]')).toBeVisible();
  await aller(page, '#/flashcards/gerer');
  await page.locator('[data-puce-matiere="biophysique"]').click();
  await page.locator('[data-cartes-chapitre="biophysique:1"]').click();
  await page.locator('[data-retour]').click();
  await expect(page.locator('[data-cartes-chapitre="biophysique:1"]')).toBeVisible();
  await aller(page, '#/cours');
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-chapitres-matiere="bca"]')).toBeVisible();
});
test('n° 9 : chapitre en plusieurs parties : « Reprendre » est aussi sur sa ligne', async ({ page }) => {
  await preparer(page, riche(), '#/flashcards');
  await page.locator('[data-puce-matiere="bca"]').click();
  await page.locator('[data-lancer-chapitre="bca:2"]').click();
  await page.locator('[data-reviser-chapitre="bca:2"]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-voir-reponse]').click();
  await page.waitForTimeout(420);
  await page.locator('[data-niveau="3"]').click();
  await expect(page.locator('[data-place]').first()).toContainText('2');
  await aller(page, '#/flashcards');
  await expect(page.locator('[data-lancer-chapitre="bca:2"] .ligne-action')).toHaveText(/^Reprendre/);
});

// ---- n° 7 : le cours ouvert dans « Mes cours » -----------------------------------------------------------------------------------------------------------
test('n° 7 : « Lire le cours » puis retour : le détail du cours est toujours ouvert', async ({ page }) => {
  await preparer(page, riche(), '#/planning');
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="L1"]').click();
  await page.locator('[data-detail="L1"]').getByRole('link', { name: 'Lire le cours' }).click();
  await expect(page.locator('[data-ecran="planning"]')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('[data-detail="L1"]')).toBeVisible();
  // Une question « Supprimer ? », elle, ne revient pas.
  await page.locator('[data-supprimer-ligne]').click();
  await aller(page, '#/cours');
  await aller(page, '#/planning');
  await expect(page.locator('[data-detail="L1"]')).toBeVisible();
  await expect(page.locator('[data-confirmer-suppression]')).toHaveCount(0);
});

// ---- n° 8 : double appui ---------------------------------------------------------------------------------------------------------------------------------
test('n° 8 : un double appui ouvre la fenêtre et ne la ferme pas, ni ne lance rien dedans', async ({ page }) => {
  await preparer(page, riche(), '#/flashcards');
  await page.locator('[data-puce-matiere="bca"]').click();
  const deux = async (s: string): Promise<void> => { await page.locator(s).first().scrollIntoViewIfNeeded(); const b = (await page.locator(s).first().boundingBox())!; const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]; await page.mouse.click(x, y); await page.waitForTimeout(90); await page.mouse.click(x, y); await page.waitForTimeout(450); };
  await deux('[data-lancer-chapitre="bca:2"]');
  await expect(page.locator('[data-parties-seance]')).toBeVisible();
  // Passé un instant, un appui à côté ferme comme avant.
  await page.mouse.click(8, 300);
  await expect(page.locator('.fenetre:visible')).toHaveCount(0);
  await aller(page, '#/cours/bca');
  await deux('[data-classer="v1"]');
  await expect(page.locator('.fenetre:visible')).toHaveCount(1);
  await aller(page, '#/cours/bca/2');
  for (const s of ['[data-options]', '[data-plus-video]', '[data-telecharger]']) {
    await deux(s);
    await expect(page.locator('.fenetre:visible'), s).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('.fenetre:visible'), s).toHaveCount(0);
  }
});

// ---- n° 10 : Échap ---------------------------------------------------------------------------------------------------------------------------------------
test('n° 10 : Échap ferme la fenêtre du Planning et des Réglages, où que soit le curseur', async ({ page }) => {
  await preparer(page, riche(), '#/planning');
  const sansCurseur = (): Promise<void> => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (const b of ['[data-ajouter-cours]', '[data-occupe]', '[data-repos]', '[data-ouvrir-saisie]', '[data-fin-cm]']) {
    await page.locator(b).click();
    await expect(page.locator('.fenetre:visible'), b).toHaveCount(1);
    await sansCurseur();
    await page.keyboard.press('Escape');
    await expect(page.locator('.fenetre:visible'), b).toHaveCount(0);
  }
  await page.locator('[data-vue-planning="cours"]').click();
  await page.locator('[data-ligne="L1"]').click();
  await sansCurseur();
  await page.keyboard.press('Escape');
  await expect(page.locator('.fenetre:visible')).toHaveCount(0);
  await aller(page, '#/reglages/cours');
  await suivreDossier(page, DOSSIER);
  await ouvrirReglage(page, 'fiches-rangees');
  await sansCurseur();
  await page.keyboard.press('Escape');
  await expect(page.locator('.fenetre:visible')).toHaveCount(0);
});

// ---- doutes ----------------------------------------------------------------------------------------------------------------------------------------------
test('doute 1 : un J prévu aujourd\'hui sans carte à revoir : « Aucune carte à revoir », pas « Tu es à jour »', async ({ page }) => {
  const { 'fichiers-drive': f, lignes, jours } = riche();
  await preparer(page, { 'fichiers-drive': f!, lignes: lignes!, jours: jours! }, '#/cours/bca');
  const bloc = page.locator('[data-bloc-revoir="0"]');
  await expect(page.locator('[data-chapitres="revoir"] [data-a-faire]').first()).toHaveText(/^J7 à faire/);
  await expect(bloc).toContainText('Aucune carte à revoir');
  await expect(bloc).not.toContainText('Tu es à jour');
  await aller(page, '#/cours/biophysique');
  await expect(page.locator('[data-bloc-revoir="0"]')).toContainText('Tu es à jour');
});
test('doute 2 : la page d\'une matière compte comme Flashcards : à revoir d\'un côté, nouvelles à part, même séance', async ({ page }) => {
  const d = riche();
  d['niveaux-cartes'] = d['niveaux-cartes']!.filter((x) => !['b1c4', 'b1c5'].includes(String(x.id)));
  await preparer(page, d, '#/flashcards');
  await expect(page.locator('[data-paquet-jour="bca"]')).toContainText('7 à revoir, 2 nouvelles');
  await aller(page, '#/cours');
  await expect(page.locator('[data-matiere="bca"] [data-a-revoir-matiere]')).toHaveText('7 à revoir');
  await aller(page, '#/cours/bca');
  const bloc = page.locator('[data-bloc-revoir]');
  await expect(bloc.locator('.revoir-nombre')).toHaveText('7');
  await expect(bloc).toContainText('cartes à revoir aujourd\'hui');
  await expect(bloc).toContainText('et 2 nouvelles');
  await bloc.getByRole('button', { name: 'Réviser' }).click();
  await expect(page.locator('[data-place]').first()).toContainText('9'); // les 7 et les 2, comme avant
});

// ---- A : « C'est bon, j'ai vérifié » ---------------------------------------------------------------------------------------------------------------------
// Une 2e partie surtout scannée : « peu de pages avec du texte, … plages à vérifier ».
const douteuse = () => { const f = fiche('bca', 1, 2, 2, 'Fiche douteuse'); return [fiche('bca', 1, 1, 2, 'Fiche douteuse'), { ...f, pages: f.pages.map((p, i) => (i > 1 ? { ...p, type: 'image', mots: 0, empreinte: null, sig: null } : p)) }]; };
test('A : « C\'est bon, j\'ai vérifié » dans les Réglages et sur la page du chapitre, avec « Annuler » et « Ouvrir la fiche »', async ({ page }) => {
  await preparer(page, { 'fichiers-drive': douteuse() }, '#/cours/bca');
  const marque = page.locator('[data-a-verifier-cours]');
  await expect(marque.first()).toBeVisible();
  await aller(page, '#/reglages/cours');
  await suivreDossier(page, DOSSIER);
  await fichesDe(page, 'bca', 1);
  const fen = page.locator('.fen[data-fenetre="fiches-rangees"]');
  await expect(fen.getByRole('link', { name: 'Ouvrir la fiche' })).toHaveAttribute('href', /#\/cours\/bca\/1/);
  await verifierZones(page, 'fiche à vérifier, détail');
  await fen.getByRole('button', { name: 'C\'est bon, j\'ai vérifié' }).click();
  await expect(fen.locator('[data-a-faire]')).toHaveCount(0);
  await expect(page.locator('[data-message-annulable]')).toBeVisible();
  await aller(page, '#/cours/bca');
  await expect(page.locator('[data-chapitre-cours="1"]')).toBeVisible();
  await expect(marque).toHaveCount(0);
  await page.locator('[data-message-annulable]').getByRole('button', { name: 'Annuler' }).click();
  await expect(marque.first()).toBeVisible();
  // Depuis la page du chapitre.
  await aller(page, '#/cours/bca/1');
  await expect(marque).toBeVisible();
  await page.locator('[data-options]').click();
  await verifierZones(page, 'Options, fiche à vérifier');
  await page.locator('[data-fenetre="options"]').getByRole('button', { name: 'C\'est bon, j\'ai vérifié' }).click();
  await expect(marque).toHaveCount(0);
  await expect(page.locator('[data-detail-a-verifier]')).toHaveCount(0);
  await expect(page.locator('[data-message-annulable]')).toBeVisible();
  // Gardé dans la base, donc à la réouverture.
  await page.reload();
  await expect(page.locator('[data-edition]')).toBeVisible();
  await expect(marque).toHaveCount(0);
});

// ---- B, C, D ---------------------------------------------------------------------------------------------------------------------------------------------
test('B : « Un souci ? » tient sur une ligne, sans « ? » tout seul, à toutes les tailles', async ({ page }) => {
  await preparer(page, riche(), '#/reglages/diagnostic');
  const titre = page.locator('.etat-titre');
  expect(await titre.textContent()).toContain('Un souci\u00a0?'); // l'espace insécable, que `toContainText` ne distingue pas
  for (const [width, height] of [[1210, 834], [834, 1210], [600, 834], [375, 700], [320, 700]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    expect(await titre.evaluate((e) => { const lignes = new Set<number>(), t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (t.nextNode()) { const r = document.createRange(); r.selectNodeContents(t.currentNode); for (const x of r.getClientRects()) if (x.width > 1) lignes.add(Math.round(x.top)); } return lignes.size; }), String(width)).toBe(1);
  }
});
test('C : dossier suivi, liste pas encore lue : jamais « 0 fichier »', async ({ page }) => {
  await preparer(page, riche(), '#/reglages/cours');
  await suivreDossier(page, DOSSIER);
  const d = page.locator('[data-dossier]');
  await expect(d).toContainText('pas encore lu');
  await expect(d).not.toContainText('0 fichier');
  await d.click();
  await expect(page.locator('.fen[data-fenetre="dossier"]')).toContainText(/pas encore lu/i);
  await expect(page.locator('.fen[data-fenetre="dossier"]')).not.toContainText('0 fichier');
});
test('D : onglet Cours, « à vérifier » en étiquette beige, jamais rouge', async ({ page }) => {
  await preparer(page, { 'fichiers-drive': douteuse() }, '#/cours/bca');
  const beige = 'rgb(239, 220, 192)';
  await expect(page.locator('[data-a-verifier-cours]').first()).toHaveCSS('color', beige);
  await aller(page, '#/cours/bca/1');
  await expect(page.locator('[data-a-verifier-cours]')).toHaveCSS('color', beige);
  await page.locator('[data-options]').click();
  await expect(page.locator('[data-detail-a-verifier]').first()).toHaveCSS('color', beige);
});
test('E : journal : les anciennes lignes « promesse refusée » s\'affichent « Action interrompue »', async ({ page }) => {
  await preparer(page, riche(), '#/reglages/diagnostic');
  await page.evaluate(() => { const cle = Object.keys(localStorage).find((k) => k.endsWith('pass.journal')) ?? 'preview.pass.journal'; localStorage.setItem(cle, JSON.stringify([{ date: '2026-12-20T10:00:00.000Z', source: 'promesse refusée', message: 'erreur inventée' }])); });
  await page.reload();
  await ouvrirReglage(page, 'journal');
  const fen = page.locator('.fen[data-fenetre="journal"]');
  await expect(fen).toContainText('Action interrompue');
  await expect(fen).not.toContainText(/promesse/i);
  await fen.getByRole('button', { name: /Action interrompue/ }).click();
  await expect(fen.locator('h2')).toHaveText('Action interrompue');
});
