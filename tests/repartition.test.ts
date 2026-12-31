// Jamais de J « toute la journée » (décision du 31/12/2026) : ce qui ne tient pas change de jour, avec une heure. Horaires et cours inventés.
import { describe, expect, it } from 'vitest';
import { RANGS, type Entree, type Ligne, type Rang } from '../src/domain/methodeJ';
import { entreePrevue, ouvrirJournee, planIndicatif, type Prevue } from '../src/domain/placement';
import type { IdMatiere } from '../src/domain/matieres';
import { h, texte } from './aides/plan';
import { plagesDuSite, verifierEnsemble } from './aides/ensemble';
import { a, annuler, cours, DIMANCHE, journee, LUNDI, ouvrir, repos, SAMEDI, VENDREDI, type Site } from './aides/repos';

const prevue = (id: string, r: Rang, duree: number, dispo = 0, m: IdMatiere = 'bca'): Prevue => ({ id, r, renfort: false, duree, dispo, ligne: { id: `l-${id}`, m, c: null, titre: id, j0: 0, pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: 0 } as Ligne });
export const CAS_A = { plages: [h(13, 21)], pris: [h(13.5, 14.5), h(17, 18.75)], l: [
  prevue('anat', 0, 120, 600, 'anat-tronc'), prevue('j0-90', 0, 90, 720), prevue('j0-54', 0, 54, 870), prevue('j1-30', 1, 30), prevue('j1-18', 1, 18), prevue('j1-18b', 1, 18), prevue('j3-a', 3, 45), prevue('j3-b', 3, 27), prevue('j3-c', 3, 45), prevue('j3-d', 3, 45),
] };
export const CAS_B = { plages: [h(13, 21)], pris: [h(13.5, 15), h(15.5, 16.5)], l: [...[1, 2, 3, 4].map((n) => prevue(`j0-${n}`, 0, 54)), prevue('j7-60', 7, 60), prevue('j7-36', 7, 36), prevue('j7-36b', 7, 36)] };

describe('une journée trop pleine', () => {
  it('cas A : les trois J0 et deux J1 tiennent, le J0 d\'anatomie en fin de journée, le dernier J1 dans la marge', () => {
    const p = planIndicatif(CAS_A.plages, CAS_A.pris, CAS_A.l);
    expect(texte(p)).toEqual(['j1-30 13 h-13 h 30', 'j0-90 14 h 30-16 h', 'j0-54 16 h 05-16 h 59', 'anat 18 h 45-20 h 45', 'j1-18 20 h 50-21 h 08']);
    expect(p.reste).toEqual(['j1-18b', 'j3-a', 'j3-b', 'j3-c', 'j3-d']);
  });
  it('cas B : un J7 de 36 min finit à 21 h 12, dans la marge', () => {
    const p = planIndicatif(CAS_B.plages, CAS_B.pris, CAS_B.l);
    expect(texte(p).slice(-2)).toEqual(['j0-4 19 h 27-20 h 21', 'j7-36 20 h 36-21 h 12']);
    expect(p.reste).toEqual(['j7-60', 'j7-36b']);
  });
  it('cas B avec un J éclair : les J passent avant lui, il ne prend que la place qui reste', () => {
    const ordre = CAS_B.l.map((x) => entreePrevue(x, 0));
    const jour = (l: Entree[], eclair: number, pris = CAS_B.pris) => ouvrirJournee({ minute: 0, plages: CAS_B.plages, soir: null, pris, ordre: l, limite: null, eclair, anatomie: 0, cartes: () => 0, reserve: 0, ceSoir: [] });
    const avec = jour(ordre, 20).plan(), sansLui = jour(ordre, 0).plan();
    expect(texte(avec).slice(-1)).toEqual(['j7-36 20 h 36-21 h 12']);
    expect([avec.places.filter((p) => p.genre === 'j'), avec.sansPlace]).toEqual([sansLui.places, sansLui.sansPlace]); // mêmes J, mêmes heures
    expect(texte(avec).filter((x) => x.startsWith('eclair'))).toEqual(['eclair 15 h-15 h 20']); // un trou où aucun J n'entrait
    // Un J venu d'un autre jour passe aussi avant le J éclair.
    const occupe = [...CAS_B.pris, h(13, 13.5), h(15, 15.5)], j = jour(ordre.slice(0, 4), 20, occupe), venu = entreePrevue(prevue('venu', 7, 36), 0);
    expect(texte(j.plan()).slice(-1)).toEqual(['eclair 20 h 21-20 h 41']);
    expect(j.essayer({ ...venu, duree: 30 })).not.toBeNull();
    j.valider();
    expect(texte(j.plan()).some((x) => x.startsWith('venu'))).toBe(true);
    expect(texte(j.plan()).some((x) => x.startsWith('eclair'))).toBe(false);
  });
});

