// Étape 12 : le service du tableau de suivi, sur une vraie base (fake-indexeddb), avec les vrais chapitres, le vrai générateur (Gemini simulé) et la vraie
// révision. Textes fictifs.
import { describe, expect, it } from 'vitest';
import type { FichierSuivi } from '../src/domain/chapitres';
import type { Rang, Reponses } from '../src/domain/methodeJ';
import { jourRevision } from '../src/domain/revision';
import { CHANGE } from '../src/services/tableau';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const G: Record<string, string[]> = { v1: ['va', 'vb', 'vc', 'vd'], n1: ['va', 'vb', 'vc', 'vd'], n9: ['zz', 'va', 'vb', 'vc', 'vd'], w: ['wa', 'wb'] };
const f = (id: string, n: number, annee: 'courante' | 'precedente' = 'precedente', titre = 'Lois fictives'): FichierSuivi => fiche(id, annee, n, titre, { matiere: 'bca', partie: 'Partie 1', pages: G[id]! });
const AUJ = jourRevision(Date.parse('2027-01-12T18:00:00Z')); // mardi 12 janvier 2027
type S = Awaited<ReturnType<typeof site>>;
const ouvrir = (o: Partial<Parameters<typeof site>[0]> = {}): Promise<S> => site({ fichiers: [f('v1', 3)], graines: G, tableau: true, ...o });
const nouvelle = (s: S, id: string, j0: number, plage: readonly [number, number] | null, plus: { reponses?: Reponses } = {}) => s.tableau.ajouter({ id, m: 'bca', chapitre: s.chapitre('bca', 3)!, titre: '', j0, plage, dif: 'moyen', long: 'moyenne', ...plus });
const base = async (s: S) => ({ lignes: await s.base.lireTout('lignes'), jours: (await s.base.lireTout('jours')).sort((a, b) => String(a.id).localeCompare(String(b.id))) });
const ids = async (s: S): Promise<string[]> => (await base(s)).jours.map((j) => `${String(j.id)} ${String(j.etat)}`);
const jourApres = (s: S, n: number): void => { s.e.t += n * 86_400_000; };
const visibles = (s: S): number => s.actives().filter((c) => !s.tableau.endormie(c)).length;

