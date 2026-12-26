// Étape 10 : le service de révision sur une vraie base (fake-indexeddb), relue à zéro comme après une fermeture de l'app. Cartes fictives.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Carte } from '../src/domain/flashcards';
import { intervallesParDefaut, isoDe, jourDe, retour, type Maitrise, type Plage } from '../src/domain/revision';
import { ECLAIR_MS, type Cible } from '../src/domain/seance';
import { BaseLocale, type Op } from '../src/services/base';
import { CHANGE_AILLEURS, Revision, type DepsRevision } from '../src/services/revision';
import { carteDe } from './aides/cartes';

const CHAPITRE: Cible = { g: 'chapitre', m: 'bca', c: 1, p: null };
const MATIERE: Cible = { g: 'matiere', m: 'bca', c: null, p: null };
const T = Date.parse('2027-01-12T18:00:00Z');
const MIN = 60_000, H = 60 * MIN, JOUR = 24 * H;

async function monde(cartes: Carte[] = [1, 2, 3, 4, 5].map((n) => carteDe(`c${n}`))) {
  const idb = new IDBFactory();
  const e = { t: T, ids: 0, vacances: [] as Plage[], intervalles: intervallesParDefaut(), eclair: true, detail: 3, dort: [] as number[], reunis: false, panne: null as null | ((ops: Op[]) => Promise<void> | void), lectureSeule: false };
  const m = {
    e, idb, base: new BaseLocale('b', idb), cartes: new Map(cartes.map((c) => [c.id, c])), r: null as unknown as Revision,
    // Carte supprimée ou restaurée comme dans le site : la base d'abord, puis la mémoire.
    supprimer: async (id: string) => { await m.base.ecrire([{ vers: 'corbeille', magasin: 'flashcards', id, date: e.t }]); m.cartes.delete(id); },
    restaurer: async (id: string) => { await m.base.restaurerDeCorbeille(`flashcards:${id}`); m.cartes.set(id, (await m.base.lire('flashcards', id)) as unknown as Carte); },
    // App fermée puis rouverte : seule la base reste.
    rouvrir: async () => { m.base = new BaseLocale('b', idb); m.r = neuf(); await m.r.recharger(); },
    lignes: async () => ({ niveaux: await m.base.lireTout('niveaux-cartes'), seances: await m.base.lireTout('seances') }),
    repondre: (n: Maitrise, ms = 1000) => { const s = m.courante(); return m.r.repondre(s.id, m.carte()!, n, ms); },
    refaire: (ms = 0) => { const s = m.courante(); return m.r.refaire(s.id, s.tour, ms); }, // « Refaire les … cartes »
    courante: () => { const x = m.r.enCours(cible) ?? null; if (!x) throw new Error('pas de séance'); return x.seance; },
    carte: () => m.r.enCours(cible)?.reste[0],
    retour: (id: string) => { const h = m.r.historique(id); const j = retour(h, e.vacances); return j === null ? null : isoDe(j); },
    commencer: async (c: Cible = CHAPITRE) => { cible = c; return m.r.commencer(c); },
  };
  let cible = CHAPITRE;
  const neuf = (): Revision => {
    const deps: DepsRevision = {
      lire: (x) => m.base.lireTout(x), ecrire: async (ops) => { await e.panne?.(ops); await m.base.ecrire(ops); }, cartes: () => m.cartes, visible: (c) => c.etat === 'active' && c.detail <= e.detail && !e.dort.includes(c.chapitre), dort: (_m, n) => e.dort.includes(n),
      numero: (_m, c) => (e.reunis && c === 202601 ? 1 : c), paquets: () => ['formules', 'cours'], intervalles: () => e.intervalles, vacances: () => e.vacances, eclair: () => e.eclair, peutEcrire: () => !e.lectureSeule, horloge: () => e.t, nouvelId: () => `s${++e.ids}`, notifier: () => undefined,
    };
    return new Revision(deps);
  };
  await m.base.ecrire(cartes.map((c) => ({ store: 'flashcards', put: c as unknown as Record<string, unknown> })));
  m.r = neuf();
  await m.r.recharger();
  return m;
}

