// Méthode des J (docs/etape-12-preparation-v3.md) : l'exemple complet du point 7, date par date, puis les cas du point 6. Cours fictifs.
import { describe, expect, it } from 'vitest';
import {
  ajouterJoursJ, contenuPour, dateJ, dateRenfort, dureeJ, etatLigne, finirJ, finirRenfort, annulerDernier, horairesParDefaut, idJ, idRenfort, joursSansVacances, lireHoraires, listeDuJour, minuteDuJour,
  RANGS, reponsesPassees, scoreDe, scoreLigne, tailleRenfort, type JourJ, type Ligne, type Rang,
} from '../src/domain/methodeJ';
import { planDuJour } from '../src/domain/placement';
import { jourPlagesLe, lireReglagesPlages, tempsUtile } from '../src/domain/plages';
import { datesDesJ } from '../src/domain/tableau';
import { isoDe, jourDe, jourRevision, plages, VACANCES_PAR_DEFAUT } from '../src/domain/revision';

const V = plages(VACANCES_PAR_DEFAUT);
const J = (t: string): number => { const [j, m] = t.split('/').map(Number) as [number, number]; return jourDe(`${m === 12 ? 2026 : 2027}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`)!; };
const ligne = (id: string, j0: string, m: Ligne['m'] = 'bca', plus: Partial<Ligne> = {}): Ligne => ({ id, m, c: null, titre: `Cours ${id}`, j0: J(j0), pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: false, cree: 0, ...plus });
const TABLEAU: [string, string, boolean, string[]][] = [
  ['Y', '14/12', false, ['15/12', '4/1', '8/1', '15/1', '31/1']],
  ['Z', '16/12', false, ['4/1', '6/1', '10/1', '17/1', '2/2']],
  ['A', '4/1', false, ['5/1', '7/1', '11/1', '18/1', '3/2']], ['B', '4/1', false, ['5/1', '7/1', '11/1', '18/1', '3/2']],
  ['C', '5/1', false, ['6/1', '8/1', '12/1', '19/1', '4/2']], ['D', '5/1', true, ['6/1', '8/1', '12/1', '19/1', '4/2']],
  ['E', '6/1', false, ['7/1', '9/1', '13/1', '20/1', '5/2']], ['F', '6/1', false, ['7/1', '9/1', '13/1', '20/1', '5/2']],
  ['G', '7/1', false, ['8/1', '10/1', '14/1', '21/1', '6/2']], ['H', '7/1', true, ['8/1', '10/1', '14/1', '21/1', '6/2']],
  ['I', '11/1', false, ['12/1', '14/1', '18/1', '25/1', '10/2']], ['J', '11/1', false, ['12/1', '14/1', '18/1', '25/1', '10/2']],
  ['K', '12/1', true, ['13/1', '15/1', '19/1', '26/1', '11/2']], ['L', '12/1', false, ['13/1', '15/1', '19/1', '26/1', '11/2']],
  ['M', '13/1', false, ['14/1', '16/1', '20/1', '27/1', '12/2']], ['N', '13/1', false, ['14/1', '16/1', '20/1', '27/1', '12/2']], ['O', '13/1', false, ['14/1', '16/1', '20/1', '27/1', '12/2']],
  ['P', '14/1', false, ['15/1', '17/1', '21/1', '28/1', '13/2']], ['Q', '14/1', true, ['15/1', '17/1', '21/1', '28/1', '13/2']],
];
const COURS = TABLEAU.map(([id, j0, anat]) => ligne(id, j0, anat ? 'anat-tronc' : 'bca', anat ? { dep: J(j0) } : {})); // anatomie : ses J sont partis le jour du CM (depuis le 01/01/2027, sans fiche ils attendent)

