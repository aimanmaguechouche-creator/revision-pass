import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// Version « stable » (racine) ou « test » (/preview/) : choisie par la variable PASS_MODE au moment de la construction.
let sortie = 'dist';
const mode = process.env.PASS_MODE === 'preview' ? 'preview' : 'stable';
const depot = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'revision-pass';
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

function empreinteCode(): string {
  if (process.env.PASS_BUILD) return process.env.PASS_BUILD;
  try {
    return execSync('git rev-parse --short=10 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return String(Date.now());
  }
}
const build = empreinteCode();
const date = new Date().toISOString();

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    return statSync(chemin).isDirectory() ? fichiers(chemin) : [chemin];
  });
}

const DOSSIERS_PDFJS = ['cmaps', 'standard_fonts', 'iccs', 'wasm'];

// Fabrique ce qui dépend de la version : manifeste de l'app, numéro de version publié et service worker.
function pwa(): Plugin {
  const nomApp = mode === 'preview' ? 'Révision PASS (TEST)' : 'Révision PASS';
  return {
    name: 'pass-pwa',
    configResolved(c) {
      sortie = c.build.outDir;
    },
    transformIndexHtml: (html) =>
      html.replaceAll('__MODE__', mode).replace('<title>Révision PASS</title>', `<title>${nomApp}</title>`).replace(
        'content="Révision PASS" />',
        `content="${nomApp}" />`,
      ),
    // Données de pdf.js servies par le site lui-même (chemins relatifs) : cmaps, polices standard, profils de couleur, wasm.
    configureServer(serveur) {
      serveur.middlewares.use('/pdfjs', (req, res, suite) => {
        const chemin = join('node_modules/pdfjs-dist', decodeURIComponent((req.url ?? '').split('?')[0]!));
        if (!chemin.startsWith(join('node_modules/pdfjs-dist')) || !existsSync(chemin) || statSync(chemin).isDirectory()) return suite();
        res.end(readFileSync(chemin));
      });
    },
    closeBundle() {
      const dist = sortie;
      for (const d of DOSSIERS_PDFJS) cpSync(join('node_modules/pdfjs-dist', d), join(dist, 'pdfjs', d), { recursive: true });
      const manifeste = {
        // id, start_url et scope explicites : les deux icônes de l'écran d'accueil ne se confondent jamais.
        id: mode === 'preview' ? `/${depot}/preview/` : `/${depot}/`,
        name: nomApp,
        short_name: mode === 'preview' ? 'PASS TEST' : 'PASS',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'landscape',
        background_color: '#0b0f1c',
        theme_color: '#0b0f1c',
        icons: [
          { src: `icones/${mode}-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `icones/${mode}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      };
      writeFileSync(join(dist, 'manifest.webmanifest'), JSON.stringify(manifeste, null, 2));
      // Fichier lu par le site pour savoir si une nouvelle version est publiée (jamais mis en cache).
      writeFileSync(join(dist, 'version.json'), JSON.stringify({ build, version: pkg.version, date, mode }));

      const tous = fichiers(dist)
        .map((f) => './' + relative(dist, f).split('\\').join('/'))
        .filter((f) => !['./sw.js', './version.json'].includes(f))
        // pdf.js (code, worker et environ 210 fichiers de polices) : mis en cache à l'ouverture du premier PDF seulement, pour
        // qu'une mise à jour du site reste rapide (le service worker garde chaque fichier lu, section 2.4). Une mise à jour
        // recopie ceux que l'appareil a déjà (`LECTEUR`, src/sw.template.js).
        .filter((f) => !f.startsWith('./pdfjs/'));
      const lecteur = tous.filter((f) => /^\.\/assets\/pdf[.-]/.test(f));
      // D'abord le minimum pour ouvrir le site, puis le reste petit à petit (section 2.4).
      const essentiel = tous.filter((f) => (/\.(m?js|css|woff2)$/.test(f) && !lecteur.includes(f)) || f === './index.html' || f === './manifest.webmanifest');
      const reste = tous.filter((f) => !essentiel.includes(f) && !lecteur.includes(f));
      const sw = readFileSync('src/sw.template.js', 'utf8')
        .replace('__CACHE__', `pass-${mode}-${build}`)
        .replace('__PREFIXE_CACHE__', `pass-${mode}-`)
        .replace('__ESSENTIEL__', JSON.stringify(['./', ...essentiel]))
        .replace('__RESTE__', JSON.stringify(reste))
        .replace('__LECTEUR__', JSON.stringify(lecteur))
        .replace('__MODE__', mode);
      writeFileSync(join(dist, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  base: './', // chemins relatifs : le site marche à la racine comme sous /preview/
  define: {
    __PASS_MODE__: JSON.stringify(mode),
    __PASS_BUILD__: JSON.stringify(build),
    __PASS_VERSION__: JSON.stringify(pkg.version),
    __PASS_DATE__: JSON.stringify(date),
  },
  plugins: [pwa()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/**/*.test.ts'] },
});
