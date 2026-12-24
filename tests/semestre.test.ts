// Étape 13 : un semestre entier avec le vrai plan. Limite demandée : jamais plus de 40 jours sans revoir un cours entre son J0 et son J30.
// Si ce test échoue : ne changer ni la limite, ni les règles ; donner les chiffres à l'utilisateur (sa consigne). Emploi du temps inventé, tirages fixes.
import { expect, it } from 'vitest';
import { semestre } from './aides/semestre';

const LIMITE = 40;
it.each([
  ['semaine chargée, 9 cours par semaine en mars', 3, { semaine: 'chargee', mars: 9 }, { fevrier7: 31, repousses7: 4, ecart: 33 }],
  ['semaine chargée, 5 cours par semaine en mars', 1, { semaine: 'chargee', mars: 5 }, { fevrier7: 33, repousses7: 1, ecart: 33 }],
  ['semaine régulière', 2, { semaine: 'reguliere', mars: 9 }, { fevrier7: 35, repousses7: 0, ecart: 32 }],
] as const)('%s', async (_nom, graine, o, attendu) => {
  const r = await semestre(graine, o);
  expect(r.ecart, `${r.duCours}`).toBeLessThanOrEqual(LIMITE);
  expect([r.chevauchements, r.fin]).toEqual([0, 0]); // jamais deux choses à la même heure ; plus rien en attente le 18 avril
  expect(r.cartesMax).toBeLessThan(60);
  expect(r).toMatchObject(attendu); // les chiffres du compte rendu : toujours identiques
}, 60_000);
