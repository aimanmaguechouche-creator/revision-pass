// Étape 13 : mes plages de révision, la conversion des anciennes heures, et ce que je dis d'une journée. Horaires inventés.
import { describe, expect, it } from 'vitest';
import { horairesParDefaut, type Horaire } from '../src/domain/methodeJ';
import { estFerie, jourPlagesLe, lireJournee, lireReglagesPlages, occupation, plagesDuJour, plagesParDefaut, plagesValables, retirer, tempsUtile, texteHeure, type JourPlages } from '../src/domain/plages';
import { jourDe } from '../src/domain/revision';

const h = (a: number, b: number): Horaire => ({ debut: a * 60, fin: b * 60 });
const J = (iso: string): number => jourDe(iso)!;
const semaine = (x: JourPlages): JourPlages[] => Array.from({ length: 7 }, () => structuredClone(x));

describe('conversion des anciennes heures', () => {
  it('chaque début-fin devient une plage, jour par jour et période par période, sans toucher à l\'ancien champ', () => {
    const anciens = [{ des: '2026-12-14', jours: [h(14, 19), h(14, 19), h(14, 18), h(14, 19), h(15, 19), h(10, 16), h(9, 9)] }, { des: '2027-02-15', jours: Array.from({ length: 7 }, () => h(8, 12)) }];
    const avant = structuredClone(anciens);
    const r = lireReglagesPlages(undefined, anciens);
    expect(anciens).toEqual(avant);
    expect(r.periodes.map((p) => p.des)).toEqual(['2026-12-14', '2027-02-15']);
    expect(r.periodes[0]!.jours.map((j) => j.plages)).toEqual([[h(14, 19)], [h(14, 19)], [h(14, 18)], [h(14, 19)], [h(15, 19)], [h(10, 16)], []]); // début = fin : aucun J ce jour-là, comme avant
    expect(r.periodes[1]!.jours.every((j) => JSON.stringify(j) === JSON.stringify({ plages: [h(8, 12)] }))).toBe(true);
    expect(r.cours).toEqual([true, true, true, true, false, false, false]);
  });
  it('rien d\'enregistré : les heures de départ ; mes plages enregistrées l\'emportent sur les anciennes', () => {
    expect(lireReglagesPlages(undefined, undefined)).toEqual(plagesParDefaut());
    const mien = { periodes: [{ des: '2027-01-04', jours: semaine({ plages: [h(14, 17), h(18, 19)], anatomie: { plages: [h(14, 16)], soir: h(17, 19) } }) }], cours: [true, false, true, false, true, false, false] };
    expect(lireReglagesPlages(mien, horairesParDefaut())).toEqual(mien);
    expect(lireReglagesPlages(JSON.parse(JSON.stringify(mien)), undefined)).toEqual(mien); // après une restauration
  });
  it('valeurs illisibles : une période abîmée est ignorée, jamais une erreur', () => {
    const bonne = { des: '2027-01-04', jours: semaine({ plages: [h(14, 17)] }) };
    expect(lireReglagesPlages({ periodes: [bonne, null, { des: 'x', jours: [] }, { des: '2027-02-01', jours: semaine({ plages: [h(17, 14)] }) }], cours: 'oui' }, undefined)).toEqual({ periodes: [bonne], cours: plagesParDefaut().cours });
    for (const x of [null, 3, 'a', { periodes: [] }, { periodes: {} }]) expect(lireReglagesPlages(x, undefined)).toEqual(plagesParDefaut());
  });
  it('plages dans l\'ordre, sans chevauchement', () => {
    expect([plagesValables([]), plagesValables([h(9, 12), h(13, 16)]), plagesValables([h(9, 13), h(12, 16)]), plagesValables([h(13, 16), h(9, 12)]), plagesValables([h(9, 9)]), plagesValables([h(22, 26)]), plagesValables([h(22, 29)])]).toEqual([true, true, false, false, false, true, false]);
  });
  it('changement de période : les horaires changent le bon jour', () => {
    const l = [{ des: '2027-01-04', jours: semaine({ plages: [h(14, 19)] }) }, { des: '2027-02-01', jours: semaine({ plages: [h(14, 17), h(18, 20)] }) }];
    expect([J('2026-12-01'), J('2027-01-04'), J('2027-01-31'), J('2027-02-01'), J('2027-04-18')].map((j) => jourPlagesLe(l, j).plages.length)).toEqual([1, 1, 1, 2, 2]);
  });
});

