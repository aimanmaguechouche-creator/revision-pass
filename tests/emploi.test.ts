// Étape 13 bis : mes cours importés, mes corrections, et une nouvelle importation (domain/emploi.ts, services/emploi.ts). Cours et horaires inventés.
import { describe, expect, it } from 'vitest';
import { numeroDeSemaine, aLieu, fusionnerSemaine, idSemaine, lireSemaine, proposerChapitre, REGLAGE_UE, reunir, vuDe, type Cours, type Plusieurs } from '../src/domain/emploi';
import { lireEmploi, type CoursLu, type Lu } from '../src/domain/emploiDuTemps';
import { jourDe, type Plage } from '../src/domain/revision';
import type { Chapitre } from '../src/domain/chapitres';
import { Emploi, type Choix } from '../src/services/emploi';
import type { Op } from '../src/services/base';
import { pageFac } from './aides/emploi';
import { hasard } from './aides/hasard';

const J = (iso: string): number => jourDe(iso)!;
const LUNDI = J('2027-03-01'), AUJ = J('2027-02-25');
const lu = (j: number, debut: number, titre: string, x: Partial<CoursLu> = {}): CoursLu => ({ jour: LUNDI + j, debut: debut * 60, fin: debut * 60 + 60, genre: 'cours', ue: 'Biostatistiques', sous: '', titre, prof: 'Pr Inventé', ...x });
const fac = (cours: CoursLu[], x: Partial<Lu> = {}): Lu => ({ genre: 'fac', semaine: '09', jours: [0, 1, 2, 3].map((k) => LUNDI + k), cours, signales: [], ...x });
const mineure = (...v: [number, number][]): Lu => ({ genre: 'mineure', semaine: null, jours: [...new Set(v.map(([s]) => LUNDI + 4 + 7 * s))], cours: v.map(([s, h]) => ({ jour: LUNDI + 4 + 7 * s, debut: h * 60, fin: h * 60 + 90, genre: 'mineure', ue: '', sous: '', titre: 'Mineure', prof: '' })), signales: [] });
const plusieurs = (...l: Lu[]): Plusieurs => reunir(l);
const refaire = (avant: Cours[], ...l: Lu[]) => fusionnerSemaine(avant, plusieurs(...l), LUNDI, AUJ, {});
const dit = (l: Cours[]): string[] => l.map((c) => `${c.jour - LUNDI}/${c.debut / 60} ${vuDe(c).titre}${aLieu(c) ? '' : ' (non)'}`);

