// Corrections du 02/01/2027 : un nombre au bout d'une phrase ou sur une figure n'est pas le titre d'une question. Tout est inventé (ce dépôt est public).
import { describe, expect, it } from 'vitest';
import { assembler, lireCorrige, lireCouvertureAnnale, lireSujet, preparer, type PageAnnale } from '../src/domain/annales';
import type { Chapitre } from '../src/domain/chapitres';
import { grouper, lienFiche, notes, signalements, type FichierAnnales, type Question } from '../src/domain/questions';
import { fichier, monde } from './aides/mondeAnnales';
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

describe('première page : thème et nom de la partie', () => {
  const lue = (...l: string[]): unknown => { const brut = page(['Matière inventée', 'Annales Classées Corrigées', ...l, 'SUJET']), { titre, partie, theme, sous } = lireCouvertureAnnale(preparer([brut])[0]!, brut); return [titre, partie, theme, sous]; };
  it('les lignes sous « Partie x/y » sont gardées, le titre ne change pas', () => {
    expect(lue('Dunes et rivages :', 'Dunes mobiles – Partie 3/5', 'Les oyats')).toEqual(['Dunes mobiles', '3/5', 'Dunes et rivages', 'Les oyats']);
    expect(lue('Dunes – Partie 1/5', 'Le vent et', 'le sable', 'Les marées')).toEqual(['Dunes', '1/5', undefined, 'Le vent et le sable · Les marées']);
    expect(lue('Dunes et', 'rivages', 'Partie 1/6', 'Origine des dunes – Partie 1/2')).toEqual(['Dunes et rivages', '1/6', undefined, 'Origine des dunes – Partie 1/2']);
    expect(lue('Dunes et', 'rivages')).toEqual(['Dunes et rivages', null, undefined, undefined]);
  });
  it('deux documents « Partie 1/6 » dont la partie est elle-même coupée en deux : deux chapitres', async () => {
    const doc = (k: number, role: string, l: string[]): PageAnnale[] => [page(['Matière inventée', 'Annales Classées Corrigées', 'Dunes', 'Partie 1/6', `Origine des dunes – Partie ${k}/2`, role]), page(l)];
    const f = (k: number, r: string) => fichier(`${r}${k}`, `ACC ${r} - Dunes ${k}.pdf`);
    const m = await monde({ fichiers: [f(1, 'sujet'), f(1, 'correc'), f(2, 'sujet'), f(2, 'correc')], pdf: Object.fromEntries([1, 2].flatMap((k) => [[`sujet${k}`, doc(k, 'SUJET', ['2024', `${k}. ${ENONCE}`, ...cinq('renard')])], [`correc${k}`, doc(k, 'CORRIGE', ['2024', `Question ${k}`, ...vraiFaux('AB')])]])) });
    await m.annales.travailler();
    expect(m.annales.chapitres().map((c) => c.sous).sort()).toEqual(['Origine des dunes – Partie 1/2', 'Origine des dunes – Partie 2/2']);
    expect(new Set(m.annales.chapitres().map((c) => c.id)).size).toBe(2);
    expect(m.annales.toutes().map((q) => q.rep)).toEqual(['AB', 'AB']);
  });
});

describe('fiche qui va avec ces annales', () => {
  const l = (...t: string[]): Chapitre[] => t.map((titre, i) => ({ matiere: 'bca', numero: i + 1, titre, cle: `bca:${i + 1}` }) as unknown as Chapitre);
  const va = (fiches: Chapitre[], titre: string, x: object = {}): number | null => lienFiche({ m: 'bca', titre, ...x }, fiches).numero;
  const tests = l('Mesures des dunes : Comparaison de hauteurs observé vs observé', 'Mesures des dunes : Comparaison de hauteurs observé vs théorique', 'Mesures des dunes : Corrélation');
  it('se détache nettement : reliée toute seule', () => {
    expect([va(tests, 'Comparaison de hauteurs observé vs observé'), va(tests, 'Comparaison de hauteurs observé vs théorique', { theme: 'Mesures des dunes' })]).toEqual([1, 2]);
    expect(va(l('Vent et sable - Dunes'), 'Dunes et vent et sable appliqués aux plages du nord')).toBe(1);
    expect(va(l('Dunes mobiles : les oyats', 'Dunes mobiles : les crabes', 'Rivages'), 'Dunes mobiles', { sous: 'Les crabes', partie: '2/5' })).toBe(2);
  });
  it('vrai doute : demandé', () => {
    expect(va([tests[1]!, tests[2]!], 'Comparaison de hauteurs observé vs observé')).toBeNull(); // la bonne fiche n'est pas encore là
    expect(va(l('Dunes mobiles : les oyats', 'Dunes mobiles : les crabes'), 'Dunes mobiles')).toBeNull();
    expect(va(l('Dunes', 'Rivages'), 'Dunes mobiles du nord et du sud')).toBeNull();
    expect(va(l('Dunes sans vent'), 'Dunes avec vent')).toBeNull();
    expect(lienFiche({ m: 'bca', titre: 'Comparaison de hauteurs observé vs observé', lien: 3 }, tests)).toMatchObject({ numero: 3, choisi: true });
  });
});

it('question sans énoncé (« 12. » puis « A. ») avec une figure : lue sans plantage (« evaluating \'e.p\' », relevé sur l’iPad)', () => {
  const feuille = page(['2017', '12.', ...cinq('renard')]);
  const r = lireSujet(preparer([couverture('FC : T', 'SUJET'), { ...feuille, images: [{ px: '300x200', x0: 200, y0: 560, x1: 320, y1: 640 }] }]), { calcul: false });
  expect(r.questions.map((q) => [q.n, q.enonce, q.items.length])).toEqual([[12, '', 5]]);
});
