// Étape 12, livraison 3 : les 15 min d'anatomie, sur une vraie base, avec le vrai tableau et la vraie révision. Textes fictifs.
import { describe, expect, it } from 'vitest';
import type { Carte } from '../src/domain/flashcards';
import type { IdMatiere } from '../src/domain/matieres';
import type { Reponses } from '../src/domain/methodeJ';
import { jourRevision, type Maitrise } from '../src/domain/revision';
import { ancreSeance, analyserAncre } from '../src/domain/routes';
import { CIBLE_ANATOMIE, type Seance } from '../src/domain/seance';
import { journeeVide } from '../src/domain/plages';
import { lireReglagesTableau } from '../src/domain/tableau';
import { carteDe } from './aides/cartes';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const T = Date.parse('2027-01-12T18:00:00Z'), MIN = 60_000, H = 60 * MIN, JOUR = 24 * H; // mardi 12 janvier 2027, 19 h
const AUJ = jourRevision(T);
const A: IdMatiere = 'anat-abdomen', B: IdMatiere = 'anat-tronc', C: IdMatiere = 'anat-tete';
type S = Awaited<ReturnType<typeof site>>;
// Une carte réussie il y a `avant` jours : elle est à revoir depuis longtemps ; plus `avant` est grand, plus elle passe tôt.
const due = (id: string, matiere: IdMatiere, avant: number, plus: Partial<Carte> = {}): [Carte, number] => { const c = carteDe(id, { matiere, chapitre: 1, ...plus }); return [{ ...c, source: { ...c.source, fichier: 'x1', md5: 'md5-x1' } }, avant]; };
async function ouvrir(l: [Carte, number][], matiere: IdMatiere = A): Promise<S> {
  const s = await site({ fichiers: [fiche('x1', 'precedente', 1, 'Paroi fictive', { matiere, partie: 'Partie 1', pages: ['ga', 'gb', 'gc'] })], graines: { x1: ['ga', 'gb', 'gc'] }, tableau: true });
  s.e.travaille = false;
  if (l.length) await s.ecrire(l.flatMap(([c, avant]) => [{ store: 'flashcards', put: c as never }, { store: 'niveaux-cartes', put: { id: c.id, h: [[AUJ - avant, 3, 3]] } }]));
  await s.relire();
  return s;
}
const ajouter = (s: S, id: string, avant: number, chapitre: boolean, reponses?: Reponses, m: IdMatiere = A) => s.tableau.ajouter({ id, m, chapitre: chapitre ? s.chapitre(m, 1)! : null, titre: chapitre ? '' : 'Cours sans fiche', j0: AUJ - avant, plage: chapitre ? [0, 2] : null, dif: 'moyen', long: 'moyenne', ...(reponses ? { reponses } : {}) });
const commencer = async (s: S): Promise<Seance> => { const x = await s.revision.commencer(CIBLE_ANATOMIE); if (!x) throw new Error('pas commencée'); return x; };
const repondre = async (s: S, id: string, n: Maitrise, ms = MIN): Promise<Seance> => { const x = s.revision.voir(id)!; s.e.t += ms; const r = await s.revision.repondre(id, x.reste[0]!, n, ms); if (!r) throw new Error('réponse refusée'); return r; };
const etat = (s: S, jour?: number) => { const x = s.tableau.liste(jour).anatomie; return x && [x.etat, x.cartes.length]; };
const TROIS = (): [Carte, number][] => [due('a1', A, 40), due('b1', B, 60), due('c1', C, 50)];

