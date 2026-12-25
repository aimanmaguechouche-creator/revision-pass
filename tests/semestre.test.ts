// Étape 13 : un semestre entier avec le vrai plan. Limite demandée : jamais plus de 40 jours sans revoir un cours entre son J0 et son J30.
// Si ce test échoue : ne changer ni la limite, ni les règles ; donner les chiffres à l'utilisateur (sa consigne). Emploi du temps inventé, tirages fixes.
import { it } from 'vitest';
import { verifier } from './aides/semestre';

it.each([
  ['semaine chargée, 9 cours par semaine en mars', 3, { semaine: 'chargee', mars: 9 }, { fevrier7: 31, repousses7: 4, ecart: 33, ecarts: 8 }],
  ['semaine chargée, 5 cours par semaine en mars', 1, { semaine: 'chargee', mars: 5 }, { fevrier7: 33, repousses7: 1, ecart: 33, ecarts: 8 }],
  ['semaine régulière', 2, { semaine: 'reguliere', mars: 9 }, { fevrier7: 35, repousses7: 0, ecart: 32 }],
  ['semaine régulière, 5 cours par semaine en mars', 23, { semaine: 'reguliere', mars: 5 }, { fevrier7: 31, repousses7: 0, ecart: 32, ecarts: 3 }],
] as const)('%s', (_nom, graine, o, attendu) => verifier(graine, o, attendu), 60_000);
// Équilibrage activé : les mêmes limites. `ecarts` : jours de suite (sur 56) avec plus de 2 h entre leurs fins ; à comparer avec les chiffres ci-dessus.
it.each([
  ['semaine chargée, 9 cours', 3, { semaine: 'chargee', mars: 9 }, 10],
  ['semaine chargée, 5 cours', 1, { semaine: 'chargee', mars: 5 }, 10],
  ['semaine régulière, 5 cours', 23, { semaine: 'reguliere', mars: 5 }, 3],
] as const)('équilibrage : %s', (_nom, graine, o, ecarts) => verifier(graine, { ...o, equilibre: true }, { ecarts }), 60_000);
