// QE, Séances, colles et EBC dans le service (étape 6, livraison 2) : ce qui est lu, écrit, rangé par chapitre, et ce qui ne l'est pas. Tout est inventé.
import { describe, expect, it } from 'vitest';
import type { PageAnnale } from '../src/domain/annales';
import { aRanger, chapitresDepuisGemini, demandeChapitres } from '../src/domain/chapitreQuestion';
import type { Chapitre, FichierSuivi } from '../src/domain/chapitres';
import { lienFiche, qeRemplaces, type Question } from '../src/domain/questions';
import { RAISON_SERIES } from '../src/domain/rangement';
import { pageSerieDepuisGemini, type PageGemini } from '../src/domain/scanAnnales';
import { serieDuNom } from '../src/domain/series';
import { fichier, monde } from './aides/mondeAnnales';
import { cinq, ENONCE, page, vraiFaux, type LignePage } from './aides/pagesAnnales';

const f = (id: string, nom: string, x: Partial<FichierSuivi> = {}): FichierSuivi => fichier(id, `${nom}.pdf`, { chemin: 'QE', raison: RAISON_SERIES, genre: 'qcm', ...x });
const couv = (...l: LignePage[]): PageAnnale => page([['Matière inventée', 200], null, ...l]);
const suj = (tete: LignePage[], mots: string[]): PageAnnale[] => [couv(...tete, ['SUJET', 260]), ...mots.map((m, i) => page([`${i + 1}. ${m} inventé. ${ENONCE}`, ...cinq(m)]))];
const cor = (tete: LignePage[], reps: string[]): PageAnnale[] => [couv(...tete, ['CORRIGE', 260]), ...reps.map((r, i) => page([`Q${i + 1}`, ...vraiFaux(r)]))];
const SEANCE: LignePage[] = [['Séance n°45', 240]], QSUPP: LignePage[] = [['QCM supplémentaires', 200], ['Séance n°45', 240]];
const scan = (): PageAnnale => page([], { nue: true, images: [{ px: '1700x2400', x0: 0, y0: 0, x1: 595, y1: 842 }] });
const reponses = (l: Question[]) => Object.fromEntries(l.map((q) => [q.id, q.rep]));
const MOTS = ['girafe', 'tortue', 'zèbre'];

