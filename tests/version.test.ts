import { describe, expect, it } from 'vitest';
import { formaterDate, texteVersion } from '../src/services/version';
import { versionDifferente } from '../src/services/miseAJour';

describe('version installée', () => {
  it('affiche numéro et date (fuseau Europe/Paris)', () => {
    expect(texteVersion('1.2.0', '2026-12-19T23:30:00Z', false, 'a1b2c3d4e5')).toBe('Version 1.2.0 du 20/12/2026 à 00:30 (a1b2c3d)');
    expect(texteVersion('0.1.0', '2026-07-01T10:00:00Z', true, 'ffeedd9988')).toBe('Version 0.1.0 du 01/07/2026 à 12:00 (ffeedd9) (test)');
  });
  it('est différente à chaque publication (heure ou commit différents)', () => {
    const a = texteVersion('0.1.0', '2026-12-20T10:00:00Z', false, 'a1b2c3d4e5');
    expect(texteVersion('0.1.0', '2026-12-20T10:01:00Z', false, 'a1b2c3d4e5')).not.toBe(a);
    expect(texteVersion('0.1.0', '2026-12-20T10:00:00Z', false, 'b1b2c3d4e5')).not.toBe(a);
  });
  it('ne plante pas sur une date invalide', () => {
    expect(formaterDate('pas une date')).toBe('—');
  });
  it('détecte une version publiée différente de celle installée', () => {
    expect(versionDifferente('aaa', 'bbb')).toBe(true);
    expect(versionDifferente('aaa', 'aaa')).toBe(false);
    expect(versionDifferente('aaa', undefined)).toBe(false);
    expect(versionDifferente('aaa', '')).toBe(false);
    expect(versionDifferente('aaa', 42)).toBe(false);
  });
});
