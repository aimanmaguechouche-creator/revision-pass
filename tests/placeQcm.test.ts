// Étape 7, partie C : placer chaque question dans le cours, avec un Gemini simulé, une vraie base et les vrais services. Contenu inventé.
import { describe, expect, it } from 'vitest';
import type { FichierSuivi } from '../src/domain/chapitres';
import { aPlacer, demandePlaces, placeMoi, placesDepuisGemini, type PageTexte, type Rangs } from '../src/domain/placeCours';
import type { ChapitreAnnales, Question } from '../src/domain/questions';
import { jourRevision } from '../src/domain/revision';
import { Annales, type Obstacle } from '../src/services/annales';
import { ErreurGemini } from '../src/services/gemini';
import { Placeur } from '../src/services/placeur';
import { question } from './aides/qcm';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const T = Date.parse('2027-01-12T18:00:00Z'), H = 3_600_000, AUJ = jourRevision(T);
const SIX = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => `p${x}`);
const une = (id = 'v1', pages = SIX, titre = 'Lois fictives', numero = 3): FichierSuivi => fiche(id, 'precedente', numero, titre, { matiere: 'bca', partie: 'Partie 1/1', pages });
const doc = (x: Partial<ChapitreAnnales> = {}): ChapitreAnnales => ({ id: 'chapitre:bca:lois', k: 'c', m: 'bca', titre: 'Lois fictives', partie: null, ed: '2025-2026', regles: 9, avis: [], attente: 0, consignes: null, formulaire: null, sujet: { f: 's', v: 'v', sans: [] }, corrige: null, ...x });
const qs = (n: number, x: Partial<Question> = {}, p = 'a'): Question[] => Array.from({ length: n }, (_, i) => question({ id: `bca:2024:${p}${i + 1}`, a: 2024, n: i + 1, ch: 'chapitre:bca:lois', enonce: `Une question inventée sur la notion ${p}${i + 1} ?`, ...x }));

interface Reglages { fichiers?: FichierSuivi[]; documents?: ChapitreAnnales[]; auto?: boolean; limite?: number | null; idb?: IDBFactory; lisible?: (p: number) => boolean }
async function monde(questions: Question[], o: Reglages = {}) {
  const e = { placer: true, obstacle: null as Obstacle | null, version: 0, demandes: [] as { titre: string; pages: PageTexte[]; questions: string[] }[], gemini: (_q: Question, _p: PageTexte[]): Rangs | null => null, brut: null as null | (() => unknown), panne: null as null | (() => Error), pendant: null as null | (() => Promise<void>) };
  const s = await site({ fichiers: o.fichiers ?? [une()], tableau: true, qcm: { questions, documents: o.documents ?? [doc()] }, ...(o.idb ? { idb: o.idb } : {}) });
  s.e.travaille = false;
  (s.choix as unknown as { d: { placer: () => boolean } }).d.placer = () => e.placer;
  const sync = (): void => { s.q.questions = annales.toutes(); s.q.version = annales.version; };
  const annales: Annales = new Annales({
    lire: () => s.base.lireTout('questions'), ecrire: async (ops) => { await s.base.ecrire(ops); }, fichiers: () => [], ouvrir: async () => { throw new Error('rien à lire'); }, gemini: async () => { throw new Error('jamais'); }, ranger: async () => [],
    chapitres: () => [], repondre: async () => { throw new Error('jamais'); }, associer: async () => { throw new Error('jamais'); }, repondue: () => false, inutile: () => false, voulus: () => ({ suivi: [], aVenir: [] }), auto: () => false, relire: () => false, peutLire: () => true, limite: null, obstacle: () => e.obstacle, attend: () => false, arret: () => false, pause: async () => undefined,
    horloge: () => s.e.t, journal: () => undefined, notifier: sync,
  });
  await annales.recharger();
  const placeur = new Placeur({
    actif: () => e.placer, cles: () => [annales.version, s.cours().chapitres.length, e.version], questions: () => annales.toutes(), fiche: (q) => s.choix.ficheDeQuestion(q), partie: s.choix.partie,
    suite: (c) => s.tableau.vueChapitre(c).suite, fichiers: () => s.tableauFichiers(), lisible: (x) => o.lisible?.(x.page) ?? true,
    textes: async (_c, pages) => pages.map((x) => (o.lisible?.(x.page) ?? true ? `texte inventé de la page ${x.page}` : null)),
    demander: async (titre, pages, l) => {
      e.demandes.push({ titre, pages, questions: l.map((q) => q.id) });
      if (e.demandes.length > 30) throw new Error('trop d\'appels');
      await e.pendant?.();
      if (e.panne) throw e.panne();
      const r = placesDepuisGemini(e.brut ? e.brut() : { questions: l.map((q, i) => { const x = e.gemini(q, pages); return { question: i + 1, page: x ? x.page + 1 : null, fin: x ? x.fin + 1 : null, sur: !!x }; }) }, pages, l.length);
      if (!r) throw new ErreurGemini('invalide', 'Réponse inutilisable');
      return r;
    },
    voulus: () => [...new Set(s.tableau.toutes().flatMap((l) => s.tableau.chapitreDe(l)?.cle ?? []))], auto: () => o.auto ?? false, limite: o.limite ?? null, obstacle: () => e.obstacle,
    attend: (x) => x instanceof ErreurGemini && x.code !== 'invalide', arret: () => false, horloge: () => s.e.t, journal: () => undefined, notifier: () => undefined,
  });
  annales.placement = placeur;
  const placer = async (): Promise<void> => { placeur.toutPlacer(); await annales.travailler(); };
  const pl = (id: string) => annales.question(id)!.pl;
  const c = () => s.chapitre('bca', 3)!;
  return { s, e, annales, placeur, placer, pl, c, trouvee: (id: string) => s.choix.trouvee(annales.question(id)!, c()), possible: (id: string) => s.choix.possible(annales.question(id)!) };
}
type M = Awaited<ReturnType<typeof monde>>;
const ajouter = (m: M, id: string, avant: number, plage: [number, number], faits: Record<number, 67> = { 0: 67 }) =>
  m.s.tableau.ajouter({ id, m: 'bca', chapitre: m.c(), titre: '', j0: AUJ - avant, plage, dif: 'moyenne', long: 'moyenne', reponses: faits } as never);

