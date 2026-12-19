import { defineConfig, devices } from '@playwright/test';

// Safari (WebKit) émulant l'iPad en paysage, 1210 × 834 points (section 1).
// E2E_BROWSER=chromium : repli quand le navigateur WebKit ne peut pas s'installer (session cloud sans accès réseau).
// Dans GitHub Actions, WebKit est toujours utilisé.
const moteur = process.env.E2E_BROWSER === 'chromium' ? 'chromium' : 'webkit';
const appareil = { ...devices['iPad Pro 11 landscape'], viewport: { width: 1210, height: 834 } };
const utilise = moteur === 'chromium' ? { ...appareil, defaultBrowserType: 'chromium' as const } : appareil;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: 0,
  use: { ...utilise, baseURL: 'http://localhost:4173', trace: 'off' },
  projects: [{ name: moteur }],
  webServer: [
    {
      command: 'npx vite build && npx vite preview --port 4173 --strictPort --bypass-lock',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 120_000,
      env: { PASS_MODE: 'stable', PASS_BUILD: 'e2e-stable' },
    },
    {
      command: 'npx vite build --outDir dist-preview && npx vite preview --outDir dist-preview --port 4174 --strictPort --bypass-lock',
      url: 'http://localhost:4174',
      reuseExistingServer: false,
      timeout: 120_000,
      env: { PASS_MODE: 'preview', PASS_BUILD: 'e2e-preview' },
    },
  ],
});
