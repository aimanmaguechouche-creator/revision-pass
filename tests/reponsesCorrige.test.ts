// Retouches du 02/01/2027 (h à l) : numéros pris par un autre chapitre, tableau mal numéroté, formes du corrigé, réponse cherchée par Gemini, réponse mise par moi.
// Tout est inventé (ce dépôt est public).
import { describe, expect, it } from 'vitest';
import { assembler, lireConclusion, lireCorrige, lireSujet, lireVraiFaux, preparer, type PageAnnale } from '../src/domain/annales';
import type { FichierSuivi } from '../src/domain/chapitres';
import { itemsMontres, signalements, sourceReponse, type Question } from '../src/domain/questions';
import { CONSIGNE_REPONSES, demandeReponses, pagesAEnvoyer, reponsesDepuisGemini } from '../src/domain/reponseCorrige';
import { pointsDe, type Reponse } from '../src/domain/reponses';
import { fichier, monde } from './aides/mondeAnnales';
import { cinq, couverture, ENONCE, page, vraiFaux, type LignePage } from './aides/pagesAnnales';

const lire = (sujet: LignePage[], corrige: LignePage[][]) => {
  const s = lireSujet(preparer([couverture('FC : Titre inventé', 'SUJET'), page(sujet)]), { calcul: false });
  return assembler(s, lireCorrige(preparer([couverture('FC : Titre inventé', 'CORRIGE'), ...corrige.map((l) => page(l))]), s.questions), 2021);
};
const tableau = (annee: string, ...cases: string[]): LignePage[] => [['TABLEAU DE REPONSES', 220], [annee, 200], ...cases.map((c): LignePage => [c, 200])];
const une = ['2024', `1. ${ENONCE}`, ...cinq('a')];