describe('la ligne', () => {
  it('rien à revoir : pas de ligne ; les cartes jamais vues et les autres matières ne comptent pas', async () => {
    const s = await ouvrir([due('z1', 'bca', 40)]);
    await s.ecrire([{ store: 'flashcards', put: carteDe('neuve', { matiere: A }) as never }]);
    expect([s.tableau.liste().anatomie, s.tableau.liste().retires.anatomie, await s.revision.commencer(CIBLE_ANATOMIE)]).toEqual([null, 0, null]);
  });
  it('une, deux puis trois anatomies : mélangées, la plus en retard d\'abord, puis les étoiles', async () => {
    for (const [n, ordre] of [[1, ['a1']], [2, ['b1', 'a1']], [3, ['b1', 'c1', 'a1']]] as const) {
      const s = await ouvrir(TROIS().slice(0, n));
      expect(s.tableau.liste().anatomie).toMatchObject({ etat: 'a-faire', min: 15, cartes: ordre });
      expect(await commencer(s)).toMatchObject({ g: 'anatomie', max: 15, file: ordre });
    }
    const s = await ouvrir([due('a1', A, 40), due('b1', B, 40), due('c1', C, 40, { etoiles: 2 })]);
    expect(s.tableau.liste().anatomie!.cartes[0]).toBe('c1');
  });
  it('jour d\'un J0 d\'anatomie : pas de ligne, à faire (même en retard) comme fait ; elle revient le lendemain', async () => {
    const s = await ouvrir(TROIS());
    await ajouter(s, 'l1', 1, false);
    await s.tableau.corriger('l1', { dep: { valeur: AUJ - 1 } }); // fait quand même sans la fiche : ses J partent du CM
    expect([etat(s), s.tableau.liste().retires.anatomie, await s.revision.commencer(CIBLE_ANATOMIE)]).toEqual([null, 0, null]);
    await s.tableau.fait('l1', 0, 67);
    expect(etat(s)).toBeNull();
    s.e.t += JOUR;
    expect(etat(s)).toEqual(['a-faire', 3]);
    await ajouter(s, 'l2', 0, false, undefined, 'bca'); // le J0 d'une autre matière ne change rien
    expect(etat(s)).toEqual(['a-faire', 3]);
  });
  it('J d\'anatomie le même jour : ses cartes n\'y sont pas, avant comme après ce J', async () => {
    const s = await ouvrir(TROIS());
    await ajouter(s, 'l1', 1, true, { 0: 67 });
    expect(s.tableau.cartesDe(s.tableau.ligne('l1')!).map((c) => c.id)).toEqual(['a1']);
    expect(s.tableau.liste().anatomie!.cartes).toEqual(['b1', 'c1']);
    await s.tableau.fait('l1', 1, 67); // fait sur papier : la carte reste à revoir, mais pas ici
    expect(s.tableau.liste().anatomie!.cartes).toEqual(['b1', 'c1']);
    const seul = await ouvrir([due('a1', A, 40)]);
    await ajouter(seul, 'l1', 1, true, { 0: 67 });
    expect(etat(seul)).toBeNull();
  });
  it('J3 en retard : ses cartes sont dans la ligne, qu\'il soit dans la liste du jour ou sans place ; lui ne change pas', async () => {
    const s = await ouvrir(TROIS());
    await ajouter(s, 'l1', 5, true, { 0: 67, 1: 67 });
    const liste = s.tableau.liste();
    expect([liste.aujourdhui.map((e) => e.r), liste.sansPlace, liste.anatomie!.cartes, liste.retires.cartes]).toEqual([[3], [], ['b1', 'c1', 'a1'], 0]);
    s.e.limite = 0;
    const tard = s.tableau.liste();
    expect([tard.aujourdhui, tard.sansPlace.map((e) => e.r), tard.anatomie!.cartes, tard.retires.cartes]).toEqual([[], [3], ['b1', 'c1', 'a1'], 0]);
    expect(tard.sansPlace).toEqual(liste.aujourdhui.map(({ place: _, ...e }) => e));
    const x = await commencer(s);
    for (let i = 0; i < 3; i++) await repondre(s, x.id, 3);
    expect(s.tableau.liste().sansPlace).toMatchObject([{ r: 3, contenu: liste.aujourdhui[0]!.contenu, duree: liste.aujourdhui[0]!.duree }]);
    expect((await s.revision.commencer({ g: 'j', m: A, c: null, p: null, j: 'l1:3' }))!.file).toEqual(['a1']); // toujours toutes ses cartes
  });
  it('J7 dont c\'est le jour (même s\'il regroupe un J3 raté), J1 en retard, J en retard fait aujourd\'hui : cartes exclues', async () => {
    for (const [avant, reponses, r] of [[7, { 0: 67, 1: 67, 3: 67 }, 7], [7, { 0: 67, 1: 67 }, 7], [2, { 0: 67 }, 1]] as const) {
      const s = await ouvrir(TROIS());
      await ajouter(s, 'l1', avant, true, reponses);
      expect([s.tableau.liste().aujourdhui.map((e) => e.r), s.tableau.liste().anatomie!.cartes]).toEqual([[r], ['b1', 'c1']]);
    }
    const s = await ouvrir(TROIS());
    await ajouter(s, 'l1', 5, true, { 0: 67, 1: 67 });
    await s.tableau.fait('l1', 3, 67);
    expect((await commencer(s)).file).toEqual(['b1', 'c1']);
  });
  it('durée réglable, 0 pour désactiver ; une séance commencée garde la sienne', async () => {
    const s = await ouvrir(TROIS());
    s.e.anatomie = 0;
    expect([s.tableau.liste().anatomie, s.tableau.liste().retires, await s.revision.commencer(CIBLE_ANATOMIE)]).toEqual([null, { cartes: 1, anatomie: 0, eclair: 0 }, null]);
    s.e.anatomie = 25;
    expect((await commencer(s)).max).toBe(25);
    s.e.anatomie = 10;
    expect([s.tableau.liste().anatomie!.min, s.tableau.liste().retires.anatomie]).toEqual([25, 25]);
    expect([undefined, 0, 40, -1, 121, 7.5, 'x'].map((anatomie) => lireReglagesTableau({ anatomie }).anatomie)).toEqual([15, 0, 40, 15, 15, 15, 15]);
  });
  it('vacances : la ligne est là, rien n\'est obligatoire', async () => {
    const s = await ouvrir(TROIS());
    s.e.vacances = [[AUJ, AUJ + 3]];
    expect(s.tableau.liste()).toMatchObject({ vacances: true, anatomie: { etat: 'a-faire' } });
    await repondre(s, (await commencer(s)).id, 3);
  });
  it('temps qui reste : la durée retirée tant que la ligne est à faire, ses cartes jamais comptées deux fois', async () => {
    const l = Array.from({ length: 60 }, (_, i) => due(`a${i + 1}`, A, 40));
    const s = await ouvrir([...l, ...Array.from({ length: 12 }, (_, i) => due(`z${i + 1}`, 'bca', 40))]);
    const bca = s.tableau.liste().retires.cartes;
    expect(s.tableau.liste().retires).toEqual({ cartes: bca, anatomie: 15, eclair: 0 });
    s.e.anatomie = 0;
    const toutes = s.tableau.liste().retires.cartes;
    expect(toutes).toBeGreaterThan(bca);
    s.e.anatomie = 15;
    const x = await commencer(s);
    await repondre(s, x.id, 3);
    expect(s.tableau.liste().retires).toEqual({ cartes: bca, anatomie: 15, eclair: 0 });
    await repondre(s, x.id, 3, 15 * MIN);
    expect(s.tableau.liste().anatomie!.etat).toBe('fait');
    expect(s.tableau.liste().retires.anatomie).toBe(0);
    expect(s.tableau.liste().retires.cartes).toBeGreaterThan(bca); // celles pas vues sont de nouveau des cartes à revoir
  });
  it('« Simuler une date » : la ligne d\'un autre jour, sans rien écrire', async () => {
    const s = await ouvrir([...TROIS(), due('a2', A, 1)]); // réussie hier : à revoir dans quelques jours
    const x = await commencer(s);
    await repondre(s, x.id, 3);
    const avant = JSON.stringify(await s.base.lireTout('seances'));
    expect([etat(s), etat(s, AUJ + 1), etat(s, AUJ + 30)]).toEqual([['encours', 2], ['a-faire', 2], ['a-faire', 4]]);
    expect(JSON.stringify(await s.base.lireTout('seances'))).toBe(avant);
  });
});

