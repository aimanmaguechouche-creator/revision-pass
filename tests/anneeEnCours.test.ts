// « La fiche de cette année fait foi, dans toutes les matières » (24/12/2026) : une fiche 2026-2027 devient la fiche principale toute seule, partie
// par partie, sans endormir ni déplacer une seule carte ; un numéro décalé est retrouvé par son titre ; j'y reviens seulement dans les réglages.
import { describe, expect, it } from 'vitest';
import { aChoisir, chapitreNumero, construireChapitres, construireCours, endormi, ficheDe, fichePrincipale, nomDuChapitre, sommaire, toutesLesFiches, trouverChapitre, type Chapitre, type FichierSuivi } from '../src/domain/chapitres';
import { chapitresDe, fichiersDuChapitre, fondsDeMatiere, libelleEdition, ouvertureDirecte, premierePage, videosDeMatiere } from '../src/domain/cours';
import { generationVide, lotsAFaire, type Carte } from '../src/domain/flashcards';
import { MATIERES, type IdMatiere } from '../src/domain/matieres';
import { avecLien, cartesVues, lienPour, lireLiens, numeroMontre, pourLaBase, sansNumeros, type Lien } from '../src/domain/memeCours';
import { choixPour, enSommeil, lireChoix, lireNumero, ressemblance, type ChoixVersion, type Occupation } from '../src/domain/versions';
import { carteDe } from './aides/cartes';
import { fiche, suite } from './aides/suivis';

const TOUTES = MATIERES.map((m) => m.id);
const AUTRES = TOUTES.filter((m) => m !== 'biostat');
const choix = (version: string, numero: number, membres: number[], refus: string[] = [], m: IdMatiere = 'biostat'): ChoixVersion => ({ m, version, numero, membres, refus });
const occ = (numero: number, fichiers: string[], m: IdMatiere = 'biostat'): Occupation => ({ m, numero, fichiers });
const parties = (c: Chapitre) => c.parties.map((p) => [p.n, p.fichier]);
const p1 = fiche('p1', 'precedente', 3, 'Lois fictives', { partie: 'Partie 1' }), p2 = fiche('p2', 'precedente', 3, 'Lois fictives', { partie: 'Partie 2' });
const a1 = fiche('a1', 'ancienne', 3, 'Loi fictive', { partie: 'Partie 1' }), a2 = fiche('a2', 'ancienne', 3, 'Loi fictive', { partie: 'Partie 2' }), a3 = fiche('a3', 'ancienne', 3, 'Loi fictive', { partie: 'Partie 3' });
const c1 = fiche('c1', 'courante', 3, 'Lois fictives', { partie: 'Partie 1' }), c2 = fiche('c2', 'courante', 3, 'Lois fictives', { partie: 'Partie 2' });
const vieilles = [p1, p2, a1, a2, a3];
const COCHES: [string, ChoixVersion[], number][] = [['2025-2026 cochée', [choix('2025-2026', 3, [3, 202403])], 3], ['2024-2025 cochée', [choix('2024-2025', 202403, [3, 202403])], 202403], ['rien de coché', [], 3]];

describe('1. biostatistique : 2026-2027 devient la fiche principale toute seule', () => {
  it.each(COCHES)('%s : sans question, les anciennes années ne sont plus dans l\'onglet Cours', (_, x, numero) => {
    const l = construireChapitres([...vieilles, c1], x);
    expect(l).toHaveLength(1);
    const c = l[0]!;
    expect(c).toMatchObject({ numero, version: '2026-2027', titre: 'Lois fictives', document: { fichier: 'c1' }, choix: { principale: '2026-2027', remplace: numero === 3 ? '2025-2026' : '2024-2025', absente: null } });
    expect(fichePrincipale(c)).toBe('2026-2027');
    expect([libelleEdition(c), nomDuChapitre(l, 'biostat', numero)]).toEqual(['édition 2026-2027', '3. Lois fictives']); // jamais « (2024-2025) »
    expect([3, 202403].map((n) => aChoisir(l, 'biostat', n))).toEqual([false, false]);
    expect(premierePage(c)).not.toHaveProperty('version');
    expect([3, 202403].map((n) => trouverChapitre(l, 'biostat', n))).toEqual([c, c]); // les anciennes adresses y mènent
  });
  it('2026-2027 et 2025-2026 seules, ou un titre arrivé avec l\'autre année : pareil', () => {
    expect(construireChapitres([p1, c1])[0]).toMatchObject({ numero: 3, version: '2026-2027', choix: { principale: '2026-2027', remplace: '2025-2026' } });
    expect(construireChapitres([a1, c1])[0]).toMatchObject({ numero: 202403, titre: 'Lois fictives', choix: { principale: '2026-2027', remplace: '2024-2025' } });
    expect(construireChapitres([c1])[0]!.choix).toBeUndefined(); // seule : rien à remplacer
  });
  it('sans fiche 2026-2027 : rien ne change, c\'est toujours moi qui coche', () => {
    expect(construireChapitres(vieilles)[0]!.choix).toMatchObject({ principale: null, choisie: null });
    expect(aChoisir(construireChapitres(vieilles), 'biostat', 3)).toBe(true);
    for (const [, x, numero] of COCHES.slice(0, 2)) expect(construireChapitres(vieilles, x)[0]).toMatchObject({ numero, choix: { principale: x[0]!.version, remplace: null } });
  });
  it('même numéro mais un autre titre : jamais à la place de ma fiche', () => {
    const autre = fiche('x', 'courante', 3, 'Tableaux fictifs');
    for (const [, x] of COCHES) {
      const l = construireChapitres([...vieilles, autre], x);
      expect(l).toHaveLength(2);
      expect(l.map((c) => [c.titre, c.document.edition])).toContainEqual(['Tableaux fictifs', '2026-2027']);
      expect(l.find((c) => c.titre !== 'Tableaux fictifs')).toMatchObject(construireChapitres(vieilles, x)[0]!.parties.length ? { parties: construireChapitres(vieilles, x)[0]!.parties, numero: construireChapitres(vieilles, x)[0]!.numero } : {});
    }
  });
});