// Un cahier de bord fictif : les réponses données jour après jour, par les vraies fonctions.
class Bord {
  jours = new Map<string, JourJ>();
  constructor(public lignes: Ligne[]) {}
  l = (id: string): Ligne => this.lignes.find((x) => x.id === id)!;
  de = (id: string): JourJ[] => [...this.jours.values()].filter((x) => x.ligne === id);
  etat = (id: string, jour: string) => etatLigne(this.l(id), this.de(id), J(jour), V);
  poser(l: JourJ[] | null): void { expect(l).not.toBeNull(); for (const x of l!) this.jours.set(x.id, x); }
  fait(id: string, jour: string, s: JourJ['s'] = 67, f: [number, number] | null = null): void { this.poser(finirJ(this.l(id), this.de(id), J(jour), V, { s, f })); }
  renfort(id: string, jour: string, f: [number, number] | null): void { this.poser(finirRenfort(this.l(id), this.de(id), J(jour), V, { f })); }
  // Tous les J à leur date jusqu'à ce jour (non compris), sauf ceux cités.
  jusqua(jour: string, sauf: string[] = [], score: Record<string, [number, number]> = {}): void {
    for (let j = J('14/12'); j < J(jour); j++) for (const l of this.lignes) {
      const e = etatLigne(l, this.de(l.id), j, V).seance;
      if (e && e.date === j && !sauf.includes(`${l.id}${e.r}`)) this.poser(finirJ(l, this.de(l.id), j, V, { s: score[l.id] ? null : 67, f: score[l.id] ?? null }));
    }
  }
  // La liste du jour, telle que le plan la fait (étape 13) : `aujourdhui` a une place, `sansPlace` n'en a pas. Dans l'ordre de priorité, pas celui des heures.
  liste = (jour: string, o: { h: [number, number]; a?: number; limite?: number | null; eclair?: number; soir?: [number, number] }) => {
    const { ordre, vacances, rattrape } = listeDuJour(this.lignes, [...this.jours.values()], { auj: J(jour), vacances: V });
    const plages = [{ debut: o.h[0] * 60, fin: Math.floor(o.h[1] * 60) }], minute = (o.a ?? o.h[0]) * 60, limite = o.limite === undefined ? 180 : o.limite;
    const p = planDuJour({ minute, plages, soir: o.soir ? { debut: o.soir[0] * 60, fin: o.soir[1] * 60 } : null, pris: [], ordre: vacances ? [] : ordre, limite: limite === null ? null : limite - rattrape, eclair: o.eclair ?? 20, anatomie: 0, cartes: () => 0, reserve: 0, ceSoir: [] });
    const placees = ordre.filter((e) => p.places.some((x) => x.id === e.id));
    expect(p.sansPlace).toEqual(vacances ? [] : ordre.filter((e) => !placees.includes(e)).map((e) => e.id));
    return { vacances, aujourdhui: placees, sansPlace: vacances ? [] : ordre.filter((e) => !placees.includes(e)), facultatif: vacances ? ordre : [], places: p.places, utile: Math.floor(tempsUtile(plages, [], minute) + 1e-6), rattrapage: rattrape + somme(placees.filter((e) => [3, 5, 6].includes(e.groupe))) };
  };
}
const noms = (l: { ligne: Ligne; r: Rang; renfort: boolean }[]): string[] => l.map((x) => `${x.ligne.id}${x.renfort ? 'R' : ''}${x.r}`);
const somme = (l: { duree: number }[]): number => l.reduce((s, x) => s + x.duree, 0);

describe('dates des J', () => {
  it.each(TABLEAU)('cours %s du %s', (id, _j0, _a, dates) => {
    expect(RANGS.slice(1).map((r) => isoDe(dateJ(COURS.find((x) => x.id === id)!, r, V)))).toEqual(dates.map((d) => isoDe(J(d))));
  });
  it('minutes de J prévues, semaine par semaine', () => {
    const total = (jour: number): number => COURS.reduce((s, l) => s + RANGS.filter((r) => dateJ(l, r, V) === jour).reduce<number>((t, r) => t + dureeJ(l, r, 'normal'), 0), 0);
    const semaine = (lundi: string): number[] => Array.from({ length: 7 }, (_, i) => total(J(lundi) + i));
    expect(semaine('4/1')).toEqual([255, 270, 285, 360, 210, 90, 150]);
    expect(semaine('11/1')).toEqual([300, 390, 450, 510, 210, 135, 150]);
  });
  it('les jours de vacances ne comptent jamais, même quand on part d\'un jour de vacances (la règle des cartes, elle, est différente)', () => {
    expect(isoDe(ajouterJoursJ(J('28/12'), 1, V))).toBe('2027-01-04');
    expect(isoDe(ajouterJoursJ(J('28/12'), 3, V))).toBe('2027-01-06');
    expect(joursSansVacances(J('15/12'), J('4/1'), V)).toBe(2);
  });
  it('le changement d\'heure de fin mars ne décale rien, et le jour change à 4 h', () => {
    expect(isoDe(dateJ(ligne('x', '26/3'), 3, V))).toBe('2027-03-29');
    expect(jourRevision(Date.parse('2027-01-11T23:30:00Z'))).toBe(J('11/1')); // 0 h 30 dans la nuit de lundi à mardi
    expect(jourRevision(Date.parse('2027-01-12T02:59:00Z'))).toBe(J('11/1'));
    expect(jourRevision(Date.parse('2027-01-12T03:00:00Z'))).toBe(J('12/1'));
    expect(minuteDuJour(Date.parse('2027-01-11T23:30:00Z'))).toBe(24 * 60 + 30); // encore lundi soir, pas mardi matin
    expect(minuteDuJour(Date.parse('2027-01-12T03:00:00Z'))).toBe(4 * 60);
  });
  it('à partir du 19 avril : dernier tour, sauf le J0 d\'un CM d\'avant', () => {
    const l = ligne('x', '10/4');
    const e = etatLigne(l, [], J('20/4'), V);
    expect(e.seance).toMatchObject({ r: 0 });
    const jours = finirJ(l, [], J('10/4'), V, { s: 67, f: null })!;
    expect(etatLigne(l, jours, J('12/4'), V).cases.map((c) => c.etat)).toEqual(['fait', 'a-faire', 'a-venir', 'a-venir', 'dernier-tour', 'dernier-tour']);
    const fin = etatLigne(l, jours, J('19/4'), V);
    expect(fin.seance).toBeNull();
    expect(fin.cases.map((c) => c.etat)).toEqual(['fait', ...Array(5).fill('dernier-tour')]);
    expect(etatLigne(ligne('y', '19/4'), [], J('19/4'), V).seance).toBeNull();
  });
});

