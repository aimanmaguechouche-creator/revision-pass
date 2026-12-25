// « Jour de repos » (étape 13, cahier 10.5) : de 1 à 7 jours de suite sans travailler, n'importe quand jusqu'au 18 avril. Ce n'est pas une période de vacances : aucune date de J
// ne change. Calculs purs : la veille, ici se choisit QUI est avancé ; c'est le même plan que d'habitude (domain/placement.ts) qui est refait à chaque essai.
import { DERNIER_TOUR } from './methodeJ';
import { SANS_CHOIX, toutPlace, type Choix, type JourneePlacee } from './equilibre';

// `candidats` : les J dont la date tombe pendant le repos et qui peuvent se faire la veille. `avant` : ceux que le plan du jour avait déjà pris, essayés
// d'abord pour qu'un J n'apparaisse pas puis disparaisse. Un J n'est pris que si tout le reste de la journée garde sa place, réserve comprise.
export function avancerAvantRepos({ candidats, avant, essayer }: { candidats: string[]; avant: Choix; essayer: (c: Choix) => JourneePlacee }): Choix {
  if (!candidats.length || !toutPlace(essayer(SANS_CHOIX))) return SANS_CHOIX;
  const tous = essayer({ avances: candidats, repousses: [] }).o.ordre.filter((e) => e.avance && !e.commence && !e.regroupes.length).map((e) => e.id); // dans l'ordre habituel
  let choix = SANS_CHOIX;
  for (const id of [...tous.filter((x) => avant.avances.includes(x)), ...tous.filter((x) => !avant.avances.includes(x))]) {
    const c = { ...choix, avances: [...choix.avances, id] };
    if (toutPlace(essayer(c))) choix = c;
  }
  return choix;
}

// ---- choisir, prolonger, raccourcir ------------------------------------------------------------------------------------------------------------------
export const REPOS_MAX = 7; // jours de suite
const jusqua = (de: number, a: number): number[] => Array.from({ length: Math.max(0, a - de + 1) }, (_, k) => de + k);
// Les jours de repos qui touchent celui-ci, lui compris ; vide s'il n'est pas en repos.
export function blocDe(jour: number, estRepos: (jour: number) => boolean): number[] {
  if (!estRepos(jour)) return [];
  let [de, a] = [jour, jour];
  while (estRepos(de - 1)) de--;
  while (estRepos(a + 1)) a++;
  return jusqua(de, a);
}
// Du premier au dernier jour, compris. `remplace` : le repos que je modifie ; sinon rien n'est retiré, et deux repos qui se touchent n'en font qu'un.
// `bloc` : le repos obtenu, voisins et jours déjà passés compris ; `oui`, `non` : les jours à écrire. Un jour passé ne change jamais.
export interface ChangementRepos { bloc: number[]; oui: number[]; non: number[]; erreur?: 'dates' | 'ordre' | 'long' }
export function changerRepos({ de, a, auj, estRepos, remplace = [] }: { de: number; a: number; auj: number; estRepos: (jour: number) => boolean; remplace?: number[] }): ChangementRepos {
  const rien = { bloc: [], oui: [], non: [] };
  if (a < de) return { ...rien, erreur: 'ordre' };
  if (de < auj || a >= DERNIER_TOUR) return { ...rien, erreur: 'dates' };
  const non = remplace.filter((d) => d >= auj && (d < de || d > a));
  const bloc = blocDe(de, (d) => (d >= de && d <= a) || (estRepos(d) && !non.includes(d)));
  return { bloc, oui: jusqua(de, a).filter((d) => !estRepos(d)), non, ...(bloc.length > REPOS_MAX ? { erreur: 'long' as const } : {}) };
}