describe('la séance', () => {
  it('au chronomètre : la réponse donnée après 15 min finit la séance, les autres cartes restent à revoir', async () => {
    const s = await ouvrir(TROIS());
    const x = await commencer(s);
    expect((await repondre(s, x.id, 1, 14 * MIN)).fin).toBeNull();
    expect(await repondre(s, x.id, 3, MIN)).toMatchObject({ faits: 2, file: [], revoir: [] });
    expect(s.revision.seance(x.id)!.fin).not.toBeNull();
    expect([etat(s), s.revision.historique('a1').length]).toEqual([['fait', 0], 1]);
  });
  it('toutes réussies avant la fin, par tours ; une seule fois par jour ; aucun J touché', async () => {
    const s = await ouvrir(TROIS());
    await ajouter(s, 'l1', 1, false, { 0: 67 }, 'bca');
    const jours = JSON.stringify(await s.base.lireTout('jours'));
    const x = await commencer(s);
    for (const n of [3, 1, 4] as const) await repondre(s, x.id, n);
    expect(etat(s)).toEqual(['encours', 1]);
    await s.revision.refaire(x.id, 1);
    expect((await repondre(s, x.id, 3)).fin).not.toBeNull();
    expect(s.revision.historique('b1').at(-1)!.slice(0, 2)).toEqual([AUJ, 3]);
    expect(s.revision.historique('c1').at(-1)!.slice(0, 2)).toEqual([AUJ, 1]); // la moins bonne note du jour, comme ailleurs
    await s.ecrire([{ store: 'flashcards', put: due('a9', A, 0)[0] as never }, { store: 'niveaux-cartes', put: { id: 'a9', h: [[AUJ - 40, 3, 3]] } }]);
    await s.relire();
    expect([etat(s), await s.revision.commencer(CIBLE_ANATOMIE)]).toEqual([['fait', 0], null]);
    expect(JSON.stringify(await s.base.lireTout('jours'))).toBe(jours);
    s.e.t += JOUR;
    expect(etat(s)![0]).toBe('a-faire');
  });
  it('app fermée puis rouverte : même carte, même temps ; « Annuler la dernière réponse », même après la fin', async () => {
    const s = await ouvrir(TROIS());
    const x = await commencer(s);
    await repondre(s, x.id, 3, 2 * MIN);
    await s.relire();
    expect(s.revision.enCours(CIBLE_ANATOMIE)).toMatchObject({ seance: { id: x.id, ms: 2 * MIN }, reste: ['c1', 'a1'] });
    expect(await s.revision.commencer(CIBLE_ANATOMIE)).toBeNull(); // elle se reprend, elle ne recommence pas
    await repondre(s, x.id, 3);
    await repondre(s, x.id, 3);
    expect(etat(s)).toEqual(['fait', 0]);
    await s.relire();
    await s.revision.annuler();
    expect([etat(s), s.revision.enCours(CIBLE_ANATOMIE)!.reste, s.revision.historique('a1').length]).toEqual([['encours', 1], ['a1'], 1]);
  });
  it('séance de la veille : jamais reprise, même laissée ouverte à l\'écran ; ses réponses restent', async () => {
    const s = await ouvrir(TROIS());
    const x = await commencer(s);
    await repondre(s, x.id, 3);
    s.e.t += 14 * H; // le lendemain matin
    expect(s.revision.enCours(CIBLE_ANATOMIE)).toBeNull();
    expect(await s.revision.repondre(x.id, 'c1', 3, 1)).toBeNull();
    expect(etat(s)).toEqual(['a-faire', 2]);
    const y = await commencer(s);
    expect([y.id === x.id, y.file, s.revision.seance(x.id)!.fin !== null, s.revision.historique('b1').at(-1)![0]]).toEqual([false, ['c1', 'a1'], true, AUJ]);
    expect(etat(s)).toEqual(['encours', 2]);
  });
  it('commencée avant 4 h : finie d\'une traite, elle compte pour la veille ; quittée, une nouvelle commence', async () => {
    const s = await ouvrir(TROIS());
    s.e.t = Date.parse('2027-01-13T02:55:00Z'); // 3 h 55
    const x = await commencer(s);
    s.e.t += 6 * MIN;
    expect([s.revision.enCours(CIBLE_ANATOMIE), etat(s)]).toEqual([null, ['a-faire', 3]]);
    expect((await repondre(s, x.id, 3)).jour).toBe(AUJ);
  });
  it('jamais mélangée : ni avec un J, ni avec un paquet, ni avec le J éclair ; une carte vue ailleurs en sort', async () => {
    const s = await ouvrir(TROIS());
    const x = await commencer(s);
    await repondre(s, x.id, 3);
    const p = (await s.revision.commencer({ g: 'matiere', m: A, c: null, p: null }))!;
    expect([p.id === x.id, s.revision.seance(x.id)!.fin, s.revision.aReprendre().map((y) => y.seance.g)]).toEqual([false, null, ['matiere']]);
    await repondre(s, p.id, 3);
    expect(s.revision.enCours(CIBLE_ANATOMIE)!.reste).toEqual(['c1']);
    const q = (await s.revision.commencer({ g: 'matiere', m: C, c: null, p: null }))!;
    await repondre(s, q.id, 3);
    expect(etat(s)).toEqual(['fait', 0]); // plus rien à y faire
  });
  it('double appui et panne d\'écriture : une seule séance, rien à moitié', async () => {
    const s = await ouvrir(TROIS());
    const r = await Promise.all([s.revision.commencer(CIBLE_ANATOMIE), s.revision.commencer(CIBLE_ANATOMIE)]);
    expect(r.filter(Boolean)).toHaveLength(1);
    s.e.panneJ = () => { throw new Error('coupé'); };
    await expect(repondre(s, r[0]!.id, 3)).rejects.toThrow('coupé');
    s.e.panneJ = null;
    await s.relire();
    expect([etat(s), s.revision.historique('b1').length]).toEqual([['encours', 3], 1]);
  });
  it('son adresse', () => { expect(ancreSeance({ g: 'anatomie' })).toBe('#/planning/anatomie'); expect(analyserAncre('#/planning/anatomie', [])).toEqual({ page: 'planning', seance: { g: 'anatomie' } }); });
});

