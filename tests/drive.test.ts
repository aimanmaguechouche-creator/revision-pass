import { describe, expect, it } from 'vitest';
import { ErreurGoogle, listerFichiers, lireCompte, type DepsDrive } from '../src/services/drive';

type Rep = { status?: number; body?: unknown; texte?: string; reseau?: boolean };
function faux(routes: (url: URL, n: number) => Rep): { deps: DepsDrive; appels: URL[]; attentes: number[] } {
  const appels: URL[] = [];
  const attentes: number[] = [];
  const deps: DepsDrive = {
    jeton: () => 'jeton-test',
    dormir: async (ms) => void attentes.push(ms),
    fetch: (async (u: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer jeton-test');
      expect(u).not.toContain('jeton-test'); // jamais dans l'adresse
      const url = new URL(u);
      appels.push(url);
      const r = routes(url, appels.length);
      if (r.reseau) throw new TypeError('réseau coupé');
      const status = r.status ?? 200;
      return { ok: status < 300, status, json: async () => r.body, text: async () => r.texte ?? '' } as Response;
    }) as typeof fetch,
  };
  return { deps, appels, attentes };
}
const DOSSIER = 'application/vnd.google-apps.folder';
const parent = (u: URL): string => /'([^']+)' in parents/.exec(u.searchParams.get('q') ?? '')![1]!;

