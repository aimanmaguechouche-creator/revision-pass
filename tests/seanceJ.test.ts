// Étape 12, livraison 2 : faire un J dans le site, sur une vraie base (fake-indexeddb), avec le vrai tableau et la vraie révision. Textes fictifs.
import { describe, expect, it } from 'vitest';
import type { Carte } from '../src/domain/flashcards';
import type { FichierSuivi } from '../src/domain/chapitres';
import type { JourJ, Rang, Reponses } from '../src/domain/methodeJ';
import { jourRevision, type Maitrise } from '../src/domain/revision';
import type { Cible, Seance } from '../src/domain/seance';
import { carteDe } from './aides/cartes';
import { evenementsVoulus } from '../src/services/planAgenda';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const G: Record<string, string[]> = { v1: ['va', 'vb', 'vc', 'vd'], n1: ['va', 'vb', 'vc', 'vd'], z1: ['ya', 'yb', 'yc'], b5: ['ba', 'bb'], b4: ['ca', 'cb'] };
const f = (id: string, annee: 'courante' | 'precedente' | 'ancienne' = 'precedente', plus = {}): FichierSuivi => fiche(id, annee, 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: G[id]!, ...plus });
const T = Date.parse('2027-01-12T18:00:00Z'), MIN = 60_000, H = 60 * MIN, JOUR = 24 * H; // mardi 12 janvier 2027, 19 h
const AUJ = jourRevision(T);
type S = Awaited<ReturnType<typeof site>>;
// `n` cartes par page de v1 (pages 2 à 5) : « p2-1 », « p2-2 »…
const cartes = (n: number, plus: Partial<Carte> = {}): Carte[] => [2, 3, 4, 5].flatMap((page) => Array.from({ length: n }, (_, i) => { const c = carteDe(`p${page}-${i + 1}`, { chapitre: 3, ...plus }); return { ...c, source: { ...c.source, fichier: 'v1', md5: 'md5-v1', page } }; }));
async function ouvrir(l: Carte[] = cartes(2), fichiers = [f('v1')]): Promise<S> {
  const s = await site({ fichiers, graines: G, tableau: true });
  s.e.travaille = false;
  if (l.length) await s.ecrire(l.map((c) => ({ store: 'flashcards', put: c as never })));
  return s;
}
const ajouter = (s: S, id: string, avant: number, plage: [number, number] | null, reponses?: Reponses) => s.tableau.ajouter({ id, m: 'bca', chapitre: plage ? s.chapitre('bca', 3)! : null, titre: plage ? '' : 'Cours sans fiche', j0: AUJ - avant, plage, dif: 'moyen', long: 'moyenne', ...(reponses ? { reponses } : {}) });
const cible = (j: string): Cible => ({ g: 'j', m: 'bca', c: null, p: null, j });
const commencer = async (s: S, j: string): Promise<Seance> => { const x = await s.revision.commencer(cible(j)); if (!x) throw new Error(`${j} pas commencé`); return x; };
const repondre = async (s: S, j: string, n: Maitrise, ms = MIN): Promise<Seance> => { const x = s.revision.seanceJ(j)!; s.e.t += ms; const r = await s.revision.repondre(x.seance.id, x.reste[0]!, n, ms); if (!r) throw new Error('réponse refusée'); return r; };
const jours = async (s: S): Promise<string[]> => (await s.base.lireTout('jours')).map((j) => `${String(j.id)} ${String(j.etat)}`).sort();
const jour = async (s: S, id: string): Promise<JourJ> => (await s.base.lire('jours', id)) as unknown as JourJ;
const FAITS = { 0: 67, 1: 67 } as const;