describe('réimporter une semaine', () => {
  const base = [lu(0, 8, 'A'), lu(0, 9, 'B'), lu(1, 8, 'C'), lu(2, 8, 'D')];
  const importee = refaire([], fac(base)).cours.map((c): Cours => ({ ...c, ag: true }));
  const avec = (titre: string, x: Partial<Cours>): Cours[] => importee.map((c) => (c.titre === titre ? { ...c, ...x } : c));
  const corr = { m: 'bca' as const, c: 4, p: null, titre: 'Mon chapitre' };
  it('le même PDF : aucun doublon, mêmes identifiants', () => { const r = refaire(importee, fac(base)); expect(r).toEqual({ cours: importee, retires: [], neufs: [] }); });
  it('mes corrections, « pas de cours » et mes cases décochées restent', () => {
    const l = avec('A', { corr }).map((c): Cours => (c.titre === 'B' ? { ...c, corr: { annule: true } } : c.titre === 'C' ? { ...c, exclu: true } : c));
    expect(refaire(l, fac(base)).cours).toEqual(l);
  });
  it('disparu : retiré, même corrigé, s\'il est à venir ; nouveau : ajouté', () => {
    const r = refaire(avec('A', { corr }), fac([...base.slice(1), lu(3, 10, 'E')]));
    expect([dit(r.cours), dit(r.retires), r.neufs.length]).toEqual([['0/9 B', '1/8 C', '2/8 D', '3/10 E'], ['0/8 Mon chapitre'], 1]);
  });
  it('un cours passé que j\'ai corrigé a eu lieu : il reste', () => expect(dit(fusionnerSemaine(avec('A', { corr }), plusieurs(fac(base.slice(1))), LUNDI, LUNDI + 3, {}).cours)).toContain('0/8 Mon chapitre'));
  it('déplacé dans la journée ou un autre jour : le même cours, avec ma correction', () => {
    for (const b of [lu(0, 11, 'A'), lu(3, 8, 'A')]) { const r = refaire(avec('A', { corr }), fac([b, ...base.slice(1)])); expect([r.retires, r.neufs, r.cours.find((c) => c.corr)!.id, r.cours.find((c) => c.corr)!.debut]).toEqual([[], [], importee[0]!.id, b.debut]); }
  });
  it('deux cours échangés : chacun garde sa correction', () => {
    const r = refaire(avec('A', { corr }), fac([lu(0, 8, 'B'), lu(0, 9, 'A'), ...base.slice(2)]));
    expect(dit(r.cours).slice(0, 2)).toEqual(['0/8 B', '0/9 Mon chapitre']);
  });
  it('identifiant déjà pris par un cours déplacé : le nouveau en reçoit un autre', () => {
    const r = refaire(importee, fac([lu(3, 8, 'A'), lu(0, 8, 'Nouveau', { ue: 'Autre', genre: 'stage' }), ...base.slice(1)]));
    expect(new Set(r.cours.map((c) => c.id)).size).toBe(5);
  });
  it('un autre cours prend le créneau : il n\'hérite ni de « Pas de cours », ni de ma correction, ni de l\'identifiant ; seulement renommé, il les garde', () => {
    for (const c of [corr, { annule: true as const }]) {
      const r = refaire(avec('A', { corr: c }), fac([lu(0, 8, 'Tout autre sujet', { ue: 'Biophysique' }), ...base.slice(1)])), n = r.cours[0]!;
      expect([n.titre, n.corr, aLieu(n), n.id === importee[0]!.id, r.neufs, r.retires.length]).toEqual(['Tout autre sujet', undefined, true, false, [n.id], 1]);
    }
    const long = refaire([], fac([lu(0, 8, 'Voyage du noyau inventé')])).cours.map((c): Cours => ({ ...c, corr }));
    expect(refaire(long, fac([lu(0, 8, 'Voyage du noyau inventé (2)')])).cours[0]).toMatchObject({ id: long[0]!.id, corr });
    const sansTitre = refaire([], fac([lu(0, 8, '')])).cours.map((c): Cours => ({ ...c, corr }));
    expect(refaire(sansTitre, fac([lu(0, 8, 'Enfin écrit')])).cours[0]).toMatchObject({ id: sansTitre[0]!.id, corr });
  });
  it('page de l\'après-midi absente ou pas reconnue : ses cours restent, et c\'est signalé ; deux fichiers, matin et après-midi : tout est là', () => {
    const matin = lu(0, 8, 'Matin'), soir = lu(0, 14, 'Soir'), l = refaire([], fac([matin, soir])).cours.map((c): Cours => (c.titre === 'Soir' ? { ...c, corr } : c));
    const jours = [LUNDI], seulMatin = fac([matin], { jours, demis: [`${LUNDI}m`] }), seulSoir = fac([soir], { jours, demis: [`${LUNDI}s`] });
    const r = refaire(l, seulMatin);
    expect([r.cours, r.retires, r.pasRelus]).toEqual([l, [], [l[1]!.id]]);
    expect(dit(refaire([], seulMatin, seulSoir).cours)).toEqual(['0/8 Matin', '0/14 Soir']);
    expect(refaire(l, fac([matin], { jours, demis: [`${LUNDI}m`, `${LUNDI}s`] })).retires).toHaveLength(1); // après-midi lu, et vide : retiré
  });
  it('fac et mineure ne se touchent pas ; un vendredi disparu du semestre de mineure est retiré', () => {
    const m = fusionnerSemaine(importee, plusieurs(mineure([0, 9], [1, 9], [2, 9])), LUNDI, AUJ, {});
    expect([m.cours.length, m.retires]).toEqual([5, []]);
    expect(refaire(m.cours, fac(base)).cours).toHaveLength(5);
    const s2 = fusionnerSemaine([], plusieurs(mineure([0, 9], [1, 9], [2, 9])), LUNDI + 7, AUJ, {}).cours;
    expect(fusionnerSemaine(s2, plusieurs(mineure([0, 9], [2, 9])), LUNDI + 7, AUJ, {}).retires).toHaveLength(1);
  });
  it('deux PDF de la même semaine : le plus récent l\'emporte, dans les deux ordres', () => {
    const a = fac([lu(0, 8, 'Ancien')], { edite: 1 }), b = fac([lu(0, 8, 'Récent')], { edite: 2 });
    for (const l of [[a, b], [b, a]]) expect(dit(refaire([], ...l).cours)).toEqual(['0/8 Récent']);
  });
});
it('numéro de semaine : celui écrit dans le PDF, jamais celui du calendrier ; mineure : d\'après la semaine la plus proche ; rien d\'écrit : aucun numéro', () => {
  const page = (lundi: string, semaine: string) => pageFac(lundi, [[{ h: '08h00-09h00', ue: 'Biostatistiques', titre: 'Inventé' }, null, null, null]], { semaine });
  const { numeros } = plusieurs(lireEmploi([page('2027-01-04', '02'), page('2027-01-11', '03')]));
  expect(['2027-01-04', '2027-01-11', '2027-02-01', '2026-12-14'].map((x) => numeroDeSemaine(numeros, J(x)))).toEqual([2, 3, 6, null]);
  expect(numeroDeSemaine(plusieurs(mineure([0, 9])).numeros, LUNDI)).toBeNull();
});
describe('base', () => {
  it('ligne abîmée : seuls les cours lisibles sont gardés', () => {
    const [c] = refaire([], fac([lu(0, 8, 'A')])).cours;
    expect(lireSemaine({ cours: [c, null, { id: 'x' }, { ...c, id: 'y', fin: 0 }] })).toEqual([c]);
    for (const x of [null, undefined, 3, { cours: 'x' }]) expect(lireSemaine(x)).toEqual([]);
  });
});
describe('chapitre proposé', () => {
  const chap = (numero: number, titre: string, parties = 1): Chapitre => ({ cle: `bca-${numero}`, matiere: 'bca', numero, titre, parties: Array.from({ length: parties }, (_, i) => ({ n: i + 1 })) }) as unknown as Chapitre;
  const l = [chap(1, 'Membrane inventée'), chap(2, 'Voyage du noyau', 3), chap(3, 'Moteurs et filaments')];
  const p = (t: string) => { const r = proposerChapitre(t, l); return r && [r.chapitre.numero, r.partie]; };
  it('le numéro à la fin est la partie, si elle existe', () => expect([p('Voyage du noyau 2'), p('Voyage du noyau (3)'), p('Voyage du noyau 7'), p('Membrane inventée')]).toEqual([[2, 2], [2, 3], [2, null], [1, null]]));
  it('rien de sûr : rien de proposé', () => expect([p('Tout autre chose'), p(''), proposerChapitre('Voyage du noyau', [chap(1, 'Voyage du noyau'), chap(2, 'Voyage du noyau')])]).toEqual([null, null, null]));
});

