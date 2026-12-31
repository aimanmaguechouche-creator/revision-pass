// Étape 13, « Jour de repos » n'importe quel jour, de 1 à 7 jours de suite (domain/repos.ts, services/tableau.ts). Cours et horaires inventés.
import { describe, expect, it } from 'vitest';
import { idJ, RANGS, type Rang } from '../src/domain/methodeJ';
import { changerRepos, REPOS_MAX } from '../src/domain/repos';
import { jourDe } from '../src/domain/revision';
import type { ListeJour } from '../src/services/tableau';
import { h } from './aides/plan';
import { suivants, a, annuler, avances, cible, cours, enBase, ids, indicatifs, journee, ouvrir, repos, RIEN, rien, type Site } from './aides/repos';

const LUNDI = jourDe('2027-01-11')!, [MARDI, MERCREDI, JEUDI, VENDREDI, SAMEDI, DIMANCHE] = [1, 2, 3, 4, 5, 6].map((k) => LUNDI + k) as [number, number, number, number, number, number];
const suite = (de: number, a: number): number[] => Array.from({ length: a - de + 1 }, (_, k) => de + k);
const tous = (x: ListeJour): string[] => [...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif].map((e) => e.id).sort();
const LONGUES = [h(9, 12), h(13, 22)];
// Un J chaque jour pendant deux semaines : `j<k>` tombe le lundi + k (des J30 : rien ne revient ensuite).
async function deuxSemaines(plages = LONGUES): Promise<Site> {
  const s = await ouvrir(plages, plages);
  a(s, LUNDI, 8);
  for (let k = 0; k < 14; k++) await cours(s, `j${k}`, 30, LUNDI + k);
  return s;
}
const id = (k: number): string => `j${k}:30`;
const toutFaire = async (s: Site): Promise<void> => { for (const e of s.tableau.liste().aujourdhui) expect(await (e.renfort ? s.tableau.renfortFait(e.ligne.id, e.r) : s.tableau.fait(e.ligne.id, e.r, 67)), e.id).not.toBeNull(); };