describe('faire un J', () => {
  it('Google Agenda : l\'heure d\'un J fait dans le site est celle de sa séance ; noté à la main, aucune heure', async () => {
    const s = await ouvrir();
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    await commencer(s, 'l1:1');
    for (let k = 0; k < 4; k++) await repondre(s, 'l1:1', 3, 5 * MIN); // de 19 h à 19 h 20
    await ajouter(s, 'l2', 0, null);
    await s.tableau.fait('l2', 0, 67);
    const v = evenementsVoulus({ tableau: s.tableau, heuresDuJ: s.revision.heuresDuJ, eclairsFaits: s.revision.eclairsFaits, eclair: () => null, nomMatiere: (m) => m });
    expect(v.filter((x) => x.fait && x.jour === AUJ).map((x) => [x.objet, x.heures, x.sansHeure ?? false, x.titre])).toEqual([['l1:1', { debut: 19 * 60, fin: 19 * 60 + 20 }, false, '✓ J1 · Lois fictives (p. 2 et 3)'], ['l2:0', null, true, '✓ J0 · Cours sans fiche']]);
    expect([s.revision.heuresDuJ('l1:1', AUJ + 1), s.revision.heuresDuJ('l2:0', AUJ)]).toEqual([null, null]);
  });
  it('Google Agenda : deux lignes du même chapitre ont chacune leurs pages dans le titre, à faire, faites, ou en renfort', async () => {
    const s = await ouvrir();
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    await ajouter(s, 'l2', 0, [2, 3]);
    const titres = (): string[] => evenementsVoulus({ tableau: s.tableau, heuresDuJ: s.revision.heuresDuJ, eclairsFaits: s.revision.eclairsFaits, eclair: () => null, nomMatiere: (m) => m }).map((x) => `${x.objet} ${x.titre}`);
    expect(titres()).toEqual(expect.arrayContaining(['l1:0 ✓ J0 · Lois fictives (p. 2 et 3)', 'l1:1 J1 · Lois fictives (p. 2 et 3)', 'l2:0 J0 · Lois fictives (p. 4 et 5)', 'l2:1 J1 · Lois fictives (p. 4 et 5)']));
    await s.tableau.fait('l1', 1, 67);
    s.e.t += 6 * 24 * 60 * MIN;
    const seance = await commencer(s, 'l1:7');
    const v = () => evenementsVoulus({ tableau: s.tableau, heuresDuJ: s.revision.heuresDuJ, eclairsFaits: s.revision.eclairsFaits, eclair: () => null, enSeance: s.revision.enSeance, nomMatiere: (m) => m }).find((x) => x.objet === 'l1:7')!;
    expect([seance.j, v().commence]).toEqual(['l1:7', true]);
    s.e.t += 119 * MIN;
    expect(v().commence).toBe(true);
    s.e.t += MIN; // quittée depuis 2 h : l'événement suit de nouveau le plan
    expect(v().commence).toBeUndefined();
    await s.tableau.fait('l1', 7, 0); // mal passé : un renfort suit
    expect([v().commence, v().couleur]).toEqual([undefined, '8']);
    expect(titres()).toEqual(expect.arrayContaining(['l1:7 ✓ J7 (+ J3) · Lois fictives (p. 2 et 3)', 'l1:R7 Renfort J7 · Lois fictives (p. 2 et 3)']));
  });
  it('J1 : ses cartes par tours, coché tout seul à la dernière carte réussie, puis ressenti ; tout est dans la base', async () => {
    const s = await ouvrir();
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    const x = await commencer(s, 'l1:1');
    expect(x).toMatchObject({ g: 'j', l: 'l1', j: 'l1:1', ct: 'normal', prev: 30, file: ['p2-1', 'p2-2', 'p3-1', 'p3-2'] });
    expect(x.rl).toBeUndefined();
    for (const n of [3, 1, 4, 3] as const) await repondre(s, 'l1:1', n);
    expect(await jours(s)).toEqual(['l1:0 fait']);
    expect(await s.revision.refaire(x.id, 1, MIN)).toMatchObject({ tour: 2, file: ['p2-2'] });
    expect((await repondre(s, 'l1:1', 3)).fin).not.toBeNull();
    // App fermée ici, avant le ressenti : le J est déjà fait.
    await s.relire();
    expect(await jour(s, 'l1:1')).toEqual({ id: 'l1:1', ligne: 'l1', r: 1, etat: 'fait', d: AUJ, s: null, f: [3, 4], ct: 'normal', prev: 30, ms: 6 * MIN, t: 2, q: false });
    expect(s.tableau.sansRessenti().map((y) => y.jour.id)).toEqual(['l1:1']);
    await s.tableau.corrigerRessenti('l1', 1, 100);
    await s.tableau.corrigerTemps('l1:1', 9);
    expect(await jour(s, 'l1:1')).toMatchObject({ s: 100, ms: 9 * MIN, f: [3, 4] });
    expect(s.tableau.vue(s.tableau.ligne('l1')!).etat.score).toBe(85); // 0,6 × 75 + 0,4 × 100
    expect([s.tableau.sansRessenti(), s.revision.seanceJ('l1:1'), s.revision.aReprendre()]).toEqual([[], null, []]);
    expect((await s.base.lireTout('seances')).find((y) => y.id === x.id)).not.toHaveProperty('tous');
  });
  it('l\'heure de fin compte pour la pause du J suivant ; séances enchaînées ajoutées ; après réouverture aussi', async () => {
    const s = await ouvrir();
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    await ajouter(s, 'l2', 1, [2, 3], { 0: 67 });
    expect(s.revision.travailFini()).toBeNull();
    await commencer(s, 'l1:1');
    for (let i = 0; i < 4; i++) await repondre(s, 'l1:1', 3, 12 * MIN);
    expect(s.revision.travailFini()).toEqual({ minutes: 48, fin: 19 * 60 + 48 });
    s.e.t += 2 * MIN;
    await commencer(s, 'l2:1');
    expect(s.revision.travailFini()).toMatchObject({ minutes: 48 }); // pas encore finie
    for (let i = 0; i < 4; i++) await repondre(s, 'l2:1', 3, 11 * MIN);
    await s.relire();
    expect(s.revision.travailFini()).toEqual({ minutes: 92, fin: 20 * 60 + 34 });
    s.e.t += JOUR;
    expect(s.revision.travailFini()).toBeNull();
  });
  it('fin de séance et J dans le même bloc : une panne d\'écriture ne laisse ni l\'un ni l\'autre, et la même réponse repart', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 1, [0, 0], { 0: 67 });
    await commencer(s, 'l1:1');
    s.e.panneJ = () => { throw new Error('coupé'); };
    await expect(repondre(s, 'l1:1', 3)).rejects.toThrow('coupé');
    s.e.panneJ = null;
    await s.relire();
    expect([await jours(s), s.revision.historique('p2-1'), s.revision.seanceJ('l1:1')!.reste]).toEqual([['l1:0 fait'], [], ['p2-1']]);
    await repondre(s, 'l1:1', 3);
    expect(await jours(s)).toEqual(['l1:0 fait', 'l1:1 fait']);
  });
  it('double appui sur « Commencer », sur une réponse, sur « Fait » : une seule séance, un seul J', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 1, [0, 0], { 0: 67 });
    const [a, b] = await Promise.all([s.revision.commencer(cible('l1:1')), s.revision.commencer(cible('l1:1'))]);
    expect([a !== null, b]).toEqual([true, null]);
    const r = await Promise.all([s.revision.repondre(a!.id, 'p2-1', 3, 1), s.revision.repondre(a!.id, 'p2-1', 3, 1), s.tableau.fait('l1', 1, 33)].map((p) => p.catch(() => 'refusé')));
    expect(r.filter((x) => x !== null && x !== 'refusé')).toHaveLength(1);
    expect(await jours(s)).toEqual(['l1:0 fait', 'l1:1 fait']);
    expect(await s.revision.commencer(cible('l1:1'))).toBeNull();
  });
  it('app fermée au milieu, puis reprise : même carte, même contenu, même quand le score change entre-temps', async () => {
    const s = await ouvrir();
    await ajouter(s, 'l1', 3, [0, 1], { 0: 0, 1: 0 });
    const x = await commencer(s, 'l1:3');
    expect(x).toMatchObject({ ct: 'complet', prev: 56, rl: { d: null, ms: 0, f: false } });
    expect(await s.revision.repondre(x.id, 'p2-1', 3, 1)).toBeNull(); // la relecture d'abord
    await s.revision.relire(x.id);
    s.e.t += 25 * MIN;
    await s.relire(); // app quittée pendant la relecture : le temps court
    await s.revision.relu(x.id);
    await repondre(s, 'l1:3', 3);
    await s.tableau.corrigerRessenti('l1', 1, 100);
    s.e.t += JOUR; // le lendemain : en retard, encore à faire
    await s.relire();
    expect(s.revision.seanceJ('l1:3')).toMatchObject({ seance: { id: x.id, ct: 'complet', prev: 56 }, reste: ['p2-2', 'p3-1', 'p3-2'] });
    expect(s.tableau.liste().aujourdhui[0]).toMatchObject({ r: 3, contenu: 'complet', depart: 56, commence: true });
    for (let i = 0; i < 3; i++) await repondre(s, 'l1:3', 3);
    expect(await jour(s, 'l1:3')).toMatchObject({ ct: 'complet', prev: 56, ms: 29 * MIN, d: AUJ + 1, f: [4, 4] });
  });
  it('commencé avant 4 h, fini après : compte pour la veille, même si le J suivant vient d\'arriver', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 6, [0, 1], { 0: 67, 1: 67 }); // J3 pas fait ; le J7 arrive le 13
    s.e.t = Date.parse('2027-01-13T02:50:00Z'); // 3 h 50 : encore le 12
    await commencer(s, 'l1:3');
    await repondre(s, 'l1:3', 3);
    s.e.t += 20 * MIN;
    expect(s.tableau.aujourdhui()).toBe(AUJ + 1);
    expect(s.revision.seancesJ().map((x) => x.seance.j)).toEqual(['l1:3']);
    await repondre(s, 'l1:3', 3);
    expect(await jour(s, 'l1:3')).toMatchObject({ etat: 'fait', d: AUJ, f: [2, 2] });
    expect(s.tableau.vue(s.tableau.ligne('l1')!).etat.seance).toMatchObject({ r: 7, regroupes: [] });
  });
  it('le J suivant arrive, séance pas finie : elle ne se reprend plus, le J suivant la regroupe ; les réponses restent', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 3, [0, 1], FAITS);
    const x = await commencer(s, 'l1:3');
    await repondre(s, 'l1:3', 3);
    s.e.t += 4 * JOUR;
    expect([s.revision.seanceJ('l1:3'), await s.revision.repondre(x.id, 'p3-1', 3, 1), await s.revision.terminerJ(x.id)]).toEqual([null, null, null]);
    const y = await commencer(s, 'l1:7');
    expect(s.revision.seance(x.id)!.fin).not.toBeNull();
    while (s.revision.seanceJ('l1:7')) await repondre(s, 'l1:7', 4);
    expect(y.file).toHaveLength(2);
    expect((await jours(s)).slice(2)).toEqual(['l1:3 regroupe', 'l1:7 fait', 'l1:R7 prevu']);
  });
  it('« Terminer » à chaque moment : refusé tant qu\'une carte n\'a pas été vue, accepté ensuite', async () => {
    for (let vues = 0; vues <= 3; vues++) {
      const s = await ouvrir(cartes(1));
      await ajouter(s, 'l1', 1, [0, 2], { 0: 67 });
      const x = await commencer(s, 'l1:1');
      for (let i = 0; i < vues; i++) await repondre(s, 'l1:1', 1);
      const fini = await s.revision.terminerJ(x.id, MIN);
      expect([vues, fini !== null, (await jours(s)).length]).toEqual([vues, vues === 3, vues === 3 ? 2 : 1]);
      if (vues < 3) expect(await s.revision.terminer(x.id)).toBeNull();
      if (vues) expect(vues === 3 ? await jour(s, 'l1:1') : s.revision.seanceJ('l1:1')!.reste.length).toEqual(vues === 3 ? expect.objectContaining({ f: [0, 3], t: 1, ms: 4 * MIN }) : 3 - vues);
    }
    const s = await ouvrir(cartes(1)); // au milieu du tour 2
    await ajouter(s, 'l1', 1, [0, 2], { 0: 67 });
    const x = await commencer(s, 'l1:1');
    for (let i = 0; i < 3; i++) await repondre(s, 'l1:1', 1);
    await s.revision.refaire(x.id, 1);
    await repondre(s, 'l1:1', 3);
    expect((await s.revision.terminerJ(x.id))?.fin).not.toBeNull();
  });
});

