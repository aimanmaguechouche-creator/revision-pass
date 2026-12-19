// Section 2.3 bis, point 1 : toute donnée enregistrée dans le navigateur est classée dans UNE liste.
// Ce test fait aussi échouer `npm run build` : une donnée ajoutée plus tard sans classement ne peut pas être oubliée.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLES_LOCALES, MAGASINS, NOMS_MAGASINS, magasinsSauvegardes } from '../src/domain/classement';

const sources = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? sources(join(d, n)) : n.endsWith('.ts') ? [join(d, n)] : []));
const code = sources('src').map((f) => ({ f, t: readFileSync(f, 'utf8') }));

export function nonClasses(noms: string[], connus: Record<string, unknown>): string[] {
  return noms.filter((n) => !(n in connus));
}

describe('classement des données (section 2.3 bis, point 1)', () => {
  it('chaque magasin est dans une seule des trois listes, et un magasin sauvegardé dit dans quel fichier il va', () => {
    for (const n of NOMS_MAGASINS) {
      const d = MAGASINS[n] as { classe: string; fichier?: string };
      expect(['sauvegarde', 'recreable', 'jamais']).toContain(d.classe);
      if (d.classe === 'sauvegarde') expect(['contenu', 'traits', 'progression']).toContain(d.fichier);
      else expect(d.fichier).toBeUndefined();
    }
  });
  it('les trois fichiers de sauvegarde ont des données, et le jeton Google et la clé Gemini n\'ont aucun magasin', () => {
    for (const f of ['contenu', 'traits', 'progression'] as const) expect(magasinsSauvegardes(f).length).toBeGreaterThan(0);
    expect(NOMS_MAGASINS.join(' ')).not.toMatch(/jeton|gemini|cle-gemini|token/i);
  });
  it('un type de donnée non classé est détecté', () => {
    expect(nonClasses(['questions', 'nouveau-type-oublie'], MAGASINS)).toEqual(['nouveau-type-oublie']);
    expect(nonClasses(['pass.google', 'pass.inconnue'], CLES_LOCALES)).toEqual(['pass.inconnue']);
  });
  it('les magasins IndexedDB ne se créent que depuis la liste classée', () => {
    for (const { f, t } of code) {
      if (!t.includes('createObjectStore(')) continue;
      expect(f).toBe(join('src', 'services', 'base.ts'));
      expect(t).toContain('for (const n of NOMS_MAGASINS)');
    }
  });
  it('IndexedDB ne s\'ouvre que dans la base du site', () => {
    for (const { f, t } of code) if (/indexedDB\.open\(|\.idb\.open\(/.test(t.replace(/\/\/.*$/gm, ''))) expect(f).toBe(join('src', 'services', 'base.ts'));
  });
  it('toute clé du stockage local est classée (et passe par le préfixe de la version)', () => {
    const trouvees = new Set<string>();
    for (const { f, t } of code) {
      if (f.endsWith('classement.ts')) continue;
      for (const m of t.matchAll(/'(pass\.[a-z.]+)'/g)) trouvees.add(m[1]!);
      // jamais de clé écrite en dur : toujours cleLocale(...), qui sépare la version de test de la version stable
      expect(t, f).not.toMatch(/localStorage\.\w+\(\s*['"`]/);
    }
    expect(nonClasses([...trouvees], CLES_LOCALES)).toEqual([]);
    for (const k of Object.keys(CLES_LOCALES)) expect(trouvees.has(k), k).toBe(true); // pas de clé classée mais disparue
  });
  it('aucun autre stockage local (sessionStorage, Cache API, base ouverte autrement) n\'est utilisé hors du service worker', () => {
    for (const { f, t } of code) {
      const sansCommentaires = t.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(sansCommentaires, f).not.toMatch(/sessionStorage|caches\.open|openDatabase/);
    }
  });
  // Exception décidée par l'utilisateur (CLAUDE.md, étape 3) : le jeton Google, et lui seul, est gardé sur l'appareil pendant son heure de vie,
  // par un seul fichier. La clé Gemini, elle, n'est jamais écrite dans le stockage.
  it('la clé Gemini n\'est jamais écrite dans le stockage ; le jeton Google ne l\'est que par stockageJeton.ts', () => {
    for (const { f, t } of code) {
      const sansCommentaires = t.replace(/\/\/.*$/gm, '');
      expect(sansCommentaires, f).not.toMatch(/setItem\([^)]*gemini/i);
      if (!f.endsWith('stockageJeton.ts')) expect(sansCommentaires, f).not.toMatch(/setItem\([^)]*(jeton|token)/i);
    }
  });
});
