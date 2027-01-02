// Corrections du 02/01/2027 : le tableau de réponses et les cas bizarres des annales. Tout est inventé (ce dépôt est public).
import { describe, expect, it } from 'vitest';
import { assembler, lireCorrige, lireGrille, lireSujet, preparer, type PageAnnale, type QuestionLue } from '../src/domain/annales';
import { itemsMontres, listeJustes, sansReponseDite, signalements, type Question } from '../src/domain/questions';
import { aChercher } from '../src/domain/reponseCorrige';
import { faisable } from '../src/domain/reponses';
import { cinq, couverture, ENONCE, page, vraiFaux, type LignePage } from './aides/pagesAnnales';

const lire = (sujet: PageAnnale[], corrige: PageAnnale[], o: { calcul?: boolean; min?: number } = {}): { questions: QuestionLue[]; avis: string[] } => {
  const s = lireSujet(preparer([couverture('FC : Titre inventé', 'SUJET'), ...sujet]), { calcul: !!o.calcul });
  return assembler(s, lireCorrige(preparer([couverture('FC : Titre inventé', 'CORRIGE'), ...corrige]), s.questions, new Map(), o.min ?? 2021), o.min ?? 2021);
};
const tableau = (...l: LignePage[]): PageAnnale => page([['TABLEAU DE REPONSES', 220], null, ...l]);
const combinaisons = [1, 2, 3, 4, 5].map((n) => `${n}. Complément inventé ${n}`);

describe('tableau : « E (1,3,5) »', () => {
  const deux = [[['2024', 200], ['2022', 300]], [['Q7 : E', 197], ['Q7 : E', 297]], [['(1,3,5)', 195], ['(1)', 306]], [['Q8 : A', 197], ['Q8 : E', 297]], [['(1, 2, 5)', 290]]] as LignePage[];
  it('la ligne « (1) » continue la case au-dessus : les années ne se perdent pas', () => {
    const r = lireGrille(preparer([couverture('FC : Titre inventé', 'CORRIGE'), tableau(...deux)]));
    expect(r.avis).toEqual([]);
    expect(r.grille.map((x) => [x.b.annee, x.n, x.rep, x.justes])).toEqual([[2024, 7, 'E', '135'], [2022, 7, 'E', '1'], [2024, 8, 'A', undefined], [2022, 8, 'E', '125']]);
  });
  it('sur la même ligne, et deux listes collées', () => {
    const r = lireGrille(preparer([couverture('FC : Titre inventé', 'CORRIGE'), tableau([['2024', 200], ['2022', 250]], [['Q7 : E', 197], ['Q7 : E', 247]], ['(1,3,5) (1,2,3,4)', 192], [['Q8 : E (2,3)', 180], ['Q9 : B', 262]])]));
    expect(r.grille.map((x) => [x.b.annee, x.n, x.rep, x.justes])).toEqual([[2024, 7, 'E', '135'], [2022, 7, 'E', '1234'], [2024, 8, 'E', '23'], [2022, 9, 'B', undefined]]);
  });
  it('sans corrigé détaillé, la liste dit quelles propositions sont justes ; avec lui, c’est lui', () => {
    const sujet = [page(['2024', `7. ${ENONCE}`, ...combinaisons, '2022', `7. ${ENONCE}`, ...combinaisons])];
    const r = lire(sujet, [tableau(...deux.slice(0, 3)), page(['2022', 'Question 7', ...vraiFaux('1', '12345')])]);
    expect(r.questions.map((q) => [q.type, q.rep, q.justes, q.detail])).toEqual([['patron', 'E', '135', null], ['patron', 'E', '1', 'E']]);
    const q = (i: number): Question => r.questions[i] as unknown as Question;
    expect(itemsMontres(q(0)).map((i) => i.vrai)).toEqual([true, false, true, false, true]);
    expect([listeJustes(q(0)), listeJustes(q(1)), listeJustes({ ...q(0), moi: { rep: 'A', d: 1 } })]).toEqual(['1, 3, 5', null, null]);
  });
});


describe('tableau : « Q9 : - »', () => {
  const sujet = [page(['2024', `9. ${ENONCE}`, ...cinq('a'), `10. ${ENONCE}`, ...cinq('b'), '2020', `3. ${ENONCE}`, ...cinq('c')])];
  it.each(['-', '–', '—', '−'])('« %s » : pas de réponse dans le corrigé, sans alerte ni Gemini', (t) => {
    const r = lire(sujet, [tableau(['2024', 200], [`Q9 : ${t}`, 200], ['Q10 : B', 200])]);
    expect(r.avis).toEqual([]);
    expect(r.questions.map((q) => [q.n, q.rep, q.vide, q.avis])).toEqual([[9, null, true, []], [10, 'B', undefined, []]]);
    const q = { ...r.questions[0]!, id: 'x', corrige: 'c' } as unknown as Question;
    expect([signalements(q), aChercher(q, { f: 'c', v: 'v1', sans: [] }), faisable(q), sansReponseDite(q)]).toEqual([[], false, false, true]);
  });
  it('le corrigé détaillé, lui, répond : il compte', () => {
    expect(lire(sujet, [tableau(['2024', 200], ['Q9 : -', 200], ['Q10 : B', 200]), page(['2024', 'Question 9', ...vraiFaux('AC')])]).questions[0]).toMatchObject({ rep: 'AC', avis: [] });
    expect(lire(sujet, [tableau(['2024', 200], ['Q9 : -', 200], ['Q10 : B', 200]), page(['2024', 'Question 9', 'A. VRAI'])]).questions[0]!.avis.length).toBe(2); // à moitié : un vrai doute
  });
  it('case illisible : rien pour une année écartée ; sinon la question sans réponse le dit, sauf si le corrigé détaillé répond', () => {
    const t = tableau([['2024', 200], ['2020', 300]], [['Q9 : A', 197], ['Q3 : F', 297]], [['Q10 : F', 197], ['Q4', 297]]);
    const r = lire(sujet, [t, page(['2020', 'Question 3', ...vraiFaux('A'), 'Exercice', ...vraiFaux('B')])]);
    expect(r.avis).toEqual([]);
    expect(r.questions[1]!.avis).toEqual(['pas de réponse trouvée dans le corrigé : « Q10 : F » pas comprise dans le tableau']);
    expect(lire(sujet, [t, page(['2024', 'Question 10', ...vraiFaux('A')])]).questions[1]).toMatchObject({ rep: 'A', avis: [] });
    expect(lire(sujet, [t], { min: 2011 }).avis).toEqual(['2020, question 4 : dans le corrigé, pas dans le sujet']);
  });
});