describe('un jeudi de repos avec deux CM, dont un d\'anatomie', () => {
  async function jeudi(): Promise<Site> {
    const s = await ouvrir([h(14, 20)]);
    for (const k of [3, 4]) s.e.plages.periodes[0]!.jours[k] = { plages: [h(14, 20)], anatomie: { plages: [h(14, 18)], soir: h(18.5, 20.5) } };
    a(s, MERCREDI, 13);
    await cours(s, 'm', 0, MERCREDI);
    await s.tableau.fait('m', 0, 67);
    repos(s, JEUDI);
    a(s, JEUDI, 13);
    await cours(s, 'c', 0, JEUDI);
    await cours(s, 'x', 0, JEUDI, { m: 'anat-tronc' });
    return s;
  }
  it('rien ce jour-là ; les deux J0 en premier le vendredi, « reportés », puis le J1 du mercredi', async () => {
    const s = await jeudi();
    expect(rien(s.tableau.liste())).toEqual(RIEN);
    expect(tous(s.tableau.liste())).toEqual(['c:0', 'm:1', 'x:0']);
    expect(s.tableau.demain().aujourdhui.map((e) => e.id)).toEqual(['c:0', 'x:0', 'm:1']);
    a(s, VENDREDI, 13);
    const x = s.tableau.liste();
    expect(x.aujourdhui.map((e) => [e.id, e.regroupes, s.tableau.reporte(e)])).toEqual([['c:0', [], true], ['x:0', [], true], ['m:1', [], true]]);
    expect(x.aujourdhui.every((e) => e.place.fin <= 20 * 60 && !e.soir)).toBe(true); // dans la journée, comme un J0 d'anatomie en retard
    // J1 le lendemain du J0 au plus tôt ; J3 et la suite à leur date.
    await toutFaire(s);
    for (const l of ['c', 'x']) expect(s.tableau.vue(s.tableau.ligne(l)!).etat.cases.map((c) => c.date)).toEqual([JEUDI, SAMEDI, DIMANCHE, JEUDI + 7, JEUDI + 14, JEUDI + 30]);
    a(s, SAMEDI, 9);
    const samedi = s.tableau.liste().aujourdhui.concat(s.tableau.liste().sansPlace as never);
    expect(samedi.map((e) => [e.id, e.regroupes, s.tableau.reporte(e)]).sort()).toEqual([['c:1', [], true], ['m:3', [], false], ['x:1', [], true]]);
    for (const l of ['c', 'x']) expect(await s.tableau.fait(l, 1, 67)).toHaveLength(1);
    a(s, DIMANCHE, 9);
    expect([...s.tableau.liste().aujourdhui, ...s.tableau.liste().sansPlace].filter((e) => e.r === 3 && e.ligne.id !== 'm').map((e) => [e.date, e.retard, e.regroupes])).toEqual([[DIMANCHE, 0, []], [DIMANCHE, 0, []]]);
  });
  it('un CM d\'anatomie le vendredi : le soir est à son J0 ; celui du jeudi reste dans la journée', async () => {
    const s = await jeudi();
    a(s, VENDREDI, 13);
    await cours(s, 'y', 0, VENDREDI, { m: 'anat-tronc' });
    const de = Object.fromEntries(s.tableau.liste().aujourdhui.map((e) => [e.id, e.place.debut]));
    expect(de['y:0']).toBe(18.5 * 60);
    expect(de['x:0']).toBeLessThan(18 * 60);
  });
  it('le J0 pas fait le vendredi : encore en premier le samedi, jamais regroupé ni perdu ; ce n\'est plus « reporté »', async () => {
    const s = await jeudi();
    a(s, SAMEDI, 9);
    const x = s.tableau.liste();
    expect([...x.aujourdhui, ...x.sansPlace].filter((e) => e.r === 0).map((e) => [e.id, s.tableau.reporte(e)]).sort()).toEqual([['c:0', false], ['x:0', false]]);
  });
  it('jours à venir, vus pendant le repos : le J0 le premier jour travaillé, son J1 le lendemain, jamais un J d\'un cours pas encore appris', async () => {
    const s = await jeudi();
    s.e.plages.periodes[0]!.jours[6] = { plages: LONGUES };
    repos(s, VENDREDI, SAMEDI);
    expect(indicatifs(s, DIMANCHE)).toEqual(['c:0', 'm:3', 'x:0']); // le J3 de c et de x tombe ce dimanche ; m:3 (45 min) comble la fin de la matinée
    expect(indicatifs(s, LUNDI + 7).sort()).toEqual(['c:3', 'x:3']); // J1 et J3 : une seule séance
    expect(indicatifs(s, MERCREDI + 7)).toEqual(['m:7']);
    expect(indicatifs(s, JEUDI + 7).sort()).toEqual(['c:7', 'x:7']);
  });
});

describe('n\'importe quels jours', () => {
  it.each([
    ['un lundi', [LUNDI + 7]], ['un vendredi', [VENDREDI]], ['trois jours de suite', suite(MARDI, JEUDI)], ['sept jours de suite', suite(MARDI, LUNDI + 7)], ['du vendredi au lundi', suite(VENDREDI, LUNDI + 7)],
  ] as const)('%s : rien ces jours-là, la veille n\'avance rien à plus de 2 jours, tout est là ensuite, une seule fois', async (_n, jours) => {
    const s = await deuxSemaines(), premier = jours[0]!, veille = premier - 1, apres = jours.at(-1)! + 1;
    for (let d = LUNDI; d < veille; d++) { a(s, d, 9); await toutFaire(s); }
    a(s, veille, 9);
    const sans = s.tableau.liste();
    repos(s, ...jours);
    const x = s.tableau.liste();
    expect(avances(s)).toEqual(jours.slice(0, 2).map((d) => id(d - LUNDI)).sort());
    expect(x.aujourdhui.slice(0, sans.aujourdhui.length).map((e) => [e.id, e.place])).toEqual(sans.aujourdhui.map((e) => [e.id, e.place]));
    const reste = jours.slice(2).map((d) => id(d - LUNDI));
    if (apres > veille + 1) { expect(indicatifs(s, apres)[0]).toBe(id(apres - LUNDI)); expect(suivants(s, apres).filter((y) => reste.includes(y)).sort()).toEqual([...reste].sort()); } // au-delà de 3 h de rattrapage : les jours d'après, avec une heure
    for (const d of jours) expect(d === veille + 1 ? s.tableau.demain().aujourdhui : indicatifs(s, d)).toEqual([]);
    await toutFaire(s);
    for (const d of jours) { a(s, d, 10); expect(rien(s.tableau.liste())).toEqual(RIEN); }
    a(s, apres, 9);
    expect(tous(s.tableau.liste())).toEqual([id(apres - LUNDI), ...reste].sort());
    expect(s.tableau.liste().aujourdhui.concat(s.tableau.liste().sansPlace as never).filter((e) => s.tableau.reporte(e)).map((e) => e.id).sort()).toEqual([...reste].sort());
    for (const l of s.tableau.toutes()) expect(s.tableau.vue(l).etat.cases.map((c) => c.date)).toEqual(RANGS.map((r) => l.j0 + r)); // aucune date ne change
  });
  it('mercredi, veille d\'un jeudi de repos : un J1 et un J du jeudi dont le cours a déjà un J le mercredi restent où ils sont', async () => {
    const s = await ouvrir(LONGUES, LONGUES);
    a(s, MERCREDI, 9);
    await cours(s, 'n', 0, MERCREDI); // J1 le jeudi
    await cours(s, 'k', 3, VENDREDI); // J1 le mercredi, J3 le vendredi
    await cours(s, 'ok', 7, JEUDI);
    repos(s, JEUDI, VENDREDI);
    expect(ids(s.tableau.liste())).toEqual(['k:1', 'n:0', 'ok:7 avancé']);
  });
});

