// Outils des tests des écrans refaits (livraison 2 du style).
import type { Page } from '@playwright/test';

// Les chapitres de la liste d'une matière, comme avant : « numéro. titre » (le numéro est dans le carré, le titre à côté).
export const titresDesChapitres = (page: Page, liste = '[data-chapitres]'): Promise<string[]> =>
  page.locator(`${liste} li`).evaluateAll((l) => l.map((li) => `${li.querySelector('.numero-chap')?.textContent ?? ''}. ${li.querySelector('.chapitre-titre')?.textContent ?? ''}`));
