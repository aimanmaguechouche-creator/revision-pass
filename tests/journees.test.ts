// Étape 13 : plusieurs journées de suite avec le vrai tableau (services/tableau.ts) et la vraie base. Horaires et cours inventés.
import { plagesDuSite, verifierEnsemble } from './aides/ensemble';
import { describe, expect, it } from 'vitest';
import type { Ressenti } from '../src/domain/methodeJ';
import { copieJour, idJournee, journeeVide, lireJournee, lireReglagesPlages, type Bloc, type Journee, type ReglagesPlages, type TypeBloc } from '../src/domain/plages';
import { blocDe, changerRepos } from '../src/domain/repos';
import { jourDe, jourRevision } from '../src/domain/revision';
import type { ListeJour } from '../src/services/tableau';
import { hasard } from './aides/hasard';
import { Monde } from './aides/monde';
import { h } from './aides/plan';
import { site } from './aides/site';

const J = (iso: string): number => jourDe(iso)!;
const LUNDI = J('2027-01-11');
const plages = (semaine = [h(14, 20)], we = [h(10, 13)]): ReglagesPlages => ({ periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, (_, k) => copieJour({ plages: k < 5 ? semaine : we })) }], cours: [true, true, true, true, false, false, false] });
type Site = Awaited<ReturnType<typeof site>>;
const ouvrir = async (p = plages()): Promise<Site> => { const s = await site({ fichiers: [], tableau: true }); s.e.plages = p; s.e.vacances = []; s.e.anatomie = 0; a(s, LUNDI, 13); return s; };
const a = (s: Site, jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
const ajouter = async (s: Site, id: string, j0: number, x: { m?: 'bca' | 'anat-tronc'; long?: 'courte' | 'moyenne'; fin?: number; reponses?: Record<number, Ressenti> } = {}) => {
  const l = await s.tableau.ajouter({ id, m: x.m ?? 'bca', chapitre: null, titre: `Cours ${id}`, j0, plage: null, dif: 'moyen', long: x.long ?? 'moyenne', ...(x.fin ? { fin: x.fin } : {}), ...(x.reponses ? { reponses: x.reponses } : {}) });
  if (x.m === 'anat-tronc') await s.tableau.corriger(id, { dep: { valeur: j0 } }); // sa fiche est arrivée le jour du CM
  return l;
};
const jour = (s: Site, n: number): Journee => { const j = s.e.journees.get(n) ?? journeeVide(); s.e.journees.set(n, j); return j; };
const occuper = (s: Site, n: number, debut: number, fin: number, type: TypeBloc = 'cours'): Bloc => { const b = { id: `${n}-${debut}`, debut: debut * 60, fin: fin * 60, type }; jour(s, n).occupes.push(b); return b; };
const heures = (x: ListeJour): string[] => x.aujourdhui.map((e) => `${e.id} ${e.place.debut / 60}-${e.place.fin / 60}`);
// Tout ce qui ne doit jamais arriver, quel que soit le jour.
function verifier(s: Site, n: number, x: ListeJour): void {
  const l = x.places.filter((p) => p.genre !== 'reserve');
  for (const [i, p] of l.entries()) {
    for (const q of l.slice(i + 1)) expect(p.fin <= q.debut || q.fin <= p.debut, JSON.stringify([p, q])).toBe(true);
    for (const b of s.e.journees.get(n)?.occupes ?? []) { const fin = Math.min(b.fin, s.e.journees.get(n)!.finis[b.id] ?? Infinity) + (b.type === 'colle' ? 15 : 0); expect(p.fin <= b.debut || p.debut >= fin, JSON.stringify([p, b])).toBe(true); }
  }
  expect(x.places.filter((p) => p.genre === 'j').sort((p, q) => p.debut - q.debut).map((p) => p.id)).toEqual(x.aujourdhui.map((e) => e.id));
}

describe('jours de suite', () => {
  it('5 jours sans rien faire : le samedi reste dans les plages, J0 d\'abord, limite de rattrapage tenue', async () => {
    const s = await ouvrir();
    for (let k = 0; k < 5; k++) { a(s, LUNDI + k, 13); for (const c of ['x', 'y']) await ajouter(s, `${c}${k}`, LUNDI + k, { long: c === 'x' ? 'moyenne' : 'courte' }); verifier(s, LUNDI + k, s.tableau.liste()); }
    a(s, LUNDI + 5, 9);
    const x = s.tableau.liste();
    verifier(s, LUNDI + 5, x);
    expect(x.aujourdhui.length + x.sansPlace.length).toBe(10);
    expect(x.aujourdhui.every((e) => e.r === 0 && e.place.debut >= 10 * 60 && e.place.fin <= 13 * 60)).toBe(true);
    expect(x.aujourdhui.map((e) => e.ligne.j0 - LUNDI)).toEqual([0, 0]); // les plus anciens : 1 h 30 et 54 min, sur 3 h
    // Rien ne se perd : les autres sont encore là, et passent en premier le lundi suivant.
    for (const e of x.aujourdhui) await s.tableau.fait(e.ligne.id, 0, 67);
    a(s, LUNDI + 7, 13);
    const y = s.tableau.liste();
    verifier(s, LUNDI + 7, y);
    expect([...y.aujourdhui, ...y.sansPlace]).toHaveLength(10); // 8 J0 et 2 J1
    expect(y.aujourdhui.filter((e) => e.r === 0).length).toBeGreaterThanOrEqual(3);
  });
  it('démarrage, tout n\'est pas encore lu : le plan n\'est cherché qu\'une fois, suit mes changements, et rien n\'est gardé', async () => {
    const s = await ouvrir(), d = (s.tableau as unknown as { d: { pret?: () => boolean; garder?: (p: unknown) => void } }).d;
    for (let k = 0; k < 4; k++) await ajouter(s, `c${k}`, LUNDI - 4 + k, {});
    a(s, LUNDI, 13);
    const attendu = heures(s.tableau.liste());
    await s.tableau.recharger();
    (s.tableau as unknown as { plan: null }).plan = null;
    let cherches = 0, gardes = 0, pret = false;
    d.pret = () => pret; d.garder = () => { gardes++; };
    const t = s.tableau as unknown as { chercherPlan: (...x: unknown[]) => unknown }, vrai = t.chercherPlan.bind(s.tableau);
    t.chercherPlan = (...x) => { cherches++; return vrai(...x); };
    for (let k = 0; k < 5; k++) expect(heures(s.tableau.ensemble().liste)).toEqual(attendu);
    expect(cherches).toBeLessThanOrEqual(2); // avant : à chaque dessin
    occuper(s, LUNDI, 14, 16);
    expect(s.tableau.ensemble().liste.aujourdhui.every((e) => e.place.debut >= 16 * 60)).toBe(true);
    expect(gardes).toBe(0);
    pret = true;
    s.tableau.ensemble();
    expect(gardes).toBeGreaterThan(0);
  });
  it('TD ou colle ajouté au dernier moment sur un J déjà placé : le J se déplace, il ne se perd pas', async () => {
    const s = await ouvrir();
    await ajouter(s, 'c', LUNDI, {});
    a(s, LUNDI, 13.9);
    expect(heures(s.tableau.liste())).toEqual(['c:0 14-15.5']);
    occuper(s, LUNDI, 14, 15);
    expect(heures(s.tableau.liste())).toEqual(['c:0 15-16.5']);
    occuper(s, LUNDI, 15, 16, 'colle');
    expect(heures(s.tableau.liste())).toEqual(['c:0 16.25-17.75']);
    occuper(s, LUNDI, 16, 20);
    const x = s.tableau.liste();
    expect([x.aujourdhui, x.sansPlace.map((e) => e.id)]).toEqual([[], ['c:0']]);
  });
  it('semaine avec TD et 3 colles : 15 min de pause après chacune, aussi après « C\'est fini »', async () => {
    const s = await ouvrir();
    for (const [k, type] of [[0, 'colle'], [1, 'cours'], [2, 'colle'], [4, 'colle']] as const) occuper(s, LUNDI + k, 15, 17, type);
    for (let k = 0; k < 7; k++) {
      const n = LUNDI + k;
      a(s, n, k < 5 ? 13 : 9);
      if (k < 4) { await ajouter(s, `m${k}`, n); await ajouter(s, `n${k}`, n, { long: 'courte' }); }
      verifier(s, n, s.tableau.liste());
      const b = s.e.journees.get(n)?.occupes[0];
      if (b) { // fini une demi-heure plus tôt : les J remontent, après la pause
        a(s, n, 16.5);
        const avant = s.tableau.liste();
        jour(s, n).finis[b.id] = 16.5 * 60;
        const apres = s.tableau.liste();
        verifier(s, n, apres);
        const premier = (x: ListeJour): number => Math.min(...x.aujourdhui.map((e) => e.place.debut));
        expect(premier(avant)).toBe(b.type === 'colle' ? 17.25 * 60 : 17 * 60);
        expect(premier(apres)).toBe(b.type === 'colle' ? 16.75 * 60 : 16.5 * 60);
      }
      for (const e of s.tableau.liste().aujourdhui) await (e.renfort ? s.tableau.renfortFait(e.ligne.id, e.r) : s.tableau.fait(e.ligne.id, e.r, 67));
    }
  });
});

describe('le plan ne touche à rien', () => {
  it('placer tous les J, demain et les jours d\'après, ne change l\'état d\'aucun cours et n\'écrit rien', async () => {
    const s = await ouvrir();
    await ajouter(s, 'a', LUNDI - 7, { reponses: { 0: 67, 1: 67 } });
    await ajouter(s, 'b', LUNDI - 1, { reponses: { 0: 67 } });
    await ajouter(s, 'c', LUNDI);
    const photo = async () => JSON.stringify([await s.lignes(), await s.base.lireTout('lignes'), await s.base.lireTout('jours'), s.tableau.toutes().map((l) => s.tableau.vue(l).etat), (await s.base.lireMeta()).revisionLocale]);
    const avant = await photo();
    const x = s.tableau.liste();
    expect(x.aujourdhui.map((e) => e.id).sort()).toEqual(['a:7', 'b:1', 'c:0']); // J3 raté compris dans le J7, comme avant
    expect(s.tableau.demain().aujourdhui.map((e) => e.id)).toEqual(['c:1']);
    for (let n = LUNDI + 2; n < LUNDI + 40; n++) s.tableau.aVenir(n);
    s.tableau.retard();
    expect(await photo()).toBe(avant);
    expect(s.tableau.liste()).toEqual(x);
  });
  it('demain : ce qui n\'a pas de place aujourd\'hui y passe en premier, avec les cartes et la réserve de demain', async () => {
    const s = await ouvrir(plages([h(14, 15.6)]));
    await ajouter(s, 'a', LUNDI);
    await ajouter(s, 'b', LUNDI);
    expect(s.tableau.liste().sansPlace.map((e) => e.id)).toEqual(['b:0']);
    expect(heures(s.tableau.demain())).toEqual(['b:0 14-15.5']);
    expect(s.tableau.demain().sansPlace.map((e) => e.id)).toEqual(['a:1']); // le J1 de a suppose son J0 fait aujourd'hui
    expect(s.tableau.liste().sansPlace.map((e) => e.id)).toEqual(['b:0']);
  });
  it('plan gardé : quelques minutes de plus ne déplacent rien ; retrouvé à la réouverture ; J fait ou annulé : refait', async () => {
    const s = await ouvrir();
    await ajouter(s, 'a', LUNDI); await ajouter(s, 'b', LUNDI - 1, { reponses: { 0: 67 } });
    a(s, LUNDI, 14);
    const x = heures(s.tableau.liste());
    a(s, LUNDI, 14.1);
    expect(heures(s.tableau.liste())).toEqual(x);
    expect(s.e.garde).toHaveLength(1);
    await s.tableau.recharger(); // comme une réouverture : le plan est relu
    expect(heures(s.tableau.liste())).toEqual(x);
    a(s, LUNDI, 15);
    expect(heures(s.tableau.liste())[0]).toBe('a:0 15-16.5'); // une heure de retard : refait à partir de maintenant
    await s.tableau.fait('a', 0, 67);
    expect(heures(s.tableau.liste())).toEqual(['b:1 15-15.5']);
    await s.tableau.annuler('a', 'a:0');
    expect(s.tableau.liste().aujourdhui.map((e) => e.id)).toEqual(['a:0', 'b:1']);
  });
  it('plan d\'un autre jour, ou abîmé, dans la base : ignoré', async () => {
    const s = await ouvrir();
    await ajouter(s, 'a', LUNDI);
    const x = heures(s.tableau.liste());
    s.e.garde = [{ id: `plan:${LUNDI}`, jour: LUNDI } as never];
    await s.tableau.recharger();
    expect(heures(s.tableau.liste())).toEqual(x);
  });
});

describe('jours particuliers', () => {
  const reserve = (s: Site, n: number): boolean => s.tableau.liste(n).places.some((p) => p.genre === 'reserve');
  it('réserve pour les J0 : un jour de cours, jamais pendant la pause, les vacances, un jour férié ou avec « Pas de cours »', async () => {
    const s = await ouvrir();
    await ajouter(s, 'a', LUNDI);
    expect([LUNDI + 1, LUNDI + 4].map((n) => reserve(s, n))).toEqual([true, false]); // mardi ; vendredi : pas coché
    jour(s, LUNDI + 1).matin = 'aucun';
    expect(reserve(s, LUNDI + 1)).toBe(false);
    s.e.pause = [[LUNDI + 2, LUNDI + 2]];
    expect(reserve(s, LUNDI + 2)).toBe(false);
    s.e.vacances = [[LUNDI + 3, LUNDI + 3]];
    expect(reserve(s, LUNDI + 3)).toBe(false);
    a(s, J('2027-03-25'), 13);
    await ajouter(s, 'z', J('2027-03-25'));
    expect(reserve(s, J('2027-03-29'))).toBe(false); // lundi de Pâques
    expect(reserve(s, J('2027-03-30'))).toBe(true);
  });
  it('jour de CM d\'anatomie : son J0 le soir ; un J0 de l\'après-midi jamais avant la fin de son cours, même corrigée après coup', async () => {
    const p = plages([h(14, 18)]);
    p.periodes[0]!.jours[0] = { plages: [h(14, 18)], anatomie: { plages: [h(14, 17)], soir: h(18.5, 20.5) } };
    const s = await ouvrir(p);
    await ajouter(s, 'x', LUNDI, { m: 'anat-tronc', fin: 15 * 60 });
    await ajouter(s, 'c', LUNDI, { fin: 15 * 60 });
    expect(heures(s.tableau.liste())).toEqual(['c:0 15-16.5', 'x:0 18.5-20.5']);
    await s.tableau.corriger('c', { fin: 15 * 60 + 30 });
    expect(heures(s.tableau.liste())[0]).toBe('c:0 15.5-17');
    await s.tableau.corriger('c', { fin: null });
    expect(heures(s.tableau.liste())[0]).toBe('c:0 14-15.5');
    expect(s.tableau.ligne('c')).not.toHaveProperty('fin');
  });
  it('fin du cours tournée vite sur la roue des heures : la dernière gagne, même pendant une autre écriture ; lecture seule : jamais « Enregistré » à tort', async () => {
    const s = await ouvrir();
    await ajouter(s, 'c', LUNDI);
    await Promise.all([s.tableau.corriger('c', { dif: 'difficile' }), ...[14, 15, 16, 17].map((x) => s.tableau.fixerFin('c', x * 60))]);
    expect((await s.base.lire('lignes', 'c'))).toMatchObject({ dif: 'difficile', fin: 17 * 60 });
    expect(s.tableau.ligne('c')).toMatchObject({ dif: 'difficile', fin: 17 * 60 });
    await Promise.all([s.tableau.fixerFin('c', 18 * 60), s.tableau.fixerFin('c', null)]);
    expect(await s.base.lire('lignes', 'c')).not.toHaveProperty('fin');
    await expect(s.tableau.fixerFin('absent', 900)).rejects.toThrow(); // un échec ne bloque pas les suivants
    await s.tableau.fixerFin('c', 900);
    expect(s.tableau.ligne('c')).toMatchObject({ fin: 900 });
    (s.tableau as unknown as { d: { peutEcrire: () => boolean } }).d.peutEcrire = () => false;
    await expect(s.tableau.fixerFin('c', 960)).rejects.toThrow('ne peut pas être modifié');
    expect(await s.base.lire('lignes', 'c')).toMatchObject({ fin: 900 });
  });
  it('« Placer ce soir » : enregistré pour ce jour-là seulement', async () => {
    const s = await ouvrir(plages([h(14, 15)]));
    await ajouter(s, 'a', LUNDI);
    expect(s.tableau.liste().ceSoir).toEqual({ 'a:0': 15 * 60 });
    jour(s, LUNDI).soir = ['a:0'];
    expect(s.tableau.liste().aujourdhui).toMatchObject([{ id: 'a:0', place: { debut: 15 * 60, tard: true } }]);
    a(s, LUNDI + 1, 13);
    expect(s.tableau.liste().sansPlace.map((e) => e.id)).toEqual(['a:0']);
  });
});

it('ce que j\'ai saisi revient sur un iPad neuf ; le plan n\'est jamais dans la sauvegarde', async () => {
  const m = new Monde();
  const c = m.contexte('A');
  const dit = { occupes: [{ id: 'b1', debut: 840, fin: 900, type: 'colle' }], finis: { b1: 870 }, matin: 600, soir: ['x:0'], repos: true };
  const p = plages([h(14, 17), h(18, 20)]);
  p.periodes[0]!.jours[1]!.anatomie = { plages: [h(14, 17)], soir: h(18, 20) };
  await c.base.ecrire([
    { store: 'reglages', put: { id: 'plages', valeur: p } }, { store: 'reglages', put: { id: idJournee(LUNDI), valeur: dit } }, { store: 'reglages', put: { id: idJournee(LUNDI + 1), valeur: { ...journeeVide(), matin: 'aucun' } } },
    { store: 'lignes', put: { id: 'x', m: 'bca', c: null, titre: 'Cours x', j0: LUNDI, pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: 1, fin: 930 } },
  ]);
  const { revisionLocale } = await c.base.lireMeta();
  await c.base.ecrire([{ store: 'placements', put: { id: 'plan:1', secret: 'planjamaissauve' } }]);
  expect((await c.base.lireMeta()).revisionLocale).toBe(revisionLocale); // un plan n'est pas une modification à sauvegarder
  await c.sauv.demarrer();
  await c.sauv.rafraichirMeta();
  await c.sauv.envoyerMaintenant();
  const b = m.contexte('B');
  await b.sauv.demarrer();
  if (b.sauv.phase === 'proposition') await b.sauv.restaurerProposition();
  const valeur = async (id: string) => ((await b.base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur;
  expect(lireReglagesPlages(await valeur('plages'), undefined)).toEqual(p);
  expect(lireJournee(await valeur(idJournee(LUNDI)))).toEqual(dit); // « Jour de repos » compris
  expect(lireJournee(await valeur(idJournee(LUNDI + 1))).matin).toBe('aucun');
  expect(await b.base.lireTout('lignes')).toMatchObject([{ id: 'x', fin: 930 }]);
  expect(await b.base.lireTout('placements')).toEqual([]);
});

// Les J d'un jour suivant trop plein, avancés aujourd'hui (31/12/2026) : ils prennent un trou que personne d'autre ne peut prendre.
const trop = (s: { e: { garde: unknown[] } }): string[] => (s.e.garde[0] as { venus?: string[] } | undefined)?.venus ?? [];
// La journée elle-même, sans dire où sont passés les autres J ni qui en vient.
const auJour = (x: ListeJour): unknown => JSON.parse(JSON.stringify({ ...x, ailleurs: null }, (k, v: unknown) => (k === 'deplace' ? undefined : v)));
const NB = Number(process.env.JOURNEES ?? 40), DEPART = Number(process.env.DEPART ?? 0);
const bouges: [number, number] = [0, 0]; // J repoussés, J avancés : la preuve que le hasard y passe
it.each([false, true])(`${NB} semaines au hasard : la liste est toujours le plan, aucun J perdu, rien sur un événement (équilibrage : %s)`, async (eq) => {
  for (let n = DEPART; n < DEPART + NB; n++) {
    const t = hasard(n), s = await ouvrir(plages(t() < 0.5 ? [h(14, 20)] : [h(13.5, 17), h(18, 21)]));
    let k = 0;
    // Avec l'équilibrage : des semaines plus légères et des cours plus anciens : J3, J7, J14 toute la semaine.
    const hier = new Set<string>(), entier = new Set<number>();
    s.e.equilibre = eq;
    if (eq) for (let i = 0; i < 14; i++) { const r = [3, 7, 14][Math.floor(t() * 3)]!, j0 = Math.min(LUNDI, LUNDI + Math.floor(t() * 6) - r); await ajouter(s, `v${i}`, j0, { long: t() < 0.5 ? 'courte' : 'moyenne', reponses: Object.fromEntries([0, 1, 3, 7].filter((x) => x < r && j0 + x < LUNDI).map((x) => [x, 67])) as Record<number, Ressenti> }); }
    for (let d = LUNDI; d < LUNDI + 7; d++) {
      a(s, d, 13);
      const repousses = new Set<string>();
      for (let i = Math.floor(t() * (eq ? 1.5 : 4)); i > 0; i--) await ajouter(s, `c${k++}`, d - (t() < 0.2 ? 1 : 0), { long: t() < 0.5 ? 'courte' : 'moyenne', ...(t() < 0.3 ? { fin: 15 * 60 } : {}) });
      if (t() < (eq ? 0.8 : 0.3)) jour(s, d).matin = t() < (eq ? 0.8 : 0.5) ? 'aucun' : 600;
      if (eq && t() < 0.5) jour(s, d + 1).matin = 'aucun';
      for (let heure = 13; heure < 21; heure += 1 + t() * 2) {
        a(s, d, heure);
        if (t() < 0.25) { const de = 13 + Math.floor(t() * 7); occuper(s, d, de, de + 1 + Math.floor(t() * 2), t() < 0.5 ? 'colle' : 'cours'); }
        const x = s.tableau.liste();
        try {
          verifier(s, d, x);
          if (!entier.has(d)) { entier.add(d); verifierEnsemble(s.tableau, plagesDuSite(s)); }
          const dus = s.tableau.toutes().flatMap((l) => { const e = s.tableau.vue(l).etat; return e.seance ? [`${l.id}:${e.seance.r}`] : e.renfort && e.renfort.date <= d ? [`${l.id}:R${e.renfort.r}`] : []; }).sort();
          expect([...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables].map((e) => e.id).sort()).toEqual(dus);
          for (const e of x.aujourdhui.filter((y) => y.avance)) expect([e.r >= 3, e.date, e.retard, e.regroupes, trop(s).includes(e.id) || !x.sansPlace.length], e.id).toEqual([true, trop(s).includes(e.id) ? e.date : d + 1, 0, [], true]);
          for (const e of x.repousses) { expect([e.renfort ? e.contenu !== 'complet' : e.r >= 3, e.date, e.commence ?? false, hier.has(e.id)], e.id).toEqual([true, d, false, false]); repousses.add(e.id); }
          if (!eq || d - LUNDI > 3) expect([x.repousses.length, x.aujourdhui.some((y) => y.avance && !trop(s).includes(y.id))]).toEqual([0, false]);
          bouges[0] += x.repousses.length; bouges[1] += x.aujourdhui.filter((y) => y.avance).length;
          const places = new Set(s.tableau.demain().aujourdhui.map((y) => y.id));
          for (const e of x.repousses) expect(places.has(e.id), `${e.id} sans place demain`).toBe(true);
          expect(x.aujourdhui.every((e) => !(e.r === 0 && !e.renfort && e.ligne.j0 === d) || e.place.debut >= (e.ligne.fin ?? 0))).toBe(true);
          expect(s.tableau.liste()).toEqual(x);
          s.tableau.demain();
          expect(s.tableau.liste()).toEqual(x);
        } catch (e) { throw new Error(`semaine ${n}, jour ${d - LUNDI}, ${heure.toFixed(2)} h : ${e instanceof Error ? e.message : String(e)}`); }
        const e = x.aujourdhui[0];
        for (const e of eq && t() < 0.8 ? x.aujourdhui.slice(1, 4) : []) await (e.renfort ? s.tableau.renfortFait(e.ligne.id, e.r) : s.tableau.fait(e.ligne.id, e.r, 67));
        if (e && t() < 0.7) await (e.renfort ? s.tableau.renfortFait(e.ligne.id, e.r) : s.tableau.fait(e.ligne.id, e.r, [33, 67, 100][Math.floor(t() * 3)] as Ressenti));
        expect(jourRevision(s.e.t)).toBe(d);
      }
      for (const x of repousses) hier.add(x);
    }
  }
  if (eq) expect(Math.min(...bouges), `repoussés, avancés : ${bouges.join(', ')}`).toBeGreaterThan(NB / 10);
}, 120_000);

// « Jour de repos » au hasard : du jeudi au mercredi suivant, choisi ou annulé n'importe quand, avec des événements, des J faits et des plages serrées.
const NB_REPOS = Number(process.env.JOURNEES ?? 25);
const vusRepos = { avances: 0, reportes: 0, annules: 0 };
it(`${NB_REPOS} week-ends de repos au hasard : rien le jour du repos, personne n'y perd sa place, aucun J perdu ni en double`, async () => {
  for (let n = DEPART; n < DEPART + NB_REPOS; n++) {
    const t = hasard(7_000_000 + n), s = await ouvrir(plages(t() < 0.5 ? [h(14, 20)] : [h(13, 16), h(17, 20)]));
    const JEUDI = LUNDI + 3, choisis = [[5], [6], [5, 6]][Math.floor(t() * 3)]!.map((k) => LUNDI + k), choix = JEUDI + t() * 2.6, fin = t() < 0.25 ? choix + t() * 2 : Infinity;
    s.e.equilibre = t() < 0.3;
    if (t() < 0.25) s.e.vacances = [[LUNDI + 7, LUNDI + 7 + Math.floor(t() * 3)]]; // des vacances juste après
    a(s, JEUDI, 13);
    for (let i = 0; i < 12; i++) {
      const r = ([1, 3, 7, 14, 30] as const)[Math.floor(t() * 5)]!, j0 = Math.min(JEUDI, JEUDI + Math.floor(t() * 7) - r);
      await ajouter(s, `v${i}`, j0, { long: t() < 0.5 ? 'courte' : 'moyenne', reponses: Object.fromEntries([0, 1, 3, 7, 14].filter((x) => x < r && j0 + x < JEUDI && t() < 0.9).map((x) => [x, t() < 0.5 ? 67 : 33])) as Record<number, Ressenti> });
    }
    let dit = false;
    for (let d = JEUDI; d < LUNDI + 10; d++) {
      a(s, d, 9);
      if (t() < 0.3) await ajouter(s, `c${d}`, d, { long: 'courte' });
      for (let heure = 9; heure < 21; heure += 1 + t() * 3) {
        a(s, d, heure);
        const quand = d + heure / 24;
        if (!dit && quand >= choix) { dit = true; for (const x of choisis) if (x >= d) jour(s, x).repos = true; }
        if (dit && quand >= fin) { for (const x of choisis) if (x >= d && jour(s, x).repos) { delete jour(s, x).repos; vusRepos.annules++; } }
        if (t() < 0.1) { const de = 13 + Math.floor(t() * 6); occuper(s, d, de, de + 1); }
        const x = s.tableau.liste(), chome = (y: number): boolean => !!s.e.journees.get(y)?.repos;
        try {
          verifier(s, d, x);
          const dus = s.tableau.toutes().flatMap((l) => { const e = s.tableau.vue(l).etat; return e.seance ? [`${l.id}:${e.seance.r}`] : e.renfort && e.renfort.date <= d ? [`${l.id}:R${e.renfort.r}`] : []; }).sort();
          const montres = [...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif];
          expect(montres.map((e) => e.id).sort()).toEqual(dus);
          expect(x.repos).toBe(chome(d));
          if (chome(d)) expect([x.places, x.aujourdhui, x.sansPlace, x.repousses, x.notables]).toEqual([[], [], [], [], []]);
          const suite = chome(d) ? [] : [d + 1, d + 2].filter((y) => chome(y) && (y === d + 1 || chome(d + 1)));
          const pris = x.aujourdhui.filter((y) => y.avance);
          if (suite.length) for (const e of pris) expect([e.r >= 3, suite.includes(e.date), e.retard, e.regroupes], e.id).toEqual([true, true, 0, []]);
          if (suite.length && pris.some((y) => !trop(s).includes(y.id))) expect(x.sansPlace).toEqual([]);
          // Le même jour sans repos : tout ce qui y avait une place l'a encore.
          if (suite.length) {
            const garde = structuredClone(s.e.garde), eq = s.e.equilibre;
            const refait = async (): Promise<ListeJour> => { s.e.garde = []; await s.tableau.recharger(); return s.tableau.liste(); }; // les deux plans faits à la même minute
            s.e.equilibre = false;
            const avec = await refait();
            for (const y of suite) delete jour(s, y).repos;
            const sans = await refait();
            for (const y of suite) jour(s, y).repos = true;
            s.e.garde = garde; s.e.equilibre = eq;
            await s.tableau.recharger();
            for (const e of sans.aujourdhui) if (!e.avance) expect(avec.aujourdhui.some((y) => y.id === e.id), `${e.id} a perdu sa place`).toBe(true);
            expect(avec.sansPlace.map((e) => e.id)).toEqual(sans.sansPlace.map((e) => e.id));
          }
          vusRepos.avances += pris.length * Number(suite.length > 0);
          vusRepos.reportes += x.aujourdhui.filter((e) => s.tableau.reporte(e)).length;
          expect(s.tableau.liste()).toEqual(x);
          const y = s.tableau.demain();
          expect(y.repos).toBe(chome(d + 1));
          if (chome(d + 1)) expect([y.places, y.aujourdhui]).toEqual([[], []]);
          // Les jours suivants : un J prévu n'est montré qu'une fois, jamais un jour de repos.
          const { aVenir } = s.tableau.ensemble(), vus = [...x.aujourdhui.map((e) => e.id), ...Array.from({ length: 12 }, (_, k) => aVenir(d + 2 + k)).flatMap((z, k) => { const l = [...z.places.map((p) => p.prevue.id), ...z.reste.map((p) => p.id)]; if (chome(d + 2 + k)) expect(l).toEqual([]); return l; })];
          expect(vus.filter((id, i) => vus.indexOf(id) !== i)).toEqual([]);
          expect(s.tableau.liste()).toEqual(x);
        } catch (e) { throw new Error(`week-end ${n}, jour ${d - LUNDI}, ${heure.toFixed(2)} h : ${e instanceof Error ? e.message : String(e)}`); }
        for (const e of (chome(d) ? x.facultatif : x.aujourdhui).slice(0, 3)) if (t() < (chome(d) ? 0.1 : 0.6)) {
          const ecrits = await (e.renfort ? s.tableau.renfortFait(e.ligne.id, e.r) : s.tableau.fait(e.ligne.id, e.r, 67));
          if (!ecrits || (e.avance && ecrits.length > 1 && ecrits.some((y) => y.etat === 'regroupe' || (y.etat === 'prevu')))) throw new Error(`week-end ${n} : ${e.id} mal noté`);
        }
      }
    }
  }
  if (NB_REPOS >= 25) expect(Math.min(...Object.values(vusRepos)), JSON.stringify(vusRepos)).toBeGreaterThan(NB_REPOS / 10);
}, 120_000);

// « Jour de repos » n'importe quand : de 1 à 7 jours, un deuxième repos parfois, posés, prolongés, raccourcis ou annulés à toute heure ; CM ajoutés pendant.
const vusSemaine = { avances: 0, reportes: 0, j0: 0, annules: 0, touches: 0, plein: 0 };
it(`${NB_REPOS} repos de 1 à 7 jours au hasard, tous les jours de la semaine : rien ces jours-là, aucun J perdu ni en double, annulé tout revient`, async () => {
  for (let n = DEPART; n < DEPART + NB_REPOS; n++) {
    const t = hasard(9_000_000 + n), tire = (k: number): number => Math.floor(t() * k), s = await ouvrir(plages(t() < 0.5 ? [h(14, 20)] : [h(13, 16), h(17, 20)]));
    s.e.equilibre = t() < 0.5;
    if (t() < 0.2) { const v = LUNDI + 3 + tire(8); s.e.vacances = [[v, v + tire(4)]]; }
    if (t() < 0.2) { const v = LUNDI + 3 + tire(8); s.e.pause = [[v, v + tire(4)]]; }
    const chome = (y: number): boolean => !!s.e.journees.get(y)?.repos && !s.e.vacances.some(([x, z]) => y >= x && y <= z);
    const poser = (d: number): void => { const de = d + tire(4), longueur = 1 + tire(7), c = changerRepos({ de, a: de + longueur - 1, auj: d, estRepos: (y) => !!s.e.journees.get(y)?.repos }); if (c.erreur) return; if (c.bloc.length > longueur) vusSemaine.touches++; for (const y of c.oui) jour(s, y).repos = true; };
    a(s, LUNDI, 9);
    for (let i = 0; i < 12; i++) {
      const r = ([1, 3, 7, 14, 30] as const)[tire(5)]!, j0 = Math.min(LUNDI, LUNDI + tire(9) - r);
      await ajouter(s, `v${i}`, j0, { long: t() < 0.5 ? 'courte' : 'moyenne', reponses: Object.fromEntries([0, 1, 3, 7, 14].filter((x) => x < r && j0 + x < LUNDI && t() < 0.9).map((x) => [x, t() < 0.5 ? 67 : 33])) as Record<number, Ressenti> });
    }
    const fin = LUNDI + 12, quand = [LUNDI + t() * 5, LUNDI + 4 + t() * 7];
    for (let d = LUNDI; d < fin; d++) {
      const cm = tire(5) - 2;
      for (let i = 0; i < cm; i++) { a(s, d, 9); await ajouter(s, `c${d - LUNDI}-${i}`, d, { long: 'courte', m: t() < 0.3 ? 'anat-tronc' : 'bca' }); }
      for (let heure = 9; heure < 21; heure += 2 + t() * 5) {
        a(s, d, heure);
        while (quand.length && d + heure / 24 >= quand[0]!) { quand.shift(); poser(d); }
        try {
          if (t() < 0.08) { const l = blocDe(d + tire(3), (y) => !!s.e.journees.get(y)?.repos).filter((y) => y >= d); if (l.length) { vusSemaine.annules++; for (const y of t() < 0.5 ? l : l.slice(-1)) delete jour(s, y).repos; } } // annulé, ou raccourci
          const x = s.tableau.liste(), enVacances = s.e.vacances.some(([y, z]) => d >= y && d <= z);
          verifier(s, d, x);
          verifierEnsemble(s.tableau, plagesDuSite(s));
          const dus = s.tableau.toutes().flatMap((l) => { const e = s.tableau.vue(l).etat; return e.seance ? [`${l.id}:${e.seance.r}`] : e.renfort && e.renfort.date <= d ? [`${l.id}:R${e.renfort.r}`] : []; }).sort();
          const montres = [...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif];
          expect(montres.map((e) => e.id).sort()).toEqual(dus);
          expect(x.repos).toBe(chome(d));
          if (chome(d)) expect([x.places, x.aujourdhui, x.sansPlace, x.repousses, x.notables]).toEqual([[], [], [], [], []]);
          // Un J0 jamais fait est toujours là, seul de son cours, et passe avant tout ; un J avancé l'est de 2 jours au plus.
          for (const l of s.tableau.toutes()) if (!s.tableau.joursDe(l.id).some((j) => j.r === 0)) expect(montres.find((e) => e.ligne.id === l.id)).toMatchObject({ r: 0, regroupes: [] });
          const ordre = x.aujourdhui.concat(x.sansPlace as never).filter((e) => e.r === 0 && !e.renfort && s.tableau.reporte(e));
          vusSemaine.j0 += ordre.length;
          const pris = x.aujourdhui.filter((e) => e.avance);
          for (const e of pris) expect([e.r >= 3, e.date - d <= 2, e.retard, e.regroupes], e.id).toEqual([true, true, 0, []]);
          const veille = !chome(d) && !enVacances && chome(d + 1);
          if (veille && pris.some((y) => !trop(s).includes(y.id))) expect(x.sansPlace).toEqual([]);
          if (chome(d + 1) || chome(d + 2)) expect(x.repousses).toEqual([]);
          vusSemaine.avances += veille ? pris.length : 0;
          vusSemaine.reportes += x.aujourdhui.filter((e) => s.tableau.reporte(e)).length;
          expect(s.tableau.liste()).toEqual(x);
          const y = s.tableau.demain();
          expect(y.repos).toBe(chome(d + 1));
          if (chome(d + 1)) expect([y.places, y.aujourdhui]).toEqual([[], []]);
          // Les jours suivants : rien un jour de repos, et chaque J une seule fois. J0 en attente un jour de repos : montré le premier jour travaillé.
          const { aVenir } = s.tableau.ensemble(), suivants = Array.from({ length: 14 }, (_, k) => { const z = aVenir(d + 2 + k), l = [...z.places.map((p) => p.prevue.id), ...z.reste.map((p) => p.id)]; if (chome(d + 2 + k)) expect(l).toEqual([]); return l; });
          const vus = [...x.aujourdhui.map((e) => e.id), ...suivants.flat()];
          expect(vus.filter((id, i) => vus.indexOf(id) !== i)).toEqual([]);
          if (chome(d) && chome(d + 1)) for (const e of x.facultatif) if (e.r === 0 && !e.renfort && s.tableau.reporte(e, d + 1)) expect(suivants.flat(), e.id).toContain(e.id);
          expect(s.tableau.liste()).toEqual(x);
          // Repos posé puis annulé dans la même minute : exactement le même plan, app rouverte ou non.
          if (!chome(d) && !chome(d + 1) && !chome(d + 2) && t() < 0.3) {
            const l = Array.from({ length: 1 + tire(4) }, (_, k) => d + tire(3) + k).filter((z, i, m) => m.indexOf(z) === i && !s.e.journees.get(z)?.repos), garde = structuredClone(s.e.garde);
            for (const z of l) jour(s, z).repos = true;
            s.tableau.liste();
            if (t() < 0.5) { await s.tableau.recharger(); s.tableau.liste(); }
            for (const z of l) delete jour(s, z).repos;
            const refait = s.tableau.liste();
            if (!s.e.equilibre && Math.min(...l) > d + 1) expect(auJour(refait)).toEqual(auJour(x)); // ce repos ne change rien à aujourd'hui : plan gardé (un J que ce repos a mis à un autre jour, où il tient, peut y rester)
            s.e.garde = garde.map((p) => ({ ...p, cle: 'à refaire' }) as never); // le même plan, refait lui aussi maintenant
            if (!s.e.equilibre && Math.min(...l) <= d + 1) { await s.tableau.recharger(); expect(auJour(refait)).toEqual(auJour(s.tableau.liste())); } else { s.e.garde = garde; await s.tableau.recharger(); }
          }
        } catch (e) { throw new Error(`repos ${n}, jour ${d - LUNDI}, ${heure.toFixed(2)} h : ${e instanceof Error ? e.message : String(e)}`); }
        const x = s.tableau.liste();
        if (chome(d) && blocDe(d, chome).length === 7) vusSemaine.plein++;
        for (const e of (chome(d) ? x.facultatif : x.aujourdhui).slice(0, 4)) if (t() < (chome(d) ? 0.1 : 0.6)) if (!(await (e.renfort ? s.tableau.renfortFait(e.ligne.id, e.r) : s.tableau.fait(e.ligne.id, e.r, 67)))) throw new Error(`repos ${n} : ${e.id} mal noté`);
      }
    }
  }
  if (NB_REPOS >= 25) expect(Math.min(...Object.values(vusSemaine)), JSON.stringify(vusSemaine)).toBeGreaterThan(0);
}, 120_000);

describe('Google Agenda (livraison 2) : lu, jamais écrit', () => {
  const evenement = (s: Site, n: number, debut: number, fin: number, type: TypeBloc = 'autre'): Bloc => { const b = { id: `g:${n}@${debut * 60}`, debut: debut * 60, fin: fin * 60, type }; s.e.agenda.set(n, [...(s.e.agenda.get(n) ?? []), b]); return b; };
  it('un événement compte exactement comme un bloc « Occupé » : aujourd\'hui, demain, les jours d\'après et « Simuler une date »', async () => {
    const [x, y] = [await ouvrir(), await ouvrir()];
    for (const s of [x, y]) for (let k = 0; k < 3; k++) { await ajouter(s, `c${k}`, LUNDI - 7 * k, k ? { reponses: k > 1 ? { 0: 67, 1: 67, 3: 67, 7: 67 } : { 0: 67, 1: 67 } } : {}); }
    const vues = (s: Site) => JSON.stringify([s.tableau.liste(), s.tableau.demain(), ...Array.from({ length: 30 }, (_, k) => s.tableau.aVenir(LUNDI + 2 + k)), s.tableau.liste(LUNDI + 3)]);
    const libre = vues(x);
    for (let k = 0; k < 30; k++) { const type: TypeBloc = k % 3 ? 'autre' : 'colle'; evenement(x, LUNDI + k, 14, 15.5, type); occuper(y, LUNDI + k, 14, 15.5, type); }
    expect(vues(x)).toBe(vues(y));
    expect(vues(x)).not.toBe(libre);
  });
  it('événement ajouté, déplacé puis retiré : le plan suit, et revient exactement au même', async () => {
    const s = await ouvrir();
    await ajouter(s, 'c', LUNDI);
    const avant = heures(s.tableau.liste());
    expect(avant).toEqual(['c:0 14-15.5']);
    evenement(s, LUNDI, 14, 15);
    expect(heures(s.tableau.liste())).toEqual(['c:0 15-16.5']);
    s.e.agenda.clear(); evenement(s, LUNDI, 16, 17);
    s.tableau.liste();
    s.e.agenda.clear();
    expect(heures(s.tableau.liste())).toEqual(avant);
  });
  it('« C\'est fini » pendant un événement : le temps libéré est repris, 15 min après une colle ; l\'événement ne change pas', async () => {
    for (const [type, attendu] of [['autre', 15], ['colle', 15.25]] as const) {
      const s = await ouvrir();
      await ajouter(s, 'c', LUNDI);
      const b = evenement(s, LUNDI, 14, 17, type);
      a(s, LUNDI, 15);
      expect(s.tableau.liste().aujourdhui[0]!.place.debut).toBe((type === 'colle' ? 17.25 : 17) * 60);
      jour(s, LUNDI).finis[b.id] = 15 * 60;
      expect(s.tableau.liste().aujourdhui[0]!.place.debut).toBe(attendu * 60);
      expect(s.e.agenda.get(LUNDI)).toEqual([b]);
    }
  });
  it('toute la journée prise : le J attend, il ne se perd pas et sa date ne change pas', async () => {
    const s = await ouvrir();
    await ajouter(s, 'c', LUNDI);
    evenement(s, LUNDI, 4, 28);
    expect([s.tableau.liste().aujourdhui, s.tableau.liste().sansPlace.map((e) => [e.id, e.date])]).toEqual([[], [['c:0', LUNDI]]]);
    expect(s.tableau.demain().aujourdhui[0]!.id).toBe('c:0');
  });
});
