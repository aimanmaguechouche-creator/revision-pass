// Un CM fini que je n'ai pas touché est ajouté tout seul à « Mes cours » (étape 13 bis, demande du 31/12/2026) : vraie base, vrais services, Gemini simulé.
// Cours, titres et horaires inventés.
import { describe, expect, it } from 'vitest';
import { trouverChapitre, type FichierSuivi } from '../src/domain/chapitres';
import { fusionnerSemaine, idSemaine, reunir, type Cours } from '../src/domain/emploi';
import type { CoursLu, Lu } from '../src/domain/emploiDuTemps';
import type { IdMatiere } from '../src/domain/matieres';
import { minuteDuJour } from '../src/domain/methodeJ';
import { morceauPropose } from '../src/domain/pagesLigne';
import { isoDe, jourDe } from '../src/domain/revision';
import { Emploi } from '../src/services/emploi';
import { Validation } from '../src/services/validation';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const LUNDI = jourDe('2027-01-11')!;
const G: Record<string, string[]> = { v1: ['va', 'vb', 'vc', 'vd', 've', 'vf'], v2: ['xa', 'xb', 'xc', 'xd'], w: ['wa', 'wb'] };
const f = (id: string, n = 3, titre = 'Lois fictives', partie = 'Partie 1'): FichierSuivi => fiche(id, 'precedente', n, titre, { matiere: 'bca', partie, pages: G[id]! });
const cm = (jour: number, debut: number, titre = 'Lois fictives', x: Partial<Cours> = {}): Cours => ({ id: `${isoDe(jour)}T${debut * 60}`, jour, debut: debut * 60, fin: debut * 60 + 120, genre: 'cours', ue: 'UE inventée', sous: '', titre, prof: '', m: 'bca' as IdMatiere, ag: true, ...x });
type Monde = Awaited<ReturnType<typeof ouvrir>>;
async function ouvrir(cours: Cours[], o: { idb?: IDBFactory; t?: number; fichiers?: FichierSuivi[] } = {}) {
  const s = await site({ fichiers: o.fichiers ?? [f('v1'), f('w', 4, 'Autre sujet')], graines: G, tableau: true, ...(o.idb ? { idb: o.idb } : {}) });
  s.e.anatomie = 0;
  const aller = (jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
  if (o.t) s.e.t = o.t; else aller(LUNDI, 7);
  const erreurs: unknown[] = [], e = { pret: true };
  if (!o.idb) for (const id of new Set(cours.map((c) => idSemaine(c.jour)))) await s.base.ecrire([{ store: 'reglages', put: { id, valeur: { cours: cours.filter((c) => idSemaine(c.jour) === id) } } }]);
  const emploi = new Emploi({
    lire: async (id) => ((await s.base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur, ecrire: async (ops) => { await s.base.ecrire(ops); }, enFile: (g) => g(), aujourdhui: () => s.tableau.aujourdhui(), minute: () => minuteDuJour(s.e.t), vacances: () => [],
    lignes: () => s.tableau.toutes().map((l) => l.id), peutEcrire: () => true, notifier: () => undefined,
  });
  emploi.charger(await s.base.lireTout('reglages'));
  s.e.emploi = emploi;
  await s.tableau.recharger();
  const chapitres = () => s.cours().chapitres;
  const validation = new Validation({ emploi, tableau: s.tableau, chapitres, trouver: (m, n) => trouverChapitre(chapitres(), m, n), pret: () => e.pret, minute: () => minuteDuJour(s.e.t), horloge: () => s.e.t, journal: (_c, x) => erreurs.push(x) });
  const suivre = async (jour?: number, heure?: number): Promise<void> => { if (jour !== undefined) aller(jour, heure!); await validation.suivre(); await s.attendre(); expect(erreurs).toEqual([]); };
  const vue = (): string[] => s.tableau.toutes().map((l) => `${isoDe(l.j0).slice(8)} ${l.titre} ${l.pages.map((p) => `${p.fichier}:${p.de}-${p.a}`).join('+') || '-'} ${l.conf ?? 'ok'}`);
  return Object.assign(s, { emploi, validation, monde: e, aller, suivre, vue });
}
const rouvrir = (m: Monde, fichiers?: FichierSuivi[]): Promise<Monde> => ouvrir([], { idb: m.idb, t: m.e.t, ...(fichiers ? { fichiers } : {}) });
const ligne = (m: Monde, k = 0) => m.tableau.toutes()[k]!;
const lu = (c: Cours[]): Lu => ({ genre: 'fac', jours: [0, 1, 2, 3].map((n) => LUNDI + n), cours: c.map(({ jour, debut, fin, genre, ue, sous, titre, prof }): CoursLu => ({ jour, debut, fin, genre, ue, sous, titre, prof })), signales: [], edite: 1 }) as unknown as Lu;

describe('à la fin du CM', () => {
  it('pas avant ; puis ajouté à la date du CM, avec les pages du formulaire, sans aucun J fait ni aucune carte ; une seule fois', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    await m.suivre(LUNDI, 11.9);
    expect([m.vue(), m.tableau.liste().prevus.map((e) => e.r)]).toEqual([[], [0]]);
    await m.suivre(LUNDI, 12);
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-7 page']);
    expect(ligne(m)).toMatchObject({ dif: 'moyen', long: 'moyenne', fin: 720, j0: LUNDI });
    expect([m.tableau.joursDe(ligne(m).id), m.appels.length]).toEqual([[], 0]);
    const x = m.tableau.liste();
    expect([x.prevus.length, x.aujourdhui.map((e) => e.r)]).toEqual([0, [0]]); // le vrai J0 a pris la place du prévu
    await Promise.all([m.validation.suivre(), m.validation.suivre()]);
    const n = await rouvrir(m);
    await n.suivre(LUNDI + 1, 9);
    expect(n.vue()).toHaveLength(1);
  });
  it('app fermée plusieurs jours : tous les CM passés, une fois chacun, chacun la suite du précédent ; le lendemain rien ne se perd', async () => {
    const m = await ouvrir([cm(LUNDI, 10), cm(LUNDI + 1, 8, 'Autre sujet'), cm(LUNDI + 2, 10), cm(LUNDI + 3, 8)], { fichiers: [f('v1'), f('v2', 3, 'Lois fictives', 'Partie 2'), f('w', 4, 'Autre sujet')] });
    await m.suivre(LUNDI + 3, 7);
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-7 page', '12 Autre sujet w:2-3 page', '13 Lois fictives v2:2-5 page']);
    expect(m.tableau.toutes().flatMap((l) => m.tableau.joursDe(l.id)).filter((j) => j.etat === 'fait')).toEqual([]);
    const n = await rouvrir(m, [f('v1'), f('v2', 3, 'Lois fictives', 'Partie 2'), f('w', 4, 'Autre sujet')]);
    await n.suivre();
    expect(n.vue()).toEqual(m.vue());
  });
  it('sauvegarde pas prête : rien ; prête : ajouté', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    m.monde.pret = false;
    await m.suivre(LUNDI, 13);
    expect(m.vue()).toEqual([]);
    m.monde.pret = true;
    await m.suivre();
    expect(m.vue()).toHaveLength(1);
  });
  it('déjà ajouté à la main (depuis le cours, ou sans passer par lui) : aucun doublon, même si je le supprime ensuite', async () => {
    const m = await ouvrir([cm(LUNDI, 10), cm(LUNDI, 14, 'Autre sujet')]);
    m.aller(LUNDI, 9);
    await m.tableau.ajouter({ id: `edt-${cm(LUNDI, 10).id}-xabc`, m: 'bca', chapitre: m.chapitre('bca', 3)!, titre: '', j0: LUNDI, plage: [0, 1], dif: 'difficile', long: 'longue' });
    await m.tableau.ajouter({ id: 'main', m: 'bca', chapitre: m.chapitre('bca', 4)!, titre: '', j0: LUNDI, plage: [0, 1], dif: 'moyen', long: 'moyenne' });
    await m.suivre(LUNDI, 17);
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-3 ok', '11 Autre sujet w:2-3 ok']);
    for (const l of [...m.tableau.toutes()]) await m.tableau.supprimer(l.id);
    await m.suivre(LUNDI + 1, 9);
    expect([m.vue(), m.tableau.liste().prevus]).toEqual([[], []]);
  });
  // Un CM n'est jamais perdu à cause d'une autre ligne ajoutée à la main (défaut du 31/12/2026). Le 1er CM (10 h) a sa ligne, le 2e finit à 16 h.
  const deuxCm = async (titre2: string, main: string, titre1 = 'Lois fictives', ligne1 = true) => {
    const c = [cm(LUNDI, 10, titre1), cm(LUNDI, 14, titre2)], m = await ouvrir(c, { fichiers: [] });
    const ajouter = (id: string, titre: string) => m.tableau.ajouter({ id, m: 'bca', chapitre: null, titre, j0: LUNDI, plage: null, dif: 'moyen', long: 'moyenne' });
    m.aller(LUNDI, 13);
    if (ligne1) await ajouter(`edt-${c[0]!.id}-xabc`, titre1);
    await ajouter('main', main);
    const prevus = m.tableau.liste().prevus.filter((e) => e.r === 0).map((e) => e.ligne.titre);
    await m.suivre();
    const valides = m.emploi.tous().filter((x) => x.valide).map((x) => x.debut / 60);
    await m.suivre(LUNDI, 16);
    await m.suivre(LUNDI + 1, 9);
    return { prevus, valides, lignes: m.tableau.toutes().filter((l) => l.id !== 'main').map((l) => l.id.slice(15, 18)).sort() };
  };
  const SANS_DOUBLON = { prevus: [], valides: [10, 14], lignes: ['600'] };
  it.each([
    ['un tout autre chapitre', 'Autre sujet', 'Zzz inventé'],
    ['un seul mot en commun', 'Lois discrètes', 'Lois continues'],
    ['le 2ᵉ chapitre du 1er CM, alors que le 2e CM a un autre titre', 'Autre sujet', 'Lois fictives'],
    ['la suite du 1er CM, alors que le 2e CM a le même titre', 'Lois fictives', 'Lois fictives'],
    ['la suite du 1er CM, alors que le 2e CM est « partie 2 »', 'Lois fictives partie 2', 'Lois fictives', 'Lois fictives partie 1'],
  ])('ligne ajoutée à la main, %s : le 2e CM reste prévu, puis il est ajouté', async (_nom, titre2, main, titre1?: string) => {
    expect(await deuxCm(titre2, main, titre1)).toEqual({ prevus: [titre2], valides: [10], lignes: ['600', '840'] });
  });
  it('ligne ajoutée à la main, clairement le 2e CM (même titre, ou sans sa partie) : aucun doublon', async () => {
    expect(await deuxCm('Autre sujet', 'Autres sujets')).toEqual(SANS_DOUBLON);
    expect(await deuxCm('Autre sujet partie 2', 'Autre sujet')).toEqual(SANS_DOUBLON);
  });
  it('ligne ajoutée à la main sans autre ligne : elle ne vaut que pour un seul des deux CM de même titre, et pour aucun si leurs titres diffèrent', async () => {
    expect(await deuxCm('Lois fictives', 'Lois fictives', 'Lois fictives', false)).toEqual({ prevus: ['Lois fictives'], valides: [10], lignes: ['840'] });
    expect(await deuxCm('Lois fictives discrètes', 'Lois fictives', 'Lois fictives continues', false)).toMatchObject({ lignes: ['600', '840'] });
  });
  it('ajouté tout seul puis supprimé par moi : il ne revient pas', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    await m.suivre(LUNDI, 12);
    await m.tableau.supprimer(ligne(m).id);
    await m.suivre(LUNDI, 13);
    expect([m.vue(), m.tableau.liste().prevus]).toEqual([[], []]);
  });
  it('ajouté par moi avant la fin du CM : supprimé avant midi, il ne revient pas ; nouvelle importation avec un autre titre, aucun doublon (relecture du 31/12/2026)', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]), c = cm(LUNDI, 10);
    const ajouter = () => m.tableau.ajouter({ id: `edt-${c.id}-xabc`, m: 'bca', chapitre: m.chapitre('bca', 3)!, titre: '', j0: LUNDI, plage: [0, 1], dif: 'moyen', long: 'moyenne' });
    m.aller(LUNDI, 11);
    await ajouter();
    await m.suivre();
    for (const l of [[cm(LUNDI, 10, 'Tout autre intitulé')], []]) {
      expect(fusionnerSemaine(m.emploi.tous(), reunir([lu(l)]), LUNDI, LUNDI, {}).cours).toMatchObject([{ id: c.id, valide: true }]);
    }
    expect(m.vue()).toHaveLength(1);
    await m.tableau.supprimer(ligne(m).id);
    await m.suivre(LUNDI, 12.5);
    expect([m.vue(), m.tableau.liste().prevus]).toEqual([[], []]);
  });
  it('mineure, stage, décoché, déjà passé à l\'importation : jamais', async () => {
    const m = await ouvrir([cm(LUNDI, 8, 'A', { genre: 'mineure', m: null }), cm(LUNDI, 10, 'B', { genre: 'stage' }), cm(LUNDI, 14, 'C', { exclu: true }), cm(LUNDI - 3, 8, 'D', { ag: undefined, suivi: true }), cm(LUNDI - 4, 8, 'E', { ag: undefined })]);
    await m.suivre(LUNDI + 1, 9);
    expect([m.vue(), m.validation.sansMatiere()]).toEqual([[], []]);
    expect(m.emploi.aAjouter().map((c) => c.titre)).toEqual(['D']);
  });
});