describe('réserve pour les J0', () => {
  const reserve = (x: ListeJour): number => x.places.filter((p) => p.genre === 'reserve').reduce((t, p) => t + p.fin - p.debut, 0);
  it('aucune un jour de repos ; le premier jour travaillé garde la sienne, même après 7 jours de repos sans cours ajouté', async () => {
    const s = await ouvrir(LONGUES, LONGUES);
    s.e.plages.cours = [true, true, true, true, false, false, false];
    a(s, LUNDI, 8);
    await cours(s, 'c', 0, LUNDI);
    repos(s, ...suite(MARDI, LUNDI + 7));
    a(s, LUNDI + 7, 8);
    expect(reserve(s.tableau.liste())).toBe(0);
    expect(reserve(s.tableau.demain())).toBe(150);
    a(s, MARDI + 7, 8);
    expect(reserve(s.tableau.liste())).toBe(150);
    annuler(s, ...suite(MARDI, LUNDI + 7)); // sans repos : huit jours sans cours ajouté, comme avant
    expect(reserve(s.tableau.liste())).toBe(0);
  });
});

describe('repos posé en pleine journée, malade à midi', () => {
  it('ce qui est fait reste fait, le J commencé se reprend, le J0 pas fait est reporté ; annulé : comme avant', async () => {
    const faire = async (): Promise<Site> => {
      const s = await ouvrir(LONGUES, LONGUES);
      a(s, MERCREDI, 9);
      await cours(s, 'f', 7, MERCREDI); await cours(s, 'o', 7, MERCREDI); await cours(s, 'z', 0, MERCREDI); await cours(s, 'd', 7, JEUDI);
      s.tableau.liste();
      await s.tableau.fait('f', 7, 67);
      a(s, MERCREDI, 11.5);
      expect(await s.revision.commencer(cible('o:7'))).not.toBeNull();
      a(s, MERCREDI, 12);
      s.tableau.liste();
      return s;
    };
    const s = await faire(), t = await faire(), avant = await enBase(s);
    expect(s.tableau.prevusLe([MERCREDI, JEUDI])).toEqual({ j: 4, renforts: 0, minutes: 240 }); // o, z et son J1 du jeudi, d
    repos(s, MERCREDI, JEUDI);
    expect(rien(s.tableau.liste())).toEqual(RIEN);
    expect(s.tableau.liste().facultatif.map((e) => [e.id, e.commence]).sort()).toEqual([['o:7', true], ['z:0', false]]);
    expect(await enBase(s)).toBe(avant);
    a(s, VENDREDI, 9);
    const x = s.tableau.liste();
    expect(tous(x)).toEqual(['d:7', 'o:7', 'z:0']);
    expect(x.aujourdhui.filter((e) => !e.commence).map((e) => e.id)).toEqual(['z:0', 'd:7']);
    expect(x.aujourdhui.every((e) => s.tableau.reporte(e))).toBe(true);
    // Annulé le mercredi : le même plan que si rien n'avait été posé.
    a(s, MERCREDI, 12);
    s.tableau.liste();
    annuler(s, MERCREDI, JEUDI);
    s.tableau.liste();
    expect([s.tableau.liste(), s.tableau.demain()].map((y) => y.aujourdhui.map((e) => [e.id, e.place]))).toEqual([t.tableau.liste(), t.tableau.demain()].map((y) => y.aujourdhui.map((e) => [e.id, e.place])));
  });
  it('un J avancé ce matin-là (veille d\'un repos), puis la journée elle-même en repos : fait sur papier, il se note encore', async () => {
    const s = await deuxSemaines();
    a(s, MERCREDI, 9);
    for (const l of ['j0', 'j1']) await s.tableau.fait(l, 30, 67);
    repos(s, JEUDI);
    expect(avances(s)).toEqual(['j3:30']);
    a(s, MERCREDI, 12);
    repos(s, MERCREDI);
    expect(rien(s.tableau.liste())).toEqual(RIEN);
    expect(tous(s.tableau.liste())).toEqual(['j2:30', 'j3:30']);
    await s.tableau.recharger();
    expect(await s.tableau.fait('j3', 30, 67)).toHaveLength(1);
  });
});

