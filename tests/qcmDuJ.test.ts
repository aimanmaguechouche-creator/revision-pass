// Étape 7, partie B : les QCM dans les J, sur une vraie base, avec le vrai tableau, la vraie révision et les vraies réponses. Contenu inventé.
import { describe, expect, it } from 'vitest';
import type { Carte } from '../src/domain/flashcards';
import type { ChapitreAnnales, Question } from '../src/domain/questions';
import type { JourJ } from '../src/domain/methodeJ';
import { idQcmDuJ } from '../src/domain/reponses';
import { jourRevision } from '../src/domain/revision';
import { controleIntegrite } from '../src/domain/sauvegarde';
import type { Seance } from '../src/domain/seance';
import { carteDe } from './aides/cartes';
import { question } from './aides/qcm';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const G: Record<string, string[]> = { v1: ['va', 'vb', 'vc', 'vd'], p1: ['pa', 'pb'], p2: ['pc', 'pd'] };
const F = [fiche('v1', 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1/1', pages: G.v1! })];
const DEUX = ['1', '2'].map((n) => fiche(`p${n}`, 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: `Partie ${n}/2`, pages: G[`p${n}`]! }));
const T = Date.parse('2027-01-12T18:00:00Z'), MIN = 60_000, JOUR = 24 * 60 * MIN, AUJ = jourRevision(T);
type S = Awaited<ReturnType<typeof site>>;
const doc = (x: Partial<ChapitreAnnales> = {}): ChapitreAnnales => ({ id: 'chapitre:bca:lois', k: 'c', m: 'bca', titre: 'Lois fictives', partie: null, ed: '2025-2026', regles: 9, avis: [], attente: 0, consignes: null, formulaire: null, sujet: { f: 's', v: 'v', sans: [] }, corrige: null, ...x } as ChapitreAnnales);
const annales = (n: number, plus: Partial<Question> = {}, p = 'a'): Question[] => Array.from({ length: n }, (_, i) => question({ id: `bca:2024:${p}${i + 1}`, a: 2024, n: i + 1, ch: 'chapitre:bca:lois', ...plus }));
const cartes = (n = 1): Carte[] => Array.from({ length: n }, (_, i) => { const c = carteDe(`c${i + 1}`, { chapitre: 3 }); return { ...c, source: { ...c.source, fichier: 'v1', md5: 'md5-v1', page: 2 } }; });
async function ouvrir(questions: Question[], documents = [doc()], fichiers = F, l = cartes(), idb?: IDBFactory): Promise<S> {
  const s = await site({ fichiers, graines: G, tableau: true, qcm: { questions, documents }, ...(idb ? { idb } : {}) });
  s.e.travaille = false;
  if (!idb) await s.ecrire(l.map((c) => ({ store: 'flashcards', put: c as never })));
  return s;
}
const ajouter = (s: S, id: string, avant: number, plage: [number, number], faits: Record<number, 67> = { 0: 67, 1: 67 }) =>
  s.tableau.ajouter({ id, m: 'bca', chapitre: s.chapitre('bca', 3)!, titre: '', j0: AUJ - avant, plage, dif: 'moyenne', long: 'moyenne', ...(Object.keys(faits).length ? { reponses: faits } : {}) } as never);
const commencer = async (s: S, j: string): Promise<Seance> => (await s.revision.commencer({ g: 'j', m: 'bca', c: null, p: null, j }))!;
async function lesCartes(s: S, j: string): Promise<Seance> {
  for (let k = 0; k < 40; k++) { const x = s.revision.seanceJ(j); if (!x?.reste.length) break; s.e.t += MIN; await s.revision.repondre(x.seance.id, x.reste[0]!, 4, MIN); }
  return s.revision.seanceJ(j)!.seance;
}
// Coche la bonne réponse des `n` premières questions, hésite sur `h` d'entre elles.
async function repondre(s: S, qcm: string, n: number, juste = true, h = 0): Promise<void> {
  const l = s.reponses.seance(qcm)!.qs.slice(0, n);
  for (const [i, q] of l.entries()) { for (const x of juste ? 'AC' : 'B') await s.reponses.cocher(qcm, q, x); if (i < h) await s.reponses.hesiter(qcm, q, 'A'); }
}
const jourJ = async (s: S, id: string): Promise<JourJ> => (await s.base.lire('jours', id)) as unknown as JourJ;

describe('un J avec des QCM', () => {
  it('le jeu est fixé au départ ; la dernière carte ne finit pas le J ; « Terminer » écrit tout, avec la note sur 100', async () => {
    const s = await ouvrir(annales(8));
    await ajouter(s, 'l1', 7, [0, 3], { 0: 67, 1: 67, 3: 67 } as never);
    const x = await commencer(s, 'l1:7');
    expect(x.qs).toHaveLength(8); // 3 J restants → 3, puis les autres, faute de QCM sup
    const y = await lesCartes(s, 'l1:7');
    expect([y.fin, y.cf !== undefined, (await jourJ(s, 'l1:7'))?.etat]).toEqual([null, true, undefined]);
    const q = (await s.qcmDuJ.commencer(y.id, 'J7'))!;
    await repondre(s, q.id, 6, true, 2);
    await s.qcmDuJ.terminer(y.id);
    const j = await jourJ(s, 'l1:7');
    expect([j.etat, j.q, j.n]).toEqual(['fait', true, 97]); // (4 × 10 + 2 × 9) / 6
    expect([s.reponses.seance(q.id)!.qs.length, s.reponses.toutes().length]).toEqual([6, 6]); // sans case : ni faites, ni dans la note
    expect(s.revision.seance(y.id)!.fin).not.toBeNull();
    expect(controleIntegrite((await s.base.instantane()).tables, { locale: 1, envoyee: 0 })).toEqual([]);
  });
  it('app fermée entre la dernière carte et les QCM, puis au milieu des QCM : tout reprend au même endroit', async () => {
    const s = await ouvrir(annales(6));
    await ajouter(s, 'l1', 3, [0, 3]);
    await commencer(s, 'l1:3');
    const x = await lesCartes(s, 'l1:3'), b = await ouvrir(annales(6), [doc()], F, [], s.idb);
    b.e.t = s.e.t;
    const y = b.revision.seanceJ('l1:3')!;
    expect([y.seance.cf, y.seance.qs]).toEqual([x.cf, x.qs]);
    const q = (await b.qcmDuJ.commencer(x.id, 'J3'))!;
    await b.reponses.cocher(q.id, q.qs[0]!, 'A'); await b.reponses.aller(q.id, 1);
    const c = await ouvrir(annales(6), [doc()], F, [], s.idb), z = c.reponses.seance(idQcmDuJ(x.id))!;
    c.e.t = s.e.t;
    expect([z.i, z.cas[q.qs[0]!]!.c, c.revision.seanceJ('l1:3')!.seance.id]).toEqual([1, 'A', x.id]);
    await c.qcmDuJ.terminer(x.id);
    const j = await jourJ(c, 'l1:3');
    expect([j.q, 'n' in j]).toEqual([true, false]); // une seule question : pas de note
  });
  it('aucune question faite : le J est noté sans questions ; « Terminer » après les cartes aussi', async () => {
    const s = await ouvrir(annales(6));
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3').then(() => lesCartes(s, 'l1:3'));
    await s.qcmDuJ.commencer(x.id, 'J3');
    await s.qcmDuJ.terminer(x.id);
    const j = await jourJ(s, 'l1:3');
    expect([j.etat, j.q, 'n' in j, s.reponses.toutes()]).toEqual(['fait', false, false, []]);
  });
  it('une écriture qui échoue : ni le J, ni les réponses ; réessayer marche', async () => {
    const s = await ouvrir(annales(6));
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3').then(() => lesCartes(s, 'l1:3')), q = (await s.qcmDuJ.commencer(x.id, 'J3'))!;
    await repondre(s, q.id, 5);
    s.e.panneJ = () => { throw new Error('plein'); };
    await expect(s.qcmDuJ.terminer(x.id)).rejects.toThrow('plein');
    expect([await jourJ(s, 'l1:3'), s.reponses.toutes(), s.revision.seanceJ('l1:3')!.seance.fin]).toEqual([undefined, [], null]);
    s.e.panneJ = () => undefined;
    await s.qcmDuJ.terminer(x.id);
    expect([(await jourJ(s, 'l1:3')).n, s.reponses.toutes().length]).toEqual([100, 5]);
  });
  it('le temps des QCM et celui de la correction comptent dans le temps réel du J', async () => {
    const s = await ouvrir(annales(6));
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3').then(() => lesCartes(s, 'l1:3')), q = (await s.qcmDuJ.commencer(x.id, 'J3'))!, avant = x.ms;
    s.reponses.reperer(); s.e.t += 2 * MIN; await repondre(s, q.id, 1);
    expect(s.revision.avecQcm(s.revision.seance(x.id)!).ms).toBe(avant + 2 * MIN);
    s.e.t += MIN; await s.qcmDuJ.terminer(x.id);
    expect((await jourJ(s, 'l1:3')).ms).toBe(avant + 3 * MIN);
    s.e.t += 4 * MIN; await s.qcmDuJ.compterCorrection(q.id); await s.qcmDuJ.compterCorrection(q.id);
    expect((await jourJ(s, 'l1:3')).ms).toBe(avant + 7 * MIN);
  });
  it('J annulé : il redevient à faire, mes réponses restent et ne sont pas reposées', async () => {
    const s = await ouvrir(annales(8));
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3').then(() => lesCartes(s, 'l1:3')), q = (await s.qcmDuJ.commencer(x.id, 'J3'))!;
    await repondre(s, q.id, 5);
    await s.qcmDuJ.terminer(x.id);
    expect(s.revision.annulable()).toBeNull();
    await s.tableau.annuler('l1', 'l1:3');
    expect([(await jourJ(s, 'l1:3'))?.etat === 'fait', s.reponses.toutes().length]).toEqual([false, 5]);
    expect((await commencer(s, 'l1:3')).qs).toHaveLength(3);
  });
  it('« Déjà fait » au milieu des QCM : le J est noté sans questions, et mes réponses déjà données sont gardées', async () => {
    const s = await ouvrir(annales(6));
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3').then(() => lesCartes(s, 'l1:3')), q = (await s.qcmDuJ.commencer(x.id, 'J3'))!;
    await repondre(s, q.id, 2);
    await s.tableau.fait('l1', 3, 67);
    expect('n' in (await jourJ(s, 'l1:3'))).toBe(false);
    await s.qcmDuJ.ranger();
    expect([s.reponses.ouvertes(), s.reponses.toutes().length]).toEqual([[], 2]);
  });
  it('démarrage coupé, séances ou tableau pas encore lus : les QCM du J restent ouverts, avec toutes leurs questions', async () => {
    const s = await ouvrir(annales(6));
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3').then(() => lesCartes(s, 'l1:3')), q = (await s.qcmDuJ.commencer(x.id, 'J3'))!;
    (s.revision as unknown as { seances: Map<string, unknown> }).seances = new Map(); s.revision.charge = false;
    await s.qcmDuJ.ranger();
    expect([s.reponses.seance(q.id)!.fin, s.reponses.seance(q.id)!.qs.length]).toEqual([null, 6]);
  });
  it('sauvegarde puis restauration au milieu d\'un J : la séance, le jeu et mes cases reviennent', async () => {
    const s = await ouvrir(annales(6));
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3').then(() => lesCartes(s, 'l1:3')), q = (await s.qcmDuJ.commencer(x.id, 'J3'))!;
    await repondre(s, q.id, 2);
    const { tables } = await s.base.instantane(), copie = structuredClone(tables) as unknown as Record<string, Record<string, unknown>[]>;
    expect(controleIntegrite(tables, { locale: 1, envoyee: 0 })).toEqual([]);
    await s.qcmDuJ.terminer(x.id);
    for (const store of ['reponses', 'seances', 'jours'] as const) await s.base.ecrire([{ store, vider: true }, ...copie[store]!.map((put) => ({ store, put }))]);
    await s.relire();
    expect([s.reponses.seance(q.id)!.cas, s.revision.seanceJ('l1:3')!.seance.qs]).toEqual([expect.objectContaining({ [q.qs[1]!]: { c: 'AC', h: '' } }), x.qs]);
    await s.qcmDuJ.terminer(x.id);
    expect((await jourJ(s, 'l1:3')).q).toBe(true);
  });
  it('sans question possible, et J commencé avant cette mise à jour : le J se finit à la dernière carte, comme avant', async () => {
    const s = await ouvrir([]);
    await ajouter(s, 'l1', 3, [0, 3]);
    const x = await commencer(s, 'l1:3');
    expect('qs' in x).toBe(false);
    s.q.questions = annales(6); s.q.version++; // les questions arrivent pendant le J
    s.e.t += MIN;
    const fini = await s.revision.repondre(x.id, 'c1', 4, MIN), j = await jourJ(s, 'l1:3');
    expect([fini!.fin !== null, j.etat, j.q, 'n' in j]).toEqual([true, 'fait', false, false]);
  });
  it('BioCell, 30 cartes : J1 de 40 min et J7 de 1 h 25, la même durée dans la liste, le plan, la séance, ce qui attend et le J noté', async () => {
    for (const [r, avant, faits, min, nb] of [[1, 1, { 0: 67 }, 40, 9], [7, 7, { 0: 67, 1: 67, 3: 67 }, 85, 20]] as const) {
      const s = await ouvrir([...annales(40), ...Array.from({ length: 20 }, (_, i) => question({ id: `sup${i}`, a: 2026, s: 'seance', ed: '2025-2026', n: i + 1, ch: 'chapitre:bca:sup', chap: { n: 3, par: 'moi' } as never }))], [doc()], F, cartes(30));
      await ajouter(s, 'l1', avant, [0, 3], faits as never);
      const voir = () => { const l = s.tableau.liste(); return [...l.aujourdhui, ...l.sansPlace].find((e) => e.id === `l1:${r}`)!; }, e = voir();
      expect([e.duree, s.tableau.questionsPrevues(e).length, s.tableau.enAttente().minutes]).toEqual([min, nb, min]);
      const x = await commencer(s, `l1:${r}`);
      expect([x.prev, x.qs!.length, voir().duree]).toEqual([min, nb, min]);
      const y = await lesCartes(s, `l1:${r}`), q = (await s.qcmDuJ.commencer(y.id, 'J'))!;
      await repondre(s, q.id, 5);
      await s.qcmDuJ.terminer(y.id);
      expect((await jourJ(s, `l1:${r}`)).prev).toBe(min);
    }
  });
  it('un jour à venir a déjà la durée qu\'aura le J ; noté sur papier, il la garde ; sans question faite, celle d\'un J sans questions', async () => {
    const pret = async () => { const s = await ouvrir(annales(40), [doc()], F, cartes(30)); await ajouter(s, 'l1', 6, [0, 3], { 0: 67, 1: 67, 3: 67 } as never); return s; };
    const s = await pret(), p = s.tableau.aVenir(AUJ + 1).places.find((x) => x.prevue.id === 'l1:7')!;
    expect([p.prevue.duree, s.tableau.prevusLe([AUJ + 1]).minutes]).toEqual([85, 85]);
    s.e.t += JOUR;
    expect(s.tableau.liste().aujourdhui.find((e) => e.id === 'l1:7')!.duree).toBe(85);
    await s.tableau.fait('l1', 7, 67);
    expect((await jourJ(s, 'l1:7')).prev).toBe(85);
    const t = await pret();
    t.e.t += JOUR;
    await commencer(t, 'l1:7');
    const y = await lesCartes(t, 'l1:7');
    await t.qcmDuJ.commencer(y.id, 'J7'); await t.qcmDuJ.terminer(y.id);
    const j = await jourJ(t, 'l1:7');
    expect([j.q, j.prev]).toEqual([false, 60]);
  });
  it('autre matière : les mêmes dates, le même ordre et les mêmes heures avec ou sans questions', async () => {
    const x = { m: 'biomarqueurs', ch: 'chapitre:x' } as const;
    const plan = async (q: Question[]) => {
      const s = await ouvrir(q, [doc({ id: x.ch, m: x.m, titre: 'Sujet inventé' })], [fiche('v1', 'precedente', 3, 'Sujet inventé', { matiere: x.m, partie: 'Partie 1/1', pages: G.v1! })], []);
      await s.tableau.ajouter({ id: 'l1', m: x.m, chapitre: s.chapitre(x.m, 3)!, titre: '', j0: AUJ - 3, plage: [0, 3], dif: 'moyenne', long: 'moyenne', reponses: { 0: 67, 1: 67 } } as never);
      const l = s.tableau.liste();
      return { nb: [...l.aujourdhui, ...l.sansPlace].map((e) => s.tableau.questionsPrevues(e).length), heures: [l.aujourdhui.map((e) => [e.id, e.duree, e.place.debut, e.place.fin]), [1, 4, 11].map((d) => s.tableau.aVenir(AUJ + d).places.map((p) => [p.prevue.id, p.debut, p.fin]))] };
    };
    const avec = await plan(annales(40, x)), sans = await plan([]);
    expect([avec.nb.some((n) => n > 5), avec.heures]).toEqual([true, sans.heures]);
  });
  it('temps prévu : mes J avec questions et sans questions ne se mélangent pas', async () => {
    const s = await ouvrir(annales(8));
    await ajouter(s, 'l1', 3, [0, 3]);
    for (let i = 0; i < 4; i++) await s.ecrire([{ store: 'jours', put: { id: `z${i}:3`, ligne: `z${i}`, r: 3, etat: 'fait', d: AUJ - 1, ct: 'normal', prev: 60, ms: 20 * MIN, q: false } }, { store: 'lignes', put: { ...(await s.base.lire('lignes', 'l1')), id: `z${i}`, c: null, titre: `Autre ${i}`, pages: [] } as never }]);
    await s.relire();
    const duree = () => { const l = s.tableau.liste(); return [...l.aujourdhui, ...l.sansPlace].find((e) => e.id === 'l1:3')!; };
    expect(duree().reel).toBe(false); // un J avec questions : pas prévu avec des J sans questions
    s.q.questions = []; s.q.version++;
    expect(duree().reel).toBe(true);
  });
});

describe('ce que j\'ai déjà vu', () => {
  const PARTIES = [doc({ id: 'd1', partie: '1/2' }), doc({ id: 'd2', partie: '2/2' }), doc()];
  const QS = [...annales(5, { ch: 'd1' }, 'p'), ...annales(5, { ch: 'd2' }, 'd'), ...annales(5)];
  const de = (l: readonly string[] | undefined): string[] => [...new Set((l ?? []).map((q) => q.split(':')[2]![0]!))].sort();
  it('chapitre en deux CM : après le premier, seulement les questions de sa partie ; une fois la dernière page vue, toutes', async () => {
    const s = await ouvrir(QS, PARTIES, DEUX, []);
    await ajouter(s, 'l1', 3, [0, 1]);
    const c = s.chapitre('bca', 3)!;
    expect(QS.filter((q) => s.choix.possible(q)).map((q) => q.ch)).toEqual(Array(5).fill('d1'));
    expect(de(s.tableau.lien.depart('l1:3')!.donnees.qs)).toEqual(['p']); // ni l'autre partie, ni celles sans place
    await ajouter(s, 'l2', 1, [2, 3], {});
    expect(de(s.tableau.lien.depart('l1:3')!.donnees.qs)).toEqual(['p']); // le J0 du deuxième CM n'est pas fait
    await s.tableau.fait('l2', 0, 67);
    expect(QS.every((q) => s.choix.possible(q))).toBe(true);
    expect(de(s.tableau.lien.depart('l1:3')!.donnees.qs)).toContain('d');
    expect(s.tableau.vuDuChapitre(c).commencees.sort()).toEqual(['l1', 'l2']);
  });
  it('cours tardif : sans nouveau CM depuis 14 jours, le chapitre est fini même si sa fin n\'a pas été vue', async () => {
    const s = await ouvrir(annales(5), [doc()], DEUX, []);
    await ajouter(s, 'l1', 13, [0, 1], { 0: 67, 1: 67, 3: 67, 7: 67 } as never);
    expect(s.choix.possible(s.q.questions[0]!)).toBe(false);
    s.e.t += JOUR;
    expect(s.choix.possible(s.q.questions[0]!)).toBe(true);
  });
  it('une ligne regarde d\'abord ses pages', async () => {
    const s = await ouvrir(QS, PARTIES, DEUX, []);
    await ajouter(s, 'l1', 3, [0, 1]);
    await ajouter(s, 'l2', 3, [2, 3]);
    const debut = (j: string): string => s.choix.choisir(s.tableau.ligneDuJ(j)!, 3, { prev: 60, cartes: 0, relecture: false })[0]!.ch;
    expect([debut('l1:3'), debut('l2:3')]).toEqual(['d1', 'd2']);
  });
  it('« Pas encore vu » : elle sort sans compter, n\'est plus proposée, et revient après le CM suivant du chapitre', async () => {
    const s = await ouvrir(annales(3, { ch: 'd1' }, 'p'), PARTIES, DEUX, []);
    await ajouter(s, 'l1', 3, [0, 1]);
    const x = await commencer(s, 'l1:3');
    await s.revision.relu(x.id);
    const q = (await s.qcmDuJ.commencer(x.id, 'J3'))!, sortie = q.qs[1]!;
    await s.qcmDuJ.pasEncoreVu(q.id, sortie);
    expect([s.reponses.seance(q.id)!.qs.length, s.reponses.seance(q.id)!.pv]).toEqual([2, [sortie]]);
    await repondre(s, q.id, 2);
    await s.qcmDuJ.terminer(x.id);
    expect(s.reponses.toutes().map((r) => r.question)).not.toContain(sortie);
    expect(s.choix.possible(s.q.questions.find((y) => y.id === sortie)!)).toBe(false);
    await ajouter(s, 'l2', 0, [2, 3], {});
    await s.tableau.fait('l2', 0, 67);
    expect(s.choix.possible(s.q.questions.find((y) => y.id === sortie)!)).toBe(true);
  });
  it('jamais une colle, un EBC, un QE remplacé, une question sans lettres à cocher, ni une question d\'un autre chapitre', async () => {
    const serie = (t: 'colle' | 'ebc' | 'qe' | 'seance', id: string, ed = '2025-2026') => doc({ id, ed, titre: id, s: { t, n: 1, qs: false, video: false, titre: 'Lois fictives', partie: null } });
    const chap = { n: 3, par: 'moi' as const };
    const s = await ouvrir([
      question({ id: 'bca:colle:1', s: 'colle', ch: 'colle', chap } as never), question({ id: 'bca:ebc:1', s: 'ebc', ch: 'ebc', chap } as never), question({ id: 'bca:qe:vieux', s: 'qe', ch: 'qe1' }), question({ id: 'bca:qe:neuf', s: 'qe', ch: 'qe2' }),
      question({ id: 'bca:seance:ici', s: 'seance', ch: 'sea', chap } as never), question({ id: 'bca:seance:autre', s: 'seance', ch: 'sea', chap: { n: 8, par: 'moi' } } as never), question({ id: 'bca:seance:rien', s: 'seance', ch: 'sea' }), question({ id: 'bca:2025:x', rep: null, ch: 'chapitre:bca:lois' }),
    ], [doc(), serie('colle', 'colle'), serie('ebc', 'ebc'), serie('qe', 'qe1', '2024-2025'), serie('qe', 'qe2'), serie('seance', 'sea')]);
    await ajouter(s, 'l1', 3, [0, 3]);
    expect(s.tableau.lien.depart('l1:3')!.donnees.qs!.sort()).toEqual(['bca:qe:neuf', 'bca:seance:ici']);
  });
  it('enzymologie : une fois et demie plus de questions dans le J et dans « environ … questions », pas dans un autre chapitre de la même matière', async () => {
    const nb = async (titre: string): Promise<number[]> => {
      const s = await ouvrir(annales(40, { m: 'biomarqueurs', ch: 'chapitre:x' }), [doc({ id: 'chapitre:x', m: 'biomarqueurs', titre })], [fiche('v1', 'precedente', 3, titre, { matiere: 'biomarqueurs', partie: 'Partie 1/1', pages: G.v1! })], []);
      await s.tableau.ajouter({ id: 'l1', m: 'biomarqueurs', chapitre: s.chapitre('biomarqueurs', 3)!, titre: '', j0: AUJ - 30, plage: [0, 3], dif: 'moyenne', long: 'moyenne', reponses: { 0: 67, 1: 67, 3: 67, 7: 67, 14: 67 } } as never);
      const e = s.tableau.liste().aujourdhui.find((x) => x.id === 'l1:30')!;
      return [s.tableau.questionsPrevues(e).length, s.tableau.lien.depart('l1:30')!.donnees.qs!.length];
    };
    const [a, b] = [await nb('Enzymologie'), await nb('Sujet inventé')];
    expect(b[0]).toBeLessThanOrEqual(20);
    expect([a[0], a[1], b[1]]).toEqual([Math.min(30, Math.round(1.5 * b[0]!)), a[0], b[0]]);
    expect(a[0]).toBeGreaterThan(20);
  });
  it('« annales sans J pour les faire » : seulement quand il y en a plus que de places, et jamais pour un chapitre pas vu', async () => {
    const s = await ouvrir(annales(90)), c = s.chapitre('bca', 3)!;
    expect(s.choix.sansJ(c)).toBe(0);
    await ajouter(s, 'l1', 3, [0, 3]);
    expect(s.choix.sansJ(c)).toBe(4); // BioCell, × 1,5 : J3 de 45 min : 11 → 17 ; J7 et J14 de 60 min : 14 → 21 ; J30 de 75 min : 18 → 27 ; 86 places
    s.q.questions = annales(10); s.q.version++;
    expect(s.choix.sansJ(c)).toBe(0);
  });
});

describe('le score', () => {
  const libre = async (s: S, n: number, juste: boolean): Promise<void> => { const q = (await s.reponses.commencer({ m: 'bca', titre: 'Libre', doc: null, questions: s.q.questions.slice(0, n), mode: 'fin' }))!; await repondre(s, q.id, n, juste); await s.reponses.finir(q.id); };
  it('la note la plus récente des deux, J ou séance libre ; le J passé garde la sienne', async () => {
    const s = await ouvrir(annales(12), [doc()], F, []);
    await ajouter(s, 'l1', 3, [0, 3]);
    const score = () => s.tableau.vue(s.tableau.ligne('l1')!).etat.score, x = await commencer(s, 'l1:3');
    await s.revision.relu(x.id);
    const q = (await s.qcmDuJ.commencer(x.id, 'J3'))!;
    await repondre(s, q.id, 5);
    await s.qcmDuJ.terminer(x.id);
    const apresJ = score()!, avant = JSON.stringify(await jourJ(s, 'l1:3'));
    s.e.t += 10 * MIN;
    await libre(s, 5, false);
    expect(score()!).toBeLessThan(apresJ);
    expect(JSON.stringify(await jourJ(s, 'l1:3'))).toBe(avant);
    s.e.t += 10 * MIN;
    await libre(s, 4, true); // moins de 5 questions : rien ne change
    expect(score()!).toBeLessThan(apresJ);
    s.e.t += 10 * MIN;
    await libre(s, 6, true);
    expect(score()).toBe(apresJ);
  });
  it('une séance libre de 5 questions ou plus compte comme du travail dans la couleur du tableau ; de 4, non', async () => {
    const s = await ouvrir(annales(8), [doc()], F, []);
    await ajouter(s, 'l1', 12, [0, 3]);
    const age = () => s.tableau.vue(s.tableau.ligne('l1')!).fraicheur, avant = JSON.stringify(age());
    await libre(s, 4, true);
    expect(JSON.stringify(age())).toBe(avant);
    await libre(s, 5, true);
    expect(JSON.stringify(age())).not.toBe(avant);
  });
});
