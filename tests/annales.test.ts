// Étape 6 : lecture d'un sujet et d'un corrigé d'annales, sur des pages inventées (les vraies : tests-prives/annales.test.ts).
import { describe, expect, it } from 'vitest';
import { anneeMin, assembler, chercheLeFaux, lettreDuPatron, lireBandeau, lireCorrige, lireGrille, lireCouvertureAnnale, lireSujet, lireVraiFaux, lignesDe, preparer, type PageAnnale, type QuestionLue } from '../src/domain/annales';
import { sansImages, type CodesAnnales } from '../src/services/pdf';
import { cinq, couverture, ENONCE, FILIGRANE, page, vraiFaux, yDeLigne } from './aides/pagesAnnales';

const lire = (sujet: PageAnnale[], corrige: PageAnnale[] | null, o: { calcul?: boolean; min?: number } = {}): { questions: QuestionLue[]; avis: string[] } => {
  const s = lireSujet(preparer([couverture('FC : Titre inventé', 'SUJET'), ...sujet]), { calcul: !!o.calcul });
  return assembler(s, corrige && lireCorrige(preparer([couverture('FC : Titre inventé', 'CORRIGE'), ...corrige]), s.questions), o.min ?? 2021);
};
const resume = (r: { questions: QuestionLue[] }): string[] => r.questions.map((q) => `${q.b.annee}${q.b.variante ? `-${q.b.variante}` : ''} Q${q.n} ${q.rep}`);

describe('année écrite au-dessus des questions', () => {
  it.each([
    ['2025', 2025, null], ['Juin 2024', 2024, 'juin'], ['Mai 2024 (annulée)', 2024, 'mai'], ['2021 PASS', 2021, null], ['2021 PACES', 2021, 'paces'], ['2020 PACES', 2020, null],
    ['2013 2nd édition', 2013, '2e-edition'], ['2013 Annulée', 2013, 'annulee'], ['Année 2025-2026', 2026, null], ['Concours 2022', 2022, null],
  ] as const)('%s', (t, annee, variante) => { expect(lireBandeau(t)).toMatchObject({ annee, variante }); });
  it.each(['2025-2026', 'En 2019, une étude a montré', 'Q12 : ACE', '2', 'article 2021'])('pas une année : %s', (t) => { expect(lireBandeau(t)).toBeNull(); });
  it('« PACES » seul au-dessus vaut pour les années qui suivent', () => {
    expect(lireBandeau('2021', 'paces')).toMatchObject({ variante: 'paces', libelle: '2021 PACES' });
    expect(lireBandeau('2018', 'paces')).toMatchObject({ variante: null });
  });
});