describe('sans mélange', () => {
  it('séance de J, séance libre et deux CM de la même partie : chacun sa place', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    await ajouter(s, 'l2', 1, [2, 3], { 0: 67 });
    const libre: Cible = { g: 'chapitre', m: 'bca', c: 3, p: null };
    const a = await commencer(s, 'l1:1'), c = (await s.revision.commencer(libre))!, b = await commencer(s, 'l2:1');
    expect([a.file, b.file, c.file.length]).toEqual([['p2-1', 'p3-1'], ['p4-1', 'p5-1'], 4]);
    await repondre(s, 'l1:1', 3);
    expect([s.revision.seanceJ('l1:1')!.seance.id, s.revision.seanceJ('l2:1')!.seance.id, s.revision.enCours(libre)!.seance.id]).toEqual([a.id, b.id, c.id]);
    expect([s.revision.seanceJ('l2:1')!.place.faits, s.revision.enCours(libre)!.place.faits]).toEqual([0, 0]);
    expect(s.revision.aReprendre().map((x) => x.seance.id)).toEqual([c.id]);
    await repondre(s, 'l1:1', 3);
    expect(await jours(s)).toEqual(['l1:0 fait', 'l1:1 fait', 'l2:0 fait']);
    // Finir la séance libre ne coche aucun J.
    while (s.revision.enCours(libre)) await s.revision.repondre(c.id, s.revision.enCours(libre)!.reste[0]!, 4, 1);
    expect(await jours(s)).toHaveLength(3);
    expect(s.revision.seanceJ('l2:1')).not.toBeNull();
  });
  it('« Annuler la dernière réponse » après la fin : la carte, la place et le J reviennent ensemble ; impossible si le tableau a avancé', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 7, [0, 1], FAITS);
    await commencer(s, 'l1:7');
    await repondre(s, 'l1:7', 3);
    const avant = await jours(s);
    await repondre(s, 'l1:7', 3);
    expect(await jours(s)).toEqual(['l1:0 fait', 'l1:1 fait', 'l1:3 regroupe', 'l1:7 fait', 'l1:R7 prevu']);
    await s.tableau.corrigerRessenti('l1', 7, 67);
    await s.relire();
    expect((await s.revision.annuler())?.fin).toBeNull();
    expect([await jours(s), s.revision.historique('p3-1'), s.revision.seanceJ('l1:7')!.reste]).toEqual([avant, [], ['p3-1']]);
    await repondre(s, 'l1:7', 3);
    await s.tableau.annuler('l1', 'l1:7'); // annulé dans le Planning, puis noté fait à la main
    await s.tableau.fait('l1', 7, 33);
    expect(s.revision.annulable()).toBeNull();
    expect(await jour(s, 'l1:7')).toMatchObject({ s: 33 });
    expect((await jour(s, 'l1:7')).ms).toBeUndefined();
  });
});

