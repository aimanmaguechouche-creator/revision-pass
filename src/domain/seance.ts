// Séances de flashcards (sections 9.5 et 9.7) : ce que contient chaque séance, l'ordre des cartes, la place où j'en suis, le J éclair.
// Calculs purs : les cartes, l'historique et les séances sont passés, rien n'est lu ni écrit ici.
import { cleChapitre, paquetsDe, trierCartes, type Carte, type Paquet } from './flashcards';
import { MATIERES, type IdMatiere } from './matieres';
import { joursEcoules, jourRevision, niveauDe, retour, vacancesLe, type Entree, type Maitrise, type Plage } from './revision';

export type Genre = 'chapitre' | 'matiere' | 'eclair';
export interface Cible { g: Genre; m: IdMatiere; c: number | null; p: number | null } // p : une seule partie du chapitre
export interface Seance extends Cible {
  id: string;
  jour: number; // jour de révision pour lequel les réponses comptent
  debut: number;
  dernier: number; // heure de la dernière réponse
  file: string[]; // cartes qui restent, dans l'ordre ; J éclair terminé : les cartes pas vues, qui passent en tête du suivant
  revoir: string[]; // cartes notées 1, déjà comptées dans `faits`, qui reviennent dans cette séance
  faits: number;
  niv: [number, number, number, number]; // première réponse de chaque carte, par niveau
  ms: number; // temps actif
  fin: number | null;
  ab?: true; // J éclair commencé un autre soir et jamais terminé : la même matière revient
}
// Ce qu'il faut pour annuler la toute dernière réponse, toutes séances confondues : l'historique de la carte et la séance, tels qu'avant.
export interface Derniere { id: 'derniere'; seance: string; carte: string; niveau: Maitrise; h: Entree[] | null; avant: Seance }

export const memeCible = (a: Cible, b: Cible): boolean => a.g === b.g && a.m === b.m && a.c === b.c && a.p === b.p;
export const PAUSE_MAX_MS = 2 * 3_600_000;
// Une séance commencée à 3 h et finie à 5 h compte en entier pour la veille. Reprise après une vraie pause un autre jour, ses réponses comptent
// pour ce jour-là : sinon une carte notée 1 aujourd'hui reviendrait « demain »… d'il y a trois jours.
export const jourDeSeance = (s: Seance, maintenant: number): number => (maintenant - s.dernier < PAUSE_MAX_MS ? s.jour : Math.max(s.jour, jourRevision(maintenant)));

export interface Etat {
  cartes: Carte[];
  suivis: ReadonlyMap<string, Entree[]>; // historique vide : jamais vue, mais d'une partie déjà commencée avant d'être refaite
  seances: Seance[];
  visible: (c: Carte) => boolean; // active, et au niveau de détail affiché
  paquets?: (m: IdMatiere, c: number) => Paquet[]; // ordre des paquets du chapitre
  vacances: Plage[];
}

