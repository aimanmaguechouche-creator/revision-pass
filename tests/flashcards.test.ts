// Règles des flashcards (sections 9.1, 9.2 et 13.2) : niveaux de détail, profils, pages nouvelles, contrôles par le code. Textes fictifs.
import { describe, expect, it } from 'vitest';
import type { Chapitre, FichierSuivi } from '../src/domain/chapitres';
import {
  appliquerAvis, controler, couperLot, detailAffiche, estVisible, generationVide, lireReglagesFlashcards, lotsAFaire, morceauxLatex, nbRelectures, pageDeLaSource, paquetsDe, profilDe, texteAppels, texteAppelsBilan, texteReprise, trierCartes,
  sansFausseLongueur, verifierAvis, verifierCartes, versoLong, type Avis, type Carte, type Contexte,
} from '../src/domain/flashcards';
import { CONSIGNE_RELECTURE, consigneCartes, ordreDeGrandeur, signalNombre } from '../src/domain/consignes';
import type { InfoPage } from '../src/domain/pages';

const carte = (o: Partial<Carte> = {}): Carte => ({
  id: 'a', matiere: 'bca', chapitre: 1, partie: 1, etape: null, paquet: 'cours', recto: 'Question ?', verso: 'Réponse', detail: 2, etoiles: 0, notions: [], source: { fichier: 'f', md5: 'm', page: 2, edition: 'e', extrait: '' },
  etat: 'active', signe: null, raison: null, nouvelle: true, modele: 'x', niveauModele: 1, creee: 1, modifiee: null, ...o,
});
const page = (n: number, type: InfoPage['type'] = 'tapee'): InfoPage => ({ type, numero: n, empreinte: null, mots: 80, sig: type === 'tapee' ? Array.from({ length: 10 }, (_, i) => `s${n}x${i}`).join(' ') : null });

describe('niveau de détail', () => {
  it('général, puis matière, puis chapitre : le plus précis l\'emporte ; 2 par défaut', () => {
    const r = lireReglagesFlashcards(undefined);
    expect(detailAffiche(r, 'bca', 1)).toBe(2);
    r.matieres.bca = 3;
    expect([detailAffiche(r, 'bca', 1), detailAffiche(r, 'biostat', 1)]).toEqual([3, 2]);
    r.chapitres['bca:1'] = 1;
    expect([detailAffiche(r, 'bca', 1), detailAffiche(r, 'bca', 2)]).toEqual([1, 3]);
    expect(lireReglagesFlashcards({ detail: 9, matieres: { bca: 'x' }, profils: { a: 'z' } })).toEqual({ detail: 2, matieres: {}, chapitres: {}, profils: {} });
  });
  it('les notions à étoiles sont affichées à tous les niveaux ; une carte pas relue ou archivée jamais', () => {
    expect([1, 2, 3].map((d) => estVisible(carte({ detail: 2 }), d as 1))).toEqual([false, true, true]);
    expect(estVisible(carte({ detail: 3, etoiles: 1 }), 1)).toBe(true);
    expect(estVisible(carte({ etat: 'en-relecture', etoiles: 3 }), 3)).toBe(false);
    expect(estVisible(carte({ etat: 'archivee' }), 3)).toBe(false);
  });
  it('les cartes douteuses, puis à vérifier, passent en premier', () => {
    expect(trierCartes([carte({ id: 'c' }), carte({ id: 'b', signe: 'a-verifier' }), carte({ id: 'a', signe: 'douteuse', partie: 9 })]).map((c) => c.id)).toEqual(['a', 'b', 'c']);
  });
});

it('paquets par matière ; la biophysique se règle par chapitre', () => {
  const r = lireReglagesFlashcards({ profils: { 'biophysique:2': 'cours' } });
  expect(paquetsDe(profilDe(r, 'biostat', 1))).toEqual(['formules', 'cours']);
  expect(paquetsDe(profilDe(r, 'biophysique', 1))).toEqual(['formules', 'cours']);
  expect(paquetsDe(profilDe(r, 'biophysique', 2))).toEqual(['cours']);
  expect(paquetsDe(profilDe(r, 'anat-tete', 1))).toEqual(['projections', 'fonctions']);
});

