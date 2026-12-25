// Étape 13, équilibrage de deux jours qui se suivent (domain/equilibre.ts, services/tableau.ts). Cours et horaires inventés.
import { describe, expect, it } from 'vitest';
import { etatLigne, idJ, RANGS, type JourJ, type Ligne, type Rang, type Ressenti } from '../src/domain/methodeJ';
import { copieJour, type ReglagesPlages } from '../src/domain/plages';
import { jourDe, type Plage } from '../src/domain/revision';
import type { Cible } from '../src/domain/seance';
import { lireReglagesTableau, reglagesTableauParDefaut } from '../src/domain/tableau';
import type { ListeJour } from '../src/services/tableau';
import { h } from './aides/plan';
import { site } from './aides/site';

const J = (iso: string): number => jourDe(iso)!;
const ligne = (id: string, j0: string): Ligne => ({ id, m: 'bca', c: null, titre: `Cours ${id}`, j0: J(j0), pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: 0 });
const fait = (l: Ligne, r: Rang, d: number): JourJ => ({ id: idJ(l.id, r), ligne: l.id, r, etat: 'fait', d, s: 67, f: null });

describe('un J7 fait la veille', () => {
  it('laisse J14 et J30 à leur date, sans regroupement ni renfort, et n\'est jamais en retard', () => {
    const l = ligne('a', '2027-01-06'); // J7 le mercredi 13, J14 le 20, J30 le 5 février
    const jours = [fait(l, 0, l.j0), fait(l, 1, l.j0 + 1), fait(l, 3, l.j0 + 3)];
    const avec = [...jours, fait(l, 7, l.j0 + 6)];
    for (let d = l.j0 + 6; d < l.j0 + 14; d++) {
      const e = etatLigne(l, avec, d, []);
      expect([e.seance, e.renfort, e.suivant]).toEqual([null, null, { r: 14, date: l.j0 + 14 }]);
      expect(e.cases.map((c) => [c.r, c.date - l.j0, c.etat])).toEqual([[0, 0, 'fait'], [1, 1, 'fait'], [3, 3, 'fait'], [7, 7, 'fait'], [14, 14, 'a-venir'], [30, 30, 'a-venir']]);
    }
    expect(etatLigne(l, avec, l.j0 + 14, []).seance).toEqual({ r: 14, regroupes: [], date: l.j0 + 14, premier: l.j0 + 14, retard: 0 });
    expect(etatLigne(l, [...avec, fait(l, 14, l.j0 + 14)], l.j0 + 30, []).seance).toMatchObject({ r: 30, regroupes: [], retard: 0 });
  });
});

// ---- avec le vrai tableau, la vraie révision et une vraie base --------------------------------------------------------------------------------------
const LUNDI = J('2027-01-11');
type Site = Awaited<ReturnType<typeof site>>;
const a = (s: Site, jour: number, heure: number): void => { s.e.t = (jour * 1440 + Math.round(heure * 60) - 60) * 60_000; };
async function ouvrir(cours = false, semaine = [h(14, 21)]): Promise<Site> {
  const s = await site({ fichiers: [], tableau: true });
  const plages: ReglagesPlages = { periodes: [{ des: '2026-12-14', jours: Array.from({ length: 7 }, (_, k) => copieJour({ plages: k < 5 ? semaine : [h(10, 13)] })) }], cours: Array.from({ length: 7 }, (_, k) => cours && k < 4) };
  Object.assign(s.e, { plages, vacances: [], anatomie: 0, equilibre: true });
  a(s, LUNDI, 13);
  return s;
}
// Un cours dont le J`r` tombe `dans` jours après lundi ; les J d'avant sont faits à leur date.
const cours = (s: Site, id: string, r: Rang, dans: number, m: 'bca' | 'anat-tronc' = 'bca') => s.tableau.ajouter({ id, m, chapitre: null, titre: `Cours ${id}`, j0: LUNDI + dans - r, plage: null, dif: 'moyen', long: 'moyenne', reponses: Object.fromEntries(RANGS.filter((x) => x < r).map((x) => [x, 67])) as Record<number, Ressenti> });
const ids = (x: ListeJour): string[] => x.aujourdhui.map((e) => `${e.id}${e.avance ? ' avancé' : ''}`).sort();
const fin = (x: ListeJour): number => Math.max(...x.places.map((p) => p.fin));
const ecart = (s: Site): number => fin(s.tableau.demain()) - fin(s.tableau.liste());
const sans = <T>(s: Site, f: () => T): T => { s.e.equilibre = false; const x = f(); s.e.equilibre = true; return x; };
const enBase = async (s: Site) => JSON.stringify([await s.base.lireTout('lignes'), await s.base.lireTout('jours'), await s.base.lireTout('seances')]);
const cible = (j: string): Cible => ({ g: 'j', m: 'bca', c: null, p: null, j });
// Lundi : un J ; mardi : quatre.
async function leger(): Promise<Site> {
  const s = await ouvrir();
  await cours(s, 'l', 7, 0);
  for (const x of ['m1', 'm2', 'm3', 'm4']) await cours(s, x, 7, 1);
  return s;
}
async function charge(): Promise<Site> {
  const s = await ouvrir();
  for (const x of ['l1', 'l2', 'l3', 'l4']) await cours(s, x, 7, 0);
  await cours(s, 'm', 7, 1);
  return s;
}

