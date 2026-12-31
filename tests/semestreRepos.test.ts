// Étape 13, « Jour de repos » : le même semestre entier que tests/semestre.test.ts (mêmes consignes : ne changer ni la limite, ni les règles).
import { it } from 'vitest';
import { verifier } from './aides/semestre';

// Trois week-ends de repos (janvier, février, mars) : les mêmes limites. `lundis` : séances en attente, le matin → le soir, les deux lundis qui suivent chaque
// repos (cours du jour compris). Sans repos, les mêmes lundis : 19→17 30→26 48→44 47→41 28→24 34→30 ; 19→16 30→26 49→45 47→41 4→0 4→0 ;
// 17→14 26→23 47→44 50→44 30→27 35→32 ; 16→13 24→20 46→42 47→40 3→0 4→1. `fin` : l'utilisateur demande 0 ; dans le tirage le plus chargé, il reste un
// renfort de 20 min le 18 avril au soir (aucun J) : dit dans le compte rendu du 25/12/2026, aucune règle changée.
// Chiffres du 31/12/2026, avec la règle « jamais de J toute la journée » et le J éclair après tous les J (avec le J éclair d'abord : ecart 38 35 39 39, fin 0 0 6 0) : dits à l'utilisateur.
const REPOS = ['2027-01-23', '2027-01-24', '2027-02-20', '2027-02-21', '2027-03-20', '2027-03-21'], SUIVRE = ['2027-01-25', '2027-02-01', '2027-02-22', '2027-03-01', '2027-03-22', '2027-03-29'];
it.each([
  ['semaine chargée, 9 cours', 3, { semaine: 'chargee', mars: 9 }, { ecart: 32, fin: 0, lundis: ' 24→22 29→25 50→46 44→38 31→27 37→33' }],
  ['semaine chargée, 5 cours', 1, { semaine: 'chargee', mars: 5 }, { ecart: 37, fin: 0, lundis: ' 21→18 29→25 53→49 46→39 10→6 5→0' }],
  ['semaine régulière, 9 cours', 2, { semaine: 'reguliere', mars: 9 }, { ecart: 37, fin: 0, lundis: ' 22→19 24→21 55→52 50→43 44→41 40→37' }],
  ['semaine régulière, 5 cours', 23, { semaine: 'reguliere', mars: 5 }, { ecart: 37, fin: 0, lundis: ' 23→20 24→21 54→51 50→43 14→12 8→5' }],
] as const)('trois week-ends de repos : %s', (_nom, graine, o, attendu) => verifier(graine, { ...o, repos: REPOS, suivre: SUIVRE }, attendu), 60_000);

// Un jeudi de repos en janvier, un week-end en février, cinq jours de maladie en mars (du mercredi au dimanche) : les cours de ces jours-là ont lieu quand même.
// `repousses` : J0 faits après le jour de leur cours, dans tout le semestre (sans repos : 4, 1, 0, 0). `fin` : séances en attente le 18 avril ; avec 9 cours par
// semaine en mars, le retard de la maladie n'est pas rattrapé : dit à l'utilisateur, aucune règle changée.
// Chiffres du 31/12/2026 (avec le J éclair d'abord : ecart 37 37 40 39, fin 5 0 15 0, cartesMax 99 73 99 79).
const jours = (de: string, n: number): string[] => Array.from({ length: n }, (_, k) => new Date(Date.parse(de) + k * 86_400_000).toISOString().slice(0, 10));
const MALADE = ['2027-01-21', ...jours('2027-02-20', 2), ...jours('2027-03-17', 5)];
it.each([
  ['semaine chargée, 9 cours', 3, { semaine: 'chargee', mars: 9 }, { ecart: 33, fin: 0, repousses: 14, cartesMax: 66 }],
  ['semaine chargée, 5 cours', 1, { semaine: 'chargee', mars: 5 }, { ecart: 34, fin: 0, repousses: 5, cartesMax: 69 }],
  ['semaine régulière, 9 cours', 2, { semaine: 'reguliere', mars: 9 }, { ecart: 38, fin: 8, repousses: 10, cartesMax: 69 }],
  ['semaine régulière, 5 cours', 23, { semaine: 'reguliere', mars: 5 }, { ecart: 37, fin: 0, repousses: 4, cartesMax: 60 }],
] as const)('un jeudi, un week-end et 5 jours de maladie : %s', (_nom, graine, o, attendu) => verifier(graine, { ...o, repos: MALADE }, attendu), 60_000);
