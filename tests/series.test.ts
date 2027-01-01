import { describe, expect, it } from 'vitest';
import { assembler, lireCorrige, lireReponse, lireSujet, lireVraiFaux, preparer, sansEntete, scansUtiles, type PageAnnale } from '../src/domain/annales';
import { pourCorrige, pourSujet } from '../src/domain/scanAnnales';
import { bandeauSerie, desaccord, grouperSeries, idSerie, lireCouvertureSerie, nomSerie, roleSerie, serieDuNom, type FichierSerie, type Serie } from '../src/domain/series';
import { cinq, ENONCE, page, vraiFaux, type LignePage } from './aides/pagesAnnales';

// QE, Séances, colles et EBC (étape 6, livraison 2) : pages et noms inventés. Les vrais PDF : tests-prives/series.test.ts.
const nom = (n: string): string | null => { const s = serieDuNom(n); return s && nomSerie(s); };
const lire = (s: PageAnnale[], c: PageAnnale[], calcul = false) => {
  const fixe = bandeauSerie({ t: 'seance', n: 1, qs: false, video: false, titre: null, partie: null }, '2025-2026'), sujet = lireSujet(preparer(s), { calcul, fixe });
  return assembler(sujet, lireCorrige(preparer(c), sujet.questions, new Map(), 0, fixe), 0);
};
const titre = (...l: LignePage[]): PageAnnale => page([['Matière inventée', 200], null, ...l]);
const SUJET = titre(['Séance n°41', 240], null, ['SUJET', 260]), CORRIGE = titre(['Séance n°41', 240], null, ['CORRIGE', 260]);
const avecDetail = (...l: LignePage[]) => lire([SUJET, page([`1. ${ENONCE}`, ...cinq('un')])], [CORRIGE, page(l)]).questions[0]!;
const scan = (): PageAnnale => page([], { nue: true, images: [{ px: '1654x2339', x0: 0, y0: 0, x1: 595, y1: 842 }] });

describe('reconnaître une série à son nom', () => {
  it('QE, Séances, Qsupp, colles, EBC, malgré les noms irréguliers', () => {
    expect(['QE 46 sujet Theme un.pdf', 'QE FC3 correc Theme-deux (F).pdf', 'QE n 46 corrige Theme un Parties 3 and 4.pdf', 'QE_40_sujet_Thème-trois.pdf', 'Seance 45 Sujet.pdf', 'Séance-45-Qsupp-correc (F).pdf', 'Seance n°42 Video sujet.pdf', 'Colle 54 correc.pdf', 'Colle 55 SUJET VERSION FICTIVE.pdf', 'EBC91 sujet version fictive.pdf', 'EBC-92-sujet-etudiant.pdf'].map(nom))
      .toEqual(['QE 46 · Theme un', 'QE 3 · Theme deux', 'QE 46 · Theme un, partie 3 et 4', 'QE 40 · Thème trois', 'Séance 45', 'Séance 45 · QCM supplémentaires', 'Séance 42 · vidéo', 'Colle 54', 'Colle 55', 'EBC 91', 'EBC 92']);
    expect(['Colle 53 Classement.pdf', 'Matiere - Colle _Resultats par ID(4).pdf', 'Colle _stat(2).pdf', 'FC actu 3 Theme.pdf', 'Consignes.pdf'].map(nom)).toEqual([null, null, null, null, null]);
    expect(['QE 46 correc X.pdf', 'QE 46 corrigé X.pdf', 'Seance 45 Cor.pdf', 'Colle 51 Sujet.pdf', 'Colle 51.pdf'].map(roleSerie)).toEqual(['corrige', 'corrige', 'corrige', 'sujet', null]);
  });
  it('identifiant : une autre édition ou une autre série est un autre document', () => {
    const id = (n: string, ed: string) => idSerie('bca', serieDuNom(n)!, ed);
    expect(new Set([id('Seance 45 sujet.pdf', '2025-2026'), id('Seance 45 sujet.pdf', '2026-2027'), id('Seance 45 Qsupp sujet.pdf', '2025-2026'), id('Colle 55 sujet.pdf', '2025-2026')]).size).toBe(4);
    expect(id('Seance 45 sujet.pdf', '2025-2026')).toBe(id('Séance-45 corrigé (F).pdf', '2025-2026'));
  });
});