describe('2. partie par partie', () => {
  it.each([...COCHES.slice(0, 2), ['rien de coché, cartes de 2024-2025 seulement', [], 202403]] as [string, ChoixVersion[], number][])('%s : la partie 1 arrivée remplace la partie 1, les autres restent celles de mon ancienne fiche principale', (nom, x, numero) => {
    const o = nom.startsWith('rien') ? [occ(202403, ['a1'])] : [];
    const avant = numero === 3 ? [[2, 'p2']] : [[2, 'a2'], [3, 'a3']];
    const c = construireChapitres([...vieilles, c1], x, o)[0]!;
    expect(c.numero).toBe(numero);
    expect(parties(c)).toEqual([[1, 'c1'], ...avant]);
    expect(c.aVerifier).toEqual([]);
    expect(parties(construireChapitres([...vieilles, c1, c2], x, o)[0]!)).toEqual([[1, 'c1'], [2, 'c2'], ...avant.slice(1)]);
    expect(fichiersDuChapitre(c, [...vieilles, c1]).map((f) => f.id)).toEqual(['c1', ...avant.map((y) => y[1])]);
  });
  it('les autres matières : comme avant, et l\'année des parties qui restent est écrite', () => {
    for (const matiere of AUTRES) {
      const c = construireChapitres([p1, p2, c1].map((f) => ({ ...f, matiere })))[0]!;
      expect([sommaire(c), c.aVerifier], matiere).toEqual(['Partie 1 : p. 2-4 · Partie 2 : p. 2-4 (2025-2026)', []]);
      expect(libelleEdition(c), matiere).toBeNull();
    }
  });

  // Découpages différents : aucune page ne disparaît, et le site le dit.
  const avertie = (c: Chapitre): boolean => c.aVerifier.some((x) => /pas découpée/.test(x));
  it('2026-2027 en un seul fichier sans numéro de partie, l\'ancienne en 3 parties : les pages des parties 2 et 3 restent', () => {
    const c = construireChapitres([p1, p2, fiche('c', 'courante', 3, 'Lois fictives', { pages: suite('neuf', 1, 9) })])[0]!;
    expect([parties(c), avertie(c), c.decoupage]).toEqual([[[1, 'c'], [2, 'p2']], true, 1]);
  });
  it('l\'ancienne en un seul fichier, la partie 1 de 2026-2027 n\'en couvre que le début : la suite de l\'ancienne reste', () => {
    const vieux = fiche('p', 'precedente', 3, 'Lois fictives', { pages: suite('v', 1, 12) });
    const debut = fiche('c', 'courante', 3, 'Lois fictives', { partie: 'Partie 1', pages: suite('v', 1, 5) });
    const c = construireChapitres([vieux, debut])[0]!;
    expect(sommaire(c)).toBe('Partie 1a : p. 2-6 · Partie 1b : p. 7-13 (2025-2026)');
    expect(avertie(c)).toBe(true);
    // Deux pages réécrites entre-temps : l'endroit est retrouvé par les pages d'avant et d'après, rien ne manque.
    expect(sommaire(construireChapitres([vieux, fiche('c', 'courante', 3, 'Lois fictives', { partie: 'Partie 1', pages: ['v1', 'neuve', 'v3', 'v4', 'v5'] })])[0]!)).toBe('Partie 1a : p. 2-6 · Partie 1b : p. 7-13 (2025-2026)');
    // La partie 2 arrive à son tour, puis la dernière : plus rien de l'ancienne quand 2026-2027 est complète.
    const deux = [vieux, debut, fiche('d', 'courante', 3, 'Lois fictives', { partie: 'Partie 2', pages: suite('v', 6, 9) })];
    expect(sommaire(construireChapitres(deux)[0]!)).toBe('Partie 1 : p. 2-6 · Partie 2a : p. 2-5 · Partie 2b : p. 11-13 (2025-2026)');
    const fin = construireChapitres([...deux, fiche('e', 'courante', 3, 'Lois fictives', { partie: 'Partie 3/3', pages: suite('v', 10, 12) })])[0]!;
    expect([sommaire(fin), fin.aVerifier]).toEqual(['Partie 1 : p. 2-6 · Partie 2 : p. 2-5 · Partie 3 : p. 2-4', []]);
  });
  it('pages scannées (rien à comparer) : la partie 1, plus courte, garde la suite de l\'ancienne', () => {
    const sansTexte = (f: FichierSuivi): FichierSuivi => ({ ...f, pages: f.pages!.map((p, i) => (i ? { ...p, type: 'scannee' as const, sig: null, empreinte: null } : p)) });
    const c = construireChapitres([sansTexte(fiche('p', 'precedente', 3, 'Lois fictives', { pages: suite('v', 1, 8) })), sansTexte(fiche('c', 'courante', 3, 'Lois fictives', { partie: 'Partie 1', pages: suite('v', 1, 3) }))])[0]!;
    expect([sommaire(c), avertie(c)]).toEqual(['Partie 1a : p. 2-4 · Partie 1b : p. 5-9 (2025-2026)', true]);
  });
  it('la partie 1 de 2026-2027 contient déjà la partie 2 de l\'ancienne, ou le nombre de parties n\'est pas le même : rien n\'est retiré, le site le dit', () => {
    const [v1, v2] = [fiche('v1', 'precedente', 3, 'Lois fictives', { partie: 'Partie 1', pages: suite('v', 1, 4) }), fiche('v2', 'precedente', 3, 'Lois fictives', { partie: 'Partie 2', pages: suite('v', 5, 8) })];
    const large = construireChapitres([v1, v2, fiche('c', 'courante', 3, 'Lois fictives', { partie: 'Partie 1', pages: suite('v', 1, 8) })])[0]!;
    expect([parties(large), avertie(large)]).toEqual([[[1, 'c'], [2, 'v2']], true]);
    const quatre = construireChapitres([v1, v2, fiche('c', 'courante', 3, 'Lois fictives', { partie: 'Partie 1/4', pages: suite('v', 1, 4) })])[0]!;
    expect([parties(quatre), avertie(quatre)]).toEqual([[[1, 'c'], [2, 'v2']], true]);
  });
  it('« C\'est la seule partie (ou la dernière) » règle l\'avertissement : 2026-2027 est complète, plus rien de l\'ancienne', () => {
    const c = construireChapitres([p1, p2, { ...fiche('c', 'courante', 3, 'Lois fictives', { pages: suite('neuf', 1, 9) }), dernierePartie: 1 }])[0]!;
    expect([parties(c), c.aVerifier, c.incomplete, c.decoupage]).toEqual([[[1, 'c']], [], false, undefined]);
  });
  it('une partie réécrite, de la même longueur ou plus longue, remplace simplement l\'ancienne', () => {
    for (const n of [3, 4, 6]) expect(construireChapitres([p1, p2, fiche('c', 'courante', 3, 'Lois fictives', { partie: 'Partie 1', pages: suite('neuf', 1, n) })])[0]!.aVerifier, String(n)).toEqual([]);
  });
});

