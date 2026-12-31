// Étape 13 : le plan d'une journée, piège par piège. Horaires, cours et durées inventés.
import { describe, expect, it } from 'vitest';
import { DERNIER_TOUR, finirJ, type Entree, type Groupe, type JourJ, type Ligne } from '../src/domain/methodeJ';
import { attendusDe, cleDuPlan, creneauDuSoir, enAttente, encoreJuste, planDuJour, planIndicatif, reserveJ0, resteDuPlan, retardDesDimanches, seancesPrevues, supposerFait, type OptionsPlan, type PlanGarde } from '../src/domain/placement';
import { occupation, retirer } from '../src/domain/plages';
import { jourDe } from '../src/domain/revision';
import { entree, h, options, texte } from './aides/plan';
import { hasard } from './aides/hasard';

const J = (iso: string): number => jourDe(iso)!;

describe('placer dans de vrais créneaux', () => {
  it('le total de minutes suffirait, mais les trous sont trop petits : pas de place', () => {
    const p = planDuJour(options([entree('a', 4, 61)], { plages: [h(14, 14.75), h(16, 16.75)] }));
    expect([p.places, p.sansPlace]).toEqual([[], ['a']]);
  });
  it('un J sans place n\'empêche jamais de placer les autres', () => {
    const p = planDuJour(options([entree('gros', 1, 120), entree('b', 2, 30), entree('c', 4, 45)], { plages: [h(14, 15.5)] }));
    expect([texte(p), p.sansPlace]).toEqual([['b 14 h-14 h 30', 'c 14 h 30-15 h 15'], ['gros']]);
  });
  it('l\'ordre décide qui a une place : un J placé plus tôt n\'enlève jamais la sienne à un J0 qui attend la fin de son CM', () => {
    const p = planDuJour(options([entree('j0', 1, 90, { dispo: 15 * 60 }), entree('j1', 2, 30), entree('long', 4, 90)], { plages: [h(14, 16.75)] }));
    expect([texte(p), p.sansPlace]).toEqual([['j1 14 h-14 h 30', 'j0 15 h-16 h 30'], ['long']]);
  });
  it('un J0 n\'est jamais placé avant la fin de son CM', () => {
    expect(texte(planDuJour(options([entree('j0', 1, 90, { dispo: 16 * 60 + 10 })])))).toEqual(['j0 16 h 10-17 h 40']);
    expect(planDuJour(options([entree('j0', 1, 90, { dispo: 18 * 60 })])).sansPlace).toEqual(['j0']);
  });
  it('deux plages : rien entre les deux, jamais un J coupé', () => {
    expect(texte(planDuJour(options([entree('a', 1, 90), entree('b', 4, 60), entree('c', 4, 30)], { plages: [h(14, 16.25), h(18, 20)] })))).toEqual(['a 14 h-15 h 30', 'c 15 h 45-16 h 15', 'b 18 h-19 h']);
  });
});

describe('pauses', () => {
  it('15 min après 1 h 30 de travail, pas avant', () => {
    expect(texte(planDuJour(options([entree('a', 1, 90), entree('b', 1, 54), entree('c', 1, 54), entree('d', 4, 30)])))).toEqual(['a 14 h-15 h 30', 'b 15 h 45-16 h 39', 'c 16 h 39-17 h 33', 'd 17 h 48-18 h 18']);
  });
  it('réduite à 5 min pour un J1, ou si rien d\'autre ne tient ; sinon un J plus court passe avec sa vraie pause', () => {
    const plages = [h(14, 16)];
    expect(texte(planDuJour(options([entree('a', 1, 90), entree('j1', 2, 25)], { plages })))).toEqual(['a 14 h-15 h 30', 'j1 15 h 35-16 h']);
    expect(texte(planDuJour(options([entree('a', 1, 90), entree('b', 4, 25)], { plages })))).toEqual(['a 14 h-15 h 30', 'b 15 h 35-16 h']);
    const p = planDuJour(options([entree('a', 1, 90), entree('j1', 2, 25), entree('petit', 4, 15)], { plages }));
    expect([texte(p), p.sansPlace]).toEqual([['a 14 h-15 h 30', 'j1 15 h 35-16 h'], ['petit']]);
    expect(texte(planDuJour(options([entree('a', 1, 90), entree('petit', 4, 15)], { plages })))).toEqual(['a 14 h-15 h 30', 'petit 15 h 45-16 h']);
  });
  it('un J déjà fait dans le site compte pour la pause du suivant, moins le repos déjà pris', () => {
    const p = (minutes: number, depuis: number, l = [entree('b', 4, 60)], plages = [h(14, 19)]): string[] => texte(planDuJour(options(l, { plages, minute: 16 * 60, travail: { minutes, fin: 16 * 60 - depuis } })));
    expect([p(90, 0), p(90, 10), p(90, 15), p(60, 0)]).toEqual([['b 16 h 15-17 h 15'], ['b 16 h 05-17 h 05'], ['b 16 h-17 h'], ['b 16 h-17 h']]);
    expect(p(60, 0, [entree('b', 4, 30), entree('c', 4, 30)])).toEqual(['b 16 h-16 h 30', 'c 16 h 45-17 h 15']); // 60 + 30, puis la pause
    expect(p(90, 2, [entree('j1', 2, 25)], [h(14, 16.5)])).toEqual(['j1 16 h 03-16 h 28']); // réduite à 5 min en tout pour un J1
    expect(p(90, 7, [entree('j1', 2, 25)], [h(14, 16.5)])).toEqual(['j1 16 h-16 h 25']);
    const c = entree('c', 4, 45, { commence: true, ouvert: { debut: 16 * 60 - 5, actif: 5 } });
    expect(p(60, 7, [c, entree('b', 4, 60)])).toEqual(['c 15 h 55-16 h 40', 'b 16 h 55-17 h 55']); // enchaînés : 60 + 45
  });
  it('15 min de pause après une colle, aussi après « C\'est fini », pas après un TD', () => {
    const b = { id: 'x', debut: 15 * 60, fin: 17 * 60 };
    const debut = (type: 'colle' | 'cours', finis = {}): string => texte(planDuJour(options([entree('a', 4, 60)], { minute: 15.5 * 60, pris: [occupation({ ...b, type }, finis)] })))[0]!;
    expect([debut('colle'), debut('cours'), debut('colle', { x: 16 * 60 }), debut('cours', { x: 16 * 60 })]).toEqual(['a 17 h 15-18 h 15', 'a 17 h-18 h', 'a 16 h 15-17 h 15', 'a 16 h-17 h']);
  });
});

