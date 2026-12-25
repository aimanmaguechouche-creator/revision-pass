// Étape 13, « Jour de repos » (domain/repos.ts, services/tableau.ts). Cours et horaires inventés.
import { describe, expect, it } from 'vitest';
import { idJ, RANGS, type Rang, type Ressenti } from '../src/domain/methodeJ';
import { copieJour, journeeVide, lireJournee, type Journee, type ReglagesPlages } from '../src/domain/plages';
import { jourDe } from '../src/domain/revision';
import type { Cible } from '../src/domain/seance';
import type { ListeJour } from '../src/services/tableau';
import { h } from './aides/plan';
import { site } from './aides/site';

const VENDREDI = jourDe('2027-01-15')!, SAMEDI = VENDREDI + 1, DIMANCHE = VENDREDI + 2, LUNDI = VENDREDI + 3;
type Site = Awaited<ReturnType<typeof site>>;
const a = (s: Site, jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
async function ouvrir(semaine = [h(14, 20)], weekend = [h(10, 13)]): Promise<Site> {
  const s = await site({ fichiers: [], tableau: true });
  const plages: ReglagesPlages = { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, (_, k) => copieJour({ plages: k < 5 ? semaine : weekend })) }], cours: Array.from({ length: 7 }, () => false) };
  Object.assign(s.e, { plages, vacances: [], anatomie: 0 });
  a(s, VENDREDI, 13);
  return s;
}
const journee = (s: Site, n: number): Journee => { const j = s.e.journees.get(n) ?? journeeVide(); s.e.journees.set(n, j); return j; };
const repos = (s: Site, ...l: number[]): void => { for (const n of l) journee(s, n).repos = true; };
const annuler = (s: Site, ...l: number[]): void => { for (const n of l) delete journee(s, n).repos; };
// Un cours dont le J`r` tombe à cette date ; les J d'avant sont faits à la leur (`sauf` : pas faits).
const cours = (s: Site, id: string, r: Rang, date: number, x: { s?: Ressenti; sauf?: Rang[]; m?: 'bca' | 'anat-tronc' } = {}) => s.tableau.ajouter({ id, m: x.m ?? 'bca', chapitre: null, titre: `Cours ${id}`, j0: date - r, plage: null, dif: 'moyen', long: 'moyenne', reponses: Object.fromEntries(RANGS.filter((y) => y < r && !x.sauf?.includes(y)).map((y) => [y, x.s ?? 67])) });
const ids = (x: ListeJour): string[] => x.aujourdhui.map((e) => `${e.id}${e.avance ? ' avancé' : ''}`).sort();
const avances = (s: Site): string[] => s.tableau.liste().aujourdhui.filter((e) => e.avance).map((e) => e.id).sort();
const indicatifs = (s: Site, jour: number): string[] => { const x = s.tableau.aVenir(jour); return [...x.places.map((p) => p.prevue.id), ...x.journee.map((p) => p.id)]; };
const enBase = async (s: Site) => JSON.stringify([await s.base.lireTout('lignes'), await s.base.lireTout('jours'), await s.base.lireTout('seances')]);
const cible = (j: string): Cible => ({ g: 'j', m: 'bca', c: null, p: null, j });
const rien = (x: ListeJour) => [x.repos, x.places, x.aujourdhui, x.sansPlace, x.repousses, x.notables, x.retires];
const RIEN = [true, [], [], [], [], [], { cartes: 0, anatomie: 0, eclair: 0 }];
// Un J le vendredi, deux le samedi, deux le dimanche, un le lundi.
async function semaine(plages = [h(14, 20)]): Promise<Site> {
  const s = await ouvrir(plages);
  await cours(s, 'v', 7, VENDREDI);
  for (const x of ['s1', 's2']) await cours(s, x, 7, SAMEDI);
  for (const x of ['d1', 'd2']) await cours(s, x, 14, DIMANCHE);
  await cours(s, 'l', 7, LUNDI);
  return s;
}