// ---- le service, avec une base simulée -------------------------------------------------------------------------------------------------------------------
function monde() {
  const e = { lignes: new Map<string, unknown>(), auj: AUJ, vacances: [] as Plage[], suivi: [] as string[], lecture: false, casse: false, blocs: 0 };
  const deps = {
    lire: async (id: string) => structuredClone(e.lignes.get(id)),
    ecrire: async (ops: Op[]) => { if (e.casse) throw new Error('écriture refusée'); e.blocs++; for (const o of ops as { put?: { id: string; valeur: unknown }; supprimer?: string }[]) { if (o.put) e.lignes.set(o.put.id, structuredClone(o.put.valeur)); if (o.supprimer) e.lignes.delete(o.supprimer); } },
    enFile: <T,>(f: () => Promise<T>) => f(), aujourdhui: () => e.auj, vacances: () => e.vacances, lignes: () => e.suivi, peutEcrire: () => !e.lecture, notifier: () => undefined,
  };
  const ouvrir = (): Emploi => { const s = new Emploi(deps); s.charger([...e.lignes].map(([id, valeur]) => ({ id, valeur: structuredClone(valeur) }))); return s; };
  return Object.assign(e, { ouvrir });
}
const tout = (s: Emploi, x: Plusieurs, coche: (c: Cours) => boolean = () => true): [ReturnType<Emploi['apercu']>, Map<string, Choix>] => { const a = s.apercu(x); return [a, new Map(a.flatMap((w) => w.cours.map((c): [string, Choix] => [c.id, { coche: coche(c) }])))]; };

