// Faire un J dans le site (étape 12, livraison 2, points 3.4, 3.7, 3.9 et 3.10) : les cartes d'un J ou d'un renfort, le temps réel appris, la couleur.
// Calculs purs. Les prévisions et les couleurs ne sont jamais enregistrées : elles se recalculent à partir des J faits.
import type { Carte } from './flashcards';
import type { IdMatiere } from './matieres';
import { estRenfort, idJ, idRenfort, joursSansVacances, mesureValable, RANGS, renfortLong, type Contenu, type JourJ, type Rang } from './methodeJ';
import { niveauDe, type Entree, type Plage } from './revision';

// « <ligne>:7 » ou « <ligne>:R7 » : le J ou le renfort que désigne un identifiant.
export function lireIdJ(id: string): { ligne: string; r: Rang; renfort: boolean } | null {
  const m = /^(.+):(R?)(\d+)$/.exec(id);
  const r = RANGS.find((x) => String(x) === m?.[3]);
  return m && r !== undefined ? { ligne: m[1]!, r, renfort: m[2] === 'R' } : null;
}
export const idDe = (ligne: string, r: Rang, renfort: boolean): string => (renfort ? idRenfort(ligne, r) : idJ(ligne, r));

// ---- ce qu'il y a à faire --------------------------------------------------------------------------------------------------------------
// `cartes` : celles de la ligne, déjà dans l'ordre d'une séance. Un J et le renfort long les voient toutes, quel que soit le contenu : seules les
// questions changent (point 3.9). Renforts au chronomètre : le plus utile d'abord
// (niveaux 1 et 2, puis jamais vues, puis le reste). Rien à y mettre (tout est su, aucune étoile) : toutes les cartes.
export function cartesDuJ(cartes: Carte[], suivis: Pick<ReadonlyMap<string, Entree[]>, 'get'>, renfort: boolean, contenu: Contenu): Carte[] {
  if (!renfort || contenu === 'complet') return cartes;
  const niveau = (c: Carte): number | null => niveauDe(suivis.get(c.id)) ?? null;
  const faibles = cartes.filter((c) => (niveau(c) ?? 4) <= 2), jamaisVues = cartes.filter((c) => niveau(c) === null);
  const reste = cartes.filter((c) => (niveau(c) ?? 0) > 2);
  const suite = contenu === 'court' ? reste.filter((c) => c.etoiles > 0).sort((a, b) => b.etoiles - a.etoiles) : reste.filter((c) => c.etoiles > 0 || c.detail === 1);
  const l = [...faibles, ...jamaisVues, ...suite];
  return l.length ? l : cartes;
}
// Relecture prévue : J0, J complet, renfort long. Sans aucune carte, c'est tout ce qu'il y a à faire.
export const relecturePrevue = (r: Rang, renfort: boolean, contenu: Contenu, cartes: number): boolean => !cartes || contenu === 'complet' || (r === 0 && !renfort);

// ---- temps réel ---------------------------------------------------------------------------------------------------------------------------
const MESURES_MIN = 3;
const MESURES_MAX = 8;
export type JourMesure = JourJ & { m: IdMatiere };
const mediane = (l: number[]): number => { const t = [...l].sort((a, b) => a - b), n = t.length >> 1; return t.length % 2 ? t[n]! : (t[n - 1]! + t[n]!) / 2; };
// La durée prévue : valeur du milieu des 8 dernières mesures (temps réel ÷ durée du cahier), pour le même rang et la même matière, sinon pour le même
// rang ; null : moins de 3 mesures. Un renfort long est un rang à part ; les autres s'arrêtent au chronomètre.
export function prevision(jours: JourMesure[], x: { m: IdMatiere; r: Rang; renfort: boolean; depart: number; q: boolean }): number | null {
  const mesures = jours.filter((j) => j.etat === 'fait' && !!j.q === x.q && estRenfort(j) === x.renfort && (x.renfort ? renfortLong(j) : j.r === x.r) && mesureValable(j))
    .sort((a, b) => a.d - b.d || a.id.localeCompare(b.id));
  for (const l of [mesures.filter((j) => j.m === x.m), mesures]) {
    if (l.length >= MESURES_MIN) return Math.max(1, Math.round(x.depart * mediane(l.slice(-MESURES_MAX).map((j) => j.ms! / 60_000 / j.prev!))));
  }
  return null;
}
// « − » et « + » : au multiple de 5 min suivant ; après 2 h, au multiple de 30 (app laissée ouverte). 22 min donne 20 ou 25. Jamais moins de 5 min.
export const TEMPS_MIN = 5;
export const TEMPS_MAX = 600;
export function corrigerMinutes(min: number, sens: 1 | -1): number {
  const pas = (sens > 0 ? min >= 120 : min > 120) ? 30 : 5;
  return Math.min(TEMPS_MAX, Math.max(TEMPS_MIN, sens > 0 ? (Math.floor(min / pas) + 1) * pas : (Math.ceil(min / pas) - 1) * pas));
}

// ---- score et couleur ------------------------------------------------------------------------------------------------------------------------
export const scoreChapitre = (scores: (number | null)[]): number | null => { const l = scores.filter((x): x is number => x !== null); return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null; };
export type Couleur = 'vert-fonce' | 'vert' | 'vert-clair' | 'orange' | 'rouge';
export const couleurDe = (n: number): Couleur => (n <= 2 ? 'vert-fonce' : n <= 5 ? 'vert' : n <= 10 ? 'vert-clair' : n <= 20 ? 'orange' : 'rouge');
export const CARTES_TRAVAIL = 10;
export interface Fraicheur { jour: number; n: number; couleur: Couleur; vacances: boolean } // n : jours depuis, sans ceux de vacances ; `vacances` : il y en a eu
// Le dernier travail sur une ligne : un J, un renfort, ou au moins 10 de ses cartes le même jour (toutes, si elle en a moins). null : jamais.
export function fraicheur(jours: JourJ[], histoires: Entree[][], auj: number, v: Plage[], autres: readonly number[] = []): Fraicheur | null { // autres : jours d'une séance de QCM libre, de 5 questions ou plus du chapitre (étape 7)
  const parJour = new Map<number, number>();
  for (const h of histoires) for (const [jour] of h) parJour.set(jour, (parJour.get(jour) ?? 0) + 1);
  const seuil = Math.min(CARTES_TRAVAIL, histoires.length);
  const travail = [...jours.filter((j) => j.etat === 'fait').map((j) => j.d), ...[...parJour].filter(([, n]) => n >= seuil).map(([jour]) => jour), ...autres].filter((jour) => jour <= auj);
  if (!travail.length) return null;
  const jour = Math.max(...travail);
  const n = joursSansVacances(jour, auj, v);
  return { jour, n, couleur: couleurDe(n), vacances: n < auj - jour };
}
export const texteFraicheur = (f: Fraicheur | null): string => (!f ? 'pas encore travaillé' : f.n === 0 ? (f.vacances ? 'travaillé juste avant ou pendant les vacances' : 'travaillé aujourd\'hui') : `il y a ${f.n} jour${f.n > 1 ? 's' : ''}${f.vacances ? ', hors vacances' : ''}`);
