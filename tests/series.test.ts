import { describe, expect, it } from 'vitest';
import { assembler, lireCorrige, lireReponse, lireSujet, lireVraiFaux, preparer, scansUtiles, type PageAnnale } from '../src/domain/annales';
import { bandeauSerie, desaccord, grouperSeries, idSerie, lireCouvertureSerie, nomSerie, roleSerie, serieDuNom, type FichierSerie, type Serie } from '../src/domain/series';
import { cinq, ENONCE, page, vraiFaux, type LignePage } from './aides/pagesAnnales';

// QE, Séances, colles et EBC (étape 6, livraison 2) : pages et noms inventés. Les vrais PDF : tests-prives/series.test.ts.
const nom = (n: string): string | null => { const s = serieDuNom(n); return s && nomSerie(s); };
const lire = (s: PageAnnale[], c: PageAnnale[], calcul = false) => {
  const fixe = bandeauSerie({ t: 'seance', n: 1, qs: false, video: false, titre: null, partie: null }, '2025-2026'), sujet = lireSujet(preparer(s), { calcul, fixe });
  return assembler(sujet, lireCorrige(preparer(c), sujet.questions, new Map(), 0, fixe), 0);
};
const titre = (...l: LignePage[]): PageAnnale => page([['Matière inventée', 200], null, ...l]);
const SUJET = titre(['Séance n°1', 240], null, ['SUJET', 260]), CORRIGE = titre(['Séance n°1', 240], null, ['CORRIGE', 260]);
const avecDetail = (...l: LignePage[]) => lire([SUJET, page([`1. ${ENONCE}`, ...cinq('un')])], [CORRIGE, page(l)]).questions[0]!;
const scan = (): PageAnnale => page([], { nue: true, images: [{ px: '1654x2339', x0: 0, y0: 0, x1: 595, y1: 842 }] });

describe('reconnaître une série à son nom', () => {
  it('QE, Séances, Qsupp, colles, EBC, malgré les noms irréguliers', () => {
    expect(['QE 6 sujet Theme un.pdf', 'QE FC3 correc Theme-deux (F).pdf', 'QE n 6 corrige Theme un Parties 3 and 4.pdf', 'QE_10_sujet_Thème-trois.pdf', 'Seance 5 Sujet.pdf', 'Séance-5-Qsupp-correc (F).pdf', 'Seance n°2 Video sujet.pdf', 'Colle 4 correc.pdf', 'Colle 5 SUJET EN LIGNE.pdf', 'EBC1 sujet en ligne.pdf', 'EBC-2-sujet-etudiant.pdf'].map(nom))
      .toEqual(['QE 6 · Theme un', 'QE 3 · Theme deux', 'QE 6 · Theme un, partie 3 et 4', 'QE 10 · Thème trois', 'Séance 5', 'Séance 5 · QCM supplémentaires', 'Séance 2 · vidéo', 'Colle 4', 'Colle 5', 'EBC 1', 'EBC 2']);
    expect(['Colle 3 Classement.pdf', 'Matiere - Colle _Resultats par ID(4).pdf', 'Colle _stat(2).pdf', 'FC actu 3 Theme.pdf', 'Consignes.pdf'].map(nom)).toEqual([null, null, null, null, null]);
    expect(['QE 6 correc X.pdf', 'QE 6 corrigé X.pdf', 'Seance 5 Cor.pdf', 'Colle 1 Sujet.pdf', 'Colle 1.pdf'].map(roleSerie)).toEqual(['corrige', 'corrige', 'corrige', 'sujet', null]);
  });
  it('identifiant : une autre édition ou une autre série est un autre document', () => {
    const id = (n: string, ed: string) => idSerie('bca', serieDuNom(n)!, ed);
    expect(new Set([id('Seance 5 sujet.pdf', '2025-2026'), id('Seance 5 sujet.pdf', '2026-2027'), id('Seance 5 Qsupp sujet.pdf', '2025-2026'), id('Colle 5 sujet.pdf', '2025-2026')]).size).toBe(4);
    expect(id('Seance 5 sujet.pdf', '2025-2026')).toBe(id('Séance-5 corrigé (F).pdf', '2025-2026'));
  });
});