describe('formes du corrigé', () => {
  const avec = (detail: string[], grille?: string, enonce = ENONCE) => lire(['2024', `1. ${enonce}`, ...cinq('a')], [...(grille ? [tableau('2024', `Q1 : ${grille}`)] : []), ['2024', 'Question 1', ...detail]]).questions[0]!;
  it('« soit la réponse C » puis « A, B, D, E : Faux »', () => {
    for (const d of [['On calcule la valeur inventée, soit la réponse C', 'A, B, D, E : Faux'], ['A, B, D, E : Faux', 'Le calcul inventé donne 12, soit la réponse C.'], ['La valeur vaut 12 (fin du calcul, réponse C)', 'A, B, D et E : FAUX']]) expect(avec(d), d[0]).toMatchObject({ rep: 'C', detail: 'C', avis: [], vf: { A: false, C: true } });
  });
  it('« soit la réponse C » ne fait rien deviner : contredite, niée, incomplète, ou deux conclusions', () => {
    expect(avec(['On trouve 12, soit la réponse C', 'C. FAUX', 'A, B, D : Faux']).rep).toBeNull();
    expect(avec(['On trouve 12, soit la réponse C', 'A, B : Faux']).rep).toBeNull(); // D et E : rien ne le dit
    expect(avec(['On trouve 12, soit la réponse C', 'On trouve 15, soit la réponse D', 'A, B, E : Faux']).rep).toBeNull();
    expect(avec(['On trouve 12, soit la réponse C']).rep).toBeNull(); // plusieurs réponses possibles, et rien d'autre
    expect(['Ce n\'est donc pas la réponse C', 'On élimine donc la réponse C', 'soit la réponse Cellulaire', 'la réponse C dépend du milieu'].map(lireConclusion)).toEqual([null, null, null, null]);
    expect(['soit les réponses A et D.', 'La seule réponse possible est donc la réponse D.'].map(lireConclusion)).toEqual(['AD', 'D']);
  });
  it('une seule réponse possible, ou « inexacte » : la lettre annoncée est celle à cocher', () => {
    expect(avec(['On trouve 12, soit la réponse C'], undefined, 'Parmi les propositions suivantes, laquelle est exacte ?')).toMatchObject({ rep: 'C', avis: [] });
    expect(avec(['On cherche la fausse, soit la réponse C', 'A, B, D, E : Vrai'], undefined, 'Parmi les propositions suivantes, laquelle est inexacte ?')).toMatchObject({ rep: 'C', vf: { A: true, C: false } });
  });
  it('« Réponse(s) : ABCD », les propositions recopiées, puis « E : … » sans FAUX', () => {
    expect(avec([...cinq('a'), 'Réponse(s) : ABCD', 'E : Explication inventée de E', 'et sa suite.'])).toMatchObject({ rep: 'ABCD', detail: 'ABCD', avis: [], vf: { A: true, E: false }, just: { E: 'Explication inventée de E et sa suite.' } });
    expect(avec([...cinq('a'), 'Réponse(s) : BDE', 'A. Faux. Raison inventée', 'C. Faux. Autre raison'])).toMatchObject({ rep: 'BDE', avis: [], just: { A: 'Raison inventée' } });
    expect(avec(['Réponse(s) : BDE', 'B. Faux. Raison inventée']).rep).toBeNull(); // se contredit
  });
  it('corrigé qui recopie « 1. énoncé » : un titre seulement si c’est bien l’énoncé du sujet à ce numéro', () => {
    const avecTitre = (t: string) => lire(['2024', `1. Le castor inventé construit-il un barrage ? ${ENONCE}`, ...cinq('a'), `2. ${ENONCE}`, ...cinq('b')], [['2024', 'Question 2', ...vraiFaux('B'), t, ...cinq('a'), 'Réponse(s) : AC']]).questions.map((q) => q.rep);
    expect(avecTitre(`1. Le castor inventé construit-il un barrage ? ${ENONCE}`)).toEqual(['AC', 'B']);
    expect(avecTitre('1. Une autre phrase inventée, numérotée dans une explication')[0]).toBeNull();
  });
  it('« C. Rep : … » à la place de FAUX : lue, et son explication reste à elle', () => {
    const d = ['A. VRAI', 'B. FAUX : raison inventée B', 'C. Rep : la molécule inventée n\'est pas présente', 'D. VRAI', 'E. FAUX : raison inventée E'];
    expect(avec(d)).toMatchObject({ rep: 'AD', detail: 'AD', avis: [], vf: { C: false }, just: { B: 'raison inventée B', C: 'la molécule inventée n\'est pas présente' } });
    expect(avec(d, 'AD')).toMatchObject({ rep: 'AD', detail: 'AD', avis: [] });
  });
  it('« C. Rep : … » : le tableau dit le contraire, ou la phrase ne nie rien : pas deviné', () => {
    const d = (c: string) => ['A. VRAI', 'B. FAUX', `C. Rep : ${c}`, 'D. VRAI', 'E. FAUX'];
    expect(avec(d('elle n\'est pas présente'), 'ACD')).toMatchObject({ rep: 'ACD', detail: null });
    expect(avec(d('elle est bien présente'))).toMatchObject({ rep: null, detail: null });
  });
  it('les mêmes dites autrement ; un mot du cours n’est pas un verdict', () => {
    const vf = (t: string) => lireVraiFaux(t).map((x) => x.l + (x.v ? 'V' : 'F')).join('');
    expect(['Items A et C : Vrai', 'A est fausse.', 'B et D sont vraies : car', 'D. Son noyau inventé est central : FAUX', 'E. Elle est sphérique (VRAI)'].map(vf)).toEqual(['AVCV', 'AF', 'BVDV', 'DF', 'EV']);
    expect(['A. Fausse couche précoce', 'B. Correcte interprétation du test', 'E-cadhérines', 'A. Le résultat est faux positif'].map(vf)).toEqual(['', '', '', '']);
  });
});

describe('tableau de réponses mal numéroté', () => {
  const sujet = ['2024', ...[10, 11, 12, 13].flatMap((n) => [`${n}. ${ENONCE}`, ...cinq(`x${n}`)])];
  const detail = (sans?: number): LignePage[][] => [['2024', ...[10, 11].flatMap((n) => [`Question ${n}`, ...vraiFaux('AC')])], ['2024', ...[12, 13].flatMap((n) => [`Question ${n}`, ...vraiFaux('B', n === sans ? 'ABC' : 'ABCDE')])]];
  const grille = tableau('2024', 'Q6 : AC', 'Q7 : AC', 'Q8 : B', 'Q9 : B');
  it('« Q6 à Q9 » pour les questions 10 à 13 : rien de manquant n’est signalé', () => {
    const r = lire(sujet, [grille, ...detail()]);
    expect(r.questions.map((q) => [q.n, q.rep, q.avis])).toEqual([[10, 'AC', []], [11, 'AC', []], [12, 'B', []], [13, 'B', []]]);
    expect(r.avis).toEqual([]);
  });
  it('il ne sert alors à aucune question de cette année', () => {
    const r = lire(sujet, [tableau('2024', 'Q9 : AC', 'Q10 : AC', 'Q11 : B', 'Q12 : D'), ...detail(12)]);
    expect(r.questions.find((q) => q.n === 12)).toMatchObject({ rep: null, grille: null });
  });
  it('une question vraiment absente du sujet reste signalée', () => {
    expect(lire(sujet, [tableau('2024', 'Q10 : AC', 'Q11 : AC', 'Q12 : B', 'Q13 : B', 'Q14 : A'), ...detail()]).avis).toEqual(['2024, question 14 : dans le corrigé, pas dans le sujet']);
  });
});