describe('A : lecture', () => {
  it('Séance et Qsupp : deux documents, chacun son corrigé ; la même Séance de l’autre année en est un troisième', async () => {
    const m = await monde({
      fichiers: [f('s', 'Seance 45 Sujet'), f('c', 'Seance 45 correc'), f('qs', 'Seance 45 Qsupp sujet (F)'), f('qc', 'Seance 45 Qsupp correc (F)'), f('s2', 'Seance 45 Sujet', { annee: 'courante' }), f('c2', 'Seance 45 correc', { annee: 'courante' })],
      pdf: { s: suj(SEANCE, MOTS), c: cor(SEANCE, ['A', 'B', 'C']), qs: suj(QSUPP, ['lion']), qc: cor(QSUPP, ['DE']), s2: suj(SEANCE, ['orque']), c2: cor(SEANCE, ['AE']) } });
    await m.annales.travailler();
    expect(reponses(m.annales.toutes())).toEqual({ 'bca:seance:2025-2026:45:1': 'A', 'bca:seance:2025-2026:45:2': 'B', 'bca:seance:2025-2026:45:3': 'C', 'bca:seance:2025-2026:45-qsupp:1': 'DE', 'bca:seance:2026-2027:45:1': 'AE' });
    expect(m.annales.chapitres().map((c) => [c.titre, c.ed, c.avis]).sort()).toEqual([['Séance 45 · QCM supplémentaires', '2025-2026', []], ['Séance 45', '2025-2026', []], ['Séance 45', '2026-2027', []]]);
    const avant = m.e.ecritures;
    await (await m.rouvrir()).travailler();
    expect([m.e.ecritures, m.e.jpeg]).toEqual([avant, []]);
  });
  it('sujet sans corrigé, corrigé sans sujet : rien n’est ouvert ni écrit ; le corrigé arrive, tout est lu', async () => {
    const m = await monde({ fichiers: [f('s', 'Seance 45 Sujet'), f('qc', 'Seance 45 Qsupp correc')], pdf: { s: suj(SEANCE, MOTS), qc: cor(QSUPP, ['DE']), c: cor(SEANCE, ['A', 'B', 'C']) } });
    await m.annales.travailler();
    expect([m.e.ouverts, m.annales.toutes()]).toEqual([[], []]);
    expect(m.annales.groupes().map((g) => [g.nom, !!g.sujet, !!g.corrige])).toEqual([['Séance 45', true, false], ['Séance 45 · QCM supplémentaires', false, true]]);
    m.e.fichiers = [...m.e.fichiers, f('c', 'Seance 45 correc')];
    await m.annales.travailler();
    expect(m.annales.toutes()).toHaveLength(3);
  });
  it('noms qui vont ensemble mais premières pages de deux séries : refusé, dit, rien d’écrit', async () => {
    const m = await monde({ fichiers: [f('s', 'Seance 45 Sujet'), f('c', 'Seance 45 correc')], pdf: { s: suj(SEANCE, MOTS), c: cor(QSUPP, ['A', 'B', 'C']) } });
    await m.annales.travailler();
    expect(m.annales.toutes()).toEqual([]);
    expect(m.annales.erreurs.get('s')!.message).toMatch(/n'est pas le corrigé de ce sujet.*deux documents différents/);
  });
  it('QE aux noms sans rapport : reconnus par leur première page, cherchés une seule fois', async () => {
    const QE = (t: string): LignePage[] => [['QCM d’entraînement', 200], ['Fiche de cours n°7', 200], [t, 220]];
    const m = await monde({ fichiers: [f('s', 'QE 47 sujet Animaux'), f('c', 'QE 49 correc Zoo'), f('x', 'QE 48 sujet Plantes')], pdf: { s: suj(QE('Animaux'), MOTS), c: cor(QE('Animaux'), ['A', 'B', 'C']), x: suj(QE('Plantes'), ['rose']) } });
    await m.annales.travailler();
    expect(reponses(m.annales.toutes())).toEqual({ 'bca:qe:2025-2026:47-animaux:1': 'A', 'bca:qe:2025-2026:47-animaux:2': 'B', 'bca:qe:2025-2026:47-animaux:3': 'C' });
    const n = m.e.ouverts.length;
    await m.annales.travailler();
    expect(m.e.ouverts).toHaveLength(n);
  });
  it('PDF remplacé : mêmes identifiants, mon chapitre gardé ; version de test : seulement ce que j’ouvre', async () => {
    const m = await monde({ auto: false, fichiers: [f('s', 'Colle 52 sujet'), f('c', 'Colle 52 correc')], pdf: { s: suj([['Colle n°52', 240]], MOTS), c: cor([['Colle n°52', 240]], ['A', 'B', 'C']) } });
    await m.annales.travailler();
    expect(m.e.ouverts).toEqual([]);
    m.annales.ouvrir(m.annales.groupes()[0]!);
    await m.annales.travailler();
    await m.annales.rangerMoi('bca:colle:2025-2026:52:2', 4);
    m.e.fichiers = [f('s', 'Colle 52 sujet'), f('c', 'Colle 52 correc', { md5: 'v2' })];
    m.e.pdf.c = cor([['Colle n°52', 240]], ['A', 'DE', 'C']);
    m.annales.ouvrir(m.annales.groupes()[0]!);
    await m.annales.travailler();
    expect(m.annales.question('bca:colle:2025-2026:52:2')).toMatchObject({ rep: 'DE', chap: { n: 4, par: 'moi' } });
  });
  // Défauts trouvés à la relecture du 01/01/2027.
  const QE = (n: number, t: string): LignePage[] => [['QCM d’entraînement', 200], [`Fiche de cours n°${n}`, 200], [t, 220]];
  it('deux chapitres voisins (la moitié du titre en commun, numéros différents) : jamais le corrigé de l’autre', async () => {
    const m = await monde({ fichiers: [f('s', 'QE 3 Animaux des forêts sujet'), f('c', 'QE 4 Animaux des rivières correc')], pdf: { s: suj(QE(3, 'Animaux des forêts'), MOTS), c: cor(QE(4, 'Animaux des rivières'), ['A', 'B', 'C']) } });
    await m.annales.travailler();
    expect(m.annales.toutes()).toEqual([]);
    expect(m.annales.groupes().map((g) => [!!g.sujet, !!g.corrige])).toEqual([[true, false], [false, true]]);
  });
  it('QE reconnus par leur première page : un corrigé remplacé est relu, et n’est plus montré comme seul', async () => {
    const m = await monde({ fichiers: [f('s', 'QE 47 sujet Animaux'), f('c', 'QE 49 correc Zoo')], pdf: { s: suj(QE(7, 'Animaux'), ['girafe']), c: cor(QE(7, 'Animaux'), ['A']) } });
    await m.annales.travailler();
    expect(m.annales.groupes()).toHaveLength(1);
    m.e.fichiers = [f('s', 'QE 47 sujet Animaux'), f('c', 'QE 49 correc Zoo', { md5: 'v2' })]; m.e.pdf.c = cor(QE(7, 'Animaux'), ['E']);
    await m.annales.travailler();
    expect(reponses(m.annales.toutes())).toEqual({ 'bca:qe:2025-2026:47-animaux:1': 'E' });
  });
  it('dernières questions du sujet en images : lues si le corrigé va plus loin ; sinon dites manquantes', async () => {
    const T: LignePage[] = [['Épreuve blanche n°1', 240]];
    const o = (fin: PageAnnale[]) => monde({ fichiers: [f('s', 'EBC 91 sujet'), f('c', 'EBC 91 correc')], pdf: { s: [...suj(T, ['girafe', 'tortue']), ...fin], c: cor(T, ['A', 'B', 'C']) } });
    const m = await o([scan()]);
    m.e.gemini = () => ({ couverture: null, grille: [], questions: [{ annee: null, numero: 3, commun: null, enonce: `zèbre ${ENONCE}`, items: [...'ABCDE'].map((l) => ({ l, t: `item ${l}`, v: null, j: null })), figure: false, haut: 100, bas: 300 }] });
    await m.annales.travailler();
    expect([m.e.jpeg, m.annales.toutes().map((q) => q.rep), m.annales.chapitres()[0]!.avis]).toEqual([['s:4'], ['A', 'B', 'C'], []]);
    const sans = await o([]);
    await sans.annales.travailler();
    expect(sans.annales.chapitres()[0]!.avis).toContain('questions du corrigé pas trouvées dans le sujet : 3');
    expect(sans.annales.toutes().map((q) => q.rep)).toEqual(['A', 'B']);
  });
  it('QE scanné, quota épuisé pendant la recherche de son corrigé : dit, puis cherché de nouveau', async () => {
    const m = await monde({ fichiers: [f('s', 'QE 47 sujet Animaux'), f('c', 'QE 49 correc Zoo')], pdf: { s: suj(QE(7, 'Animaux'), ['girafe', 'tortue']), c: [scan(), scan()] } });
    await m.annales.travailler();
    expect(m.annales.erreurs.get('s')?.message).toBe('Quota épuisé');
    m.e.gemini = (id) => (id === 'c:1' ? { couverture: { titre: 'QE 47 Animaux', partie: null, role: 'corrige', edition: null }, grille: [], questions: [] }
      : { couverture: null, grille: [], questions: ['A', 'B'].map((rep, i) => ({ annee: null, numero: i + 1, commun: null, enonce: '', items: [...'ABCDE'].map((l) => ({ l, t: '', v: l === rep, j: null })), figure: false, haut: 100, bas: 300 })) });
    m.e.t += 2 * 3_600_000;
    await m.annales.travailler();
    expect(m.annales.toutes().map((q) => q.rep)).toEqual(['A', 'B']);
  });
  it('« Video » dans le nom d’un seul des deux fichiers : lus ensemble, mais dit', async () => {
    const m = await monde({ fichiers: [f('s', 'Seance 45 Video sujet'), f('c', 'Seance 45 correc')], pdf: { s: suj(SEANCE, MOTS), c: cor(SEANCE, ['A', 'B', 'C']) } });
    await m.annales.travailler();
    expect(m.annales.chapitres()[0]!.avis).toEqual([expect.stringMatching(/Video/)]);
  });
  it('QE de l’an dernier remplacés par ceux de l’année ; deux l’an dernier et un cette année : rien n’est caché', () => {
    const x = (nom: string, ed: string, lu = true) => ({ s: serieDuNom(nom) ?? undefined, ed, lu });
    const [a, b, c] = [x('QE 3 Animaux', '2025-2026'), x('QE 4 Animaux', '2026-2027'), x('QE 5 Plantes', '2025-2026')];
    expect([...qeRemplaces([a, b, c])]).toEqual([a]);
    expect([...qeRemplaces([a, { ...b, lu: false }])]).toEqual([]);
    expect([...qeRemplaces([a, x('QE 3 Animaux', '2025-2026'), b])]).toEqual([]);
    expect([...qeRemplaces([x('Seance 43', '2025-2026'), x('Seance 43', '2026-2027')])]).toEqual([]);
  });
  it('QE relié à ma fiche par le titre, le numéro départage ; le numéro seul propose', () => {
    const ch = (numero: number, titre: string) => ({ matiere: 'bca', numero, titre }) as Chapitre;
    const l = [ch(3, 'Parois fictives du thorax'), ch(46, 'Signaux inventés'), ch(7, 'Animaux')];
    const lien = (nom: string) => { const r = lienFiche({ m: 'bca', titre: nom, s: serieDuNom(nom)! }, l); return [r.numero, r.propositions.map((x) => x.numero)]; };
    expect([lien('QE 2 Animaux'), lien('QE FC3 Parois fictives'), lien('QE 46 Tout autre chose'), lien('QE 1 Tout autre chose')]).toEqual([[7, [7]], [3, [3]], [null, [46]], [null, []]]);
  });
});

describe('B : le chapitre de chaque question', () => {
  const CONNUS = [{ n: 1, titre: 'Girafes' }, { n: 2, titre: 'Tortues' }];
  const colle = (nb = 3) => { const mots = Array.from({ length: nb }, (_, i) => MOTS[i % 3]!); return { s: suj([['Colle n°52', 240]], mots), c: cor([['Colle n°52', 240]], mots.map(() => 'A')) }; };
  const FICHIERS = [f('s', 'Colle 52 sujet'), f('c', 'Colle 52 correc')];
  const choisir = (q: Question, connus: readonly { n: number; titre: string }[]) => connus.find((c) => q.enonce.startsWith(c.titre.toLowerCase().slice(0, 5)))?.n ?? null;
  const chaps = (m: Awaited<ReturnType<typeof monde>>) => m.annales.toutes().sort((a, b) => a.n - b.n).map((q) => q.chap?.n);
  it('plusieurs questions par appel, doute : sans chapitre ; aucun nouvel appel, sauf quand un chapitre arrive, et pour elles seules', async () => {
    const m = await monde({ fichiers: FICHIERS, pdf: colle(30), connus: CONNUS });
    m.e.ranger = choisir;
    await m.annales.travailler();
    expect(m.e.lots.map((l) => l.length)).toEqual([25, 5]);
    expect(chaps(m).slice(0, 4)).toEqual([1, 2, null, 1]);
    await (await m.rouvrir()).travailler();
    expect(m.e.lots).toHaveLength(2);
    m.e.connus = [...CONNUS, { n: 3, titre: 'Zèbres' }];
    await m.annales.travailler();
    expect(m.e.lots.slice(2).map((l) => l.length)).toEqual([10]);
    expect(chaps(m).slice(0, 4)).toEqual([1, 2, 3, 1]);
  });
  it('mon choix est gardé, même fait pendant l’appel à Gemini, et « aucun chapitre » n’est plus redemandé', async () => {
    const m = await monde({ fichiers: FICHIERS, pdf: colle(), connus: CONNUS });
    const attente: Promise<void>[] = [];
    m.e.ranger = (q, c) => { if (q.n === 1) attente.push(m.annales.rangerMoi(q.id, 2)); return choisir(q, c); };
    await m.annales.travailler(); await Promise.all(attente);
    await m.annales.rangerMoi('bca:colle:2025-2026:52:3', null);
    expect(chaps(m)).toEqual([2, 2, null]);
    m.e.connus = [...CONNUS, { n: 3, titre: 'Zèbres' }];
    await (await m.rouvrir()).travailler();
    expect([chaps(m), m.e.lots.length]).toEqual([[2, 2, null], 1]);
  });
  it('aucun chapitre connu : aucun appel ; Gemini en panne : réessayé une heure après, la lecture est gardée', async () => {
    const m = await monde({ fichiers: FICHIERS, pdf: colle() });
    await m.annales.travailler();
    expect([m.e.lots.length, m.annales.toutes().length]).toEqual([0, 3]);
    m.e.connus = CONNUS;
    await m.annales.travailler(); await m.annales.travailler();
    expect([m.e.lots.length, m.annales.erreurs.get('ranger:serie:bca:colle:2025-2026:52')!.message]).toEqual([1, 'Quota épuisé']);
    m.e.t += 2 * 3_600_000; m.e.ranger = choisir;
    await m.annales.travailler();
    expect(chaps(m)).toEqual([1, 2, null]);
  });
  it('Gemini toujours inutilisable : essais de plus en plus espacés', async () => {
    const m = await monde({ fichiers: FICHIERS, pdf: colle(), connus: CONNUS });
    for (let h = 0; h < 24; h++) { await m.annales.travailler(); m.e.t += 3_600_001; }
    expect(m.e.lots.length).toBe(5); // 0, 1, 3, 7 et 15 h
  });
  it('mon choix fait juste avant l’enregistrement d’une relecture : gardé', async () => {
    const m = await monde({ fichiers: FICHIERS, pdf: colle() });
    await m.annales.travailler();
    m.e.fichiers = [FICHIERS[0]!, f('c', 'Colle 52 correc', { md5: 'v2' })]; m.e.pdf.c = cor([['Colle n°52', 240]], ['E', 'E', 'E']);
    const a = m.annales as unknown as { enregistrer: (...x: unknown[]) => Promise<void> }, vrai = a.enregistrer.bind(m.annales);
    a.enregistrer = (...x) => { void m.annales.rangerMoi('bca:colle:2025-2026:52:1', 2); return vrai(...x); }; // déjà calculé, pas encore écrit
    await m.annales.travailler();
    expect(m.annales.question('bca:colle:2025-2026:52:1')).toMatchObject({ rep: 'E', chap: { n: 2, par: 'moi' } });
  });
  it('version de test : seulement la série que j’ouvre', async () => {
    const m = await monde({ auto: false, fichiers: [...FICHIERS, f('s9', 'Seance 49 sujet'), f('c9', 'Seance 49 correc')], pdf: { ...colle(), s9: suj([['Séance n°49', 240]], ['girafe']), c9: cor([['Séance n°49', 240]], ['A']) }, connus: CONNUS });
    m.e.ranger = choisir;
    m.annales.ouvrir(m.annales.groupes().find((g) => g.cle === 's9')!);
    await m.annales.travailler();
    expect([m.e.ouverts, m.e.lots]).toEqual([['s9', 'c9'], [['bca:seance:2025-2026:49:1']]]);
  });
  it('QE : ses questions suivent le chapitre du document, jamais Gemini', () => {
    expect([aRanger({ s: 'qe' }, CONNUS), aRanger({}, CONNUS), aRanger({ s: 'ebc' }, CONNUS)]).toEqual([false, false, true]);
  });
  it('réponse de Gemini : rang impossible ou question oubliée, tout est refusé ; « pas sûr » vaut sans chapitre', () => {
    const r = (...l: [number, number | null, boolean][]) => chapitresDepuisGemini({ questions: l.map(([question, chapitre, sur]) => ({ question, chapitre, sur })) }, CONNUS, 2);
    expect([r([1, 2, true], [2, 1, false]), r([1, 3, true], [2, 1, true]), r([1, 1, true]), r([1, 1, true], [1, 2, true])]).toEqual([[2, null], null, null, null]);
    expect(demandeChapitres('Matière', CONNUS, [{ enonce: 'Un énoncé', commun: null, items: [{ l: 'A', t: 'un item' }] }])).toMatch(/1\. Girafes\n2\. Tortues[\s\S]*1\. Un énoncé A\) un item/);
  });
});