describe('3. mes cartes : une arrivée ne change ni leur numéro, ni leur sommeil', () => {
  const NUMEROS = [3, 202403, 5, 202405, 4];
  const dorment = (l: FichierSuivi[], x: ChoixVersion[], o: Occupation[] = []) => { const { chapitres, liens } = construireCours(l, x, o); return NUMEROS.map((n) => endormi(chapitres, x, 'biostat', numeroMontre(liens, 'biostat', n))); };
  it.each(COCHES)('%s : les cartes actives le restent, celles en sommeil aussi, sous le même numéro', (_, x, numero) => {
    const o = [occ(3, ['p1']), occ(202403, ['a1'])];
    expect(dorment([...vieilles, c1], x, o)).toEqual(dorment(vieilles, x, o));
    expect(construireChapitres([...vieilles, c1], x, o)[0]!.numero).toBe(numero);
    expect(construireCours([...vieilles, c1], x, o).liens).toEqual([]);
  });
  it('2024-2025 et 2026-2027 seulement : mes cartes de 2024-2025 continuent ; les cartes de 2026-2027 sont montrées avec elles', () => {
    const x = [choix('2024-2025', 202403, [202403])];
    const { chapitres, liens } = construireCours([a1, a2, c1], x, [occ(202403, ['a1']), occ(3, ['c1'])]);
    expect(chapitres.map((c) => [c.numero, parties(c)])).toEqual([[202403, [[1, 'c1'], [2, 'a2']]]]);
    expect(liens).toEqual([{ m: 'biostat', n: 3, neufs: 3, avant: 202403, montre: 202403 }]);
    expect([3, 202403].map((n) => numeroMontre(liens, 'biostat', n))).toEqual([202403, 202403]);
  });
  it('2025-2026 arrive après 2026-2027 : les cartes de 2026-2027, rangées sous le numéro simple, restent montrées avec celles de 2024-2025', () => {
    const x = [choix('2024-2025', 202403, [202403])];
    const o = [occ(202403, ['a1']), occ(3, ['c1'])];
    for (const l of [[a1, c1], [a1, c1, p1, p2]]) {
      const { chapitres, liens } = construireCours(l, x, o);
      expect(chapitres).toHaveLength(1);
      expect([3, 202403].map((n) => numeroMontre(liens, 'biostat', n))).toEqual([202403, 202403]);
      expect(endormi(chapitres, x, 'biostat', 202403)).toBe(false);
    }
    // Des cartes de 2025-2026 sous ce numéro, en sommeil par mon choix : elles y restent.
    expect(construireCours([a1, c1, p1], [choix('2024-2025', 202403, [3, 202403])], [occ(202403, ['a1']), occ(3, ['p1'])]).liens).toEqual([]);
  });
  it('rien de coché, cartes de 2024-2025 : elle complète toujours 2026-2027, même quand celle-ci a aussi des cartes et que 2025-2026 arrive', () => {
    const o = [occ(202403, ['a1', 'a2']), occ(3, ['c1'])];
    for (const l of [[a1, a2, c1], [a1, a2, c1, p1, p2]]) {
      const { chapitres, liens } = construireCours(l, [], o);
      expect(chapitres.map((c) => [c.numero, parties(c), c.choix!.remplace])).toEqual([[202403, [[1, 'c1'], [2, 'a2']], '2024-2025']]);
      expect(numeroMontre(liens, 'biostat', 3)).toBe(202403);
    }
    // Un fichier 2026-2027 sorti du rangement reste un fichier de 2026-2027 : ses cartes ne sont pas prises pour celles de 2025-2026.
    const sorti: FichierSuivi = { ...c2, statut: 'a-confirmer' };
    expect(construireCours([a1, a2, c1, sorti, p1, p2], [], [occ(202403, ['a1', 'a2']), occ(3, ['c1', 'c2'])]).chapitres[0]!.numero).toBe(202403);
    expect(construireCours([a1, a2, c1, sorti, p1, p2], [choix('2024-2025', 202403, [202403])], [occ(202403, ['a1', 'a2']), occ(3, ['c1', 'c2'])]).liens).toEqual([{ m: 'biostat', n: 3, neufs: 3, avant: 202403, montre: 202403 }]);
    expect(construireCours([a1, a2, c1, p1, p2], [], [occ(202403, ['a1', 'a2']), occ(3, ['c1', 'p2'])]).chapitres[0]!.numero).toBe(3); // des cartes des deux années : la plus récente, comme avant
  });
  it('cartes de 2024-2025 et de 2025-2026, rien de coché : aucune ne s\'endort', () => {
    expect(dorment([...vieilles, c1], [], [occ(3, ['p1']), occ(202403, ['a1'])])).toEqual(NUMEROS.map(() => false));
  });
  it('une fiche 2026-2027 qui ressemble aux deux années ne les réunit pas : sinon mon choix endormirait des cartes', () => {
    const [p, a, c] = [fiche('p', 'precedente', 3, 'Tests avancés'), fiche('a', 'ancienne', 3, 'Tests fictifs'), fiche('c', 'courante', 3, 'Tests')];
    const x = [choix('2024-2025', 202403, [202403])];
    expect(dorment([p, a, c], x)).toEqual(dorment([p, a], x));
    expect(dorment([p, a, c], x)).toEqual(NUMEROS.map(() => false));
  });
  it('les pages identiques d\'une année à l\'autre ne sont pas redemandées à Gemini', () => {
    const [p, c] = [fiche('p', 'precedente', 3, 'Lois fictives', { partie: 'Partie 1', pages: suite('v', 1, 4) }), fiche('c', 'courante', 3, 'Lois fictives', { partie: 'Partie 1', pages: ['v1', 'v2', 'neuve', 'v4'] })];
    const g = { ...generationVide('biostat', 3), faites: [2, 3, 4, 5].map((page) => ({ partie: 1, fichier: 'p', md5: 'md5-p', page, sig: p.pages![page - 1]!.sig ?? null })) };
    expect(lotsAFaire(construireChapitres([p, c])[0]!, [p, c], g).map((l) => [l.fichier, l.pages])).toEqual([['c', [4]]]);
  });
});

