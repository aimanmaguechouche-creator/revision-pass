// Étape 12, livraison 2 : les règles pour faire un J (docs/etape-12-preparation-v3.md, points 3.4, 3.7, 3.9, 3.10 et 7). Cartes fictives.
import { planDuJour } from '../src/domain/placement';
import { describe, expect, it } from 'vitest';
import { cartesDuJ, corrigerMinutes, couleurDe, fraicheur, lireIdJ, prevision, relecturePrevue, scoreChapitre, texteFraicheur, type JourMesure } from '../src/domain/faireJ';
import { contenuPour, dureeJ, etatLigne, finirJ, finirRenfort, idJ, idRenfort, lireReglesJ, listeDuJour, reglesJParDefaut, scoreDe, scoreLigne, tailleRenfort, type JourJ, type Ligne, type Rang, type Ressenti } from '../src/domain/methodeJ';
import { jourDe, plages, VACANCES_PAR_DEFAUT, type Entree } from '../src/domain/revision';
import { lireReglagesTableau, reglagesTableauParDefaut } from '../src/domain/tableau';
import { analyserAncre, ancreDe } from '../src/domain/routes';
import { carteDe } from './aides/cartes';

const J = (x: string): number => { const [d, m] = x.split('/'); return jourDe(`${Number(m) > 8 ? 2026 : 2027}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`)!; };
const V = plages(VACANCES_PAR_DEFAUT);
const ligne = (id: string, j0: string, x: Partial<Ligne> = {}): Ligne => ({ id, m: 'bca', c: 1, titre: id, j0: J(j0), pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: false, cree: 0, ...x });
const mesure = (n: number, min: number, x: Partial<JourMesure> = {}): JourMesure => ({ id: `l${n}:${x.r ?? 1}`, ligne: `l${n}`, r: 1, etat: 'fait', d: 100 + n, ms: min * 60_000, prev: 30, q: false, m: 'bca', ...x });