// Audit du 26/12/2026 : la phrase du jour annonçait « 20 min de J éclair » (ou des cartes, ou l'anatomie) même sans aucune place dans le plan.
describe('temps annoncé : seulement ce qui a une place', () => {
  const beaucoup = () => [...Array.from({ length: 30 }, (_, i) => due(`z${i + 1}`, 'bca', 40)), ...TROIS()];
  const annonce = (s: S) => { const x = s.tableau.liste(); return { annonce: x.retires, places: Object.fromEntries(['cartes', 'anatomie', 'eclair'].map((g) => [g, x.places.filter((p) => p.genre === g).reduce((t, p) => t + p.fin - p.debut, 0)])) }; };
  it('tout a sa place : annoncé comme avant', async () => {
    const s = await ouvrir(beaucoup());
    s.e.eclair = true;
    const x = annonce(s);
    expect(x.annonce).toEqual(x.places);
    expect(x.places).toMatchObject({ anatomie: 15, eclair: 20 });
    expect(x.places.cartes).toBeGreaterThan(0);
  });
  it('plages finies : rien n\'est annoncé', async () => {
    const s = await ouvrir(beaucoup());
    s.e.eclair = true;
    s.e.t += 4 * H + 50 * MIN; // 23 h 50
    expect(annonce(s)).toEqual({ annonce: { cartes: 0, anatomie: 0, eclair: 0 }, places: { cartes: 0, anatomie: 0, eclair: 0 } });
  });
  it('dix minutes libres : les cartes qui y tiennent seulement, ni l\'anatomie ni le J éclair', async () => {
    const s = await ouvrir(beaucoup());
    s.e.eclair = true;
    s.e.journees.set(AUJ, { ...journeeVide(), occupes: [{ id: 'o', debut: 19 * 60 + 10, fin: 24 * 60, type: 'autre' }] });
    const x = annonce(s);
    expect(x.annonce).toEqual(x.places);
    expect([x.places.anatomie, x.places.eclair]).toEqual([0, 0]);
    expect(x.places.cartes).toBeGreaterThan(0);
    expect(x.places.cartes).toBeLessThanOrEqual(10);
  });
});
