import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Construit les deux versions (stable et test) et vérifie leur isolation (section 2.1).
const racine = mkdtempSync(join(tmpdir(), 'pass-build-'));
const construire = (mode: string) => {
  const sortie = join(racine, mode);
  execFileSync('npx', ['vite', 'build', '--outDir', sortie, '--emptyOutDir'], {
    env: { ...process.env, PASS_MODE: mode, PASS_BUILD: `essai-${mode}`, GITHUB_REPOSITORY: 'compte/revision-pass' },
    stdio: 'ignore',
  });
  const lire = (f: string) => readFileSync(join(sortie, f), 'utf8');
  return { lire, manifeste: JSON.parse(lire('manifest.webmanifest')), version: JSON.parse(lire('version.json')), sw: lire('sw.js'), html: lire('index.html') };
};
let stable: ReturnType<typeof construire>;
let test: ReturnType<typeof construire>;

describe('versions stable et de test', () => {
  beforeAll(() => {
    stable = construire('stable');
    test = construire('preview');
  }, 120_000);
  afterAll(() => rmSync(racine, { recursive: true, force: true }));

  it('ont un manifeste propre : id, start_url, scope explicites et nom distinct', () => {
    expect(stable.manifeste).toMatchObject({ id: '/revision-pass/', start_url: './', scope: './', name: 'Révision PASS', display: 'standalone' });
    expect(test.manifeste).toMatchObject({ id: '/revision-pass/preview/', start_url: './', scope: './', name: 'Révision PASS (TEST)' });
    expect(stable.manifeste.id).not.toBe(test.manifeste.id);
    expect(stable.manifeste.icons[0].src).not.toBe(test.manifeste.icons[0].src);
  });
  it('ont des caches distincts, et chaque service worker ne supprime que les siens', () => {
    expect(stable.sw).toContain("const CACHE = 'pass-stable-essai-stable'");
    expect(test.sw).toContain("const CACHE = 'pass-preview-essai-preview'");
    expect(stable.sw).toContain("const PREFIXE_CACHE = 'pass-stable-'");
    expect(test.sw).toContain("const PREFIXE_CACHE = 'pass-preview-'");
  });
  it('le service worker stable ignore tout ce qui vient de /preview/, avant toute autre règle', () => {
    expect(stable.sw).toContain("const MODE = 'stable'");
    const gestionnaire = stable.sw.slice(stable.sw.indexOf("addEventListener('fetch'"));
    const lignes = gestionnaire.split('\n').map((l) => l.trim());
    const ignore = lignes.findIndex((l) => l.includes("MODE === 'stable'") && l.includes("'preview/'") && l.endsWith('return;'));
    const premiereRegle = lignes.findIndex((l) => l.startsWith('if (requete.method'));
    expect(ignore).toBeGreaterThan(0);
    expect(ignore).toBeLessThan(premiereRegle);
  });
  it('mettent d\'abord en cache le minimum, puis le reste, et jamais version.json ni sw.js', () => {
    const essentiel = JSON.parse(/const ESSENTIEL = (.*);/.exec(stable.sw)![1]!) as string[];
    const reste = JSON.parse(/const RESTE = (.*);/.exec(stable.sw)![1]!) as string[];
    expect(essentiel).toEqual(expect.arrayContaining(['./', './index.html', './manifest.webmanifest']));
    expect(essentiel.some((f) => f.endsWith('.js'))).toBe(true);
    expect(essentiel.some((f) => f.endsWith('.woff2'))).toBe(true);
    expect(reste.some((f) => f.includes('icones/'))).toBe(true);
    expect([...essentiel, ...reste].some((f) => f.includes('version.json') || f.endsWith('sw.js'))).toBe(false);
    // pdf.js (environ 210 fichiers) : téléchargé seulement à l'ouverture du premier PDF, jamais d'office. Une mise à jour ne garde que ce qui a
    // déjà servi (`LECTEUR`, vérifié dans tests/serviceWorker.test.ts).
    expect([...essentiel, ...reste].filter((f) => f.startsWith('./pdfjs/') || /\/assets\/pdf[.-]/.test(f))).toEqual([]);
    const lecteur = JSON.parse(/const LECTEUR = (.*);/.exec(stable.sw)![1]!) as string[];
    expect(lecteur).toEqual([expect.stringMatching(/^\.\/assets\/pdf-.+\.js$/), expect.stringMatching(/^\.\/assets\/pdf\.worker.+\.mjs$/)]);
    // Pas d'activation automatique : seule la touche du bandeau (message « ACTIVER ») active la nouvelle version. Seule
    // exception (21/12/2026) : la version active ne s'ouvre plus du tout (bandeau impossible à toucher) ; comportement
    // vérifié dans tests/serviceWorker.test.ts.
    const installation = stable.sw.slice(stable.sw.indexOf("addEventListener('install'"), stable.sw.indexOf("addEventListener('message'"));
    expect(installation.split('skipWaiting()').length - 1).toBe(1);
    expect(installation).toContain('if (await versionActiveCassee()) await self.skipWaiting();');
    expect(stable.sw).toContain("event.data === 'ACTIVER'");
  });
  it('publient un version.json avec l\'empreinte de la construction', () => {
    expect(stable.version).toMatchObject({ build: 'essai-stable', mode: 'stable' });
    expect(test.version).toMatchObject({ build: 'essai-preview', mode: 'preview' });
  });
  it('n\'utilisent que des chemins relatifs', () => {
    for (const v of [stable, test]) {
      expect(v.html).not.toMatch(/(?:src|href)="\/[^/]/);
      expect(v.html).toContain('href="./manifest.webmanifest"');
    }
    expect(test.html).toContain('<title>Révision PASS (TEST)</title>');
    expect(stable.html).toContain('<title>Révision PASS</title>');
  });
});
