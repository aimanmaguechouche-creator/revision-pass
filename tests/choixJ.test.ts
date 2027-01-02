// Étape 7, partie B : combien de questions dans un J, et lesquelles. Calculs purs, questions inventées.
import { describe, expect, it } from 'vitest';
import { choisirPourJ, combienDe, dureeAvecQcm, joursRestants, ordreJ, texteJeu, type Candidate, type ChoixJ } from '../src/domain/choixJ';
import type { Question } from '../src/domain/questions';
import type { Reponse } from '../src/domain/reponses';
import { question } from './aides/qcm';

const AUJ = 20_500, JOUR = 86_400_000;
const annale = (id: string, a: number, plus: Partial<Question> = {}): Question => question({ id, a, ...plus });
const sup = (id: string, plus: Partial<Question> = {}): Question => question({ id, a: 2026, s: 'seance', ed: '2025-2026', ...plus });
const c = (q: Question, ici = true): Candidate => ({ q, ici });
const faite = (q: Question, ilYa: number, juste: boolean, h = ''): [string, Reponse] => [q.id, { id: `s:${q.id}`, k: 'r', question: q.id, m: q.m, se: 's', d: (AUJ - ilYa) * JOUR + JOUR / 2, rep: 'AC', c: juste ? 'AC' : 'B', h }];
const choisir = (questions: Candidate[], x: Partial<ChoixJ> = {}): string[] => choisirPourJ({ m: 'bca', r: 7, combien: 10, auj: AUJ, questions, dernieres: new Map(), jLigne: 1, jChapitre: 1, ...x }).map((q) => q.id);
const n = (prefixe: string, nb: number, f: (id: string, i: number) => Question): Question[] => Array.from({ length: nb }, (_, i) => f(`${prefixe}${i + 1}`, i));