describe('la veille du repos', () => {
  it.each([
    ['samedi seul', [SAMEDI], VENDREDI, ['s1:7', 's2:7']],
    ['samedi et dimanche', [SAMEDI, DIMANCHE], VENDREDI, ['d1:14', 'd2:14', 's1:7', 's2:7']],
    ['dimanche seul : la veille est le samedi', [DIMANCHE], SAMEDI, ['d1:14', 'd2:14']],
  ] as const)('%s : ses J sont avancés, dans mes plages, après ceux du jour', async (_nom, jours, veille, attendu) => {
    const s = await semaine();
    s.e.plages.periodes[0]!.jours[5] = { plages: [h(9, 18)] };
    a(s, veille, 8);
    const avant = await enBase(s);
    const sans = s.tableau.liste();
    expect(avances(s)).toEqual([]);
    repos(s, ...jours);
    const x = s.tableau.liste();
    expect(avances(s)).toEqual(attendu);
    // Personne ne bouge ni ne perd sa place : les avancés viennent après.
    expect(x.aujourdhui.slice(0, sans.aujourdhui.length).map((e) => [e.id, e.place])).toEqual(sans.aujourdhui.map((e) => [e.id, e.place]));
    expect([x.sansPlace, x.repousses, x.notables]).toEqual([[], [], []]);
    const fin = s.e.plages.periodes[0]!.jours[veille - VENDREDI + 4]!.plages.at(-1)!.fin;
    expect(Math.max(...x.places.map((p) => p.fin))).toBeLessThanOrEqual(fin);
    expect(await enBase(s)).toBe(avant); // rien n'est écrit dans les J
    expect(s.tableau.liste()).toEqual(x);
    await s.tableau.recharger(); // app rouverte
    expect(s.tableau.liste()).toEqual(x);
    for (const n of jours) expect(indicatifs(s, n)).toEqual([]);
  });
  it('vendredi presque plein : il prend ce qui tient, le reste passe au premier jour travaillé, sans doublon ni perte', async () => {
    const s = await semaine([h(14, 17)]); // un J du jour, puis la place d'un seul autre, pause comprise
    repos(s, SAMEDI, DIMANCHE);
    const x = s.tableau.liste();
    expect([ids(x).length, avances(s).length, x.sansPlace]).toEqual([2, 1, []]);
    const partis = avances(s);
    const lundi = indicatifs(s, LUNDI);
    expect(lundi[0]).toBe('l:7'); // ceux du jour d'abord
    expect([...lundi, ...partis].sort()).toEqual(['d1:14', 'd2:14', 'l:7', 's1:7', 's2:7']);
  });
  it('vendredi plein : rien n\'est avancé, personne n\'y perd sa place', async () => {
    const s = await semaine([h(14, 15.25)]);
    await cours(s, 'v2', 7, VENDREDI);
    const sans = s.tableau.liste();
    expect(sans.sansPlace).toHaveLength(1);
    repos(s, SAMEDI, DIMANCHE);
    const x = s.tableau.liste();
    expect([x.aujourdhui, x.sansPlace, x.notables]).toEqual([sans.aujourdhui, sans.sansPlace, []]);
    expect(indicatifs(s, LUNDI).sort()).toEqual(['d1:14', 'd2:14', 'l:7', 's1:7', 's2:7']);
  });
  it('un J sans place à cause de la limite de rattrapage : rien n\'est avancé', async () => {
    const s = await semaine();
    s.e.limite = 0;
    await cours(s, 'r', 7, VENDREDI - 2);
    repos(s, SAMEDI);
    expect(s.tableau.liste().sansPlace.map((e) => e.id)).toEqual(['r:7']);
    expect(avances(s)).toEqual([]);
  });
  it('réserve pour les J0 encore à placer : elle garde sa place', async () => {
    const s = await semaine([h(14, 18)]);
    s.e.plages.cours[4] = true;
    repos(s, SAMEDI, DIMANCHE);
    const reserve = () => s.tableau.liste().places.filter((p) => p.genre === 'reserve').reduce((t, p) => t + p.fin - p.debut, 0);
    expect([reserve(), avances(s)]).toEqual([150, []]); // 1 h + 2 h 30 et une pause : plus de place
    a(s, VENDREDI, 15); // la réserve s'arrête à 15 h
    expect([reserve(), avances(s).length]).toEqual([0, 1]);
  });
  it('jamais un J0, un J1, un J regroupé, ni un cours déjà travaillé ou à travailler ce jour-là', async () => {
    const s = await ouvrir();
    await cours(s, 'j1', 1, SAMEDI); // J0 vendredi, à faire
    await cours(s, 'j3', 3, DIMANCHE); // son J1 est le vendredi : à faire, puis fait
    await cours(s, 'rate', 14, SAMEDI, { sauf: [7] }); // J7 raté : à faire vendredi
    await cours(s, 'ok', 7, SAMEDI);
    repos(s, SAMEDI, DIMANCHE);
    expect(avances(s)).toEqual(['ok:7']);
    expect(await s.tableau.fait('j1', 0, 67)).not.toBeNull();
    expect(await s.tableau.fait('j3', 1, 67)).not.toBeNull();
    expect(await s.tableau.fait('rate', 7, 67)).not.toBeNull();
    expect(avances(s)).toEqual(['ok:7']);
    expect(await s.tableau.fait('j3', 3, 67)).toBeNull(); // jamais proposé : jamais accepté
  });
  it('marche avec l\'équilibrage coupé ou activé, de la même façon', async () => {
    const s = await semaine(), t = await semaine();
    t.e.equilibre = true;
    repos(s, SAMEDI, DIMANCHE); repos(t, SAMEDI, DIMANCHE);
    expect(ids(s.tableau.liste())).toEqual(ids(t.tableau.liste()));
    expect(avances(s)).toHaveLength(4);
  });
  it('la veille de la veille : « demain » montre déjà les J que le vendredi prendra, et lundi ne les montre pas une deuxième fois', async () => {
    const s = await semaine([h(14, 17)]);
    a(s, VENDREDI - 1, 13);
    repos(s, SAMEDI, DIMANCHE);
    const demain = s.tableau.demain();
    expect(ids(demain)).toHaveLength(2);
    const lundi = indicatifs(s, LUNDI);
    expect([...lundi, ...ids(demain).map((x) => x.replace(' avancé', ''))].sort()).toEqual(['d1:14', 'd2:14', 'l:7', 's1:7', 's2:7', 'v:7']);
    a(s, VENDREDI, 8);
    expect(ids(s.tableau.liste())).toEqual(ids(demain));
  });
  it('le vendredi soir, une fois mes plages finies : rien n\'est ajouté, tout passe après', async () => {
    const s = await semaine();
    await s.tableau.fait('v', 7, 67);
    a(s, VENDREDI, 20.5);
    repos(s, SAMEDI, DIMANCHE);
    expect([ids(s.tableau.liste()), s.tableau.liste().notables]).toEqual([[], []]);
    expect(indicatifs(s, LUNDI).sort()).toEqual(['d1:14', 'd2:14', 'l:7', 's1:7', 's2:7']);
  });
  it('vendredi en vacances ou en repos lui-même : rien n\'est avancé, rien ne casse', async () => {
    const s = await semaine();
    s.e.vacances = [[VENDREDI, VENDREDI]];
    repos(s, SAMEDI, DIMANCHE);
    expect(s.tableau.liste()).toMatchObject({ vacances: true, repos: false, aujourdhui: [] });
  });
  it('seulement le samedi et le dimanche : la même note un autre jour ne compte pas ; pendant les vacances, ce sont les vacances', async () => {
    const s = await semaine();
    repos(s, VENDREDI, LUNDI);
    expect([s.tableau.liste().repos, ids(s.tableau.liste())]).toEqual([false, ['v:7']]);
    s.e.vacances = [[SAMEDI, DIMANCHE]];
    repos(s, SAMEDI, DIMANCHE);
    expect(avances(s)).toEqual([]);
    expect(s.tableau.demain()).toMatchObject({ vacances: true, repos: false });
  });
});