describe('la demande et la réponse (calculs purs)', () => {
  const P: PageTexte[] = [{ rang: 0, texte: 'un' }, { rang: 1, texte: null }, { rang: 2, texte: 'trois' }];
  const r = (...l: object[]) => placesDepuisGemini({ questions: l }, P, l.length);
  it('une page qui n’existe pas, une page jamais lue, une fin avant la page ou une question oubliée font refuser toute la réponse', () => {
    expect(r({ question: 1, page: 1, fin: 3, sur: true })).toEqual([{ page: 0, fin: 2 }]);
    expect(r({ question: 1, page: 1, fin: 3, sur: true }, { question: 2, page: 4, fin: 4, sur: true })).toBeNull();
    expect(r({ question: 1, page: 2, fin: 2, sur: true })).toBeNull();
    expect(r({ question: 1, page: 3, fin: 1, sur: true })).toBeNull();
    expect(placesDepuisGemini({ questions: [{ question: 1, page: 1, fin: 1, sur: true }] }, P, 2)).toBeNull();
    expect([r({ question: 1, page: null, fin: null, sur: false }), r({ question: 1, page: 1, fin: 1, sur: false })]).toEqual([[null], [null]]); // « pas sûr » l'emporte
  });
  it('la demande contient les pages, les propositions et les justifications du corrigé ; une page en image est dite pas lue', () => {
    const t = demandePlaces('Lois', P, [question({ items: [{ l: 'A', t: 'proposition A', v: true, j: 'parce que' }] })]);
    for (const x of ['=== PAGE 1 ===\nun', '=== PAGE 2 ===\n(page en image, pas lue)', 'A) proposition A [corrigé : parce que]', 'Réponses justes : AC']) expect(t).toContain(x);
  });
  it('jamais demandée : sans réponse connue, sans texte, sans page lisible, ou corrigée par moi', () => {
    const s = [{ fichier: 'f', md5: 'm', ed: '2025-2026', page: 2, morceau: 0, sig: null }], q = qs(1)[0]!;
    expect(aPlacer(q, s, s, [])).toBe(true);
    expect([aPlacer({ ...q, rep: null }, s, s, []), aPlacer(q, s, [], []), aPlacer({ ...q, enonce: '', items: [] }, s, s, []), aPlacer({ ...q, pl: placeMoi(s, { page: 0, fin: 0 }) }, s, s, [])]).toEqual([false, false, false, false]);
  });
});