describe('renforts et J sans carte', () => {
  const avecRenfort = async (score: 0 | 67 | 100, l = cartes(2)): Promise<S> => {
    const s = await ouvrir(l);
    await ajouter(s, 'l1', 7, null, FAITS);
    await s.tableau.fait('l1', 7, score);
    await s.tableau.corriger('l1', { chapitre: s.chapitre('bca', 3)!, plage: [0, 3] });
    s.e.t += 4 * JOUR; // samedi 16
    return s;
  };
  it('10 et 20 min : au chronomètre, faits à la réponse qui dépasse ; toutes les cartes réussies avant : faits aussi', async () => {
    const s = await avecRenfort(67);
    expect(s.revision.seanceJ('l1:R7')).toBeNull();
    const x = await commencer(s, 'l1:R7');
    expect(x).toMatchObject({ ct: 'normal', prev: 20, max: 20 });
    expect((await repondre(s, 'l1:R7', 1, 19 * MIN)).fin).toBeNull();
    expect((await repondre(s, 'l1:R7', 3, 2 * MIN)).fin).not.toBeNull();
    expect(await jour(s, 'l1:R7')).toMatchObject({ etat: 'fait', ms: 21 * MIN, prev: 20, f: [1, 8] });
    expect((await jour(s, 'l1:R7')).s).toBeUndefined(); // le ressenti du J reste le bon, il n'est pas redemandé
    expect(s.tableau.sansRessenti()).toEqual([]);
    const c = await avecRenfort(100, cartes(1, { etoiles: 1 }));
    expect(await commencer(c, 'l1:R7')).toMatchObject({ ct: 'court', max: 10 });
    for (let i = 0; i < 4; i++) await repondre(c, 'l1:R7', 3);
    expect(await jour(c, 'l1:R7')).toMatchObject({ etat: 'fait', ms: 4 * MIN });
  });
  it('30 min : comme un J complet, relecture puis toutes les cartes, sans chronomètre', async () => {
    const s = await avecRenfort(0);
    const x = await commencer(s, 'l1:R7');
    expect(x).toMatchObject({ ct: 'complet', prev: 30, rl: { f: false } });
    expect([x.max, x.file.length]).toEqual([undefined, 8]);
    await s.revision.relire(x.id); s.e.t += 10 * MIN; await s.revision.relu(x.id);
    expect((await repondre(s, 'l1:R7', 3, 45 * MIN)).fin).toBeNull();
  });
  it('aucune carte (cours sans fiche) : relecture, « Fait », ressenti ; pareil pour un renfort', async () => {
    const s = await ouvrir([]);
    await ajouter(s, 'l1', 7, null, FAITS);
    const x = await commencer(s, 'l1:7');
    expect(x).toMatchObject({ file: [], rl: { d: null } });
    expect(await s.revision.terminerJ(x.id)).toBeNull();
    await s.revision.relire(x.id);
    expect(await s.revision.relire(x.id)).toBeNull(); // un second appui ne remet pas l'heure à zéro
    s.e.t += 40 * MIN;
    expect((await s.revision.relu(x.id))!.fin).not.toBeNull();
    expect(await s.revision.relu(x.id)).toBeNull();
    expect(await jour(s, 'l1:7')).toMatchObject({ etat: 'fait', f: null, s: null, ms: 40 * MIN });
    await s.tableau.corrigerRessenti('l1', 7, 33);
    expect(s.tableau.vue(s.tableau.ligne('l1')!).etat.score).toBe(33);
    s.e.t += 4 * JOUR;
    const y = await commencer(s, 'l1:R7');
    await s.revision.relu(y.id); // déjà relu
    expect(await jour(s, 'l1:R7')).toMatchObject({ etat: 'fait', ms: 0 });
  });
});

