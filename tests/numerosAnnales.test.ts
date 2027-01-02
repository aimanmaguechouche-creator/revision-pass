// Corrections du 02/01/2027 : numéros différents entre le sujet et le corrigé, et doutes levés par Gemini. Tout est inventé (ce dépôt est public).
import { describe, expect, it } from 'vitest';
import { assembler, lireCorrige, lireSujet, numerosDouteux, preparer } from '../src/domain/annales';
import { demandeNumeros, numerosDepuisGemini, sansDouble } from '../src/domain/numerosAnnales';
import { avisMontres, signalements, sourceReponse, type Question } from '../src/domain/questions';
import { aChercher, reponsesDepuisGemini } from '../src/domain/reponseCorrige';
import { ErreurGemini } from '../src/services/gemini';
import { petitPuisGros, ReponsePartielle } from '../src/services/petitPuisGros';
import { fichier, monde } from './aides/mondeAnnales';
import { cinq, couverture, ENONCE, page, vraiFaux } from './aides/pagesAnnales';

const q = (n: number, mot: string): string[] => [`${n}. ${ENONCE}`, ...cinq(mot)], c = (t: string, rep: string): string[] => [t, ...vraiFaux(rep)];
const docs = (sujet: string[], corrige: string[]) => ({ s: [couverture('FC : Terrier', 'SUJET'), page(sujet)], c: [couverture('FC : Terrier', 'CORRIGE'), page(corrige)] });
const ouvrir = async (sujet: string[], corrige: string[]) => { const m = await monde({ fichiers: [fichier('s', 'ACC sujet - Terrier.pdf'), fichier('c', 'ACC correc - Terrier.pdf')], pdf: docs(sujet, corrige) }); return m; };
const vues = (m: Awaited<ReturnType<typeof ouvrir>>): unknown[] => m.annales.toutes().map((x) => [x.n, x.rep]);
const ch = (m: Awaited<ReturnType<typeof ouvrir>>) => m.annales.chapitres()[0]!;