describe('ce qui cède, du premier au dernier', () => {
  const cartes = (n: number) => () => n;
  it('le J éclair prend les 20 dernières minutes de la dernière plage ; il cède pour un J0 ou un J1, pas pour un J7', () => {
    const plages = [h(14, 15), h(16, 17)];
    const id = (l: Entree[]): string[] => texte(planDuJour(options(l, { plages, eclair: 20 })));
    expect(id([entree('a', 4, 50)])).toEqual(['a 14 h-14 h 50', 'eclair 16 h-16 h 20']);
    expect(id([entree('a', 4, 60), entree('b', 4, 60)])).toEqual(['a 14 h-15 h', 'eclair 16 h-16 h 20']);
    expect(id([entree('a', 1, 60), entree('b', 1, 60)])).toEqual(['a 14 h-15 h', 'b 16 h-17 h']);
    expect(id([entree('a', 1, 60), entree('b', 2, 45)])).toEqual(['a 14 h-15 h', 'b 16 h-16 h 45']);
  });
  it('fin de la dernière plage prise par une colle : les 20 dernières minutes libres', () => {
    expect(texte(planDuJour(options([], { eclair: 20, pris: [h(17, 19)] })))).toEqual(['eclair 14 h-14 h 20']);
  });
  it('les cartes gardent 15 min face à un J1, tout face à un J7, rien face à un J0', () => {
    const plages = [h(14, 15)];
    const p = (l: Entree[]) => { const x = planDuJour(options(l, { plages, cartes: cartes(40) })); return [texte(x), x.sansPlace, x.cartesSansPlace]; };
    expect(p([entree('a', 1, 60)])).toEqual([['a 14 h-15 h'], [], 40]);
    expect(p([entree('a', 2, 30)])).toEqual([['a 14 h-14 h 30', 'cartes 14 h 30-15 h'], [], 10]);
    expect(p([entree('a', 2, 45)])).toEqual([['a 14 h-14 h 45', 'cartes 14 h 45-15 h'], [], 25]);
    expect(p([entree('a', 2, 50)])).toEqual([['cartes 14 h-14 h 40'], ['a'], 0]);
    expect(p([entree('a', 4, 30)])).toEqual([['cartes 14 h-14 h 40'], ['a'], 0]);
  });
  it('les cartes remplissent les vrais trous, coupées si besoin', () => {
    expect(texte(planDuJour(options([entree('j0', 1, 60, { dispo: 14.25 * 60 })], { plages: [h(14, 15.5)], cartes: cartes(25) })))).toEqual(['cartes 14 h-14 h 15', 'j0 14 h 15-15 h 15', 'cartes 15 h 15-15 h 25']);
  });
  it('deux passes : les cartes d\'un cours dont le J n\'a pas de place comptent, replacé une seule fois', () => {
    const appels: string[][] = [];
    const p = planDuJour(options([entree('a', 4, 50), entree('b', 4, 50)], { plages: [h(14, 15.25)], cartes: (sans) => { appels.push([...sans]); return sans.has('ligne-b') ? 20 : 5; } }));
    expect(appels).toEqual([[], ['ligne-b']]);
    expect([texte(p), p.sansPlace, p.cartes]).toEqual([['a 14 h-14 h 50', 'cartes 14 h 50-15 h 10'], ['b'], 20]);
  });
  it('retards et renforts : 3 h par jour au plus, sans limite pendant la pause pédagogique ; un J du jour ne compte pas', () => {
    const l = [entree('vieux', 3, 100), entree('jour', 4, 60), entree('r1', 5, 60), entree('r2', 5, 60), entree('petit', 6, 20)];
    const plages = [h(9, 19)];
    expect(planDuJour(options(l, { plages })).sansPlace).toEqual(['r2']); // 100 + 60 + 20 = 180
    expect(planDuJour(options(l, { plages, limite: null })).sansPlace).toEqual([]);
    expect(planDuJour(options(l, { plages, limite: 0 })).sansPlace).toEqual(['vieux', 'r1', 'r2', 'petit']);
  });
  it('réserve pour les J0 : passe avant les J1, mais jamais montrée avant ce que je peux faire maintenant', () => {
    const p = planDuJour(options([entree('j1', 2, 30), entree('a', 4, 61)], { plages: [h(14, 18)], reserve: 150 }));
    expect([texte(p), p.sansPlace]).toEqual([['j1 14 h-14 h 30', 'reserve:1 14 h 30-16 h', 'reserve:2 16 h 15-17 h 15'], ['a']]);
    expect(planDuJour(options([entree('j1', 2, 30)], { plages: [h(14, 16.75)], reserve: 150 })).sansPlace).toEqual(['j1']);
  });
});