describe('sujet et corrigé', () => {
  it('questions, items, réponses de la grille et justifications', () => {
    const r = lire([page(['2025', null, `12. ${ENONCE}`, ...cinq('la lune'), null, `13 Parmi les propositions suivantes, laquelle est exacte ?`, ...cinq('mars')]), page([['2024', 280], null, `Question 3. ${ENONCE}`, ...cinq('vénus')])],
      [page([['TABLEAU DE REPONSES', 220], null, [['2025', 200], ['2024', 300]], [['Q12 : ACE', 195], ['Q3 : B', 297]], [['Q13 : D', 195]]]), page(['2025', 'Question 12', ...vraiFaux('ACE'), 'Question 13', ...vraiFaux('D')]), page(['2024', 'Question 3.', ...vraiFaux('B')])]);
    expect(resume(r)).toEqual(['2025 Q12 ACE', '2025 Q13 D', '2024 Q3 B']);
    expect(r.questions[0]).toMatchObject({ enonce: ENONCE, type: 'multiple', grille: 'ACE', detail: 'ACE', image: false, just: { B: 'raison inventée B', D: 'raison inventée D' }, avis: [] });
    expect(r.questions[1]!.type).toBe('unique');
    expect(r.questions[0]!.items[4]).toEqual({ l: 'E', t: 'Proposition E inventée sur la lune' });
    expect(r.avis).toEqual([]);
  });
  it('ligne qui groupe des items : chacun a l’explication entière, pas seulement sa première ligne', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')])], [page(['2025', 'Question 1', ['B. VRAI, A. FAUX et E. FAUX : début inventé', 70], ['suite inventée', 70], ['fin inventée', 70], ['C. FAUX et D. FAUX : autre raison', 70], ['et sa suite', 70]])]);
    const entiere = 'début inventé suite inventée fin inventée', autre = 'autre raison et sa suite';
    expect(r.questions[0]).toMatchObject({ rep: 'B', just: { A: entiere, B: entiere, E: entiere, C: autre, D: autre } });
  });
  it('grille et corrigé détaillé se contredisent : le détail complet fait foi, sans signalement, les deux gardés', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')])], [page([['TABLEAU DE REPONSES', 220], ['2025', 200], ['Q1 : AB', 200]]), page(['2025', 'Question 1', ...vraiFaux('AC')])]);
    expect(r.questions[0]).toMatchObject({ rep: 'AC', grille: 'AB', detail: 'AC' });
    expect(r.questions[0]!.avis).toEqual([]);
  });
  it('détail incomplet, ou sans aucune bonne réponse : la grille, et c’est signalé', () => {
    const avec = (...detail: string[]) => lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')])], [page([['TABLEAU DE REPONSES', 220], ['2025', 200], ['Q1 : AB', 200]]), page(['2025', 'Question 1', ...detail])]).questions[0]!;
    expect(avec(...vraiFaux('AC', 'ABCD'))).toMatchObject({ rep: 'AB', detail: null, avis: ['corrigé détaillé incomplet : E sans VRAI ni FAUX'] });
    expect(avec(...vraiFaux(''))).toMatchObject({ rep: 'AB', avis: [expect.stringMatching(/AB dans la grille, aucune bonne réponse dans le détail \(la grille est gardée\)/)] });
  });
  it('item sans VRAI ni FAUX, question absente d’un côté ou de l’autre : signalé, jamais deviné', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, ...cinq('a'), `2. ${ENONCE}`, ...cinq('b')])], [page(['2025', 'Question 1', ...vraiFaux('AC', 'ABCD'), 'Question 7', ...vraiFaux('A')])]);
    expect(r.avis).toEqual(['2025, question 7 : dans le corrigé, pas dans le sujet']); // et jamais mélangée à la question 1
    expect(r.questions.map((q) => [q.n, q.rep, q.avis])).toEqual([[1, null, ['corrigé détaillé incomplet : E sans VRAI ni FAUX', 'pas de réponse trouvée dans le corrigé']], [2, null, ['pas de réponse trouvée dans le corrigé']]]);
  });
  it('titre de question pas reconnu dans le corrigé : les réponses ne passent pas à la question d’avant', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')])], [page(['2025', 'Question 1', ...vraiFaux('AC'), 'Exercice deux', ...vraiFaux('BDE')])]);
    expect(r.questions[0]!.rep).toBe('AC');
    expect(r.avis).toEqual(['2025, question 1 : une réponse écrite deux fois dans le corrigé détaillé']);
  });
  it('nombre seul dans une formule du corrigé (bas d’une fraction) : ce n’est pas le titre d’une question', () => {
    const r = lire([page(['2025', `4. ${ENONCE}`, ...cinq('a'), `5. ${ENONCE}`, ...cinq('b')])], [page([['TABLEAU DE REPONSES', 220], ['2025', 200], ['Q4 : A', 200], ['Q5 : B', 200]]), page([['2025', 280], '4.', 'On calcule la valeur inventée :', ['61 − 50', 300], ['5', 320], 'puis on lit la table inventée.', '5', 'Autre calcul inventé.'])], { calcul: true });
    expect(r.questions.map((q) => q.zonesCorrige.map((z) => Math.round((z.y1 - z.y0) / 16)))).toEqual([[5], [2]]);
  });
  it('question du corrigé absente du sujet', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')])], [page([['TABLEAU DE REPONSES', 220], ['2025', 200], ['Q1 : AB', 200], ['Q9 : C', 200]])]);
    expect(r.avis).toEqual(['2025, question 9 : dans le corrigé, pas dans le sujet']);
  });
  it('avant 2021 : refusé sans alerte, sauf biostatistique et biophysique jusqu’à 2011', () => {
    const s = [page(['2021', `1. ${ENONCE}`, ...cinq('a'), '2020', `1. ${ENONCE}`, ...cinq('b')]), page(['2011', `1. ${ENONCE}`, ...cinq('c'), '2010', `1. ${ENONCE}`, ...cinq('d')])];
    expect(lire(s, null, { min: anneeMin('bca') }).questions.map((q) => q.b.annee)).toEqual([2021]);
    for (const m of ['biostat', 'biophysique'] as const) expect(lire(s, null, { min: anneeMin(m), calcul: true }).questions.map((q) => q.b.annee)).toEqual([2021, 2020, 2011]);
    expect(lire(s, null, { min: 2021 }).avis).toEqual([]);
  });
  it('données communes : seulement pour les questions annoncées', () => {
    const r = lire([page(['2025', 'Questions 2 et 3 : données communes', 'Un laboratoire inventé mesure la taille de 40 fleurs imaginaires dans une serre.', `2. ${ENONCE}`, ...cinq('a'), `3. ${ENONCE}`, ...cinq('b'), `4. ${ENONCE}`, ...cinq('c')])], null);
    expect(r.questions.map((q) => q.commun)).toEqual(['Un laboratoire inventé mesure la taille de 40 fleurs imaginaires dans une serre.', 'Un laboratoire inventé mesure la taille de 40 fleurs imaginaires dans une serre.', null]);
    expect(r.questions.map((q) => q.zonesCommun.length)).toEqual([1, 1, 0]);
  });
  it('question coupée par un changement de page ; nom d’espèce « C. elegans » dans un item', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, 'A. Chez la souris', 'B. Dans le modèle', ['C. elegans inventé, suite de la ligne B', 110]]), page(['C. Troisième', 'D. Quatrième', 'E. Cinquième', `2. ${ENONCE}`, ...cinq('b')])], null);
    expect(r.questions.map((q) => [q.n, q.items.length, q.zones.map((z) => z.p)])).toEqual([[1, 5, [2, 3]], [2, 5, [3]]]);
    expect(r.questions[0]!.items[1]!.t).toBe('Dans le modèle C. elegans inventé, suite de la ligne B');
  });
  it('patron de réponses : la lettre vient des compléments justes', () => {
    expect([{ 1: true, 2: true, 3: true, 4: false }, { 1: true, 2: false, 3: true, 4: false }, { 1: false, 2: true, 3: false, 4: true }, { 1: false, 2: false, 3: false, 4: true }, { 1: true, 2: true, 3: true, 4: true }].map(lettreDuPatron)).toEqual(['A', 'B', 'C', 'D', 'E']);
    const items = [1, 2, 3, 4, 5].map((n) => `${n}. Complément inventé ${n}`);
    const r = lire([page(['2025', `7. ${ENONCE}`, ...items, `8. ${ENONCE}`, ...items])], [page([['TABLEAU DE REPONSES', 220], ['2025', 200], ['Q7 : B', 200], ['Q8 : A', 200]]), page(['2025', 'Question 7', ...vraiFaux('13', '12345'), 'Question 8', ...vraiFaux('13', '12345')])], { calcul: true });
    expect(r.questions.map((q) => [q.type, q.rep, q.detail, q.avis.length])).toEqual([['patron', 'B', 'B', 0], ['patron', 'B', 'B', 0]]);
  });
  it('« laquelle est inexacte » : la réponse est l’item FAUX', () => {
    const r = lire([page(['2025', '1. Parmi les propositions suivantes, laquelle est inexacte ?', ...cinq('a')])], [page([['TABLEAU DE REPONSES', 220], ['2025', 200], ['Q1 : B', 200]]), page(['2025', 'Question 1', ...vraiFaux('ACDE')])]);
    expect(r.questions[0]).toMatchObject({ type: 'unique', rep: 'B', detail: 'B', avis: [] });
  });
  it('tournures « inexacte » : l’énoncé seul décide, et l’adjectif doit parler des propositions', () => {
    for (const t of ['Parmi les propositions suivantes, laquelle (lesquelles) est (sont) inexacte(s) ?', 'Quelle(s) est (sont) la (les) proposition(s) INEXACTE(S) ?', 'Indiquez la ou les propositions fausses :', 'Cochez la (les) réponse(s) fausse(s).', 'Concernant les marmottes, quelles sont les inexactes ?',
      'Laquelle des propositions suivantes concernant la marmotte est fausse ?', 'Lesquelles ne sont pas exactes ?', 'Quelle est l’affirmation incorrecte ?', 'Concernant la probabilité de tirer une marmotte laquelle est fausse ?', 'L’une des propositions suivantes est fausse. Laquelle ?', 'Parmi les propositions suivantes sur un tirage exact, indiquez celle qui est erronée', 'Toutes les propositions suivantes sont exactes, sauf une. Laquelle ?'.replace('. Laquelle ?', ' :')]) expect(chercheLeFaux(t), t).toBe(true);
    for (const t of [ENONCE, 'Quelle est la probabilité de rejeter H0 alors qu’elle est fausse ?', 'Quels sont les faux positifs de ce test ? Sélectionnez la réponse exacte.', 'Parmi les propositions suivantes sur une hypothèse fausse, laquelle est exacte ?', 'Un appareil donne une mesure inexacte. Quelle est la valeur de l’erreur ?',
      'Quelle est la probabilité que le diagnostic soit erroné ?', 'Quelle est la réponse juste ?',
      'Quelle est la probabilité de cocher une réponse fausse ?', 'Un étudiant répond au hasard. La probabilité que toutes ses réponses soient fausses est :', 'Indiquez les propositions vraies. Une proposition non démontrée est fausse.']) expect(chercheLeFaux(t), t).toBe(false);
  });
  it('« inexactes » avec le détail seul : les FAUX sont à cocher, les libellés restent ; un item qui parle de « fausse » ne change rien ; la grille n’est jamais inversée', () => {
    const items = [...cinq('a').slice(0, 4), 'E. L’une des propositions A, B, C ou D est fausse'];
    const feuille = (e: string): PageAnnale[] => [page(['2025', `1. ${e}`, ...items])];
    const inexactes = lire(feuille('Indiquez la ou les propositions inexactes :'), [page(['2025', 'Question 1', ...vraiFaux('ACE')])]).questions[0]!;
    expect(inexactes).toMatchObject({ rep: 'BD', vf: { A: true, B: false, C: true, D: false, E: true }, avis: [] });
    expect(lire(feuille(ENONCE), [page(['2025', 'Question 1', ...vraiFaux('ACE')])]).questions[0]!.rep).toBe('ACE');
    expect(lire(feuille('Indiquez la ou les propositions inexactes :'), [page([['TABLEAU DE REPONSES', 220], ['2025', 200], ['Q1 : D', 200]])]).questions[0]!.rep).toBe('D');
  });
  it('deux épreuves la même année, chacune avec ses réponses', () => {
    const r = lire([page(['Juin 2024', `5. ${ENONCE}`, ...cinq('a')]), page(['Mai 2024 (annulée)', `5. ${ENONCE}`, ...cinq('b')])], [page([['TABLEAU DE REPONSES', 220], [['Juin', 205], ['Mai', 305]], [['2024', 200], ['2024', 300]], [['Q5 : A', 198], ['Q5 : CD', 298]]])]);
    expect(resume(r)).toEqual(['2024-juin Q5 A', '2024-mai Q5 CD']);
    expect(r.questions.map((q) => q.annulee)).toEqual([false, true]);
  });
  it('grille aux colonnes serrées (deux années et deux réponses collées) : chacune à sa vraie place', () => {
    const feuilleGrille = page([['TABLEAU DE REPONSES', 220], [['2023', 130], ['2018', 200], ['2017', 224]], [['Q5 : A', 125], ['Q9 : E', 222]], [['Q6 : B', 125], ['Q3 : C', 192], ['Q8 : D', 224]]]);
    const r = lireGrille(preparer([couverture('FC : Titre inventé', 'CORRIGE'), feuilleGrille]));
    expect(r.grille.map((x) => `${x.b.annee} Q${x.n} ${x.rep}`).sort()).toEqual(['2017 Q8 D', '2017 Q9 E', '2018 Q3 C', '2023 Q5 A', '2023 Q6 B']);
  });
  it('même numéro écrit deux fois pour la même année : signalé, rien n’est choisi au hasard', () => {
    const r = lire([page(['2025', `5. ${ENONCE}`, ...cinq('a')]), page(['2025', `5. ${ENONCE}`, ...cinq('b')])], null);
    expect(r.questions).toHaveLength(1);
    expect(r.avis).toEqual(['2025, question 5 : écrite deux fois dans le sujet, la seconde est laissée de côté']);
  });
});