describe('numéros différents', () => {
  it('quels numéros communs sont mis en doute', () => {
    expect([...numerosDouteux([3, 4], [4, 5])]).toEqual([4]);
    expect([...numerosDouteux([1, 2, 3, 4, 5, 6], [1, 2, 3, 5, 6, 7])]).toEqual([5, 6]); // décalé à partir de 4
    expect([...numerosDouteux([1, 2], [1, 7])]).toEqual([]);
    expect([...numerosDouteux([1, 2, 3], [1, 2])]).toEqual([]); // il en manque un, rien en trop
  });
  const decale = [['2024', ...q(3, 'le renard'), ...q(4, 'la loutre')], ['2024', ...c('4.', 'BE'), ...c('5.', 'ABDE')]] as const;
  it('sujet 3 et 4, corrigé 4 et 5 : rien n’est donné d’après le numéro, l’association est proposée, appliquée après mon accord', async () => {
    const m = await ouvrir([...decale[0]], [...decale[1]]);
    m.e.associer = () => [0, 1];
    await m.annales.travailler();
    expect([vues(m), m.e.associations, m.e.demandes]).toEqual([[[3, null], [4, null]], [[['bca:2024:3', 'bca:2024:4'], [4, 5]]], []]); // et pas de recherche question par question
    expect([ch(m).ecarts![0]!.prop, ch(m).ecarts![0]!.accord, avisMontres(ch(m))]).toEqual([[0, 1], undefined, []]);
    expect(m.annales.toutes().every((x) => signalements(x).length === 1)).toBe(true);
    await m.annales.accorder(ch(m).id, ch(m).ecarts![0]!, 'oui');
    expect([vues(m), m.annales.toutes().flatMap(signalements), m.annales.question('bca:2024:3')!.items[0]]).toEqual([[[3, 'BE'], [4, 'ABDE']], [], { l: 'A', t: 'Proposition A inventée sur le renard', v: false, j: 'raison inventée A' }]);
    // App rouverte, document relu : toujours accepté, sans nouvel appel.
    await m.base.ecrire([{ store: 'questions', put: { ...ch(m), regles: 1 } as never }]);
    await m.rouvrir(); await m.annales.travailler();
    expect([vues(m), m.e.associations.length, ch(m).regles > 1]).toEqual([[[3, 'BE'], [4, 'ABDE']], 1, true]);
    await m.annales.accorder(ch(m).id, ch(m).ecarts![0]!, 'non');
    expect(vues(m)).toEqual([[3, null], [4, null]]);
  });
  it('« 19. » au lieu de « 16. » : jamais collé à la question d’avant', async () => {
    const m = await ouvrir(['2025', ...q(15, 'le renard'), ...q(16, 'la loutre')], ['2025', ...c('15.', 'A'), ...c('19.', 'ABCD')]);
    m.e.associer = (l) => l.map(() => 0);
    await m.annales.travailler();
    expect([vues(m), m.e.associations]).toEqual([[[15, 'A'], [16, null]], [[['bca:2025:16'], [19]]]]);
    await m.annales.repondreMoi('bca:2025:16', 'E');
    await m.annales.accorder(ch(m).id, ch(m).ecarts![0]!, 'oui');
    expect(m.annales.question('bca:2025:16')).toMatchObject({ rep: 'E', detail: 'ABCD', moi: { rep: 'E' } }); // ma réponse l'emporte
    await m.annales.repondreMoi('bca:2025:16', null);
    expect(m.annales.question('bca:2025:16')!.rep).toBe('ABCD');
  });
  it('tableau et détail d’accord entre eux : ils ont les mêmes numéros décalés, cela ne prouve rien', async () => {
    const m = await ouvrir([...decale[0]], [...decale[1]]);
    m.e.pdf.c = [couverture('FC : Terrier', 'CORRIGE'), page([['TABLEAU DE REPONSES', 220], ['2024', 200], ['Q4 : BE', 200], ['Q5 : ABDE', 200]]), page([...decale[1]])];
    m.e.associer = () => [0, null]; m.e.repondre = () => 'BE';
    await m.annales.travailler(); await m.annales.travailler();
    expect([vues(m), m.e.associations[0]![1], m.e.demandes]).toEqual([[[3, null], [4, null]], [4, 5], []]); // pas associée : jamais cherchée d'après son numéro
  });
  it('accepté, puis une page scannée ajoutée au corrigé attend Gemini : mon choix reste', async () => {
    const m = await ouvrir([...decale[0]], [...decale[1]]);
    m.e.associer = () => [0, 1];
    await m.annales.travailler(); await m.annales.accorder(ch(m).id, ch(m).ecarts![0]!, 'oui');
    m.e.fichiers = m.e.fichiers.map((f) => (f.id === 'c' ? { ...f, md5: 'v2' } : f)); m.e.pdf.c!.push(page([], { nue: true, images: [{ px: '8x8', x0: 0, y0: 0, x1: 595, y1: 842 }] }));
    await m.rouvrir(); await m.annales.travailler();
    expect([ch(m).attente, ch(m).ecarts?.[0]?.accord, vues(m), m.e.associations.length]).toEqual([1, 'oui', [[3, 'BE'], [4, 'ABDE']], 1]);
  });
  it('Gemini ne sait pas, ou est indisponible : rien n’est inventé', async () => {
    const m = await ouvrir([...decale[0]], [...decale[1]]);
    await m.annales.travailler();
    expect([vues(m), ch(m).ecarts![0]!.prop, m.e.associations.length]).toEqual([[[3, null], [4, null]], undefined, 1]);
    m.e.t += 61 * 60_000; m.e.associer = () => [null, null];
    await m.annales.travailler();
    expect([vues(m), ch(m).ecarts![0]!.prop]).toEqual([[[3, null], [4, null]], [null, null]]);
  });
  it('numéros communs confirmés par les mots des explications : gardés', () => {
    const lire = (corrige: string[], tableau: string[] = []) => { const s = lireSujet(preparer([couverture('FC : T', 'SUJET'), page(['2024', ...q(3, 'renard'), ...q(4, 'loutre')])]), { calcul: false }); return assembler(s, lireCorrige(preparer([couverture('FC : T', 'CORRIGE'), page([...tableau, '2024', ...corrige])]), s.questions), 2021).questions.map((x) => [x.n, x.rep]); };
    expect(lire([...c('4.', 'BE'), ...c('5.', 'A')])).toEqual([[3, null], [4, null]]);
    expect(lire(['4.', 'A. FAUX : pas la loutre', 'B. VRAI', 'C. FAUX : jamais la loutre', 'D. FAUX : la loutre non', 'E. VRAI', ...c('5.', 'A')])).toEqual([[3, null], [4, 'BE']]);
  });
  it('demande et réponse de Gemini : du texte, et rien de douteux accepté', () => {
    const a = (...l: [number, number, string?][]) => numerosDepuisGemini({ associations: l.map(([question, correction, indice = 'mots']) => ({ question, correction, indice })) }, 2, 2);
    expect([a([1, 2], [2, 1]), a([1, 2], [2, 0]), a([1, 1], [2, 1]), a([1, 2, ''], [2, 1])]).toEqual([[1, 0], [1, null], [null, null], [null, 0]]);
    expect([a([1, 2]), a([1, 3], [2, 1]), a([1, 2], [1, 1]), numerosDepuisGemini('x', 1, 1)]).toEqual([null, null, null, null]);
    expect(sansDouble([0, 0, 1, null])).toEqual([null, null, 1, null]);
    expect(demandeNumeros([{ enonce: 'E', items: [{ l: 'A', t: 'a' }] }], [{ n: 19, libelle: '2025', rep: null, d: { vf: { A: false }, just: { A: 'raison' }, zones: [], gemini: false } }])).not.toContain('19'); // les numéros imprimés ne l'influencent pas
  });
});

