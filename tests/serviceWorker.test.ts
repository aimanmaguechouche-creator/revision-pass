// Service worker (src/sw.template.js) exécuté dans un environnement simulé : serveur, cache HTTP du navigateur (GitHub Pages
// envoie « max-age=600 » : le navigateur peut resservir une ancienne page pendant 10 minutes) et Cache Storage.
// Défaut vu sur l'iPad le 21/12/2026 : après une mise à jour, l'app d'écran d'accueil restait sur un écran noir, parce que la
// nouvelle version avait mis en cache l'ANCIENNE page d'accueil (copie du navigateur), qui appelait un programme effacé.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const BASE = 'https://exemple.github.io/revision-pass/preview/';
const abs = (u: string): string => new URL(u, BASE).href;
const page = (script: string): string => `<!doctype html><html><head><script type="module" crossorigin src="./assets/${script}"></script></head><body><div id="app"></div></body></html>`;

class Monde {
  serveur = new Map<string, string>(); // ce que GitHub Pages sert maintenant
  httpCache = new Map<string, string>(); // copies gardées par le navigateur (max-age=600)
  caches = new Map<string, Map<string, string>>(); // Cache Storage
  skipWaiting = 0;
  demandes: string[] = []; // tout ce qui part vers le réseau
  coupe: ((url: string) => boolean) | null = null; // réseau coupé pour ces adresses
  surcharge: ((url: string) => boolean) | null = null; // le serveur répond 503 pour ces adresses
  muet: ((url: string) => boolean) | null = null; // aucune réponse, jamais, pour ces adresses
  publier(fichiers: Record<string, string>): void {
    this.serveur = new Map(Object.entries(fichiers).map(([u, t]) => [abs(u), t]));
  }
  // Le navigateur a chargé la page : elle est dans son cache HTTP.
  visiter(): void {
    for (const [u, t] of this.serveur) this.httpCache.set(u, t);
  }
}

// Charge le service worker d'une version donnée dans le monde simulé ; renvoie l'installation à lancer.
function serviceWorker(m: Monde, build: string, essentiel: string[], mode: 'stable' | 'preview' = 'preview', lecteur: string[] = [], reste: string[] = []): { installer: () => Promise<void>; activer: () => Promise<void> } {
  const code = readFileSync('src/sw.template.js', 'utf8')
    .replace('__CACHE__', `pass-${mode}-${build}`)
    .replace('__PREFIXE_CACHE__', `pass-${mode}-`)
    .replace('__ESSENTIEL__', JSON.stringify(essentiel))
    .replace('__RESTE__', JSON.stringify(reste))
    .replace('__LECTEUR__', JSON.stringify(lecteur))
    .replace('__MODE__', mode);
  const ecouteurs: Record<string, (e: unknown) => void> = {};
  class Req { url: string; cache: string; constructor(u: string | Req, o: { cache?: string } = {}) { this.url = abs(typeof u === 'string' ? u : u.url); this.cache = o.cache ?? (typeof u === 'string' ? 'default' : u.cache); } }
  const cle = (r: string | Req): string => (typeof r === 'string' ? abs(r) : r.url);
  const fetchSimule = async (r: string | Req): Promise<Response> => {
    const req = typeof r === 'string' ? new Req(r) : r;
    const copie = req.cache === 'reload' || req.cache === 'no-store' ? undefined : m.httpCache.get(req.url);
    if (copie === undefined) {
      m.demandes.push(req.url);
      if (m.muet?.(req.url)) return new Promise<never>(() => undefined);
      if (m.coupe?.(req.url)) throw new TypeError('réseau coupé');
      if (m.surcharge?.(req.url)) return new Response('503', { status: 503 });
    }
    const texte = copie ?? m.serveur.get(req.url);
    if (texte === undefined) return new Response('404', { status: 404 });
    if (req.cache !== 'no-store') m.httpCache.set(req.url, texte);
    return new Response(texte, { status: 200 });
  };
  const ouvrir = async (nom: string) => {
    const c = m.caches.get(nom) ?? new Map<string, string>();
    m.caches.set(nom, c);
    return {
      match: async (r: string | Req) => (c.has(cle(r)) ? new Response(c.get(cle(r))) : undefined),
      keys: async () => [...c.keys()].map((u) => new Req(u)),
      put: async (r: string | Req, rep: Response) => { c.set(cle(r), await rep.text()); },
      add: async (r: string | Req) => { const rep = await fetchSimule(r); if (!rep.ok) throw new TypeError('échec'); c.set(cle(r), await rep.text()); },
      addAll: async (rs: (string | Req)[]) => {
        const lus: [string, string][] = [];
        for (const r of rs) { const rep = await fetchSimule(r); if (!rep.ok) throw new TypeError('échec'); lus.push([cle(r), await rep.text()]); }
        for (const [u, t] of lus) c.set(u, t);
      },
    };
  };
  const self = {
    addEventListener: (type: string, f: (e: unknown) => void) => { ecouteurs[type] = f; },
    skipWaiting: () => { m.skipWaiting++; return Promise.resolve(); },
    clients: { claim: () => Promise.resolve() },
    registration: { scope: BASE },
    location: new URL(BASE + 'sw.js'),
  };
  const cachesSimule = { open: ouvrir, keys: async () => [...m.caches.keys()], delete: async (n: string) => m.caches.delete(n) };
  new Function('self', 'caches', 'fetch', 'Request', 'Response', 'URL', code)(self, cachesSimule, fetchSimule, Req, Response, URL);
  const lancer = (type: string) => async () => {
    let attente: Promise<unknown> = Promise.resolve();
    ecouteurs[type]!({ waitUntil: (p: Promise<unknown>) => { attente = p; } });
    await attente;
  };
  return { installer: lancer('install'), activer: lancer('activate') };
}