describe('le cours change pendant un J commencé', () => {
  it('ligne supprimée : plus rien ne s\'écrit ; restaurée : je reprends au même endroit', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    const x = await commencer(s, 'l1:1');
    await repondre(s, 'l1:1', 3);
    await s.tableau.supprimer('l1');
    await s.relire();
    expect(s.revision.voir(x.id)!.j).toBe('supprime');
    expect(await s.revision.repondre(x.id, 'p3-1', 3, 1)).toBeNull();
    expect([await s.revision.terminerJ(x.id), await s.revision.terminer(x.id), await jours(s), s.revision.historique('p3-1')]).toEqual([null, null, [], []]);
    await s.revision.commencer({ g: 'matiere', m: 'bca', c: null, p: null }); // une autre séance ne la ferme pas
    await s.tableau.restaurer('lignes:l1');
    expect(s.revision.seanceJ('l1:1')).toMatchObject({ seance: { id: x.id }, reste: ['p3-1'] });
    await repondre(s, 'l1:1', 3);
    expect(await jours(s)).toEqual(['l1:0 fait', 'l1:1 fait']);
  });
  it('fiche de l\'année arrivée au milieu, mêmes pages ou tout autres : le J finit avec ses cartes, son score ne tombe pas à zéro', async () => {
    for (const nouvelle of ['n1', 'z1']) {
      const s = await ouvrir(cartes(1));
      await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
      await commencer(s, 'l1:1');
      await repondre(s, 'l1:1', 3);
      await s.arrivee(f(nouvelle, 'courante'));
      await s.relire();
      expect(s.revision.seanceJ('l1:1')!.reste, nouvelle).toEqual(['p3-1']);
      await repondre(s, 'l1:1', 3);
      expect(await jour(s, 'l1:1'), nouvelle).toMatchObject({ etat: 'fait', f: [2, 2] });
      expect(await jours(s)).toEqual(['l1:0 fait', 'l1:1 fait']);
    }
  });
  it('cartes toutes refaites pendant le J : jamais coché tout seul, c\'est moi qui décide', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    const x = await commencer(s, 'l1:1');
    await repondre(s, 'l1:1', 3);
    await s.ecrire(cartes(1).map((c) => ({ store: 'flashcards', put: { ...c, etat: 'archivee' } as never })));
    expect(s.revision.seanceJ('l1:1')).toMatchObject({ reste: [], revoir: [] });
    expect(await jours(s)).toEqual(['l1:0 fait']);
    expect((await s.revision.terminerJ(x.id))?.fin).not.toBeNull();
    expect(await jours(s)).toEqual(['l1:0 fait', 'l1:1 fait']);
  });
});