describe('pages à traiter', () => {
  const f = (nb: number, md5 = 'm'): FichierSuivi => ({ id: 'f', md5, pages: Array.from({ length: nb }, (_, i) => page(i)) }) as unknown as FichierSuivi;
  const c = (...p: [number, number, number, (number | null)?][]): Chapitre => ({ parties: p.map(([n, debut, fin, etape = null]) => ({ n, etape, edition: 'e', document: 'f', debut, fin })) }) as unknown as Chapitre;
  it('22 pages : deux lots égaux ; 20 pages : un seul', () => {
    expect(lotsAFaire(c([1, 2, 23]), [f(23)], null).map((l) => l.pages.length)).toEqual([11, 11]);
    expect(lotsAFaire(c([1, 2, 21]), [f(21)], null).map((l) => l.pages.length)).toEqual([20]);
  });
  it('étapes d\'une même partie : un seul lot ; deux parties : deux lots, ou une seule demandée', () => {
    const ch = c([1, 2, 4, 1], [1, 5, 7, 2], [2, 8, 9]);
    expect(lotsAFaire(ch, [f(9)], null).map((l) => l.pages)).toEqual([[2, 3, 4, 5, 6, 7], [8, 9]]);
    expect(lotsAFaire(ch, [f(9)], null, 2).map((l) => l.pages)).toEqual([[8, 9]]);
  });
  it('page déjà traitée reconnue par son contenu dans un autre fichier ; page blanche ignorée ; fiche pas lue : rien', () => {
    const g = { ...generationVide('bca', 1), faites: [{ partie: 1, fichier: 'ancien', md5: 'z', page: 7, sig: page(2).sig! }] };
    const fi = f(5);
    fi.pages![3] = page(3, 'blanche');
    expect(lotsAFaire(c([1, 2, 5]), [fi], g).map((l) => l.pages)).toEqual([[2, 5]]); // la page 3 est déjà traitée, la 4 est blanche
    expect(lotsAFaire(c([1, 2, 5]), [{ ...fi, pages: null }], g)).toEqual([]);
  });
  it('lot coupé en deux ; une seule page ne se coupe plus', () => {
    const l = lotsAFaire(c([1, 2, 6]), [f(6)], null)[0]!;
    expect(couperLot(l)!.map((x) => x.pages)).toEqual([[2, 3, 4], [5, 6]]);
    expect(couperLot({ ...l, pages: [2] })).toBeNull();
  });
  it('source d\'une carte : même fichier, page retrouvée par son contenu dans une nouvelle version, sinon « à vérifier »', () => {
    const s = { fichier: 'f', md5: 'm', page: 3, edition: 'e', extrait: '' };
    const g = { ...generationVide('bca', 1), faites: [{ partie: 1, fichier: 'f', md5: 'm', page: 3, sig: page(4).sig! }] };
    expect(pageDeLaSource(s, f(6), g)).toBe(3);
    expect(pageDeLaSource(s, f(6, 'n'), g)).toBe(5);
    expect(pageDeLaSource(s, f(3, 'n'), g)).toBeNull();
    expect(pageDeLaSource(s, undefined, g)).toBeNull();
  });
});

describe('réponses de Gemini vérifiées', () => {
  const recue = (o: object = {}) => ({ paquet: 'cours', recto: 'Q ?', verso: 'R', detail: 1, notions: [1], page: 2, extrait: 'x', ...o });
  const lire = (cartes: unknown[], plus = {}) => verifierCartes({ cartes, ...plus }, [2, 3], ['cours'], new Set([1, 2]), new Set(['c1']));
  it('verso vide écarté ; trop de cartes inutilisables : réponse refusée ; vide : refusée', () => {
    expect(lire([recue(), recue(), recue(), recue(), recue({ verso: ' ' })])!.cartes).toHaveLength(4);
    expect(lire([recue(), recue({ recto: '' })])).toBeNull();
    expect(lire([])).toBeNull();
    expect(verifierCartes({ cartes: [] }, [2], ['cours'], new Set(), new Set())).toEqual({ cartes: [], dejaCouvertes: [] }); // rien de nouveau ni d'étoilé : réponse valable
    expect(verifierCartes('texte', [2], ['cours'], new Set(), new Set())).toBeNull();
  });
  it('notion, page ou carte inconnues : ignorées', () => {
    const r = lire([recue({ notions: ['N2', 99], page: 50, detail: 7 })], { dejaCouvertes: [{ notion: 1, carte: 'c9' }, { notion: 1, carte: 'c1' }] })!;
    expect(r.cartes[0]).toMatchObject({ notions: [2], page: 0, detail: 3 });
    expect(r.dejaCouvertes).toEqual([{ notion: 1, carte: 'c1' }]);
  });
  it('relecture incomplète : redemandée', () => {
    expect(verifierAvis({ cartes: [{ id: 'c1', avis: 'bonne' }] }, ['c1', 'c2'])).toBeNull();
    expect(verifierAvis({ cartes: [{ id: 'c1', avis: 'bonne', doublonDe: 'c1' }] }, ['c1'])![0]!.doublonDe).toBeNull();
  });
});