describe('un J avancé avant le repos', () => {
  it.each([['J3 du samedi', 3, SAMEDI, VENDREDI], ['J3 du dimanche, dimanche seul en repos', 3, DIMANCHE, SAMEDI], ['J7 du dimanche, avancé de deux jours', 7, DIMANCHE, VENDREDI], ['J14 du dimanche', 14, DIMANCHE, VENDREDI]] as const)('%s : les J suivants gardent leur date, ni regroupement ni renfort ; « Annuler » remet tout', async (_n, r, date, veille) => {
    const s = await ouvrir();
    a(s, veille, 9);
    await cours(s, 'x', r, date);
    repos(s, ...[SAMEDI, DIMANCHE].filter((n) => n > veille));
    expect(s.tableau.liste().aujourdhui).toMatchObject([{ id: idJ('x', r), avance: true, date, retard: 0, regroupes: [], groupe: 4 }]);
    const avant = await enBase(s), etat = JSON.stringify(s.tableau.vue(s.tableau.ligne('x')!).etat);
    const ecrits = (await s.tableau.fait('x', r, 67))!;
    expect(ecrits).toHaveLength(1);
    expect(ecrits[0]).toMatchObject({ id: idJ('x', r), etat: 'fait', d: veille });
    const suivants = RANGS.filter((y) => y > r);
    for (let d = veille; d < date - r + (suivants[0] ?? 40); d++) {
      a(s, d, 9);
      const e = s.tableau.vue(s.tableau.ligne('x')!).etat;
      expect([e.seance, e.renfort, e.suivant]).toEqual([null, null, suivants.length ? { r: suivants[0], date: date - r + suivants[0]! } : null]);
      expect(e.cases.map((c) => c.date)).toEqual(RANGS.map((y) => date - r + y));
    }
    a(s, veille, 9);
    await s.tableau.annuler('x', idJ('x', r));
    expect(await enBase(s)).toBe(avant);
    expect(JSON.stringify(s.tableau.vue(s.tableau.ligne('x')!).etat)).toBe(etat);
    expect(avances(s)).toEqual([idJ('x', r)]);
  });
  it('pas fait le vendredi : il revient après le repos, à faire normalement, « reporté » et non « en retard »', async () => {
    const s = await semaine();
    repos(s, SAMEDI, DIMANCHE);
    expect(avances(s)).toHaveLength(4);
    await s.tableau.fait('v', 7, 67);
    s.e.limite = 240; // les quatre J du week-end ; la limite habituelle : plus bas
    a(s, LUNDI, 13);
    const x = s.tableau.liste();
    expect(ids(x)).toEqual(['d1:14', 'd2:14', 'l:7', 's1:7', 's2:7']);
    expect(x.aujourdhui.map((e) => e.id)[0]).toBe('l:7'); // l'ordre habituel
    for (const e of x.aujourdhui.filter((y) => y.id !== 'l:7')) expect([e.groupe, e.regroupes, s.tableau.reporte(e)]).toEqual([5, [], true]);
    expect(s.tableau.reporte(x.aujourdhui[0]!)).toBe(false);
    expect(await s.tableau.fait('s1', 7, 67)).toHaveLength(1); // ni regroupement, ni renfort
    a(s, LUNDI + 1, 13); // un jour travaillé est passé : un retard comme un autre
    expect(s.tableau.liste().aujourdhui.filter((e) => s.tableau.reporte(e))).toEqual([]);
  });
  it('un retard d\'avant le repos reste un retard', async () => {
    const s = await ouvrir();
    await cours(s, 'x', 7, VENDREDI);
    repos(s, SAMEDI, DIMANCHE);
    a(s, LUNDI, 13);
    expect(s.tableau.liste().aujourdhui.map((e) => [e.id, e.retard, s.tableau.reporte(e)])).toEqual([['x:7', 3, false]]);
  });
  it('limite de rattrapage : celle de tous les jours, et rien ne se perd', async () => {
    const s = await semaine();
    repos(s, SAMEDI, DIMANCHE);
    s.e.limite = 120;
    a(s, LUNDI, 13);
    const x = s.tableau.liste();
    expect([ids(x).length, x.sansPlace.length]).toEqual([3, 3]); // celui du lundi et deux en retard ; les quatre du week-end et celui du vendredi attendaient
  });
  it('il ne tient plus le soir : à part, encore notable, et « Saisie du soir » le note', async () => {
    const s = await semaine();
    repos(s, SAMEDI, DIMANCHE);
    s.tableau.liste();
    a(s, VENDREDI, 22);
    expect(s.tableau.liste().notables.map((e) => e.id).sort()).toEqual(['d1:14', 'd2:14', 's1:7', 's2:7']);
    await s.tableau.recharger();
    expect(s.tableau.liste().notables).toHaveLength(4);
    expect(await s.tableau.saisir([{ id: 'd1', r: 14, renfort: false, s: 67 }])).toBe(1);
    expect(await s.base.lire('jours', 'd1:14')).toMatchObject({ etat: 'fait', d: VENDREDI });
    expect(s.tableau.liste().notables.map((e) => e.id).sort()).toEqual(['d2:14', 's1:7', 's2:7']);
  });
  it('commencé le vendredi pour le dimanche, app fermée, plan perdu : il se reprend, ce soir ou pendant le repos', async () => {
    const s = await semaine();
    repos(s, SAMEDI, DIMANCHE);
    a(s, VENDREDI, 14);
    s.tableau.liste();
    const x = (await s.revision.commencer(cible('d1:14')))!;
    expect(x.j).toBe('d1:14');
    s.e.garde = [];
    await s.relire();
    expect(s.tableau.liste().aujourdhui.find((e) => e.id === 'd1:14')).toMatchObject({ commence: true, avance: true });
    a(s, SAMEDI, 11);
    expect(s.tableau.liste().facultatif.find((e) => e.id === 'd1:14')).toMatchObject({ commence: true });
    await s.revision.relire(x.id); s.e.t += 20 * 60_000;
    expect((await s.revision.relu(x.id))!.fin).not.toBeNull();
    expect(await s.base.lire('jours', 'd1:14')).toMatchObject({ etat: 'fait', d: SAMEDI });
  });
});

