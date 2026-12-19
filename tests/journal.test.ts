import { beforeEach, describe, expect, it } from 'vitest';
import { consigner, lireJournal, MAX_ENTREES, reinitialiserPourTests, texteDuJournal, viderJournal } from '../src/services/journal';

const memoire = new Map<string, string>();
let refuse = false;
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => memoire.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuse) throw new Error('quota dépassé');
      memoire.set(k, v);
    },
    removeItem: (k: string) => memoire.delete(k),
  },
});

describe('journal d\'erreurs', () => {
  beforeEach(() => {
    memoire.clear();
    refuse = false;
    reinitialiserPourTests();
  });

  it('commence vide et le dit dans le texte copié', () => {
    expect(lireJournal()).toEqual([]);
    expect(texteDuJournal({ Version: '0.1' })).toContain('Aucune erreur enregistrée.');
  });
  it('enregistre une erreur avec sa date et la retrouve après rechargement', () => {
    consigner('erreur', new Error('boum'), new Date('2026-12-19T10:00:00Z'));
    reinitialiserPourTests();
    const [e] = lireJournal();
    expect(e?.message).toBe('boum');
    expect(e?.date).toBe('2026-12-19T10:00:00.000Z');
  });
  it('ne garde jamais un secret, ni dans le message ni dans le détail ni dans le texte copié', () => {
    const cle = 'AIza' + 'y'.repeat(35);
    const err = new Error(`appel refusé avec ${cle}`);
    err.stack = `Error: ${cle}\n at x (https://drive.google.com/file/d/ABC)`;
    consigner('erreur', err);
    const brut = memoire.get('pass.journal') ?? '';
    expect(brut).not.toContain(cle);
    expect(brut).not.toContain('drive.google.com');
    expect(texteDuJournal({ Contexte: `compte a.b@exemple.fr ${cle}` })).not.toMatch(/AIza|exemple\.fr/);
  });
  it('accepte une valeur qui n\'est pas une erreur', () => {
    consigner('promesse refusée', 'simple texte');
    consigner('promesse refusée', undefined);
    expect(lireJournal().map((e) => e.message)).toEqual(['simple texte', 'undefined']);
  });
  it('garde au plus ' + MAX_ENTREES + ' entrées, les plus récentes', () => {
    for (let i = 0; i < MAX_ENTREES + 20; i++) consigner('t', new Error(`n${i}`));
    const l = lireJournal();
    expect(l).toHaveLength(MAX_ENTREES);
    expect(l.at(-1)?.message).toBe(`n${MAX_ENTREES + 19}`);
  });
  it('continue en mémoire si le stockage est plein ou refusé', () => {
    refuse = true;
    expect(() => consigner('t', new Error('x'))).not.toThrow();
    expect(lireJournal()).toHaveLength(1);
  });
  it('repart d\'un journal vide si le contenu enregistré est illisible', () => {
    memoire.set('pass.journal', '{pas du json');
    expect(lireJournal()).toEqual([]);
    memoire.set('pass.journal', '"autre chose"');
    reinitialiserPourTests();
    expect(lireJournal()).toEqual([]);
  });
  it('se vide', () => {
    consigner('t', new Error('x'));
    viderJournal();
    expect(lireJournal()).toEqual([]);
  });
});
