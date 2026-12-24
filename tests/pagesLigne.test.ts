// Pages d'une ligne du tableau (docs/etape-12-preparation-v3.md, points 3.1 et 3.11) : proposition, fiche remplacée, cartes de la ligne. Textes fictifs.
import { describe, expect, it } from 'vitest';
import { construireChapitres, type FichierSuivi } from '../src/domain/chapitres';
import type { Ligne } from '../src/domain/methodeJ';
import { borneMax, cartesDesLignes, pagesDe, situerLignes, suitePages, textePages } from '../src/domain/pagesLigne';
import { carteDe } from './aides/cartes';
import { fiche, suite } from './aides/suivis';

const T = 'Lois fictives';
const v1 = fiche('v1', 'precedente', 3, T, { matiere: 'bca', partie: 'Partie 1', pages: suite('a', 1, 6) }); // pages 2 à 7 du PDF
const v2 = fiche('v2', 'precedente', 3, T, { matiere: 'bca', partie: 'Partie 2', pages: suite('b', 1, 5) }); // pages 2 à 6
const neuve = (id: string, partie: string, pages: string[]): FichierSuivi => fiche(id, 'courante', 3, T, { matiere: 'bca', partie, pages });
let cree = 0;
const ligne = (id: string, pages: Ligne['pages'], plus: Partial<Ligne> = {}): Ligne => ({ id, m: 'bca', c: 3, titre: T, j0: 20_000 + ++cree, pages, ed: '2025-2026', dif: 'moyen', long: 'moyenne', attente: !pages.length, cree, ...plus });
const vue = (fichiers: FichierSuivi[], lignes: Ligne[]) => {
  const s = suitePages(construireChapitres(fichiers)[0]!, fichiers);
  const r = situerLignes(lignes, s, fichiers);
  const lire = (x: readonly [number, number] | null | undefined): string | null => (x ? pagesDe(s, x[0], x[1]).map((p) => `${p.fichier} ${p.de}-${p.a}`).join(' + ') : null);
  return { s, r, lire, libres: r.libres.map((x) => lire([x.de, x.a])), plage: (id: string) => lire(r.vues.get(id)!.plage), etat: (id: string) => r.vues.get(id)!.etat, prop: (id: string) => lire(r.vues.get(id)!.proposition) };
};
const p = (fichier: string, de: number, a: number, ed = '2025-2026'): Ligne['pages'][number] => ({ fichier, md5: `md5-${fichier}`, ed, de, a });

describe('proposition des pages', () => {
  it('le prochain morceau de la fiche sans ligne ; les numéros de page repartent dans chaque fichier', () => {
    expect(vue([v1, v2], []).libres).toEqual(['v1 2-7', 'v2 2-6']);
    expect(vue([v1, v2], [ligne('l1', [p('v1', 2, 7)])]).libres).toEqual(['v2 2-6']);
    expect(vue([v1, v2], [ligne('l1', [p('v1', 2, 7)]), ligne('l2', [p('v2', 2, 6)])]).libres).toEqual([]);
  });
  it('dernière page corrigée : le CM suivant propose la page d\'après ; un trou laissé derrière vient après', () => {
    expect(vue([v1, v2], [ligne('l1', [p('v1', 2, 4)])]).libres).toEqual(['v1 5-7', 'v2 2-6']);
    expect(vue([v1, v2], [ligne('l1', [p('v1', 2, 4)]), ligne('l2', [p('v2', 2, 3)])]).libres).toEqual(['v2 4-6', 'v1 5-7']);
  });
  it('« + » va jusque dans la partie suivante, jamais sur les pages d\'un autre CM', () => {
    const x = vue([v1, v2], [ligne('l2', [p('v2', 4, 6)])]);
    const [m] = x.r.libres;
    expect(x.lire([m!.de, borneMax(x.s, x.r.pris, m!.de)])).toBe('v1 2-7 + v2 2-3');
    expect(textePages(pagesDe(x.s, m!.de, borneMax(x.s, x.r.pris, m!.de)))).toBe('p. 2 à 7, puis p. 2 et 3 du fichier suivant');
    expect(textePages([p('v1', 4, 4)])).toBe('p. 4');
  });
  it('lignes en attente de fiche : chacune reçoit le morceau suivant, la plus ancienne d\'abord', () => {
    const x = vue([v1, v2], [ligne('l2', [], { j0: 20_500 }), ligne('l1', [], { j0: 20_400 }), ligne('l3', [], { j0: 20_600 })]);
    expect([x.prop('l1'), x.prop('l2'), x.prop('l3')]).toEqual(['v1 2-7', 'v2 2-6', null]);
    expect([x.etat('l1'), x.etat('l3')]).toEqual(['a-proposer', 'sans']);
    expect(x.libres).toEqual(['v1 2-7', 'v2 2-6']); // seulement proposées : pas encore prises
  });
});