describe('cartes à revoir aujourd\'hui, pour la page du chapitre', () => {
  it('par chapitre et par partie : jamais vue ou pas encore due, pas comptée ; masquée par le niveau affiché ou en sommeil, non plus ; rien n\'est écrit', async () => {
    const m = await monde([carteDe('c1'), carteDe('c2', { detail: 2 }), carteDe('c3', { partie: 2 }), carteDe('c4', { partie: 2 }), carteDe('d1', { chapitre: 2 })]);
    const compte = (): number[] => [m.r.duesChapitre('bca', 1), m.r.duesChapitre('bca', 1, 1), m.r.duesChapitre('bca', 1, 2), m.r.duesChapitre('bca', 2), m.r.duesChapitre('bca', 9)];
    expect(compte()).toEqual([0, 0, 0, 0, 0]);
    await m.commencer();
    await m.repondre(1);
    await m.repondre(1);
    await m.repondre(1); // c1, c2 et c3 reviennent demain, c4 n'est jamais vue
    expect(compte()).toEqual([0, 0, 0, 0, 0]);
    m.e.t += JOUR;
    const avant = await m.lignes();
    expect(compte()).toEqual([3, 2, 1, 0, 0]);
    m.e.detail = 1;
    expect(compte()).toEqual([2, 1, 1, 0, 0]);
    m.e.dort = [1];
    expect(compte()).toEqual([0, 0, 0, 0, 0]);
    expect(await m.lignes()).toEqual(avant);
  });
  it('cartes jamais vues, par chapitre et par partie : au niveau affiché, éveillées ; une carte notée n\'est plus nouvelle ; rien n\'est écrit', async () => {
    const m = await monde([carteDe('c1'), carteDe('c2', { detail: 2 }), carteDe('c3', { partie: 2 }), carteDe('c4', { partie: 2 }), carteDe('d1', { chapitre: 2 })]);
    const compte = (): number[] => [m.r.nouvellesChapitre('bca', 1), m.r.nouvellesChapitre('bca', 1, 1), m.r.nouvellesChapitre('bca', 1, 2), m.r.nouvellesChapitre('bca', 2), m.r.nouvellesChapitre('bca', 9)];
    expect(compte()).toEqual([4, 2, 2, 1, 0]);
    await m.commencer();
    await m.repondre(1); // c1
    const avant = await m.lignes();
    expect(compte()).toEqual([3, 1, 2, 1, 0]);
    m.e.t += JOUR;
    expect(compte()).toEqual([3, 1, 2, 1, 0]); // à revoir n'est pas nouvelle
    m.e.detail = 1;
    expect(compte()).toEqual([2, 0, 2, 1, 0]);
    m.e.dort = [1];
    expect(compte()[0]).toBe(0);
    expect(await m.lignes()).toEqual(avant);
  });
});
describe('une réponse', () => {
  it('critère de l\'étape : notée 1, la carte revient le lendemain ; notée 4, dans 7 jours', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(1);
    await m.repondre(4);
    expect([m.retour('c1'), m.retour('c2'), m.retour('c3')]).toEqual(['2027-01-13', '2027-01-19', null]);
  });
  it('niveau, place et annulation sont écrits en UN bloc ; app fermée : je reprends sur la même carte, à la même place', async () => {
    const m = await monde();
    await m.commencer();
    const blocs: Op[][] = [];
    m.e.panne = (ops) => void blocs.push(ops);
    await m.repondre(3);
    expect(blocs).toHaveLength(1);
    expect(blocs[0]!.flatMap((o) => ('put' in o ? [o.store] : []))).toEqual(['niveaux-cartes', 'seances', 'seances']);
    await m.repondre(1);
    await m.rouvrir();
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c3', 'c4', 'c5'], revoir: ['c2'], place: { faits: 2, total: 5, numero: 3, aRevoir: 1 }, seance: { ms: 2000 } });
    expect(m.retour('c1')).toBe('2027-01-16');
  });
  it('écriture refusée (iPad plein, base fermée) : ni niveau ni avancée, en mémoire comme dans la base ; je peux recommencer', async () => {
    const m = await monde();
    await m.commencer();
    const avant = await m.lignes();
    m.e.panne = () => { throw new Error('plein'); };
    await expect(m.repondre(4)).rejects.toThrow('plein');
    expect(await m.lignes()).toEqual(avant);
    expect(m.carte()).toBe('c1');
    expect(m.r.annulable()).toBeNull();
    m.e.panne = null;
    await m.repondre(4);
    expect(m.carte()).toBe('c2');
  });
  it('double appui : le second est ignoré, pendant l\'écriture comme après', async () => {
    const m = await monde();
    const s = (await m.commencer())!;
    const [a, b] = await Promise.all([m.r.repondre(s.id, 'c1', 4, 0), m.r.repondre(s.id, 'c1', 1, 0)]);
    expect([a !== null, b]).toEqual([true, null]);
    expect(await m.r.repondre(s.id, 'c1', 1, 0)).toBeNull(); // écran pas encore redessiné
    expect(m.r.historique('c1')).toEqual([[jourDe('2027-01-12'), 4, 7]]);
    expect(m.carte()).toBe('c2');
  });
  it('décision 3 : revue le même jour dans une autre séance, la moins bonne note compte', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(2);
    await m.commencer({ ...CHAPITRE, p: 1 });
    expect(m.r.historique('c2')).toEqual([]);
    while (m.carte() !== 'c1') await m.repondre(3);
    await m.repondre(4);
    expect(m.retour('c1')).toBe('2027-01-14');
    expect(m.r.historique('c1')).toHaveLength(1);
  });
  it('décision 2 : chapitre refait trois jours de suite, tout « Tout à fait maîtrisé » : 7 jours à chaque fois', async () => {
    const m = await monde();
    for (const [i, attendu] of ['2027-01-19', '2027-01-20', '2027-01-21'].entries()) {
      m.e.t = T + i * JOUR;
      await m.commencer();
      for (let k = 0; k < 5; k++) await m.repondre(4);
      expect(m.r.enCours(CHAPITRE)).toBeNull(); // terminée
      expect(m.retour('c3')).toBe(attendu);
    }
  });
  it('chapitre refait en avance : les cartes réussies gardent leur date, les ratées reviennent vite ; annuler remet la date d\'avant', async () => {
    const m = await monde();
    await m.base.ecrire([1, 2, 3, 4, 5].map((n) => ({ store: 'niveaux-cartes', put: { id: `c${n}`, h: [[jourDe('2027-01-10')!, 4, 30]] } })));
    await m.rouvrir();
    await m.commencer();
    for (const n of [4, 3, 2, 4] as Maitrise[]) await m.repondre(n);
    expect(['c1', 'c2', 'c3', 'c4', 'c5'].map(m.retour)).toEqual(['2027-02-09', '2027-02-09', '2027-01-14', '2027-02-09', '2027-02-09']);
    await m.r.annuler();
    expect(m.r.historique('c4')).toEqual([[jourDe('2027-01-10')!, 4, 30]]);
    await m.rouvrir();
    expect(['c1', 'c2', 'c3', 'c4'].map(m.retour)).toEqual(['2027-02-09', '2027-02-09', '2027-01-14', '2027-02-09']);
  });
  it('intervalle modifié dans les réglages : les réponses déjà données ne bougent pas', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(4);
    m.e.intervalles = { ...m.e.intervalles, jours: { 1: 1, 2: 2, 3: 4, 4: 12 } };
    await m.repondre(4);
    expect([m.retour('c1'), m.retour('c2')]).toEqual(['2027-01-19', '2027-01-24']);
  });
  it('réviser n\'écrit jamais dans les cartes : le gros fichier « contenu » n\'est pas renvoyé à chaque réponse', async () => {
    const m = await monde();
    const avant = (await m.base.lireMeta()).versionContenu;
    await m.commencer();
    await m.repondre(4);
    await m.r.annuler();
    await m.r.terminer(m.courante().id);
    expect((await m.base.lireMeta()).versionContenu).toBe(avant);
  });
  it('second onglet (lecture seule) : rien n\'est écrit', async () => {
    const m = await monde();
    m.e.lectureSeule = true;
    expect(await m.commencer()).toBeNull();
    expect(await m.lignes()).toEqual({ niveaux: [], seances: [] });
  });
});