describe('changer un repos (calcul pur)', () => {
  const AUJ = LUNDI;
  const essai = (de: number, a: number, deja: number[] = [], remplace: number[] = [], auj = AUJ) => changerRepos({ de, a, auj, estRepos: (d) => deja.includes(d), remplace });
  it('un repos seul ; deux qui se touchent n\'en font qu\'un ; deux qui se chevauchent aussi', () => {
    expect(essai(JEUDI, JEUDI)).toEqual({ bloc: [JEUDI], oui: [JEUDI], non: [] });
    expect(essai(VENDREDI, SAMEDI, [JEUDI])).toEqual({ bloc: suite(JEUDI, SAMEDI), oui: [VENDREDI, SAMEDI], non: [] });
    expect(essai(MERCREDI, VENDREDI, [JEUDI, VENDREDI, SAMEDI])).toEqual({ bloc: suite(MERCREDI, SAMEDI), oui: [MERCREDI], non: [] });
    expect(essai(JEUDI, JEUDI, [MARDI, MERCREDI, VENDREDI])).toEqual({ bloc: suite(MARDI, VENDREDI), oui: [JEUDI], non: [] });
    expect(essai(SAMEDI, SAMEDI, [JEUDI]).bloc).toEqual([SAMEDI]); // un jour entre les deux : deux repos
  });
  it('modifié : raccourci, prolongé, déplacé ; un jour déjà passé reste un jour de repos', () => {
    const bloc = suite(JEUDI, DIMANCHE);
    expect(essai(JEUDI, VENDREDI, bloc, bloc)).toEqual({ bloc: [JEUDI, VENDREDI], oui: [], non: [SAMEDI, DIMANCHE] });
    expect(essai(JEUDI, LUNDI + 7, bloc, bloc)).toEqual({ bloc: suite(JEUDI, LUNDI + 7), oui: [LUNDI + 7], non: [] });
    expect(essai(MARDI, MARDI, bloc, bloc)).toEqual({ bloc: [MARDI], oui: [MARDI], non: bloc });
    expect(essai(VENDREDI, VENDREDI, bloc, bloc, VENDREDI)).toEqual({ bloc: [JEUDI, VENDREDI], oui: [], non: [SAMEDI, DIMANCHE] });
  });
  it('refusé : 8 jours de suite, voisins et jours passés compris ; dates à l\'envers, passées, ou après le 18 avril', () => {
    expect(REPOS_MAX).toBe(7);
    expect(essai(LUNDI, DIMANCHE).erreur).toBeUndefined();
    expect(essai(LUNDI, LUNDI + 7).erreur).toBe('long');
    expect(essai(MARDI, DIMANCHE, [LUNDI, LUNDI + 7]).erreur).toBe('long');
    expect(essai(MARDI, DIMANCHE, [LUNDI - 1, LUNDI], [], MARDI).erreur).toBe('long');
    expect(essai(JEUDI, MERCREDI).erreur).toBe('ordre');
    expect(essai(LUNDI - 1, LUNDI).erreur).toBe('dates');
    const avril = jourDe('2027-04-18')!;
    expect(essai(avril, avril, [], [], avril - 3).erreur).toBeUndefined();
    expect(essai(avril, avril + 1, [], [], avril - 3).erreur).toBe('dates');
  });
});

