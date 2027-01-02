// Corrections du 02/01/2027 : un nombre au bout d'une phrase ou sur une figure n'est pas le titre d'une question. Tout est inventé (ce dépôt est public).
import { describe, expect, it } from 'vitest';
import { assembler, lireCorrige, lireSujet, preparer, type PageAnnale } from '../src/domain/annales';
import { grouper, notes, signalements, type FichierAnnales, type Question } from '../src/domain/questions';
import { cinq, couverture, ENONCE, page, vraiFaux, type LignePage } from './aides/pagesAnnales';

const lire = (sujet: LignePage[][], calcul = false, corrige: PageAnnale[] | null = null) => { const s = lireSujet(preparer([couverture('FC : T', 'SUJET'), ...sujet.map((l) => page(l))]), { calcul }); return assembler(s, corrige && lireCorrige(preparer([couverture('FC : T', 'CORRIGE'), ...corrige]), s.questions), 2011); };

describe('un nombre qui n’est pas un titre', () => {
  it('données communes coupées sur « 80. » en haut de page : la question 16 est lue', () => {
    const r = lire([['2017', `15. ${ENONCE}`, ...cinq('renard')], ['Questions 16 et 17 : données communes.', 'La moyenne inventée du second groupe vaut 280 avec un écart-type estimé de', '80.', 'On souhaite savoir si la hauteur des terriers change.', `16. ${ENONCE}`, ...cinq('loutre'), `17. ${ENONCE}`, ...cinq('castor')]],
      false, [page([['TABLEAU DE REPONSES', 220], ['2017', 200], ['Q15 : A', 200], ['Q16 : B', 200], ['Q17 : C', 200]])]);
    expect([r.questions.map((q) => [q.n, q.rep, q.items.length]), r.avis]).toEqual([[[15, 'A', 5], [16, 'B', 5], [17, 'C', 5]], []]);
    expect(r.questions[1]!.commun).toMatch(/écart-type estimé de 80\.\sOn souhaite/);
  });
  it('« Q3 » seul après des données communes ouvre bien la question 3 ; « Q1 : 12 » (un quartile), non', () => {
    const r = lire([['2017', 'Questions 3 et 4 : données communes', 'Voici les quartiles inventés des terriers mesurés ce jour-là :', 'Q1 : 12', 'Q3', ENONCE, ...cinq('loutre'), 'Q4', ENONCE, ...cinq('castor')]]);
    expect(r.questions.map((q) => [q.n, q.items.length])).toEqual([[3, 5], [4, 5]]);
  });
  it('« 45° » sur une figure, ou « 37°C » : pas un titre ; un nombre décalé à droite après le dernier item non plus', () => {
    const r = lire([['2017', `3. ${ENONCE}`, ...cinq('renard').slice(0, 4), 'E. Cinquième, de', ['45.', 130], ['45°', 200], ['37°C pendant la nuit', 130], `5. ${ENONCE}`, ...cinq('loutre')]]);
    expect(r.questions.map((q) => q.n)).toEqual([3, 5]);
  });
  it('question en image dont une figure mélange les propositions : une seule réponse, sans alerte', () => {
    const r = lire([['2017', ['1. Un objet inventé est placé devant un miroir. Son image est :', 70], ['L A. droite', 60], ['B. renversée', 90], ['C.', 90], ['L renversée et petite', 60], ['D. droite et petite', 90], ['E. floue', 90]]], true);
    expect(r.questions.map((q) => [q.type, q.image, q.avis])).toEqual([['unique', true, []]]);
    expect(lire([['2017', ['1. Un objet inventé est placé devant un miroir.', 70], 'Et rien de plus.']], true).questions[0]!.avis).toEqual(['aucun item lu']);
  });
});

describe('annoncée à réponse unique, plusieurs bonnes réponses', () => {
  const feuille = ['2024', '1. Parmi les propositions suivantes, laquelle est exacte ?', ...cinq('renard')], t = (r: string): PageAnnale => page([['TABLEAU DE REPONSES', 220], ['2024', 200], [`Q1 : ${r}`, 200]]), d = page(['2024', 'Question 1', ...vraiFaux('AD')]);
  const q = (corrige: PageAnnale[], x: object = {}): Question => ({ ...lire([feuille], false, corrige).questions[0]!, ...x }) as unknown as Question;
  it('détail complet, tableau d’accord ou absent : une note grise, rien à vérifier, notée en choix multiple', () => {
    for (const c of [[d], [t('AD'), d]]) expect([q(c).type, q(c).rep, signalements(q(c)), notes(q(c)).length]).toEqual(['multiple', 'AD', [], 1]);
  });
  it('tableau seul, ou qui dit autre chose : toujours à vérifier', () => {
    expect([signalements(q([t('AD')])).length, notes(q([t('AD')]))]).toEqual([1, []]);
    expect(signalements(q([t('AC'), d]))).toHaveLength(1);
    expect(signalements(q([t('AD')], { moi: { rep: 'A', d: 1 } }))).toEqual([]);
  });
});

describe('le même PDF déposé deux fois', () => {
  const f = (id: string, nom: string, version: string, x: object = {}): FichierAnnales => ({ id, nom, m: 'biostat', annee: 'courante', version, dossier: 'd', ...x }) as FichierAnnales, md5 = 'a'.repeat(32);
  const vu = (l: FichierAnnales[], liens?: Map<string, string>): unknown[] => grouper(l, liens).map((g) => [g.sujet?.id ?? null, g.corrige?.id ?? null]);
  it('corrigé en double : ignoré, celui qui sert déjà reste', () => {
    const s = f('s', 'ACC sujet - Terrier 1sur6 (F).pdf', 's1'), a = f('c1', 'ACC correc - Terrier 1sur6 (F).pdf', md5), b = f('c2', 'ACC correc - Terrier 1sur6 (F)(1).pdf', md5);
    expect([vu([s, a, b]), vu([s, b, a]), vu([s, a, b], new Map([['s', 'c2']])), vu([s, b])]).toEqual([[['s', 'c1']], [['s', 'c1']], [['s', 'c2']], [['s', 'c2']]]);
    expect(vu([s, { ...a, version: 'x' }, { ...b, version: 'x' }])).toEqual([['s', 'c1']]); // sans empreinte : même version et même nom
  });
  it('deux documents différents, ou deux dossiers : rien n’est ignoré', () => {
    const a = f('c1', 'ACC correc - Terrier (F).pdf', md5), b = f('c2', 'ACC correc - Terrier (F)(1).pdf', 'b'.repeat(32));
    expect(vu([a, b])).toHaveLength(2);
    expect(vu([a, { ...b, version: md5, dossier: 'autre' }])).toHaveLength(2);
    expect(vu([f('c1', 'ACC correc - Terrier.pdf', 'v1'), f('c2', 'ACC correc - Dune.pdf', 'v1')])).toHaveLength(2);
  });
});
