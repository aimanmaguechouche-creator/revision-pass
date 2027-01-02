// Étape 15, point 15 : la pause après 1 h 30 de travail sans arrêt (domain/pause.ts).
import { describe, expect, it } from 'vitest';
import { accepter, aProposer, lireTravail, pasMaintenant, reste, travailler, type Travail } from '../src/domain/pause';

const MIN = 60_000, T = 1_000_000_000;
// Une réponse toutes les `pas` minutes, de 0 à `jusqua`.
const suite = (jusqua: number, pas = 5, depart: Travail | null = null, de = 0): Travail => {
  let t = depart;
  for (let m = de; m <= jusqua; m += pas) t = travailler(t, T + m * MIN, T + m * MIN);
  return t!;
};

describe('pause', () => {
  it('proposée après 1 h 30 sans arrêt, pas avant', () => {
    expect(aProposer(suite(85), T + 85 * MIN)).toBe(false);
    expect(aProposer(suite(90), T + 90 * MIN)).toBe(true);
  });
  it('un arrêt de 9 min 59 compte encore, 10 min remet à zéro', () => {
    const t = suite(85);
    expect(aProposer(travailler(t, t.dernier + 10 * MIN - 1000, t.dernier + 10 * MIN - 1000), t.dernier + 10 * MIN)).toBe(true);
    const r = travailler(t, t.dernier + 10 * MIN, t.dernier + 10 * MIN);
    expect([r.debut, aProposer(r, r.dernier)]).toEqual([t.dernier + 10 * MIN, false]);
    expect(aProposer(suite(90), T + 100 * MIN)).toBe(false); // je me suis arrêté : plus rien à proposer
  });
  it('une relecture compte de « Relire » à « Fait » ; rien n\'est proposé pendant ; oubliée ouverte, elle ne compte pas', () => {
    const avant = travailler(null, T, T, true);
    expect(aProposer(avant, T)).toBe(false);
    const apres = travailler(avant, T, T + 95 * MIN);
    expect(aProposer(apres, T + 95 * MIN)).toBe(true);
    expect(aProposer(travailler(suite(90), T + 90 * MIN, T + 90 * MIN, true), T + 90 * MIN)).toBe(false);
    expect(aProposer(travailler(avant, T, T + 300 * MIN), T + 300 * MIN)).toBe(false);
  });
  it('« Pas maintenant » : plus rien avant 1 h 30 de plus', () => {
    const t = pasMaintenant(suite(90), T + 90 * MIN);
    expect(aProposer(suite(175, 5, t, 95), T + 175 * MIN)).toBe(false);
    expect(aProposer(suite(180, 5, t, 95), T + 180 * MIN)).toBe(true);
  });
  it('acceptée : le temps qui reste vient des heures, puis « On reprend ? », oubliée au bout d\'une heure', () => {
    const t = accepter(suite(90), T + 90 * MIN);
    expect(aProposer(t, T + 90 * MIN)).toBe(false);
    expect([reste(t, T + 93 * MIN), reste(t, T + 105 * MIN), reste(t, T + 164 * MIN), reste(t, T + 165 * MIN)]).toEqual([12 * MIN, 0, 0, null]);
    expect(lireTravail(JSON.stringify(t))).toEqual(t);
    expect([lireTravail(null), lireTravail('{'), lireTravail('{"debut":1}')]).toEqual([null, null, null]);
  });
});