describe('service', () => {
  const deux = plusieurs(fac([lu(0, 8, 'A'), lu(3, 8, 'B')]), mineure([0, 9], [1, 9]));
  it('à venir coché : dans l\'agenda et bloquant ; décoché : ni l\'un ni l\'autre, et retenu à la prochaine importation ; app rouverte : pareil', async () => {
    const e = monde();
    let s = e.ouvrir();
    await s.importer(...tout(s, deux, (c) => c.titre !== 'A'));
    s = e.ouvrir();
    expect(e.blocs).toBe(1); // deux semaines, un seul bloc
    expect([s.blocs(LUNDI), s.blocs(LUNDI + 3).length, s.blocs(LUNDI + 11).length, s.pourAgenda().length]).toEqual([[], 1, 1, 3]);
    expect(s.apercu(deux)[0]!.cours.find((c) => c.titre === 'A')!.exclu).toBe(true);
  });
  it('passé coché : attend Mes cours, jamais dans Google Agenda ni bloquant ; ajouté ou laissé : n\'attend plus', async () => {
    const e = monde();
    e.auj = LUNDI + 20;
    const s = e.ouvrir();
    await s.importer(...tout(s, deux));
    expect([s.aAjouter().map((c) => c.titre), s.pourAgenda(), s.blocs(LUNDI)]).toEqual([['A', 'B'], [], []]);
    const [a, b] = s.aAjouter();
    e.suivi = [s.nouvelleLigne(a!.id, 'xyz')];
    expect([s.ligneDe(a!.id), s.aAjouter().map((c) => c.titre)]).toEqual([e.suivi[0], ['B']]);
    await s.oublier([b!.id]);
    expect(e.ouvrir().aAjouter()).toEqual([]);
  });
  it('décoché quand il était à venir, puis réimporté une fois passé : il ne revient jamais dans l\'agenda', async () => {
    for (const coche of [true, false]) {
      const e = monde(), s = e.ouvrir(), x = plusieurs(fac([lu(0, 8, 'A')]));
      await s.importer(...tout(s, x, () => false));
      e.auj = LUNDI + 2;
      await s.importer(...tout(s, x, () => coche));
      expect([s.pourAgenda(), s.blocs(LUNDI), s.aAjouter().length, s.cours(s.tous()[0]!.id)!.exclu]).toEqual([[], [], coche ? 1 : 0, coche ? undefined : true]);
    }
  });
  it('annuler l\'importation remet exactement la base d\'avant ; refusé si un cours a changé depuis', async () => {
    const e = monde(), s = e.ouvrir();
    await s.importer(...tout(s, plusieurs(fac([lu(0, 8, 'A')]))));
    const avant = structuredClone([...e.lignes]);
    const annuler = (await s.importer(...tout(s, plusieurs(fac([lu(0, 8, 'Z')])))))!;
    await annuler();
    expect([...e.lignes]).toEqual(avant);
    const encore = (await s.importer(...tout(s, plusieurs(fac([lu(0, 8, 'Z')])))))!;
    await s.changer(s.tous()[0]!.id, { annule: true });
    await expect(encore()).rejects.toThrow('n\'est pas annulée');
  });
  it('données changées pendant l\'aperçu : rien n\'est importé', async () => {
    const e = monde(), s = e.ouvrir(), t = tout(s, deux);
    e.lignes.set(idSemaine(LUNDI), { cours: [{ ...t[0][0]!.cours[0], titre: 'Autre appareil' }] });
    await expect(s.importer(...t)).rejects.toThrow('rien n\'a été importé');
    expect(e.lignes.size).toBe(1);
  });
  it('écriture ratée : la mémoire ne fait pas semblant ; lecture seule : rien', async () => {
    const e = monde(), s = e.ouvrir();
    e.casse = true;
    await expect(s.importer(...tout(s, deux))).rejects.toThrow('écriture refusée');
    expect(s.tous()).toEqual([]);
    e.casse = false; e.lecture = true;
    expect([await s.importer(...tout(s, deux)), e.lignes.size]).toEqual([null, 0]);
  });
  it('changer un cours puis revenir au cours prévu ; « pas de cours » libère le créneau', async () => {
    const e = monde(), s = e.ouvrir();
    await s.importer(...tout(s, deux));
    const id = s.du(LUNDI)[0]!.id, avant = structuredClone([...e.lignes]);
    await s.changer(id, { m: 'bca', c: 2, p: 1, titre: 'Autre chapitre' });
    expect(vuDe(e.ouvrir().cours(id)!)).toEqual({ m: 'bca', titre: 'Autre chapitre', aChoisir: false });
    await s.changer(id, { annule: true });
    expect([s.blocs(LUNDI), s.du(LUNDI).length, s.pourAgenda().some((c) => c.id === id)]).toEqual([[], 1, false]);
    await s.changer(id, null);
    expect([...e.lignes]).toEqual(avant);
  });
  it('mineure pendant les vacances : ni bloquante ni envoyée, revient si les vacances changent', async () => {
    const e = monde(), s = e.ouvrir();
    await s.importer(...tout(s, deux));
    e.vacances = [[LUNDI + 4, LUNDI + 6]];
    const pendant = [s.blocs(LUNDI + 4).length, s.pourAgenda().length];
    e.vacances = [];
    expect([pendant, s.blocs(LUNDI + 4).length]).toEqual([[0, 3], 1]);
  });
  it('matière d\'une UE inconnue : une fois dite, elle vaut pour les cours déjà là et les suivants', async () => {
    const e = monde(), s = e.ouvrir(), x = plusieurs(fac([lu(0, 8, 'A', { ue: 'UE Mystère' }), lu(1, 8, 'B', { ue: 'UE mystère' })]));
    await s.importer(...tout(s, x));
    expect(s.tous().map((c) => c.m)).toEqual([null, null]);
    await s.regler(s.tous()[0]!, 'reproduction');
    expect([e.ouvrir().tous().map((c) => c.m), Object.values(e.lignes.get(REGLAGE_UE) as object), s.ues().length]).toEqual([['reproduction', 'reproduction'], ['reproduction'], 1]);
    await s.regler(s.tous()[0]!, null);
    expect(s.tous().map((c) => c.m)).toEqual([null, null]);
  });
});
it('au hasard : 400 réimportations, jamais de double, toujours exactement les cours du PDF', () => {
  const r = hasard(7), TITRES = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  for (let k = 0; k < 400; k++) {
    const tirer = (): CoursLu[] => { const pris = new Set<string>(); return TITRES.filter(() => r() < 0.7).flatMap((t) => { const j = Math.floor(r() * 4), h = 8 + Math.floor(r() * 4); return pris.has(`${j}/${h}`) ? [] : (pris.add(`${j}/${h}`), [lu(j, h, t)]); }); };
    let l: Cours[] = refaire([], fac(tirer())).cours.map((c) => ({ ...c, ag: true, ...(r() < 0.4 ? { corr: { m: null, c: null, p: null, titre: `corrigé ${c.titre}` } } : {}) }));
    for (let n = 0; n < 3; n++) {
      const voulu = tirer();
      l = refaire(l, fac(voulu)).cours;
      expect(l.map((c) => `${c.jour}/${c.debut}/${c.titre}`).sort()).toEqual(voulu.map((c) => `${c.jour}/${c.debut}/${c.titre}`).sort());
      expect(new Set(l.map((c) => c.id)).size).toBe(l.length);
    }
  }
});