describe('ajouter un cours', () => {
  it('ligne et demande de flashcards dans le même bloc ; seulement ses pages ; le CM suivant propose la suite', async () => {
    const s = await ouvrir();
    const c = s.chapitre('bca', 3)!;
    expect(s.tableau.proposer(c).situation.libres).toEqual([{ de: 0, a: 3 }]);
    const rev = (await s.base.lireMeta()).revisionLocale;
    const pr = nouvelle(s, 'l1', AUJ, [0, 1]);
    const l = await pr;
    expect(l).toMatchObject({ id: 'l1', m: 'bca', c: 3, titre: 'Lois fictives', j0: AUJ, ed: '2025-2026', attente: false, pages: [{ fichier: 'v1', de: 2, a: 3 }] });
    await s.attendre();
    expect((await s.base.lireMeta()).revisionLocale).toBeGreaterThan(rev);
    expect([...new Set(s.actives().map((x) => x.source.page))].sort()).toEqual([2, 3]);
    expect(s.tableau.proposer(c).situation.libres).toEqual([{ de: 2, a: 3 }]);
    expect(s.tableau.cartesDe(l!)).toHaveLength(4);
  });
  it('double appui, ou formulaire renvoyé après une réouverture : une seule ligne, une seule génération', async () => {
    const s = await ouvrir();
    await Promise.all([nouvelle(s, 'l1', AUJ, [0, 1]), nouvelle(s, 'l1', AUJ, [0, 1])]);
    await s.attendre();
    const t = await ouvrir({ idb: s.idb });
    await nouvelle(t, 'l1', AUJ, [0, 1]);
    await t.attendre();
    expect([(await base(t)).lignes.length, s.appels.length, t.appels.length]).toEqual([1, 2, 0]);
  });
  it('panne d\'écriture : ni ligne, ni génération, ni rien à l\'écran ; le même appui refait marche', async () => {
    let panne = true;
    const s = await ouvrir({ ecriture: () => { if (panne) throw new Error('panne'); } });
    await expect(nouvelle(s, 'l1', AUJ, [0, 1])).rejects.toThrow('panne');
    expect([s.tableau.toutes(), await base(s), s.appels]).toEqual([[], { lignes: [], jours: [] }, []]);
    panne = false;
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    expect([s.tableau.toutes().length, s.appels.length]).toEqual([1, 2]);
  });
  it('refusé : date future ou très ancienne, pages déjà données à un autre CM, ni chapitre ni titre', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await expect(nouvelle(s, 'l2', AUJ + 1, [2, 3])).rejects.toThrow('futur');
    await expect(nouvelle(s, 'l2', AUJ - 400, [2, 3])).rejects.toThrow('ancien');
    await expect(nouvelle(s, 'l2', AUJ, [1, 3])).rejects.toThrow('autre cours');
    await expect(s.tableau.ajouter({ id: 'l2', m: 'bca', chapitre: null, titre: ' ', j0: AUJ, plage: null, dif: 'moyen', long: 'moyenne' })).rejects.toThrow('titre');
    expect(s.tableau.toutes()).toHaveLength(1);
    expect(s.tableau.memeJour('bca', s.chapitre('bca', 3)!, '', AUJ).map((l) => l.id)).toEqual(['l1']); // « Même CM » ou « Nouveau CM »
    await s.attendre();
  });
  it('cours passé : « fait » et « pas fait » pour chaque J ; cartes déjà révisées depuis le CM : J0 proposé « fait »', async () => {
    const s = await ouvrir();
    await s.generateur.demander('bca', 3);
    await s.attendre();
    const c = s.chapitre('bca', 3)!;
    expect(s.tableau.dejaRevise(c, [0, 1], AUJ - 8)).toBe(false);
    const carte = s.actives().find((x) => x.source.page === 2)!;
    await s.base.ecrire([{ store: 'niveaux-cartes', put: { id: carte.id, h: [[AUJ - 7, 3, 3]] } }]);
    await s.relire();
    expect([s.tableau.dejaRevise(c, [0, 1], AUJ - 8), s.tableau.dejaRevise(c, [2, 3], AUJ - 8), s.tableau.dejaRevise(c, [0, 1], AUJ - 6)]).toEqual([true, false, false]);
    await nouvelle(s, 'l1', AUJ - 8, [0, 1], { reponses: { 0: 67, 1: 67, 3: null, 7: null } });
    expect(await ids(s)).toEqual(['l1:0 fait', 'l1:1 fait']);
    expect((await base(s)).jours[1]!.f).toEqual([1, 4]);
    const v = s.tableau.vue(s.tableau.ligne('l1')!);
    expect(v.etat.seance).toMatchObject({ r: 7, regroupes: [3] });
  });
  it('sans fiche : ligne en attente, J normaux ; la fiche arrive, ses pages sont proposées et rien n\'est écrit', async () => {
    const s = await ouvrir({ fichiers: [] });
    await s.tableau.ajouter({ id: 'l1', m: 'bca', chapitre: null, titre: 'Lois fictives', j0: AUJ, plage: null, dif: 'moyen', long: 'moyenne' });
    expect(s.tableau.ligne('l1')).toMatchObject({ c: null, attente: true, pages: [] });
    await s.tableau.fait('l1', 0, 67);
    await s.arrivee(f('v1', 3));
    await s.tableau.corriger('l1', { chapitre: s.chapitre('bca', 3)!, plage: [0, 1] });
    await s.attendre();
    expect([s.tableau.ligne('l1')!.attente, s.tableau.cartesDe(s.tableau.ligne('l1')!).length, await ids(s)]).toEqual([false, 4, ['l1:0 fait']]);
  });
});