describe('le temps libre d\'un jour', () => {
  const j: JourPlages = { plages: [h(14, 17), h(18, 19)], anatomie: { plages: [h(14, 16)], soir: h(17, 19) } };
  it('fin des cours du matin : 30 min après, jamais pendant le repas, même si c\'est avant le début habituel', () => {
    const p = (m: number | 'aucun' | undefined, x = j): Horaire[] => plagesDuJour(x, m, false).plages;
    expect(p(undefined)).toEqual([h(14, 17), h(18, 19)]);
    expect(p(10 * 60)).toEqual([h(10.5, 12), h(13, 17), h(18, 19)]);
    expect(p('aucun')).toEqual([h(9, 12), h(13, 17), h(18, 19)]);
    expect(p(12 * 60)).toEqual([h(13, 17), h(18, 19)]);
    expect(p(12.75 * 60)).toEqual([h(13.25, 17), h(18, 19)]);
    expect(p(11.5 * 60)).toEqual([h(13, 17), h(18, 19)]);
    expect(p(15 * 60)).toEqual([h(15.5, 17), h(18, 19)]); // encore en cours : rien avant
    expect(p(10 * 60, { plages: [h(9, 12), h(13, 16)] })).toEqual([h(10.5, 12), h(13, 16)]);
    expect(p('aucun', { plages: [h(9, 13)] })).toEqual([h(9, 13)]);
    expect(p(10 * 60, { plages: [] })).toEqual([h(10.5, 12)]);
  });
  it('jour de CM d\'anatomie : ses plages et son soir ; sans variante, les plages habituelles', () => {
    expect(plagesDuJour(j, undefined, true)).toEqual({ plages: [h(14, 16)], soir: h(17, 19) });
    expect(plagesDuJour({ plages: j.plages }, undefined, true)).toEqual({ plages: j.plages, soir: null });
    expect(plagesDuJour(j, undefined, false).soir).toBeNull();
  });
  it('« C\'est fini » arrête le bloc ; 15 min de pause après une colle', () => {
    const b = { id: 'b', debut: 900, fin: 1000, type: 'cours' as const };
    expect([occupation(b), occupation(b, { b: 930 }), occupation(b, { b: 1100 }), occupation(b, { b: 800 })]).toEqual([{ debut: 900, fin: 1000 }, { debut: 900, fin: 930 }, { debut: 900, fin: 1000 }, { debut: 900, fin: 900 }]);
    expect(occupation({ ...b, type: 'colle' }, { b: 930 })).toEqual({ debut: 900, fin: 945 });
  });
  it('retirer des morceaux', () => {
    expect(retirer([h(9, 12), h(13, 16)], [h(10, 11), h(12, 14), h(15, 20)])).toEqual([h(9, 10), h(11, 12), h(14, 15)]);
    expect(retirer([h(9, 12)], [h(8, 13)])).toEqual([]);
    expect(retirer([h(9, 12)], [h(10, 10), h(12, 13), h(7, 9)])).toEqual([h(9, 12)]);
    expect(tempsUtile([h(9, 12), h(13, 16)], [h(10, 11)], 14 * 60)).toBeCloseTo(120 * 0.87);
  });
  it('jours fériés, sans rien coder en dur pour Pâques', () => {
    expect(['2027-01-01', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-17', '2026-04-06', '2024-04-01', '2025-04-21'].every((x) => estFerie(J(x)))).toBe(true);
    expect(['2027-03-28', '2027-03-30', '2027-01-04', '2027-04-05'].some((x) => estFerie(J(x)))).toBe(false);
  });
  it('heures écrites', () => expect([0, 545, 780, 24 * 60 + 30].map(texteHeure)).toEqual(['0 h', '9 h 05', '13 h', '0 h 30']));
});

describe('ce que je dis d\'une journée', () => {
  it('relu à l\'identique, le reste ignoré', () => {
    const x = { occupes: [{ id: 'a', debut: 840, fin: 900, type: 'cours' }], finis: { a: 860 }, matin: 600, soir: ['l1:0'] };
    expect(lireJournee(JSON.parse(JSON.stringify(x)))).toEqual(x);
    expect(lireJournee({ matin: 'aucun' })).toEqual({ occupes: [], finis: {}, matin: 'aucun', soir: [] });
    for (const y of [undefined, null, 'x', { occupes: [null, { id: 'b', debut: 900, fin: 800, type: 'cours' }, { id: 'c', debut: 1, fin: 2, type: 'x' }], finis: { a: 'z' }, matin: 'x', soir: 3 }]) expect(lireJournee(y)).toEqual({ occupes: [], finis: {}, soir: [] });
  });
});