// Défaut du 02/01/2027 : un chapitre de 20 questions n'en donnait qu'une, sans réponse.
describe('écritures du sujet : chaque question est reconnue, dans son année', () => {
  const avec = (signe: string, mot: string): string[] => cinq(mot).map((t) => t.replace(/^(.)\. /, `$1${signe}`));
  const corrige = [page([['TABLEAU DE REPONSES', 220], null, [['2025', 100], ['2024', 200], ['2023', 300], ['2022', 400]], [['Q4 : ABCD', 90], ['Q3 : BDE', 190], ['Q3 : BC', 290], ['Q3 : AE', 390]], [['Q4 : C', 190], ['Q4 : D', 390]]])];
  const attendu = ['2025 Q4 ABCD', '2024 Q3 BDE', '2024 Q4 C', '2023 Q3 BC', '2022 Q3 AE', '2022 Q4 D'];
  it('« A- » puis « Q3. » et « Q3 » dans le même sujet : rien ne manque, aucune année mélangée, aucun message', () => {
    const r = lire([page([['2025', 285], `4. ${ENONCE}`, ...avec('- ', 'la lune'), ['2024', 285], `3. ${ENONCE}`, ...cinq('mars'), `4. ${ENONCE}`, ...cinq('vénus')]),
      page([['2023', 285], `Q3. ${ENONCE}`, ...cinq('pluton')]), page([['2022', 285], `Q3 ${ENONCE}`, ...cinq('saturne'), `Q4. ${ENONCE}`, ...cinq('uranus')])], corrige);
    expect(resume(r)).toEqual(attendu);
    expect([r.avis, r.questions.flatMap((q) => q.avis)]).toEqual([[], []]);
    expect(r.questions.map((q) => q.enonce)).toEqual(Array(6).fill(ENONCE));
    expect(r.questions[0]!.items[0]).toEqual({ l: 'A', t: 'Proposition A inventée sur la lune' });
  });
  const sujet = (titre: (n: number) => string, signe = '. ', an = (a: string): string => a): PageAnnale[] => [page([[an('2025'), 285], `${titre(4)} ${ENONCE}`, ...avec(signe, 'la lune'), [an('2024'), 285], `${titre(3)} ${ENONCE}`, ...avec(signe, 'mars'), `${titre(4)} ${ENONCE}`, ...avec(signe, 'vénus')]),
    page([[an('2023'), 285], `${titre(3)} ${ENONCE}`, ...avec(signe, 'pluton'), [an('2022'), 285], `${titre(3)} ${ENONCE}`, ...avec(signe, 'saturne'), `${titre(4)} ${ENONCE}`, ...avec(signe, 'uranus')])];
  it.each(['Q#.', 'Q#', 'Q #', 'Q# :', 'Q#-', 'Q# –', 'Q#)', 'Q.#', 'Q n°#', 'QCM #.', 'QCM n°# :', 'N°#', 'Question #', 'Question n°# :', '#.', '#)', '#-', '#/', '#°)'])('titre « %s »', (t) => { expect(resume(lire(sujet((n) => t.replace('#', String(n))), corrige))).toEqual(attendu); });
  it.each(['. ', ') ', '- ', '-', ' – ', ' : ', ' '])('proposition « A%s… »', (x) => { expect(resume(lire(sujet((n) => `${n}.`, x), corrige))).toEqual(attendu); });
  it.each(['Année #', 'Annales #', 'Examen terminal #', 'Session #', 'PASS S2 #', '# - Session 1', 'Sujet # (suite)'])('année « %s »', (x) => { expect(resume(lire(sujet((n) => `${n}.`, '. ', (a) => x.replace('#', a)), corrige))).toEqual(attendu); });
  it('un point oublié sur une seule proposition', () => { const r = lire([page(['2025', `4. ${ENONCE}`, ...cinq('a').map((t): [string, number] => [t.replace('C. ', 'C '), 70])])], null); expect(r.questions[0]!.items.map((i) => i.l).join('')).toBe('ABCDE'); });
  it('une année seule avant une question est un bandeau, même si les propositions de la question d\'avant n\'ont pas été reconnues', () => {
    const r = lire([page([['2025', 285], `4. ${ENONCE}`, 'première idée inventée', 'seconde idée inventée', ['2024', 285], `3. ${ENONCE}`, ...cinq('mars')])], null);
    expect(r.questions.map((q) => [q.b.annee, q.n])).toEqual([[2025, 4], [2024, 3]]);
  });
  it('ni une question ni une proposition : quartile, coenzyme, « D-glucose », « C-terminal »', () => {
    const r = lire([page(['2025', '4. Une série inventée a pour quartiles', 'Q1 : 12', 'Q3 : 40', 'et le cofacteur', 'Q10 est mesuré. Laquelle (lesquelles) est (sont) exacte(s) ?', 'A. Une idée sur le', 'B-cellule inventée', 'B. Une autre', 'C-terminal de la protéine', 'C. Encore', 'D-glucose inventé', 'D. Presque', 'E. Fin'])], null);
    expect(r.questions.map((q) => [q.n, q.items.map((i) => i.l).join('')])).toEqual([[4, 'ABCDE']]);
    expect(r.questions[0]!.items[1]!.t).toBe('Une autre C-terminal de la protéine');
  });
});