describe('importation', () => {
  it('importé après sa fin, le jour même : « fait / pas fait », comme un cours passé ; importé avant : validé', async () => {
    const m = await ouvrir([]);
    await m.emploi.regler({ ue: 'UE inventée', sous: '' }, 'bca');
    m.aller(LUNDI, 13);
    const a = m.emploi.apercu(reunir([lu([cm(LUNDI, 10), cm(LUNDI, 14, 'Autre sujet')])]));
    await m.emploi.importer(a, new Map(a.flatMap((x) => x.cours.map((c) => [c.id, { coche: true }] as const))));
    await m.suivre(LUNDI, 16);
    expect([m.vue(), m.emploi.aAjouter().map((c) => c.titre)]).toEqual([['11 Autre sujet w:2-3 page'], ['Lois fictives']]);
  });
  it('nouvelle importation après la validation : aucun doublon, même si le PDF ne montre plus le cours ou le met un autre jour', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    await m.suivre(LUNDI, 12);
    for (const l of [[cm(LUNDI, 10)], [], [cm(LUNDI + 2, 10)]]) {
      const x = fusionnerSemaine(m.emploi.tous(), reunir([lu(l)]), LUNDI, LUNDI + 1, {});
      expect(x.cours.filter((c) => c.jour === LUNDI)).toMatchObject([{ id: cm(LUNDI, 10).id, valide: true }]);
      expect(x.cours.filter((c) => c.jour !== LUNDI && c.valide)).toEqual([]);
    }
    m.aller(LUNDI + 1, 9);
    const a = m.emploi.apercu(reunir([lu([cm(LUNDI, 10), cm(LUNDI + 2, 10)])]));
    await m.emploi.importer(a, new Map(a.flatMap((x) => x.cours.map((c) => [c.id, { coche: m.emploi.cocheAuDepart(c, x.neufs) }] as const))));
    await m.suivre();
    expect(m.vue()).toHaveLength(1);
  });
});