describe('annuler la dernière réponse', () => {
  it('remet ensemble le niveau, la date et la place, même après une réouverture ; une seule fois', async () => {
    const m = await monde();
    m.e.t = T - 7 * JOUR;
    await m.commencer();
    for (let k = 0; k < 5; k++) await m.repondre(4);
    m.e.t = T;
    await m.commencer();
    await m.repondre(4);
    const avant = await m.lignes();
    await m.repondre(1, 3000); // erreur de doigt sur c2
    expect(m.retour('c2')).toBe('2027-01-13');
    await m.rouvrir();
    expect(m.r.annulable()).toMatchObject({ carte: 'c2', niveau: 1 });
    await m.r.annuler();
    const apres = await m.lignes();
    expect(apres.niveaux).toEqual(avant.niveaux);
    expect(m.retour('c2')).toBe('2027-01-12');
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c2', 'c3', 'c4', 'c5'], place: { faits: 1, numero: 2, total: 5, aRevoir: 0 }, seance: { ms: 4000 } }); // le temps passé reste compté
    expect(m.r.annulable()).toBeNull();
    expect(await m.r.annuler()).toBeNull();
    await m.rouvrir();
    expect(m.carte()).toBe('c2');
  });
  it('carte jamais vue avant : elle redevient neuve, sans trace', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(2);
    await m.r.annuler();
    expect((await m.lignes()).niveaux).toEqual([]);
    expect(m.r.revisee('c1')).toBe(false);
  });
  it('dernière carte de la séance : l\'annuler rouvre la séance, même après une réouverture', async () => {
    const m = await monde([carteDe('c1')]);
    const s = (await m.commencer())!;
    await m.repondre(4);
    expect(m.r.seance(s.id)!.fin).not.toBeNull();
    await m.rouvrir();
    await m.r.annuler();
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c1'], place: { faits: 0, total: 1 } });
  });
  it('carte supprimée depuis : l\'annulation n\'est plus proposée ; restaurée, elle l\'est de nouveau', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(4);
    await m.supprimer('c1');
    expect(m.r.annulable()).toBeNull();
    expect(await m.r.annuler()).toBeNull();
    await m.restaurer('c1');
    expect(m.r.annulable()).not.toBeNull();
  });
  it('la même carte notée 1 puis revue : annuler remet la première note et sa place « à revoir »', async () => {
    const m = await monde([carteDe('c1'), carteDe('c2')]);
    await m.commencer();
    await m.repondre(1); // c1 revient au tour 2
    await m.repondre(4);
    await m.refaire();
    await m.repondre(3); // c1, fin
    expect(m.r.enCours(CHAPITRE)).toBeNull();
    await m.r.annuler();
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c1'], revoir: [], place: { tour: 2, faits: 0, total: 1, aRevoir: 0 } });
    expect(m.r.historique('c1')).toEqual([[jourDe('2027-01-12'), 1, 1]]);
  });
});

describe('cartes supprimées, restaurées, modifiées pendant la séance', () => {
  it('supprimée : elle en sort, avec sa place ; restaurée, elle retrouve son niveau', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(4);
    await m.supprimer('c2');
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c3', 'c4', 'c5'], place: { total: 4, numero: 2 } });
    await m.supprimer('c1');
    expect(m.r.historique('c1')).toHaveLength(1);
    await m.restaurer('c1');
    await m.rouvrir();
    expect(m.retour('c1')).toBe('2027-01-19');
  });
  it('modifiée : même identifiant, donc même niveau et même place', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(3);
    m.cartes.set('c1', { ...m.cartes.get('c1')!, verso: 'corrigé', modifiee: 5 });
    m.cartes.set('c2', { ...m.cartes.get('c2')!, verso: 'corrigé', modifiee: 5 });
    expect(m.retour('c1')).toBe('2027-01-16');
    expect(m.carte()).toBe('c2');
  });
  it('toutes les cartes parties (« Refaire ») : la séance ne se reprend plus, et la suivante part des nouvelles', async () => {
    const m = await monde();
    const s = (await m.commencer())!;
    await m.repondre(4);
    for (const id of [...m.cartes.keys()]) await m.supprimer(id);
    m.cartes.set('n1', carteDe('n1'));
    expect(m.r.enCours(CHAPITRE)).toBeNull();
    await m.commencer();
    expect(m.carte()).toBe('n1');
    expect(m.r.seance(s.id)).toMatchObject({ faits: 1, file: [] });
    expect(m.r.seance(s.id)!.fin).not.toBeNull();
    expect([...(await m.lignes()).seances].filter((x) => x.fin === null)).toHaveLength(1);
  });
});

