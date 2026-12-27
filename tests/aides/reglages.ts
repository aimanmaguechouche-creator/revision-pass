// Réglages dans les tests : ouvrir et fermer les petites fenêtres comme je le fais, par leur case, et deux gestes qui reviennent partout.
import { expect, type Page } from '@playwright/test';

export async function fermerReglage(page: Page): Promise<void> {
  const croix = page.locator('.fen:visible [data-fermer-fenetre]');
  if (await croix.count()) await croix.click();
  await expect(page.locator('.fen:visible')).toHaveCount(0);
}
export async function ouvrirReglage(page: Page, id: string): Promise<void> {
  const f = page.locator(`.fen[data-fenetre="${id}"]`);
  await expect(page.locator(`[data-ouvre="${id}"]`).first()).toBeAttached();
  if (await f.isVisible()) return;
  await fermerReglage(page);
  await page.locator(`[data-ouvre="${id}"]:visible`).first().click();
  await expect(f).toBeVisible();
}
export async function mettreClient(page: Page, client: string): Promise<void> {
  await ouvrirReglage(page, 'connexion-avancee');
  await page.getByLabel('Identifiant client Google').fill(client);
  await page.getByLabel('Identifiant client Google').blur();
  await fermerReglage(page);
}
export async function mettreCle(page: Page, cle: string): Promise<void> {
  await ouvrirReglage(page, 'cle-gemini');
  await page.getByLabel('Clé Gemini', { exact: true }).fill(cle);
  await page.getByRole('button', { name: 'Enregistrer la clé' }).click();
}
export async function suivreDossier(page: Page, lien: string): Promise<void> {
  await ouvrirReglage(page, 'ajouter-dossier');
  await page.getByLabel('Lien du dossier à suivre').fill(lien);
  await page.getByRole('button', { name: 'Suivre ce dossier' }).click();
}
export async function neplusSuivre(page: Page, rang = 0): Promise<void> {
  await fermerReglage(page);
  await page.locator('[data-dossier]').nth(rang).click();
  await page.getByRole('button', { name: 'Ne plus suivre', exact: true }).click();
  await page.getByRole('button', { name: 'Ne plus suivre ce dossier' }).click();
}
// Une case d'une liste ouvre son détail dans la même fenêtre : je pars toujours du haut de la liste.
export async function debutListe(page: Page, id: string): Promise<void> {
  await ouvrirReglage(page, id);
  const retour = page.locator(`.fen[data-fenetre="${id}"] [data-retour-fenetre]`);
  while (await retour.count()) await retour.click();
}
export async function ouvrirDetail(page: Page, id: string, cible: string): Promise<void> {
  await debutListe(page, id);
  await page.locator(`.fen[data-fenetre="${id}"] ${cible}`).first().click();
  await expect(page.locator(`.fen[data-fenetre="${id}"] [data-retour-fenetre]`)).toBeVisible();
}
// « Fiches rangées » : les chapitres d'une matière, puis (avec son numéro) le détail d'une fiche.
export async function fichesDe(page: Page, matiere: string, numero?: number): Promise<void> {
  await ouvrirDetail(page, 'fiches-rangees', `[data-fiches-matiere="${matiere}"]`);
  if (numero !== undefined) await page.locator(`.fen[data-fenetre="fiches-rangees"] button[data-chapitre="${matiere}:${numero}"]`).click();
}
