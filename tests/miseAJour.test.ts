import { describe, expect, it } from 'vitest';
import { appliquerMiseAJour, bloquerMiseAJour, miseAJourBloquee, nouvelleVersionEnAttente } from '../src/services/miseAJour';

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

// Audit du 26/12/2026 : « La nouvelle version se télécharge encore… » restait affiché pour toujours, même téléchargement fini.
describe('bandeau : le message suit le téléchargement jusqu\'au bout', () => {
  const rapide = { delaiVerification: 5, essais: 2, pas: 5, patience: 200 };
  const enTelechargement = () => ({ installing: {} as object | null, waiting: null as object | null, update: () => Promise.resolve() });
  const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const lancer = async (reg: ReturnType<typeof enTelechargement>, o = rapide) => {
    const dits: string[] = [];
    const premier = await appliquerMiseAJour(reg as unknown as ServiceWorkerRegistration, o, (m) => dits.push(m));
    expect(premier).toMatch(/se télécharge encore/);
    return dits;
  };
  it('prête : le bandeau propose de toucher pour mettre à jour, sans rien faire tout seul', async () => {
    const reg = enTelechargement();
    const dits = await lancer(reg);
    await attendre(30);
    expect(dits).toEqual([]); // tant que ça télécharge, le premier message reste
    let touche = 0;
    Object.assign(reg, { installing: null, waiting: { postMessage: () => { touche++; } } });
    await attendre(30);
    expect(dits).toEqual(['La nouvelle version est prête : touche le bandeau pour mettre à jour.']);
    expect(touche).toBe(0);
  });
  it('téléchargement abandonné : fermer et rouvrir l\'app', async () => {
    const reg = enTelechargement();
    const dits = await lancer(reg);
    reg.installing = null;
    await attendre(30);
    expect(dits).toEqual(['La nouvelle version n\'arrive pas à se télécharger. Ferme l\'app, puis rouvre-la.']);
  });
  it('téléchargement qui n\'en finit pas : la même consigne, puis « prête » s\'il aboutit quand même', async () => {
    const reg = enTelechargement();
    const dits = await lancer(reg, { ...rapide, patience: 20 });
    await attendre(80);
    expect(dits).toEqual(['La nouvelle version n\'arrive pas à se télécharger. Ferme l\'app, puis rouvre-la.']);
    Object.assign(reg, { installing: null, waiting: {} });
    await attendre(30);
    expect(dits.at(-1)).toMatch(/est prête/);
  });
  it('abandonné pendant que j\'attendais la réponse au toucher : la même consigne tout de suite', async () => {
    const reg = enTelechargement();
    setTimeout(() => { reg.installing = null; }, 8);
    expect(await appliquerMiseAJour(reg as unknown as ServiceWorkerRegistration, { ...rapide, essais: 6 })).toMatch(/Ferme l'app, puis rouvre-la/);
  });
});

describe('version en attente : vraie mise à jour, ou première installation ?', () => {
  const attente = { waiting: {} as ServiceWorker };
  it('première installation : la version qui s\'installe est celle déjà à l\'écran, aucun bandeau', () => {
    expect(nouvelleVersionEnAttente(attente, false, true)).toBe(false);
  });
  it('app déjà installée : une version en attente est une mise à jour', () => {
    expect(nouvelleVersionEnAttente(attente, true, true)).toBe(true);
    expect(nouvelleVersionEnAttente({ waiting: null }, true, true)).toBe(false);
    expect(nouvelleVersionEnAttente(attente, true, false)).toBe(false); // page sans service worker actif : rien à remplacer
    expect(nouvelleVersionEnAttente(null, true, true)).toBe(false);
  });
});