describe('score', () => {
  it('avec et sans note, critère absent au prorata, erreurs de colle', () => {
    expect(scoreDe({ f: [12, 40], s: 33 })).toBe(31);
    expect(scoreDe({ f: [26, 40], s: 67, n: 70 })).toBe(67); // 26 + 28 + 13,4
    expect(scoreDe({ f: [26, 40], s: 67, n: 70, colle: 2 })).toBe(57);
    expect(scoreDe({ f: null, s: 67 })).toBe(67);
    expect(scoreDe({ f: [20, 40], s: null })).toBe(50);
    expect(scoreDe({ f: null, s: 100, n: 40 })).toBe(60); // (16 + 20) / 0,6
    expect(scoreDe({ f: [0, 0], s: null })).toBeNull();
    expect(scoreDe({ f: null, s: 0, colle: 9 })).toBe(0);
    expect(scoreDe({ f: null, s: 100, colle: 9 })).toBe(80); // 20 points au plus
  });
  it('les seuils se comparent au score affiché', () => {
    expect(scoreDe({ f: [598, 1000], s: null })).toBe(60);
    expect(contenuPour(3, scoreDe({ f: [598, 1000], s: null }))).toBe('normal');
    expect([contenuPour(3, 59), contenuPour(3, 79), contenuPour(3, 80), contenuPour(3, null)]).toEqual(['complet', 'normal', 'court', 'normal']);
    expect([0, 1].map((r) => [contenuPour(r as Rang, 10), contenuPour(r as Rang, 95)])).toEqual([['normal', 'normal'], ['normal', 'normal']]);
    expect([tailleRenfort(59), tailleRenfort(60), tailleRenfort(79), tailleRenfort(80), tailleRenfort(null)]).toEqual([30, 20, 20, 10, 20]);
  });
  it('durée du CM : 1 h compte pour 0,6 (J0 de 54 min) ; rien ne change pour 2 h, plus de 2 h et l\'anatomie', () => {
    const d = (long: Ligne['long'], r: Rang, m: Ligne['m'] = 'bca'): number => dureeJ(ligne('x', '4/1', m, { long }), r, 'normal');
    expect(RANGS.map((r) => d('courte', r))).toEqual([54, 18, 27, 36, 36, 45]);
    expect(RANGS.map((r) => d('moyenne', r))).toEqual([90, 30, 45, 60, 60, 75]);
    expect(RANGS.map((r) => d('longue', r))).toEqual([113, 38, 56, 75, 75, 94]);
    expect(RANGS.map((r) => d('courte', r, 'anat-tete'))).toEqual([120, 24, 36, 48, 48, 60]);
  });
  it('durées : longueur, contenu, anatomie, cartes de niveau 4 d\'un J court', () => {
    expect(dureeJ(ligne('x', '4/1'), 7, 'complet')).toBe(75);
    expect(dureeJ(ligne('x', '4/1'), 3, 'complet')).toBe(56);
    expect(dureeJ(ligne('x', '4/1'), 30, 'court')).toBe(56);
    expect(dureeJ(ligne('x', '4/1'), 30, 'court', 12)).toBe(58); // 12 cartes de 10 s
    expect(dureeJ(ligne('x', '4/1', 'bca', { long: 'longue' }), 0, 'normal')).toBe(113);
    expect(dureeJ(ligne('x', '4/1', 'anat-tete', { long: 'longue' }), 0, 'normal')).toBe(120);
    expect(dureeJ(ligne('x', '4/1', 'anat-tete', { long: 'courte' }), 7, 'normal')).toBe(48);
  });
});

