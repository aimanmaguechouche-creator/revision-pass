import { describe, expect, it } from 'vitest';
import type { Question } from '../src/domain/questions';
import { aRefaire, candidates, choisir, cocher, dernieres, etatDocument, hesiter, lettresDe, mauvaises, note20, noteScore, points, pointsScore, repDe, texteDemande, texteLettre, textePoints, texteNote, VIDE, type Reponse } from '../src/domain/reponses';
import { estFini, estPossible, partiesDe, placeDe, rangsVus, textePartie, type Vu } from '../src/domain/placeQuestion';
import type { PageSuite } from '../src/domain/pagesLigne';
import { question } from './aides/qcm';

const M = { type: 'multiple' } as const, U = { type: 'unique' } as const;
const s = (c: string, h = '') => ({ c, h });
describe('barème', () => {
  it('choix multiples : 5 cinquièmes, moins 1 par proposition mal traitée, jamais sous 0', () => {
    expect(['ACD', 'AC', 'ABCD', 'A', 'B', 'BE', 'ABCDE'].map((c) => points(M, s(c), 'ACD'))).toEqual([5, 4, 4, 3, 1, 0, 3]);
  });
  it('rien de coché : 0, même si une seule proposition était juste', () => { expect([points(M, VIDE, 'A'), points(U, VIDE, 'A'), pointsScore(M, VIDE, 'A')]).toEqual([0, 0, 0]); });
  it('une seule réponse, cause à effet, patron : 1 ou 0', () => {
    for (const type of ['unique', 'cause', 'patron'] as const) expect([points({ type }, s('B'), 'B'), points({ type }, s('C'), 'B')]).toEqual([5, 0]);
  });
  it('« Hésitant » ne change pas la note sur 20', () => { for (const c of ['ACD', 'AB', 'E']) expect(points(M, s(c, 'ABCDE'), 'ACD')).toBe(points(M, s(c), 'ACD')); });
  it('question « inexacte » : les lettres à cocher, pas les mots VRAI et FAUX', () => {
    const q = question({ enonce: 'Quelle proposition est inexacte ?', type: 'unique', rep: 'D', items: [...'ABCDE'].map((l) => ({ l, t: l, v: l !== 'D' })) });
    expect([points(q, s('D'), q.rep!), points(q, s('A'), q.rep!)]).toEqual([5, 0]);
  });
  it('note sur 20 et sur 1, à la française', () => {
    expect(texteNote(note20([5, 4, 0])!)).toBe('12 / 20');
    expect(texteNote(note20([5, 4])!)).toBe('18 / 20');
    expect(texteNote(note20([5, 4, 2])!)).toBe('14,7 / 20');
    expect([textePoints(4), textePoints(5), textePoints(0)]).toEqual(['0,8 / 1', '1 / 1', '0 / 1']);
    expect(note20([])).toBeNull();
  });
  it('score : 2 par proposition fausse, 1 par proposition juste hésitante ; une seule réponse : 10 ou 0, moins 1 si juste et hésitante', () => {
    expect([pointsScore(M, s('ACD'), 'ACD'), pointsScore(M, s('ACD', 'AB'), 'ACD'), pointsScore(M, s('AC', 'D'), 'ACD'), pointsScore(M, s('AC', 'AD'), 'ACD'), pointsScore(M, s('BE', 'ABCDE'), 'ACD')]).toEqual([10, 8, 8, 7, 0]);
    expect([pointsScore(U, s('B'), 'B'), pointsScore(U, s('B', 'A'), 'B'), pointsScore(U, s('C', 'B'), 'B')]).toEqual([10, 9, 0]);
    expect([noteScore([10, 8, 7, 0, 10]), noteScore([])]).toEqual([70, null]);
  });
});
describe('cocher', () => {
  it('plusieurs réponses : rangées, un second appui enlève ; une seule : remplace', () => {
    expect(cocher(M, cocher(M, VIDE, 'D'), 'A').c).toBe('AD');
    expect(cocher(M, s('AD'), 'A').c).toBe('D');
    expect(cocher(U, s('A'), 'C').c).toBe('C');
    expect(hesiter(hesiter(s('A'), 'C'), 'A')).toEqual(s('A', 'AC'));
    expect(hesiter(s('A', 'AC'), 'A').h).toBe('C');
  });
  it('patron : les lettres de A à E et leur combinaison ; cause sans items : lettres seules', () => {
    const q = question({ type: 'patron', items: [...'1234'].map((l) => ({ l, t: `complément ${l}` })) });
    expect(lettresDe(q)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect([texteLettre(q, 'A'), texteLettre(q, 'D'), texteLettre(q, 'E')]).toEqual(['1, 2, 3', '4', 'Autre combinaison']);
    expect(texteLettre(question({ type: 'cause', items: [] }), 'A')).toBe('');
  });
  it('propositions ratées : cochée à tort ou oubliée', () => { expect(mauvaises(s('AB'), 'AC')).toEqual(['B', 'C']); });
});

const JOUR = 86_400_000, MAINTENANT = Date.UTC(2027, 1, 20, 10), AUJ = Math.floor(MAINTENANT / JOUR);
const rep = (question: string, c: string, ilya: number, x: Partial<Reponse> = {}): Reponse => ({ id: `s${ilya}:${question}`, k: 'r', question, m: 'bca', se: `s${ilya}`, d: MAINTENANT - ilya * JOUR, c, h: '', rep: 'AC', ...x });
describe('à refaire, et quelles questions prendre', () => {
  const q = question({ rep: 'AC' });
  it('ratée ou juste mais hésitante, la dernière fois, il y a 14 jours ou plus', () => {
    expect([rep('q', 'A', 14), rep('q', 'A', 13), rep('q', 'AC', 20), rep('q', 'AC', 20, { h: 'B' })].map((r) => aRefaire(q, r, AUJ))).toEqual([true, false, false, true]);
    expect(aRefaire(q, undefined, AUJ)).toBe(false);
    const d = dernieres([rep('q', 'AC', 15), rep('q', 'A', 40)]);
    expect(aRefaire(q, d.get('q'), AUJ)).toBe(false); // réussie depuis
  });
  const l = [question({ id: 'a', a: 2025, bandeau: '2025' }), question({ id: 'b', a: 2024, bandeau: '2024' }), question({ id: 'c', a: 2024, bandeau: '2024' }), question({ id: 'sans', rep: null })];
  const der = new Map([['b', rep('b', 'E', 20)], ['c', rep('c', 'AC', 20)]]);
  const ids = (x: Question[]): string[] => x.map((y) => y.id);
  it('jamais faites, à refaire, toutes, années ; jamais une question sans lettres à cocher', () => {
    const tout = { annees: null, possible: null };
    expect(ids(candidates(l, der, AUJ, { ...tout, quoi: 'jamais' }))).toEqual(['a']);
    expect(ids(candidates(l, der, AUJ, { ...tout, quoi: 'refaire' }))).toEqual(['b']);
    expect(ids(candidates(l, der, AUJ, { ...tout, quoi: 'toutes' }))).toEqual(['a', 'b', 'c']);
    expect(ids(candidates(l, der, AUJ, { ...tout, quoi: 'toutes', annees: new Set(['2024']) }))).toEqual(['b', 'c']);
    expect(ids(candidates(l, der, AUJ, { ...tout, quoi: 'toutes', possible: (x) => x.id === 'c' }))).toEqual(['c']);
  });
  it('annales mélangées, le reste dans l\'ordre du PDF ; jamais plus que demandé', () => {
    const c = { quoi: 'toutes', combien: null, annees: null, possible: null } as const;
    expect(ids(choisir(l, der, AUJ, c, () => 0))).not.toEqual(['a', 'b', 'c']);
    expect(ids(choisir(l, der, AUJ, c, () => 0)).sort()).toEqual(['a', 'b', 'c']);
    expect(ids(choisir(l.map((x) => ({ ...x, s: 'seance' as const })), der, AUJ, { ...c, combien: 2 }, () => 0))).toEqual(['a', 'b']);
  });
  it('un document : faites, dernière note, à refaire', () => {
    const rs = [rep('b', 'AC', 30, { se: 'x' }), rep('b', 'A', 20, { se: 'y' }), rep('c', 'AC', 20, { se: 'y' })];
    const par = new Map([['b', rs.slice(0, 2)], ['c', rs.slice(2)]]);
    expect(etatDocument(l, par, dernieres(rs), AUJ)).toEqual({ total: 3, faites: 2, note: 18, aRefaire: 1 });
    expect(etatDocument(l, new Map(), new Map(), AUJ)).toEqual({ total: 3, faites: 0, note: null, aRefaire: 0 });
  });
  it('corrigé changé depuis : celui du moment ; disparu : celui d\'alors', () => { expect([repDe(question({ rep: 'B' }), { rep: 'A' }), repDe(question({ rep: null }), { rep: 'A' }), repDe(undefined, { rep: 'A' })]).toEqual(['B', 'A', 'A']); });
  it('texte pour Gemini ou Claude : question, propositions, mes réponses, corrigé', () => {
    const t = texteDemande(question({ enonce: 'Énoncé inventé', rep: 'AC', items: [...'ABCDE'].map((x) => ({ l: x, t: `proposition ${x}`, v: 'AC'.includes(x), j: `raison ${x}` })) }), s('AB', 'B'), 'Biologie');
    for (const x of ['Énoncé inventé', 'B. proposition B', 'Mes réponses : A, B (j\'hésitais sur B)', 'Réponses du corrigé : A, C', 'C. VRAI : raison C']) expect(t).toContain(x);
    expect(texteDemande(question({ image: true }), VIDE, 'x')).toContain('dans l\'image jointe');
  });
});

describe('place d\'une question, et « déjà vu »', () => {
  const suite = (...n: number[]): PageSuite[] => n.flatMap((nb, morceau) => Array.from({ length: nb }, (_, i) => ({ fichier: 'f', md5: null, ed: 'e', page: i + 1, morceau, sig: null })));
  const ch = (parties: number[], incomplete: boolean | null) => ({ parties: parties.map((n) => ({ n })) as never, incomplete });
  const vu = (x: Partial<Vu> = {}): Vu => ({ rangs: new Set(), nb: 6, incomplete: false, dernierCm: 100, prevu: false, auj: 100, ...x });
  it('lit « 5/5 », « 5 » et « 3-4 »', () => {
    expect([partiesDe('5/5'), partiesDe('3-4'), partiesDe('2'), partiesDe(null), partiesDe('x')]).toEqual([{ n: [5], total: 5 }, { n: [3, 4], total: null }, { n: [2], total: null }, null, null]);
    expect([textePartie('5/5'), textePartie('3-4'), textePartie(null)]).toEqual(['partie 5 sur 5', 'parties 3 et 4', '']);
  });
  it('une partie : les pages de cette partie, seulement si la fiche est coupée de la même façon', () => {
    const f = ch([1, 2, 3], false), p = suite(2, 2, 2);
    expect(placeDe('2/3', f, p)).toEqual({ ou: [2, 3], besoin: [2, 3] });
    expect(placeDe('2-3', f, p)).toEqual({ ou: [2, 3, 4, 5], besoin: [2, 3, 4, 5] });
    expect(placeDe('2/5', f, p)).toBeNull(); // pas le même nombre de parties
    expect(placeDe(null, f, p)).toBeNull();
    expect(placeDe('3/3', ch([1, 2], true), suite(2, 2), 3)).toBe('absente'); // cette partie de ma fiche n'est pas encore là
    expect(placeDe('3/3', ch([1, 2], true), suite(2, 2), 4)).toBeNull();
    expect(placeDe('1', ch([1], null), suite(4))).toBeNull(); // fiche d'un seul morceau : rien ne dit qu'elle est coupée pareil
  });
  it('partie vue en entier, et pas avant', () => {
    const p = placeDe('2/3', ch([1, 2, 3], false), suite(2, 2, 2));
    expect([[0, 2], [0, 3]].map(([a, b]) => estPossible(p, vu({ rangs: rangsVus([[a!, b!]]) })))).toEqual([false, true]);
  });
  it('sans place : seulement quand le chapitre est fini', () => {
    expect(estPossible(null, vu({ rangs: rangsVus([[0, 2]]) }))).toBe(false);
    expect(estPossible(null, vu({ rangs: rangsVus([[3, 5]]) }))).toBe(true); // dernière page vue
    expect(estPossible(null, vu({ rangs: rangsVus([[0, 2]]), auj: 113 }))).toBe(false);
    expect(estPossible(null, vu({ rangs: rangsVus([[0, 2]]), auj: 114 }))).toBe(true); // plus de CM depuis 14 jours
    expect(estPossible(null, vu({ rangs: rangsVus([[0, 2]]), auj: 120, prevu: true }))).toBe(false);
    expect([estFini(vu({ rangs: rangsVus([[0, 5]]), incomplete: true })), estFini(vu({ rangs: rangsVus([[0, 5]]), incomplete: null, prevu: true })), estFini(vu({ dernierCm: null }))]).toEqual([false, false, false]);
    expect([estPossible('absente', vu({ rangs: rangsVus([[0, 5]]) })), estPossible('absente', vu({ auj: 114 }))]).toEqual([false, true]);
  });
  it('page trouvée (partie C) : toutes les pages jusqu\'à la dernière nécessaire, dans sa partie si elle en a une', () => {
    const f = ch([1, 2, 3], false), p = suite(2, 2, 2);
    expect(placeDe(null, f, p, null, { page: 1, fin: 3 })).toEqual({ ou: [1], besoin: [0, 1, 2, 3], page: 1 });
    expect(placeDe('2/3', f, p, null, { page: 2, fin: 3 })).toEqual({ ou: [2], besoin: [2, 3], page: 2 });
  });
});