describe('placer les questions', () => {
  it('question possible juste après la dernière page nécessaire, et jamais avant ; sans place, à la fin du chapitre seulement', async () => {
    const m = await monde(qs(3));
    m.e.gemini = (q) => (q.n === 1 ? { page: 1, fin: 3 } : q.n === 2 ? { page: 0, fin: 1 } : null);
    await m.placer();
    expect(m.pl('bca:2024:a1')).toEqual({ par: 'gemini', page: { f: 'v1', md5: 'md5-v1', p: 3 }, fin: { f: 'v1', md5: 'md5-v1', p: 5 } });
    expect(m.pl('bca:2024:a3')).toMatchObject({ par: 'gemini', page: null });
    const vus = () => ['a1', 'a2', 'a3'].map((x) => m.possible(`bca:2024:${x}`));
    await ajouter(m, 'l1', 5, [0, 2]); // pages jusqu'à la 3e : il manque la 4e pour a1
    expect(vus()).toEqual([false, true, false]);
    await ajouter(m, 'l2', 3, [3, 3]);
    expect(vus()).toEqual([true, true, false]);
    await ajouter(m, 'l3', 1, [4, 5]);
    expect(vus()).toEqual([true, true, true]);
  });
  it('dans un J, les questions dont la page est dans cette ligne passent d’abord', async () => {
    const m = await monde(qs(12));
    m.e.gemini = (q) => (q.n <= 6 ? { page: 0, fin: 0 } : { page: 3, fin: 3 });
    await m.placer();
    await ajouter(m, 'l1', 20, [0, 2], { 0: 67, 1: 67, 3: 67, 7: 67 } as never);
    await ajouter(m, 'l2', 3, [3, 5], { 0: 67, 1: 67 } as never);
    const l = m.s.tableau.ligne('l2')!, jeu = m.s.choix.choisir(l, 3, { prev: 30, cartes: 0, relecture: false });
    expect(jeu.slice(0, 2).every((q) => q.n > 6)).toBe(true);
  });
  it('une question placée, ou « pas sûr », n’est pas redemandée, même app fermée ; de nouvelles pages : seulement les « pas sûr »', async () => {
    const m = await monde(qs(2));
    m.e.gemini = (q) => (q.n === 1 ? { page: 0, fin: 0 } : null);
    await m.placer(); await m.placer();
    expect(m.e.demandes).toHaveLength(1);
    await m.annales.recharger();
    expect(m.placeur.reste().questions).toBe(0);
    await m.s.arrivee({ ...une('v1', [...SIX, 'pg', 'ph']), md5: 'md5-2', anciennes: [{ md5: 'md5-v1', modifie: 'x', pages: une().pages!, archive: null, remplaceeLe: 1 }] } as never);
    m.e.version++;
    await m.placer();
    expect(m.e.demandes.at(-1)!.questions).toEqual(['bca:2024:a2']);
  });
  it('fiche remplacée : la page est retrouvée par son contenu ; introuvable, elle est redemandée', async () => {
    const m = await monde(qs(2));
    m.e.gemini = (q) => (q.n === 1 ? { page: 1, fin: 2 } : { page: 5, fin: 5 });
    await m.placer();
    const avant = [{ md5: 'md5-v1', modifie: 'x', pages: une().pages!, archive: null, remplaceeLe: 1 }];
    await m.s.arrivee({ ...une('v1', ['neuf', ...SIX.slice(0, 5)]), md5: 'md5-2', anciennes: avant } as never); // une page de plus au début, la dernière retirée
    m.e.version++;
    expect([m.trouvee('bca:2024:a1'), m.trouvee('bca:2024:a2')]).toEqual([{ page: 2, fin: 3 }, null]);
    m.e.gemini = () => ({ page: 4, fin: 4 });
    await m.placer();
    expect([m.e.demandes.at(-1)!.questions, m.trouvee('bca:2024:a2')]).toEqual([['bca:2024:a2'], { page: 4, fin: 4 }]);
  });
  it('annale d’une partie : seules les pages de sa partie sont envoyées, et elle se débloque dans sa partie', async () => {
    const F = ['1', '2'].map((n) => fiche(`p${n}`, 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: `Partie ${n}/2`, pages: SIX.slice(n === '1' ? 0 : 3, n === '1' ? 3 : 6) }));
    const m = await monde(qs(1), { fichiers: F, documents: [doc({ partie: '2/2' })] });
    m.e.gemini = (_q, p) => ({ page: p[1]!.rang, fin: p[1]!.rang });
    await m.placer();
    expect(m.e.demandes[0]!.pages.map((p) => p.rang)).toEqual([3, 4, 5]);
    await ajouter(m, 'l1', 3, [3, 3]);
    expect(m.possible('bca:2024:a1')).toBe(false);
    await ajouter(m, 'l2', 2, [4, 4]);
    expect(m.possible('bca:2024:a1')).toBe(true); // la 1re partie n'est pas nécessaire
  });
  it('réponse refusée : sans place, pas de nouvel appel avant une heure, puis deux', async () => {
    const m = await monde(qs(1), { auto: true });
    await ajouter(m, 'l1', 1, [0, 1]);
    m.e.brut = () => ({ questions: [{ question: 1, page: 99, fin: 99, sur: true }] });
    await m.annales.travailler(); await m.annales.travailler();
    expect([m.e.demandes.length, m.pl('bca:2024:a1'), m.possible('bca:2024:a1')]).toEqual([1, undefined, false]);
    m.s.e.t += H + 1; await m.annales.travailler();
    m.s.e.t += H + 1; await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(2);
    m.s.e.t += H; await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(3);
  });
  it('quota épuisé : un seul appel, tout s’arrête, et la suite reprend une heure après sans rien redemander', async () => {
    const m = await monde(qs(30));
    m.e.gemini = () => ({ page: 0, fin: 0 });
    m.e.panne = () => (new ErreurGemini('attente', 'Quota épuisé'));
    await m.placer(); await m.annales.travailler();
    expect([m.e.demandes.length, m.placeur.etat()]).toEqual([1, { etat: 'pause', obstacle: null, gemini: 'Quota épuisé' }]);
    m.e.panne = null; m.s.e.t += H + 1;
    await m.annales.travailler();
    expect([m.e.demandes.map((d) => d.questions.length), m.placeur.etat().etat, m.placeur.reste().questions]).toEqual([[25, 25, 5], 'fini', 0]);
  });
  it('ma correction est gardée : pendant l’appel, à la relecture du PDF, et quand la fiche change', async () => {
    const m = await monde(qs(1));
    m.e.gemini = () => ({ page: 0, fin: 0 });
    const suite = m.s.tableau.vueChapitre(m.c()).suite;
    m.e.pendant = () => m.annales.placer('bca:2024:a1', (q) => ({ ...q, pl: placeMoi(suite, { page: 4, fin: 5 }) }));
    await m.placer();
    expect(m.trouvee('bca:2024:a1')).toEqual({ page: 4, fin: 5 });
    // Une relecture de PDF qui finit juste après : elle part d'une question d'avant ma correction.
    await (m.annales as unknown as { enregistrer: (c: [], q: Question[], t: number) => Promise<void>; tour: number }).enregistrer([], qs(1), (m.annales as unknown as { tour: number }).tour);
    expect(m.trouvee('bca:2024:a1')).toEqual({ page: 4, fin: 5 });
    await m.placer();
    await m.s.arrivee({ ...une('v1', ['x1', 'x2', 'x3']), md5: 'md5-9' });
    m.e.version++;
    await m.placer();
    expect([m.e.demandes.length, m.pl('bca:2024:a1')!.par, m.trouvee('bca:2024:a1')]).toEqual([1, 'moi', null]);
  });
  it('interrupteur éteint : aucun appel, les places restent enregistrées mais ne servent plus', async () => {
    const m = await monde(qs(2), { auto: true });
    m.e.gemini = () => ({ page: 0, fin: 0 });
    await ajouter(m, 'l1', 1, [0, 1]);
    await m.annales.travailler();
    expect(m.possible('bca:2024:a1')).toBe(true);
    m.e.placer = false;
    await m.annales.placer('bca:2024:a2', ({ pl: _pl, ...q }) => q);
    await m.placer();
    expect([m.e.demandes.length, !!m.pl('bca:2024:a1'), m.possible('bca:2024:a1')]).toEqual([1, true, false]);
    m.e.placer = true;
    expect(m.possible('bca:2024:a1')).toBe(true);
  });
  it('tout seul : seulement les chapitres du tableau de suivi ; « Arrêter » l’arrête aussi ; un obstacle aussi', async () => {
    const m = await monde(qs(1), { auto: true });
    await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(0);
    await ajouter(m, 'l1', 1, [0, 1]);
    m.placeur.arreter(); await m.annales.travailler();
    expect([m.e.demandes.length, m.placeur.etat().etat]).toEqual([0, 'arrete']);
    m.e.obstacle = 'flashcards'; await m.placer();
    expect([m.e.demandes.length, m.placeur.etat()]).toMatchObject([0, { etat: 'pause', obstacle: 'flashcards' }]);
    m.e.obstacle = null; await m.annales.travailler();
    expect(m.e.demandes).toHaveLength(1);
  });
  it('« Arrêter » pendant un envoi : sa réponse est gardée, rien de plus n’est demandé', async () => {
    const m = await monde(qs(30));
    m.e.gemini = () => ({ page: 0, fin: 0 });
    m.e.pendant = async () => m.placeur.arreter();
    await m.placer();
    expect([m.e.demandes.length, m.placeur.reste().questions, m.placeur.etat().etat]).toEqual([1, 5, 'arrete']);
  });
  it('version de test : deux chapitres par toucher ; sans fiche ou en images jamais lues : sautés et comptés', async () => {
    const T4 = ['Girafes', 'Tortues', 'Zèbres', 'Lamas'], F = T4.slice(0, 3).map((t, i) => une(`f${i}`, SIX.map((x) => `${x}${i}`), t, i + 1));
    const m = await monde(T4.flatMap((t, i) => qs(1, { ch: `chapitre:bca:${t}` }, `z${i}`)), { limite: 2, fichiers: F, documents: T4.map((t) => doc({ id: `chapitre:bca:${t}`, titre: t })) });
    expect(m.placeur.reste()).toMatchObject({ questions: 3, chapitres: 3, sansFiche: 1 });
    await m.placer(); await m.annales.travailler();
    expect([m.e.demandes.map((d) => d.titre), m.placeur.etat().etat]).toEqual([['Girafes', 'Tortues'], 'limite']);
    await m.placer();
    expect([m.e.demandes.length, m.placeur.etat().etat]).toEqual([3, 'fini']);
    const n = await monde(qs(1), { lisible: () => false });
    await n.placer();
    expect([n.e.demandes.length, n.placeur.reste()]).toMatchObject([0, { questions: 0, sansTexte: 1 }]);
  });
  it('version de test, deux chapitres en échec : les suivants passent devant au toucher d’après', async () => {
    const T4 = ['Girafes', 'Tortues', 'Zèbres', 'Lamas'], F = T4.map((t, i) => une(`f${i}`, SIX.map((x) => `${x}${i}`), t, i + 1));
    const m = await monde(T4.flatMap((t, i) => qs(1, { ch: `chapitre:bca:${t}` }, `z${i}`)), { limite: 2, fichiers: F, documents: T4.map((t) => doc({ id: `chapitre:bca:${t}`, titre: t })) });
    m.e.brut = () => ({});
    await m.placer(); await m.placer();
    expect(m.e.demandes.map((d) => d.titre)).toEqual(['Girafes', 'Tortues', 'Zèbres', 'Lamas']);
  });
  it('question classée dans deux chapitres : possible dans les J des deux', async () => {
    const F = [une(), une('v2', SIX.map((x) => `${x}2`), 'Ondes inventées', 4)];
    const m = await monde(qs(1, { aussi: [{ ch: 'chapitre:bca:ondes', rep: 'AC' }] }), { fichiers: F, documents: [doc(), doc({ id: 'chapitre:bca:ondes', titre: 'Ondes inventées' })] });
    await m.s.tableau.ajouter({ id: 'l4', m: 'bca', chapitre: m.s.chapitre('bca', 4)!, titre: '', j0: AUJ - 3, plage: [0, 5], dif: 'moyenne', long: 'moyenne', reponses: { 0: 67, 1: 67 } } as never);
    expect(m.s.choix.choisir(m.s.tableau.ligne('l4')!, 3, { prev: 60, cartes: 0, relecture: false }).map((q) => q.id)).toEqual(['bca:2024:a1']);
  });
  it('restauration pendant un envoi : la réponse périmée n’est pas écrite', async () => {
    const m = await monde(qs(1));
    m.e.gemini = () => ({ page: 0, fin: 0 });
    m.e.pendant = () => m.annales.recharger();
    m.placeur.toutPlacer(); await m.annales.travailler();
    expect(m.pl('bca:2024:a1')).toBeUndefined();
  });
});