const jm = (j: number): string => { const [, m, d] = isoDe(j).split('-').map(Number) as [number, number, number]; return `${d}/${m}`; };
const dates = (b: Bord, id: string, jour: string): string[] => datesDesJ(b.etat(id, jour), b.de(id), J(jour), jm).map((x) => `${x.nom} : ${x.texte}`);
describe('dates des J dans le détail d\'un cours', () => {
  it('J0 pas encore fait, J déjà passés sans trace, dernier tour', () => {
    const b = new Bord([...COURS, ligne('T', '25/3')]);
    expect(dates(b, 'A', '8/1')).toEqual(['J0 : prévu le 4/1, en retard', 'J1 : prévu le 5/1, après le J0', 'J3 : prévu le 7/1, après le J0', 'J7 : prévu le 11/1, après le J0', 'J14 : prévu le 18/1, après le J0', 'J30 : prévu le 3/2, après le J0']);
    b.fait('A', '4/1');
    expect(dates(b, 'A', '11/1').slice(1, 5)).toEqual(['J1 : prévu le 5/1, pas fait', 'J3 : prévu le 7/1, pas fait', 'J7 : prévu aujourd\'hui, le 11/1', 'J14 : prévu le 18/1']);
    expect(dates(b, 'T', '25/3').at(-1)).toBe('J30 : pas de J, dernier tour à partir du 19/4');
  });
});

describe('cours A : un J raté, regroupé, puis un renfort de 20 min', () => {
  const b = new Bord(COURS);
  it('jour après jour', () => {
    b.fait('A', '4/1', 67, null);
    b.fait('A', '5/1', 33, [12, 40]);
    expect(dates(b, 'A', '8/1')).toEqual(['J0 : fait le 4/1', 'J1 : fait le 5/1', 'J3 : prévu le 7/1, en retard', 'J7 : prévu le 11/1', 'J14 : prévu le 18/1', 'J30 : prévu le 3/2']);
    expect(scoreLigne(b.de('A'))).toBe(31);
    expect(b.etat('A', '6/1').seance).toBeNull();
    expect(b.etat('A', '7/1').seance).toMatchObject({ r: 3, regroupes: [], retard: 0 });
    expect(b.etat('A', '8/1').seance).toMatchObject({ r: 3, regroupes: [], retard: 1 }); // en retard : normal, sans renfort
    const s = b.etat('A', '11/1').seance!;
    expect(s).toMatchObject({ r: 7, regroupes: [3], date: J('11/1'), retard: 4 });
    expect(contenuPour(7, 31)).toBe('complet');
    b.fait('A', '11/1', 67, [26, 40]);
    expect(b.jours.get(idJ('A', 3))).toMatchObject({ etat: 'regroupe', avec: 7 });
    expect(scoreLigne(b.de('A'))).toBe(66);
    expect(dates(b, 'A', '12/1')).toEqual(['J0 : fait le 4/1', 'J1 : fait le 5/1', 'J3 : regroupé avec le J7, le 11/1', 'J7 : fait le 11/1', 'Renfort du J7 : prévu le 16/1', 'J14 : prévu le 18/1', 'J30 : prévu le 3/2']);
    expect(b.etat('A', '12/1').renfort).toMatchObject({ r: 7, date: J('16/1'), taille: 20 });
    b.renfort('A', '16/1', [30, 40]);
    expect(scoreLigne(b.de('A'))).toBe(72);
    expect(dates(b, 'A', '18/1').slice(4, 6)).toEqual(['Renfort du J7 : fait le 16/1', 'J14 : prévu aujourd\'hui, le 18/1']);
    const e = b.etat('A', '18/1');
    expect(e.renfort).toBeNull();
    expect(e.seance).toMatchObject({ r: 14, regroupes: [], retard: 0 });
    expect(dureeJ(b.l('A'), 14, contenuPour(14, 72))).toBe(60);
  });
});