describe('deux repos qui se touchent, raccourcir, prolonger', () => {
  it('jeudi puis vendredi : la veille est le mercredi ; prolongé ou raccourci : exactement comme choisi du premier coup', async () => {
    const s = await deuxSemaines(), t = await deuxSemaines();
    for (const x of [s, t]) { a(x, MERCREDI, 9); for (const l of ['j0', 'j1']) await x.tableau.fait(l, 30, 67); x.tableau.liste(); }
    const plan = (x: Site) => [x.tableau.liste(), x.tableau.demain(), ...suite(VENDREDI, VENDREDI + 14).map((d) => x.tableau.aVenir(d))];
    repos(s, JEUDI);
    expect(avances(s)).toEqual(['j3:30']);
    repos(s, VENDREDI);
    expect(avances(s)).toEqual(['j3:30', 'j4:30']);
    repos(t, JEUDI, VENDREDI);
    t.tableau.liste();
    expect(plan(s)).toEqual(plan(t));
    repos(s, SAMEDI, DIMANCHE); s.tableau.liste();
    expect(avances(s)).toEqual(['j3:30', 'j4:30']); // jamais plus de 2 jours d'avance
    annuler(s, SAMEDI, DIMANCHE); s.tableau.liste();
    expect(plan(s)).toEqual(plan(t));
    annuler(s, JEUDI, VENDREDI); annuler(t, JEUDI, VENDREDI);
    expect(ids(s.tableau.liste())).toEqual(['j2:30']);
    expect(plan(s)).toEqual(plan(t));
  });
});

describe('repos collé à autre chose', () => {
  it('à des vacances, avant ou après : aucun J perdu ni montré deux fois ; la veille des vacances n\'avance rien', async () => {
    const s = await deuxSemaines();
    s.e.vacances = [[JEUDI, VENDREDI]];
    repos(s, MERCREDI, SAMEDI);
    a(s, MARDI, 9);
    // Les dates des J après les vacances glissent de deux jours, comme toujours.
    const vus = [...avances(s), ...suite(MERCREDI, MERCREDI + 25).flatMap((d) => (d === MERCREDI ? [] : indicatifs(s, d)))];
    expect(vus.filter((x, i) => vus.indexOf(x) !== i)).toEqual([]);
    for (const d of suite(JEUDI, SAMEDI)) expect(indicatifs(s, d)).toEqual([]);
    expect(s.tableau.apresRepos([MERCREDI])).toBe(DIMANCHE);
    a(s, VENDREDI, 9);
    expect(s.tableau.liste()).toMatchObject({ vacances: true, repos: false });
    a(s, DIMANCHE, 9);
    expect(s.tableau.liste().aujourdhui.length).toBeGreaterThan(0);
  });
  it('CM un jour de vacances, puis un repos : son J0 est montré le premier jour travaillé, comme les autres', async () => {
    const s = await ouvrir(LONGUES, LONGUES);
    s.e.vacances = [[MARDI, MERCREDI]];
    repos(s, JEUDI, VENDREDI);
    a(s, MERCREDI, 9);
    await cours(s, 'c', 0, MERCREDI);
    for (const d of [MERCREDI, JEUDI]) { a(s, d, 10); expect(indicatifs(s, SAMEDI)).toEqual(['c:0']); }
    a(s, SAMEDI, 10);
    expect(ids(s.tableau.liste())).toEqual(['c:0']);
  });
  it('à la pause pédagogique : le repos compte pendant la pause, la limite habituelle revient après', async () => {
    const s = await deuxSemaines();
    s.e.pause = [[JEUDI, DIMANCHE]];
    repos(s, DIMANCHE, LUNDI + 7);
    a(s, SAMEDI, 9);
    expect([s.tableau.liste().limite, avances(s)]).toEqual([null, ['j6:30', 'j7:30']]); // pas de limite pendant la pause : tout tient, la veille avance
    a(s, DIMANCHE, 9);
    expect(rien(s.tableau.liste())).toEqual(RIEN);
    a(s, MARDI + 7, 9);
    const x = s.tableau.liste();
    expect([x.limite, x.rattrapage <= 180, tous(x)]).toEqual([180, true, suite(0, 8).map(id).sort()]);
  });
  it('au 18 avril : plus aucun jour après ; seul le J0 d\'un CM d\'avant reste à faire le 19', async () => {
    const s = await ouvrir(LONGUES, LONGUES), avril = jourDe('2027-04-18')!;
    a(s, avril - 3, 9);
    await cours(s, 'x', 7, avril - 1);
    await cours(s, 'v', 7, avril);
    repos(s, avril - 2, avril - 1, avril);
    expect(avances(s)).toEqual(['x:7']); // le 17 : deux jours ; le 18 en est à trois
    expect(s.tableau.apresRepos([avril - 2, avril - 1, avril])).toBeNull();
    a(s, avril, 9);
    await cours(s, 'c', 0, avril);
    expect(rien(s.tableau.liste())).toEqual(RIEN);
    a(s, avril + 1, 9);
    expect(tous(s.tableau.liste())).toEqual(['c:0']);
  });
});

