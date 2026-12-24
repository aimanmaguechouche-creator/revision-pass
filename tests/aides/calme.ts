import type { Page } from '@playwright/test';

// Attend que la page n'échange plus rien pendant une seconde (envoi, copies de sécurité, liste du Drive) avant de la recharger :
// WebKit note comme une erreur toute requête coupée par un rechargement.
export async function calme(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let k = 0; k < 20; k++) {
      performance.clearResourceTimings();
      await new Promise((ok) => setTimeout(ok, 1_000));
      if (!performance.getEntriesByType('resource').length) return;
    }
  });
}
