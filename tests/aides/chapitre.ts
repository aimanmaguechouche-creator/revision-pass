// Gestes de la page d'un chapitre depuis la refonte du style (26/12/2026) : ce qui est rangé dans « Options », « Télécharger » ou « … ».
import { expect, type Page } from '@playwright/test';
import { texteAppelsBilan, type Bilan } from '../../src/domain/flashcards';
import { nomModele } from '../../src/domain/modeles';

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
// Ce que le site garde de la dernière génération (appels réussis et ratés, corbeille, progression) : plus affiché depuis le 26/12/2026, toujours enregistré.
export async function bilanGarde(page: Page): Promise<Bilan & { texte: string }> {
  const l = await page.evaluate(async () => {
    const nom = (await indexedDB.databases()).map((x) => x.name!).find((n) => n.startsWith('revision-pass'))!;
    const db = await new Promise<IDBDatabase>((ok, ko) => { const r = indexedDB.open(nom); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const g = await new Promise<{ bilans: unknown[] }[]>((ok) => { const r = db.transaction('generations').objectStore('generations').getAll(); r.onsuccess = () => ok(r.result as { bilans: unknown[] }[]); });
    db.close();
    return g.flatMap((x) => x.bilans);
  }) as Bilan[];
  const b = l.sort((x, y) => x.date - y.date).at(-1)!;
  return { ...b, texte: texteAppelsBilan(b, (id) => nomModele(id, [])) };
}
