// Pages d'une partie à l'écran : jamais de lettre (« 1a »), seulement les pages (demande du 26/12/2026). Les données gardent leurs « étapes ».
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import type { Chapitre } from '../src/domain/chapitres';
import { pagesPartie, sommairePages } from '../src/ui/parties';

const partie = (n: number, etape: number | null, debut: number, fin: number, plus = {}) => ({ n, etape, debut, fin, edition: '2026-2027', fichier: 'f', document: 'f', nouvelles: 1, ...plus });
describe('pages des parties', () => {
  it('une page, une suite, plusieurs morceaux, une autre année', () => {
    expect([pagesPartie(partie(1, null, 3, 3)), pagesPartie(partie(1, null, 2, 7)), pagesPartie(partie(1, 1, 14, 20, { suite: [{ debut: 24, fin: 31 }] }))]).toEqual(['3', '2 à 7', '14 à 20 et 24 à 31']);
    const c = { document: { edition: '2026-2027' }, parties: [partie(1, 1, 2, 7), partie(1, 2, 8, 14), partie(2, null, 2, 6, { edition: '2025-2026' })] } as unknown as Chapitre;
    expect(sommairePages(c)).toBe('Partie 1 : p. 2 à 7, p. 8 à 14 · Partie 2 : p. 2 à 6 (2025-2026)');
  });
  it('aucun écran ne transforme une étape en lettre', () => {
    for (const f of readdirSync('src/ui')) {
      const t = readFileSync(`src/ui/${f}`, 'utf8');
      expect(/abcdefghij|\bsommaire\(|fromCharCode/.test(t), f).toBe(false);
    }
  });
});