describe('jour léger puis chargé : un J de demain est avancé', () => {
  it('l\'écart diminue, personne ne perd sa place, rien n\'est écrit, demain ne le montre plus', async () => {
    const s = await leger(), avant = await enBase(s);
    const [x, e] = sans(s, () => [ids(s.tableau.liste()), ecart(s)]);
    expect(x).toEqual(['l:7']);
    const y = s.tableau.liste();
    expect(ids(y)).toEqual(['l:7', 'm4:7 avancé']); // le dernier de l'ordre de demain
    expect(y.aujourdhui.at(-1)).toMatchObject({ id: 'm4:7', date: LUNDI + 1, retard: 0, groupe: 4 });
    expect(Math.abs(ecart(s))).toBeLessThan(e);
    expect(fin(y)).toBeLessThanOrEqual(fin(s.tableau.demain()) + 15);
    expect(ids(s.tableau.demain())).toEqual(['m1:7', 'm2:7', 'm3:7']);
    expect([y.sansPlace, s.tableau.demain().sansPlace, y.repousses]).toEqual([[], [], []]);
    expect(s.tableau.liste()).toEqual(y);
    expect(await enBase(s)).toBe(avant);
    expect(s.tableau.retard()).toEqual(sans(s, () => s.tableau.retard()));
  });
  it('choix gardé tant que le plan l\'est, à la réouverture aussi, et quand un J est fini plus tôt', async () => {
    const s = await leger(), x = ids(s.tableau.liste());
    await s.tableau.recharger();
    expect(ids(s.tableau.liste())).toEqual(x);
    a(s, LUNDI, 14.5);
    await s.tableau.fait('l', 7, 67);
    expect(ids(s.tableau.liste())).toContain('m4:7 avancé');
  });
  it('fait la veille : noté aujourd\'hui, J14 et J30 à leur date, puis « Annuler » remet tout', async () => {
    const s = await leger();
    s.tableau.liste();
    const base = await enBase(s), etat = JSON.stringify(s.tableau.vue(s.tableau.ligne('m4')!).etat);
    expect(await s.tableau.fait('m4', 7, 67)).toMatchObject(expect.arrayContaining([expect.objectContaining({ id: 'm4:7', etat: 'fait', d: LUNDI })]) as never);
    const cases = () => s.tableau.vue(s.tableau.ligne('m4')!).etat.cases.map((c) => c.date);
    expect(cases().slice(-2)).toEqual([LUNDI - 6 + 14, LUNDI - 6 + 30]);
    s.tableau.liste();
    await s.tableau.annuler('m4', 'm4:7');
    expect(await enBase(s)).toBe(base);
    expect(JSON.stringify(s.tableau.vue(s.tableau.ligne('m4')!).etat)).toBe(etat);
    expect(ids(s.tableau.liste())).toEqual(['l:7', 'm4:7 avancé']);
  });
  it('pas fait : le lendemain il est à sa date, sans retard ; seulement un J que le plan a avancé', async () => {
    const s = await leger();
    s.tableau.liste();
    expect(await s.tableau.fait('m1', 7, 67)).toBeNull(); // pas avancé : refusé, comme avant
    a(s, LUNDI + 1, 13);
    s.e.equilibre = false; // sinon il peut, ce jour-là, être repoussé comme un autre
    expect(s.tableau.liste().aujourdhui.find((e) => e.id === 'm4:7')).toMatchObject({ retard: 0, regroupes: [], groupe: 4, date: LUNDI + 1 });
    expect(s.tableau.liste().aujourdhui.find((e) => e.id === 'm4:7')).not.toHaveProperty('avance');
  });
  it('il ne tient plus dans la journée : à part, sans heure, mais je peux encore le noter jusqu\'au soir', async () => {
    const s = await leger();
    s.tableau.liste();
    const part = () => s.tableau.liste().notables.map((e) => e.id);
    expect(part()).toEqual([]);
    a(s, LUNDI, 16.5); s.tableau.liste();
    a(s, LUNDI, 22);
    expect([ids(s.tableau.liste()), part()]).toEqual([[], ['m4:7']]);
    expect(ids(s.tableau.demain())).toContain('m4:7'); // pas fait : toujours prévu demain
    await s.tableau.recharger();
    expect(part()).toEqual(['m4:7']);
    expect(await s.tableau.saisir([{ id: 'l', r: 7, renfort: false, s: 67 }, { id: 'm4', r: 7, renfort: false, s: 67 }])).toBe(2);
    expect(await s.base.lire('jours', 'm4:7')).toMatchObject({ etat: 'fait', d: LUNDI });
    expect(part()).toEqual([]);
    await s.tableau.annuler('m4', 'm4:7'); // annulé trop tard pour lui rendre une heure : il reste notable
    expect(part()).toEqual(['m4:7']);
    a(s, LUNDI + 1, 13);
    expect(part()).toEqual([]);
    expect(await s.tableau.fait('m4', 7, 67)).not.toBeNull();
  });
  it('commencé, app fermée puis rouverte, plan perdu ou interrupteur coupé : il se reprend et se finit', async () => {
    const s = await leger();
    a(s, LUNDI, 14);
    s.tableau.liste();
    const x = (await s.revision.commencer(cible('m4:7')))!;
    expect(x).toMatchObject({ j: 'm4:7', prev: 60 });
    s.e.garde = []; s.e.equilibre = false;
    await s.relire();
    expect(s.tableau.liste().aujourdhui.find((e) => e.id === 'm4:7')).toMatchObject({ commence: true, avance: true, place: { debut: 14 * 60 } });
    s.e.equilibre = true;
    expect(s.revision.seanceJ('m4:7')?.seance.id).toBe(x.id);
    await s.revision.relire(x.id); s.e.t += 20 * 60_000;
    expect((await s.revision.relu(x.id))!.fin).not.toBeNull();
    expect(await s.base.lire('jours', 'm4:7')).toMatchObject({ etat: 'fait', d: LUNDI });
    expect(ids(s.tableau.liste())).not.toContain('m4:7 avancé');
    expect(ids(s.tableau.demain())).not.toContain('m4:7');
  });
  it('commencé avant minuit, fini le lendemain ou après 4 h : jamais perdu', async () => {
    const s = await leger();
    a(s, LUNDI, 14); s.tableau.liste();
    const x = (await s.revision.commencer(cible('m4:7')))!;
    a(s, LUNDI + 1, 13);
    expect(s.revision.seanceJ('m4:7')?.seance.id).toBe(x.id);
    expect(s.tableau.liste().aujourdhui.find((e) => e.id === 'm4:7')).toMatchObject({ commence: true, retard: 0 });
  });
});

