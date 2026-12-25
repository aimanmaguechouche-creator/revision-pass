// « Jour de repos » (étape 13, cahier 10.5) : un samedi, un dimanche ou les deux sans travailler. Ce n'est pas une période de vacances : aucune date de J
// ne change. Calculs purs : la veille, ici se choisit QUI est avancé ; c'est le même plan que d'habitude (domain/placement.ts) qui est refait à chaque essai.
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