describe('4. numéro différent d\'une année à l\'autre', () => {
  const de = (m: IdMatiere, ...l: FichierSuivi[]): FichierSuivi[] => l.map((f) => ({ ...f, matiere: m }));
  const p5 = fiche('p5', 'precedente', 5, 'Membranes fictives'), c4 = fiche('c4', 'courante', 4, 'La membrane fictive');
  const p4 = fiche('p4', 'precedente', 4, 'Noyau inventé'), c5 = fiche('c5', 'courante', 5, 'Enzymes imaginaires');
  it('titre identique, une seule fois dans chaque année : un seul chapitre, au numéro de cette année ; les cartes gardent le leur', () => {
    for (const m of TOUTES) {
      const { chapitres: l, liens } = construireCours(de(m, p5, c4), [], [occ(5, ['p5'], m)]);
      expect(l.map((c) => [c.numero, ficheDe(c), c.titre, c.document.fichier]), m).toEqual([[5, 4, 'La membrane fictive', 'c4']]);
      expect(l[0]!.choix, m).toMatchObject({ principale: '2026-2027', remplace: '2025-2026' });
      expect(nomDuChapitre(l, m, 5), m).toBe('4. La membrane fictive');
      expect(liens, m).toEqual([{ m, n: 5, neufs: 4, avant: 5, montre: 5 }]);
      expect(trouverChapitre(l, m, 5), m).toBe(l[0]);
    }
  });
  it('les autres cours des deux numéros ne sont pas touchés : même numéro mais autre titre, deux chapitres', () => {
    for (const m of TOUTES) {
      const { chapitres: l, liens } = construireCours(de(m, p4, p5, c4, c5), [], [occ(4, ['p4'], m), occ(5, ['p5'], m)]);
      expect(l.map((c) => [ficheDe(c), c.titre, c.document.edition, c.numero]), m).toEqual([[4, 'Noyau inventé', '2025-2026', 4], [4, 'La membrane fictive', '2026-2027', 5], [5, 'Enzymes imaginaires', '2026-2027', 202605]]);
      expect(l.map((c) => nomDuChapitre(l, m, c.numero)), m).toEqual(['4. Noyau inventé (2025-2026)', '4. La membrane fictive (2026-2027)', '5. Enzymes imaginaires']); // l'année seulement quand deux chapitres ont le même numéro
      expect(liens, m).toEqual([{ m, n: 5, neufs: 202604, avant: 5, montre: 5 }]);
      expect(l.every((c) => !c.jumeau), m).toBe(true); // rien à demander : chaque cours est reconnu
    }
  });
  it('toute l\'année décalée d\'un cran, et deux cours échangés : chaque titre garde ses cartes', () => {
    const T = ['Un fictif', 'Deux inventé', 'Trois imaginaire', 'Quatre simulé'];
    const vieux = T.map((t, i) => fiche(`p${i + 1}`, 'precedente', i + 1, t, { matiere: 'bca' }));
    const o = T.map((_, i) => occ(i + 1, [`p${i + 1}`], 'bca'));
    for (const ordre of [[4, 1, 2, 3], [2, 1, 4, 3], [4, 3, 2, 1], [1, 2, 3, 4]]) {
      const neuf = ordre.map((k, i) => fiche(`c${k}`, 'courante', i + 1, T[k - 1]!, { matiere: 'bca' }));
      const { chapitres: l, liens } = construireCours([...vieux, ...neuf], [], o);
      expect(l.map((c) => [ficheDe(c), c.numero, c.titre]), ordre.join()).toEqual(ordre.map((k, i) => [i + 1, k, T[k - 1]]));
      expect(l.map((c) => nomDuChapitre(l, 'bca', c.numero))).toEqual(ordre.map((k, i) => `${i + 1}. ${T[k - 1]}`));
      expect(new Set([...liens.map((x) => x.neufs), ...o.map((x) => x.numero)]).size).toBe(liens.length + 4); // aucun numéro partagé par deux cours
    }
  });
  it('titre présent deux fois dans une année : aucune paire, rien n\'est mélangé', () => {
    expect(construireChapitres(de('bca', p5, c4, fiche('c6', 'courante', 6, 'Membrane fictive'))).map((c) => c.numero)).toEqual([4, 5, 6]);
    expect(construireChapitres(de('bca', p5, c4, fiche('p6', 'precedente', 6, 'Membrane fictive'))).map((c) => c.numero)).toEqual([4, 5, 6]);
  });
  it('identique à un autre numéro et seulement proche au même numéro : l\'identique l\'emporte, sauf si des cartes les tiennent déjà ensemble', () => {
    const l = de('bca', fiche('p3', 'precedente', 3, 'Tests'), fiche('p7', 'precedente', 7, 'Tests avancés'), fiche('c7', 'courante', 7, 'Tests'));
    expect(construireChapitres(l).map((c) => [c.numero, c.titre, ficheDe(c)])).toEqual([[7, 'Tests avancés', 7], [3, 'Tests', 7]]);
    expect(construireChapitres(l, [], [occ(7, ['p7', 'c7'], 'bca')]).map((c) => c.numero)).toEqual([3, 7]);
  });
  it('titre seulement proche : rien n\'est mélangé, le site propose « C\'est le même cours » sur les deux', () => {
    const proche = fiche('c4', 'courante', 4, 'Les membranes inventées');
    for (const m of TOUTES) {
      const fiches = de(m, p5, proche);
      const { chapitres: l, liens } = construireCours(fiches, [], [occ(5, ['p5'], m), occ(4, ['c4'], m)]);
      expect([l.map((c) => [c.numero, c.proche?.numero]), liens], m).toEqual([[[4, 5], [5, 4]], []]);
      const x = lienPour(l[0]!, l[0]!.proche!)!;
      expect(x, m).toEqual({ m, n: 5, neufs: 4, avant: 5 });
      expect(lienPour(l[1]!, l[1]!.proche!), m).toEqual(x); // depuis l'une ou l'autre page
      const reuni = construireCours(fiches, [], [occ(5, ['p5'], m), occ(4, ['c4'], m)], lireLiens([x]));
      expect(reuni.chapitres.map((c) => [c.numero, ficheDe(c), c.titre, c.memeCours?.numeros]), m).toEqual([[5, 4, 'Les membranes inventées', [4, 5]]]);
      expect([4, 5].map((n) => numeroMontre(reuni.liens, m, n)), m).toEqual([5, 5]);
      expect(construireCours(fiches, [], [occ(5, ['p5'], m), occ(4, ['c4'], m)], sansNumeros([x], m, reuni.chapitres[0]!.memeCours!.numeros)).chapitres, m).toEqual(l); // annulé : exactement comme avant
    }
  });
  it('ce qui est proche : la moitié des mots, à une lettre près, et les mêmes numéros', () => {
    for (const [a, b] of [['Membranes fictives', 'Les membranes inventées'], ['Comunication fictive', 'Communication fictive avancée']] as const) expect(ressemblance(a, b), `${a} / ${b}`).toBeGreaterThanOrEqual(0.5);
    for (const [a, b] of [['Membranes fictives', 'Noyau inventé'], ['Notions 1', 'Notions 2'], ['Tests fictifs', 'Tests non fictifs'], ['', '']] as const) expect(ressemblance(a, b), `${a} / ${b}`).toBeLessThan(0.5);
    expect(construireChapitres(de('bca', p5, c5, p4)).every((c) => !c.proche)).toBe(true);
  });
  it('un lien déjà fait par moi garde ses numéros, même si une fiche du même numéro arrive ensuite', () => {
    const x: Lien = { m: 'bca', n: 5, neufs: 4, avant: 5 };
    const { chapitres: l, liens } = construireCours(de('bca', p5, fiche('c4', 'courante', 4, 'Les membranes inventées'), p4), [], [], [x]);
    expect(l.map((c) => [c.numero, c.titre])).toEqual([[5, 'Les membranes inventées'], [202504, 'Noyau inventé']]);
    expect(numeroMontre(liens, 'bca', 202504)).toBe(202504); // les cartes de ce cours ne passent jamais dans l'autre
    expect(avecLien([x], { m: 'bca', n: 5, neufs: 202605, avant: 5 })).toHaveLength(1); // une fiche n'a qu'un seul lien
  });
  it('fonds de schéma et vidéos suivent leur cours', () => {
    const m = 'anat-tronc';
    const fond = (id: string, nom: string, annee: 'courante' | 'precedente'): FichierSuivi => ({ ...p5, id, nom, genre: 'fond', matiere: m, annee, identification: null });
    const l = construireChapitres(de(m, p4, p5, c4, c5));
    const fonds = [fond('a', 'F5 - fond a.pdf', 'precedente'), fond('b', 'F4 - fond b.pdf', 'courante'), fond('c', 'F4 - fond c.pdf', 'precedente'), fond('d', 'F5 - fond d.pdf', 'courante')];
    expect(Object.fromEntries(fondsDeMatiere(fonds, m, l).map((g) => [g.chapitre!.titre, g.fonds.map((f) => f.id).sort()]))).toEqual({ 'La membrane fictive': ['a', 'b'], 'Noyau inventé': ['c'], 'Enzymes imaginaires': ['d'] });
    const v = { ...p5, id: 'v', genre: 'video', matiere: m, identification: null, rattache: 5 } as FichierSuivi;
    expect([...videosDeMatiere([v], m, l).parChapitre.keys()]).toEqual([5]);
    expect(chapitresDe(l, m).map((c) => ficheDe(c))).toEqual([4, 4, 5]);
  });
  it('réunies par moi avec 2024-2025, complétées par 2025-2026 : chaque carte va sous le numéro de l\'année de sa page', () => {
    const f = [fiche('c1', 'courante', 3, 'Lois fictives', { partie: 'Partie 1' }), fiche('p2', 'precedente', 3, 'Lois fictives', { partie: 'Partie 2' }), fiche('a4', 'ancienne', 4, 'La loi fictive')];
    const { chapitres, liens } = construireCours(f, [], [], [{ m: 'biostat', n: 4, neufs: 3, avant: 202404 }]);
    expect(chapitres.map((c) => [c.numero, parties(c)])).toEqual([[3, [[1, 'c1'], [2, 'p2']]]]);
    const nouvelle = (id: string, fichier: string, edition: string): Carte => { const c = carteDe(id, { matiere: 'biostat', chapitre: 3 }); return { ...c, source: { ...c.source, fichier, md5: `md5-${fichier}`, edition } }; };
    const g = { ...generationVide('biostat', 3), faites: ['c1', 'p2', 'a4'].map((fichier) => ({ partie: 1, fichier, md5: `md5-${fichier}`, page: 2, sig: null })) };
    const ops = pourLaBase([...[nouvelle('n', 'c1', '2026-2027'), nouvelle('p', 'p2', '2025-2026'), nouvelle('a', 'a4', '2024-2025')].map((put) => ({ store: 'flashcards' as const, put: put as unknown as Record<string, unknown> })), { store: 'generations' as const, put: g as unknown as Record<string, unknown> }], { liens, cartes: new Map(), generations: new Map(), fichiers: f }) as { store: string; put: { id: string; chapitre: number; faites?: { fichier: string }[] } }[];
    expect(ops.filter((y) => y.store === 'flashcards').map((y) => [y.put.id, y.put.chapitre])).toEqual([['n', 3], ['p', 3], ['a', 202404]]);
    expect(ops.filter((y) => y.store === 'generations').map((y) => [y.put.chapitre, y.put.faites!.map((z) => z.fichier)])).toEqual([[3, ['c1', 'p2']], [202404, ['a4']]]);
  });
  it('cartes et pages : lues ensemble, rendues chacune à son numéro dans la base', () => {
    const { liens } = construireCours(de('bca', p4, p5, c4, c5), [], [occ(4, ['p4'], 'bca'), occ(5, ['p5'], 'bca'), occ(202604, ['c4'], 'bca')]);
    const carte = (id: string, chapitre: number, fichier: string, edition: string): Carte => { const c = carteDe(id, { matiere: 'bca', chapitre }); return { ...c, source: { ...c.source, fichier, edition } }; };
    const base = new Map([carte('a', 4, 'p4', '2025-2026'), carte('b', 5, 'p5', '2025-2026'), carte('c', 202604, 'c4', '2026-2027')].map((c) => [c.id, c]));
    expect([...cartesVues(liens, base).values()].map((c) => [c.id, c.chapitre])).toEqual([['a', 4], ['b', 5], ['c', 5]]);
    const ops = pourLaBase([{ store: 'flashcards', put: carte('neuve', 5, 'c4', '2026-2027') as unknown as Record<string, unknown> }], { liens, cartes: base, generations: new Map(), fichiers: [] });
    expect(ops.map((o) => ('put' in o ? o.put.chapitre : null))).toEqual([202604]);
  });
});