describe('ce qui n\'est jamais avancé', () => {
  it('J0, J1, J en retard ou regroupé, cours déjà travaillé aujourd\'hui', async () => {
    const s = await ouvrir();
    await cours(s, 'l', 7, 0);
    for (const x of ['u1', 'u2', 'u3', 'u4', 'u5']) await cours(s, x, 1, 1); // J1 demain : leur J0 est d'aujourd'hui
    for (const x of ['u1', 'u2', 'u3', 'u4', 'u5']) await s.tableau.fait(x, 0, 67);
    expect(ecart(s)).toBeGreaterThan(45);
    expect(ids(s.tableau.liste())).toEqual(['l:7']);
    const t = await ouvrir();
    await cours(t, 'l', 7, 0);
    for (const x of ['r1', 'r2', 'r3', 'r4']) { await cours(t, x, 14, 1); await t.tableau.annuler(x, `${x}:7`); } // J7 raté : à faire aujourd'hui déjà
    expect(ids(t.tableau.liste()).some((x) => x.includes('avancé'))).toBe(false);
  });
  it('veille d\'un soir d\'anatomie : rien n\'est avancé, ma journée finirait plus tard pour rien', async () => {
    const s = await ouvrir();
    const jours = s.e.plages.periodes[0]!.jours;
    jours[1] = { plages: [h(14, 21)], anatomie: { plages: [h(14, 18)], soir: h(19, 21) } };
    await cours(s, 'l', 7, 0);
    for (const x of ['m1', 'm2', 'm3']) await cours(s, x, 7, 1);
    // Le J0 du jour J+1 ne peut pas être ajouté d'avance : le même calcul, un jour de soir fixé.
    const { equilibrer } = await import('../src/domain/equilibre');
    const e = (id: string, date: number) => ({ id, date, r: 7, renfort: false, retard: 0, regroupes: [], ligne: { id } }) as never;
    const journee = (l: unknown[], fins: number) => ({ o: { ordre: l, plages: [h(14, 21)], minute: 780, reserve: 0, anatomie: 0, eclair: 0 }, plan: { places: [...l.map((x) => ({ id: (x as { id: string }).id, genre: 'j', debut: 840, fin: 900 })), { id: 'f', genre: 'j', debut: 840, fin: fins }], sansPlace: [], cartesSansPlace: 0 } }) as never;
    const vus: string[][] = [];
    const c = equilibrer({ auj: LUNDI, avant: { avances: [], repousses: [] }, travailles: new Set(), essayer: (x) => { vus.push(x.avances); const n = x.avances.length; return { auj: journee([...x.avances.map((id) => e(id, LUNDI + 1))], 900 + 60 * n), demain: journee(['m1', 'm2', 'm3'].filter((id) => !x.avances.includes(id)).map((id) => e(id, LUNDI + 1)), 21 * 60) }; } });
    expect(c).toEqual({ avances: [], repousses: [] });
    expect(vus.length).toBe(4); // les trois ont été essayés, aucun ne fait finir demain plus tôt
  });
  it('réserve pour les J0 encore dans le plan, vendredi, vacances et pause : rien', async () => {
    const s = await ouvrir(true);
    await cours(s, 'l', 7, 0);
    for (const x of ['m1', 'm2', 'm3', 'm4']) await cours(s, x, 7, 1);
    await s.tableau.ajouter({ id: 'n', m: 'bca', chapitre: null, titre: 'Cours n', j0: LUNDI, plage: null, dif: 'moyen', long: 'courte' });
    const x = s.tableau.liste();
    expect(x.places.some((p) => p.genre === 'reserve')).toBe(true);
    expect([ids(x), x.repousses]).toEqual([['l:7', 'n:0'], []]);
    for (const [quoi, dans] of [['vendredi', 4], ['vacances', 0], ['pause', 0]] as const) {
      const t = await ouvrir();
      a(t, LUNDI + dans, 13);
      await cours(t, 'l', 7, dans);
      for (const y of ['m1', 'm2', 'm3', 'm4']) await cours(t, y, 7, dans + 1);
      const loin: Plage[] = [[LUNDI + 1, LUNDI + 1]];
      if (quoi === 'vacances') t.e.vacances = loin; else if (quoi === 'pause') t.e.pause = loin;
      expect([ids(t.tableau.liste()).filter((y) => y.includes('avancé')), t.tableau.liste().repousses], quoi).toEqual([[], []]);
    }
  });
});

