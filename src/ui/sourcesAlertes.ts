// Ce que les alertes du pense-bête lisent (étape 15) : les services du site, rien d'écrit. Les questions posées sont celles du Planning.
import { HEURE_COMMENCE, type Cours as ACompleter, type SourcesAlertes } from '../domain/alertes';
import { vuDe } from '../domain/emploi';
import { estRenfort, minuteDuJour, type Rang } from '../domain/methodeJ';
import { vientDe } from '../domain/prevus';
import { sansAucunJour, nomJ } from '../domain/semaine';
import { sauvegarde } from '../services/donnees';
import { cmDeDemain } from './coursDemain';
import { emploi, revision, tableau, tutorat, validation } from '../services/flashcards';
import type { ListeJour } from '../services/tableau';

const QUESTIONS = { 'question-premiere': 'Première utilisation : à confirmer', proposition: 'Une sauvegarde à restaurer', conflit: 'Deux versions de tes données' } as const;

// J commencé aujourd'hui et pas fini, dans l'ordre où je les ai commencés.
export const commencesDuJour = (): { j: string; nom: string }[] => revision.seancesJ().flatMap(({ seance: s }) => {
  const l = tableau.ligne(s.l!), r = Number(s.j!.split(':').at(-1)!.replace('R', ''));
  return l && s.jour === tableau.aujourdhui() ? [{ j: s.j!, nom: `${nomJ(r, estRenfort({ id: s.j!, ligne: s.l!, r: r as Rang }))} ${tableau.nomDe(l)}` }] : [];
});

function aCompleter(): ACompleter[] {
  const aVerifier = tableau.aVerifier(), attendues = new Set(aVerifier.map((x) => x.ligne.id));
  const coursDe = (ligne: string): string => emploi.tous().find((c) => vientDe(ligne, c.id))?.id ?? `ligne:${ligne}`;
  return [
    ...tableau.aConfirmer().filter((l) => !attendues.has(l.id)).map((l) => ({ cle: coursDe(l.id), question: l.conf === 'chapitre' || !tableau.chapitreDe(l) ? 'Quel chapitre ?' : 'Jusqu\'à quelle page ?', titre: tableau.nomDe(l), jour: l.j0 })),
    ...validation.sansMatiere().map((c) => ({ cle: c.id, question: 'Quelle matière ?', titre: vuDe(c).titre || 'Cours', jour: c.jour })),
    ...aVerifier.map(({ ligne: l }) => ({ cle: coursDe(l.id), question: 'Pages à vérifier', titre: tableau.nomDe(l), jour: l.j0 })),
  ];
}

export function sourcesAlertes(liste: () => ListeJour, maintenant = Date.now()): SourcesAlertes {
  const auj = tableau.aujourdhui(), ind = sauvegarde.indicateur(), p = sauvegarde.phase, minute = minuteDuJour(maintenant);
  return {
    auj, minute, repos: tableau.repos(auj),
    sauvegarde: { bloquee: ind.etat === 'bloquee' ? ind.libelle : null, question: p === 'question-premiere' || p === 'proposition' || p === 'conflit' ? QUESTIONS[p] : null, liste: sauvegarde.alertes() },
    colles: tutorat.colles(auj + 1),
    demain: cmDeDemain().length,
    niveaux: tableau.sansRessenti().map(({ ligne: l, jour }) => ({ nom: `J${jour.r} ${tableau.nomDe(l)}`, jour: jour.d! })),
    aCompleter: aCompleter(),
    sansPlace: sansAucunJour(liste()).length,
    commences: minute >= HEURE_COMMENCE ? commencesDuJour().map((x) => x.nom) : [],
  };
}