describe('C : examens blancs, pages toutes en images', () => {
  const g = (x: Partial<PageGemini>): PageGemini => ({ couverture: null, grille: [], questions: [], ...x });
  const q = (numero: number, v: string | null, rep?: string) => ({ annee: null, numero, commun: null, enonce: `${MOTS[numero - 1]} ${ENONCE}`, items: [...'ABCDE'].map((l) => ({ l, t: v === null ? `item ${l}` : '', v: v === null ? null : v.includes(l), j: null })), figure: false, haut: 100, bas: 300, ...(rep ? { rep } : {}) });
  it('questions et réponses lues, le détail prioritaire, « à vérifier » ; le schéma ignoré ; rien de redemandé', async () => {
    const m = await monde({ fichiers: [f('s', 'EBC91 sujet version fictive', { matiere: 'bca', chemin: '' }), f('c', 'EBC91 correc', { chemin: '' })], pdf: { s: [scan(), scan(), scan()], c: [scan(), scan()] } });
    const pages: Record<string, PageGemini> = {
      's:1': g({ couverture: { titre: 'Épreuve blanche n°1', partie: null, role: 'sujet', edition: '2025-2026' } }), 's:2': g({ questions: [q(1, null), q(2, null)] }), 's:3': g({}),
      'c:1': g({ couverture: { titre: 'Épreuve blanche n°1', partie: null, role: 'corrige', edition: '2025-2026' } }), 'c:2': g({ questions: [q(1, 'AD', 'AB'), q(2, 'E', 'E')] }) };
    m.e.gemini = (id) => pages[id]!;
    await m.annales.travailler();
    expect(m.e.jpeg).toEqual(['s:1', 's:2', 's:3', 'c:1', 'c:2']);
    expect(m.annales.toutes().map((x) => [x.id, x.rep, x.grille, x.par, x.avis])).toEqual([['bca:ebc:2025-2026:91:1', 'AD', 'AB', 'gemini', []], ['bca:ebc:2025-2026:91:2', 'E', 'E', 'gemini', []]]);
    expect(m.annales.chapitres()[0]).toMatchObject({ titre: 'EBC 91', avis: [], attente: 0 });
    await (await m.rouvrir()).travailler();
    expect(m.e.jpeg).toHaveLength(5);
  });
  it('quota épuisé au milieu : ce qui est lu est gardé, la suite reprend où elle s’est arrêtée', async () => {
    const m = await monde({ fichiers: [f('s', 'EBC 91 sujet'), f('c', 'EBC 91 corrige')], pdf: { s: [scan(), scan()], c: [scan()] } });
    m.e.gemini = (id) => { if (id === 's:2') throw new Error('panne'); return g({}); };
    await m.annales.travailler();
    expect(m.annales.chapitres()[0]!.attente).toBe(1);
    m.e.gemini = (id) => g({ questions: [id === 's:2' ? q(1, null) : q(1, 'B')] }); m.e.t += 2 * 3_600_000;
    await m.annales.travailler();
    expect([m.e.jpeg, m.annales.toutes().length]).toEqual([['s:1', 's:2', 'c:1', 's:2'], 1]);
  });
  it('réponse de Gemini : « Réponse : A, D » lue, année et tableau jamais pris', () => {
    const r = pageSerieDepuisGemini({ couverture: null, questions: [{ numero: 1, commun: null, enonce: 'x', items: [], reponse: 'Réponse : A, D', figure: false, haut: 0, bas: 500 }, { numero: 2, commun: null, enonce: 'x', items: [], reponse: 'BCE', figure: false, haut: 0, bas: 500 }] });
    expect(r!.questions.map((x) => [x.annee, x.rep])).toEqual([[null, 'AD'], [null, 'BCE']]);
    expect(pageSerieDepuisGemini({ questions: 'rien' })).toBeNull();
  });
});