describe('la fin d\'une plage est une limite, pas un objectif', () => {
  const heures = (l: Entree[], x: Partial<OptionsPlan> = {}): string[] => texte(planDuJour(options(l, { eclair: 20, ...x })));
  it('journée légère à deux plages : rien dans la seconde, la journée finit tôt', () => {
    expect(heures([entree('a', 4, 60)], { plages: [h(14, 18), h(19, 21)], cartes: () => 10, anatomie: 15 })).toEqual(['a 14 h-15 h', 'anatomie 15 h-15 h 15', 'cartes 15 h 15-15 h 25', 'eclair 15 h 25-15 h 45']);
    expect(heures([], { plages: [h(14, 18), h(19, 21)] })).toEqual(['eclair 14 h-14 h 20']);
    expect(heures([], { plages: [h(14, 18)], minute: 15 * 60 + 7 })).toEqual(['eclair 15 h 07-15 h 27']);
  });
  it('journée pleine : les mêmes J placés qu\'avant ; plus de créneau après la dernière activité, il reste où il est', () => {
    expect(heures([entree('a', 4, 90), entree('b', 4, 60)], { plages: [h(14, 17)] })).toEqual(['a 14 h-15 h 30', 'b 15 h 35-16 h 35', 'eclair 16 h 35-16 h 55']);
    expect(planDuJour(options([entree('a', 4, 90), entree('b', 4, 70)], { plages: [h(14, 17)], eclair: 20 })).sansPlace).toEqual(['b']); // il garde sa place, comme avant
    expect(heures([entree('a', 4, 40), entree('petit', 4, 15)], { plages: [h(14, 15), h(16, 16.25)] })).toEqual(['a 14 h-14 h 40', 'eclair 14 h 40-15 h', 'petit 16 h-16 h 15']);
  });
  it('après la réserve pour les J0, et après un J commencé', () => {
    expect(heures([], { reserve: 60 })).toEqual(['reserve:1 14 h-15 h', 'eclair 15 h-15 h 20']);
    expect(heures([entree('c', 4, 60, { commence: true, ouvert: { debut: 14 * 60, actif: 5 } })], { minute: 14 * 60 + 5 })).toEqual(['c 14 h-15 h', 'eclair 15 h-15 h 20']);
  });
  it('J fini plus tôt : le plan est refait, le J éclair avance aussi', () => {
    const l = [entree('a', 4, 60), entree('b', 4, 60)];
    const o = options(l, { eclair: 20 }), p = planDuJour(o);
    expect(texte(p)).toEqual(['a 14 h-15 h', 'b 15 h-16 h', 'eclair 16 h-16 h 20']);
    const garde: PlanGarde = { ...p, id: 'plan:1', jour: 1, cle: cleDuPlan(o, 180), attendus: attendusDe(o) };
    const apres = options([l[1]!], { eclair: 20, minute: 14 * 60 + 30 });
    expect(encoreJuste(garde, apres, cleDuPlan(apres, 180))).toBe(false);
    expect(texte(planDuJour(apres))).toEqual(['b 14 h 30-15 h 30', 'eclair 15 h 30-15 h 50']);
  });
});

