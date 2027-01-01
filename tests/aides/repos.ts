// Aides des tests de « Jour de repos » (étape 13). Cours et horaires inventés.
import { RANGS, type Rang, type Ressenti } from '../../src/domain/methodeJ';
import { copieJour, journeeVide, type Journee, type ReglagesPlages } from '../../src/domain/plages';
import { jourDe } from '../../src/domain/revision';
import type { Cible } from '../../src/domain/seance';
import type { ListeJour } from '../../src/services/tableau';
import { h } from './plan';
import { site } from './site';

export const VENDREDI = jourDe('2027-01-15')!, SAMEDI = VENDREDI + 1, DIMANCHE = VENDREDI + 2, LUNDI = VENDREDI + 3;
export type Site = Awaited<ReturnType<typeof site>>;
export const a = (s: Site, jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
export async function ouvrir(semaine = [h(14, 20)], weekend = [h(10, 13)]): Promise<Site> {
  const s = await site({ fichiers: [], tableau: true });
  const plages: ReglagesPlages = { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, (_, k) => copieJour({ plages: k < 5 ? semaine : weekend })) }], cours: Array.from({ length: 7 }, () => false) };
  Object.assign(s.e, { plages, vacances: [], anatomie: 0 });
  a(s, VENDREDI, 13);
  return s;
}
export const journee = (s: Site, n: number): Journee => { const j = s.e.journees.get(n) ?? journeeVide(); s.e.journees.set(n, j); return j; };
export const repos = (s: Site, ...l: number[]): void => { for (const n of l) journee(s, n).repos = true; };
export const annuler = (s: Site, ...l: number[]): void => { for (const n of l) delete journee(s, n).repos; };
// Un cours dont le J`r` tombe à cette date ; les J d'avant sont faits à la leur (`sauf` : pas faits).
export const cours = async (s: Site, id: string, r: Rang, date: number, x: { s?: Ressenti; sauf?: Rang[]; m?: 'bca' | 'anat-tronc' } = {}) => {
  const l = await s.tableau.ajouter({ id, m: x.m ?? 'bca', chapitre: null, titre: `Cours ${id}`, j0: date - r, plage: null, dif: 'moyen', long: 'moyenne', reponses: Object.fromEntries(RANGS.filter((y) => y < r && !x.sauf?.includes(y)).map((y) => [y, x.s ?? 67])) });
  if (x.m === 'anat-tronc' && !r) await s.tableau.corriger(id, { dep: { valeur: date } }); // ses J partent du CM, comme si la fiche était arrivée ce jour-là
  return l;
};
export const ids = (x: ListeJour): string[] => x.aujourdhui.map((e) => `${e.id}${e.avance ? ' avancé' : ''}`).sort();
export const avances = (s: Site): string[] => s.tableau.liste().aujourdhui.filter((e) => e.avance).map((e) => e.id).sort();
export const indicatifs = (s: Site, jour: number): string[] => { const x = s.tableau.aVenir(jour); return [...x.places.map((p) => p.prevue.id), ...x.reste.map((p) => p.id)]; };
// Ce que les jours à venir montrent, à partir de celui-ci : une journée trop pleine en laisse aux suivantes.
export const suivants = (s: Site, des: number, n = 14): string[] => { const { aVenir } = s.tableau.ensemble(); return Array.from({ length: n }, (_, k) => aVenir(des + k).places.map((p) => p.prevue.id)).flat(); };
export const enBase = async (s: Site) => JSON.stringify([await s.base.lireTout('lignes'), await s.base.lireTout('jours'), await s.base.lireTout('seances')]);
export const cible = (j: string): Cible => ({ g: 'j', m: 'bca', c: null, p: null, j });
export const rien = (x: ListeJour) => [x.repos, x.places, x.aujourdhui, x.sansPlace, x.repousses, x.notables, x.retires];
export const RIEN = [true, [], [], [], [], [], { cartes: 0, anatomie: 0, eclair: 0 }];