describe('quel corrigé avec quel sujet', () => {
  const g = (...noms: string[]) => grouperSeries(noms.map((n): FichierSerie => ({ id: n, nom: `${n}.pdf`, m: 'bca', annee: 'precedente', version: '1', dossier: 'QE' }))).map((x) => `${x.sujet?.id ?? '-'} + ${x.corrige?.id ?? '-'}`).sort();
  it('Séance et Qsupp : chacun avec le corrigé de sa série, jamais l’autre', () => {
    expect(g('Seance 45 Sujet', 'Seance 45 Qsupp', 'Seance 45 correc', 'Seance 45 Qsupp corrige')).toEqual(['Seance 45 Qsupp + Seance 45 Qsupp corrige', 'Seance 45 Sujet + Seance 45 correc']);
    expect(g('Seance 46 Sujet', 'Seance 46 Qsupp correc')).toEqual(['- + Seance 46 Qsupp correc', 'Seance 46 Sujet + -']);
    expect(g('Seance 41 sujet', 'Seance 42 correc', 'Colle 51 correc')).toEqual(['- + Colle 51 correc', '- + Seance 42 correc', 'Seance 41 sujet + -']);
  });
  it('« Video » : une Séance comme les autres', () => {
    expect(g('Seance 43 Video sujet', 'Seance 43 Video correc', 'Seance 43 sujet', 'Seance 43 correc')).toEqual(['Seance 43 Video sujet + Seance 43 Video correc', 'Seance 43 sujet + Seance 43 correc']);
    expect(g('Seance 44 Video sujet', 'Seance 44 correc')).toEqual(['Seance 44 Video sujet + Seance 44 correc']);
  });
  it('QE : le titre autant que le numéro, plusieurs QE par chapitre', () => {
    expect(g('QE 46 sujet Signaux inventes', 'QE n 46 corrige Signaux inventes', 'QE FC3 sujet Parois fictives', 'QE 4 correc Parois fictives')).toEqual(['QE 46 sujet Signaux inventes + QE n 46 corrige Signaux inventes', 'QE FC3 sujet Parois fictives + QE 4 correc Parois fictives']);
    expect(g('QE 46 sujet Signaux inventes Parties 1 and 2', 'QE 46 sujet Signaux inventes Parties 3 and 4', 'QE 46 correc Signaux inventes Parties 3 and 4', 'QE 46 correc Signaux inventes Parties 1 and 2'))
      .toEqual(['QE 46 sujet Signaux inventes Parties 1 and 2 + QE 46 correc Signaux inventes Parties 1 and 2', 'QE 46 sujet Signaux inventes Parties 3 and 4 + QE 46 correc Signaux inventes Parties 3 and 4']);
    expect(g('QE 47 sujet', 'QE 47 correc Moteurs fictifs', 'QE 48 sujet Ondes fausses', 'QE 48 correc Optique')).toEqual(['- + QE 48 correc Optique', 'QE 47 sujet + QE 47 correc Moteurs fictifs', 'QE 48 sujet Ondes fausses + -']);
  });
  it('première page : elle dit quand les deux ne vont pas ensemble', () => {
    const c = (...l: LignePage[]): Serie => { const b = titre(...l); return lireCouvertureSerie(preparer([b])[0]!, b).serie!; };
    const seance = c(['Séance n° 6', 240], ['=', 290], ['Séance type concours', 200]), qs = c(['QCM supplémentaires', 200], ['Séance n° 6', 240], ['CORRIGE', 260]);
    expect([seance.qs, qs.qs, desaccord(seance, qs)]).toEqual([false, true, expect.stringMatching(/deux documents différents/)]);
    const qe = c(['QCM d’entraînement', 200], ['Fiche de cours n°7', 200], ['Thème un', 220], ['SUJET', 260]);
    expect(qe).toMatchObject({ t: 'qe', n: 7, titre: 'Thème un' });
    expect([desaccord(qe, { ...qe, n: 8 }), desaccord(qe, { ...qe, titre: 'Autre chose' })]).toEqual([null, expect.stringMatching(/deux titres/)]);
  });
});