describe('combien', () => {
  const x = { prev: 60, cartes: 30, relecture: false, titre: 'Chapitre inventé' };
  it('BioCell, 30 cartes : 6 × 1,5 au J1 de 30 min, 13 × 1,5 au J7 de 60 min ; en biophysique, même épreuve, 6 et 13', () => {
    expect([combienDe('bca', 1, { ...x, prev: 30 }), combienDe('bca', 7, x)]).toEqual([9, 20]);
    expect([combienDe('biophysique', 1, { ...x, prev: 30 }), combienDe('biophysique', 7, x)]).toEqual([6, 13]);
  });
  it('une relecture de la fiche prend 15 min ; les bornes viennent après l\'augmentation : 30 au lieu de 20, minimum inchangé ; toujours 3 au J0 en biostatistique et en biophysique, aucune ailleurs', () => {
    expect([combienDe('bca', 7, { ...x, relecture: true }), combienDe('biophysique', 7, { ...x, relecture: true })]).toEqual([15, 10]);
    for (const [m, max] of [['bca', 30], ['biophysique', 20]] as const)
      expect([combienDe(m, 30, { ...x, prev: 10, cartes: 50, relecture: true }), combienDe(m, 1, { ...x, prev: 10, cartes: 50 }), combienDe(m, 7, { ...x, prev: 300, cartes: 0 })]).toEqual([5, 3, max]);
    expect([combienDe('bca', 7, { ...x, prev: 12, cartes: 0 }), combienDe('biophysique', 7, { ...x, prev: 12, cartes: 0 })]).toEqual([5, 5]); // 3 : augmenté, puis borné
    expect((['biostat', 'biophysique', 'bca', 'anat-tete', 'reproduction', 'biomarqueurs'] as const).map((m) => combienDe(m, 0, { ...x, titre: 'Enzymologie' }))).toEqual([3, 3, 0, 0, 0, 0]);
  });
  it('chaque matière a le temps de son épreuve, sans le schéma ; une fois et demie en BioCell, en reproduction, dans les trois anatomies, et pour l\'enzymologie', () => {
    const t = { ...x, prev: 45, cartes: 0 };
    expect((['biomarqueurs', 'biostat', 'biophysique', 'reproduction', 'bca', 'anat-abdomen', 'anat-tronc', 'anat-tete'] as const).map((m) => combienDe(m, 7, t))).toEqual([13, 9, 11, 17, 17, 27, 27, 27]);
    expect(['Enzymologie', 'FC 2 : ENZYMOLOGIE, partie 1', 'Acides inventés', 'Physiologie inventée'].map((titre) => combienDe('biomarqueurs', 7, { ...t, titre }))).toEqual([20, 20, 13, 13]);
    expect(combienDe('bca', 7, { ...t, titre: 'Enzymologie' })).toBe(17); // jamais augmenté deux fois
  });
  it('durée prévue, avec plus de questions : cartes, relecture et QCM corrigés, à 5 min près ; J1 de BioCell avec 30 cartes : 40 min, J7 : 1 h 25', () => {
    const d = { cartes: 30, relecture: false, titre: 'Chapitre inventé' };
    expect([dureeAvecQcm('bca', 1, { ...d, reglee: 30, questions: 9 }), dureeAvecQcm('bca', 7, { ...d, reglee: 60, questions: 20 }), dureeAvecQcm('bca', 7, { ...d, reglee: 60, questions: 15, relecture: true })]).toEqual([40, 85, 80]);
    expect(dureeAvecQcm('anat-tete', 7, { ...d, reglee: 60, questions: 30 })).toBe(80); // 1 min 30 par question au concours
  });
  it('jamais plus courte que la durée réglée ; J0 et autres matières : la durée réglée', () => {
    const d = { reglee: 60, cartes: 30, relecture: false, titre: 'Chapitre inventé', questions: 30 };
    expect(dureeAvecQcm('bca', 7, { ...d, questions: 3 })).toBe(60);
    expect([dureeAvecQcm('bca', 0, d), dureeAvecQcm('biophysique', 7, d), dureeAvecQcm('biostat', 7, d), dureeAvecQcm('biomarqueurs', 7, d)]).toEqual([60, 60, 60, 60]);
    expect(dureeAvecQcm('biomarqueurs', 7, { ...d, titre: 'Enzymologie', questions: 20 })).toBe(75);
  });
});
describe('J restants', () => {
  it('à partir du J3, celui du jour compris ; ni les faits, ni les ratés, ni après le 18 avril', () => {
    const cas = (etats: string[]) => ({ cases: [0, 1, 3, 7, 14, 30].map((r, i) => ({ r, date: 20_500 + i, etat: etats[i], jour: null })) }) as never;
    expect(joursRestants(cas(['fait', 'fait', 'regroupe', 'a-faire', 'a-venir', 'a-venir']))).toEqual([7, 14, 30]);
    expect(joursRestants(cas(['attend-j0', 'attend-j0', 'attend-j0', 'attend-j0', 'attend-j0', 'attend-j0']))).toEqual([3, 7, 14, 30]);
    expect(joursRestants(cas(Array.from({ length: 6 }, () => 'attend-fiche')))).toEqual([]); // anatomie sans sa fiche
  });
});
describe('lesquelles', () => {
  const A = n('a', 6, (id, i) => annale(id, 2021 + (i % 5))), S = n('s', 6, (id) => sup(id));
  it('J0 et J1 : seulement des QCM sup jamais faits', () => {
    const l = [...A, ...S].map((q) => c(q)), dernieres = new Map([faite(S[0]!, 60, false)]);
    expect(choisir(l, { r: 1, combien: 4, dernieres })).toEqual(['s2', 's3', 's4', 's5']);
    expect(choisir(l, { r: 0, combien: 3 })).toEqual([]); // pas de J0 hors biostatistique et biophysique
    expect(choisir(l, { m: 'biostat', r: 0, combien: 3 })).toEqual(['s1', 's2', 's3']);
  });
  it('les annales récentes sont réparties entre les J qui restent, les plus récentes d\'abord, arrondi au-dessus ; puis les QCM sup ; puis d\'autres annales s\'il reste de la place', () => {
    const l = [...A, ...S].map((q) => c(q));
    expect(choisir(l, { jLigne: 4, combien: 5 })).toEqual(['a5', 'a4', 's1', 's2', 's3']); // 6 / 4 → 2
    expect(choisir([...A, ...S.slice(0, 1)].map((q) => c(q)), { jLigne: 4, combien: 5 })).toEqual(['a5', 'a4', 's1', 'a3', 'a2']);
  });
  it('les pages de cette ligne d\'abord ; celles des autres pages vues suivent les J de toutes les lignes', () => {
    const ailleurs = n('x', 6, (id) => annale(id, 2025)).map((q) => c(q, false));
    expect(choisir([...ailleurs, ...A.map((q) => c(q))], { jLigne: 3, jChapitre: 6, combien: 3 })).toEqual(['a5', 'a4', 'x1']); // 2 d'ici, 1 d'ailleurs, puis la place manque
    expect(choisir([c(sup('loin'), false), c(sup('ici'))], { combien: 1 })).toEqual(['ici']);
  });
  it('biostatistique et biophysique : moitié QCM sup, moitié annales d\'avant 2021 ; si l\'un manque, l\'autre complète', () => {
    const V = n('v', 6, (id, i) => annale(id, 2011 + i)), l = (a: Question[], b: Question[]) => [...a, ...b].map((q) => c(q));
    expect(choisir(l(S, V), { m: 'biostat', combien: 6 })).toEqual(['s1', 's2', 's3', 'v6', 'v5', 'v4']);
    expect(choisir(l(S.slice(0, 1), V), { m: 'biophysique', combien: 5 })).toEqual(['s1', 'v6', 'v5', 'v4', 'v3']);
    expect(choisir(l(S, V.slice(0, 1)), { m: 'biophysique', combien: 5 })).toEqual(['s1', 's2', 's3', 's4', 'v1']);
    expect(choisir(l(S, V), { combien: 10 })).toEqual(S.map((q) => q.id)); // ailleurs : jamais
  });
  it('« 2021 PACES » compte comme une annale d\'avant 2021 ; « 2021 mai » reste récente', () => {
    const l = [c(annale('paces', 2021, { v: 'paces' })), c(annale('mai', 2021, { v: 'mai' }))];
    expect(choisir(l)).toEqual(['mai']);
    expect(choisir(l, { m: 'biostat' })).toEqual(['mai', 'paces']);
  });
  it('ensuite les ratées et les hésitantes d\'il y a 14 jours ou plus, puis les réussies d\'il y a 42 jours ou plus', () => {
    const [r13, r14, h20, b41, b42] = n('f', 5, (id) => annale(id, 2024));
    const dernieres = new Map([faite(r13!, 13, false), faite(r14!, 14, false), faite(h20!, 20, true, 'A'), faite(b41!, 41, true), faite(b42!, 42, true)]);
    expect(choisir([r13!, r14!, h20!, b41!, b42!].map((q) => c(q)), { dernieres })).toEqual(['f3', 'f2', 'f5']);
  });
  it('une question ne vient qu\'une fois, et pas assez de questions : le J en a moins', () => {
    expect(choisir(A.slice(0, 2).map((q) => c(q)), { combien: 20 })).toEqual(['a2', 'a1']);
    expect(choisir([])).toEqual([]);
  });
  it('dans la séance : annales mélangées, puis QCM sup dans leur ordre', () => {
    const l = ordreJ([A[0]!, S[0]!, A[1]!, S[1]!], () => 0);
    expect(l.map((q) => q.id).slice(2)).toEqual(['s1', 's2']);
    expect(texteJeu(l)).toBe('2 annales, 2 QCM sup');
  });
});