describe('contrôles par le code', () => {
  let n = 0;
  const x = (o: Partial<Contexte> = {}): Contexte => ({
    matiere: 'biostat', chapitre: 1, lot: { partie: 1, etape: null, edition: 'e', fichier: 'f', md5: 'm', pages: [2, 3] }, md5: 'm', formules: [{ nom: 'Loi', latex: 'F = ma', formulaire: true, etoiles: 0 }],
    pages: [{ page: 2, lignes: ['premier texte fictif de la page'], notions: [], retires: ['ancien passage barre disparu'] }, { page: 3, lignes: ['second contenu different ailleurs'], notions: [], retires: [] }],
    notions: new Map([[1, { cle: 'k1', texte: 't', etoiles: 2, page: 2 }]]), modele: 'mod', niveau: 1, maintenant: 5, nouvelId: () => `n${++n}`, ...o,
  });
  const r = (o: object) => ({ cartes: [{ paquet: 'cours' as const, recto: 'Q ?', verso: 'R', detail: 1 as const, notions: [], page: 2, extrait: 'premier texte fictif', ...o }], dejaCouvertes: [] });
  it('formule du formulaire (F) : pas de carte ; la force « F » dans une autre formule n\'y change rien ; étoilée : sa carte', () => {
    const f = { paquet: 'formules' as const, extrait: '' };
    expect(controler(r({ ...f, verso: '$F=ma$' }), [], x()).nouvelles).toEqual([]);
    expect(controler(r({ ...f, verso: '$F = qE$' }), [], x()).nouvelles).toHaveLength(1);
    expect(controler(r({ ...f, verso: '$F=ma$', notions: [1] }), [], x()).nouvelles).toHaveLength(1);
  });
  it('passage retiré : pas de carte', () => {
    expect(controler(r({ extrait: 'ancien passage barre disparu' }), [], x()).nouvelles).toEqual([]);
  });
  it('page corrigée d\'après l\'extrait ; extrait introuvable : douteuse ; réponse trop longue : « à vérifier », jamais « douteuse »', () => {
    expect(controler(r({ page: 2, extrait: 'second contenu different' }), [], x()).nouvelles[0]).toMatchObject({ source: { page: 3 }, signe: null });
    expect(controler(r({ extrait: 'rien de tout cela' }), [], x()).nouvelles[0]!.signe).toBe('douteuse');
    expect(controler(r({ verso: 'mot '.repeat(200) }), [], x()).nouvelles[0]).toMatchObject({ signe: 'a-verifier', raison: 'réponse longue' });
    expect(controler(r({ verso: 'mot '.repeat(200) }), [], x({ niveau: 2 })).nouvelles[0]).toMatchObject({ signe: 'a-verifier', raison: 'écrite par un modèle moins puissant ; réponse longue' });
  });
  it('modèle de niveau 2 ou 3 : « à vérifier »', () => {
    expect(controler(r({}), [], x({ niveau: 2 })).nouvelles[0]!.signe).toBe('a-verifier');
  });
  it('recto déjà présent dans le chapitre : pas créé, la carte existante prend la notion', () => {
    const k = controler(r({ recto: 'QUESTION', notions: [1] }), [carte()], x());
    expect(k.nouvelles).toEqual([]);
    expect(k.modifiees).toMatchObject([{ id: 'a', notions: ['k1'], etoiles: 2 }]);
  });
});

it('doublons en chaîne à la relecture : la dernière carte gardée prend toutes les notions', () => {
  const l = ['a', 'b', 'c'].map((id) => carte({ id, recto: id, etat: 'en-relecture', notions: [`k${id}`] }));
  const avis = (id: string, doublonDe: string | null) => ({ id, avis: 'bonne' as const, recto: '', verso: '', raison: '', doublonDe });
  for (const ordre of [[avis('a', 'b'), avis('b', 'c'), avis('c', null)], [avis('b', 'c'), avis('a', 'b'), avis('c', null)], [avis('a', 'b'), avis('b', 'a'), avis('c', 'a')]]) {
    const actives = appliquerAvis(l, [], ordre, 1).filter((c) => c.etat === 'active');
    expect(actives).toHaveLength(1);
    expect([...actives[0]!.notions].sort()).toEqual(['ka', 'kb', 'kc']);
  }
});