describe('jour de CM d\'anatomie', () => {
  const j0 = (id: string, x: Partial<Entree> = {}): Entree => entree(id, 1, 120, { soir: true, ...x });
  const jour = { plages: [h(14, 17)], soir: h(18, 20), eclair: 20 };
  it('le soir est réservé au J0 du jour, et à lui seul ; le J éclair passe avant', () => {
    const p = planDuJour(options([j0('anat'), entree('a', 4, 150), entree('b', 4, 60)], jour));
    expect([texte(p), p.sansPlace]).toEqual([['a 14 h-16 h 30', 'eclair 16 h 30-16 h 50', 'anat 18 h-20 h'], ['b']]);
    expect(texte(planDuJour(options([entree('a', 4, 60)], jour)))).toEqual(['a 14 h-15 h', 'eclair 15 h-15 h 20']);
  });
  it('deux CM d\'anatomie : un le soir, un l\'après-midi', () => {
    expect(texte(planDuJour(options([j0('un'), j0('deux')], { ...jour, eclair: 0 })))).toEqual(['deux 14 h-16 h', 'un 18 h-20 h']);
  });
  it('soir pris par un événement, trop court, ou J0 en retard : l\'après-midi, comme les autres', () => {
    expect(texte(planDuJour(options([j0('anat')], { ...jour, pris: [h(18.5, 19)] })))).toEqual(['anat 14 h-16 h', 'eclair 16 h-16 h 20']);
    expect(texte(planDuJour(options([j0('anat', { duree: 140 })], { ...jour, eclair: 0 })))).toEqual(['anat 14 h-16 h 20']);
    expect(texte(planDuJour(options([entree('retard', 1, 120)], { ...jour, eclair: 0 })))).toEqual(['retard 14 h-16 h']);
  });
});

describe('« Placer ce soir »', () => {
  it('après la dernière plage, avant minuit, autour des événements ; sans mon accord, jamais', () => {
    const l = [entree('a', 1, 90), entree('b', 1, 90)];
    const jour = { plages: [h(14, 16)] };
    expect(planDuJour(options(l, jour)).sansPlace).toEqual(['b']);
    const p = planDuJour(options(l, { ...jour, ceSoir: ['b'], pris: [h(16.5, 18)] }));
    expect([texte(p), p.sansPlace, p.places.at(-1)!.tard]).toEqual([['a 14 h-15 h 30', 'b 18 h-19 h 30'], [], true]);
    expect(texte(planDuJour(options(l, { ...jour, minute: 22 * 60 + 15, ceSoir: ['b'] })))).toEqual(['b 22 h 15-23 h 45']);
    expect(planDuJour(options(l, { ...jour, minute: 22 * 60 + 45, ceSoir: ['b'] })).sansPlace).toEqual(['a', 'b']);
  });
  it('s\'il retrouve une place dans mes plages, il la prend', () => {
    expect(texte(planDuJour(options([entree('b', 1, 90)], { plages: [h(14, 16)], ceSoir: ['b'] })))).toEqual(['b 14 h-15 h 30']);
  });
  it('heure proposée, ou plus assez de temps', () => {
    const o = options([], { plages: [h(14, 16)] });
    expect([creneauDuSoir({ duree: 90, dispo: 0 }, o, []), creneauDuSoir({ duree: 90, dispo: 1000 }, o, []), creneauDuSoir({ duree: 90, dispo: 0 }, { ...o, minute: 1351 }, []), creneauDuSoir({ duree: 90, dispo: 0 }, { ...o, soir: h(18, 20) }, [])]).toEqual([960, 1000, null, 1200]);
  });
});

describe('J commencé', () => {
  it('ne bouge jamais, même hors de mes plages : les autres se placent autour', () => {
    const c = entree('c', 4, 60, { commence: true, ouvert: { debut: 13 * 60 + 40, actif: 10 } });
    expect(texte(planDuJour(options([entree('j0', 1, 90), c], { minute: 13 * 60 + 50 })))).toEqual(['c 13 h 40-14 h 40', 'j0 14 h 40-16 h 10']);
  });
  it('son temps compte pour la pause de 15 min : 1 h 30 commencée, puis une pause avant le suivant ; 5 min si c\'est ce qui fait rentrer un J1', () => {
    const c = entree('c', 1, 90, { commence: true, ouvert: { debut: 14 * 60, actif: 10 } });
    expect(texte(planDuJour(options([c, entree('b', 1, 75)], { minute: 14 * 60 + 10 })))).toEqual(['c 14 h-15 h 30', 'b 15 h 45-17 h']);
    expect(texte(planDuJour(options([c, entree('j1', 2, 25)], { minute: 14 * 60 + 10, plages: [h(14, 16)] })))).toEqual(['c 14 h-15 h 30', 'j1 15 h 35-16 h']);
  });
  it('un événement ajouté sur lui, ou une séance reprise bien plus tard : replacé en premier, pour ce qui reste', () => {
    const c = entree('c', 5, 60, { commence: true, ouvert: { debut: 14 * 60, actif: 20 } });
    expect(texte(planDuJour(options([entree('j0', 1, 90), c], { minute: 14 * 60 + 20, pris: [h(14.5, 15)], limite: 0 })))).toEqual(['c 15 h-15 h 40', 'j0 15 h 40-17 h 10']);
    expect(texte(planDuJour(options([entree('j0', 1, 90), c], { minute: 16 * 60 })))).toEqual(['c 16 h-16 h 40', 'j0 16 h 40-18 h 10']);
    expect(texte(planDuJour(options([{ ...c, ouvert: { debut: null, actif: 58 } }], { minute: 0 })))).toEqual(['c 14 h-14 h 10']); // commencé un autre jour
  });
});