describe('écritures du corrigé', () => {
  it.each(['Q# : ', 'Q#. ', 'Q#- ', 'QCM # : ', '#. ', '#) ', '# '])('grille « %sACE », même pour une ou deux questions', (x) => {
    const r = lire([page(['2025', `4. ${ENONCE}`, ...cinq('a'), '2024', `7. ${ENONCE}`, ...cinq('b')])], [page([[['2025', 100], ['2024', 200]], [[`${x.replace('#', '4')}ACE`, 90], [`${x.replace('#', '7')}BD`, 190]]])]);
    expect([resume(r), r.avis]).toEqual([['2025 Q4 ACE', '2024 Q7 BD'], []]);
  });
  it.each(['Q#', 'Q#.', 'Q# :', 'QCM #', '#-', 'Correction question #', 'Question # : ACE', '#. ACE'])('titre « %s » dans le détail', (x) => {
    expect(resume(lire([page(['2025', `4. ${ENONCE}`, ...cinq('a')])], [page(['2025', x.replace('#', '4'), ...vraiFaux('ACE')])]))).toEqual(['2025 Q4 ACE']);
  });
  it('grille et début du détail sur la même page : les explications ne sont pas perdues', () => {
    const r = lire([page(['2025', `4. ${ENONCE}`, ...cinq('a'), `5. ${ENONCE}`, ...cinq('b'), `6. ${ENONCE}`, ...cinq('c')])], [page([['2025', 100], ['Q4 : ACE', 90], ['Q5 : B', 90], ['Q6 : D', 90], null, ['2025', 285], 'Question 4', ...vraiFaux('ACE')])]);
    expect(resume(r)).toEqual(['2025 Q4 ACE', '2025 Q5 B', '2025 Q6 D']);
    expect(r.questions[0]!.just.B).toBe('raison inventée B');
  });
  it.each([['A. VRAI', [['A', true]]], ['B : FAUX : parce que', [['B', false]]], ['C. Vrai.', [['C', true]]], ['D) VRA', [['D', true]]], ['A. FAUX, B. VRAI et E. FAUX : tout', [['A', false], ['B', true], ['E', false]]], ['A. Vraiment pas', []], ['Faux ami', []]] as const)('%s', (t, attendu) => {
    expect(lireVraiFaux(t).map((x) => [x.l, x.v])).toEqual(attendu);
  });
});

