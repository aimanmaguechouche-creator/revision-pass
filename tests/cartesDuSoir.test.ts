// J éclair et cartes à revoir dans « Ma journée », chaque jour (étape 13 bis, demande du 31/12/2026). Cours et cartes inventés.
import { describe, expect, it } from 'vitest';
import type { Carte } from '../src/domain/flashcards';
import type { Place } from '../src/domain/placement';
import { a, cours, LUNDI, ouvrir, repos, SAMEDI, VENDREDI, type Site } from './aides/repos';
import { h } from './aides/plan';

const PLEIN = [h(14, 18)];
// 30 cartes de biologie cellulaire et 6 de biostatistique (6 min), à revoir aujourd'hui, puis de nouveau dimanche ; un J éclair chaque jour.
function brancher(s: Site, n = 36): void {
  const l = Array.from({ length: n }, (_, i) => ({ id: `k${i}`, matiere: i < 30 ? 'bca' : 'biostat', chapitre: 99, etat: 'active' })) as unknown as Carte[];
  Object.assign((s.tableau as unknown as { d: object }).d, {
    eclair: () => true, dues: (m: string, jour: number) => (jour === VENDREDI ? l.filter((c) => c.matiere === m) : []), suite: () => ({ eclair: true, retours: l.map((c) => ({ c, jour: VENDREDI + 2 })) }),
  });
}
const genres = (l: Place[]): string[] => l.filter((p) => p.genre === 'eclair' || p.genre === 'cartes').map((p) => `${p.genre} ${p.fin - p.debut}`).sort();

describe('J éclair et cartes à revoir, chaque jour', () => {
  it('aujourd\'hui, demain et les jours à venir : à leur heure, avec leur durée, le même plan à la réouverture ; les matières à lancer', async () => {
    const s = await ouvrir(PLEIN, PLEIN);
    brancher(s);
    const { liste, demain, aVenir } = s.tableau.ensemble();
    expect([genres(liste.places), liste.aRevoir, liste.manque]).toEqual([['cartes 6', 'eclair 20'], ['biostat', 'bca'], { cartes: 0, eclair: false }]);
    expect(genres(demain.places)).toEqual(['eclair 20']);
    expect(genres(aVenir(VENDREDI + 2).autres)).toEqual(['cartes 6', 'eclair 20']);
    expect(genres(aVenir(LUNDI).autres)).toEqual(['eclair 20']);
    await s.tableau.recharger();
    expect(s.tableau.ensemble().liste.places).toEqual(liste.places);
  });
  it('jour de repos : ni l\'un ni l\'autre, rien n\'est annoncé comme manquant ; vacances : pas de J éclair', async () => {
    const s = await ouvrir(PLEIN, PLEIN);
    brancher(s);
    repos(s, SAMEDI, VENDREDI + 2);
    let e = s.tableau.ensemble();
    expect([e.demain.places, e.demain.manque]).toEqual([[], { cartes: 0, eclair: false }]);
    expect([e.aVenir(VENDREDI + 2).autres, e.aVenir(VENDREDI + 2).manque]).toEqual([[], { cartes: 0, eclair: false }]);
    expect(genres(e.aVenir(LUNDI).autres)).toEqual(['cartes 6', 'eclair 20']); // les cartes attendent le premier jour travaillé
    repos(s, VENDREDI);
    e = s.tableau.ensemble();
    expect([e.liste.places, e.liste.aRevoir, e.liste.manque]).toEqual([[], [], { cartes: 0, eclair: false }]);
    const v = await ouvrir(PLEIN, PLEIN);
    brancher(v);
    v.e.vacances = [[VENDREDI, VENDREDI + 3]];
    const x = v.tableau.ensemble();
    expect([genres(x.liste.places), x.liste.manque.eclair, genres(x.aVenir(VENDREDI + 2).autres), x.aVenir(VENDREDI + 2).manque]).toEqual([['cartes 6'], false, [], { cartes: 0, eclair: false }]);
  });
  it('plus de place dans mes plages : dit, jamais placé après l\'heure de fin', async () => {
    const s = await ouvrir([h(14, 15)], [h(14, 15)]);
    brancher(s);
    await cours(s, 'x', 7, VENDREDI);
    a(s, VENDREDI, 14.9);
    const { liste } = s.tableau.ensemble();
    expect(liste.manque.eclair).toBe(true);
    expect(liste.manque.cartes + liste.places.filter((p) => p.genre === 'cartes').reduce((t, p) => t + p.fin - p.debut, 0)).toBe(6);
    expect(liste.places.filter((p) => p.genre !== 'j').every((p) => p.fin <= 900)).toBe(true);
    expect(liste.aRevoir).toContain('bca');
  });
});