describe('5. revenir à l\'ancienne, seulement dans les réglages', () => {
  const toutes = [...vieilles, c1];
  it('mon retour est respecté jusqu\'à un nouveau fichier 2026-2027, dans toutes les matières', () => {
    for (const m of TOUTES) {
      const f = (l: FichierSuivi[]): FichierSuivi[] => l.map((x) => ({ ...x, matiere: m }));
      const l = f(m === 'biostat' ? toutes : [p1, p2, c1]);
      const c = construireChapitres(l)[0]!;
      const x = choixPour([], c, '2025-2026')!;
      expect(x, m).toMatchObject({ m, version: '2025-2026', numero: 3, refus: ['c1'] });
      const retour = construireChapitres(l, [x])[0]!;
      expect([parties(retour), fichePrincipale(retour)], m).toEqual([[[1, 'p1'], [2, 'p2']], '2025-2026']);
      expect(retour.choix!.versions.map((v) => v.version), m).toContain('2026-2027'); // je peux y revenir
      const apres = construireChapitres([...l, ...f([c2])], [x])[0]!;
      expect([parties(apres), fichePrincipale(apres)], m).toEqual([[[1, 'c1'], [2, 'c2']], '2026-2027']);
    }
  });
  it('revenir moi-même à 2026-2027 : la même chose que si je n\'étais jamais parti, avec les mêmes cartes', () => {
    for (const [, x, numero] of COCHES) {
      const c = construireChapitres(toutes, x)[0]!;
      for (const version of ['2025-2026', '2024-2025']) {
        const parti = [choixPour(x, c, version)!];
        const la = construireChapitres(toutes, parti)[0]!;
        expect([fichePrincipale(la), la.numero]).toEqual([version, version === '2025-2026' ? 3 : 202403]);
        const revenu = construireChapitres(toutes, [choixPour(parti, la, '2026-2027')!])[0]!;
        expect(fichePrincipale(revenu)).toBe('2026-2027');
        if (la.numero === numero) expect(parties(revenu)).toEqual(parties(c));
      }
    }
  });
  it('je n\'ai de cartes que sur 2026-2027 : elles reviennent avec elle', () => {
    const o = [occ(3, ['c1'])];
    const c = construireChapitres(toutes, [], o)[0]!;
    expect(c.numero).toBe(3);
    const parti = [choixPour([], c, '2024-2025')!];
    expect(enSommeil(parti, 'biostat', 3)).toBe(true); // dit avant de changer
    const revenu = [choixPour(parti, construireChapitres(toutes, parti, o)[0]!, '2026-2027')!];
    expect(construireChapitres(toutes, revenu, o)[0]!.numero).toBe(3);
    expect(enSommeil(revenu, 'biostat', 3)).toBe(false);
  });
  it('numéro décalé : l\'ancienne revient sous son numéro, la nouvelle n\'est plus dans l\'onglet Cours, ses cartes dorment', () => {
    const [p5, c4] = [fiche('p5', 'precedente', 5, 'Membranes fictives', { matiere: 'bca' }), fiche('c4', 'courante', 4, 'Membranes fictives', { matiere: 'bca' })];
    const o = [occ(5, ['p5'], 'bca'), occ(4, ['c4'], 'bca')];
    const x = [choixPour([], construireChapitres([p5, c4], [], o)[0]!, '2025-2026')!];
    const { chapitres: l, liens } = construireCours([p5, c4], x, o);
    expect(l.map((c) => [c.numero, ficheDe(c), c.document.fichier])).toEqual([[5, 5, 'p5']]);
    expect([liens, endormi(l, x, 'bca', 4), endormi(l, x, 'bca', 5)]).toEqual([[], true, false]);
    // Sans carte de 2026-2027, son numéro n'est pas retenu : un autre cours qui le prendrait ne s'endormirait pas.
    expect(choixPour([], construireChapitres([p5, c4])[0]!, '2025-2026')!.membres).toEqual([5]);
  });
  it('mes anciens choix restent valables, sans être réécrits ; un ancien « Passer à 2026-2027 » aussi', () => {
    const vieux = lireChoix([choix('2026-2027', 3, [3, 202403])]);
    expect(construireChapitres(toutes, vieux)[0]).toMatchObject({ numero: 3, version: '2026-2027', choix: { principale: '2026-2027' } });
    expect(construireChapitres(vieilles, vieux)[0]!.choix).toMatchObject({ principale: null, absente: '2026-2027' });
    expect(construireChapitres(toutes, [choix('2025-2026', 3, [3, 202403], ['c1'])])[0]!.version).toBe('2025-2026'); // « Garder 2025-2026 », déjà dit
  });
  it('« Fiches rangées » : chaque numéro de chapitre une seule fois', () => {
    for (const [, x] of COCHES) { const l = toutesLesFiches(toutes, x).map((c) => c.numero); expect(l).toEqual([...new Set(l)]); expect(l).toEqual([3, 202403].sort((a, b) => a - b)); }
  });
  it('un chapitre d\'une seule partie s\'ouvre toujours directement dans les autres matières', () => {
    const [p, c] = [fiche('p', 'precedente', 3, 'Membranes', { matiere: 'bca' }), fiche('c', 'courante', 3, 'Membranes', { matiere: 'bca' })];
    expect(ouvertureDirecte(construireChapitres([p, c])[0]!)).toBe(true);
  });
});