describe('pages', () => {
  it('première page : titre sans « FC : », partie à part', () => {
    const lue = (t: string): unknown => { const p = couverture(t, 'CORRIGE'); return lireCouvertureAnnale(preparer([p, page([ENONCE])])[0]!, p); };
    expect(lue('FC : Titre inventé')).toEqual({ matiere: 'Matière inventée', titre: 'Titre inventé', partie: null, role: 'corrige', edition: '2025-2026' });
    expect(lue('Titre inventé - Partie 1/2')).toMatchObject({ titre: 'Titre inventé', partie: '1/2' });
  });
  it('filigrane, logo, en-tête et pied de page : jamais dans une question', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')], { numero: 2 }), page(['2024', `1. ${ENONCE}`, ...cinq('b')], { numero: 3 })], null);
    for (const q of r.questions) { expect(q.figures).toEqual([]); expect(q.enonce + q.items.map((i) => i.t).join()).not.toMatch(/Prépa|2025-2026/); expect(q.zones[0]!.y0).toBeGreaterThan(50); }
  });
  it('voile gris posé sous le filigrane : ni une figure, ni dessiné sans lui', () => {
    const r = lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')], { traits: [FILIGRANE] }), page(['2024', `1. ${ENONCE}`, ...cinq('b')])], null);
    expect(r.questions.map((q) => [q.image, q.figures.length])).toEqual([[false, 0], [false, 0]]);
    const ops = { save: 1, restore: 2, transform: 3, constructPath: 4, paintImageXObject: 5, endPath: 6, fill: 7 } as unknown as CodesAnnales;
    const liste = { fnArray: [1, 3, 5, 2, 4, 4, 4, 1, 3, 5], argsArray: [null, [454, 0, 0, 702, 70, 58], ['f', 600, 930], null, [7, [], [70, 58, 524, 760]], [6, [], [70, 58, 524, 760]], [7, [], [90, 300, 200, 400]], null, [100, 0, 0, 50, 90, 300], ['arbre', 100, 50]] };
    const filtre = sansImages([FILIGRANE], ops);
    expect(liste.fnArray.map((_, i) => filtre(i, liste))).toEqual([true, true, false, true, false, true, true, true, true, true]); // l'image et son voile seulement
  });
  it('page scannée : reconnue, même si son image est à la place du filigrane', () => {
    const scan = page([], { nue: true, images: [{ px: '1600x2300', x0: 0, y0: 0, x1: 595, y1: 842 }] });
    expect(preparer([scan, scan, scan]).map((p) => p.type)).toEqual(['scan', 'scan', 'scan']);
    expect(preparer([couverture('T', 'SUJET'), page(['2025', `1. ${ENONCE}`, ...cinq('a')]), scan]).map((p) => p.type).at(-1)).toBe('scan');
  });
  it('exposants et indices restent dans leur ligne', () => {
    const p: PageAnnale = { largeur: 595, hauteur: 842, images: [], traits: [], textes: [{ t: '0,9', x: 70, y: 500, l: 16, h: 11 }, { t: '20', x: 86, y: 505, l: 7, h: 7 }, { t: ' et H', x: 93, y: 500, l: 25, h: 11 }, { t: '2', x: 118, y: 498, l: 4, h: 7 }, { t: 'O', x: 122, y: 500, l: 8, h: 11 }] };
    expect(lignesDe(p, 1).map((l) => l.t)).toEqual(['0,9²⁰ et H₂O']);
  });
});