describe('la fiche 2026-2027 arrive après le CM', () => {
  const l1 = ligne('l1', [p('v1', 2, 4)]), l2 = ligne('l2', [p('v1', 5, 7)]), l3 = ligne('l3', [p('v2', 2, 6)]);
  it('même découpage : les pages suivent toutes seules', () => {
    const x = vue([v1, v2, neuve('n1', 'Partie 1', suite('a', 1, 6)), neuve('n2', 'Partie 2', suite('b', 1, 5))], [l1, l2, l3]);
    expect(['l1', 'l2', 'l3'].map((id) => [x.etat(id), x.plage(id)])).toEqual([['ok', 'n1 2-4'], ['ok', 'n1 5-7'], ['ok', 'n2 2-6']]);
    expect(x.libres).toEqual([]);
  });
  it('partie 1 seule : la partie 2 garde ses pages de 2025-2026', () => {
    const x = vue([v1, v2, neuve('n1', 'Partie 1', suite('a', 1, 6))], [l1, l2, l3]);
    expect(['l1', 'l2', 'l3'].map((id) => x.plage(id))).toEqual(['n1 2-4', 'n1 5-7', 'v2 2-6']);
  });
  it('une page ajoutée au milieu d\'un CM lui revient ; ajoutée entre deux CM, elle n\'est donnée à personne sans me le dire', () => {
    const x = vue([v1, v2, neuve('n1', 'Partie 1', ['a1', 'x1', 'a2', 'a3', 'x2', 'a4', 'a5', 'a6'])], [l1, l2, l3]);
    expect(['l1', 'l2'].map((id) => x.plage(id))).toEqual(['n1 2-5', 'n1 7-9']);
    expect(x.libres).toEqual(['n1 6-6']);
  });
  it('une seule partie au lieu de deux : retrouvées par leur contenu', () => {
    const x = vue([v1, v2, neuve('n1', 'Partie 1', [...suite('a', 1, 6), ...suite('b', 1, 5)]), neuve('n2', 'Partie 2', suite('c', 1, 3))], [l1, l2, l3]);
    expect(['l1', 'l2', 'l3'].map((id) => x.plage(id))).toEqual(['n1 2-4', 'n1 5-7', 'n1 8-12']);
  });
  it('contenu réécrit : anciennes pages gardées, « à vérifier », et une proposition qui ne prend rien aux autres CM', () => {
    const x = vue([v1, v2, neuve('n1', 'Partie 1', ['z1', 'z2', 'z3', ...suite('a', 4, 6)]), neuve('n2', 'Partie 2', suite('b', 1, 5))], [l1, l2, l3]);
    expect([x.etat('l1'), x.plage('l1'), x.r.vues.get('l1')!.pages, x.prop('l1')]).toEqual(['a-verifier', null, l1.pages, 'n1 2-4']);
    expect([x.etat('l2'), x.plage('l2')]).toEqual(['ok', 'n1 5-7']);
    expect(x.libres).toEqual([]); // un nouveau CM ne reçoit pas les pages qui sont peut-être celles de l1
  });
  it('pages mélangées : jamais de réponse devinée', () => {
    const x = vue([v1, v2, neuve('n1', 'Partie 1', ['a3', 'a5', 'a1', 'a6', 'a2', 'a4'])], [l1, l2, l3]);
    expect([x.etat('l1'), x.etat('l2'), x.etat('l3')]).toEqual(['a-verifier', 'a-verifier', 'ok']);
  });
  it('une page sans texte (schéma) au bord d\'un CM est retrouvée par ses voisines', () => {
    const sansTexte = (f: FichierSuivi, i: number): FichierSuivi => ({ ...f, pages: f.pages!.map((x, k) => (k === i ? { ...x, type: 'image', sig: null, empreinte: null, mots: 0 } : x)) });
    const x = vue([sansTexte(v1, 3), v2, sansTexte(neuve('n1', 'Partie 1', suite('a', 1, 6)), 3)], [l1, l2, l3]);
    expect(['l1', 'l2'].map((id) => x.plage(id))).toEqual(['n1 2-4', 'n1 5-7']);
  });
  it('revenir à l\'ancienne fiche rend exactement les pages d\'avant : rien n\'a été écrit', () => {
    const x = vue([v1, v2], [l1, l2, l3]);
    expect(['l1', 'l2', 'l3'].map((id) => x.plage(id))).toEqual(['v1 2-4', 'v1 5-7', 'v2 2-6']);
  });
  it('nouvelle version du même fichier : l\'ancienne version gardée dans le site suffit', () => {
    const f = { ...fiche('v1', 'precedente', 3, T, { matiere: 'bca', partie: 'Partie 1', pages: ['x', ...suite('a', 1, 6)] }), md5: 'autre', anciennes: [{ md5: 'md5-v1', modifie: '', pages: v1.pages, archive: null, remplaceeLe: 0 }] };
    const x = vue([f, v2], [l1, l2]);
    expect(['l1', 'l2'].map((id) => x.plage(id))).toEqual(['v1 3-5', 'v1 6-8']);
  });
});