describe('fiche retirée puis revenue, sauvegarde restaurée', () => {
  const x = [choix('2024-2025', 202403, [3, 202403])];
  it('disparue du Drive : elle reste la fiche principale ; revenue : rien ne change', () => {
    const avant = construireChapitres([...vieilles, c1], x);
    expect(construireChapitres([...vieilles, { ...c1, disparu: 5 }], x)).toEqual(avant);
    expect(construireChapitres([...vieilles, { ...c1, disparu: null }], x)).toEqual(avant);
  });
  it('sortie du site (corrigée, ignorée) : mon ancien choix revient tel quel ; revenue : 2026-2027 de nouveau', () => {
    expect(construireChapitres([...vieilles, { ...c1, statut: 'autre' }], x)).toEqual(construireChapitres(vieilles, x));
    expect(construireChapitres([...vieilles, c1], x)[0]!.version).toBe('2026-2027');
  });
  it('refusée par moi, disparue puis revenue avec le même identifiant : toujours refusée', () => {
    const refusee = [{ ...x[0]!, refus: ['c1'] }];
    for (const f of [c1, { ...c1, disparu: 5 }, { ...c1, disparu: null, md5: 'autre' }]) expect(construireChapitres([...vieilles, f], refusee)[0]!.version).toBe('2024-2025');
  });
  // Trouvés par les parties au hasard du 24/12/2026 : des cartes montrées sous le titre d'un autre cours, une fiche remplacée qui revenait.
  const sortie = (f: FichierSuivi): FichierSuivi => ({ ...f, statut: 'a-confirmer' });
  it('fiche sortie du rangement : son numéro, retenu par mon choix ou par « C\'est le même cours », n\'est pas repris par un autre cours', () => {
    const p = fiche('pn', 'precedente', 2, 'Noyau inventé'), neuve = fiche('cn', 'courante', 4, 'Noyau inventé et enveloppe'), intruse = fiche('cl', 'courante', 2, 'Tableaux fictifs');
    const lien: Lien = { m: 'biostat', n: 2, neufs: 4, avant: 2 };
    const r = construireCours([sortie(p), neuve, intruse], [choix('2025-2026', 2, [2])], [occ(4, ['cn'])], [lien]);
    expect(r.chapitres.map((c) => [c.numero, c.titre]).sort()).toEqual([[2, 'Noyau inventé et enveloppe'], [202602, 'Tableaux fictifs']]);
    expect(construireChapitres([sortie(p), intruse], [choix('2025-2026', 2, [2])])[0]).toMatchObject({ numero: 202602, titre: 'Tableaux fictifs' });
    expect(construireChapitres([sortie(p), { ...neuve, identification: { ...neuve.identification!, numero: 2 } }], [choix('2025-2026', 2, [2])])[0]!.numero).toBe(2); // le même cours : il garde le numéro
  });
  it('le même numéro retenu, avec une fiche 2024-2025 du titre de l\'intruse, ou mon retour à 2026-2027 enregistré pendant l\'absence de l\'ancienne : pareil', () => {
    const p = fiche('p3', 'precedente', 3, 'Membranes imaginaires'), neuve = fiche('c4', 'courante', 4, 'Membranes imaginaires et transport'), intruse = fiche('c3', 'courante', 3, 'Les tableaux croisés'), vieille = fiche('a3', 'ancienne', 3, 'Tableau croisé');
    const l = construireChapitres([sortie(p), neuve, intruse, sortie(vieille)], [choix('2025-2026', 3, [3, 4])], [occ(3, ['p3']), occ(4, ['c4'])], [{ m: 'biostat', n: 3, neufs: 4, avant: 3 }]);
    expect(l.map((c) => [c.numero, c.document.fichier]).sort()).toEqual([[202603, 'c3'], [3, 'c4']]);
    // 2026-2027 reliée à 2024-2025, sous le numéro de la fiche 2025-2026 que j'avais cochée et qui n'est plus rangée : le choix gardé reste celui de l'ancienne.
    const f = [sortie(fiche('p2', 'precedente', 2, 'Noyau inventé')), fiche('c1', 'courante', 1, 'Noyau inventé'), fiche('a2', 'ancienne', 2, 'Noyaux inventés')];
    const x = choix('2025-2026', 2, [2, 202402]);
    const c = construireChapitres(f, [x], [occ(2, ['p2'])])[0]!;
    expect([c.numero, c.choix?.principale]).toEqual([2, '2026-2027']);
    expect(choixPour([x], c, '2026-2027')).toMatchObject({ version: '2025-2026', numero: 2, refus: [] });
  });
  it('réunies par moi, puis plus aucune fiche rangée : leurs cartes restent ensemble, aucune ne s\'endort', () => {
    const f = [fiche('a2', 'ancienne', 2, 'Membrane imaginaire'), fiche('c4', 'courante', 4, 'Membranes imaginaires et transport'), fiche('p9', 'precedente', 9, 'Autre cours fictif')];
    const [x, lien, o] = [[choix('2024-2025', 202402, [4, 202402])], [{ m: 'biostat' as const, n: 2, neufs: 4, avant: 202402 }], [occ(4, ['c4']), occ(202402, ['a2'])]];
    for (const l of [f, [sortie(f[0]!), f[1]!, f[2]!], [f[0]!, sortie(f[1]!), f[2]!], [sortie(f[0]!), sortie(f[1]!), f[2]!], [sortie(f[0]!), sortie(f[1]!)]]) {
      const { chapitres, liens } = construireCours(l, x, o, lien);
      expect([4, 202402].map((n) => numeroMontre(liens, 'biostat', n))).toEqual([202402, 202402]);
      expect(endormi(chapitres, x, 'biostat', 202402)).toBe(false);
    }
  });
  it('ma fiche cochée sortie du rangement, des cartes de l\'autre année faites depuis : 2026-2027 n\'endort rien, le site propose', () => {
    const p = sortie(fiche('p4', 'precedente', 4, 'Tableaux croisés')), a = fiche('a1', 'ancienne', 1, 'Tableau croisé'), neuve = fiche('c4', 'courante', 4, 'Les tableaux croisés');
    const x = [choix('2025-2026', 4, [4])], o = [occ(4, ['p4']), occ(202401, ['a1'])];
    const l = construireChapitres([p, a, neuve], x, o);
    expect([4, 202401].map((n) => endormi(l, x, 'biostat', n))).toEqual([false, false]);
    expect(l.map((c) => [c.numero, c.document.fichier, c.proche?.numero])).toEqual([[202401, 'a1', 4], [4, 'c4', 202401]]);
    expect(construireChapitres([p, a, neuve], x, [occ(4, ['p4'])])).toHaveLength(1); // rien à endormir : réunies
  });
  it('2026-2027 réunie par moi à 2024-2025 sous un numéro déjà retenu pour 2025-2026 : quand 2025-2026 revient, un seul chapitre, jamais deux pour le même numéro', () => {
    const p = fiche('p1', 'precedente', 1, 'Lois fictives'), neuve = fiche('c1', 'courante', 1, 'Lois fictives avancées'), vieille = fiche('a3', 'ancienne', 3, 'La loi fictive');
    const lien = [{ m: 'biostat' as const, n: 3, neufs: 1, avant: 202403 }];
    for (const x of [[choix('2025-2026', 1, [1, 202403])], [choix('2025-2026', 1, [1])]]) for (const l of [[p, neuve], [p, neuve, vieille]]) for (const o of [[], [occ(1, ['p1'])]]) {
      const { chapitres, liens } = construireCours(l, x, o, lien);
      expect(chapitres.map((c) => [c.numero, c.document.fichier])).toEqual([[1, 'c1']]);
      expect([1, 202403].map((n) => numeroMontre(liens, 'biostat', n))).toEqual([1, 1]);
    }
  });
  it('une partie de 2026-2027 sortie du rangement : ses cartes tiennent le numéro pour le reste de la fiche', () => {
    const [x1, x2] = [fiche('x1', 'courante', 4, 'Noyau inventé', { partie: 'Partie 1' }), fiche('x2', 'courante', 4, 'Noyau inventé', { partie: 'Partie 2' })];
    const l = construireChapitres([sortie(x1), x2, fiche('p4', 'precedente', 4, 'Tableaux fictifs')], [], [occ(4, ['x1'])]);
    expect(l.map((c) => [c.numero, c.titre])).toEqual([[4, 'Noyau inventé'], [202504, 'Tableaux fictifs']]);
  });
  it('« C\'est le même cours » relie la fiche affichée, même quand elle est montrée sous le numéro d\'une ancienne sortie du rangement', () => {
    const neuve = fiche('c1', 'courante', 1, 'Tableaux croisés complexes'), vieille = fiche('a4', 'ancienne', 4, 'Tableau croisé'), autre = fiche('c4', 'courante', 4, 'Membranes imaginaires');
    const f = [sortie(fiche('p4', 'precedente', 4, 'Tableaux croisés')), neuve, vieille, autre], x = [choix('2025-2026', 4, [1, 4])];
    const l = construireChapitres(f, x);
    const [c, a] = ['c1', 'a4'].map((id) => l.find((y) => y.document.fichier === id)!) as [Chapitre, Chapitre];
    expect([c.numero, ficheDe(c), c.proche?.numero, a.proche?.numero]).toEqual([4, 1, 202404, 4]);
    for (const lien of [lienPour(c, c.proche!), lienPour(a, a.proche!)]) {
      expect(lien).toEqual({ m: 'biostat', n: 4, neufs: 1, avant: 202404 });
      const r = construireChapitres(f, x, [], [lien!]);
      expect(r).toHaveLength(2);
      expect(r.find((y) => y.memeCours)?.document.fichier).toBe('c1');
    }
  });
  it('une fiche 2025-2026 d\'un autre titre arrive ensuite au même numéro : 2026-2027 remplace toujours celle de 2024-2025', () => {
    const [vieille, neuve] = [fiche('an', 'ancienne', 1, 'Noyau inventé'), fiche('cn', 'courante', 1, 'Noyau inventé et enveloppe')];
    for (const l of [[vieille, neuve], [vieille, neuve, fiche('pl', 'precedente', 1, 'Tableaux fictifs')], [vieille, neuve, fiche('pn', 'precedente', 5, 'Noyau inventé')]]) {
      const c = construireChapitres(l, [], [occ(202401, ['an'])]).find((y) => y.document.fichier === 'cn')!;
      expect([c.numero, c.choix?.remplace]).toEqual([202401, '2024-2025']);
    }
  });
  it('sauvegarde restaurée : les mêmes chapitres et les mêmes liens, rien n\'est gardé ailleurs', () => {
    const [p5, c4] = [fiche('p5', 'precedente', 5, 'Membranes fictives'), fiche('c4', 'courante', 4, 'Membranes fictives')];
    const o = [occ(202403, ['a1', 'c1']), occ(5, ['p5'])];
    const etat = { f: [...vieilles, c1, p5, c4], x, o };
    const relu = JSON.parse(JSON.stringify(etat)) as typeof etat;
    expect(construireCours(relu.f, lireChoix(relu.x), relu.o)).toEqual(construireCours(etat.f, etat.x, etat.o));
    // Sauvegarde d'avant l'arrivée : l'ancienne fiche principale, puis 2026-2027 dès que le Drive la redonne.
    expect(construireChapitres(vieilles, relu.x)[0]!.version).toBe('2024-2025');
  });
});