describe('« Tout lire maintenant »', () => {
  const N = ['41', '42', '43', '44'], nom = (n: string): LignePage[] => [[`Séance n°${n}`, 240]];
  const quatre = (x: { auto?: boolean; limite?: number } = {}) => monde({ auto: false, ...x, fichiers: N.flatMap((n) => [f(`s${n}`, `Seance ${n} sujet`), f(`c${n}`, `Seance ${n} correc`)]), pdf: Object.fromEntries(N.flatMap((n) => [[`s${n}`, suj(nom(n), ['girafe'])], [`c${n}`, cor(nom(n), ['A'])]])) });
  const lus = (l: string[]) => [...new Set(l.map((x) => x.slice(1)))].length;
  it('lit tout ce qui ne l’est pas, d’affilée, sans relire ce qui l’est', async () => {
    const m = await quatre();
    m.annales.ouvrir(m.annales.groupes()[0]!);
    await m.annales.travailler();
    expect([m.e.ouverts.length, m.annales.restantes().length, m.annales.etatTout()]).toEqual([2, 3, null]);
    m.annales.toutLire();
    expect(m.annales.etatTout()!.etat).toBe('lecture');
    await m.annales.travailler();
    expect([m.e.ouverts.length, new Set(m.e.ouverts).size, m.annales.restantes().length, m.annales.etatTout()!.etat]).toEqual([8, 8, 0, 'fini']);
    m.annales.toutLire(); await m.annales.travailler();
    expect(m.e.ouverts).toHaveLength(8);
  });
  it('« Tout lire », puis « Tout placer » touchés ensemble : tous les PDF d’abord, jamais les deux en même temps', async () => {
    const m = await quatre(), ordre: string[] = []; let reste = 2;
    m.annales.placement = { enCours: null, suivant: () => (reste ? ({} as never) : null), traiter: async () => { ordre.push(`place ${m.annales.restantes().length}`); reste--; return false; } };
    m.annales.toutLire(); await m.annales.travailler();
    expect([m.annales.restantes().length, ordre, m.annales.etatTout()!.etat]).toEqual([0, ['place 0', 'place 0'], 'fini']);
  });
  it('version de test : deux séries, puis deux autres au toucher suivant', async () => {
    const m = await quatre({ limite: 2 });
    m.annales.toutLire(); await m.annales.travailler(); await m.annales.travailler();
    expect([lus(m.e.ouverts), m.annales.etatTout()!.etat]).toEqual([2, 'limite']);
    m.annales.toutLire(); await m.annales.travailler();
    expect([lus(m.e.ouverts), m.annales.etatTout()!.etat]).toEqual([4, 'fini']);
  });
  it('version de test, les deux premières en échec : les suivantes passent devant au toucher d’après', async () => {
    const m = await quatre({ limite: 2 });
    m.e.auto = true; // l'ordre de lecture, sans rien lancer
    const [a, b] = m.annales.aLire().map((g) => g.cle); m.e.auto = false; delete m.e.pdf[a!]; delete m.e.pdf[b!];
    m.annales.toutLire(); await m.annales.travailler();
    expect(m.annales.ratees()).toBe(2);
    m.annales.toutLire(); await m.annales.travailler();
    expect(m.annales.restantes().map((g) => g.cle).sort()).toEqual([a, b].sort());
  });
  it('« Arrêter » : tout de suite, même en version stable ; ce que j’ouvre est encore lu, et le bouton reprend', async () => {
    const m = await quatre({ auto: true });
    m.e.avantPage = (id, n) => { if (lus(m.e.ouverts) === 2 && id.startsWith('s') && n === 2) m.annales.arreterTout(); };
    m.annales.toutLire(); await m.annales.travailler(); await m.annales.travailler();
    expect([m.annales.restantes().length, m.annales.etatTout()!.etat]).toEqual([3, 'arrete']);
    m.e.avantPage = null;
    m.annales.ouvrir(m.annales.restantes()[2]!); await m.annales.travailler();
    expect(m.annales.restantes()).toHaveLength(2);
    m.annales.toutLire(); await m.annales.travailler();
    expect(m.annales.restantes()).toHaveLength(0);
  });
  it('session Google expirée en route : en pause, rien n’est perdu ; reconnecté, la suite seulement', async () => {
    const m = await quatre();
    m.e.avantPage = (id) => { if (lus(m.e.ouverts) === 3 && id.startsWith('s')) { m.e.obstacle = 'session'; m.e.coupe = true; throw new Error('session'); } };
    m.annales.toutLire(); await m.annales.travailler();
    expect([m.annales.restantes().length, m.annales.etatTout()]).toEqual([2, expect.objectContaining({ etat: 'pause', obstacle: 'session' })]);
    m.e.ouverts.length = 0; m.e.avantPage = null; m.e.obstacle = null; m.e.coupe = false;
    await m.annales.travailler();
    expect([lus(m.e.ouverts), m.annales.restantes().length, m.annales.etatTout()]).toEqual([2, 0, expect.objectContaining({ etat: 'fini', coupure: false })]);
  });
  it('quota épuisé : les séries tapées sont lues, celle en images attend et c’est dit ; reprise une heure après', async () => {
    const m = await quatre();
    m.e.pdf.s42 = [scan(), scan()];
    m.annales.toutLire(); await m.annales.travailler();
    expect([m.annales.restantes().map((g) => g.cle), m.annales.ratees(), m.annales.etatTout()]).toEqual([['s42'], 0, expect.objectContaining({ etat: 'pause', gemini: 'Quota épuisé' })]);
    const essais = m.e.jpeg.length;
    await m.annales.travailler();
    expect(m.e.jpeg).toHaveLength(essais); // rien de redemandé avant l'heure
    m.e.gemini = () => ({ couverture: null, grille: [], questions: [], illisible: true }) as unknown as PageGemini; m.e.t += 3_700_000;
    await m.annales.travailler();
    expect(m.e.jpeg.length).toBeGreaterThan(essais);
    expect(m.annales.etatTout()!.gemini).toBeNull();
  });
  it('un PDF illisible n’arrête pas les autres, et il est compté à part', async () => {
    const m = await quatre();
    delete m.e.pdf.s41;
    m.annales.toutLire(); await m.annales.travailler();
    expect([m.annales.restantes().length, m.annales.ratees(), m.annales.etatTout()!.etat]).toEqual([1, 1, 'fini']);
  });
});