describe('fait, annuler, corriger', () => {
  it('double appui, ou écran d\'un autre jour : un seul J noté', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await Promise.all([s.tableau.fait('l1', 0, 67), s.tableau.fait('l1', 0, 67)]);
    expect(await s.tableau.fait('l1', 0, 33)).toBeNull();
    expect((await base(s)).jours).toMatchObject([{ id: 'l1:0', d: AUJ, s: 67, f: [0, 4] }]);
    jourApres(s, 1);
    expect(await s.tableau.fait('l1', 0, 33)).toBeNull(); // il en est au J1
    await s.tableau.fait('l1', 1, 33);
    expect(await ids(s)).toEqual(['l1:0 fait', 'l1:1 fait']);
  });
  it('J raté regroupé, renfort laissé, puis tout annulé en une fois', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await s.tableau.fait('l1', 0, 67);
    jourApres(s, 3); // vendredi 15 : J1 raté, J3 du jour
    const avant = await base(s);
    await s.tableau.fait('l1', 3, 67);
    expect(await ids(s)).toEqual(['l1:0 fait', 'l1:3 fait', 'l1:1 regroupe', 'l1:R3 prevu'].sort());
    expect(s.tableau.vue(s.tableau.ligne('l1')!).etat.renfort).toMatchObject({ r: 3, date: AUJ + 5 }); // dimanche 17
    expect(await s.tableau.annuler('l1', 'l1:0')).toBeNull(); // ce n'est plus le dernier
    expect(await s.tableau.annuler('l1', 'l1:3')).toBe(true);
    expect(await base(s)).toEqual(avant);
    await s.tableau.fait('l1', 3, 33);
    jourApres(s, 2);
    await s.tableau.renfortFait('l1', 3);
    expect((await base(s)).jours.find((j) => j.id === 'l1:R3')).toMatchObject({ etat: 'fait', d: AUJ + 5 });
    expect(await s.tableau.renfortFait('l1', 3)).toBeNull();
    expect(await s.tableau.annuler('l1', s.tableau.dernierTravail('l1')!.id)).toBe(true);
    expect(s.tableau.vue(s.tableau.ligne('l1')!).etat.renfort).toMatchObject({ r: 3 });
  });
  it('date du CM corrigée : les J faits restent, les dates suivent', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await s.tableau.fait('l1', 0, 67);
    await s.tableau.corriger('l1', { j0: AUJ - 1, dif: 'difficile' });
    expect(s.tableau.vue(s.tableau.ligne('l1')!).etat.cases.find((c) => c.r === 3)!.date).toBe(AUJ + 2);
    expect((await base(s)).jours).toMatchObject([{ id: 'l1:0', d: AUJ, s: 67 }]);
    await s.tableau.corrigerRessenti('l1', 0, 100);
    expect((await base(s)).jours).toMatchObject([{ s: 100, f: [0, 4] }]);
  });
  it('changé sur un autre appareil : rien n\'est écrasé, l\'écran relit, et le J n\'est jamais compté deux fois', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    const b = await ouvrir({ idb: s.idb });
    await s.tableau.fait('l1', 0, 67);
    await expect(b.tableau.fait('l1', 0, 0)).rejects.toThrow(CHANGE);
    expect(b.tableau.joursDe('l1')).toMatchObject([{ s: 67 }]);
    await s.tableau.corriger('l1', { long: 'longue' });
    await expect(b.tableau.corriger('l1', { long: 'courte' })).rejects.toThrow(CHANGE);
    expect((await base(b)).lignes).toMatchObject([{ long: 'longue' }]);
  });
  it.each([0, 1, 3] as Rang[])('panne d\'écriture pendant « fait » (J%i) : tout ou rien', async (r) => {
    let panne = false;
    const s = await ouvrir({ ecriture: () => { if (panne) throw new Error('panne'); } });
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    if (r) await s.tableau.fait('l1', 0, 67);
    jourApres(s, r);
    const avant = [await base(s), s.tableau.joursDe('l1')];
    panne = true;
    await expect(s.tableau.fait('l1', r, 67)).rejects.toThrow('panne');
    expect([await base(s), s.tableau.joursDe('l1')]).toEqual(avant);
    panne = false;
    expect(await s.tableau.fait('l1', r, 67)).not.toBeNull();
  });
});