// Décision du 23/12/2026 : je ne m'arrête que lorsque toutes les cartes sont réussies.
describe('les tours', () => {
  const vue = (m: Awaited<ReturnType<typeof monde>>, c: Cible = CHAPITRE) => { const x = m.r.enCours(c); return x && [x.place.tour, x.reste, x.revoir]; };
  // Fin du tour 1 : c2 « Pas du tout », c4 « Partiellement », les autres réussies.
  async function finDuTour1(cible: Cible = CHAPITRE) {
    const m = await monde();
    await m.commencer(cible);
    for (const n of [4, 1, 3, 2, 4] as const) await m.repondre(n);
    return m;
  }
  it('app fermée au milieu d\'un tour, puis sur l\'écran de fin de tour : je reprends au même endroit', async () => {
    const m = await monde();
    await m.commencer();
    for (const n of [4, 1, 3] as const) await m.repondre(n);
    await m.rouvrir();
    expect(vue(m)).toEqual([1, ['c4', 'c5'], ['c2']]);
    await m.repondre(2);
    await m.repondre(4);
    await m.rouvrir();
    expect(vue(m)).toEqual([1, [], ['c2', 'c4']]);
    expect(m.r.enCours(CHAPITRE)!.place).toMatchObject({ reussies: 3, aRevoir: 2 });
    expect(m.r.aReprendre().map((x) => x.seance.id)).toEqual(['s1']);
    m.e.t += 3 * JOUR; // même trois jours plus tard
    await m.rouvrir();
    expect(vue(m)).toEqual([1, [], ['c2', 'c4']]);
    await m.refaire(700);
    await m.rouvrir();
    expect(vue(m)).toEqual([2, ['c2', 'c4'], []]);
    await m.repondre(3);
    await m.rouvrir();
    expect(vue(m)).toEqual([2, ['c4'], []]);
    expect(m.r.enCours(CHAPITRE)!.place).toMatchObject({ tour: 2, numero: 2, total: 2 });
    await m.repondre(4);
    expect(m.r.enCours(CHAPITRE)).toBeNull();
    expect(m.r.seance('s1')).toMatchObject({ tour: 2, faits: 5, niv: [1, 1, 1, 2], ms: 7700 });
    expect(m.r.seance('s1')!.fin).not.toBeNull();
  });
  it('les dates ne changent pas : la moins bonne note du jour compte, quel que soit le tour', async () => {
    const m = await finDuTour1();
    await m.refaire();
    await m.repondre(1); // c2, encore ratée
    await m.repondre(4); // c4 : « Partiellement » puis réussie
    expect(m.retour('c4')).toBe('2027-01-14');
    await m.refaire();
    expect(vue(m)).toEqual([3, ['c2'], []]);
    await m.repondre(4); // réussie au tour 3
    expect(m.retour('c2')).toBe('2027-01-13');
    expect(m.r.historique('c2')).toEqual([[jourDe('2027-01-12'), 1, 1]]);
    expect(m.r.matiere('bca', jourDe('2027-01-13')!).dues.map((c) => c.id)).toEqual(['c2']);
  });
  it('annuler à la fin d\'un tour, puis sur la première carte du suivant : niveau, date, tour et place reviennent, même après une réouverture', async () => {
    const m = await finDuTour1();
    await m.rouvrir();
    await m.r.annuler();
    expect(vue(m)).toEqual([1, ['c5'], ['c2', 'c4']]);
    expect(m.r.historique('c5')).toEqual([]);
    await m.repondre(2); // finalement ratée
    expect(vue(m)).toEqual([1, [], ['c2', 'c4', 'c5']]);
    await m.refaire();
    expect(vue(m)).toEqual([2, ['c2', 'c4', 'c5'], []]);
    await m.rouvrir();
    expect(m.r.annulable()).toMatchObject({ carte: 'c5', niveau: 2 });
    await m.r.annuler();
    expect(vue(m)).toEqual([1, ['c5'], ['c2', 'c4']]);
    expect(m.r.historique('c5')).toEqual([]);
    expect(m.r.enCours(CHAPITRE)!.place).toMatchObject({ tour: 1, numero: 5, total: 5 });
    expect(m.courante().niv).toEqual([1, 1, 1, 1]);
    expect(m.r.annulable()).toBeNull();
  });
  it('« Refaire les cartes » touché deux fois : un seul tour commence ; refusé au milieu d\'un tour ou pour un tour déjà passé', async () => {
    const m = await finDuTour1();
    const s = m.courante();
    const [a, b] = await Promise.all([m.r.refaire(s.id, 1), m.r.refaire(s.id, 1)]);
    expect([a?.tour, b]).toEqual([2, null]);
    expect(await m.r.refaire(s.id, 1)).toBeNull();
    expect(await m.r.refaire(s.id, 2)).toBeNull(); // il reste des cartes dans le tour 2
    expect(vue(m)).toEqual([2, ['c2', 'c4'], []]);
  });
  it('« Refaire les cartes » refusé par la base (iPad plein) : l\'écran de fin de tour reste, et je peux recommencer', async () => {
    const m = await finDuTour1();
    m.e.panne = () => { throw new Error('plein'); };
    await expect(m.refaire()).rejects.toThrow('plein');
    expect(vue(m)).toEqual([1, [], ['c2', 'c4']]);
    m.e.panne = null;
    await m.refaire();
    expect(vue(m)).toEqual([2, ['c2', 'c4'], []]);
  });
  it('entre deux tours : carte supprimée ou refaite, elle sort ; modifiée ou restaurée, elle reste', async () => {
    const m = await finDuTour1();
    await m.supprimer('c2');
    m.cartes.set('c4', { ...m.cartes.get('c4')!, verso: 'corrigé', modifiee: 5 });
    expect(vue(m)).toEqual([1, [], ['c4']]);
    expect(m.r.enCours(CHAPITRE)!.place).toMatchObject({ reussies: 3, aRevoir: 1 });
    await m.restaurer('c2');
    expect(vue(m)).toEqual([1, [], ['c2', 'c4']]);
    await m.supprimer('c2');
    m.cartes.set('n2', carteDe('n2')); // la nouvelle version de c2, écrite par « Refaire les flashcards »
    await m.refaire();
    expect(vue(m)).toEqual([2, ['c4'], []]);
    await m.repondre(4);
    expect(m.r.enCours(CHAPITRE)).toBeNull();
  });
  it('toutes les cartes à refaire supprimées sur l\'écran de fin de tour : la séance ne se reprend plus', async () => {
    const m = await finDuTour1();
    await m.supprimer('c2');
    await m.supprimer('c4');
    expect(m.r.enCours(CHAPITRE)).toBeNull();
    expect(m.r.aReprendre()).toEqual([]);
    expect(await m.r.refaire('s1', 1)).toBeNull();
    await m.commencer();
    expect((await m.lignes()).seances.filter((x) => x.fin === null).map((x) => x.id)).toEqual(['s2']);
    expect(m.r.seance('s1')).toMatchObject({ faits: 5, tour: 1, revoir: [] });
  });
  it('« Terminer » au milieu du tour 2, ou sur l\'écran de fin de tour : les notes déjà données sont gardées', async () => {
    const m = await finDuTour1();
    await m.refaire();
    await m.repondre(4);
    const avant = (await m.lignes()).niveaux;
    await m.r.terminer('s1', 300);
    await m.rouvrir();
    expect((await m.lignes()).niveaux).toEqual(avant);
    expect(m.r.seance('s1')).toMatchObject({ faits: 5, niv: [1, 1, 1, 2], tour: 2, vus: 1, ms: 6300, file: [], revoir: [] });
    expect(m.r.enCours(CHAPITRE)).toBeNull();
    const m2 = await finDuTour1();
    await m2.r.terminer('s1');
    expect(m2.r.seance('s1')).toMatchObject({ faits: 5, tour: 1, vus: 5 });
    expect(m2.retour('c2')).toBe('2027-01-13');
  });
  it('paquet par matière et partie : même règle ; un paquet laissé à la fin d\'un tour ne se reprend que le même jour', async () => {
    const partie: Cible = { ...CHAPITRE, p: 1 };
    const mp = await finDuTour1(partie);
    await mp.refaire();
    expect(vue(mp, partie)).toEqual([2, ['c2', 'c4'], []]);
    const m = await monde();
    await m.base.ecrire(['c1', 'c2', 'c3'].map((id) => ({ store: 'niveaux-cartes', put: { id, h: [[jourDe('2027-01-08'), 3, 4]] } })));
    await m.rouvrir();
    await m.commencer(MATIERE);
    expect(vue(m, MATIERE)![1]).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
    for (const n of [1, 4, 2, 4, 4] as const) await m.repondre(n);
    expect(vue(m, MATIERE)).toEqual([1, [], ['c1', 'c3']]);
    await m.refaire();
    await m.rouvrir();
    expect(vue(m, MATIERE)).toEqual([2, ['c1', 'c3'], []]); // vues aujourd'hui, elles restent pourtant dans ce tour
    await m.repondre(1);
    await m.repondre(4);
    expect(vue(m, MATIERE)).toEqual([2, [], ['c1']]);
    m.e.t += JOUR;
    expect(m.r.enCours(MATIERE)).toBeNull();
  });
  it('second onglet (lecture seule) : le tour suivant ne commence pas', async () => {
    const m = await finDuTour1();
    m.e.lectureSeule = true;
    expect(await m.refaire()).toBeNull();
    expect(vue(m)).toEqual([1, [], ['c2', 'c4']]);
  });
});