describe('quel corrigé avec quel sujet', () => {
  const g = (...noms: string[]) => grouperSeries(noms.map((n): FichierSerie => ({ id: n, nom: `${n}.pdf`, m: 'bca', annee: 'precedente', version: '1', dossier: 'QE' }))).map((x) => `${x.sujet?.id ?? '-'} + ${x.corrige?.id ?? '-'}`).sort();
  it('Séance et Qsupp : chacun avec le corrigé de sa série, jamais l’autre', () => {
    expect(g('Seance 5 Sujet', 'Seance 5 Qsupp', 'Seance 5 correc', 'Seance 5 Qsupp corrige')).toEqual(['Seance 5 Qsupp + Seance 5 Qsupp corrige', 'Seance 5 Sujet + Seance 5 correc']);
    expect(g('Seance 6 Sujet', 'Seance 6 Qsupp correc')).toEqual(['- + Seance 6 Qsupp correc', 'Seance 6 Sujet + -']);
    expect(g('Seance 1 sujet', 'Seance 2 correc', 'Colle 1 correc')).toEqual(['- + Colle 1 correc', '- + Seance 2 correc', 'Seance 1 sujet + -']);
  });
  it('« Video » : une Séance comme les autres', () => {
    expect(g('Seance 3 Video sujet', 'Seance 3 Video correc', 'Seance 3 sujet', 'Seance 3 correc')).toEqual(['Seance 3 Video sujet + Seance 3 Video correc', 'Seance 3 sujet + Seance 3 correc']);
    expect(g('Seance 4 Video sujet', 'Seance 4 correc')).toEqual(['Seance 4 Video sujet + Seance 4 correc']);
  });
  it('QE : le titre autant que le numéro, plusieurs QE par chapitre', () => {
    expect(g('QE 6 sujet Signaux inventes', 'QE n 6 corrige Signaux inventes', 'QE FC3 sujet Parois fictives', 'QE 4 correc Parois fictives')).toEqual(['QE 6 sujet Signaux inventes + QE n 6 corrige Signaux inventes', 'QE FC3 sujet Parois fictives + QE 4 correc Parois fictives']);
    expect(g('QE 6 sujet Signaux inventes Parties 1 and 2', 'QE 6 sujet Signaux inventes Parties 3 and 4', 'QE 6 correc Signaux inventes Parties 3 and 4', 'QE 6 correc Signaux inventes Parties 1 and 2'))
      .toEqual(['QE 6 sujet Signaux inventes Parties 1 and 2 + QE 6 correc Signaux inventes Parties 1 and 2', 'QE 6 sujet Signaux inventes Parties 3 and 4 + QE 6 correc Signaux inventes Parties 3 and 4']);
    expect(g('QE 7 sujet', 'QE 7 correc Moteurs fictifs', 'QE 8 sujet Ondes fausses', 'QE 8 correc Optique')).toEqual(['- + QE 8 correc Optique', 'QE 7 sujet + QE 7 correc Moteurs fictifs', 'QE 8 sujet Ondes fausses + -']);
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
    const couv = titre(['Colle n° 5', 240], 'Consignes de réponses :', 'Vous devez exprimer votre réponse en cochant la ou les lettres.', 'NOM :   Prénom :', ['Grille de réponses :', 250], '1. A B C D E', '2. A B C D E', '3. A B C D E');
    const r = lire([couv, page([]), page([`1. ${ENONCE}`, ...cinq('un'), null, `2. ${ENONCE}`, ...cinq('deux')])], [CORRIGE, page(['Question 1', 'Réponses : AD', ...vraiFaux('AD'), 'Question 2', 'Réponse : E', ...vraiFaux('E')])]);
    expect(r.questions.map((q) => [q.n, q.rep, q.enonce, q.avis])).toEqual([[1, 'AD', ENONCE, []], [2, 'E', ENONCE, []]]);
    expect(r.avis).toEqual([]);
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
    const s = lireSujet(preparer([SUJET, scan(), q(1), scan(), q(2), scan(), q(5)]), { calcul: false, fixe: bandeauSerie(serieDuNom('Seance 1')!, null) });
    expect([s.questions.map((x) => x.n), s.formulaire, s.avis]).toEqual([[1, 2, 5], 2, ['page 6 : image pas encore lue']]);
    expect(scansUtiles(preparer([scan(), scan()]), [])).toEqual([1, 2]);
  });
  it('« toutes les questions sont à complément simple » : une seule réponse', () => {
    expect(lire([SUJET, page(['Toutes les questions sont à complément simple – Une seule réponse est possible', '1. Un énoncé inventé assez long, sélectionnez la proposition', ...cinq('un')])], [CORRIGE]).questions[0]).toMatchObject({ type: 'unique' });
  });
});