describe('le jour de repos', () => {
  it('rien dans la journée : ni J, ni renfort, ni cartes, ni anatomie, ni J éclair, ni réserve ; mais je peux avancer si je veux', async () => {
    const s = await semaine();
    s.e.plages.cours[5] = true; s.e.anatomie = 15;
    (s.tableau as unknown as { d: { eclair: () => boolean; dues: () => unknown[] } }).d.eclair = () => true;
    a(s, SAMEDI, 9);
    expect(s.tableau.liste().places.map((p) => p.genre)).toContain('eclair');
    repos(s, SAMEDI, DIMANCHE);
    const x = s.tableau.liste();
    expect(rien(x)).toEqual(RIEN);
    expect(x.facultatif.map((e) => e.id).sort()).toEqual(['s1:7', 's2:7', 'v:7']);
    expect(rien(s.tableau.demain())).toEqual(RIEN);
    expect(rien(s.tableau.liste(DIMANCHE))).toEqual(RIEN);
    expect(await s.tableau.fait('s1', 7, 67)).toHaveLength(1);
    expect(s.tableau.liste().facultatif.map((e) => e.id).sort()).toEqual(['s2:7', 'v:7']);
    // Lundi : ce qui reste, une seule fois, après ceux du jour.
    expect(indicatifs(s, LUNDI)).toEqual(['l:7', 's2:7', 'd1:14', 'd2:14']);
  });
  it('choisi le samedi matin, un J du samedi déjà fait, un autre commencé : rien n\'est perdu', async () => {
    const s = await semaine();
    a(s, SAMEDI, 10);
    s.tableau.liste();
    await s.tableau.fait('s1', 7, 67);
    const x = (await s.revision.commencer(cible('s2:7')))!;
    repos(s, SAMEDI, DIMANCHE);
    expect(rien(s.tableau.liste())).toEqual(RIEN);
    expect(s.tableau.liste().facultatif.find((e) => e.id === 's2:7')).toMatchObject({ commence: true });
    expect(await s.base.lire('jours', 's1:7')).toMatchObject({ etat: 'fait', d: SAMEDI });
    await s.revision.relire(x.id); s.e.t += 20 * 60_000;
    expect((await s.revision.relu(x.id))!.fin).not.toBeNull();
    expect(await s.base.lire('jours', 's2:7')).toMatchObject({ etat: 'fait', d: SAMEDI });
  });
  it('un renfort du samedi passe après ; un J1 du samedi aussi, jamais avancé', async () => {
    const s = await ouvrir();
    await cours(s, 'j', 7, VENDREDI - 2, { sauf: [3] });
    a(s, VENDREDI - 2, 13);
    await s.tableau.fait('j', 7, 67); // regroupe le J3 : un renfort le samedi
    await cours(s, 'u', 0, VENDREDI - 2);
    a(s, VENDREDI, 13);
    await cours(s, 'n', 0, VENDREDI);
    await s.tableau.fait('n', 0, 67);
    await s.tableau.fait('u', 0, 67);
    repos(s, SAMEDI, DIMANCHE);
    expect(avances(s)).toEqual([]);
    expect(indicatifs(s, LUNDI)).toEqual(expect.arrayContaining(['j:R7', 'n:3'])); // J1 du samedi : regroupé avec le J3 du lundi
    a(s, LUNDI, 13);
    expect(ids(s.tableau.liste())).toEqual(expect.arrayContaining(['j:R7', 'n:3']));
  });
  it('« Occupé » reste ; ce que le site annonce avant de valider : J, renforts et durée de ces jours-là', async () => {
    const s = await semaine();
    expect(s.tableau.prevusLe([SAMEDI])).toEqual({ j: 2, renforts: 0, minutes: 120 });
    expect(s.tableau.prevusLe([SAMEDI, DIMANCHE])).toEqual({ j: 4, renforts: 0, minutes: 240 });
    repos(s, SAMEDI, DIMANCHE);
    expect(s.tableau.prevusLe([SAMEDI, DIMANCHE])).toEqual({ j: 4, renforts: 0, minutes: 240 });
    a(s, SAMEDI, 9);
    await s.tableau.fait('s1', 7, 67);
    expect(s.tableau.prevusLe([SAMEDI, DIMANCHE])).toEqual({ j: 4, renforts: 0, minutes: 240 }); // v, en retard, attend aussi
  });
  it('l\'alerte « Ton retard monte » : le week-end de repos ne la déclenche pas', async () => {
    const faire = async (avecRepos: boolean) => {
      const s = await ouvrir();
      await cours(s, 'x', 7, VENDREDI - 7); // un J en attente le dimanche d'avant, deux de plus après le repos
      await cours(s, 'y', 7, SAMEDI); await cours(s, 'z', 7, DIMANCHE);
      for (const l of s.tableau.toutes()) (l as { cree: number }).cree = 0; // dans le tableau depuis longtemps
      if (avecRepos) repos(s, SAMEDI, DIMANCHE);
      a(s, LUNDI, 13);
      return s.tableau.retard().monte;
    };
    expect([await faire(false), await faire(true)]).toEqual([true, false]);
  });
});

