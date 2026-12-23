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
  const e = { t: T, ids: 0, vacances: [] as Plage[], intervalles: intervallesParDefaut(), eclair: true, detail: 3, panne: null as null | ((ops: Op[]) => Promise<void> | void), lectureSeule: false };
  const m = {
    e, idb, base: new BaseLocale('b', idb), cartes: new Map(cartes.map((c) => [c.id, c])), r: null as unknown as Revision,
    // Carte supprimée ou restaurée comme dans le site : la base d'abord, puis la mémoire.
    supprimer: async (id: string) => { await m.base.ecrire([{ vers: 'corbeille', magasin: 'flashcards', id, date: e.t }]); m.cartes.delete(id); },
    restaurer: async (id: string) => { await m.base.restaurerDeCorbeille(`flashcards:${id}`); m.cartes.set(id, (await m.base.lire('flashcards', id)) as unknown as Carte); },
    // App fermée puis rouverte : seule la base reste.
    rouvrir: async () => { m.base = new BaseLocale('b', idb); m.r = neuf(); await m.r.recharger(); },
    lignes: async () => ({ niveaux: await m.base.lireTout('niveaux-cartes'), seances: await m.base.lireTout('seances') }),
    repondre: (n: Maitrise, ms = 1000) => { const s = m.courante(); return m.r.repondre(s.id, m.carte()!, n, ms); },
    courante: () => { const x = m.r.enCours(cible) ?? null; if (!x) throw new Error('pas de séance'); return x.seance; },
    carte: () => m.r.enCours(cible)?.reste[0],
    retour: (id: string) => { const h = m.r.historique(id); const j = retour(h, e.vacances); return j === null ? null : isoDe(j); },
    commencer: async (c: Cible = CHAPITRE) => { cible = c; return m.r.commencer(c); },
  };
  let cible = CHAPITRE;
  const neuf = (): Revision => {
    const deps: DepsRevision = {
      lire: (x) => m.base.lireTout(x), ecrire: async (ops) => { await e.panne?.(ops); await m.base.ecrire(ops); }, cartes: () => m.cartes, visible: (c) => c.etat === 'active' && c.detail <= e.detail,
      paquets: () => ['formules', 'cours'], intervalles: () => e.intervalles, vacances: () => e.vacances, eclair: () => e.eclair, peutEcrire: () => !e.lectureSeule, horloge: () => e.t, nouvelId: () => `s${++e.ids}`, notifier: () => undefined,
    };
    return new Revision(deps);
  };
  await m.base.ecrire(cartes.map((c) => ({ store: 'flashcards', put: c as unknown as Record<string, unknown> })));
  m.r = neuf();
  await m.r.recharger();
  return m;
}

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
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c3', 'c4', 'c5', 'c2'], place: { faits: 2, total: 5, numero: 3, aRevoir: 1 }, seance: { ms: 2000 } });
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
    await m.repondre(1); // c1 revient après c2
    await m.repondre(4);
    await m.repondre(3); // c1, fin
    await m.r.annuler();
    expect(m.r.enCours(CHAPITRE)).toMatchObject({ reste: ['c1'], place: { faits: 2, total: 2, aRevoir: 1 } });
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
    for (const c of [CHAPITRE, { ...CHAPITRE, m: 'biostat' as const }]) { await m.commencer(c); while (m.r.enCours(c)) await m.repondre(2); }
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
  it('interrupteur éteint : plus de J éclair', async () => {
    const m = await soirs();
    m.e.eclair = false;
    expect(m.r.eclair()).toEqual({ etat: 'desactive' });
    expect(await m.commencer(eclair('biostat'))).toBeNull();
  });
});