describe('lecture du Drive suivi', () => {
  it('suit toutes les pages, les sous-dossiers, ignore le S1 et ne boucle pas sur un raccourci vers un parent', () => {
    const { deps, appels } = faux((u) => {
      if (u.pathname.endsWith('/files/RACINE')) return { body: { name: 'Biocell', mimeType: DOSSIER } };
      const p = parent(u);
      if (p === 'RACINE' && !u.searchParams.get('pageToken')) return { body: { nextPageToken: 'p2', files: [
        { id: 'a', name: 'a.pdf', mimeType: 'application/pdf' },
        { id: 'S', name: 'S2', mimeType: DOSSIER },
        { id: 'S1', name: 'S1', mimeType: DOSSIER },
      ] } };
      if (p === 'RACINE') return { body: { files: [{ id: 'b', name: 'b.pdf', mimeType: 'application/pdf', size: '12' }] } };
      if (p === 'S') return { body: { files: [
        { id: 'c', name: 'c.pdf', mimeType: 'application/pdf' },
        { id: 'r', name: 'Retour', mimeType: 'application/vnd.google-apps.shortcut', shortcutDetails: { targetId: 'RACINE', targetMimeType: DOSSIER } },
      ] } };
      throw new Error('dossier inattendu ' + p);
    });
    return listerFichiers([{ id: 'RACINE' }], deps).then((r) => {
      expect(r.fichiers.map((f) => f.nom).sort()).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
      expect(r.fichiers.find((f) => f.nom === 'c.pdf')!.chemin).toBe('S2');
      expect(r.fichiers.find((f) => f.nom === 'b.pdf')!.taille).toBe(12);
      expect(r.noms.RACINE).toBe('Biocell');
      expect(appels.some((u) => u.searchParams.get('supportsAllDrives') === 'true')).toBe(true);
      expect(appels.filter((u) => u.searchParams.get('q')?.includes("'RACINE' in parents")).length).toBe(2); // 2 pages, pas de boucle
    });
  });

  it('refuse un lien qui n\'est pas un dossier', async () => {
    const { deps } = faux(() => ({ body: { name: 'x.pdf', mimeType: 'application/pdf' } }));
    await expect(listerFichiers([{ id: 'F' }], deps)).rejects.toMatchObject({ classe: 'definitive' });
  });

  it('une erreur passagère est retentée avec attente croissante, puis réussit', async () => {
    let n = 0;
    const { deps, attentes } = faux((u) => {
      if (u.pathname.endsWith('/files/R')) return { body: { name: 'R', mimeType: DOSSIER } };
      return ++n < 3 ? { status: n === 1 ? 429 : 503 } : { body: { files: [{ id: 'a', name: 'a.pdf', mimeType: 'application/pdf' }] } };
    });
    const r = await listerFichiers([{ id: 'R' }], deps);
    expect(r.fichiers).toHaveLength(1);
    expect(attentes).toEqual([1000, 2000]);
  });

  it('réseau coupé ou 5xx persistant : erreur, jamais une liste vide', async () => {
    const { deps } = faux(() => ({ reseau: true }));
    await expect(listerFichiers([{ id: 'R' }], deps)).rejects.toMatchObject({ classe: 'passagere' });
    const b = faux((u) => (u.pathname.endsWith('/files/R') ? { body: { name: 'R', mimeType: DOSSIER } } : { status: 500 }));
    await expect(listerFichiers([{ id: 'R' }], b.deps)).rejects.toBeInstanceOf(ErreurGoogle);
  });

  it('401 : erreur de session tout de suite, sans nouvel essai', async () => {
    const { deps, appels } = faux(() => ({ status: 401 }));
    await expect(listerFichiers([{ id: 'R' }], deps)).rejects.toMatchObject({ classe: 'session' });
    expect(appels).toHaveLength(1);
  });

  it('sans jeton utilisable, aucun appel n\'est fait', async () => {
    const { deps, appels } = faux(() => ({ body: {} }));
    await expect(listerFichiers([{ id: 'R' }], { ...deps, jeton: () => null })).rejects.toMatchObject({ classe: 'session' });
    expect(appels).toHaveLength(0);
  });

  it('lit l\'adresse e-mail et l\'identifiant du compte', async () => {
    const { deps, appels } = faux(() => ({ body: { user: { emailAddress: 'a@gmail.com', permissionId: '42' } } }));
    expect(await lireCompte(deps)).toEqual({ email: 'a@gmail.com', permissionId: '42' });
    expect(appels[0]!.pathname).toBe('/drive/v3/about');
  });

  it('un raccourci vers un fichier est enregistré avec l\'identifiant du fichier visé, une seule fois', async () => {
    const { deps } = faux((u) => {
      if (u.pathname.endsWith('/files/R')) return { body: { name: 'R', mimeType: DOSSIER } };
      return { body: { files: [
        { id: 'raccourci', name: 'Lien vers cours.pdf', mimeType: 'application/vnd.google-apps.shortcut', shortcutDetails: { targetId: 'vrai', targetMimeType: 'application/pdf' } },
        { id: 'vrai', name: 'cours.pdf', mimeType: 'application/pdf' },
      ] } };
    });
    const r = await listerFichiers([{ id: 'R' }], deps);
    expect(r.fichiers.map((f) => f.id)).toEqual(['vrai']);
  });

  it('raccourci dont le fichier visé a été supprimé ou n\'est plus partagé : ce raccourci seul est ignoré, le reste du Drive est lu', async () => {
    for (const statut of [404, 403]) {
      const { deps } = faux((u) => {
        if (u.pathname.endsWith('/files/R')) return { body: { name: 'R', mimeType: DOSSIER } };
        if (u.pathname.endsWith('/files/perdu')) return { status: statut, body: { error: { code: statut, errors: [{ reason: statut === 404 ? 'notFound' : 'insufficientFilePermissions' }] } } };
        return { body: { files: [
          { id: 'raccourci', name: 'Lien cassé.pdf', mimeType: 'application/vnd.google-apps.shortcut', shortcutDetails: { targetId: 'perdu', targetMimeType: 'application/pdf' } },
          { id: 'vrai', name: 'cours.pdf', mimeType: 'application/pdf' },
        ] } };
      });
      const r = await listerFichiers([{ id: 'R' }], deps);
      expect(r.fichiers.map((f) => f.id)).toEqual(['vrai']);
    }
  });

  // Audit complémentaire, n° 3 : un dossier inaccessible ne bloque plus tous les autres.
  const RACCOURCI = 'application/vnd.google-apps.shortcut';
  const refus = (statut: number): Rep => ({ status: statut, body: { error: { code: statut, errors: [{ reason: statut === 404 ? 'notFound' : 'insufficientFilePermissions' }] } } });
  const avecRaccourci = (cible: (q: boolean) => Rep) => faux((u) => {
    if (u.pathname.endsWith('/files/R')) return { body: { name: 'Mes cours', mimeType: DOSSIER } };
    if (u.pathname.endsWith('/files/T')) return cible(false);
    if (parent(u) === 'T') return cible(true);
    if (parent(u) === 'S') return { body: { files: [{ id: 'raccourci', name: 'Lien fictif', mimeType: RACCOURCI, shortcutDetails: { targetId: 'T', targetMimeType: DOSSIER } }] } };
    return { body: { files: [{ id: 'S', name: 'S2', mimeType: DOSSIER }, { id: 'vrai', name: 'cours.pdf', mimeType: 'application/pdf' }] } };
  });
  for (const [quoi, cible] of [
    ['supprimé', () => refus(404)],
    ['plus partagé', () => refus(403)],
    ['à la corbeille (il paraît vide)', (q: boolean) => (q ? { body: { files: [] } } : { body: { id: 'T', name: 'T', mimeType: DOSSIER, trashed: true } })],
  ] as const) it(`raccourci vers un dossier ${quoi} : laissé de côté et nommé, le reste du Drive est lu`, async () => {
    const r = await listerFichiers([{ id: 'R' }], avecRaccourci(cible).deps);
    expect(r.fichiers.map((f) => f.id)).toEqual(['vrai']);
    expect(r.illisibles).toEqual([{ racine: 'R', chemin: 'S2 / Lien fictif', nom: 'Mes cours / S2 / Lien fictif' }]);
  });
  it('raccourci vers un dossier vraiment vide : rien à signaler', async () => {
    const r = await listerFichiers([{ id: 'R' }], avecRaccourci((q) => (q ? { body: { files: [] } } : { body: { id: 'T', name: 'T', mimeType: DOSSIER, trashed: false } })).deps);
    expect(r.illisibles).toEqual([]);
  });
  it('panne de réseau dans le dossier visé : toujours une erreur, jamais un dossier laissé de côté', async () => {
    for (const statut of [0, 500, 429]) await expect(listerFichiers([{ id: 'R' }], avecRaccourci(() => (statut ? { status: statut } : { reseau: true })).deps)).rejects.toMatchObject({ classe: 'passagere' });
    await expect(listerFichiers([{ id: 'R' }], avecRaccourci(() => ({ status: 401 })).deps)).rejects.toMatchObject({ classe: 'session' });
  });
  for (const [quoi, reponse] of [['supprimé', refus(404)], ['à la corbeille', { body: { name: 'Perdu', mimeType: DOSSIER, trashed: true } }]] as const) it(`dossier suivi ${quoi} : laissé de côté, les autres dossiers suivis sont lus`, async () => {
    const { deps } = faux((u) => (u.pathname.endsWith('/files/PERDU') ? reponse : u.pathname.endsWith('/files/R') ? { body: { name: 'R', mimeType: DOSSIER } }
      : { body: { files: [{ id: 'vrai', name: 'cours.pdf', mimeType: 'application/pdf' }] } }));
    const r = await listerFichiers([{ id: 'PERDU', nom: 'Dossier fictif / S2' }, { id: 'R', nom: null }], deps);
    expect(r.fichiers.map((f) => f.id)).toEqual(['vrai']);
    expect(r.noms).toEqual({ R: 'R' });
    expect(r.illisibles).toEqual([{ racine: 'PERDU', chemin: '', nom: 'Dossier fictif / S2' }]);
  });

  it('dossier suivi nommé « S2 » : son nom complet comprend ses dossiers parents ; un parent illisible arrête la remontée', async () => {
    const { deps } = faux((u) => {
      if (u.pathname.endsWith('/files/R')) return { body: { name: 'S2', mimeType: DOSSIER, parents: ['P1'] } };
      if (u.pathname.endsWith('/files/P1')) return { body: { name: 'Cappec 25-26', mimeType: DOSSIER, parents: ['P2'] } };
      if (u.pathname.endsWith('/files/P2')) return { body: { name: 'PREPA 2025-2026', mimeType: DOSSIER, parents: ['P3'] } };
      if (u.pathname.endsWith('/files/P3')) return { status: 404, body: { error: { code: 404, errors: [{ reason: 'notFound' }] } } };
      return { body: { files: [] } };
    });
    const r = await listerFichiers([{ id: 'R' }], deps);
    expect(r.noms.R).toBe('PREPA 2025-2026 / Cappec 25-26 / S2');
  });
});