describe('score, contenu et renfort', () => {
  it('tous les cas du score', () => {
    expect(scoreDe({ f: [12, 40], s: 33 })).toBe(31);
    expect(scoreDe({ f: [26, 40], s: 67 })).toBe(66);
    expect(scoreDe({ f: [26, 40], s: 67, n: 70 })).toBe(67);
    expect(scoreDe({ f: [26, 40], s: 67, n: 70, colle: 2 })).toBe(57);
    expect(scoreDe({ f: [26, 40], s: 67, n: 70, colle: 9 })).toBe(47); // 20 points au plus
    expect(scoreDe({ f: [0, 40], s: 0, colle: 2 })).toBe(0);
    expect([scoreDe({ s: 67 }), scoreDe({ f: [1, 4] }), scoreDe({ n: 40, s: 100 }), scoreDe({ f: null, s: null }), scoreDe({ f: [0, 0], s: 33 })]).toEqual([67, 25, 60, null, 33]);
    expect([scoreChapitre([31, 66, null]), scoreChapitre([null]), scoreChapitre([])]).toEqual([49, null, null]);
  });
  it('seuils du contenu : 59,4 ; 59,5 ; 79,4 ; 79,5, comparés au score affiché', () => {
    const x = [594, 595, 794, 795].map((n) => scoreDe({ f: [n, 1000] }));
    expect(x).toEqual([59, 60, 79, 80]);
    expect(x.map((s) => contenuPour(7, s))).toEqual(['complet', 'normal', 'normal', 'court']);
    expect(x.map((s) => tailleRenfort(s))).toEqual([30, 20, 20, 10]);
  });
  it('contenu et durée fixés au départ : un score qui change pendant le J ne les change plus', () => {
    const l = ligne('a', '4/1');
    const jours: JourJ[] = [{ id: idJ('a', 0), ligne: 'a', r: 0, etat: 'fait', d: J('4/1'), s: 33, f: [1, 10] }, { id: idJ('a', 1), ligne: 'a', r: 1, etat: 'fait', d: J('5/1'), s: 100, f: [10, 10] }];
    expect(finirJ(l, jours, J('7/1'), V, { s: null, f: [9, 10] })![0]).toMatchObject({ ct: 'court', prev: 34 });
    expect(finirJ(l, jours, J('7/1'), V, { s: null, f: [9, 10], ct: 'complet', prev: 56, ms: 1, t: 2, q: false })![0]).toEqual({ id: 'a:3', ligne: 'a', r: 3, etat: 'fait', d: J('7/1'), s: null, f: [9, 10], ct: 'complet', prev: 56, ms: 1, t: 2, q: false });
  });
  it('cours A et C du point 7 : scores, contenus, renforts, avec le temps réel', () => {
    const l = ligne('A', '4/1');
    let jours: JourJ[] = [];
    const poser = (x: JourJ[] | null): void => { jours = [...jours.filter((j) => !x!.some((y) => y.id === j.id)), ...x!]; };
    const fait = (jour: string, f: [number, number] | null, s: Ressenti): void => poser(finirJ(l, jours, J(jour), V, { f, s, ms: 1_000_000 }));
    fait('4/1', null, 67); fait('5/1', [12, 40], 33);
    expect([scoreLigne(jours), fraicheur(jours, [], J('11/1'), V)]).toEqual([31, { jour: J('5/1'), n: 6, couleur: 'vert-clair', vacances: false }]);
    fait('11/1', [26, 40], 67);
    expect(jours.find((j) => j.id === 'A:7')).toMatchObject({ ct: 'complet', prev: 75 });
    expect([scoreLigne(jours), etatLigne(l, jours, J('12/1'), V).renfort]).toEqual([66, { r: 7, date: J('16/1'), taille: 20, duree: 20, retard: 0 }]);
    poser(finirRenfort(l, jours, J('16/1'), V, { f: [30, 40], ms: 20 * 60_000 }));
    expect(scoreLigne(jours)).toBe(72);
    expect(jours.find((j) => j.id === idRenfort('A', 7))).toMatchObject({ ct: 'normal', prev: 20, ms: 1_200_000 });
    expect(contenuPour(14, 72)).toBe('normal');
  });
});