describe('« Pas de cours » et « Changer ce cours »', () => {
  it('« Pas de cours » avant la fin : rien n\'est ajouté ; remis : ajouté', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]), { id } = cm(LUNDI, 10);
    await m.validation.changer(id, { annule: true });
    await m.suivre(LUNDI, 13);
    expect(m.vue()).toEqual([]);
    await m.validation.changer(id, null);
    await m.suivre();
    expect(m.vue()).toHaveLength(1);
  });
  it('« Pas de cours » après coup : le cours et ses J partent ; annuler, ou remettre le cours, le ramène tel quel, une seule fois', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]), { id } = cm(LUNDI, 10);
    await m.suivre(LUNDI, 12);
    const avant = structuredClone(ligne(m));
    const annuler = await m.validation.changer(id, { annule: true });
    await m.suivre(LUNDI, 13);
    expect([m.vue(), m.tableau.liste().aujourdhui]).toEqual([[], []]);
    expect(await annuler!()).toBe(true);
    expect(m.tableau.toutes()).toEqual([avant]);
    await m.validation.changer(id, { annule: true });
    await m.validation.changer(id, null);
    await m.suivre();
    expect(m.tableau.toutes()).toEqual([avant]);
  });
  it('« Pas de cours » dit deux fois : le cours ne revient pas (relecture du 31/12/2026)', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]), { id } = cm(LUNDI, 10);
    await m.suivre(LUNDI, 12);
    await m.validation.changer(id, { annule: true });
    await m.validation.changer(id, { annule: true });
    await m.suivre(LUNDI, 13);
    expect(m.vue()).toEqual([]);
  });
  it('« Pas de cours » alors qu\'un J est fait : refusé, rien ne change', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]), { id } = cm(LUNDI, 10);
    await m.suivre(LUNDI, 12);
    await m.tableau.fait(ligne(m).id, 0, 67);
    await expect(m.validation.changer(id, { annule: true })).rejects.toThrow('déjà fait');
    expect([m.vue().length, m.emploi.cours(id)!.corr]).toEqual([1, undefined]);
  });
  it('« Changer ce cours » avant la fin : le nouveau chapitre est validé ; après : la ligne suit, et l\'annulation la remet', async () => {
    const m = await ouvrir([cm(LUNDI, 10), cm(LUNDI + 1, 10)]), autre = { m: 'bca' as IdMatiere, c: 4, p: null, titre: 'Autre sujet' };
    await m.validation.changer(cm(LUNDI, 10).id, autre);
    await m.suivre(LUNDI, 12);
    expect(m.vue()).toEqual(['11 Autre sujet w:2-3 page']);
    await m.validation.changer(cm(LUNDI, 10).id, null);
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-7 page']);
    const annuler = await m.validation.changer(cm(LUNDI, 10).id, autre);
    expect(m.vue()).toEqual(['11 Autre sujet w:2-3 page']);
    await annuler!();
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-7 page']);
    expect(m.appels).toHaveLength(0);
  });
});

