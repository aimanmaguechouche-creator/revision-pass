// Règles des flashcards (sections 9.1, 9.2 et 13.2) : niveaux de détail, profils, pages nouvelles, contrôles par le code. Textes fictifs.
import { describe, expect, it } from 'vitest';
import type { Chapitre, FichierSuivi } from '../src/domain/chapitres';
import {
  appliquerAvis, controler, couperLot, detailAffiche, estVisible, generationVide, lireReglagesFlashcards, lotsAFaire, morceauxLatex, pageDeLaSource, paquetsDe, profilDe, texteAppels, texteReprise, trierCartes,
  verifierAvis, verifierCartes, type Carte, type Contexte,
} from '../src/domain/flashcards';
import { consigneCartes } from '../src/domain/consignes';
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
  it('20 pages : deux lots égaux ; 15 pages : un seul', () => {
    expect(lotsAFaire(c([1, 2, 21]), [f(21)], null).map((l) => l.pages.length)).toEqual([10, 10]);
    expect(lotsAFaire(c([1, 2, 16]), [f(16)], null).map((l) => l.pages.length)).toEqual([15]);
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
  it('page corrigée d\'après l\'extrait ; extrait introuvable ou réponse trop longue : douteuse', () => {
    expect(controler(r({ page: 2, extrait: 'second contenu different' }), [], x()).nouvelles[0]).toMatchObject({ source: { page: 3 }, signe: null });
    expect(controler(r({ extrait: 'rien de tout cela' }), [], x()).nouvelles[0]!.signe).toBe('douteuse');
    expect(controler(r({ verso: 'mot '.repeat(200) }), [], x()).nouvelles[0]!.signe).toBe('douteuse');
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
it('consigne de génération : niveaux définis, aucun nombre de cartes visé', () => {
  for (const p of ['cours', 'methode', 'anatomie'] as const) {
    const t = consigneCartes(p);
    expect(t).toMatch(/- 1, l'essentiel[\s\S]*- 2, intermédiaire[\s\S]*- 3, détail/);
    expect(t).toContain('aucun nombre de cartes à atteindre ni à ne pas dépasser');
    expect(t).not.toMatch(/\d+ (à \d+ )?cartes/);
  }
});

it('textes affichés : appels, reprise, formules', () => {
  expect(texteAppels({ 1: 3, 2: 0, 3: 1 })).toBe('4 appels à Gemini (3 du modèle principal, 1 du modèle rapide)');
  expect(texteReprise(Date.parse('2027-01-13T08:00:00Z'), Date.parse('2027-01-12T20:00:00Z'))).toBe('demain vers 9 h');
  expect(texteReprise(Date.parse('2027-01-13T08:00:00Z'), Date.parse('2027-01-13T06:00:00Z'))).toBe('aujourd\'hui vers 9 h');
  expect(morceauxLatex('vaut $a^2$ ici')).toEqual([{ formule: false, t: 'vaut ' }, { formule: true, t: 'a^2' }, { formule: false, t: ' ici' }]);
});
