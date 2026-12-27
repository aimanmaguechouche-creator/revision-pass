import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
// Le 27/12/2026, des styles écrits pour les Réglages (« heures », « formulaire ») ont changé « Ma journée » et ses petites fenêtres.
test('les noms de style de la frise et du formulaire des Réglages ne servent qu\'aux Réglages', () => {
  const propres = ['frise-heures', 'frise-jour', 'frise-piste', 'fiche-champs', 'usage', 'jour-cm', 'jours-cm', 'deux-dates', 'etat-texte', 'pas-valeur', 'etiquette-avis', 'bouton-choix', 'choix-trois', 'faits', 'ligne-liste', 'a-faire-texte', 'avis-texte'];
  const autres = readdirSync('src/ui').filter((f) => !/^(reglages|reglagesRevision|agenda|cours|versionCours|google|gemini|sauvegardes|diagnosticCours|briques|aide)\.ts$/.test(f));
  const pris = autres.flatMap((f) => { const s = readFileSync(`src/ui/${f}`, 'utf8'); return propres.filter((c) => new RegExp(`class: ?['\`][^'\`]*(?<![\\w-])${c}(?![\\w-])`).test(s)).map((c) => `${f} : ${c}`); });
  expect(pris).toEqual([]);
  const css = readFileSync('src/ecrans.css', 'utf8');
  for (const c of ['heures', 'jour', 'piste', 'formulaire', 'etiquette']) expect(css, c).not.toMatch(new RegExp(`(^|[},]\\s*)\\.${c}(?=[ {>:,])`, 'm'));
});