describe('repos annulé : tout redevient comme avant', () => {
  it.each([['avant', VENDREDI, 13], ['pendant, le samedi', SAMEDI, 9], ['pendant, le dimanche', DIMANCHE, 9]] as const)('%s', async (_n, jour, heure) => {
    const s = await semaine(), t = await semaine();
    a(s, jour, heure); a(t, jour, heure);
    repos(s, SAMEDI, DIMANCHE);
    s.tableau.liste(); s.tableau.demain();
    annuler(s, ...[SAMEDI, DIMANCHE].filter((n) => n >= jour));
    for (const x of [s, t]) x.tableau.liste();
    expect(s.tableau.liste()).toEqual(t.tableau.liste());
    expect(s.tableau.demain()).toEqual(t.tableau.demain());
    for (let d = VENDREDI + 2; d < VENDREDI + 40; d++) if (d > jour + 1) expect(s.tableau.aVenir(d)).toEqual(t.tableau.aVenir(d));
    expect(s.e.garde).toEqual(t.e.garde);
    expect(await enBase(s)).toBe(await enBase(t));
  });
  it('un J avancé déjà fait reste fait', async () => {
    const s = await semaine();
    repos(s, SAMEDI, DIMANCHE);
    s.tableau.liste();
    await s.tableau.fait('d1', 14, 67);
    annuler(s, SAMEDI, DIMANCHE);
    expect(ids(s.tableau.liste())).toEqual(['v:7']);
    expect(await s.base.lire('jours', 'd1:14')).toMatchObject({ etat: 'fait', d: VENDREDI });
    expect(indicatifs(s, DIMANCHE)).toEqual(['d2:14']);
  });
});