describe('le plan gardé', () => {
  const garder = (o: OptionsPlan): PlanGarde => ({ ...planDuJour(o), id: 'plan:0', jour: 0, cle: cleDuPlan(o, 180), attendus: attendusDe(o) });
  const l = [entree('a', 1, 60), entree('b', 2, 30), entree('c', 4, 60), entree('d', 4, 60)];
  const depart = options(l, { plages: [h(14, 17)], eclair: 20, cartes: () => 20 });
  const p = garder(depart);
  const juste = (x: Partial<OptionsPlan>, ordre = l): boolean => { const o = { ...depart, ...x, ordre }; return encoreJuste(p, o, cleDuPlan(o, 180)); };
  it('tel quel tant que rien n\'est nouveau et que j\'ai moins de 15 min d\'écart', () => {
    expect([juste({}), juste({ minute: 14 * 60 + 14 }), juste({ minute: 14 * 60 + 15 })]).toEqual([true, true, false]);
  });
  it('un J fait à son heure ne déplace pas les autres ; fait bien plus tôt, ils remontent', () => {
    expect(juste({ minute: 14 * 60 + 55 }, l.slice(1))).toBe(true);
    expect(texte(resteDuPlan(p, { ...depart, minute: 14 * 60 + 55, ordre: l.slice(1) }))).toEqual(texte(p).slice(1));
    expect(juste({ minute: 14 * 60 + 30 }, l.slice(1))).toBe(false);
  });
  it('nouveau cours, événement, plage, limite, fin de la réserve, durée très différente, cartes en plus : refait', () => {
    expect(juste({}, [...l, entree('neuf', 1, 90)])).toBe(false);
    expect([juste({ pris: [h(15, 16)] }), juste({ plages: [h(14, 18)] }), juste({ reserve: 60 }), juste({ ceSoir: ['x'] })]).toEqual([false, false, false, false]);
    expect([juste({}, [{ ...l[0]!, duree: 70 }, ...l.slice(1)]), juste({}, [{ ...l[0]!, duree: 80 }, ...l.slice(1)])]).toEqual([true, false]);
    expect([juste({ cartes: () => 34 }), juste({ cartes: () => 36 }), juste({ cartes: () => 6 })]).toEqual([true, false, true]);
    expect(juste({ eclair: 0 })).toBe(false); // J éclair fait dans l'après-midi : ses 20 minutes sont rendues
  });
  it('J commencé à peu près à son heure : rien ne bouge, même s\'il déborde un peu', () => {
    const c = (debut: number) => [{ ...l[0]!, commence: true, ouvert: { debut, actif: 0 } }, ...l.slice(1)];
    expect([juste({ minute: 14 * 60 + 50 }, c(14 * 60 + 5)), juste({ minute: 15 * 60 + 14 }, c(14 * 60 + 5)), juste({ minute: 15 * 60 + 15 }, c(14 * 60 + 5)), juste({ minute: 13 * 60 + 30 }, c(13 * 60 + 30))]).toEqual([true, true, false, false]);
  });
  it('refait en retard : rien n\'est placé avant maintenant', () => {
    expect(planDuJour({ ...depart, minute: 15 * 60 }).places.every((x) => x.debut >= 15 * 60)).toBe(true);
  });
});

describe('réserve pour les J0', () => {
  const x = { minute: 0, sansCours: false, ajoutes: 0, dernierAjout: 95, auj: 100, creux: [] as [number, number][] };
  it('baisse à chaque J0 ajouté, disparaît à 15 h, un jour sans cours, ou sans ajout depuis 7 jours hors vacances et pause', () => {
    expect([reserveJ0(x), reserveJ0({ ...x, ajoutes: 90 }), reserveJ0({ ...x, ajoutes: 200 }), reserveJ0({ ...x, minute: 899 }), reserveJ0({ ...x, minute: 900 }), reserveJ0({ ...x, sansCours: true })]).toEqual([150, 60, 0, 150, 0, 0]);
    expect([reserveJ0({ ...x, dernierAjout: 93 }), reserveJ0({ ...x, dernierAjout: 92 }), reserveJ0({ ...x, dernierAjout: 80, creux: [[81, 94]] }), reserveJ0({ ...x, dernierAjout: null })]).toEqual([150, 0, 150, 0]);
  });
});