describe('tableau et corrigé détaillé en désaccord : Gemini regarde, sans rien inventer', () => {
  const x = (y: Partial<Question> = {}): Question => ({ id: 'x', k: 'q', m: 'bca', a: 2024, n: 7, bandeau: '2024', type: 'multiple', enonce: ENONCE, rep: 'B', grille: 'A', detail: 'B', avis: [], corrige: 'c', items: [...'ABCDE'].map((l) => ({ l, t: `inventé ${l}`, v: l === 'B' })), zonesCorrige: [], ...y }) as unknown as Question;
  const dit = (r: object) => reponsesDepuisGemini({ questions: [{ question: 1, statut: 'trouvee', reponses: '', vrais: '', faux: '', extrait: 'vu', ...r }] }, [x()])![0];
  it('acceptée seulement si le tableau et le détail vus par Gemini disent la même chose, et que c’est l’une des deux', () => {
    expect([dit({ reponses: 'B', vrais: 'B', faux: 'ACDE' }), dit({ reponses: 'A', vrais: 'A', faux: 'BCDE' }), dit({ reponses: 'A', vrais: 'B', faux: 'ACDE' }), dit({ reponses: 'A' }), dit({ reponses: 'C', vrais: 'C', faux: 'ABDE' })]).toEqual(['B', 'A', null, null, null]);
  });
  it('demandée une fois ; le doute qui reste est dit ; ma réponse y met fin', async () => {
    const f = { f: 'c', v: 'v1', sans: [] };
    expect([aChercher(x(), f), aChercher(x({ grille: 'B' }), f), aChercher(x({ rg: { v: 'c:v1', rep: null } }), f), aChercher(x({ moi: { rep: 'A', d: 1 } }), f)]).toEqual([true, false, false, false]);
    expect([signalements(x()).length, signalements(x({ rg: { v: 'c:v1', rep: null } })).length, signalements(x({ rg: { v: 'c:v1', rep: 'B' } })).length, signalements(x({ rg: { v: 'c:v1', rep: null }, moi: { rep: 'A', d: 1 } })).length]).toEqual([0, 1, 0, 0]);
    const m = await monde({ fichiers: [fichier('s', 'ACC sujet - Terrier.pdf'), fichier('c', 'ACC correc - Terrier.pdf')], pdf: { s: docs(['2024', ...q(7, 'le renard')], []).s, c: [couverture('FC : Terrier', 'CORRIGE'), page([['TABLEAU DE REPONSES', 220], ['2024', 200], ['Q7 : A', 200]]), page(['2024', ...c('7.', 'B')])] } });
    m.e.repondre = () => 'A';
    await m.annales.travailler(); await m.annales.travailler();
    const r = m.annales.question('bca:2024:7')!;
    expect([m.e.demandes.length, r.rep, r.detail, sourceReponse(r), signalements(r)]).toEqual([1, 'A', 'B', 'gemini', []]);
  });
});

describe('petit modèle d’abord, un gros seulement si le petit n’y arrive pas', () => {
  const essai = async (petit: (string | null)[] | Error, gros: (string | null)[] | Error, leger = true) => {
    const appels: [number[], boolean][] = [];
    const r = await petitPuisGros<string>(3, async (l, fort) => { appels.push([l, fort]); const y = fort ? gros : petit; if (y instanceof Error) throw y; return { r: y, leger }; }).catch((e: unknown) => e);
    return { r, appels };
  };
  it('le gros ne reçoit que ce que le petit n’a pas su', async () => {
    expect(await essai(['A', 'B', 'C'], [])).toEqual({ r: ['A', 'B', 'C'], appels: [[[0, 1, 2], false]] });
    expect(await essai(['A', null, null], ['B', null])).toEqual({ r: ['A', 'B', null], appels: [[[0, 1, 2], false], [[1, 2], true]] });
    expect((await essai(new ErreurGemini('invalide', ''), ['A', 'B', 'C'])).r).toEqual(['A', 'B', 'C']);
    expect((await essai(['A', null, null], [], false)).appels).toHaveLength(1); // c'est déjà un meilleur modèle qui a répondu
  });
  it('gros indisponible : ce que le petit a trouvé est gardé, le reste est repris plus tard', async () => {
    const panne = new ErreurGemini('attente', 'Quota épuisé'), { r } = await essai(['A', null, 'C'], panne);
    expect(r).toBeInstanceOf(ReponsePartielle);
    expect([(r as ReponsePartielle<string>).resultats, (r as ReponsePartielle<string>).suite]).toEqual([['A', undefined, 'C'], panne]);
    expect((await essai(panne, [])).r).toBe(panne);
  });
});
