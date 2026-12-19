import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Annexe A : pour chaque étape du tableau « Sections à lire par étape », aucune référence ne doit être cassée.
const lignes = readFileSync('docs/cahier-des-charges.md', 'utf8').split('\n');
const debut = lignes.findIndex((l) => l.startsWith('| # | Sections |'));
const etapes = lignes.slice(debut + 2).filter((l) => /^\| \S+ \|/.test(l)).map((l) => l.split('|')[1]!.trim());
const introuvable = /\[(section|étape) [0-9A-Z][^\]]* introuvable\]/;

describe('script de lecture du cahier', () => {
  it('trouve le tableau des étapes', () => {
    expect(debut).toBeGreaterThan(0);
    expect(etapes.length).toBeGreaterThan(20);
  });
  it.each(etapes)('étape %s : aucune section introuvable', (n) => {
    const sortie = execFileSync('node', ['scripts/cahier.mjs', 'etape', n], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(sortie).toContain(`ÉTAPE ${n} :`);
    expect(sortie).not.toMatch(introuvable);
  });
  it('signale une étape inconnue', () => {
    expect(execFileSync('node', ['scripts/cahier.mjs', 'etape', '999'], { encoding: 'utf8' })).toMatch(introuvable);
  });
});