// ---- place dans la séance ------------------------------------------------------------------------------------------------------
const RETOUR_DANS = 3; // une carte notée 1 revient environ 3 cartes plus tard
export const ECLAIR_MS = 20 * 60_000;
// Cartes qui restent vraiment : une carte supprimée, refaite ou cachée sort de la séance ; dans le paquet d'une matière, une carte déjà revue
// ailleurs le même jour aussi.
export function restantes(s: Seance, e: Pick<Etat, 'suivis' | 'visible'>, parId: ReadonlyMap<string, Carte>): string[] {
  return s.file.filter((id) => {
    const c = parId.get(id);
    return !!c && e.visible(c) && (s.g !== 'matiere' || s.revoir.includes(id) || (e.suivis.get(id)?.at(-1)?.[0] ?? -Infinity) < s.jour);
  });
}
export interface Place { faits: number; total: number; numero: number; aRevoir: number }
export function place(s: Seance, reste: string[]): Place {
  const aRevoir = reste.filter((id) => s.revoir.includes(id)).length;
  const total = s.faits + reste.length - aRevoir;
  return { faits: s.faits, total, numero: Math.min(total, s.faits + (reste[0] && !s.revoir.includes(reste[0]) ? 1 : 0)), aRevoir };
}
export function apresReponse(s: Seance, reste: string[], niveau: Maitrise, x: { maintenant: number; jour: number; ms: number }): Seance {
  const [carte, ...suite] = reste as [string, ...string[]];
  const premiere = !s.revoir.includes(carte);
  const niv: Seance['niv'] = [...s.niv];
  if (premiere) niv[niveau - 1]!++;
  if (niveau === 1) suite.splice(RETOUR_DANS, 0, carte);
  const revoir = [...s.revoir.filter((id) => id !== carte && suite.includes(id)), ...(niveau === 1 ? [carte] : [])];
  const n: Seance = { ...s, jour: x.jour, dernier: x.maintenant, ms: x.ms, file: suite, revoir, faits: s.faits + (premiere ? 1 : 0), niv };
  return !suite.length || (s.g === 'eclair' && x.ms >= ECLAIR_MS) ? terminee(n, suite, x.maintenant) : n;
}
// Ligne gardée d'une séance terminée ; un J éclair garde les cartes jamais vues, pour le suivant.
export const terminee = (s: Seance, reste: string[], fin: number): Seance => ({ ...s, fin, file: s.g === 'eclair' ? reste.filter((id) => !s.revoir.includes(id)) : [], revoir: [] });

// ---- contenu des séances ---------------------------------------------------------------------------------------------------------
const jamaisVue = (e: Etat, c: Carte): boolean => !e.suivis.get(c.id)?.length;
// Les nouvelles d'abord, une partie après l'autre : dans chacune, les douteuses et « à vérifier » en tête, les formules avant le cours, puis
// l'ordre du cours. Une séance sur tout le chapitre arrêtée avant la partie 2 n'a donc touché à aucune de ses cartes neuves. Ensuite les déjà
// vues : toutes les formules du chapitre, puis le cours.
function dansLOrdre(e: Etat, l: Carte[]): Carte[] {
  const rang = (c: Carte): number => { const p = e.paquets?.(c.matiere, c.chapitre) ?? paquetsDe('cours'); const i = p.indexOf(c.paquet); return i < 0 ? p.length : i; };
  const vue = (c: Carte): number => (jamaisVue(e, c) ? 0 : 1);
  const urgente = (c: Carte): number => (jamaisVue(e, c) && c.signe ? 0 : 1);
  const base = trierCartes(l.map((c) => (jamaisVue(e, c) ? c : { ...c, signe: null })));
  const parId = new Map(l.map((c) => [c.id, c]));
  return base.map((c) => parId.get(c.id)!).sort((a, b) => a.chapitre - b.chapitre || vue(a) - vue(b) || (vue(a) ? 0 : a.partie - b.partie) || urgente(a) - urgente(b) || rang(a) - rang(b));
}
export const duChapitre = (e: Etat, m: IdMatiere, c: number, p: number | null = null): Carte[] => dansLOrdre(e, e.cartes.filter((x) => x.matiere === m && x.chapitre === c && (p === null || x.partie === p) && e.visible(x)));
// Partie commencée (décision du 23/12/2026) : une de ses cartes a déjà été révisée, ou l'a été avant d'être refaite (sa séance, ou la ligne vide
// laissée par « Refaire »). Une séance sur tout le chapitre ne dit pas jusqu'où elle est allée : elle ne compte que s'il n'a qu'une partie.
export const clePartie = (m: IdMatiere, c: number, p: number): string => `${cleChapitre(m, c)}:${p}`;
export function partiesCommencees(e: Etat): Set<string> {
  const r = new Set<string>();
  const parties = new Map<string, Set<number>>();
  for (const c of e.cartes) {
    const chapitre = cleChapitre(c.matiere, c.chapitre);
    parties.set(chapitre, (parties.get(chapitre) ?? new Set()).add(c.partie));
    if (e.suivis.has(c.id)) r.add(clePartie(c.matiere, c.chapitre, c.partie));
  }
  for (const s of e.seances) if (s.g === 'chapitre' && s.faits) {
    const seules = [...parties.get(cleChapitre(s.m, s.c!)) ?? []];
    const p = s.p ?? (seules.length === 1 ? seules[0]! : null);
    if (p !== null) r.add(clePartie(s.m, s.c!, p));
  }
  return r;
}
export interface PaquetMatiere { dues: Carte[]; nouvelles: Carte[]; aPart: number } // aPart : jamais vues, pas dans le paquet du jour
export function paquetMatiere(e: Etat, m: IdMatiere, jour: number): PaquetMatiere {
  const l = e.cartes.filter((c) => c.matiere === m && e.visible(c));
  const quand = new Map(l.map((c) => [c.id, retour(e.suivis.get(c.id), e.vacances)]));
  const ordre = new Map(dansLOrdre(e, l).map((c, i) => [c.id, i]));
  const dues = l.filter((c) => { const j = quand.get(c.id); return j !== null && j! <= jour; })
    .sort((a, b) => quand.get(a.id)! - quand.get(b.id)! || b.etoiles - a.etoiles || ordre.get(a.id)! - ordre.get(b.id)!);
  const neuves = dansLOrdre(e, l.filter((c) => jamaisVue(e, c)));
  // Pendant les vacances, une carte jamais vue attend la rentrée (section 10.5 bis) : elle reste comptée à part.
  const commencees = vacancesLe(jour, e.vacances) ? new Set<string>() : partiesCommencees(e);
  const nouvelles = neuves.filter((c) => commencees.has(clePartie(c.matiere, c.chapitre, c.partie)));
  return { dues, nouvelles, aPart: neuves.length - nouvelles.length };
}