describe('cartes d\'une ligne', () => {
  const l1 = ligne('l1', [p('v1', 2, 4)]), l2 = ligne('l2', [p('v1', 5, 7)]);
  const carte = (id: string, fichier: string, page: number, md5 = `md5-${fichier}`) => carteDe(id, { chapitre: 3, source: { fichier, md5, page, edition: '2025-2026', extrait: '' } });
  const de = (fichiers: FichierSuivi[], lignes: Ligne[], cartes: ReturnType<typeof carte>[]) => { const s = suitePages(construireChapitres(fichiers)[0]!, fichiers); return Object.fromEntries(cartesDesLignes(cartes, lignes, situerLignes(lignes, s, fichiers).vues, s, fichiers)); };
  it('par la page d\'où vient la carte, dans le bon fichier', () => {
    expect(de([v1, v2], [l1, l2], [carte('c1', 'v1', 2), carte('c2', 'v1', 5), carte('c3', 'v2', 2)])).toEqual({ c1: 'l1', c2: 'l2' });
  });
  it('après l\'arrivée de 2026-2027 : les anciennes et les nouvelles cartes ; à vérifier : les anciennes restent à leur ligne', () => {
    const n1 = neuve('n1', 'Partie 1', suite('a', 1, 6));
    expect(de([v1, v2, n1], [l1, l2], [carte('c1', 'v1', 3), carte('c2', 'n1', 6)])).toEqual({ c1: 'l1', c2: 'l2' });
    expect(de([v1, v2, neuve('n1', 'Partie 1', ['z1', 'z2', 'z3', ...suite('a', 4, 6)])], [l1, l2], [carte('c1', 'v1', 3), carte('c2', 'n1', 6)])).toEqual({ c1: 'l1', c2: 'l2' });
  });
});