describe('chapitre ou matière inconnus : rien n\'est inventé', () => {
  it('chapitre à choisir : les J sont là, sans cartes ; je le choisis, ses pages sont proposées', async () => {
    const m = await ouvrir([cm(LUNDI, 10, '')]);
    await m.suivre(LUNDI, 12);
    expect([ligne(m).c, ligne(m).conf, ligne(m).pages, m.tableau.liste().aujourdhui.map((e) => e.r)]).toEqual([null, 'chapitre', [], [0]]);
    await m.suivre(LUNDI + 1, 20);
    expect([m.vue().length, m.appels.length]).toEqual([1, 0]); // rien de supprimé en attendant, aucun appel
    await m.validation.changer(cm(LUNDI, 10).id, { m: 'bca', c: 3, p: null, titre: 'Lois fictives' });
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-7 page']);
  });
  it('matière inconnue : aucun J inventé, le cours attend ma réponse ; dite, il est ajouté à sa date', async () => {
    const m = await ouvrir([cm(LUNDI, 10, 'Sujet mystère', { m: null })]);
    await m.suivre(LUNDI + 1, 9);
    expect([m.vue(), m.validation.sansMatiere().map((c) => c.titre)]).toEqual([[], ['Sujet mystère']]);
    await m.validation.changer(cm(LUNDI, 10).id, { m: 'bca', c: 4, p: null, titre: 'Autre sujet' });
    await m.suivre();
    expect([m.vue(), m.validation.sansMatiere()]).toEqual([['11 Autre sujet w:2-3 page'], []]);
  });
});