// Séance ouverte avec la version publiée le 23/12/2026 (809c3c9), lignes telles qu'elle les écrivait.
describe('mise à jour pendant une séance', () => {
  const J = jourDe('2027-01-12')!;
  const ligne = { id: 'v1', g: 'chapitre', m: 'bca', c: 1, p: null, jour: J, debut: T - 10 * MIN, dernier: T - MIN, ms: 3000, fin: null };
  async function avecAncienne() {
    const m = await monde();
    const avant = { ...ligne, file: ['c3', 'c4', 'c1', 'c5'], revoir: ['c1'], faits: 2, niv: [1, 1, 0, 0] };
    const s = { ...ligne, file: ['c4', 'c1', 'c5'], revoir: ['c1'], faits: 3, niv: [1, 1, 1, 0] };
    await m.base.ecrire([
      ...([['c1', 1, 1], ['c2', 2, 2], ['c3', 3, 4]] as const).map(([id, n, i]) => ({ store: 'niveaux-cartes', put: { id, h: [[J, n, i]] } })),
      { store: 'seances', put: s }, { store: 'seances', put: { id: 'derniere', seance: 'v1', carte: 'c3', niveau: 3, h: null, avant } },
    ]);
    await m.rouvrir();
    return m;
  }
  it('elle continue à la même carte, aucune réponse perdue ; les ratées attendent le tour 2', async () => {
    const m = await avecAncienne();
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c4', 'c5'], revoir: ['c1', 'c2'], place: { tour: 1, numero: 4, total: 5, reussies: 1 } });
    expect((await m.lignes()).seances.find((s) => s.id === 'v1')).not.toHaveProperty('tour'); // rien n'est réécrit à la lecture
    await m.repondre(4);
    await m.rouvrir();
    await m.repondre(4);
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: [], revoir: ['c1', 'c2'] });
    await m.refaire();
    await m.repondre(3);
    await m.repondre(3);
    expect(m.r.seance('v1')).toMatchObject({ faits: 5, niv: [1, 1, 1, 2], tour: 2 });
    expect(m.r.seance('v1')!.fin).not.toBeNull();
    expect((await m.lignes()).niveaux).toHaveLength(5);
  });
  it('la dernière réponse d\'avant la mise à jour s\'annule toujours', async () => {
    const m = await avecAncienne();
    await m.r.annuler();
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c3', 'c4', 'c5'], revoir: ['c1', 'c2'], place: { numero: 3, total: 5 } });
    expect(m.r.historique('c3')).toEqual([]);
    await m.repondre(4);
    expect(m.carte()).toBe('c4');
  });
  it('« Terminer » : elle garde ses notes', async () => {
    const m = await avecAncienne();
    await m.r.terminer('v1');
    expect(m.r.seance('v1')).toMatchObject({ faits: 3, niv: [1, 1, 1, 0], file: [], revoir: [] });
    expect((await m.lignes()).niveaux).toHaveLength(3);
  });
});