describe('cartes de la ligne', () => {
  it('supprimée : ses cartes dorment (nulle part à l\'écran, jamais effacées), celles de l\'autre CM restent ; restaurée : tout revient', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await nouvelle(s, 'l2', AUJ, [2, 3]);
    await s.attendre();
    await s.tableau.fait('l1', 0, 67);
    const avant = await base(s);
    expect(await s.tableau.supprimer('l1')).toBe(true);
    expect([visibles(s), s.actives().length, s.revision.matiere('bca', AUJ).aPart]).toEqual([4, 8, 4]);
    const t = await ouvrir({ idb: s.idb }); // réouverture : pareil
    expect([visibles(t), t.tableau.toutes().map((l) => l.id)]).toEqual([4, ['l2']]);
    await t.tableau.restaurer((await t.tableau.supprimees())[0]!.id);
    expect([visibles(t), await base(t), await t.tableau.supprimees()]).toEqual([8, avant, []]);
  });
  it('supprimée puis rajoutée : les cartes se réveillent, sans aucun appel', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await s.tableau.supprimer('l1');
    expect(visibles(s)).toBe(0);
    await nouvelle(s, 'l9', AUJ, [0, 1]);
    await s.attendre();
    expect([visibles(s), s.appels.length, s.tableau.cartesDe(s.tableau.ligne('l9')!).length]).toEqual([4, 2, 4]);
  });
  it('deux CM dans la même partie : le J0 du premier ne met pas les cartes du second dans le paquet du jour', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await nouvelle(s, 'l2', AUJ, [2, 3]);
    await s.attendre();
    expect(s.revision.matiere('bca', AUJ).nouvelles).toEqual([]);
    await s.tableau.fait('l1', 0, 67);
    expect(s.revision.matiere('bca', AUJ).nouvelles.map((c) => c.source.page).sort()).toEqual([2, 2, 3, 3]);
  });
});

describe('la fiche 2026-2027 arrive après le CM', () => {
  it.each([['même découpage', 'n1', [2, 3]], ['une page de plus au début', 'n9', [3, 4]]] as const)('%s : ligne, J et cartes suivent, rien n\'est écrit, aucun appel ; annulé : tout revient', async (_t, id, [de, a]) => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await s.tableau.fait('l1', 0, 67);
    const [avant, appels] = [await base(s), s.appels.length];
    await s.arrivee(f(id, 3, 'courante'));
    await s.generateur.reprendre();
    await s.attendre();
    const l = s.tableau.ligne('l1')!;
    expect(s.tableau.pages(l)).toMatchObject({ etat: 'ok', pages: [{ fichier: id, de, a }] });
    expect([s.tableau.cartesDe(l).length, await base(s), s.appels.length]).toEqual([4, avant, appels]);
    await s.tableau.supprimer('l1'); // supprimée après l'arrivée : ses cartes dorment quand même
    expect(visibles(s)).toBe(0);
  });
  it('avant le J0, sous un autre numéro : la ligne retrouve son cours par son contenu', async () => {
    const s = await ouvrir({ fichiers: [f('v1', 3)] });
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await s.arrivee(f('n1', 4, 'courante'));
    const l = s.tableau.ligne('l1')!;
    expect([s.tableau.chapitreDe(l)?.titre, s.tableau.pages(l)]).toMatchObject(['Lois fictives', { etat: 'ok', pages: [{ fichier: 'n1', de: 2, a: 3 }] }]);
    expect(s.tableau.cartesDe(l)).toHaveLength(4);
  });
});

describe('liste du jour', () => {
  it('les cartes à revoir d\'un J du jour ne sont pas comptées deux fois ; autre date : lecture seule', async () => {
    const s = await ouvrir();
    await nouvelle(s, 'l1', AUJ, [0, 1]);
    await s.attendre();
    await s.tableau.fait('l1', 0, 67);
    const [avant, rev] = [await base(s), (await s.base.lireMeta()).revisionLocale];
    const demain = s.tableau.liste(AUJ + 1);
    expect(demain.aujourdhui.map((e) => [e.ligne.id, e.r, e.duree])).toEqual([['l1', 1, 30]]);
    expect(s.tableau.liste(AUJ).aujourdhui).toEqual([]);
    expect([await base(s), (await s.base.lireMeta()).revisionLocale]).toEqual([avant, rev]);
  });
});
