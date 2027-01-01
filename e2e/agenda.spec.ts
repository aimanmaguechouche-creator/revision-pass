import { expect, test } from '@playwright/test';
import { allerAgenda, avecAgenda, chargee, EVT, MARDI, erreurs } from '../tests/aides/agenda';
import { FauxAgenda } from '../tests/aides/fauxAgenda';

// Étape 14 : l'onglet Agenda. Tout est inventé ; Google Agenda est un faux.
test.use({ serviceWorkers: 'block', baseURL: 'http://localhost:4174', viewport: { width: 1180, height: 820 } });
test.afterEach(() => { expect(erreurs).toEqual([]); });

export const google = (): FauxAgenda => {
  const f = new FauxAgenda();
  f.contenu.primary = [EVT('a', '2027-01-12', '17:00', '18:00', 'Anniversaire inventé', { transparency: 'transparent' }), EVT('td', '2027-01-15', '14:00', '15:00', 'TD inventé'),
    { id: 'jour', summary: 'Journée inventée', start: { date: '2027-01-13' }, end: { date: '2027-01-14' } }];
  return f;
};

test('la semaine : 7 jours, les mêmes blocs en Liste et en Grille, captures', async ({ page }, info) => {
  await avecAgenda(page, MARDI, google(), chargee());
  await allerAgenda(page);
  await expect(page.locator('[data-jour]')).toHaveCount(7);
  await expect(page.locator('[data-titre-semaine]')).toHaveText('11 – 17 janvier');
  await expect(page.locator('[data-pied]')).toContainText('Google Agenda lu à');
  const blocs = (): Promise<string[]> => page.locator('[data-bloc]').evaluateAll((l) => l.map((x) => x.getAttribute('data-bloc')!).sort());
  const enListe = await blocs();
  await page.screenshot({ path: info.outputPath('liste.png') });
  await page.getByRole('button', { name: 'Grille' }).click();
  await expect(page.locator('[data-vue-agenda="grille"]')).toBeVisible();
  expect(await blocs()).toEqual(enListe);
  await page.screenshot({ path: info.outputPath('grille.png') });
  await page.locator('[data-bloc^="j:"]').first().click();
  await expect(page.locator('[data-fenetre="agenda-fiche"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('fiche.png') });
});
