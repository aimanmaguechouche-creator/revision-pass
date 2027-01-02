// D'où viennent les blocs de l'onglet Agenda et de l'agenda du jour de l'accueil (étapes 14 et 15) : les mêmes pour les deux. `ensemble` : le plan,
// calculé une seule fois par dessin.
import { idDe } from '../domain/faireJ';
import type { IdMatiere } from '../domain/matieres';
import { vacancesLe } from '../domain/revision';
import type { Sources } from '../domain/semaine';
import { agenda, emploi, laJournee, revision, tableau, tutorat } from '../services/flashcards';

export function sourcesSemaine(ensemble: () => ReturnType<typeof tableau.ensemble>): Sources {
  const faits = (): ReturnType<Sources['faits']> => tableau.toutes().flatMap((ligne) => tableau.joursDe(ligne.id).filter((j) => j.etat === 'fait').map((j) => ({ ligne, j, heures: j.ms === undefined ? null : revision.heuresDuJ(j.id, j.d) })));
  const eclairM = (jour: number): IdMatiere | null => {
    if (jour > tableau.aujourdhui() + 1) return null;
    const x = revision.eclair(jour);
    // Demain, sa matière dépend de ce que je fais d'ici là, sauf la veille d'une colle (comme dans « Ma journée »).
    return jour === tableau.aujourdhui() ? ('m' in x ? x.m : null) : x.etat === 'pret' && x.veille ? x.m : null;
  };
  return {
    auj: tableau.aujourdhui(), liste: () => ensemble().liste, demain: () => ensemble().demain, aVenir: (j) => ensemble().aVenir(j), faits, eclairs: () => revision.eclairsFaits(), eclairM,
    cours: (j) => emploi.du(j), tutorat: (j) => tutorat.du(j), google: (j) => agenda.jour(j), occupes: (j) => laJournee(j).occupes,
    repos: (j) => tableau.repos(j), vacances: (j) => !!vacancesLe(j, tableau.lesVacances()), nom: (l) => tableau.nomDe(l),
    eclairPossible: () => ['pret', 'encours'].includes(revision.eclair().etat),
    cartesCommencees: () => { const x = ensemble().liste, montrees = x.places.some((p) => p.genre === 'cartes') ? x.aRevoir : []; return revision.aReprendre().flatMap(({ seance: y }) => (y.g === 'matiere' && !montrees.includes(y.m) ? [y.m] : [])); },
    jCommences: () => {
      const x = ensemble().liste, listes = new Set([...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif].map((e) => idDe(e.ligne.id, e.r, e.renfort)));
      return revision.seancesJ().flatMap(({ seance: y }) => { const ligne = tableau.ligne(y.l!); return !listes.has(y.j!) && ligne ? [{ ligne, j: y.j! }] : []; });
    },
  };
}