describe('temps réel, saisie du soir, simulation', () => {
  it('« Déjà relu » : la relecture n\'est pas dans le temps, donc ce J ne sert pas à la prévision, sauf si je corrige son temps', async () => {
    const s = await ouvrir([]);
    for (const [i, id] of ['a', 'b', 'c'].entries()) {
      const p = 2 + i;
      const c = carteDe(`c${p}`, { chapitre: 3 });
      await s.ecrire([{ store: 'flashcards', put: { ...c, source: { ...c.source, fichier: 'v1', md5: 'md5-v1', page: p } } as never }]);
      await ajouter(s, id, 0, [i, i]);
      const x = await commencer(s, `${id}:0`);
      await s.revision.relu(x.id); // sans « Relire la fiche » : lue sur papier
      await repondre(s, `${id}:0`, 3, 8 * MIN);
    }
    await ajouter(s, 'd', 0, null);
    expect(await jour(s, 'a:0')).toMatchObject({ ms: 8 * MIN, sr: true });
    expect(s.tableau.liste().aujourdhui[0]).toMatchObject({ duree: 90, reel: false });
    for (const id of ['a', 'b', 'c']) await s.tableau.corrigerTemps(`${id}:0`, 60);
    expect(await jour(s, 'a:0')).not.toHaveProperty('sr');
    expect(s.tableau.liste().aujourdhui[0]).toMatchObject({ duree: 60, reel: true });
  });
  it('la prévision apparaît à la 3ᵉ mesure', async () => {
    const s = await ouvrir([]);
    const duree = (): unknown => { const e = s.tableau.liste().aujourdhui.find((x) => x.ligne.id === 'l9')!; return [e.duree, e.depart, e.reel]; };
    await ajouter(s, 'l9', 1, null, { 0: 67 });
    for (const [i, min] of [14, 18, 12].entries()) {
      expect(duree()).toEqual([30, 30, false]);
      await ajouter(s, `l${i}`, 1, null, { 0: 67 });
      const x = await commencer(s, `l${i}:1`);
      await s.revision.relire(x.id); s.e.t += min * MIN; await s.revision.relu(x.id);
    }
    expect(duree()).toEqual([14, 30, true]);
  });
  it('plusieurs J hors du site en un seul bloc, sans temps ; un J déjà fait n\'est pas réécrit', async () => {
    const s = await ouvrir([]);
    for (const id of ['l1', 'l2', 'l3']) await ajouter(s, id, 1, null, { 0: 67 });
    await s.tableau.fait('l3', 1, 0);
    const l = ['l1', 'l2', 'l3'].map((id) => ({ id, r: 1 as Rang, renfort: false, s: 100 as const }));
    expect(await s.tableau.saisir(l)).toBe(2);
    expect([(await jour(s, 'l3:1')).s, (await jour(s, 'l1:1')).s, 'ms' in (await jour(s, 'l1:1')), await s.tableau.saisir(l)]).toEqual([0, 100, false, 0]);
  });
  it('un J d\'un autre jour ne se commence pas ; simuler ne change rien', async () => {
    const s = await ouvrir(cartes(1));
    await ajouter(s, 'l1', 1, [0, 1], { 0: 67 });
    const avant = JSON.stringify([await jours(s), await s.base.lireTout('seances')]);
    expect(s.tableau.liste(AUJ + 2).aujourdhui.map((e) => e.r)).toEqual([3]);
    expect([await s.revision.commencer(cible('l1:3')), await s.revision.commencer(cible('l1:0')), await s.revision.commencer(cible('l1:R1')), await s.revision.commencer(cible('zz:1'))]).toEqual([null, null, null, null]);
    expect(JSON.stringify([await jours(s), await s.base.lireTout('seances')])).toBe(avant);
  });
});