describe('cours C, Y, D et les autres cas', () => {
  it('C : renfort de 30 min, classé en premier, puis J14 complet', () => {
    const b = new Bord(COURS);
    b.fait('C', '5/1', 67); b.fait('C', '6/1', 67, [20, 40]);
    expect(scoreLigne(b.de('C'))).toBe(57);
    b.fait('C', '12/1', 33, [20, 40]);
    expect(scoreLigne(b.de('C'))).toBe(43);
    expect(b.etat('C', '13/1').renfort).toMatchObject({ date: J('16/1'), taille: 30 });
    b.renfort('C', '16/1', [24, 40]);
    expect(scoreLigne(b.de('C'))).toBe(49);
    expect(dureeJ(b.l('C'), 14, contenuPour(14, 49))).toBe(75);
  });
  it('C : renfort pas fait, absorbé par le J14 sans en créer un autre', () => {
    const b = new Bord(COURS);
    b.fait('C', '5/1'); b.fait('C', '6/1'); b.fait('C', '12/1', 33, [20, 40]);
    expect(b.etat('C', '18/1').renfort).toMatchObject({ date: J('16/1'), retard: 2 });
    expect(b.etat('C', '19/1').renfort).toBeNull();
    expect(b.etat('C', '19/1').seance).toMatchObject({ r: 14, regroupes: [], retard: 0 });
    b.fait('C', '19/1');
    expect(b.jours.get(idRenfort('C', 7))).toMatchObject({ etat: 'absorbe' });
    expect(b.jours.has(idRenfort('C', 14))).toBe(false);
  });
  it('Y : bien su, renfort de 10 min le dimanche, puis J30 court', () => {
    const b = new Bord(COURS);
    b.jusqua('8/1');
    b.fait('Y', '15/1', 100, [34, 40]);
    expect(b.jours.get(idJ('Y', 7))).toMatchObject({ etat: 'regroupe', avec: 14 });
    expect(scoreLigne(b.de('Y'))).toBe(91);
    expect(b.etat('Y', '16/1').renfort).toMatchObject({ date: J('17/1'), taille: 10 });
    expect(dureeJ(b.l('Y'), 30, contenuPour(30, 91))).toBe(56);
  });
  it('D : anatomie sans fiche, score sur le ressenti seul', () => {
    const b = new Bord(COURS);
    b.fait('D', '5/1', 67, null);
    expect(scoreLigne(b.de('D'))).toBe(67);
  });
  it('B : J1 raté regroupé avec le J3 du 7, renfort le samedi 9', () => {
    const b = new Bord(COURS);
    b.fait('B', '4/1');
    expect(b.etat('B', '7/1').seance).toMatchObject({ r: 3, regroupes: [1] });
    b.fait('B', '7/1');
    expect(b.etat('B', '8/1').renfort).toMatchObject({ date: J('9/1') });
  });
  it('E : J1 et J3 faits ensemble le lundi 11, J7 le 13 : pas de renfort', () => {
    const b = new Bord(COURS);
    b.fait('E', '6/1'); b.fait('E', '11/1');
    expect(b.jours.get(idJ('E', 1))).toMatchObject({ etat: 'regroupe', avec: 3 });
    expect(b.jours.has(idRenfort('E', 3))).toBe(false);
    expect(b.etat('E', '12/1').renfort).toBeNull();
  });
  it('J0 pas fait : rien d\'autre n\'est proposé, jamais regroupé, et le J suivant vient au plus tôt le lendemain', () => {
    const b = new Bord(COURS);
    for (const j of ['4/1', '5/1', '20/1', '30/3']) expect(b.etat('A', j).seance).toMatchObject({ r: 0, regroupes: [] });
    expect(b.etat('A', '5/1').cases.slice(1).map((c) => c.etat)).toEqual(Array(5).fill('attend-j0'));
    b.fait('A', '7/1');
    expect(b.etat('A', '7/1').seance).toBeNull();
    expect(b.etat('A', '7/1').suivant).toMatchObject({ r: 3, date: J('8/1') });
    expect(b.etat('A', '8/1').seance).toMatchObject({ r: 3, regroupes: [1] });
  });
  it('J0 d\'avant Noël fait pendant les vacances : il compte, et les dates ne bougent pas', () => {
    const b = new Bord(COURS);
    b.fait('Z', '22/12');
    expect(b.etat('Z', '23/12').seance).toBeNull();
    expect(b.etat('Z', '4/1').seance).toMatchObject({ r: 1, regroupes: [], retard: 0 });
  });
});

