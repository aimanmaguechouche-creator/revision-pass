import { describe, expect, it } from 'vitest';
import { appliquerMiseAJour, bloquerMiseAJour, miseAJourBloquee } from '../src/services/miseAJour';

describe('mise à jour bloquée pendant une activité', () => {
  it('refuse tant qu\'une activité est en cours, puis redevient possible', async () => {
    expect(miseAJourBloquee()).toBe(false);
    const finExamen = bloquerMiseAJour('examen');
    const finDessin = bloquerMiseAJour('dessin');
    expect(miseAJourBloquee()).toBe(true);
    expect(await appliquerMiseAJour()).toContain('Termine d\'abord l\'activité en cours');
    finExamen();
    expect(miseAJourBloquee()).toBe(true); // le dessin continue
    finDessin();
    expect(miseAJourBloquee()).toBe(false);
  });
  it('une même activité terminée deux fois ne débloque pas les autres', () => {
    const a = bloquerMiseAJour('a');
    const b = bloquerMiseAJour('b');
    a();
    a();
    expect(miseAJourBloquee()).toBe(true);
    b();
    expect(miseAJourBloquee()).toBe(false);
  });
});