describe('les cartes d\'un J ou d\'un renfort', () => {
  const cartes = [carteDe('neuve', { detail: 2 }), carteDe('faible1', { detail: 3 }), carteDe('essentielle', { detail: 1 }), carteDe('sue', { detail: 2 }), carteDe('etoile1', { detail: 2, etoiles: 1 }), carteDe('etoile3', { detail: 3, etoiles: 3 }), carteDe('faible2', { detail: 2, etoiles: 2 })];
  const h = (n: 1 | 2 | 3 | 4): Entree[] => [[100, n, 1]];
  const suivis = new Map([['faible1', h(1)], ['faible2', h(2)], ['sue', h(4)], ['etoile1', h(3)], ['etoile3', h(4)]]);
  const ids = (renfort: boolean, ct: 'court' | 'normal' | 'complet', s = suivis, l = cartes): string[] => cartesDuJ(l, s, renfort, ct).map((c) => c.id);
  it('un J a toujours toutes ses cartes ; renforts de 10, 20 et 30 min', () => {
    for (const ct of ['court', 'normal', 'complet'] as const) expect(ids(false, ct)).toHaveLength(7);
    expect(ids(true, 'court')).toEqual(['faible1', 'faible2', 'neuve', 'essentielle', 'etoile3', 'etoile1']); // jamais vues (« neuve », « essentielle ») : juste après celles de niveau 1 et 2
    expect(ids(true, 'normal')).toEqual(['faible1', 'faible2', 'neuve', 'essentielle', 'etoile1', 'etoile3']);
    expect(ids(true, 'normal', new Map([...suivis, ['neuve', []], ['essentielle', h(3)]]))).toEqual(['faible1', 'faible2', 'neuve', 'essentielle', 'etoile1', 'etoile3']); // historique vide : jamais vue
    expect(ids(true, 'complet')).toHaveLength(7);
    expect(ids(true, 'court', new Map([['sue', h(4)]]), [cartes[3]!])).toEqual(['sue']); // rien de faible, aucune étoile : toutes
    expect(ids(true, 'court', new Map(), [])).toEqual([]);
  });
  it('relecture : J0, J complet, renfort long, ou aucune carte', () => {
    expect([relecturePrevue(0, false, 'normal', 5), relecturePrevue(7, false, 'complet', 5), relecturePrevue(7, true, 'complet', 5), relecturePrevue(1, false, 'normal', 0)]).toEqual([true, true, true, true]);
    expect([relecturePrevue(1, false, 'normal', 5), relecturePrevue(7, false, 'court', 5), relecturePrevue(0, true, 'normal', 5)]).toEqual([false, false, false]);
  });
  it('identifiants et adresses', () => {
    expect([lireIdJ('a-b:7'), lireIdJ('a-b:R14'), lireIdJ('a:2'), lireIdJ('7')]).toEqual([{ ligne: 'a-b', r: 7, renfort: false }, { ligne: 'a-b', r: 14, renfort: true }, null, null]);
    for (const j of ['1b-2:0', '1b-2:R30']) { const a = `#/planning/j/${j.replace(':', '/')}`, r = analyserAncre(a, []); expect(r).toEqual({ page: 'planning', seance: { g: 'j', j } }); expect(ancreDe(r)).toBe(a); }
    expect(analyserAncre('#/planning/j/x', [])).toEqual({ page: 'planning' });
  });
});

describe('temps réel', () => {
  const x = { m: 'bca' as const, r: 1 as Rang, renfort: false, depart: 30, q: false };
  it('exemple du point 7 : rien avec 2 mesures, 14 min avec 3, 16 min malgré l\'app oubliée ouverte, 20 min pour un cours long', () => {
    const l = [mesure(1, 14), mesure(2, 18), mesure(3, 12)];
    expect([prevision(l.slice(0, 2), x), prevision(l, x)]).toEqual([null, 14]);
    const cinq = [...l, mesure(4, 16), mesure(5, 40)];
    expect(prevision(cinq, x)).toBe(16);
    expect(prevision(cinq, { ...x, depart: dureeJ({ m: 'bca', long: 'longue' }, 1, 'normal') })).toBe(20);
  });
  it('la matière d\'abord, sinon toutes ; un autre rang ou un renfort ne compte pas', () => {
    const l = [mesure(1, 14), mesure(2, 14), mesure(3, 28, { m: 'anat-tete' }), mesure(4, 28, { m: 'anat-tete' })];
    expect([prevision(l, x), prevision([...l, mesure(5, 14)], x), prevision(l, { ...x, r: 3 }), prevision(l, { ...x, renfort: true })]).toEqual([21, 14, null, null]);
  });
  it('mesure fausse ignorée (moins d\'une minute, plus de 4 fois), seulement les 8 dernières ; J fait hors du site : aucune', () => {
    const l = [mesure(1, 14), mesure(2, 14)];
    expect([prevision([...l, mesure(3, 0.9)], x), prevision([...l, mesure(3, 121)], x), prevision([...l, mesure(3, 120)], x), prevision([...l, { ...mesure(3, 1), ms: undefined as never }], x)]).toEqual([null, null, 14, null]);
    expect(prevision([...Array.from({ length: 9 }, (_, i) => mesure(10 + i, 60)), ...Array.from({ length: 8 }, (_, i) => mesure(30 + i, 10))], x)).toBe(10);
  });
  it('arrivée des questions : les anciennes mesures ne comptent plus', () => {
    const l = [1, 2, 3].map((n) => mesure(n, 14));
    expect(prevision(l, { ...x, q: true })).toBeNull();
    expect(prevision([...l, ...[4, 5, 6].map((n) => mesure(n, 40, { q: true }))], { ...x, q: true })).toBe(40);
  });
  it('« − » et « + »', () => {
    const plus = (...l: number[]): number[] => l.map((x) => corrigerMinutes(x, 1)), moins = (...l: number[]): number[] => l.map((x) => corrigerMinutes(x, -1));
    expect([plus(22, 20, 0, 1, 4, 5, 16), moins(22, 25, 20, 16, 7)]).toEqual([[25, 25, 5, 5, 5, 10, 20], [20, 20, 15, 15, 5]]); // toujours un multiple de 5
    expect(moins(5, 3, 0)).toEqual([5, 5, 5]); // jamais moins de 5
    expect([plus(117, 119, 120, 123, 150, 480), moins(120, 121, 123, 150, 160, 480)]).toEqual([[120, 120, 150, 150, 180, 510], [115, 120, 120, 120, 150, 450]]); // de 30 en 30 au-delà de 2 h
    expect(plus(590, 600)).toEqual([600, 600]);
    for (let n = 0; n <= 600; n++) for (const sens of [1, -1] as const) expect(corrigerMinutes(n, sens) % 5).toBe(0);
  });
});