// ---- avec de vrais cours ----------------------------------------------------------------------------------------------------------------------------------
const ligne = (id: string, iso: string, x: Partial<Ligne> = {}): Ligne => ({ id, m: 'bca', c: null, titre: id, j0: J(iso), pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: Date.parse(`${iso}T12:00:00Z`), ...x });
class Suivi {
  jours: JourJ[] = [];
  constructor(public lignes: Ligne[]) {}
  de = (id: string): JourJ[] => this.jours.filter((j) => j.ligne === id);
  faire(id: string, iso: string): this { const l = this.lignes.find((x) => x.id === id)!; const n = finirJ(l, this.de(id), J(iso), [], { s: 67, f: null })!; this.jours = [...this.jours.filter((j) => !n.some((y) => y.id === j.id)), ...n]; return this; }
}

describe('demain, puis les jours d\'après', () => {
  it('demain : on suppose le plan d\'aujourd\'hui fait, sans rien écrire ; ce qui n\'a pas eu de place reste', () => {
    const s = new Suivi([ligne('a', '2027-01-11'), ligne('b', '2027-01-11')]);
    const avant = structuredClone(s.jours);
    const jours = supposerFait(s.lignes, s.jours, new Set(['a:0']), J('2027-01-11'), []);
    expect(s.jours).toEqual(avant);
    expect(jours).toMatchObject([{ id: 'a:0', etat: 'fait' }]);
  });
  it('heures indicatives : J1, puis les autres, le cours le plus ancien d\'abord, puis les renforts ; jamais un retard', () => {
    const s = new Suivi([ligne('neuf', '2027-01-13'), ligne('vieux', '2027-01-07'), ligne('milieu', '2027-01-11')]).faire('neuf', '2027-01-13').faire('vieux', '2027-01-07').faire('milieu', '2027-01-11');
    const l = seancesPrevues(s.lignes, s.de, J('2027-01-12'), J('2027-01-14'), []);
    expect(l.map((x) => x.id)).toEqual(['neuf:1', 'vieux:7', 'milieu:3']);
    const p = planIndicatif([h(14, 15), h(16, 17)], [], l);
    expect([texte(p), p.reste]).toEqual([['neuf:1 14 h-14 h 30', 'vieux:7 16 h-17 h'], ['milieu:3']]);
    expect(seancesPrevues(s.lignes, s.de, J('2027-01-20'), J('2027-01-22'), []).map((x) => x.id)).toEqual([]); // le J3 et le J7 en retard n'y sont pas
  });
  it('vacances et période de révision finale : rien', () => {
    const s = new Suivi([ligne('a', '2027-04-18')]).faire('a', '2027-04-18');
    expect(seancesPrevues(s.lignes, s.de, J('2027-04-17'), DERNIER_TOUR, [])).toEqual([]);
    const v = new Suivi([ligne('b', '2027-02-01')]).faire('b', '2027-02-01');
    expect(seancesPrevues(v.lignes, v.de, J('2027-02-01'), J('2027-02-04'), [[J('2027-02-04'), J('2027-02-05')]])).toEqual([]);
  });
  it('un jour ne dépend que de ses J et de ses événements : faire un J aujourd\'hui, ou un bloc un autre jour, n\'y change rien', () => {
    const s = new Suivi(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'].map((d, i) => ligne(`l${i}`, d)));
    for (const [i, l] of s.lignes.entries()) s.faire(l.id, `2027-01-0${4 + i}`);
    s.faire('l1', '2027-01-06').faire('l1', '2027-01-08'); // J1 et J3 à leur date : son J7 ne regroupe rien
    const jours = Array.from({ length: 30 }, (_, i) => J('2027-01-14') + i);
    const plan = (occupe = -1): string[] => jours.map((j) => { const p = planIndicatif([h(14, 17)], j === occupe ? [h(14, 16)] : [], seancesPrevues(s.lignes, s.de, J('2027-01-12'), j, [])); return JSON.stringify([texte(p), p.reste]); });
    const avant = plan();
    s.faire('l1', '2027-01-12'); // le J7 de l1, dont la date est aujourd'hui
    expect(plan()).toEqual(avant);
    const bloc = plan(J('2027-01-18'));
    expect(jours.filter((_, i) => bloc[i] !== avant[i])).toEqual([J('2027-01-18')]);
  });
});

describe('le retard de la semaine', () => {
  it('alerte seulement s\'il monte deux dimanches de suite, recalculé d\'après ce qui a été fait', () => {
    const s = new Suivi([ligne('a', '2027-01-04'), ligne('b', '2027-01-12'), ligne('c', '2027-01-20')]);
    expect(enAttente(s.lignes, s.de, J('2027-01-10'), [])).toEqual({ nombre: 1, minutes: 90 });
    expect(retardDesDimanches(s.lignes, s.de, J('2027-01-25'), [])).toMatchObject({ attentes: [{ nombre: 1 }, { nombre: 2 }, { nombre: 3 }], monte: true });
    expect(retardDesDimanches(s.lignes, s.de, J('2027-01-24'), []).monte).toBe(true); // dimanche même : les trois derniers dimanches finis (3, 10 et 17 janvier)
    s.faire('a', '2027-01-24').faire('b', '2027-01-24');
    expect(enAttente(s.lignes, s.de, J('2027-01-17'), []).nombre).toBe(2); // ce dimanche-là, ils n'étaient pas faits
    expect(retardDesDimanches(s.lignes, s.de, J('2027-01-25'), []).monte).toBe(false);
  });
  it('un cours ajouté après coup ne change pas un dimanche passé', () => {
    const s = new Suivi([ligne('a', '2027-01-04', { cree: Date.parse('2027-01-20T12:00:00Z') })]);
    expect([enAttente(s.lignes, s.de, J('2027-01-17'), []).nombre, enAttente(s.lignes, s.de, J('2027-01-24'), []).nombre]).toEqual([0, 1]);
  });
});

// ---- journées au hasard, vérifiées règle par règle ----------------------------------------------------------------------------------------------------------
// JOURNEES=100000 DEPART=5000 : en jouer d'autres.
const JOURNEES = Number(process.env.JOURNEES ?? 2000), DEPART = Number(process.env.DEPART ?? 1);
describe('journées au hasard', () => {
  it('un J commencé : il ne bouge pas, et rien ne commence après 1 h 30 de travail sans pause, lui compris', () => {
    for (let graine = DEPART; graine < DEPART + JOURNEES; graine++) {
      const r = hasard(graine);
      const n = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
      const debut = 14 * 60 + n(0, 60), duree = n(20, 120), pris = r() < 0.4 ? [h(18, 18.5)] : [];
      const c = entree('c', n(1, 6) as Groupe, duree, { commence: true, ouvert: { debut, actif: 5 } });
      const cartes = n(0, 1) * 20;
      const l = [c, ...Array.from({ length: n(1, 7) }, (_, i) => entree(`e${i}`, n(1, 6) as Groupe, n(10, 90)))].sort((a, b) => a.groupe - b.groupe);
      const p = planDuJour(options(l, { minute: debut + 5, plages: [h(14, 20)], pris, cartes: () => cartes }));
      const dire = `graine ${graine} ${JSON.stringify(texte(p))}`;
      const x = p.places.find((y) => y.id === 'c')!;
      if (!pris.some((b) => b.debut < debut + duree)) expect([x.debut, x.fin], dire).toEqual([debut, debut + duree]);
      let travail = 0;
      for (const [i, y] of p.places.entries()) {
        const avant = p.places[i - 1];
        if (avant) expect(y.debut, dire).toBeGreaterThanOrEqual(avant.fin);
        travail = avant && y.debut - avant.fin < 5 ? travail + avant.fin - avant.debut : 0;
        if (y.genre !== 'eclair') expect(travail, dire).toBeLessThan(90);
      }
    }
  });
  it('aucune règle cassée', () => {
    for (let graine = DEPART; graine < DEPART + JOURNEES; graine++) {
      const r = hasard(graine);
      const n = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
      const debut = n(8, 14) * 60, coupe = debut + n(1, 4) * 60 + n(0, 3) * 15, reprise = coupe + n(1, 6) * 15;
      const plages = r() < 0.5 ? [{ debut, fin: coupe }] : [{ debut, fin: coupe }, { debut: reprise, fin: reprise + n(2, 14) * 15 }];
      const pris = Array.from({ length: n(0, 3) }, () => { const d = debut + n(0, 30) * 15; return occupation({ id: 'x', debut: d, fin: d + n(1, 8) * 15, type: r() < 0.5 ? 'colle' : 'cours' }); });
      const anatomique = r() < 0.2;
      const soir = anatomique ? { debut: plages.at(-1)!.fin + 30, fin: plages.at(-1)!.fin + 150 } : null;
      const l = Array.from({ length: n(0, 12) }, (_, i) => { const g = n(1, 6) as Groupe; return entree(`e${i}`, g, n(10, 100), g === 1 ? { dispo: r() < 0.3 ? debut + n(0, 200) : 0, soir: anatomique && r() < 0.5 } : {}); }).sort((a, b) => a.groupe - b.groupe);
      const total = n(0, 45);
      const o = options(l, { minute: r() < 0.5 ? 0 : debut + n(0, 300), plages, pris, soir, limite: r() < 0.2 ? null : n(0, 180), eclair: r() < 0.5 ? 20 : 0, anatomie: r() < 0.3 ? 15 : 0, cartes: () => total, reserve: r() < 0.2 ? n(1, 150) : 0 });
      const p = planDuJour(o);
      const dire = `graine ${graine} ${JSON.stringify(texte(p))} ${JSON.stringify(p.sansPlace)}`;
      const de = new Map(l.map((e) => [e.id, e]));
      // Chaque J est soit placé une fois, soit « pas de place ».
      const places = p.places.filter((x) => x.genre === 'j');
      expect([...places.map((x) => x.id), ...p.sansPlace].sort(), dire).toEqual(l.map((e) => e.id).sort());
      let travail = 0;
      for (const [i, x] of p.places.entries()) {
        const avant = p.places[i - 1];
        if (avant) expect(x.debut, dire).toBeGreaterThanOrEqual(avant.fin); // jamais deux choses en même temps
        expect(x.debut, dire).toBeGreaterThanOrEqual(o.minute);
        const e = de.get(x.id);
        // Dans une seule de mes plages ; seule la fin de la journée a une marge : un J commencé avant elle la dépasse de 15 min au plus.
        const finJour = Math.max(plages.at(-1)!.fin, soir?.fin ?? 0);
        expect([...plages, ...(e?.soir && soir ? [soir] : [])].some((h2) => h2.debut <= x.debut && x.debut < h2.fin && x.fin <= h2.fin + (e && h2.fin === finJour ? 15 : 0)), dire).toBe(true);
        expect(pris.some((b) => b.debut < x.fin && b.fin > x.debut), dire).toBe(false); // jamais sur un événement
        if (e) { expect(x.fin - x.debut, dire).toBe(e.duree); expect(x.debut, dire).toBeGreaterThanOrEqual(e.dispo); }
        travail = avant && x.debut - avant.fin < 5 ? travail + avant.fin - avant.debut : 0;
        if (x.genre !== 'eclair') expect(travail, dire).toBeLessThan(90); // jamais commencé après 1 h 30 de travail sans pause
      }
      const ec = p.places.find((x) => x.genre === 'eclair');
      if (ec) {
        const derniere = Math.max(0, ...p.places.filter((x) => x !== ec && !(soir && x.debut >= soir.debut)).map((x) => x.fin));
        const apres = retirer(plages, [...pris, { debut: 0, fin: Math.max(o.minute, derniere) }]).find((x) => x.fin - x.debut >= 20);
        if (apres) expect(ec.debut, dire).toBe(apres.debut); // juste après la dernière activité, ou au créneau libre suivant
      }
      const rattrapage = places.reduce((s, x) => { const e = de.get(x.id)!; return s + ([3, 5, 6].includes(e.groupe) ? e.duree : 0); }, 0);
      if (o.limite !== null) expect(rattrapage, dire).toBeLessThanOrEqual(o.limite);
      const placees = p.places.filter((x) => x.genre === 'cartes').reduce((s, x) => s + x.fin - x.debut, 0);
      expect(placees + p.cartesSansPlace, dire).toBe(total);
      // Les cartes n'ont cédé que pour un J0 ou un J1, et gardent 15 min face à un J1.
      const placeesAvec = (g: number): number => total - planDuJour({ ...o, ordre: l.filter((e) => e.groupe <= g) }).cartesSansPlace;
      expect(placees, dire).toBe(placeesAvec(2));
      expect(placees, dire).toBeGreaterThanOrEqual(Math.min(15, placeesAvec(1)));
      // Personne n'attend alors qu'un vrai trou l'accueillerait (les 15 min de pause de chaque côté comprises).
      const trous = retirer(retirer(plages, [...pris, { debut: 0, fin: o.minute }]), p.places);
      for (const id of p.sansPlace) {
        const e = de.get(id)!;
        if ([3, 5, 6].includes(e.groupe) && o.limite !== null && rattrapage + e.duree > o.limite) continue;
        expect(trous.some((t) => t.fin - Math.max(t.debut + 15, e.dispo) >= e.duree + 15), `${dire} ${id}`).toBe(false);
      }
      // Enlever ce qui passe après ne donne jamais une place à celui qui n'en avait pas ; ajouter ce qui passe après n'en retire aucune.
      if (l.length > 1) {
        const k = n(1, l.length - 1), debutDeListe = l.slice(0, k).map((e) => e.id);
        const court = planDuJour({ ...o, ordre: l.slice(0, k) });
        if (l[k]!.groupe >= 4) expect(p.sansPlace.filter((id) => debutDeListe.includes(id)), dire).toEqual(court.sansPlace);
      }
      expect(planDuJour(o)).toEqual(p); // toujours le même résultat
    }
  });
});