describe('le J de renfort', () => {
  it('date : premier samedi ou dimanche, 2 jours plus tard au moins, avant le J suivant ; sinon 2 jours plus tard ; sinon rien', () => {
    expect(dateRenfort(J('11/1'), J('18/1'), V)).toBe(J('16/1'));
    expect(dateRenfort(J('15/1'), J('31/1'), V)).toBe(J('17/1'));
    expect(dateRenfort(J('11/1'), J('14/1'), V)).toBe(J('13/1'));
    expect(dateRenfort(J('11/1'), J('13/1'), V)).toBeNull();
    expect(dateRenfort(J('16/12'), null, V)).toBe(J('9/1')); // jamais pendant les vacances
    expect(dateRenfort(J('16/12'), J('6/1'), V)).toBe(J('5/1')); // les vacances ne comptent pas dans les 2 jours
    expect(dateRenfort(J('17/4'), null, V)).toBeNull(); // le 19 avril arrive avant
    expect(dateRenfort(J('16/4'), null, V)).toBe(J('18/4'));
  });
  it('180 000 cas au hasard : la règle, relue autrement', () => {
    let g = 12345;
    const alea = (n: number): number => { g = (Math.imul(g, 1103515245) + 12345) >>> 0; return (g >>> 8) % n; };
    const fin = J('19/4');
    let faux = 0;
    for (let i = 0; i < 180_000; i++) {
      const debut = J('14/12') + alea(130);
      const v = i % 2 ? V : plages([...VACANCES_PAR_DEFAUT, { debut: isoDe(J('1/2') + alea(40)), fin: isoDe(J('12/3') + alea(9)) }]);
      const suivant = alea(4) ? debut + 1 + alea(25) : null;
      const enVacances = (j: number): boolean => v.some(([a, b]) => j >= a && j <= b);
      const libre = (j: number): boolean => !enVacances(j) && j < fin && (suivant === null || j < suivant);
      const weekend = (j: number): boolean => [0, 6].includes(new Date(j * 86_400_000).getUTCDay());
      let attendu: number | null = null;
      for (let j = debut + 2; j < debut + 90 && attendu === null; j++) if (weekend(j) && libre(j)) attendu = j;
      if (attendu === null) { let j = debut; for (let n = 0; n < 2;) if (!enVacances(++j)) n++; if (libre(j)) attendu = j; }
      if (dateRenfort(debut, suivant, v) !== attendu) faux++;
    }
    expect(faux).toBe(0);
  });
  it('annuler le dernier travail rend exactement l\'état d\'avant', () => {
    const b = new Bord(COURS);
    b.fait('C', '5/1'); b.fait('C', '8/1', 33, [10, 40]); // J1 regroupé avec le J3, le vendredi 8 : renfort le dimanche 10
    expect(b.etat('C', '9/1').renfort).toMatchObject({ r: 3, date: J('10/1') });
    const avant = new Map(b.jours);
    b.fait('C', '12/1');
    expect(b.jours.get(idRenfort('C', 3))).toMatchObject({ etat: 'absorbe' });
    const a = annulerDernier(b.de('C'))!;
    for (const id of a.supprimer) b.jours.delete(id);
    b.poser(a.poser);
    expect(b.jours).toEqual(avant);
    b.renfort('C', '10/1', [20, 40]); // le renfort est alors le dernier travail : c'est lui qui s'annule
    expect(annulerDernier(b.de('C'))).toEqual({ supprimer: [], poser: [avant.get(idRenfort('C', 3))] });
    expect(annulerDernier([])).toBeNull();
  });
});