describe('jour chargé puis léger : un J est repoussé à demain', () => {
  it('l\'écart diminue, tout a une place demain, il n\'est pas « sans place »', async () => {
    const s = await charge(), avant = await enBase(s);
    const [e, f] = sans(s, () => [Math.abs(ecart(s)), fin(s.tableau.liste())]);
    const x = s.tableau.liste();
    expect(x.repousses.map((y) => y.id)).toEqual(['l4:7']);
    expect([ids(x), x.sansPlace]).toEqual([['l1:7', 'l2:7', 'l3:7'], []]);
    expect(fin(x)).toBeLessThan(f);
    expect(Math.abs(ecart(s))).toBeLessThan(e);
    expect(ids(s.tableau.demain())).toEqual(['l4:7', 'm:7']);
    expect(s.tableau.demain().sansPlace).toEqual([]);
    expect(await enBase(s)).toBe(avant);
    await s.tableau.recharger();
    expect(s.tableau.liste()).toEqual(x);
  });
  it('jamais une deuxième fois : le lendemain, un J en retard comme un autre', async () => {
    const s = await charge();
    expect(s.tableau.liste().repousses).toHaveLength(1);
    for (const x of ['l1', 'l2', 'l3']) await s.tableau.fait(x, 7, 67);
    for (const x of ['n1', 'n2', 'n3']) await cours(s, x, 7, 1);
    a(s, LUNDI + 1, 13);
    const x = s.tableau.liste();
    expect(x.repousses.map((y) => y.id)).not.toContain('l4:7');
    expect(x.repousses.length).toBeGreaterThan(0); // un autre l'est, à sa place
    expect(x.aujourdhui.find((y) => y.id === 'l4:7')).toMatchObject({ retard: 1, groupe: 5 });
  });
  it('je peux le faire quand même, à la main ou dans le site', async () => {
    const s = await charge();
    a(s, LUNDI, 14);
    s.tableau.liste();
    const x = (await s.revision.commencer(cible('l4:7')))!;
    expect(x).not.toBeNull();
    const y = s.tableau.liste();
    expect([y.repousses.map((z) => z.id).includes('l4:7'), ids(y).includes('l4:7')]).toEqual([false, true]); // commencé : plus jamais déplacé
    const t = await charge();
    t.tableau.liste();
    expect(await t.tableau.fait('l4', 7, 67)).not.toBeNull();
    expect(t.tableau.liste().repousses.map((z) => z.id)).not.toContain('l4:7');
  });
  it('tout le reste est fait : la journée est finie, il ne revient pas', async () => {
    const s = await charge();
    a(s, LUNDI, 14); s.tableau.liste();
    for (const x of ['l1', 'l2', 'l3']) { s.e.t += 20 * 60_000; await s.tableau.fait(x, 7, 67); s.tableau.liste(); }
    const x = s.tableau.liste();
    expect([x.places, x.aujourdhui, x.sansPlace]).toEqual([[], [], []]);
  });
});

