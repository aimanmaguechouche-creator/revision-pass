import { describe, expect, it } from 'vitest';
import { formaterDate, texteVersion } from '../src/services/version';
import { versionDifferente } from '../src/services/miseAJour';

describe('version installée', () => {
  it('affiche numéro et date (fuseau Europe/Paris)', () => {
    expect(texteVersion('1.2.0', '2026-12-19T23:30:00Z', false)).toBe('Version 1.2.0 du 20/12/2026');
    expect(texteVersion('0.1.0', '2026-07-01T10:00:00Z', true)).toBe('Version 0.1.0 du 01/07/2026 (test)');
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
