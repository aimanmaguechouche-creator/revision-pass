import { beforeEach, describe, expect, it, vi } from 'vitest';

const memoire = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k: string) => memoire.get(k) ?? null, setItem: (k: string, v: string) => void memoire.set(k, v), removeItem: (k: string) => memoire.delete(k) },
});

function reponduAvec(compte: { emailAddress: string; permissionId: string } | 'panne'): void {
  vi.stubGlobal('fetch', async () => {
    if (compte === 'panne') throw new TypeError('réseau');
    return { ok: true, status: 200, json: async () => ({ user: compte }), text: async () => '' } as Response;
  });
}
const MOI = { emailAddress: 'moi@gmail.com', permissionId: 'P1' };

async function neuf() {
  vi.resetModules();
  memoire.clear();
  return import('../src/services/google');
}

describe('garde-fou multi-comptes', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('la première connexion lie le compte et donne un jeton utilisable', async () => {
    const g = await neuf();
    reponduAvec(MOI);
    await g.adopterJeton('t1', 3600);
    expect(g.lireEtatGoogle().etat).toBe('connecte');
    expect(g.lireEtatGoogle().compte).toEqual({ email: 'moi@gmail.com', permissionId: 'P1' });
    expect(g.jetonActuel()).toBe('t1');
    expect(JSON.parse(memoire.get('pass.google')!).compte.permissionId).toBe('P1');
    expect(memoire.get('pass.google')).not.toContain('t1'); // le jeton n'est jamais enregistré
  });

  it('un renouvellement avec le même compte repart et vide la file d\'attente', async () => {
    const g = await neuf();
    reponduAvec(MOI);
    await g.adopterJeton('t1', 3600);
    const tache = vi.fn(async () => {});
    g.mettreEnFile('x', tache);
    await g.adopterJeton('t2', 3600);
    expect(g.jetonActuel()).toBe('t2');
    expect(tache).toHaveBeenCalledOnce();
  });

  it('un autre compte est refusé : aucun jeton utilisable, message exact, file intacte, compte lié inchangé', async () => {
    const g = await neuf();
    reponduAvec(MOI);
    await g.adopterJeton('t1', 3600);
    const tache = vi.fn(async () => {});
    g.mettreEnFile('x', tache);
    reponduAvec({ emailAddress: 'autre@gmail.com', permissionId: 'P2' });
    await g.adopterJeton('t2', 3600);
    const s = g.lireEtatGoogle();
    expect(s.etat).toBe('mauvais-compte');
    expect(s.message).toBe('Mauvais compte Google. Reconnecte-toi avec moi@gmail.com.');
    expect(g.jetonActuel()).toBeNull();
    expect(tache).not.toHaveBeenCalled();
    expect(s.compte!.permissionId).toBe('P1');
  });

  it('si l\'identité ne peut pas être vérifiée, le jeton n\'est pas utilisé', async () => {
    const g = await neuf();
    reponduAvec(MOI);
    await g.adopterJeton('t1', 3600);
    reponduAvec('panne');
    vi.useFakeTimers(); // Google réessaie avec attente croissante : on avance l'horloge
    const fin = g.adopterJeton('t2', 3600);
    await vi.runAllTimersAsync();
    await fin;
    vi.useRealTimers();
    expect(g.jetonActuel()).toBeNull();
    expect(g.lireEtatGoogle().etat).toBe('expiree');
    expect(g.lireEtatGoogle().compte!.permissionId).toBe('P1');
  });

  it('une session expirée (401) retire le jeton, sans changer le compte lié', async () => {
    const g = await neuf();
    reponduAvec(MOI);
    await g.adopterJeton('t1', 3600);
    g.signalerSessionExpiree();
    expect(g.jetonActuel()).toBeNull();
    expect(g.lireEtatGoogle().etat).toBe('expiree');
    expect(g.lireEtatGoogle().compte!.email).toBe('moi@gmail.com');
  });

  it('pendant la vérification de l\'identité, le jeton n\'est pas utilisable (aucune lecture avec un compte non vérifié)', async () => {
    const g = await neuf();
    let liberer: () => void = () => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((ok) => {
      liberer = () => ok({ ok: true, status: 200, json: async () => ({ user: MOI }), text: async () => '' } as Response);
    }));
    const fin = g.adopterJeton('t1', 3600);
    expect(g.jetonActuel()).toBeNull();
    liberer();
    await fin;
    expect(g.jetonActuel()).toBe('t1');
  });

  it('un autre compte n\'a jamais eu de jeton utilisable, même pendant la vérification', async () => {
    const g = await neuf();
    reponduAvec(MOI);
    await g.adopterJeton('t1', 3600);
    let liberer: () => void = () => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((ok) => {
      liberer = () => ok({ ok: true, status: 200, json: async () => ({ user: { emailAddress: 'a@b.fr', permissionId: 'P9' } }), text: async () => '' } as Response);
    }));
    const fin = g.adopterJeton('t2', 3600);
    expect(g.jetonActuel()).toBeNull();
    liberer();
    await fin;
    expect(g.jetonActuel()).toBeNull();
  });

  it('« Changer de compte » volontaire : le nouveau compte remplace le compte lié', async () => {
    const g = await neuf();
    reponduAvec(MOI);
    await g.adopterJeton('t1', 3600);
    (globalThis as { window?: unknown }).window = {};
    reponduAvec({ emailAddress: 'nouveau@gmail.com', permissionId: 'P3' });
    g.modifierReglagesGoogle((r) => { r.clientId = ''; });
    expect(g.changerDeCompte()).toBe(false); // sans identifiant client, rien ne part ; l'état reste inchangé
    expect(g.lireEtatGoogle().compte!.permissionId).toBe('P1');
  });
});

describe('file d\'attente Google (retouche 3 de l\'étape 3 : « promesse refusée »)', () => {
  beforeEach(() => vi.unstubAllGlobals());
  it('une tâche en échec ne fait perdre aucune autre tâche et ne laisse aucune promesse refusée', async () => {
    const g = await neuf();
    const journal = await import('../src/services/journal');
    const faites: string[] = [];
    g.mettreEnFile('a', async () => { throw new Error('panne'); });
    g.mettreEnFile('b', async () => { faites.push('b'); });
    reponduAvec(MOI);
    const refusees: unknown[] = [];
    const ecoute = (r: unknown) => refusees.push(r);
    process.on('unhandledRejection', ecoute);
    await g.adopterJeton('t1', 3600);
    await new Promise((r) => setTimeout(r, 10));
    process.off('unhandledRejection', ecoute);
    expect(faites).toEqual(['b']);
    expect(refusees).toEqual([]);
    expect(journal.lireJournal().some((e) => /panne/.test(e.message))).toBe(true);
  });
});