describe('lire une série', () => {
  it('couverture, consignes, grille plus longue que les questions, pages blanches : aucune question en trop', () => {
    const couv = titre(['Colle n° 55', 240], 'Consignes de réponses :', 'Vous devez exprimer votre réponse en cochant la ou les lettres.', 'NOM :   Prénom :', ['Grille de réponses :', 250], '1. A B C D E', '2. A B C D E', '3. A B C D E');
    const r = lire([couv, page([]), page([`1. ${ENONCE}`, ...cinq('un'), null, `2. ${ENONCE}`, ...cinq('deux')])], [CORRIGE, page(['Question 1', 'Réponses : AD', ...vraiFaux('AD'), 'Question 2', 'Réponse : E', ...vraiFaux('E')])]);
    expect(r.questions.map((q) => [q.n, q.rep, q.enonce, q.avis])).toEqual([[1, 'AD', ENONCE, []], [2, 'E', ENONCE, []]]);
    expect(r.avis).toEqual([]);
  });
  const q = (n: number, mot = `q${n}`, e = ENONCE) => [`${n}. ${e}`, ...cinq(mot)];
  const corrigeDe = (...n: number[]) => page(n.flatMap((x) => [`Question ${x}`, `Réponse : ${'ABCDE'[x % 5]}`]));
  it('page de consignes : « votre cahier comporte 25 pages » n’est pas la question 25, et la question 1 reste la 1', () => {
    const consignes: LignePage[] = [['INSTRUCTIONS GÉNÉRALES', 200], 'Durée de l’épreuve : 1 heure', 'Avant de commencer, vérifiez que votre cahier comporte bien', '25 Pages numérotées de 1 à 25', '1. Éteignez votre téléphone', '2. Une seule feuille de réponses par étudiant', '3. Aucune sortie avant la fin'];
    const fin = (r: ReturnType<typeof lire>) => [r.questions.map((x) => [x.n, x.rep, x.enonce, x.items.length, x.avis.length]), r.avis];
    const attendu = [[1, 2, 25].map((n) => [n, 'ABCDE'[n % 5], ENONCE, 5, 0]), []];
    const suite = page([...q(2), ...q(25)]), c = [CORRIGE, corrigeDe(1, 2, 25)];
    expect(fin(lire([SUJET, page(consignes), page(q(1)), suite], c)), 'sur sa page').toEqual(attendu);
    expect(fin(lire([SUJET, page([...consignes, ...q(1)]), suite], c)), 'au-dessus de la question 1').toEqual(attendu);
    expect(fin(lire([SUJET, page(['25 QCM en tout, une heure', ...q(1)]), suite], c)), 'sans titre').toEqual(attendu);
    // Une liste dans l'énoncé de la question 1, ou un sujet qui commence plus loin : rien n'est coupé.
    expect(lire([SUJET, page([...consignes, `1. ${ENONCE}`, '1. Un fait inventé', '2. Un autre fait', ...cinq('un')])], [CORRIGE, corrigeDe(1)]).questions.map((x) => [x.n, x.enonce.length > ENONCE.length + 20, x.rep])).toEqual([[1, true, 'B']]);
    expect(lire([SUJET, page([`12. Un cas inventé : laquelle de ces propositions est exacte ?`, '1 Tube a été pris', ...cinq('a')])], [CORRIGE, corrigeDe(12)]).questions.map((x) => [x.n, x.rep])).toEqual([[12, 'C']]);
    // Données communes et « une seule réponse », écrites entre les consignes et la question 1 : gardées.
    expect(lire([SUJET, page([...consignes, 'Toutes les questions sont à complément simple', 'Questions 1 et 2 : données communes', 'Un cas inventé pour les deux', ...q(1, 'un', 'Quelle est la valeur inventée ?'), ...q(2)])], [CORRIGE, corrigeDe(1, 2)]).questions.map((x) => [x.n, x.commun, x.type])).toEqual([[1, 'Un cas inventé pour les deux', 'unique'], [2, 'Un cas inventé pour les deux', 'multiple']]);
    // Un deuxième cahier au milieu : ses consignes n'entrent ni dans la question d'avant, ni dans celle d'après.
    const milieu = lire([SUJET, page(q(1)), page(consignes), page(q(2))], [CORRIGE, corrigeDe(1, 2)]);
    expect([milieu.questions.map((x) => [x.n, x.rep, x.enonce, x.items.at(-1)!.t, x.zones.map((z) => z.p)]), milieu.avis]).toEqual([[[1, 'B', ENONCE, 'Proposition E inventée sur q1', [2]], [2, 'C', ENONCE, 'Proposition E inventée sur q2', [4]]], []]);
  });
  it('en-têtes et pieds de page : jamais dans un énoncé, un item ou une explication, même loin du bord de la page', () => {
    const entete = (n: number): LignePage[] => ['Examen blanc n°9 – Matière inventée', [['Nom :', 70], ['Prénom :', 260]], 'Numéro d’étudiant : ……………', `Page ${n}/4`];
    const s = [SUJET, page([...entete(2), '1. Un cas inventé commence ici et continue', 'sur la page suivante']), page([...entete(3), 'avec sa fin : laquelle est exacte ?', ...cinq('un').slice(0, 3)]), page([...entete(4), ...cinq('un').slice(3), ...q(2)])];
    const c = [CORRIGE, page([...entete(2), 'Question 1', 'A. VRAI', 'B. FAUX : raison inventée', 'coupée par la page']), page([...entete(3), 'puis finie', 'C. FAUX', 'D. FAUX', 'E. FAUX', 'Question 2', 'Réponse : B'])];
    const r = lire(s, c);
    expect([r.questions.map((x) => [x.n, x.rep, x.enonce.replace(/\n/g, ' '), x.items.map((i) => i.t)]), r.avis]).toEqual([[[1, 'A', 'Un cas inventé commence ici et continue sur la page suivante avec sa fin : laquelle est exacte ?', cinq('un').map((x) => x.slice(3))], [2, 'B', ENONCE, cinq('q2').map((x) => x.slice(3))]], []]);
    expect(r.questions[0]!.just.B).toBe('raison inventée coupée par la page puis finie');
    // « EBC » et « Nom » en bas de la première page : ses questions restent.
    expect(lire([page([...q(1), null, 'Nom :', 'Épreuve blanche n°9'])], [CORRIGE, corrigeDe(1)]).questions.map((x) => [x.n, x.rep])).toEqual([[1, 'B']]);
    // Ce qui revient en haut des pages sans être un en-tête.
    const meme = lire([SUJET, ...[1, 2, 3].map((n) => page(q(n)))], [CORRIGE, corrigeDe(1, 2, 3)]);
    expect(meme.questions.map((x) => [x.n, x.rep, x.enonce])).toEqual([1, 2, 3].map((n) => [n, 'ABCDE'[n % 5], ENONCE]));
  });
  it('en-têtes dans une réponse de Gemini, même déjà gardée : retirés ; un énoncé qui parle d’un nom ou d’un examen ne perd rien', () => {
    expect(sansEntete('Un cas inventé Nom : ……… Prénom : ……… Numéro d’étudiant : ……… Examen blanc n°9 – 2025-2026 Page 3/12 continue ici')).toBe('Un cas inventé continue ici');
    expect(sansEntete('Un cas inventé\nNOM : Prénom :\nPage 3\ncontinue ici')).toBe('Un cas inventé\ncontinue ici');
    expect(sansEntete('Un cas EBC 99 de Matière inventée continue', 'EBC 99 de Matière inventée')).toBe('Un cas continue');
    for (const t of ['Le nom : il vient du grec. Quel examen demander ?', 'L’examen clinique de la page 3 montre', 'Quel est le prénom du patient ?', 'Une colle  à   deux composants']) expect(sansEntete(t, 'Colle 59')).toBe(t);
    const g = preparer([scan()])[0]!, lue = { couverture: null, grille: [], questions: [{ annee: null, numero: 1, commun: 'Nom : Prénom :', enonce: 'Nom : Prénom : Laquelle est exacte ?', items: [{ l: 'A', t: 'Un item Page 3/12', v: true, j: 'Une raison Numéro d’étudiant : …' }], figure: false, haut: 0, bas: 500 }] };
    expect(pourSujet(lue, g)[0]).toMatchObject({ commun: null, enonce: 'Laquelle est exacte ?', items: [{ l: 'A', t: 'Un item' }] });
    expect(pourCorrige(lue, g).questions[0]!.just).toEqual({ A: 'Une raison' });
  });
  it('page scannée au milieu de pages tapées : ses questions gardent leur place et leur corrigé', () => {
    const lue = { couverture: null, grille: [], questions: [{ annee: null, numero: 3, commun: null, enonce: ENONCE, items: 'ABCDE'.split('').map((l) => ({ l, t: `image ${l}`, v: null, j: null })), figure: false, haut: 0, bas: 900 }] };
    const pages = preparer([SUJET, page([...q(1), ...q(2)]), scan(), page([...q(4), ...q(5)])]);
    const r = assembler(lireSujet(pages, { calcul: false, fixe: bandeauSerie(serieDuNom('Colle 55')!, '2025-2026'), scans: new Map([[3, pourSujet(lue, pages[2]!)]]) }), lireCorrige(preparer([CORRIGE, corrigeDe(1, 2, 3, 4, 5)]), null, new Map(), 0, bandeauSerie(serieDuNom('Colle 55')!, '2025-2026')), 0);
    expect(r.questions.map((x) => [x.n, x.rep, x.avis])).toEqual([1, 2, 3, 4, 5].map((n) => [n, 'ABCDE'[n % 5], []]));
  });
  it('pied de la première page : jamais dans l’item au-dessus', () => {
    const pied = (n: number): LignePage[] => [['Nom : ……… Prénom : ………', 120], `Page ${n}/3`];
    const r = lire([page([...q(1), ...pied(1)]), page([...q(2), ...pied(2)]), page([...q(3), ...pied(3)])], [CORRIGE, corrigeDe(1, 2, 3)]);
    expect(r.questions.map((x) => [x.n, x.rep, x.items.at(-1)!.t])).toEqual([1, 2, 3].map((n) => [n, 'ABCDE'[n % 5], `Proposition E inventée sur q${n}`]));
  });
  it('deux réponses différentes sous le même numéro du corrigé : aucune n’est prise, et c’est dit', () => {
    const r = lire([SUJET, page(q(1))], [CORRIGE, page(['Question 1', 'Réponse : B', 'Question 1', 'Réponse : D'])]);
    expect(r.questions.map((x) => [x.rep, x.avis])).toEqual([[null, [expect.stringMatching(/deux réponses différentes.*aucun corrigé rattaché/)]]]);
  });
  it('numéro en double ou pas à sa place : jamais un corrigé au hasard ; recopiée à l’identique : une seule, sans message', () => {
    const fait = (s: LignePage[], ...c: number[]) => { const r = lire([SUJET, page(s)], [CORRIGE, corrigeDe(...c)]); return [r.questions.map((x) => `${x.n} ${x.items[0]!.t.split(' ').at(-1)} ${x.rep} ${x.avis.length}`), r.avis]; };
    expect(fait([...q(1), ...q(2), ...q(2), ...q(3)], 1, 2, 3)).toEqual([['1 q1 B 0', '2 q2 C 0', '3 q3 D 0'], []]);
    // Deux questions différentes, rien ne dit laquelle est la vraie.
    expect(fait([...q(1), ...q(2, 'loutre'), ...q(2, 'castor'), ...q(3)], 1, 2, 3)).toEqual([['1 q1 B 0', '2 loutre null 1', '3 q3 D 0'], [expect.stringMatching(/question 2 : écrite deux fois dans le sujet, la seconde/)]]);
    // La première porte un numéro qui n'est pas le sien : la vraie 4 garde son corrigé, la 1 est dite manquante.
    expect(fait([...q(4, 'loutre'), ...q(2), ...q(3), ...q(4)], 1, 2, 3, 4)).toEqual([['2 q2 C 0', '3 q3 D 0', '4 q4 E 0'], [expect.stringMatching(/question 4 : .*pas à sa place/), expect.stringMatching(/question 1 : dans le corrigé, pas dans le sujet/)]]);
    expect(fait([...q(4, 'loutre'), ...q(2), ...q(3)], 1, 2, 3, 4)[0]).toEqual(['4 loutre null 1', '2 q2 C 0', '3 q3 D 0']);
    // Deux réponses différentes sous le même numéro du corrigé : aucune n'est prise.
    const deux = lire([SUJET, page([...q(1), ...q(2)])], [CORRIGE, page(['Question 1', 'Réponse : A', 'Question 1', 'Réponse : D', 'Question 2', 'Réponse : B'])]);
    expect(deux.questions.map((x) => [x.rep, x.avis.length])).toEqual([[null, 1], ['B', 0]]);
  });
  it('titres en haut de chaque page du corrigé (« Q5 », « 7. ») : pas pris pour un en-tête', () => {
    const q = (n: number) => page([`${n}. ${ENONCE}`, ...cinq(`q${n}`)]);
    const haut = (t: string, justes: string): PageAnnale => { const p = page([null, ...vraiFaux(justes)]); p.textes.push({ t, x: 64, y: 760, l: 14, h: 11 }); return p; };
    expect(lire([SUJET, q(1), q(2), q(3)], [CORRIGE, haut('Q1', 'A'), haut('Q2', 'B'), haut('Q3', 'C')]).questions.map((x) => x.rep)).toEqual(['A', 'B', 'C']);
    expect(lire([SUJET, q(1), q(2), q(3)], [CORRIGE, haut('1.', 'A'), haut('2.', 'B'), haut('3.', 'C')]).questions.map((x) => x.rep)).toEqual(['A', 'B', 'C']);
  });
  it('corrigé qui ne donne que la bonne réponse : « D. VRAI », « Réponse D », « 1. Réponse : D »', () => {
    const q = (...l: LignePage[]) => lire([SUJET, page(['1. Quelle est la valeur inventée ?', ...cinq('un')])], [CORRIGE, page(l)], true).questions[0]!;
    for (const l of [['Q1', 'D. VRAI', 'Un calcul inventé'], ['1.', 'Un calcul inventé', ['Réponse D', 260]], ['1. Réponse : D', 'Un calcul inventé']] as LignePage[][]) expect(q(...l)).toMatchObject({ rep: 'D', avis: [] });
    // Plusieurs réponses possibles et un seul verdict écrit : il en manque peut-être, c'est dit.
    expect(avecDetail('Q1', 'D. VRAI')).toMatchObject({ rep: null, avis: expect.arrayContaining([expect.stringMatching(/incomplet/)]) });
  });
  it('corrigé groupé : « A, C. Faux », « B. Vrai / D. Faux », « A. FAUX*** »', () => {
    const q = avecDetail('Question 1', 'A, C. Faux : raison commune', 'B. Vrai / D. Faux', 'E. VRAI.');
    expect(q).toMatchObject({ rep: 'BE', just: { A: 'raison commune', C: 'raison commune' }, avis: [] });
    expect(lireVraiFaux('A. FAUX*** : raison').reste).toBe('raison');
    expect(lireVraiFaux('A et C. Vrai, B, D. Faux').map((x) => `${x.l}${x.v}`)).toEqual(['Atrue', 'Ctrue', 'Bfalse', 'Dfalse']);
    expect(['Réponses : A, C et E', 'Réponse : E.', 'La réponse D est juste', 'Réponse attendue'].map(lireReponse)).toEqual(['ACE', 'E', null, null]);
  });
  it('formulaire en image avant ou entre les questions : pas une question, pas envoyé ; page en image où il manque des numéros : si', () => {
    const q = (n: number) => page([`${n}. ${ENONCE}`, ...cinq(`q${n}`)]);
    const s = lireSujet(preparer([SUJET, scan(), q(1), scan(), q(2), scan(), q(5)]), { calcul: false, fixe: bandeauSerie(serieDuNom('Seance 41')!, null) });
    expect([s.questions.map((x) => x.n), s.formulaire, s.avis]).toEqual([[1, 2, 5], 2, ['page 6 : image pas encore lue']]);
    expect(scansUtiles(preparer([scan(), scan()]), [])).toEqual([1, 2]);
  });
  it('« toutes les questions sont à complément simple » : une seule réponse', () => {
    expect(lire([SUJET, page(['Toutes les questions sont à complément simple – Une seule réponse est possible', '1. Un énoncé inventé assez long, sélectionnez la proposition', ...cinq('un')])], [CORRIGE]).questions[0]).toMatchObject({ type: 'unique' });
  });
});