// ---- avec le vrai tableau -------------------------------------------------------------------------------------------------------------------------------
const PLEIN = [h(14, 18)]; // 4 h par jour, tous les jours : vite trop peu
const verifie = (s: Site, sans = 0): number => verifierEnsemble(s.tableau, plagesDuSite(s), sans);
const jourDe = (s: Site, id: string): number | null => { const x = s.tableau.ensemble().liste.ailleurs.get(id); return x && 'jour' in x ? x.jour : null; };
const photo = (s: Site): string => { const { liste, demain, aVenir } = s.tableau.ensemble(); return JSON.stringify([liste, [...liste.ailleurs], demain, Array.from({ length: 30 }, (_, k) => aVenir(VENDREDI + 2 + k))]); };

describe('le trop-plein change de jour', () => {
  it('une semaine entière trop pleine : chaque J a une heure, une seule fois, jamais après l\'heure de fin plus 15 min', async () => {
    const s = await ouvrir(PLEIN, PLEIN);
    a(s, VENDREDI, 9);
    for (let k = 0; k < 7; k++) for (const [i, r] of (k < 4 ? [7, 7, 14, 14, 3, 3] as const : [7, 7, 14, 14, 30, 30] as const).entries()) await cours(s, `c${k}${i}`, r, VENDREDI + k);
    expect(verifie(s)).toBe(0);
    const deplaces = [...s.tableau.ensemble().liste.ailleurs].filter(([, x]) => 'jour' in x).length;
    expect(deplaces).toBeGreaterThan(42);
    // Rien n'est écrit : chaque J garde sa date d'origine.
    for (const l of s.tableau.toutes()) expect(s.tableau.vue(l).etat.cases.map((c) => c.date)).toEqual(RANGS.map((r) => l.j0 + r));
  });
  it('un jour de repos au milieu : rien ce jour-là, tout a une heure autour', async () => {
    const s = await ouvrir(PLEIN, PLEIN);
    a(s, VENDREDI, 9);
    for (let k = 0; k < 6; k++) for (const [i, r] of ([7, 14, k < 4 ? 3 : 30, 7] as const).entries()) await cours(s, `c${k}${i}`, r, VENDREDI + k);
    repos(s, LUNDI);
    expect(verifie(s)).toBe(0);
    const x = s.tableau.ensemble().aVenir(LUNDI);
    expect([x.places, x.autres]).toEqual([[], []]);
    annuler(s, LUNDI);
    expect(verifie(s)).toBe(0);
    expect(s.tableau.ensemble().aVenir(LUNDI).places.length).toBeGreaterThan(0);
  });
  it('un J avancé : le jour qui finit le plus tôt, 2 jours avant au plus, avec la mention de sa date ; fait en avance, ses dates ne changent pas', async () => {
    const s = await ouvrir(PLEIN, PLEIN);
    a(s, VENDREDI, 9);
    for (let i = 0; i < 5; i++) await cours(s, `d${i}`, 7, DIMANCHE); // 5 h pour 4 h
    for (let i = 0; i < 4; i++) for (const k of [1, 2, 3]) await cours(s, `p${k}${i}`, 14, DIMANCHE + k); // les trois jours d'après sont pleins
    const avance = [0, 1, 2, 3, 4].map((i) => `d${i}:7`).filter((id) => jourDe(s, id) !== DIMANCHE);
    expect(avance.map((id) => jourDe(s, id))).toEqual([VENDREDI]);
    const e = s.tableau.liste().aujourdhui.find((x) => x.id === avance[0])!;
    expect(e).toMatchObject({ avance: true, date: DIMANCHE, retard: 0 });
    expect(verifie(s)).toBe(0);
    expect(await s.tableau.fait(e.ligne.id, 7, 67)).toHaveLength(1);
    expect(s.tableau.vue(e.ligne).etat).toMatchObject({ suivant: { r: 14, date: DIMANCHE + 7 } });
  });
  it('un J0 impossible à placer : premier le lendemain, son J1 au plus tôt le jour d\'après ; un J1 n\'est jamais avancé', async () => {
    const s = await ouvrir([h(14, 20)], [h(14, 20)]);
    a(s, VENDREDI, 9);
    journee(s, SAMEDI).occupes = [{ id: 'o', debut: 14 * 60, fin: 19.5 * 60, type: 'cours' }];
    await cours(s, 'x', 0, SAMEDI).catch(() => null); // un J0 ne s'ajoute pas pour demain
    a(s, SAMEDI, 9);
    await cours(s, 'x', 0, SAMEDI);
    await cours(s, 'y', 7, SAMEDI);
    const { demain, aVenir } = s.tableau.ensemble();
    expect(demain.aujourdhui[0]).toMatchObject({ id: 'x:0', place: { debut: 14 * 60 } });
    expect(demain.aujourdhui.map((e) => e.id)).not.toContain('x:1');
    expect(aVenir(LUNDI).places.map((p) => p.prevue.id)).toContain('x:1');
    expect(verifie(s)).toBe(0);
  });
  it('pas de place avant le J suivant du même cours : regroupé avec lui, on enlève du travail', async () => {
    const s = await ouvrir([h(14, 15)], [h(14, 15)]);
    a(s, VENDREDI, 9);
    await cours(s, 'x', 3, VENDREDI + 1);
    for (let k = 0; k < 9; k++) await cours(s, `p${k}`, k < 7 ? 7 : 14, VENDREDI + k);
    const x = s.tableau.ensemble().liste.ailleurs.get('x:3');
    expect(x === undefined || 'avec' in x ? x : null).toEqual({ avec: 'x:7' });
  });
  it('stable : rouvert, relu, le même plan ; à minuit, ce qui était annoncé pour demain est ce que je vois', async () => {
    const s = await ouvrir(PLEIN, PLEIN);
    a(s, VENDREDI, 9);
    for (let k = 0; k < 7; k++) for (const [i, r] of ([7, 14, k < 4 ? 3 : 30, 7, 14] as const).entries()) await cours(s, `c${k}${i}`, r, VENDREDI + k);
    journee(s, VENDREDI).occupes = [{ id: 'o', debut: 14 * 60, fin: 18 * 60, type: 'cours' }]; // rien de possible ce jour-là : ce qui en vient est ailleurs
    const avant = photo(s);
    expect(photo(s)).toBe(avant);
    await s.tableau.recharger();
    expect(photo(s)).toBe(avant);
    const annonce = new Map([...s.tableau.ensemble().liste.ailleurs].filter(([, x]) => 'jour' in x && x.jour > VENDREDI && x.jour < VENDREDI + 10));
    expect(verifie(s)).toBe(0);
    a(s, SAMEDI, 9);
    const { ailleurs } = s.tableau.ensemble().liste;
    const change = [...annonce].filter(([id, x]) => JSON.stringify(ailleurs.get(id)) !== JSON.stringify(x)).map(([id]) => id);
    expect(annonce.size).toBeGreaterThan(25);
    expect(change).toEqual([]);
  });
});