// Deux chapitres inventés ; l'ancien avait rangé une question de 2020 sous 2021.
const duo = (id: string, nom: string): FichierSuivi[] => [fichier(`s${id}`, `ACC sujet ${nom}.pdf`), fichier(`c${id}`, `ACC correc ${nom}.pdf`)];
const pdfs = (id: string, titre: string, l: [string, number, string, string | string[]][]): Record<string, PageAnnale[]> => ({
  [`s${id}`]: [couverture(`FC : ${titre}`, 'SUJET'), ...l.map(([a, n, mot]) => page([a, `${n}. Énoncé ${mot} ${mot}bis ${mot}ter ?`, ...[...'ABCDE'].map((x) => `${x}. ${mot}${x.toLowerCase()}uvw ${mot}${x.toLowerCase()}xyz`)]))],
  [`c${id}`]: [couverture(`FC : ${titre}`, 'CORRIGE'), ...l.map(([a, n, , rep]) => page([a, `Question ${n}`, ...(typeof rep === 'string' ? vraiFaux(rep) : rep)]))],
});
describe('numéro pris par un autre chapitre', () => {
  const depart = async (faite: boolean) => {
    const m = await monde({ fichiers: duo('1', 'Marais'), pdf: pdfs('1', 'Marais', [['2021', 4, 'heron', 'A'], ['2020', 11, 'grenouille', 'BC']]) });
    await m.annales.travailler();
    expect(m.annales.toutes().map((q) => q.id)).toEqual(['bca:2021:4']);
    // Comme l'écrivait l'ancienne lecture : la question 11 de 2020 sous 2021, avec la réponse du corrigé.
    const q = m.annales.question('bca:2021:4')!, c = m.annales.chapitres()[0]!;
    const mal = { ...q, id: 'bca:2021:11', n: 11, enonce: 'Énoncé grenouille grenouillebis grenouilleter ?', rep: 'BC', grille: null, detail: 'BC', items: [...'ABCDE'].map((x) => ({ l: x, t: `grenouille${x.toLowerCase()}uvw grenouille${x.toLowerCase()}xyz` })) };
    await m.base.ecrire([{ store: 'questions', put: mal as never }, { store: 'questions', put: { ...c, regles: 6 } as never }]);
    m.e.fichiers = [...duo('2', 'Dunes'), ...m.e.fichiers]; // lu en premier
    Object.assign(m.e.pdf, pdfs('2', 'Dunes', [['2021', 11, 'lezard', 'DE']]));
    if (faite) m.e.repondues.add('bca:2021:11');
    await m.rouvrir();
    await m.annales.travailler();
    return m;
  };
  const chez = (m: Awaited<ReturnType<typeof depart>>, titre: string) => { const c = m.annales.chapitres().find((x) => x.titre === titre)!; return { c, q: m.annales.toutes().filter((q) => q.ch === c.id && !q.hors) }; };
  it('mal rangée par l’ancienne lecture, avec une réponse : sa place est libérée, la bonne question est là, sans message', async () => {
    const m = await depart(false);
    expect(chez(m, 'Dunes').q.map((q) => [q.n, q.a, q.rep])).toEqual([[11, 2021, 'DE']]);
    expect(chez(m, 'Dunes').c.avis).toEqual([]);
    expect(chez(m, 'Marais').q.map((q) => q.id)).toEqual(['bca:2021:4']);
    expect(await m.base.lireTout('questions')).toEqual(expect.arrayContaining([expect.objectContaining({ enonce: 'Énoncé grenouille grenouillebis grenouilleter ?', hors: true })])); // gardée, jamais effacée
    expect(m.annales.aLire()).toEqual([]);
  });
  it('j’y avais déjà répondu : elle reste, l’autre est gardée aussi, et le message nomme le chapitre', async () => {
    const m = await depart(true);
    expect(chez(m, 'Marais').q.map((q) => q.id).sort()).toEqual(['bca:2021:11', 'bca:2021:4']);
    expect(chez(m, 'Dunes').q.map((q) => [q.id, q.rep])).toEqual([['bca:2021:11@chapitre:bca:dunes', 'DE']]);
    expect(chez(m, 'Dunes').c.avis).toEqual(['2021, question 11 : « Marais » a déjà une question différente avec cette année et ce numéro ; les deux sont gardées']);
    const n = m.annales.toutes().length;
    m.e.fichiers = m.e.fichiers.map((f) => ({ ...f, md5: 'v2' })); // relue : toujours une seule fois
    await m.annales.travailler();
    expect(m.annales.toutes()).toHaveLength(n);
  });
});