it('sans aucun jour de repos : exactement les plans d\'avant', async () => {
  const s = await semaine();
  const x = JSON.stringify([s.tableau.liste(), s.tableau.demain(), s.e.garde]);
  expect(x).not.toContain('"repos":true');
  expect(s.e.garde[0]).not.toHaveProperty('avances');
  expect(s.e.garde[0]!.cle).toBe(JSON.stringify(JSON.parse(s.e.garde[0]!.cle))); // la même clé qu'avant : le plan gardé reste valable
});
it('dernier week-end avant le 19 avril : ce qui ne tient pas la veille n\'aurait plus de jour, le site le sait', async () => {
  const s = await ouvrir();
  expect(s.tableau.apresRepos([SAMEDI, DIMANCHE])).toBe(LUNDI);
  expect(s.tableau.apresRepos([SAMEDI])).toBe(DIMANCHE);
  s.e.vacances = [[LUNDI, LUNDI + 6]];
  expect(s.tableau.apresRepos([SAMEDI, DIMANCHE])).toBe(LUNDI + 7);
  expect(s.tableau.apresRepos([jourDe('2027-04-17')!, jourDe('2027-04-18')!])).toBeNull();
});

describe('défauts trouvés à la relecture', () => {
  it('repos suivi de vacances : ses J sont montrés une seule fois, le premier jour après les vacances', async () => {
    const s = await semaine();
    a(s, VENDREDI - 3, 13);
    s.e.vacances = [[DIMANCHE, DIMANCHE + 7]];
    repos(s, SAMEDI);
    for (let d = SAMEDI; d <= DIMANCHE + 7; d++) expect(indicatifs(s, d)).toEqual([]);
    expect(indicatifs(s, DIMANCHE + 8)).toEqual(expect.arrayContaining(['s1:7', 's2:7']));
    expect(indicatifs(s, DIMANCHE + 9)).not.toEqual(expect.arrayContaining(['s1:7']));
  });
  it('équilibrage activé : le repos annulé ne laisse aucun J « avancé » à noter', async () => {
    const s = await semaine(), t = await semaine();
    for (const x of [s, t]) { x.e.equilibre = true; x.tableau.liste(); }
    repos(s, SAMEDI, DIMANCHE);
    expect(avances(s)).toHaveLength(4);
    annuler(s, SAMEDI, DIMANCHE);
    expect(s.tableau.liste()).toEqual(t.tableau.liste());
    await s.tableau.recharger();
    expect(s.tableau.liste()).toEqual(t.tableau.liste());
  });
  it('le samedi, veille d\'un dimanche de repos : un J du dimanche déjà avancé n\'est annoncé qu\'une fois', async () => {
    const s = await semaine();
    s.e.plages.periodes[0]!.jours[5] = { plages: [h(9, 18)] };
    await s.tableau.fait('v', 7, 67);
    a(s, SAMEDI, 8);
    repos(s, DIMANCHE);
    expect(avances(s)).toEqual(['d1:14', 'd2:14']);
    expect(s.tableau.prevusLe([SAMEDI, DIMANCHE])).toEqual({ j: 4, renforts: 0, minutes: 240 });
  });
});

describe('réglage « journee:<date> »', () => {
  it('une ancienne valeur se lit comme avant ; une valeur bizarre n\'est pas un repos', () => {
    const avant = { occupes: [], finis: {}, matin: 600, soir: ['x:0'] };
    expect(JSON.stringify(lireJournee(avant))).toBe(JSON.stringify(avant));
    expect(lireJournee({ ...avant, repos: true })).toEqual({ ...avant, repos: true });
    for (const repos of [false, 'oui', 1, null]) expect(lireJournee({ ...avant, repos })).toEqual(avant);
  });
});