describe('début et fin des séances', () => {
  it('ouverte puis terminée sans répondre : aucune trace, le chapitre n\'est pas « commencé »', async () => {
    const m = await monde();
    const s = (await m.commencer())!;
    await m.r.terminer(s.id);
    expect(await m.lignes()).toEqual({ niveaux: [], seances: [] });
  });
  it('« Terminer » en route : la séance se ferme, garde son bilan, et ne se reprend plus', async () => {
    const m = await monde();
    const s = (await m.commencer())!;
    await m.repondre(2);
    await m.r.terminer(s.id, 500);
    expect(m.r.seance(s.id)).toMatchObject({ faits: 1, niv: [0, 1, 0, 0], ms: 1500, file: [] });
    expect(m.r.enCours(CHAPITRE)).toBeNull();
    expect(m.r.annulable()).not.toBeNull();
  });
  it('chapitre entier et une de ses parties : deux séances à part, chacune se reprend à sa place', async () => {
    const m = await monde([carteDe('c1'), carteDe('c2'), carteDe('c3', { partie: 2 }), carteDe('c4', { partie: 2 })]);
    await m.commencer();
    await m.repondre(4);
    await m.commencer({ ...CHAPITRE, p: 2 });
    await m.repondre(4);
    expect(m.r.enCours(CHAPITRE)!.place).toMatchObject({ numero: 2, total: 4 });
    expect(m.r.enCours({ ...CHAPITRE, p: 2 })!.place).toMatchObject({ numero: 2, total: 2 });
    expect(m.r.enCours({ ...CHAPITRE, p: 1 })).toBeNull();
  });
  it('séance sur tout le chapitre arrêtée avant la partie 2, puis reprise : la partie 2 n\'entre dans le paquet du jour qu\'à sa première réponse', async () => {
    const m = await monde([carteDe('c1'), carteDe('c2'), carteDe('c3'), carteDe('c4', { partie: 2, signe: 'douteuse' }), carteDe('c5', { partie: 2, paquet: 'formules' }), carteDe('c6', { partie: 2 })]);
    const paquet = () => { const p = m.r.matiere('bca'); return [p.dues.length, p.nouvelles.map((c) => c.id), p.aPart]; };
    await m.commencer();
    await m.repondre(4);
    await m.repondre(4);
    expect(paquet()).toEqual([0, ['c3'], 3]);
    await m.rouvrir();
    await m.repondre(4); // dernière de la partie 1
    expect(paquet()).toEqual([0, [], 3]);
    expect(m.carte()).toBe('c4');
    await m.repondre(4);
    expect(paquet()).toEqual([0, ['c5', 'c6'], 0]);
    await m.r.annuler();
    expect(paquet()).toEqual([0, [], 3]);
    await m.r.terminer(m.courante().id);
    expect(paquet()).toEqual([0, [], 3]);
  });
  it('séance de chapitre reprise trois jours plus tard : même place, et la réponse compte pour le jour où je la donne', async () => {
    const m = await monde();
    await m.commencer();
    await m.repondre(4);
    m.e.t = T + 3 * JOUR;
    await m.rouvrir();
    expect(m.carte()).toBe('c2');
    await m.repondre(1);
    expect(m.retour('c2')).toBe('2027-01-16');
  });
  it('séance qui passe 4 h du matin : elle compte en entier pour le jour où elle a commencé', async () => {
    const m = await monde();
    m.e.t = Date.parse('2027-01-13T02:30:00Z'); // 3 h 30
    await m.commencer();
    await m.repondre(1);
    m.e.t += 40 * MIN; // 4 h 10
    await m.repondre(1);
    expect([m.retour('c1'), m.retour('c2')]).toEqual(['2027-01-13', '2027-01-13']);
  });
  it('paquet d\'une matière laissé en route : le lendemain, un nouveau paquet est refait avec tout ce qui est dû', async () => {
    const m = await monde();
    await m.commencer();
    for (let k = 0; k < 5; k++) await m.repondre(2);
    await m.r.terminer(m.courante().id); // sur l'écran de fin du tour 1
    m.e.t = T + 2 * JOUR;
    await m.commencer(MATIERE);
    expect(m.r.enCours(MATIERE)!.reste).toHaveLength(5);
    await m.repondre(3);
    m.e.t += 5 * H; // même jour de révision
    expect(m.r.enCours(MATIERE)!.reste).toHaveLength(4);
    m.e.t = T + 3 * JOUR;
    expect(m.r.enCours(MATIERE)).toBeNull();
    expect(m.r.matiere('bca').dues).toHaveLength(4);
    await m.commencer(MATIERE);
    expect((await m.lignes()).seances.filter((s) => s.fin === null)).toHaveLength(1);
  });
  it('données remplacées pendant la séance (restauration) : la réponse n\'écrase rien, l\'écran repart de la base', async () => {
    const m = await monde();
    const s = (await m.commencer())!;
    await m.base.ecrire([{ store: 'seances', put: { ...s, faits: 3, file: ['c4', 'c5'] } }]); // la base a changé sans que l'écran le sache
    await expect(m.repondre(4)).rejects.toThrow(CHANGE_AILLEURS);
    expect((await m.lignes()).niveaux).toEqual([]);
    expect(m.carte()).toBe('c4');
    await m.repondre(4);
    expect(m.carte()).toBe('c5');
  });
});

