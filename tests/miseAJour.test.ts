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

describe('appui sur le bandeau pendant que la nouvelle version se télécharge', () => {
  const rapide = { delaiVerification: 20, essais: 3, pas: 5 };
  it('vérification de Safari qui ne répond pas, version encore en téléchargement : un message, jamais un appui sans effet', async () => {
    const reg = { installing: {}, waiting: null, update: () => new Promise(() => undefined) } as unknown as ServiceWorkerRegistration;
    const message = await appliquerMiseAJour(reg, rapide);
    expect(message).toMatch(/se télécharge encore/);
  });
  it('rien en téléchargement ni prêt : message « pas encore prête »', async () => {
    const reg = { installing: null, waiting: null, update: () => Promise.reject(new Error('hors ligne')) } as unknown as ServiceWorkerRegistration;
    expect(await appliquerMiseAJour(reg, rapide)).toMatch(/pas encore prête/);
  });
});