describe('réponse cherchée par Gemini, une seule fois', () => {
  const incomplet = [['2024', 1, 'renard', ['A. VRAI', 'B. FAUX']], ['2024', 2, 'blaireau', 'AC']] as [string, number, string, string | string[]][];
  const neuf = () => monde({ fichiers: duo('1', 'Terrier'), pdf: pdfs('1', 'Terrier', incomplet) });
  it('seulement pour la question sans réponse ; gardée, dite à l’écran, jamais redemandée', async () => {
    const m = await neuf();
    m.e.repondre = () => 'AD';
    await m.annales.travailler();
    expect(m.e.demandes).toEqual([{ pages: 3, questions: ['bca:2024:1'] }]);
    const q = m.annales.question('bca:2024:1')!;
    expect([q.rep, sourceReponse(q), signalements(q)]).toEqual(['AD', 'gemini', []]);
    await m.rouvrir();
    await m.annales.travailler();
    m.e.fichiers = m.e.fichiers.map((f) => (f.id === 's1' ? { ...f, md5: 'v2' } : f)); // le sujet est relu, pas le corrigé
    await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(1);
    expect(m.annales.question('bca:2024:1')!.rep).toBe('AD');
    m.e.fichiers = m.e.fichiers.map((f) => (f.id === 'c1' ? { ...f, md5: 'v2' } : f)); // autre version du corrigé : cherchée de nouveau
    await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(2);
  });
  it('« je ne sais pas », ou réponse inutilisable : à vérifier, et jamais redemandée', async () => {
    for (const r of [() => null, 'inutilisable'] as const) {
      const m = await neuf();
      m.e.repondre = r;
      await m.annales.travailler();
      m.e.t += 1e9;
      await m.annales.travailler();
      expect(m.e.demandes).toHaveLength(1);
      const q = m.annales.question('bca:2024:1')!;
      expect([q.rep, signalements(q).some((x) => /Gemini n'a pas trouvé/.test(x))]).toEqual([null, true]);
    }
  });
  it('plus de quota : rien n’est bloqué, et c’est réessayé une heure après', async () => {
    const m = await neuf();
    await m.annales.travailler();
    await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(1);
    expect(m.annales.question('bca:2024:2')!.rep).toBe('AC');
    expect(signalements(m.annales.question('bca:2024:1')!).length).toBeGreaterThan(0);
    m.e.t += 61 * 60_000; m.e.repondre = () => 'AC';
    await m.annales.travailler();
    expect(m.annales.question('bca:2024:1')!.rep).toBe('AC');
  });
  it('version de test : seulement un document que j’ouvre', async () => {
    const m = await monde({ fichiers: duo('1', 'Terrier'), pdf: pdfs('1', 'Terrier', incomplet), auto: false });
    m.e.repondre = () => 'AC';
    m.annales.ouvrir(m.annales.groupes()[0]!);
    await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(1);
  });
  it('le tableau passe avant Gemini, et il le dit', () => {
    const r = lire(une, [tableau('2024', 'Q1 : AC'), ['2024', 'Question 1', 'A. VRAI', 'B. FAUX']]).questions[0]!;
    expect(r).toMatchObject({ rep: 'AC', grille: 'AC', detail: null });
    const q = (v: boolean) => ({ ...r, items: [{ l: 'A', t: 'a', v }, { l: 'B', t: 'b' }] }) as unknown as Question;
    expect([sourceReponse(q(true)), signalements(q(true)), signalements(q(false)).length]).toEqual(['tableau', [], 1]); // d'accord : rien à vérifier ; en désaccord : si
  });
});

describe('ce qui est demandé à Gemini et accepté de lui', () => {
  const q = (x: Partial<Question> = {}): Question => ({ id: 'x', a: 2024, n: 7, bandeau: '2024', type: 'multiple', enonce: ENONCE, items: [...'ABCDE'].map((l) => ({ l, t: `inventé ${l}` })), zonesCorrige: [], ...x }) as Question;
  const dit = (x: object, y: Partial<Question> = {}) => reponsesDepuisGemini({ questions: [{ question: 1, statut: 'trouvee', reponses: '', vrais: '', faux: '', extrait: 'Q7 : AC', ...x }] }, [q(y)]);
  it('la consigne dit de rapporter, jamais de corriger', () => {
    expect(CONSIGNE_REPONSES).toMatch(/N'EST ABSOLUMENT PAS de corriger la question, ni de dire ce que tu penses juste/);
    expect(CONSIGNE_REPONSES).toMatch(/Aucune connaissance personnelle, aucune déduction sur le fond/);
    expect(CONSIGNE_REPONSES).toMatch(/« je ne sais pas »/);
    expect(demandeReponses([q()])).toMatch(/1\. année 2024, question 7/);
  });
  it('des lettres sûres, sinon rien', () => {
    expect(dit({ reponses: 'CA' })).toEqual(['AC']);
    expect(dit({ vrais: 'AC', faux: 'BDE' })).toEqual(['AC']);
    expect(dit({ vrais: 'AC', faux: 'BDE' }, { enonce: 'Laquelle est inexacte ?' })).toEqual(['BDE']);
    for (const x of [{ statut: 'je ne sais pas', reponses: 'AC' }, { reponses: 'AC', extrait: ' ' }, { vrais: 'A' }, { vrais: 'AB', faux: 'BCDE' }, { reponses: 'AC', faux: 'A' }, { reponses: 'X' }, {}]) expect(dit(x), JSON.stringify(x)).toEqual([null]);
    expect(dit({ reponses: 'AC' }, { items: [{ l: 'A', t: 'a', v: false }, { l: 'C', t: 'c' }] })).toEqual([null]); // contredit ce qui est lu dans le texte
    expect(dit({ reponses: 'AC' }, { type: 'patron', items: [] })).toEqual([null]);
  });
  it('une question oubliée ou en trop : réponse refusée', () => {
    expect([reponsesDepuisGemini({ questions: [] }, [q()]), dit({ question: 2 }), reponsesDepuisGemini(null, [q()])]).toEqual([null, null, null]);
  });
  it('très long corrigé : les pages des questions d’abord', () => {
    expect(pagesAEnvoyer(3, [])).toEqual([1, 2, 3]);
    const l = pagesAEnvoyer(60, [q({ zonesCorrige: [{ p: 40, x0: 0, y0: 0, x1: 1, y1: 1 }] })]);
    expect([l.length, l.includes(40), l.includes(1)]).toEqual([20, true, false]);
  });
});

describe('ma réponse', () => {
  const neuf = () => monde({ fichiers: duo('1', 'Terrier'), pdf: pdfs('1', 'Terrier', [['2024', 2, 'blaireau', 'AC']]) });
  it('l’emporte, survit à une relecture, et je peux reprendre celle du corrigé', async () => {
    const m = await neuf();
    await m.annales.travailler();
    await m.annales.repondreMoi('bca:2024:2', 'DA');
    const lue = () => m.annales.question('bca:2024:2')!;
    expect([lue().rep, lue().detail, sourceReponse(lue())]).toEqual(['AD', 'AC', 'moi']);
    expect(itemsMontres(lue()).filter((i) => i.juste && i.vrai).map((i) => i.l)).toEqual(['A', 'D']);
    m.e.fichiers = m.e.fichiers.map((f) => ({ ...f, md5: 'v2' }));
    m.e.pdf = pdfs('1', 'Terrier', [['2024', 2, 'blaireau', 'B']]);
    await m.rouvrir();
    await m.annales.travailler();
    expect([lue().rep, lue().detail]).toEqual(['AD', 'B']);
    await m.annales.repondreMoi('bca:2024:2', null);
    expect([lue().rep, lue().moi]).toEqual(['B', undefined]);
  });
  it('mise pendant que Gemini cherche : la mienne reste', async () => {
    const m = await monde({ fichiers: duo('1', 'Terrier'), pdf: pdfs('1', 'Terrier', [['2024', 1, 'renard', ['A. VRAI']]]) });
    let moi: Promise<void> | null = null;
    m.e.repondre = () => { moi = m.annales.repondreMoi('bca:2024:1', 'E'); return 'AB'; };
    await m.annales.travailler(); await moi;
    expect(m.annales.question('bca:2024:1')).toMatchObject({ rep: 'E', rg: { rep: 'AB' }, moi: { rep: 'E' } });
  });
  it('mes notes suivent : une réponse déjà donnée est jugée avec la nouvelle', () => {
    const r = { c: 'AD', h: '', rep: 'AC' } as Reponse, q = { type: 'multiple', rep: 'AC' } as Question;
    expect([pointsDe(q, r), pointsDe({ ...q, rep: 'AD' }, r)]).toEqual([3, 5]);
  });
});