describe('la liste du jour', () => {
  const scores: Record<string, [number, number]> = { G: [45, 100], I: [55, 100], J: [70, 100], H: [82, 100], C: [43, 100], Y: [72, 100], A: [66, 100] };
  const b = new Bord(COURS);
  b.jusqua('14/1', ['A3', 'C3', 'Y7'], scores);
  it('jeudi 14, une journée trop pleine', () => {
    const l = b.liste('14/1', { h: [13, 18], soir: [19.5, 21.5] });
    expect(l.utile).toBe(261); // 5 h × 0,87
    expect(l.places.map((x) => x.id)).toEqual(['P:0', 'M:1', 'N:1', 'O:1', 'G:7', 'Q:0']); // le J0 d'anatomie du jour, le soir ; plus de place pour le J éclair (il passe après tous les J)
    expect(noms(l.sansPlace)).toEqual(['I3', 'J3', 'H7', 'Y7']); // Y7, en retard depuis le 8 : regroupé avec le J14 demain
    expect(l.places.at(-1)).toMatchObject({ debut: 19.5 * 60, fin: 21.5 * 60 });
    expect(l.aujourdhui.find((x) => x.ligne.id === 'Q')).toMatchObject({ soir: true, duree: 120 });
    expect(somme(l.aujourdhui)).toBe(90 + 30 + 30 + 30 + 75 + 120);
  });
  it('vendredi 15, dès 14 h', () => {
    for (const x of ['P', 'Q', 'M', 'N', 'O', 'G']) b.fait(x, '14/1', null, scores[x] ?? null);
    const l = b.liste('15/1', { h: [13, 21], a: 14 });
    expect(l.utile).toBe(365);
    expect(noms(l.aujourdhui)).toEqual(['P1', 'Q1', 'K3', 'L3', 'Y14', 'I3', 'J3', 'H7']); // H7 rentre dans un vrai créneau, la pause réduite à 5 min
    expect(l.sansPlace).toEqual([]);
    expect(somme(l.aujourdhui)).toBe(356);
  });
  it('samedi 16 et dimanche 17', () => {
    for (const x of ['P', 'Q', 'K', 'L', 'Y', 'I', 'J']) b.fait(x, '15/1', null, x === 'Y' ? [91, 100] : scores[x] ?? null);
    const s = b.liste('16/1', { h: [9, 9 + 437 / 60] });
    expect(s.utile).toBe(379);
    expect(noms(s.aujourdhui)).toEqual(['CR7', 'M3', 'N3', 'O3', 'H7', 'AR7']);
    expect(somme(s.aujourdhui)).toBe(230);
    expect(s.sansPlace).toEqual([]);
    for (const x of ['M', 'N', 'O', 'H']) b.fait(x, '16/1', null, scores[x] ?? null);
    expect(b.jours.has(idRenfort('H', 7))).toBe(false); // 2 jours de retard, avant son J14 : pas raté
    b.renfort('C', '16/1', [49, 100]); b.renfort('A', '16/1', [72, 100]);
    const d = b.liste('17/1', { h: [9, 14] });
    expect(noms(d.aujourdhui)).toEqual(['P3', 'Q3', 'Z14', 'YR14']);
    expect(somme(d.aujourdhui)).toBe(160);
  });
  it('limite de 3 h : 60 + 60 + 45 passent, 30 attend ; en pause pédagogique, les quatre passent', () => {
    const c = new Bord(['a', 'b'].map((id) => ligne(id, '4/1')).concat([ligne('c', '8/1')]));
    for (const x of ['a', 'b']) { c.fait(x, '4/1'); c.fait(x, '5/1'); c.fait(x, '7/1', null, [62, 100]); }
    c.fait('c', '8/1'); c.fait('c', '9/1', null, [70, 100]);
    const l = c.liste('12/1', { h: [13, 13 + 260 / 0.87 / 60], eclair: 20 }); // 4 h libres
    expect(l.utile).toBe(259);
    expect(noms(l.aujourdhui)).toEqual(['a7', 'b7', 'c3']);
    expect(somme(l.aujourdhui)).toBe(165);
    const quatre = new Bord(['a', 'b', 'e'].map((id) => ligne(id, '4/1')).concat([ligne('c', '8/1')]));
    for (const x of ['a', 'b', 'e']) { quatre.fait(x, '4/1'); quatre.fait(x, '5/1'); quatre.fait(x, '7/1', null, [x === 'e' ? 71 : 62, 100]); }
    quatre.fait('c', '8/1'); quatre.fait('c', '9/1', null, [70, 100]);
    expect(noms(quatre.liste('12/1', { h: [13, 20], eclair: 20 }).sansPlace)).toEqual(['e7']); // 60 + 60 + 45 = 165, puis 60 de plus : 225
    expect(quatre.liste('12/1', { h: [13, 20], eclair: 20, limite: null }).sansPlace).toEqual([]);
  });
  it('le rattrapage déjà fait aujourd\'hui compte dans les 3 h', () => {
    const c = new Bord(['a', 'b', 'c', 'd'].map((id) => ligne(id, '4/1')));
    for (const x of ['a', 'b', 'c', 'd']) { c.fait(x, '4/1'); c.fait(x, '5/1'); c.fait(x, '7/1'); }
    expect(noms(c.liste('12/1', { h: [9, 23] }).aujourdhui)).toEqual(['a7', 'b7', 'c7']);
    c.fait('a', '12/1'); c.fait('b', '12/1');
    const l = c.liste('12/1', { h: [9, 23] });
    expect([noms(l.aujourdhui), noms(l.sansPlace), l.rattrapage]).toEqual([['c7'], ['d7'], 180]);
  });
  it('retard de 11 jours : avant un J du jour moins maîtrisé ; de 10 jours : après', () => {
    const c = new Bord([ligne('r', '21/1'), ligne('j', '1/2')]);
    c.fait('r', '21/1'); c.fait('r', '22/1'); c.fait('r', '24/1'); c.fait('r', '28/1', null, [70, 100]); // J14 le 4/2
    c.fait('j', '1/2', null, [10, 100]); c.fait('j', '2/2', null, [10, 100]); c.fait('j', '4/2', null, [10, 100]); c.fait('j', '8/2', null, [10, 100]); // J14 le 15/2
    expect(noms(c.liste('15/2', { h: [9, 23] }).aujourdhui)).toEqual(['r14', 'j14']);
    const d = new Bord([ligne('r', '22/1'), ligne('j', '1/2')]);
    d.fait('r', '22/1'); d.fait('r', '23/1'); d.fait('r', '25/1'); d.fait('r', '29/1', null, [70, 100]); // J14 le 5/2 : 10 jours
    d.jours = new Map([...d.jours, ...[...c.jours].filter(([k]) => k.startsWith('j'))]);
    expect(noms(d.liste('15/2', { h: [9, 23] }).aujourdhui)).toEqual(['j14', 'r14']);
  });
  it('un J qui ne rentre pas est sauté, et le suivant est essayé ; après l\'heure de fin, plus rien n\'a de place', () => {
    const c = new Bord([ligne('a', '4/1'), ligne('b', '8/1'), ligne('z', '3/1'), ligne('n', '12/1'), ligne('u', '11/1')]);
    c.fait('a', '4/1'); c.fait('a', '5/1'); c.fait('a', '7/1', null, [62, 100]);
    c.fait('b', '8/1'); c.fait('b', '9/1', null, [70, 100]);
    c.fait('u', '11/1');
    const l = c.liste('12/1', { h: [13, 13 + 460 / 60] }); // 460 × 0,87 − 20 = 380 ; moins z0, n0 et u1 (210) = 170 : a7 (60) et b3 (45) passent
    expect(noms(l.aujourdhui)).toEqual(['z0', 'n0', 'u1', 'a7', 'b3']);
    const m = c.liste('12/1', { h: [13, 17 + 44 / 60] }); // de 17 h à 17 h 44, plus 15 min de marge : 59 min, donc a7 (60) est sauté et b3 (45) rentre
    expect([noms(m.aujourdhui), noms(m.sansPlace)]).toEqual([['z0', 'n0', 'u1', 'b3'], ['a7']]);
    const tard = c.liste('12/1', { h: [13, 21], a: 22 });
    expect([noms(tard.aujourdhui), noms(tard.sansPlace)]).toEqual([[], ['z0', 'n0', 'u1', 'a7', 'b3']]);
  });
  it('vacances : rien d\'obligatoire, ce qui est déjà dû se fait si je veux', () => {
    const c = new Bord(COURS);
    c.fait('Y', '14/12');
    const l = c.liste('22/12', { h: [9, 21] });
    expect([l.vacances, noms(l.aujourdhui), noms(l.sansPlace), noms(l.facultatif)]).toEqual([true, [], [], ['Z0', 'Y1']]);
  });
});