it('cartes jugées inutiles : retirées, mais une notion à étoiles garde toujours une carte', () => {
  const avis = (id: string, a: 'bonne' | 'inutile' | 'a-corriger', plus: object = {}) => ({ id, avis: a, recto: '', verso: '', raison: '', doublonDe: null, ...plus });
  const l = [carte({ id: 'a', recto: 'a', notions: ['n1'], etoiles: 1 }), carte({ id: 'b', recto: 'b', notions: ['n1'], etoiles: 1 }), carte({ id: 'c', recto: 'c' })];
  const r = appliquerAvis(l, [], [avis('a', 'inutile'), avis('b', 'inutile'), avis('c', 'inutile')], 1);
  expect(r.map((c) => [c.etat, c.signe])).toEqual([['archivee', null], ['active', null], ['archivee', null]]);
  // Couverte par une carte déjà créée : retirée.
  expect(appliquerAvis([l[0]!], [carte({ id: 'z', notions: ['n1'] })], [avis('a', 'inutile')], 1)[0]!.etat).toBe('archivee');
  // Deux cartes réunies en une : la carte gardée prend le texte complet, même si sa question devient celle de l'autre, et n'est pas retirée.
  const [x, y] = appliquerAvis(l.slice(0, 2), [], [avis('a', 'a-corriger', { recto: 'b', verso: 'complet' }), avis('b', 'bonne', { doublonDe: 'a' })], 1);
  expect([x, y]).toMatchObject([{ etat: 'active', recto: 'b', verso: 'complet', signe: null }, { etat: 'archivee' }]);
  expect(appliquerAvis(l.slice(1), [], [avis('b', 'bonne', { doublonDe: 'c' }), avis('c', 'inutile')], 1).map((c) => c.etat)).toEqual(['archivee', 'active']);
});
// Trouvé par le relecteur (23/12/2026) : l'information et l'étoile d'une carte réunie disparaissaient quand la carte gardée ne prenait pas le texte réuni.
it('cartes réunies : si la carte gardée est douteuse, ou si son texte réuni est refusé, l\'autre carte reste, avec son étoile', () => {
  const avis = (id: string, a: Avis['avis'], plus: Partial<Avis> = {}): Avis => ({ id, avis: a, recto: '', verso: '', raison: '', doublonDe: null, ...plus });
  const l = [carte({ id: 'a', recto: 'a', verso: '1' }), carte({ id: 'b', recto: 'b', verso: '2', notions: ['n1'], etoiles: 2 }), carte({ id: 'c', recto: 'Les deux ?', verso: 'autre chose' })].map((c) => ({ ...c, etat: 'en-relecture' as const }));
  for (const garde of [avis('a', 'a-corriger', { recto: 'Les deux ?', verso: '1 et 2' }), avis('a', 'douteuse', { raison: 'ambiguë' })]) for (const b of ['bonne', 'inutile'] as const) {
    const [a, reste] = appliquerAvis(l, [], [garde, avis('b', b, { doublonDe: 'a' }), avis('c', 'bonne')], 1);
    expect(a).toMatchObject({ verso: '1', signe: 'douteuse', notions: [], etoiles: 0 });
    expect(reste).toMatchObject({ etat: 'active', verso: '2', notions: ['n1'], etoiles: 2 });
  }
  // En chaîne : « b » réunie dans « a » (texte refusé), elle-même doublon de « c ».
  for (const ordre of [['a', 'b'], ['b', 'a']]) {
    const tous = { a: avis('a', 'a-corriger', { recto: 'Les deux ?', verso: '1 et 2', doublonDe: 'c' }), b: avis('b', 'bonne', { doublonDe: 'a' }) };
    const autre = carte({ id: 'z', recto: 'Les deux ?', verso: '9' });
    const r = appliquerAvis([...l.slice(0, 2), { ...l[2]!, recto: 'c' }], [autre], [...ordre.map((x) => tous[x as 'a']), avis('c', 'bonne')], 1);
    expect(r.map((c) => c.etat)).toEqual(['archivee', 'active', 'active']);
  }
});
describe('réponses trop longues', () => {
  const avis = (id: string, o: Partial<Avis> = {}): Avis => ({ id, avis: 'bonne', recto: '', verso: '', raison: '', doublonDe: null, ...o });
  const long = 'mot '.repeat(60).trim();
  it('repères : environ 120 caractères pour une réponse simple, 60 par ligne pour une liste, formules exclues', () => {
    expect(versoLong('La myosine.')).toBe(false);
    expect(versoLong('a'.repeat(120))).toBe(false);
    expect(versoLong('a'.repeat(121))).toBe(true);
    expect(versoLong(Array.from({ length: 6 }, () => 'a'.repeat(55)).join('\n'))).toBe(false); // une vraie liste de 6 éléments
    expect(versoLong(Array.from({ length: 6 }, () => 'a'.repeat(75)).join('\n'))).toBe(true);
    expect(versoLong(`court\n${'a'.repeat(150)}\ncourt\ncourt`)).toBe(true); // une explication cachée dans une liste
    expect(versoLong(`$${'x+'.repeat(200)}y$ : loi fictive`)).toBe(false);
  });
  // Test iPad du 23/12/2026 : une bonne réponse, trois éléments séparés par « ; », environ 125 caractères en tout, était signalée.
  const suite = ['element fictif numero un avec precision', 'element fictif numero deux avec precision', 'element fictif numero trois assez court'].join(' ; ');
  it('« ; » sépare les éléments d\'une liste comme un retour à la ligne, même en fin de ligne', () => {
    expect(suite.length).toBeGreaterThan(120);
    expect(versoLong(suite)).toBe(false);
    expect(versoLong(Array.from({ length: 3 }, () => 'a'.repeat(75)).join(' ; '))).toBe(true);
    expect(versoLong(Array.from({ length: 3 }, () => 'a'.repeat(75)).join(' ;\n') + ' ;')).toBe(true); // 3 éléments, pas 6
    expect(versoLong(`$a \\; b$ : ${'a'.repeat(121)}`)).toBe(true); // l'espace « \\; » d'une formule ne sépare rien
  });
  it('message à l\'écran : seulement au-delà d\'environ 200 caractères, ou 100 par élément d\'une liste ; les repères de la relecture restent plus courts', () => {
    const relue = (verso: string) => appliquerAvis([carte({ etat: 'en-relecture', verso })], [], [avis('a')], 1)[0]!.raison;
    const liste = (n: number) => Array.from({ length: 3 }, () => 'a'.repeat(n)).join('\n');
    expect([suite, 'a'.repeat(200), liste(100), liste(100).replaceAll('\n', ' ; ')].map(relue)).toEqual([null, null, null, null]);
    expect(['a'.repeat(201), liste(101), `court\n${'a'.repeat(201)}\ncourt`].map(relue)).toEqual(Array(3).fill('réponse longue'));
    expect(versoLong('a'.repeat(200))).toBe(true);
    for (const t of [consigneCartes('cours', 9), CONSIGNE_RELECTURE]) {
      expect(t).toMatch(/environ 120 caractères au plus pour une réponse simple, environ 60 par ligne/);
      expect(t).toMatch(/Une vraie liste s'écrit avec un élément par ligne, jamais à la suite avec des « ; »/);
    }
  });
  it('cartes déjà signalées pour cette seule raison : le message s\'en va si elles passent le nouveau contrôle', () => {
    const signee = (o: Partial<Carte>) => carte({ verso: suite, signe: 'a-verifier', raison: 'réponse longue', ...o });
    expect(sansFausseLongueur(signee({}))).toEqual(carte({ verso: suite }));
    for (const c of [signee({ verso: long }), signee({ raison: 'écrite par un modèle moins puissant ; réponse longue' }), signee({ raison: 'pas relue' }), signee({ signe: 'douteuse' }), carte()]) expect(sansFausseLongueur(c)).toBe(c);
  });
  it('raccourcie à la relecture : plus rien à signaler', () => {
    const [c] = appliquerAvis([carte({ etat: 'en-relecture', verso: long, signe: 'a-verifier', raison: 'réponse longue' })], [], [avis('a', { avis: 'a-corriger', recto: 'Question ?', verso: 'Trois mots seulement' })], 1);
    expect(c).toMatchObject({ verso: 'Trois mots seulement', signe: null, raison: null, etat: 'active' });
  });
  it('découpée : les morceaux gardent la page, le paquet, les notions, les étoiles et le modèle de la carte d\'origine', () => {
    let n = 0;
    const origine = carte({ etat: 'en-relecture', verso: long, notions: ['n1', 'n2'], etoiles: 3, paquet: 'fonctions', source: { fichier: 'f', md5: 'm', page: 7, edition: 'e', extrait: 'x' } });
    const r = appliquerAvis([origine], [], [avis('a', { avis: 'a-decouper', detail: 1, morceaux: [{ recto: 'Un ?', verso: '1' }, { recto: 'Deux ?', verso: '2' }, { recto: 'Trois ?', verso: '3' }] })], 1, () => `n${++n}`);
    expect(r.map((c) => [c.id, c.recto, c.verso])).toEqual([['a', 'Un ?', '1'], ['n1', 'Deux ?', '2'], ['n2', 'Trois ?', '3']]);
    for (const c of r) expect(c).toMatchObject({ etat: 'active', detail: 1, notions: ['n1', 'n2'], etoiles: 3, paquet: 'fonctions', source: origine.source, modele: 'x', signe: null });
  });
  it('morceau déjà présent ailleurs, même question et même réponse : pas créé deux fois ; il n\'en reste qu\'un : simple correction', () => {
    const autre = carte({ id: 'z', recto: 'Deux ?', verso: '2' });
    const r = appliquerAvis([carte({ etat: 'en-relecture', verso: long, notions: ['n1'], etoiles: 1 })], [autre], [avis('a', { avis: 'a-decouper', morceaux: [{ recto: 'Un ?', verso: '1' }, { recto: 'deux ?', verso: '2' }, { recto: 'UN ?', verso: ' 1 ' }] })], 1, () => 'n');
    expect(r.map((c) => [c.id, c.recto])).toEqual([['a', 'Un ?']]);
    expect(r[0]).toMatchObject({ notions: ['n1'], etat: 'active' });
  });
  it('morceaux à la même question mais aux réponses différentes : la carte reste entière et signalée, aucune information ne disparaît', () => {
    const morceaux = [{ recto: 'Quelle durée ?', verso: '1 h' }, { recto: 'Quelle durée ?', verso: '4 h' }];
    const [c, ...reste] = appliquerAvis([carte({ etat: 'en-relecture', verso: long })], [], [avis('a', { avis: 'a-decouper', morceaux })], 1, () => 'n');
    expect(reste).toEqual([]);
    expect(c).toMatchObject({ recto: 'Question ?', verso: long, signe: 'a-verifier', raison: 'réponse longue', etat: 'active' });
    // Déjà demandée par une autre carte, avec une autre réponse ; ici la carte d'origine n'est pas trop longue.
    const [d, ...r] = appliquerAvis([carte({ etat: 'en-relecture', verso: '1 h puis 4 h' })], [carte({ id: 'z', recto: 'Quelle durée ?', verso: '9 h' })], [avis('a', { avis: 'a-decouper', morceaux: [morceaux[0]!, { recto: 'Et ensuite ?', verso: '4 h' }] })], 1, () => 'n');
    expect(r).toEqual([]);
    expect(d).toMatchObject({ verso: '1 h puis 4 h', signe: 'a-verifier', raison: 'plusieurs idées' });
  });
  it('carte découpée et doublon d\'une autre : un seul des deux, jamais des morceaux orphelins', () => {
    const l = [carte({ id: 'a', recto: 'a', notions: ['n1'], etoiles: 1, etat: 'en-relecture' }), carte({ id: 'b', recto: 'b', etat: 'en-relecture' })];
    const r = appliquerAvis(l, [], [avis('a', { avis: 'a-decouper', doublonDe: 'b', morceaux: [{ recto: 'Un ?', verso: '1' }, { recto: 'Deux ?', verso: '2' }] }), avis('b')], 1, () => 'n');
    expect(r.map((c) => [c.id, c.etat])).toEqual([['a', 'archivee'], ['b', 'active']]);
    expect(r[1]).toMatchObject({ notions: ['n1'], etoiles: 1 });
  });
  it('encore trop longue après la relecture : « à vérifier : réponse longue », jamais douteuse ni supprimée', () => {
    for (const a of [avis('a'), avis('a', { avis: 'a-corriger', recto: 'Question ?', verso: `${long} encore` })]) {
      expect(appliquerAvis([carte({ etat: 'en-relecture', verso: long })], [], [a], 1)[0]).toMatchObject({ etat: 'active', signe: 'a-verifier', raison: 'réponse longue' });
    }
    expect(appliquerAvis([carte({ etat: 'en-relecture', verso: long, niveauModele: 2 })], [], [avis('a')], 1)[0]!.raison).toBe('écrite par un modèle moins puissant ; réponse longue');
    expect(appliquerAvis([carte({ etat: 'en-relecture', verso: long })], [], [avis('a', { avis: 'douteuse', raison: 'ambiguë' })], 1)[0]).toMatchObject({ signe: 'douteuse', raison: 'ambiguë' });
  });
  it('réponse de Gemini : morceaux vérifiés ; un seul valable devient une correction, aucun ne change rien', () => {
    const lire = (o: object) => verifierAvis({ cartes: [{ id: 'c1', detail: 2, ...o }] }, ['c1'])![0]!;
    expect(lire({ avis: 'a-decouper', morceaux: [{ recto: 'A ?', verso: '1' }, { recto: '', verso: '2' }, 'x', { recto: 'B ?', verso: '3' }] })).toMatchObject({ avis: 'a-decouper', morceaux: [{ recto: 'A ?', verso: '1' }, { recto: 'B ?', verso: '3' }] });
    expect(lire({ avis: 'a-decouper', morceaux: [{ recto: 'A ?', verso: '1' }] })).toMatchObject({ avis: 'a-corriger', recto: 'A ?', verso: '1' });
    expect(lire({ avis: 'a-decouper' })).toMatchObject({ avis: 'bonne' });
  });
});
it('consignes : réponse au strict nécessaire avec un bon et un mauvais exemple, question qui demande tout', () => {
  for (const t of [consigneCartes('cours', 9), CONSIGNE_RELECTURE]) {
    expect(t).toMatch(/strict nécessaire/);
    expect(t).toMatch(/Mauvais : «[^»]{80,}»[^«]*Bon : « La myosine\. »/);
    expect(t).toMatch(/durée respective/);
    expect(t).not.toMatch(/deux termes d'une comparaison|étapes d'un même mécanisme|complète-la avec/); // regroupements trop larges
  }
  expect(CONSIGNE_RELECTURE).toMatch(/garde les deux cartes/);
});
// Décisions de l'utilisateur du 23/12/2026.
it('consigne : une carte vaut la peine d\'être révisée et peut servir à un QCM ; ni une carte par phrase, ni un détail secondaire', () => {
  const t = consigneCartes('cours', 9);
  expect(t).toMatch(/vaut la peine d'être révisé plusieurs fois et peut servir à répondre à un QCM du concours/);
  expect(t).toMatch(/Pas une carte par phrase[^\n]*détail secondaire[^\n]*déjà compris dans une autre carte/);
  expect(t).not.toMatch(/toutes les notions utiles|détails compris|N'en laisse aucune/);
});
it('consigne : deux ou trois faits très liés sur une carte, si une seule question les demande tous et si la réponse reste courte', () => {
  const t = consigneCartes('cours', 9);
  expect(t).toMatch(/Deux ou trois faits très liés tiennent sur UNE seule carte, si une seule question les demande tous et si la réponse reste courte/);
  expect(t).toMatch(/idées sans lien direct = des cartes séparées/);
  expect(t).not.toMatch(/Plusieurs idées = plusieurs cartes|a sa propre carte/); // découpage trop fin : 307 cartes pour 37 pages
});
it('consigne : chaque notion à étoiles reste couverte ; l\'essentiel, ce sont les étoiles et la charpente du chapitre, rien d\'autre', () => {
  const t = consigneCartes('cours', 9);
  expect(t).toMatch(/CHAQUE marque est couverte par une carte, sans aucune exception/);
  expect(t).toMatch(/plusieurs marques que si[^\n]*deux ou trois faits très liés demandés par la même question[^\n]*tous leurs numéros/);
  expect(t).toMatch(/- 1, l'essentiel : la charpente du chapitre et rien d'autre/);
  expect(t).toMatch(/carte à étoiles est toujours montrée avec l'essentiel[^\n]*donne-lui son vrai niveau/);
});
it('relecture : réunir les cartes trop découpées, retirer les redondantes et les détails secondaires', () => {
  expect(CONSIGNE_RELECTURE).toMatch(/Cartes trop découpées : réunis deux ou trois cartes/);
  expect(CONSIGNE_RELECTURE).toMatch(/une seule question les demande tous et si la réponse reste courte/);
  expect(CONSIGNE_RELECTURE).toMatch(/avis « inutile »[^\n]*détail secondaire qu'aucun QCM du concours ne demanderait/);
  expect(CONSIGNE_RELECTURE).toMatch(/carte étoilée n'est jamais inutile/);
  expect(CONSIGNE_RELECTURE).not.toMatch(/sans en faire une carte à plusieurs idées|ne porte que sur une idée|un détail du cours n'est pas inutile/); // empêchaient de réunir et de retirer
});
it('nombre de cartes : signalé à la relecture seulement s\'il dépasse nettement l\'ordre de grandeur ; c\'est elle qui décide', () => {
  const n = (tout: number) => ({ essentiel: 117, intermediaire: 241, tout });
  expect([0, 100, 185, 222].map((x) => signalNombre(37, n(x)))).toEqual([null, null, null, null]);
  expect(signalNombre(0, n(5))).toBeNull();
  expect(signalNombre(37, n(307))).toMatch(/^Nombre de cartes : ces 37 pages en ont 307 \(117 en essentiel, 241 en intermédiaire\), pour un ordre de grandeur d'environ 185 \(74 et 111 à 130\)\./);
  expect(signalNombre(37, n(307))).toMatch(/C'est toi qui décides[^\n]*jamais une notion à étoiles/);
});
it('une relecture pour 100 cartes au plus', () => {
  expect([0, 1, 65, 100, 101, 200, 250].map(nbRelectures)).toEqual([1, 1, 1, 1, 2, 2, 3]);
});

// Décision de l'utilisateur du 23/12/2026 (307 cartes pour 37 pages) : elle remplace « aucun nombre dans la consigne ».
it('consigne de génération : niveaux définis, et un ordre de grandeur selon le nombre de pages, ni limite ni objectif', () => {
  expect([1, 9, 37].map(ordreDeGrandeur)).toEqual([
    { essentiel: 2, intermediaire: [3, 4], tout: 5 }, { essentiel: 18, intermediaire: [27, 32], tout: 45 }, { essentiel: 74, intermediaire: [111, 130], tout: 185 },
  ]);
  for (const p of ['cours', 'methode', 'anatomie'] as const) {
    const t = consigneCartes(p, 9);
    expect(t).toMatch(/- 1, l'essentiel[\s\S]*- 2, intermédiaire[\s\S]*- 3, détail/);
    expect(t).toMatch(/pour ces 9 pages[^.]*: environ 18 cartes en essentiel[^.]*, 27 à 32 en intermédiaire \(essentiel compris\), 45 en tout\./);
    expect(t).toMatch(/ni une limite ni un objectif : moins si les pages sont pauvres, plus si elles ont beaucoup d'étoiles/);
    expect(consigneCartes(p, 1)).toContain('pour cette page');
    expect(consigneCartes(p, null)).not.toMatch(/Ordre de grandeur|\d+ cartes/); // notions oubliées : une carte pour chacune, rien d'autre
  }
});

it('textes affichés : appels, reprise, formules', () => {
  expect(texteAppels({ 1: 3, 2: 0, 3: 1 })).toBe('4 appels à Gemini (3 du modèle principal, 1 du modèle rapide)');
  const nom = (id: string): string => ({ h: 'Gemini Helium', y: 'Gemini 4 Hydrogen' })[id] ?? id;
  expect(texteAppelsBilan({ appels: { 1: 6, 2: 0, 3: 0 }, modeles: { h: { reussis: 3, rates: 2 }, y: { reussis: 1, rates: 0 } } }, nom)).toBe('4 appels à Gemini réussis (3 Gemini Helium, 1 Gemini 4 Hydrogen) et 2 ratés (2 Gemini Helium)');
  expect(texteAppelsBilan({ appels: { 1: 1, 2: 0, 3: 0 }, modeles: { h: { reussis: 1, rates: 0 } } }, nom)).toBe('1 appel à Gemini réussi (1 Gemini Helium), aucun raté');
  expect(texteAppelsBilan({ appels: { 1: 19, 2: 0, 3: 0 } }, nom)).toBe('19 appels à Gemini (19 du modèle principal)'); // bilan enregistré avant cette version
  expect(texteAppelsBilan({ appels: { 1: 9, 2: 0, 3: 0 }, modeles: { h: { reussis: 2, rates: 0 } } }, nom)).toBe('2 appels à Gemini réussis (2 Gemini Helium), aucun raté, et 7 appels d\'avant la mise à jour'); // génération commencée avant
  expect(texteReprise(Date.parse('2027-01-13T08:00:00Z'), Date.parse('2027-01-12T20:00:00Z'))).toBe('demain vers 9 h');
  expect(texteReprise(Date.parse('2027-01-13T08:00:00Z'), Date.parse('2027-01-13T06:00:00Z'))).toBe('aujourd\'hui vers 9 h');
  expect(morceauxLatex('vaut $a^2$ ici')).toEqual([{ formule: false, t: 'vaut ' }, { formule: true, t: 'a^2' }, { formule: false, t: ' ici' }]);
});
// Demande de l'utilisateur du 23/12/2026 : une carte de formule sur 17 contenait la démonstration.
it('paquet « formules » : la formule finale, ses conditions et ses symboles, jamais les étapes de la démonstration ; dit aussi à la relecture', () => {
  const t = consigneCartes('methode', 9);
  expect(t).toMatch(/verso = la formule finale en LaTeX[^\n]*conditions d'application et le sens des symboles/);
  for (const x of [t, CONSIGNE_RELECTURE]) expect(x).toMatch(/formule finale, ses conditions d'application et le sens de ses symboles, JAMAIS les étapes de sa démonstration/);
  expect(consigneCartes('cours', 9)).not.toMatch(/démonstration/);
  expect(ordreDeGrandeur(37)).toEqual({ essentiel: 74, intermediaire: [111, 130], tout: 185 }); // réglage validé : inchangé
});