describe('figures (8.4)', () => {
  const arbre = { px: '300x200', x0: 180, y0: yDeLigne(9), x1: 380, y1: yDeLigne(3) };
  const q = (extra: (string | null | [string, number])[] = []): PageAnnale[] => [page(['2025', `1. Sur l’arbre suivant. ${ENONCE}`, ...(extra.length ? extra : [null]), null, null, null, null, null, null, null, ...cinq('a')].slice(0, 15 + extra.length), { images: [arbre] }), page(['2024', `1. ${ENONCE}`, ...cinq('b')])];
  it('entre l’énoncé et les items : découpée, le texte reste du texte', () => {
    const r = lire(q(), null).questions[0]!;
    expect(r.image).toBe(false);
    expect(r.items).toHaveLength(5);
    expect(r.figures).toHaveLength(1);
    expect(r.figures[0]!.x0).toBeCloseTo(174); expect(r.figures[0]!.y1).toBeCloseTo(arbre.y1 + 4);
  });
  it('étiquettes à côté de la figure : avec l’image, pas dans l’énoncé', () => {
    const r = lire(q([null, null, ['II', 160]]), null).questions[0]!;
    expect(r.enonce).not.toMatch(/II/);
    expect(r.figures[0]!.x0).toBeLessThan(160);
  });
  it('doute (image sur les items, figure annoncée mais absente) : toute la question en image', () => {
    const sur = { ...arbre, y0: yDeLigne(4), y1: yDeLigne(2), x0: 60 };
    expect(lire([page(['2025', `1. ${ENONCE}`, ...cinq('a')], { images: [sur] }), page(['2024', `1. ${ENONCE}`, ...cinq('b')])], null).questions.map((x) => x.image)).toEqual([true, false]);
    expect(lire([page(['2025', `1. À propos du schéma ci-dessous. ${ENONCE}`, ...cinq('a')])], null).questions[0]!.image).toBe(true);
  });
  it('tableau dessiné avec des traits : une figure aussi', () => {
    const traits = [{ x0: 100, y0: yDeLigne(5) - 4, x1: 400, y1: yDeLigne(3) + 12 }];
    const r = lire([page(['2025', `1. Voici le tableau suivant. ${ENONCE}`, null, [['génotype', 120], ['effectif', 300]], [['AA', 120], ['12', 300]], [['Aa', 120], ['30', 300]], null, ...cinq('a')], { traits })], null).questions[0]!;
    expect(r).toMatchObject({ image: false });
    expect(r.figures).toHaveLength(1);
    expect(r.enonce).not.toMatch(/génotype|30/);
  });
  it('biostatistique et biophysique : toute la question en image (8.4)', () => { expect(lire(q(), null, { calcul: true }).questions.every((x) => x.image && x.zones.length > 0)).toBe(true); });
});