describe('J éclair', () => {
  const b = (n: number): Carte => carteDe(`b${n}`, { matiere: 'biostat' });
  // Une journée où tout est noté 1 ou 2, puis les soirs suivants.
  async function soirs() {
    const m = await monde([carteDe('c1'), carteDe('c2'), b(1), b(2), b(3)]);
    for (const c of [CHAPITRE, { ...CHAPITRE, m: 'biostat' as const }]) { await m.commencer(c); while (m.carte()) await m.repondre(2); await m.r.terminer(m.courante().id); }
    m.e.t = T + H;
    return m;
  }
  const eclair = (m: Cible['m']): Cible => ({ g: 'eclair', m, c: null, p: null });
  it('un par jour, une matière à la fois ; terminé, la suivante a son tour le lendemain', async () => {
    const m = await soirs();
    expect(m.r.eclair()).toMatchObject({ etat: 'pret', m: 'biostat' });
    expect(await m.commencer(eclair('bca'))).toBeNull(); // pas son tour
    await m.commencer(eclair('biostat'));
    expect(m.r.eclair()).toMatchObject({ etat: 'encours', m: 'biostat' });
    for (let k = 0; k < 3; k++) await m.repondre(3);
    expect(m.r.eclair()).toEqual({ etat: 'fait', m: 'biostat' });
    m.e.t += JOUR;
    expect(m.r.eclair()).toMatchObject({ etat: 'pret', m: 'bca' });
  });
  it('soir manqué, ou commencé sans être terminé : la même matière revient', async () => {
    const m = await soirs();
    await m.commencer(eclair('biostat'));
    await m.repondre(1);
    m.e.t += JOUR;
    await m.rouvrir();
    expect(m.r.eclair()).toMatchObject({ etat: 'pret', m: 'biostat', cartes: { length: 3 } });
    await m.commencer(eclair('biostat'));
    const l = (await m.lignes()).seances.filter((s) => s.g === 'eclair');
    expect(l.map((s) => [s.fin !== null, s.ab ?? false])).toEqual([[true, true], [false, false]]);
  });
  it('20 minutes de cartes : arrêt à la fin de la carte en cours, les autres sont gardées pour la prochaine fois', async () => {
    const m = await soirs();
    const s = (await m.commencer(eclair('biostat')))!;
    await m.repondre(2, ECLAIR_MS + 1);
    expect(m.r.seance(s.id)).toMatchObject({ faits: 1, file: ['b2', 'b3'] });
    expect(m.r.eclair()).toEqual({ etat: 'fait', m: 'biostat' });
    await m.r.annuler(); // annuler la dernière réponse rouvre le J éclair
    expect(m.r.eclair()).toMatchObject({ etat: 'encours' });
  });
  it('tours : arrêt à 20 minutes au milieu du tour 2 ; ces cartes ne sont pas des « non vues »', async () => {
    const m = await soirs();
    const s = (await m.commencer(eclair('biostat')))!;
    for (const n of [1, 2, 3] as const) await m.repondre(n, MIN);
    expect(m.r.eclair()).toMatchObject({ etat: 'encours', vue: { reste: [], revoir: ['b1', 'b2'] } });
    await m.rouvrir();
    await m.refaire(MIN);
    await m.repondre(1, ECLAIR_MS - 4 * MIN);
    expect(m.r.seance(s.id)).toMatchObject({ faits: 3, tour: 2, file: [], revoir: [], ms: ECLAIR_MS });
    expect(m.r.eclair()).toEqual({ etat: 'fait', m: 'biostat' });
  });
  it('interrupteur éteint : plus de J éclair', async () => {
    const m = await soirs();
    m.e.eclair = false;
    expect(m.r.eclair()).toEqual({ etat: 'desactive' });
    expect(await m.commencer(eclair('biostat'))).toBeNull();
  });
});