it('interrupteur coupé : les plans sont exactement ceux d\'avant, et le couper en route les retrouve', async () => {
  for (const f of [leger, charge]) {
    const s = await f(), t = await f();
    delete (t.tableau as unknown as { d: { equilibre?: unknown; ouverte?: unknown } }).d.equilibre;
    delete (t.tableau as unknown as { d: { equilibre?: unknown; ouverte?: unknown } }).d.ouverte;
    s.tableau.liste();
    s.e.equilibre = false;
    expect(s.tableau.liste()).toEqual(t.tableau.liste());
    expect(s.tableau.demain()).toEqual(t.tableau.demain());
    expect(s.e.garde.map(({ avances: _, repousses: __, ...p }) => p)).toEqual(t.e.garde);
  }
});
describe('l\'interrupteur', () => {
  it('coupé au départ, et pour une ancienne valeur sans ce champ ou illisible ; gardé une fois activé', () => {
    expect(reglagesTableauParDefaut().equilibre).toBe(false);
    expect([undefined, {}, { limite: 150 }, { equilibre: 'oui' }, { equilibre: false }].map((x) => lireReglagesTableau(x).equilibre)).toEqual([false, false, false, false, false]);
    expect(lireReglagesTableau({ equilibre: true }).equilibre).toBe(true);
  });
});
