// L'accueil (étape 15). Calculs purs : le grand bloc, et quand l'app rouvre sur l'accueil. Rien n'est enregistré ici.

// Un travail du jour : un J, un renfort, des cartes à revoir, les 15 min d'anatomie, le J éclair. Jamais un J prévu ni « Relire le CM d'anatomie ».
export interface Travail { debut: number | null; fin: number | null; commence: boolean }
export type Quand = 'reprendre' | 'maintenant' | 'prochain';
export type GrandBloc<T> = { etat: 'travail'; travail: T; quand: Quand } | { etat: 'fait' | 'rien' | 'repos' | 'vacances' };

const parHeure = (a: Travail, b: Travail): number => (a.debut ?? Infinity) - (b.debut ?? Infinity);
// `travaux` : ce qui reste à faire aujourd'hui. Un travail commencé d'abord, puis celui de maintenant, puis le prochain.
export function grandBloc<T extends Travail>(s: { travaux: readonly T[]; minute: number; repos: boolean; vacances: boolean; faits: number }): GrandBloc<T> {
  const tries = [...s.travaux].sort(parHeure), de = (travail: T, quand: Quand): GrandBloc<T> => ({ etat: 'travail', travail, quand });
  const commence = tries.find((t) => t.commence);
  if (commence) return de(commence, 'reprendre');
  if (s.repos) return { etat: 'repos' };
  if (s.vacances) return { etat: 'vacances' };
  const maintenant = tries.find((t) => t.debut !== null && t.debut <= s.minute && (t.fin === null || s.minute < t.fin));
  if (maintenant) return de(maintenant, 'maintenant');
  const prochain = tries.find((t) => t.debut !== null && t.debut > s.minute);
  if (prochain) return de(prochain, 'prochain');
  if (tries[0]) return de(tries[0], 'maintenant'); // son heure est passée, ou il n'en a pas : à faire
  return { etat: s.faits ? 'fait' : 'rien' };
}

export const ABSENCE_MS = 10 * 60_000;
// Je reviens : l'accueil si je n'ai pas vu le site depuis 10 minutes, sauf s'il faut garder la page (`garder`).
export const revenirALAccueil = (depart: number | null, maintenant: number, garder: boolean): boolean => depart !== null && !garder && maintenant - depart >= ABSENCE_MS;
// La page reste : une séance ouverte (cartes, J, QCM) ou une fiche ouverte dans le lecteur.
export const pageGardee = (ancre: string): boolean =>
  /^#\/(planning\/(j|eclair|cartes|anatomie)(\/|$)|flashcards\/(eclair$|[^/]+\/seance|[^/]+\/\d+\/seance)|qcm\/seance\/)/.test(ancre) || /^#\/cours\/[^/]+(\/\d+(\/20\d\d-20\d\d)?)?\/lire\//.test(ancre);
// Les jours qui restent avant le concours (0 le jour même).
export const joursAvant = (auj: number, concours: number): number => concours - auj;
// Le doigt sur l'agenda du jour : 1, le jour suivant ; -1, le jour d'avant ; 0, rien (un appui, ou un geste pas nettement horizontal).
export const GLISSER_PX = 60;
export const sensGlisser = (dx: number, dy: number): -1 | 0 | 1 => (Math.abs(dx) < GLISSER_PX || Math.abs(dx) < 2 * Math.abs(dy) ? 0 : dx < 0 ? 1 : -1);