describe('biostatistique : version du cours en sommeil', () => {
  const [ACTU, ANC] = [3, 202403];
  const cible = (c: number): Cible => ({ g: 'chapitre', m: 'biostat', c, p: null });
  const cartes = [ACTU, ANC].flatMap((chapitre) => [1, 2, 3].map((n) => carteDe(`${chapitre}-${n}`, { matiere: 'biostat', chapitre })));
  it('invisible, ni due ni dans le J éclair, jamais effacée ; de retour : mêmes niveaux, mêmes dates, même séance à reprendre', async () => {
    const m = await monde(cartes);
    await m.commencer(cible(ACTU));
    await m.repondre(4);
    await m.repondre(1);
    const [avant, seance] = [await m.lignes(), m.courante()];
    m.e.dort = [ACTU];
    expect(m.r.chapitre('biostat', ACTU)).toEqual([]);
    expect(m.r.enCours(cible(ACTU))).toBeNull();
    expect(m.r.aReprendre()).toEqual([]);
    expect(m.r.annulable()).toBeNull();
    m.e.t += 30 * JOUR; // les cartes de l'autre version seraient dues depuis longtemps
    expect(m.r.contenu({ g: 'matiere', m: 'biostat', c: null, p: null })).toEqual([]);
    expect(m.r.eclair()).toMatchObject({ etat: 'vide' });
    expect(await m.lignes()).toEqual(avant);
    // Une séance sur la version choisie ne ferme pas celle qui dort.
    await m.commencer(cible(ANC));
    await m.repondre(3);
    m.e.dort = [ANC];
    expect(m.r.enCours(cible(ACTU))?.seance).toEqual(seance);
    expect(m.r.enCours(cible(ACTU))?.reste).toEqual([`${ACTU}-3`]);
    expect([1, 2, 3].map((n) => m.r.historique(`${ACTU}-${n}`))).toEqual([1, 2, 3].map((n) => (avant.niveaux.find((x) => x.id === `${ACTU}-${n}`)?.h ?? [])));
    expect(m.r.contenu({ g: 'matiere', m: 'biostat', c: null, p: null }).map((c) => c.chapitre)).toEqual([ACTU, ACTU, ACTU]);
    await m.rouvrir();
    expect(m.r.enCours(cible(ACTU))?.seance).toEqual(seance);
  });
  it('changement de version au milieu d\'une séance : la réponse suivante est refusée, rien n\'est écrit ; retour : même carte', async () => {
    const m = await monde(cartes);
    await m.commencer(cible(ACTU));
    await m.repondre(4);
    const [s, avant] = [m.courante(), await m.lignes()];
    m.e.dort = [ACTU];
    expect(await m.r.repondre(s.id, `${ACTU}-2`, 4, 10)).toBeNull();
    expect(await m.r.annuler()).toBeNull();
    expect(await m.lignes()).toEqual(avant);
    m.e.dort = [];
    expect(m.carte()).toBe(`${ACTU}-2`);
    expect(m.r.annulable()?.carte).toBe(`${ACTU}-1`);
  });
});

// « C'est le même cours » (domain/memeCours.ts) : les cartes des deux fiches sont montrées sous le même chapitre, sans que rien ne bouge dans la base.
describe('deux fiches réunies pendant que des séances sont ouvertes', () => {
  const AUTRE: Cible = { ...CHAPITRE, c: 202601 };
  const cartes = () => [...[1, 2, 3].map((n) => carteDe(`p${n}`)), ...[1, 2, 3].map((n) => carteDe(`n${n}`, { chapitre: 202601 }))];
  const reunir = (m: Awaited<ReturnType<typeof monde>>, oui: boolean): void => { m.e.reunis = oui; m.cartes = new Map(cartes().map((c) => [c.id, oui ? { ...c, chapitre: 1 } : c])); };
  it('la séance de l\'autre fiche se reprend sous le chapitre réuni, à la même carte ; annuler la rend à sa fiche', async () => {
    const m = await monde(cartes());
    await m.commencer(AUTRE);
    await m.repondre(4);
    const avant = await m.lignes();
    reunir(m, true);
    await m.rouvrir();
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['n2', 'n3'], place: { numero: 2, total: 3 } });
    expect(m.r.enCours(AUTRE)?.reste).toEqual(['n2', 'n3']); // une ancienne adresse y mène aussi
    expect(m.r.commencee('bca', 1, 1)).toBe(true);
    expect(await m.lignes()).toEqual(avant); // la lire n'a rien écrit
    await m.commencer(CHAPITRE); // la même séance, commencée à nouveau : l'ancienne se ferme, sa réponse reste
    expect((await m.lignes()).seances.filter((s) => s.id !== 'derniere')).toMatchObject([{ c: 202601, faits: 1, fin: expect.any(Number) }, { c: 1, fin: null }]);
    expect(m.r.contenu(CHAPITRE).map((c) => c.id).sort()).toEqual(['n1', 'n2', 'n3', 'p1', 'p2', 'p3']);
    reunir(m, false);
    await m.rouvrir();
    expect(m.retour('n1')).toBe('2027-01-19'); // son niveau et sa date, inchangés
    expect(m.r.contenu(CHAPITRE).map((c) => c.id)).toEqual(['p1', 'p2', 'p3']);
    expect(m.r.contenu(AUTRE).map((c) => c.id).sort()).toEqual(['n1', 'n2', 'n3']);
  });
  it('« Terminer » et une réponse donnée réunis ne changent pas le numéro de la séance', async () => {
    const m = await monde(cartes());
    await m.commencer(AUTRE);
    reunir(m, true);
    await m.repondre(3);
    await m.r.terminer(m.courante().id);
    expect((await m.lignes()).seances.find((s) => s.id === 's1')).toMatchObject({ c: 202601, faits: 1 });
  });
  it('séance commencée réunis, puis « Annuler » : il n\'y reste que les cartes de son cours ; réunis à nouveau, les autres reviennent', async () => {
    const m = await monde(cartes());
    reunir(m, true);
    await m.commencer(CHAPITRE);
    while (m.carte() !== 'n1') await m.repondre(3);
    await m.repondre(1); // une carte de 2026-2027 attend le tour 2
    const avant = await m.lignes();
    const vue = () => m.r.enCours(CHAPITRE);
    const [reste, revoir] = [vue()!.reste, vue()!.revoir];
    reunir(m, false);
    await m.rouvrir();
    expect((vue()?.reste ?? []).concat(vue()?.revoir ?? []).filter((id) => id.startsWith('n'))).toEqual([]);
    expect(vue()?.reste ?? []).toEqual(reste.filter((id) => id.startsWith('p')));
    expect(await m.lignes()).toEqual(avant);
    reunir(m, true);
    await m.rouvrir();
    expect([vue()!.reste, vue()!.revoir]).toEqual([reste, revoir]);
  });
});