describe('« Ton retard monte depuis deux dimanches »', () => {
  it.each([['mercredi', MERCREDI], ['lundi', LUNDI], ['vendredi', VENDREDI]])('un %s de repos dans la semaine : ce dimanche-là ne la déclenche pas', async (_n, jour) => {
    const faire = async (avec: boolean): Promise<boolean> => {
      const s = await ouvrir();
      a(s, LUNDI, 9);
      await cours(s, 'x', 7, LUNDI - 4);
      await cours(s, 'y', 7, jour); await cours(s, 'z', 7, jour);
      for (const l of s.tableau.toutes()) (l as { cree: number }).cree = 0;
      if (avec) repos(s, jour);
      a(s, LUNDI + 7, 9);
      return s.tableau.retard().monte;
    };
    expect([await faire(false), await faire(true)]).toEqual([true, false]);
  });
});

describe('équilibrage activé, repos en semaine', () => {
  const preparer = async (eq: boolean): Promise<Site> => {
    const s = await ouvrir([h(14, 21)], LONGUES);
    s.e.equilibre = eq;
    a(s, MARDI, 13);
    await cours(s, 'm', 7, MARDI);
    for (const x of ['a', 'b', 'c', 'd']) await cours(s, x, 7, MERCREDI);
    for (const x of ['e', 'f']) await cours(s, x, 7, JEUDI);
    s.tableau.liste();
    return s;
  };
  it('le mardi sans repos : il équilibre avec le mercredi (la preuve que le cas existe)', async () => {
    expect(avances(await preparer(true)).length).toBeGreaterThan(0);
    expect(avances(await preparer(false))).toEqual([]);
  });
  it.each([['mercredi', [MERCREDI]], ['mercredi et jeudi', [MERCREDI, JEUDI]], ['jeudi', [JEUDI]], ['mardi, le jour même', [MARDI]]] as const)('repos %s : même plan, équilibrage activé ou coupé ; annulé : exactement comme avant, app rouverte ou non', async (_n, jours) => {
    const s = await preparer(true), t = await preparer(true), c = await preparer(false);
    repos(s, ...jours); repos(c, ...jours);
    expect(ids(s.tableau.liste())).toEqual(ids(c.tableau.liste()));
    expect(s.tableau.liste().repousses).toEqual([]);
    await s.tableau.recharger();
    expect(ids(s.tableau.liste())).toEqual(ids(c.tableau.liste()));
    annuler(s, ...jours);
    expect(s.tableau.liste()).toEqual(t.tableau.liste());
    await s.tableau.recharger();
    expect([s.tableau.liste(), s.tableau.demain()]).toEqual([t.tableau.liste(), t.tableau.demain()]);
    expect(s.e.garde).toEqual(t.e.garde);
  });
});

it('J reporté : seulement tant que tous les jours depuis sa date étaient en repos ou en vacances', async () => {
  const s = await ouvrir(LONGUES, LONGUES);
  a(s, MERCREDI, 9);
  await cours(s, 'x', 7, JEUDI);
  repos(s, JEUDI, SAMEDI); // le vendredi, entre les deux, est travaillé
  const e = { ligne: s.tableau.ligne('x')!, renfort: false, r: 7 as Rang, regroupes: [], date: JEUDI };
  expect(suite(JEUDI, DIMANCHE).map((d) => s.tableau.reporte(e, d))).toEqual([false, true, false, false]);
  expect(idJ('x', 7)).toBe('x:7');
  expect(journee(s, JEUDI).repos).toBe(true);
});