describe('« Jusqu\'à quelle page ? »', () => {
  const confirmer = async (m: Monde, k: number, de: number, a: number) => { const l = ligne(m, k), c = m.tableau.chapitreDe(l)!, { suite } = m.tableau.proposer(c); const { pagesDe } = await import('../src/domain/pagesLigne'); const r = await m.tableau.confirmerPages(l.id, [de, a], pagesDe(suite, de, a)); await m.attendre(); return r; };
  it('au milieu d\'une partie : cartes de ces pages tout de suite, seulement elles ; le CM suivant repart de la page d\'après', async () => {
    const fichiers = [f('v1'), f('v2', 3, 'Lois fictives', 'Partie 2')], m = await ouvrir([cm(LUNDI, 10), cm(LUNDI + 1, 10, 'Lois fictives 2')], { fichiers });
    await m.suivre(LUNDI, 12);
    await confirmer(m, 0, 0, 2);
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-4 ok']);
    expect([...new Set(m.actives().map((c) => c.source.page))].sort()).toEqual([2, 3, 4]);
    await m.suivre(LUNDI + 1, 12);
    expect(m.vue()[1]).toBe('12 Lois fictives v1:5-7+v2:2-5 page'); // la fin de la partie 1 d'abord, puis la partie écrite dans le titre
  });
  it('plusieurs CM pas confirmés : dire la page du premier recale les suivants, en plus comme en moins', async () => {
    const m = await ouvrir([cm(LUNDI, 10), cm(LUNDI + 1, 10)], { fichiers: [f('v1'), f('v2', 3, 'Lois fictives', 'Partie 2')] });
    await m.suivre(LUNDI + 1, 13);
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-7 page', '12 Lois fictives v2:2-5 page']);
    await confirmer(m, 0, 0, 7); // les 6 pages de la partie 1 et 2 de la partie 2
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-7+v2:2-3 ok', '12 Lois fictives v2:4-5 page']);
    await m.tableau.corriger(ligne(m).id, { conf: 'page' });
    await confirmer(m, 0, 0, 3);
    expect(m.vue()).toEqual(['11 Lois fictives v1:2-5 ok', '12 Lois fictives v1:6-7+v2:2-5 page']);
    expect(m.actives().every((c) => m.tableau.ligneDe(c) === ligne(m).id || c.source.page > 5 || c.source.fichier === 'v2')).toBe(true);
  });
  it('sans réponse : cartes le soir, à la suite, une seule fois ; confirmer ensuite les mêmes pages ne redemande rien', async () => {
    const m = await ouvrir([cm(LUNDI, 10), cm(LUNDI, 14, 'Autre sujet')]);
    await m.suivre(LUNDI, 16);
    await m.suivre(LUNDI, 17.9);
    expect(m.appels).toHaveLength(0);
    await m.suivre(LUNDI, 18);
    const n = m.appels.length;
    expect([n, m.vue()]).toEqual([4, ['11 Lois fictives v1:2-7 soir', '11 Autre sujet w:2-3 soir']]);
    await m.suivre(LUNDI, 19);
    await confirmer(m, 0, 0, 5);
    expect([m.appels.length, m.vue()[0]]).toEqual([n, '11 Lois fictives v1:2-7 ok']);
  });
  it('réouverture un autre jour, le matin : le temps de répondre d\'abord ; le soir même, elles partent', async () => {
    const m = await ouvrir([cm(LUNDI, 10)]);
    await m.suivre(LUNDI + 3, 9);
    await m.suivre(LUNDI + 3, 17);
    expect(m.appels).toHaveLength(0);
    await m.suivre(LUNDI + 3, 18);
    expect(m.appels).toHaveLength(2);
  });
  it('morceau proposé : la partie écrite, sauf si la précédente est coupée au milieu', () => {
    const s = [0, 0, 0, 1, 1].map((morceau, i) => ({ fichier: 'x', md5: null, ed: '', page: i + 1, morceau, sig: null })), c = { parties: [{ n: 1 }, { n: 2 }] } as never;
    const p = (pris: number[], libres: { de: number; a: number }[], n: number | null) => morceauPropose(c, s, { pris: new Set(pris), libres }, n);
    expect(p([], [{ de: 0, a: 2 }, { de: 3, a: 4 }], 2)).toEqual({ de: 3, a: 4 });
    expect(p([0], [{ de: 1, a: 2 }, { de: 3, a: 4 }], 2)).toEqual({ de: 1, a: 4 });
    expect(p([0], [{ de: 1, a: 2 }, { de: 3, a: 4 }], null)).toEqual({ de: 1, a: 2 });
    expect(p([0, 1, 2, 3, 4], [], 2)).toBeNull();
  });
});