// ---- J éclair (section 9.7) ---------------------------------------------------------------------------------------------------------
const ECLAIR_JOURS = 14;
const dernierEclair = (e: Etat, m?: IdMatiere): Seance | undefined => e.seances.filter((s) => s.g === 'eclair' && s.fin !== null && !s.ab && (!m || s.m === m)).sort((a, b) => b.debut - a.debut)[0];
// Cartes pas vues au dernier J éclair de la matière en tête, puis celles notées 1 ou 2 depuis (14 jours au plus), étoilées d'abord.
export function contenuEclair(e: Etat, m: IdMatiere, jour: number): Carte[] {
  const avant = dernierEclair(e, m);
  const faibles = new Map(e.cartes.filter((c) => c.matiere === m && e.visible(c) && (niveauDe(e.suivis.get(c.id)) ?? 4) <= 2).map((c) => [c.id, c]));
  const reste = (avant?.file ?? []).flatMap((id) => faibles.get(id) ?? []);
  const vues = [...faibles.values()].filter((c) => {
    const vue = e.suivis.get(c.id)!.at(-1)![0];
    return !reste.includes(c) && vue <= jour && vue >= (avant?.jour ?? -Infinity) && joursEcoules(vue, jour, e.vacances) <= ECLAIR_JOURS;
  });
  const ordre = new Map(dansLOrdre(e, vues).map((c, i) => [c.id, i]));
  return [...reste, ...vues.sort((a, b) => b.etoiles - a.etoiles || ordre.get(a.id)! - ordre.get(b.id)!)];
}
export type EtatEclair = { etat: 'vacances' | 'vide' } | { etat: 'fait'; m: IdMatiere } | { etat: 'pret'; m: IdMatiere; cartes: Carte[] };
// Une matière par jour, dans l'ordre des matières, après celle du dernier J éclair terminé. Un soir manqué, ou commencé sans être terminé, ne
// fait donc pas perdre son tour ; une matière sans rien à revoir est sautée.
export function eclairDuJour(e: Etat, jour: number): EtatEclair {
  if (vacancesLe(jour, e.vacances)) return { etat: 'vacances' };
  const der = dernierEclair(e);
  if (der && der.jour >= jour) return { etat: 'fait', m: der.m };
  const depart = der ? MATIERES.findIndex((x) => x.id === der.m) + 1 : 0;
  for (let i = 0; i < MATIERES.length; i++) {
    const m = MATIERES[(depart + i) % MATIERES.length]!.id;
    const cartes = contenuEclair(e, m, jour);
    if (cartes.length) return { etat: 'pret', m, cartes };
  }
  return { etat: 'vide' };
}