describe('couleurs', () => {
  it('limites : 2 et 3, 5 et 6, 10 et 11, 20 et 21 jours', () => {
    expect([0, 2, 3, 5, 6, 10, 11, 20, 21].map(couleurDe)).toEqual(['vert-fonce', 'vert-fonce', 'vert', 'vert', 'vert-clair', 'vert-clair', 'orange', 'orange', 'rouge']);
  });
  it('un J, un renfort ou au moins 10 cartes ; moins de 10 cartes : toutes ; hors vacances', () => {
    const j: JourJ[] = [{ id: 'a:0', ligne: 'a', r: 0, etat: 'fait', d: J('4/1') }, { id: 'a:R0', ligne: 'a', r: 0, etat: 'prevu', d: J('20/1') }];
    const vues = (n: number, total: number, jour: string): Entree[][] => Array.from({ length: total }, (_, i) => (i < n ? [[J(jour), 3, 4]] : []));
    expect(fraicheur([], [], J('5/1'), V)).toBeNull();
    expect(fraicheur(j, vues(9, 30, '10/1'), J('12/1'), V)!.n).toBe(8);
    expect(fraicheur(j, vues(10, 30, '10/1'), J('12/1'), V)!.n).toBe(2);
    expect([fraicheur(j, vues(3, 4, '10/1'), J('12/1'), V)!.n, fraicheur(j, vues(4, 4, '10/1'), J('12/1'), V)!.n]).toEqual([8, 2]);
    expect(fraicheur(j, vues(10, 30, '15/1'), J('12/1'), V)!.n).toBe(8); // jamais dans le futur
    const noel = fraicheur([{ ...j[0]!, d: J('16/12') }], [], J('5/1'), V);
    expect([noel!.n, texteFraicheur(noel)]).toEqual([2, 'il y a 2 jours, hors vacances']);
    const noel0 = (fait: string, auj: string) => { const f = fraicheur([{ ...j[0]!, d: J(fait) }], [], J(auj), V)!; return [f.n, f.couleur, texteFraicheur(f)]; };
    for (const [fait, auj] of [['16/12', '20/12'], ['16/12', '3/1'], ['20/12', '28/12']] as const) expect(noel0(fait, auj)).toEqual([0, 'vert-fonce', 'travaillé juste avant ou pendant les vacances']);
    expect(noel0('20/12', '20/12')).toEqual([0, 'vert-fonce', 'travaillé aujourd\'hui']);
    expect([texteFraicheur(fraicheur(j, [], J('4/1'), V)), texteFraicheur(fraicheur(j, [], J('5/1'), V)), texteFraicheur(null)]).toEqual(['travaillé aujourd\'hui', 'il y a 1 jour', 'pas encore travaillé']);
  });
});

