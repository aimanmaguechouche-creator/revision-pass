// Étape 13, « Jour de repos » : le même semestre entier que tests/semestre.test.ts (mêmes consignes : ne changer ni la limite, ni les règles).
import { it } from 'vitest';
import { verifier } from './aides/semestre';

// Trois week-ends de repos (janvier, février, mars) : les mêmes limites. `lundis` : séances en attente, le matin → le soir, les deux lundis qui suivent chaque
// repos (cours du jour compris). Sans repos, les mêmes lundis : 19→17 30→26 48→44 47→41 28→24 34→30 ; 19→16 30→26 49→45 47→41 4→0 4→0 ;
// 17→14 26→23 47→44 50→44 30→27 35→32 ; 16→13 24→20 46→42 47→40 3→0 4→1. `fin` : l'utilisateur demande 0 ; dans le tirage le plus chargé, il reste un
// renfort de 20 min le 18 avril au soir (aucun J) : dit dans le compte rendu du 25/12/2026, aucune règle changée.
const REPOS = ['2027-01-23', '2027-01-24', '2027-02-20', '2027-02-21', '2027-03-20', '2027-03-21'], SUIVRE = ['2027-01-25', '2027-02-01', '2027-02-22', '2027-03-01', '2027-03-22', '2027-03-29'];
it.each([
  ['semaine chargée, 9 cours', 3, { semaine: 'chargee', mars: 9 }, { ecart: 31, fin: 1, lundis: ' 29→27 31→27 57→53 52→45 43→39 40→36' }],
  ['semaine chargée, 5 cours', 1, { semaine: 'chargee', mars: 5 }, { ecart: 34, fin: 0, lundis: ' 29→26 32→28 58→54 51→44 21→17 16→11' }],
  ['semaine régulière, 9 cours', 2, { semaine: 'reguliere', mars: 9 }, { ecart: 31, fin: 0, lundis: ' 27→24 32→29 57→54 54→47 43→40 39→36' }],
  ['semaine régulière, 5 cours', 23, { semaine: 'reguliere', mars: 5 }, { ecart: 34, fin: 0, lundis: ' 26→23 28→25 55→52 54→48 24→20 12→9' }],
] as const)('trois week-ends de repos : %s', (_nom, graine, o, attendu) => verifier(graine, { ...o, repos: REPOS, suivre: SUIVRE }, attendu), 60_000);