describe('cours déjà passés', () => {
  it('pour chaque J passé : fait ou pas fait, comme si je l\'avais dit le jour même', () => {
    const l = ligne('A', '4/1');
    const r = reponsesPassees(l, { 0: 67, 1: 33, 3: null, 7: 67 }, J('14/1'), V, () => null);
    expect(r.map((x) => [x.id, x.etat, x.d])).toEqual([['A:0', 'fait', J('4/1')], ['A:1', 'fait', J('5/1')], ['A:7', 'fait', J('11/1')], ['A:3', 'regroupe', J('11/1')], ['A:R7', 'prevu', J('11/1')]]);
    expect(etatLigne(l, r, J('14/1'), V).renfort).toMatchObject({ date: J('16/1') });
  });
  it('J0 pas fait : les autres ne peuvent pas l\'être ; le J du jour n\'est pas un J passé', () => {
    const l = ligne('A', '4/1');
    expect(reponsesPassees(l, { 0: null, 1: 67 }, J('14/1'), V, () => null)).toEqual([]);
    expect(reponsesPassees(l, { 0: 67, 1: 67 }, J('5/1'), V, () => null).map((x) => x.id)).toEqual(['A:0']);
  });
});

describe('horaires de révision', () => {
  it('chaque période vaut jusqu\'à la suivante', () => {
    const h = lireReglagesPlages(undefined, horairesParDefaut()).periodes; // converties : une plage par jour
    expect(jourPlagesLe(h, J('11/1')).plages).toEqual([{ debut: 13 * 60, fin: 21 * 60 }]);
    expect(jourPlagesLe(h, J('1/2')).plages).toEqual([{ debut: 13 * 60, fin: 20 * 60 + 45 }]);
    expect(jourPlagesLe(h, J('16/1')).plages).toEqual([{ debut: 9 * 60, fin: 16 * 60 + 30 }]);
    expect(jourPlagesLe(h, J('17/1')).plages).toEqual([{ debut: 9 * 60, fin: 13 * 60 + 15 }]);
    expect(jourPlagesLe(h, J('1/11') - 364).plages).toEqual([{ debut: 13 * 60, fin: 21 * 60 }]); // avant la première : la première
    expect(tempsUtile([{ debut: 780, fin: 1245 }], [], 0)).toBeCloseTo(404.55);
    expect(tempsUtile([{ debut: 780, fin: 1245 }], [], 1300)).toBe(0);
  });
  it('un réglage abîmé redonne les valeurs de départ, une période valable est gardée', () => {
    expect(lireHoraires(undefined)).toEqual(horairesParDefaut());
    expect(lireHoraires([{ des: 'x', jours: [] }])).toEqual(horairesParDefaut());
    const p = { des: '2027-03-01', jours: Array.from({ length: 7 }, () => ({ debut: 600, fin: 1200 })) };
    expect(lireHoraires([p, { des: '2027-04-01', jours: [{ debut: 900, fin: 800 }] }])).toEqual([p]);
  });
});