describe('réglages des J, liste du jour', () => {
  it('sans réglage, ou illisibles : valeurs de départ ; seuils à l\'envers refusés', () => {
    expect(lireReglagesTableau({ limite: 150 }).j).toEqual(reglesJParDefaut());
    expect(reglagesTableauParDefaut().j).toEqual(reglesJParDefaut());
    expect(lireReglesJ({ durees: { 1: 25, 3: 0, 7: 'x' }, contenu: { complet: 80, court: 60 }, renfort: { long: 50, bref: 90, durees: { 20: 25 } } }))
      .toEqual({ ...reglesJParDefaut(), durees: { 0: 90, 1: 25, 3: 45, 7: 60, 14: 60, 30: 75 }, renfort: { long: 50, bref: 90, durees: { 10: 10, 20: 25, 30: 30 } } });
  });
  it('réglés : durées, contenu et renfort suivent ; un renfort court qui dure 30 min reste un renfort court', () => {
    const x = lireReglesJ({ durees: { 7: 40 }, contenu: { complet: 50, court: 70 }, renfort: { long: 50, bref: 70, durees: { 10: 30 } } });
    expect([dureeJ(ligne('a', '4/1'), 7, 'normal', 0, x), contenuPour(7, 55, x), contenuPour(7, 70, x), tailleRenfort(70, x)]).toEqual([40, 'normal', 'court', 10]);
    const l = ligne('a', '4/1');
    let jours: JourJ[] = [];
    for (const [d, s] of [['4/1', 100], ['11/1', 100]] as const) { const n = finirJ(l, jours, J(d), V, { s, f: null }, x)!; jours = [...jours, ...n]; }
    const o = { auj: J('16/1'), vacances: V, regles: x };
    expect(listeDuJour([l], jours, o).ordre[0]).toMatchObject({ renfort: true, groupe: 6, duree: 30, contenu: 'court' });
  });
  it('durée prévue par mon temps réel ; un J commencé garde son contenu et n\'est passe avant tout', () => {
    const l = ligne('a', '4/1');
    const jours = finirJ(l, [], J('4/1'), V, { s: 33, f: null })!;
    const o = { auj: J('8/1'), vacances: V, commence: () => null };
    jours.push(...finirJ(l, jours, J('5/1'), V, { s: 0, f: null })!);
    expect(listeDuJour([l], jours, o).ordre[0]).toMatchObject({ r: 3, contenu: 'complet', duree: 56, depart: 56, reel: false, commence: false });
    const x = listeDuJour([l], jours, { ...o, commence: (id) => (id === 'a:3' ? { ct: 'normal', prev: 45, ouvert: { debut: 1200, actif: 10 } } : null), prevoir: (_l, _x, _r, depart) => depart / 3 });
    expect(x.ordre).toHaveLength(1);
    expect(x.ordre[0]).toMatchObject({ r: 3, contenu: 'normal', duree: 15, depart: 45, reel: true, commence: true, ouvert: { debut: 1200, actif: 10 } });
    // Presque à l'heure de fin, un J pas commencé n'a plus de place ; commencé, il garde la sienne et ne bouge pas.
    const o2 = (ordre: typeof x.ordre) => ({ minute: 1212, plages: [{ debut: 780, fin: 1230 }], soir: null, pris: [], ordre, limite: 180, eclair: 0, anatomie: 0, cartes: () => 0, reserve: 0, ceSoir: [] });
    expect(planDuJour(o2(listeDuJour([l], jours, o).ordre))).toMatchObject({ places: [], sansPlace: ['a:3'] });
    expect(planDuJour(o2(x.ordre))).toMatchObject({ places: [{ id: 'a:3', debut: 1200 }], sansPlace: [] });
  });
});