const version = (m: Monde, build: string, script: string) => {
  m.publier({ './': page(script), './index.html': page(script), [`./assets/${script}`]: `// programme ${build}` });
  return serviceWorker(m, build, ['./', './index.html', `./assets/${script}`]);
};

describe('service worker : mise à jour sans écran noir', () => {
  it('la nouvelle version met en cache SA page d\'accueil, jamais la copie de l\'ancienne gardée par le navigateur', async () => {
    const m = new Monde();
    const a = version(m, 'A', 'index-A.js');
    m.visiter();
    await a.installer();
    await a.activer();
    const b = version(m, 'B', 'index-B.js'); // publiée moins de 10 minutes plus tard : l'ancienne page est encore dans le cache HTTP
    await b.installer();
    await b.activer();
    const cache = m.caches.get('pass-preview-B')!;
    expect(cache.get(abs('./'))).toContain('index-B.js');
    expect(cache.get(abs('./index.html'))).toContain('index-B.js');
    expect(m.caches.has('pass-preview-A')).toBe(false);
  });

  it('page d\'accueil qui n\'appelle pas les fichiers de cette version : installation refusée, l\'ancienne version reste', async () => {
    const m = new Monde();
    const a = version(m, 'A', 'index-A.js');
    await a.installer();
    await a.activer();
    // Publication à moitié faite : le serveur sert encore l'ancienne page avec les nouveaux fichiers.
    m.publier({ './': page('index-A.js'), './index.html': page('index-A.js'), './assets/index-B.js': '// programme B' });
    const b = serviceWorker(m, 'B', ['./', './index.html', './assets/index-B.js']);
    await expect(b.installer()).rejects.toThrow();
    expect(m.caches.get('pass-preview-A')!.get(abs('./'))).toContain('index-A.js');
  });

  it('version active déjà cassée (sa page appelle un fichier absent de son cache) : la correction s\'active seule, sans attendre le bandeau', async () => {
    const m = new Monde();
    // État laissé sur l'iPad : cache de la version active avec l'ancienne page, qui appelle un programme effacé.
    m.caches.set('pass-preview-B', new Map([[abs('./'), page('index-A.js')], [abs('./index.html'), page('index-A.js')], [abs('./assets/index-B.js'), '// programme B']]));
    const c = version(m, 'C', 'index-C.js');
    await c.installer();
    expect(m.skipWaiting).toBe(1);
  });

  it('version active saine : la nouvelle version attend le bandeau (pas d\'activation automatique)', async () => {
    const m = new Monde();
    const a = version(m, 'A', 'index-A.js');
    await a.installer();
    await a.activer();
    const b = version(m, 'B', 'index-B.js');
    await b.installer();
    expect(m.skipWaiting).toBe(0);
  });

  // Les deux versions du site partagent le même espace du navigateur : effacer le cache de l'autre la rendrait inutilisable hors ligne.
  for (const [mode, autre] of [['preview', 'stable'], ['stable', 'preview']] as const) it(`mise à jour de la version « ${mode} » : ses anciens caches partent, ceux de la version « ${autre} » restent entiers`, async () => {
    const m = new Monde();
    const contenu = new Map([[abs('./'), page('index-Z.js')], [abs('./assets/index-Z.js'), '// programme Z']]);
    m.caches.set(`pass-${autre}-Z`, new Map(contenu));
    m.caches.set('ailleurs', new Map());
    m.caches.set(`pass-${mode}-A`, new Map([[abs('./'), page('index-A.js')], [abs('./assets/index-A.js'), '// programme A']]));
    m.publier({ './': page('index-B.js'), './index.html': page('index-B.js'), './assets/index-B.js': '// programme B' });
    const b = serviceWorker(m, 'B', ['./', './index.html', './assets/index-B.js'], mode);
    await b.installer();
    await b.activer();
    expect([...m.caches.keys()].sort()).toEqual(['ailleurs', `pass-${autre}-Z`, `pass-${mode}-B`].sort());
    expect(m.caches.get(`pass-${autre}-Z`)).toEqual(contenu);
  });
  // Autre version cassée ou en cours d'installation : cela ne regarde pas celle-ci, qui attend toujours le bandeau.
  it('autre version du site cassée : la mise à jour de celle-ci ne s\'active pas toute seule pour autant', async () => {
    const m = new Monde();
    m.caches.set('pass-stable-Z', new Map([[abs('./'), page('index-absent.js')]]));
    await version(m, 'B', 'index-B.js').installer();
    expect(m.skipWaiting).toBe(0);
  });
});

