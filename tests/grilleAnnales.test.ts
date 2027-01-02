// Corrections du 02/01/2027 : le tableau de réponses et les cas bizarres des annales. Tout est inventé (ce dépôt est public).
import { describe, expect, it } from 'vitest';
import { assembler, lireCorrige, lireGrille, lireSujet, preparer, type PageAnnale, type QuestionLue } from '../src/domain/annales';
import { itemsMontres, listeJustes, type Question } from '../src/domain/questions';
import { couverture, ENONCE, page, vraiFaux, type LignePage } from './aides/pagesAnnales';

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

