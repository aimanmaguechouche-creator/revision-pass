import type { Page } from '@playwright/test';

// Pour un test qui avance l'horloge de plusieurs heures ou jours puis rouvre l'app sur la même page : sans cela, le site revient sur l'accueil après
// 10 minutes (étape 15, point 12), comme il le doit. Ce retour-là a ses propres tests, dans e2e/accueil.spec.ts.
export const sansRetourAccueil = (page: Page): Promise<void> => page.evaluate(() => localStorage.removeItem('preview.pass.depart'));
