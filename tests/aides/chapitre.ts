// Gestes de la page d'un chapitre depuis la refonte du style (26/12/2026) : ce qui est rangé dans « Options », « Télécharger » ou « … ».
import { expect, type Page } from '@playwright/test';

export async function options(page: Page): Promise<void> {
  const f = page.locator('[data-fenetre="options"]');
  if (!(await f.isVisible())) await page.locator('[data-options]').click();
  await expect(f).toBeVisible();
}
export async function fermerFenetre(page: Page): Promise<void> {
  await page.locator('[data-fermer-fenetre]:visible').click();
  await expect(page.locator('.fenetre:visible')).toHaveCount(0);
}
// Un vrai appui sur un élément d'« Options », la fenêtre ouverte s'il le faut.
export async function dansOptions(page: Page, selecteur: string): Promise<void> { await options(page); await page.locator(`[data-fenetre="options"] ${selecteur}`).click(); }
// Génération terminée : « dernière génération » se lit dans « Options ».
export async function voirBilan(page: Page, o: { timeout?: number } = {}): Promise<void> {
  await expect(page.locator('[data-bilan]')).toBeAttached(o);
  await options(page);
  await expect(page.locator('[data-bilan]')).toBeVisible();
  await fermerFenetre(page);
}