// Beaucoup de situations au hasard, toujours les mêmes d'un test à l'autre : ce qui compte ne dépend d'aucun cas particulier.
describe('au hasard : l\'arrivée de fiches 2026-2027', () => {
  let graine = 1;
  const hasard = (n: number): number => { graine = (graine * 48271) % 2147483647; return graine % n; };
  const TITRES = ['Membranes fictives', 'Membrane fictive', 'Les membranes inventées', 'Noyau inventé', 'Noyau', 'Enzymes', 'Tests fictifs', 'Tests avancés', 'Tests'];
  it('ne déplace, n\'endort et ne réveille aucune carte ; aucun numéro n\'est partagé ; toutes les pages restent lisibles', { timeout: 30_000 }, () => { // 600 tours : environ 3 s ici, plus sur une machine chargée
    for (let tour = 0; tour < 600; tour++) {
      graine = tour * 7919 + 1;
      const m: IdMatiere = hasard(2) ? 'biostat' : 'bca';
      const tirer = (annee: 'precedente' | 'ancienne' | 'courante', nb: number): FichierSuivi[] => Array.from({ length: nb }, (_, i) => { const id = `${annee[0]}${i}`; return fiche(id, annee, 1 + hasard(4), TITRES[hasard(TITRES.length)]!, { matiere: m, ...(hasard(2) ? { partie: `Partie ${1 + hasard(3)}` } : {}), pages: suite(hasard(3) ? id : 'commun', 1, 1 + hasard(5)) }); });
      const vieux = [...tirer('precedente', 1 + hasard(4)), ...(m === 'biostat' ? tirer('ancienne', hasard(4)) : [])];
      const avant = construireCours(vieux, []);
      // Mes cartes, faites sur certains chapitres, et mes choix, faits à l'écran.
      let o: Occupation[] = avant.chapitres.filter(() => hasard(2)).map((c) => occ(c.numero, [c.document.fichier], m));
      let x: ChoixVersion[] = [];
      for (const c of avant.chapitres) if (c.choix && hasard(3)) { const v = c.choix.versions[hasard(c.choix.versions.length)]!; x = [...x, choixPour(x, c, v.version)!]; if (hasard(2)) o = [...o.filter((y) => y.numero !== v.numero), occ(v.numero, [vieux.find((f) => f.id[0] === (v.version === '2024-2025' ? 'a' : 'p'))!.id], m)]; }
      const v = construireCours(vieux, x, o);
      const neufs = tirer('courante', 1 + hasard(4));
      const n = construireCours([...vieux, ...neufs], x, o);
      const contexte = JSON.stringify({ tour, m, x, o, f: [...vieux, ...neufs].map((f) => [f.id, f.identification!.numero, f.identification!.titre, f.identification!.partie.n]) });
      for (const { numero } of o) {
        expect(endormi(n.chapitres, x, m, numeroMontre(n.liens, m, numero)), contexte).toBe(endormi(v.chapitres, x, m, numero));
        const [c1x, c2x] = [chapitreNumero(v.chapitres, m, numero), chapitreNumero(n.chapitres, m, numeroMontre(n.liens, m, numero))];
        if (c1x) expect(c2x, contexte).toBeDefined(); // montrée avant, montrée après
      }
      const numeros = n.chapitres.map((c) => c.numero);
      expect(new Set(numeros).size, contexte).toBe(numeros.length);
      const toutesNumeros = toutesLesFiches([...vieux, ...neufs], x, o).map((c) => c.numero);
      expect(new Set(toutesNumeros).size, contexte).toBe(toutesNumeros.length);
      // Un numéro caché ne sert qu'à un seul cours, et chaque lien mène à un chapitre affiché.
      expect(new Set(n.liens.map((y) => y.neufs)).size, contexte).toBe(n.liens.length);
      for (const y of n.liens) expect([numeros.includes(numeroMontre([y], m, y.neufs)), numeros.includes(y.neufs)], contexte).toEqual([true, false]);
      // Chaque fiche 2026-2027 est montrée, sauf remplacée par une autre de la même partie : elles font foi.
      const montrees = new Set(n.chapitres.flatMap((c) => [...c.parties.flatMap((p) => [p.fichier, p.document]), ...c.remplaces]));
      for (const f of neufs) expect(montrees.has(f.id) || neufs.some((g) => g !== f && g.identification!.numero === f.identification!.numero), contexte).toBe(true);
      for (const c of n.chapitres) if (neufs.some((f) => c.parties.some((p) => p.document === f.id))) expect([c.document.edition, lireNumero(c.numero).fiche > 0], contexte).toEqual(['2026-2027', true]);
    }
  });
});