// Audit du 26/12/2026 : un seul fichier « non essentiel » sans réponse (une icône) bloquait toute la mise à jour, même après réouverture.
describe('service worker : un fichier secondaire sans réponse ne bloque pas la mise à jour', () => {
  const reste = ['./icones/a.png', './icones/b.png'];
  const publier = (m: Monde) => {
    m.publier({ './': page('index-B.js'), './index.html': page('index-B.js'), './assets/index-B.js': '// B', './icones/a.png': 'a', './icones/b.png': 'b' });
    return serviceWorker(m, 'B', ['./', './index.html', './assets/index-B.js'], 'preview', [], reste);
  };
  const installer = async (m: Monde) => {
    let fini = false;
    void publier(m).installer().then(() => { fini = true; });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    return fini;
  };
  it('on continue sans lui, et les suivants sont bien gardés', async () => {
    vi.useFakeTimers();
    try {
      const m = new Monde();
      m.muet = (u) => u.endsWith('a.png');
      expect(await installer(m)).toBe(true);
      const cache = m.caches.get('pass-preview-B')!;
      expect([cache.has(abs('./icones/a.png')), cache.get(abs('./icones/b.png'))]).toEqual([false, 'b']);
      expect(m.skipWaiting).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
  it('fichier essentiel sans réponse : la règle ne change pas, rien ne s\'installe', async () => {
    vi.useFakeTimers();
    try {
      const m = new Monde();
      m.muet = (u) => u.endsWith('index-B.js');
      expect(await installer(m)).toBe(false);
      expect(m.caches.get('pass-preview-B')!.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

// Audit complémentaire, n° 2 : après chaque mise à jour, les fiches déjà gardées dans l'iPad ne s'ouvraient plus hors connexion, parce que
// pdf.js (gardé à l'ouverture du premier PDF seulement) partait avec l'ancien cache.
describe('service worker : le lecteur de PDF survit à une mise à jour', () => {
  const L1 = ['./assets/pdf-1.js', './assets/pdf.worker.min-1.mjs'];
  const L2 = ['./assets/pdf-2.js', './assets/pdf.worker.min-2.mjs'];
  const POLICE = './pdfjs/standard_fonts/fictive.pfb';
  const est = (u: string): boolean => /pdf/.test(u.slice(BASE.length));
  const publier = (m: Monde, build: string, lecteur: string[], donnees: string[] = [POLICE]) => {
    m.publier({ './': page(`index-${build}.js`), './index.html': page(`index-${build}.js`), [`./assets/index-${build}.js`]: `// programme ${build}`,
      ...Object.fromEntries([...lecteur, ...donnees].map((f) => [f, `${f} servi par ${build}`])) });
    return serviceWorker(m, build, ['./', './index.html', `./assets/index-${build}.js`], 'preview', lecteur);
  };
  // Une fiche a été ouverte : le service worker a gardé ces fichiers-là.
  const ouvrirUneFiche = (m: Monde, build: string, fichiers: string[]): void => { for (const f of fichiers) m.caches.get(`pass-preview-${build}`)!.set(abs(f), m.serveur.get(abs(f))!); };
  const garde = (m: Monde, build: string): string[] => [...m.caches.get(`pass-preview-${build}`)!.keys()].filter(est).sort();
  const tous = (l: string[]): string[] => [...l, POLICE].map(abs).sort();
  const versionA = async (m: Monde, fiche = true) => {
    const a = publier(m, 'A', L1);
    await a.installer();
    await a.activer();
    if (fiche) ouvrirUneFiche(m, 'A', [...L1, POLICE]);
    m.demandes = [];
  };

  it('même pdf.js : recopié tel quel, sans rien télécharger', async () => {
    const m = new Monde();
    await versionA(m);
    const b = publier(m, 'B', L1);
    m.coupe = est; // même si le réseau tombe à ce moment-là
    await b.installer();
    await b.activer();
    expect(m.demandes.filter(est)).toEqual([]);
    expect([...m.caches.keys()]).toEqual(['pass-preview-B']);
    expect(garde(m, 'B')).toEqual(tous(L1));
    expect(m.caches.get('pass-preview-B')!.get(abs(POLICE))).toBe(`${POLICE} servi par A`);
  });

  it('nouveau pdf.js : les nouveaux programmes et les données déjà utilisées sont téléchargés avant la mise à jour', async () => {
    const m = new Monde();
    await versionA(m);
    const b = publier(m, 'B', L2);
    await b.installer();
    await b.activer();
    expect(garde(m, 'B')).toEqual(tous(L2));
    for (const f of [...L2, POLICE]) expect(m.caches.get('pass-preview-B')!.get(abs(f))).toBe(`${f} servi par B`);
  });

  it('réseau coupé pendant ce téléchargement : mise à jour refusée, l\'ancienne version reste entière, puis elle réussit au retour du réseau', async () => {
    const m = new Monde();
    await versionA(m);
    const avant = new Map(m.caches.get('pass-preview-A'));
    const b = publier(m, 'B', L2);
    m.coupe = (u) => u.endsWith('.mjs');
    await expect(b.installer()).rejects.toThrow('réseau coupé');
    expect(m.caches.get('pass-preview-A')).toEqual(avant);
    expect(m.skipWaiting).toBe(0);
    m.coupe = null;
    await publier(m, 'B', L2).installer();
    await b.activer();
    expect(garde(m, 'B')).toEqual(tous(L2));
  });

  for (const [quoi, preparer] of [
    ['serveur surchargé (503) sur un programme', (m: Monde) => { m.surcharge = (u) => u.endsWith('.mjs'); }],
    ['serveur surchargé (503) sur une police', (m: Monde) => { m.surcharge = (u) => u.endsWith('.pfb'); }],
    ['programme absent (publication à moitié faite)', (m: Monde) => { m.serveur.delete(abs(L2[1]!)); }],
  ] as const) it(`${quoi} : mise à jour refusée, l'ancienne version reste entière`, async () => {
    const m = new Monde();
    await versionA(m);
    const avant = new Map(m.caches.get('pass-preview-A'));
    const b = publier(m, 'B', L2);
    preparer(m);
    await expect(b.installer()).rejects.toThrow('lecteur de PDF');
    expect(m.caches.get('pass-preview-A')).toEqual(avant);
    expect(m.skipWaiting).toBe(0);
  });

  it('donnée qui n\'existe plus dans le nouveau pdf.js : sautée, la mise à jour se fait quand même', async () => {
    const m = new Monde();
    await versionA(m);
    await publier(m, 'B', L2, []).installer();
    expect(garde(m, 'B')).toEqual(L2.map(abs).sort());
  });

  it('aucun PDF jamais ouvert : rien de plus à télécharger', async () => {
    const m = new Monde();
    await versionA(m, false);
    for (const lecteur of [L1, L2]) await publier(m, 'B', lecteur).installer();
    expect(m.demandes.filter(est)).toEqual([]);
    expect(garde(m, 'B')).toEqual([]);
  });

  it('premier PDF ouvert alors que la nouvelle version attend déjà : le lecteur est gardé aussi', async () => {
    const m = new Monde();
    await versionA(m, false);
    const b = publier(m, 'B', L1);
    await b.installer();
    ouvrirUneFiche(m, 'A', [...L1, POLICE]);
    await b.activer();
    expect(garde(m, 'B')).toEqual(tous(L1));
  });

  it('version active cassée : la réparation s\'active même si le lecteur n\'a pas pu être téléchargé', async () => {
    const m = new Monde();
    await versionA(m);
    m.caches.get('pass-preview-A')!.delete(abs('./assets/index-A.js'));
    const b = publier(m, 'B', L2);
    m.coupe = est;
    await b.installer();
    expect(m.skipWaiting).toBe(1);
  });
});
