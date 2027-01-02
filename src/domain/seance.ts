// Séances de flashcards (sections 9.5 et 9.7) : ce que contient chaque séance, l'ordre des cartes, la place où j'en suis, le J éclair.
// Calculs purs : les cartes, l'historique et les séances sont passés, rien n'est lu ni écrit ici.
import { cleChapitre, paquetsDe, trierCartes, type Carte, type Paquet } from './flashcards';
import { MATIERES, type IdMatiere } from './matieres';
import { rangNumero } from './versions';
import { minuteDuJour, type Contenu, type Ouvert } from './methodeJ';
import { cartesDuJ } from './faireJ';
import { joursEcoules, jourRevision, niveauDe, retour, vacancesLe, type Entree, type Maitrise, type Plage } from './revision';

export type Genre = 'chapitre' | 'matiere' | 'eclair' | 'j' | 'anatomie';
// p : une seule partie du chapitre. l et j (étape 12, genre « j ») : la ligne du tableau, et le J ou le renfort que je fais.
export interface Cible { g: Genre; m: IdMatiere; c: number | null; p: number | null; l?: string; j?: string }
// Séance d'un J : tout ce qui est fixé à son départ. `max` : minutes d'un renfort au chronomètre. `rl` : relecture de la fiche, d'abord ; `d` est l'heure
// de « Relire la fiche » (le temps court même app quittée), `ms` ce qu'elle a duré, `f` finie. `tous` : ses cartes, gardées seulement tant qu'elle est ouverte.
// `qs` (étape 7) : les questions du J, fixées à son départ, gardées tant qu'il est ouvert ; `cf` : l'heure où ses cartes ont été finies, le J attend alors ses QCM.
export interface Relecture { d: number | null; ms: number; f: boolean }
export interface DonneesJ { ct: Contenu; prev: number; max?: number; rl?: Relecture; tous?: string[]; qs?: string[]; cf?: number }
export interface Seance extends Cible, Partial<DonneesJ> {
  id: string;
  jour: number; // jour de révision pour lequel les réponses comptent
  debut: number;
  dernier: number; // heure de la dernière réponse
  file: string[]; // cartes qui restent dans ce tour, dans l'ordre ; J éclair terminé : les cartes pas vues, qui passent en tête du suivant
  revoir: string[]; // cartes notées 1 ou 2 dans ce tour : elles attendent le suivant
  faits: number; // cartes vues au moins une fois (tour 1)
  tour: number; // tour en cours, à partir de 1 ; `tour` et `vus` manquent dans une séance d'avant le 23/12/2026 : voir `moderne`
  vus: number; // réponses données dans ce tour
  niv: [number, number, number, number]; // notes du tour 1, par niveau
  ms: number; // temps actif
  fin: number | null;
  ab?: true; // J éclair commencé un autre soir et jamais terminé : la même matière revient
  vc?: true; // J éclair d'une veille de colle : il ne compte pas dans la rotation des matières
}
// Ce qu'il faut pour annuler la toute dernière réponse, toutes séances confondues : l'historique de la carte et la séance, tels qu'avant.
export interface Derniere { id: 'derniere'; seance: string; carte: string; niveau: Maitrise; h: Entree[] | null; avant: Seance }

// Les 15 min d'anatomie (étape 12) : les cartes à revoir des 3 anatomies, au chronomètre (`max`). La matière d'une séance est obligatoire : c'est toujours la première.
export const ANATOMIES: IdMatiere[] = MATIERES.filter((x) => x.anatomie).map((x) => x.id);
export const CIBLE_ANATOMIE: Cible = { g: 'anatomie', m: ANATOMIES[0]!, c: null, p: null };

export const memeCible = (a: Cible, b: Cible): boolean => a.g === b.g && (a.g === 'j' ? a.j === b.j : a.m === b.m && a.c === b.c && a.p === b.p);
export const PAUSE_MAX_MS = 2 * 3_600_000;
// Une séance commencée à 3 h et finie à 5 h compte en entier pour la veille. Reprise après une vraie pause un autre jour, ses réponses comptent
// pour ce jour-là : sinon une carte notée 1 aujourd'hui reviendrait « demain »… d'il y a trois jours.
export const jourDeSeance = (s: Seance, maintenant: number): number => (maintenant - s.dernier < PAUSE_MAX_MS ? s.jour : Math.max(s.jour, jourRevision(maintenant)));

export interface Colle { m: IdMatiere; chapitres: number[] | null } // null : tous ceux déjà vus
export interface Etat {
  cartes: Carte[];
  suivis: ReadonlyMap<string, Entree[]>; // historique vide : jamais vue, mais d'une partie déjà commencée avant d'être refaite
  seances: Seance[];
  visible: (c: Carte) => boolean; // active, et au niveau de détail affiché
  paquets?: (m: IdMatiere, c: number) => Paquet[]; // ordre des paquets du chapitre
  vacances: Plage[];
  // Étape 12 : la ligne du tableau (un CM) d'où vient la carte. « Commencé » se compte alors par ligne : le J0 d'un premier CM ne fait pas entrer dans le
  // paquet du jour les cartes du CM suivant de la même partie. Sans ligne : par partie, comme avant.
  ligneDe?: (c: Carte) => string | null;
  lignesCommencees?: ReadonlySet<string>; // J0 noté fait dans le tableau, même hors du site
  colles?: (jour: number) => Colle[]; // les colles de ce jour-là (étape 13 bis)
}

// ---- les tours, et la place dans la séance ----------------------------------------------------------------------------------------
// Tour 1 : toutes les cartes. Une carte notée 1 ou 2 attend le tour suivant, et ainsi de suite jusqu'à ce que toutes soient réussies (décision du
// 23/12/2026). Fin d'un tour : `file` est vide, `revoir` non, et rien ne bouge avant « Refaire les … cartes ».
export const ECLAIR_MS = 20 * 60_000;
// Séance arrêtée au chronomètre : J éclair, renforts de 10 et 20 min, 15 min d'anatomie.
export const chronoMs = (s: Pick<Seance, 'g' | 'max'>): number | null => (s.g === 'eclair' ? ECLAIR_MS : s.max ? s.max * 60_000 : null);
const ecoulee = (s: Seance, ms: number): boolean => ms >= (chronoMs(s) ?? Infinity);
type Lecture = Pick<Etat, 'suivis' | 'visible'>;
// Cartes qui restent vraiment dans le tour : une carte supprimée, refaite ou cachée sort de la séance ; dans le paquet d'une matière et en anatomie, une carte
// déjà revue ailleurs le même jour aussi (au tour 1 : ensuite, toutes ont été vues aujourd'hui).
export const restantes = (s: Seance, e: Lecture, parId: ReadonlyMap<string, Carte>): string[] => s.file.filter((id) => {
  const c = parId.get(id);
  return !!c && e.visible(c) && ((s.g !== 'matiere' && s.g !== 'anatomie') || s.tour > 1 || (e.suivis.get(id)?.at(-1)?.[0] ?? -Infinity) < s.jour);
});
export const aRefaire = (s: Seance, e: Pick<Etat, 'visible'>, parId: ReadonlyMap<string, Carte>): string[] => s.revoir.filter((id) => { const c = parId.get(id); return !!c && e.visible(c); });
export interface Place { tour: number; faits: number; total: number; numero: number; reussies: number; aRevoir: number } // tout, dans ce tour
export function place(s: Seance, reste: string[], revoir: string[]): Place {
  const total = s.vus + reste.length;
  return { tour: s.tour, faits: s.vus, total, numero: Math.min(total, s.vus + (reste.length ? 1 : 0)), reussies: Math.max(0, s.vus - s.revoir.length), aRevoir: revoir.length };
}
// `reste` et `revoir` : les cartes encore là (`restantes`, `aRefaire`).
export function apresReponse(s: Seance, { reste, revoir }: { reste: string[]; revoir: string[] }, niveau: Maitrise, x: { maintenant: number; jour: number; ms: number }): Seance {
  const [carte, ...suite] = reste as [string, ...string[]];
  const niv: Seance['niv'] = [...s.niv];
  if (s.tour === 1) niv[niveau - 1]!++;
  const ratee = niveau <= 2;
  const n: Seance = { ...s, jour: x.jour, dernier: x.maintenant, ms: x.ms, file: suite, revoir: ratee ? [...s.revoir, carte] : s.revoir, faits: s.faits + (s.tour === 1 ? 1 : 0), vus: s.vus + 1, niv };
  return (!suite.length && !ratee && !revoir.length) || ecoulee(s, x.ms) ? terminee(n, suite, x.maintenant) : n;
}
// « Refaire les … cartes ». `dernier` reste l'heure de la dernière réponse : c'est elle qui dit pour quel jour comptent les suivantes.
export function tourSuivant(s: Seance, revoir: string[], x: { maintenant: number; ms: number }): Seance {
  const n: Seance = { ...s, ms: x.ms };
  return ecoulee(s, x.ms) ? terminee(n, [], x.maintenant) : { ...n, file: revoir, revoir: [], tour: s.tour + 1, vus: 0 };
}
// Ligne gardée d'une séance terminée ; un J éclair garde les cartes jamais vues, pour le suivant (au-delà du tour 1, toutes l'ont été).
export function terminee({ tous: _, qs: _q, ...s }: Seance, reste: string[], fin: number): Seance { return { ...s, fin, file: s.g === 'eclair' && s.tour === 1 ? reste : [], revoir: [] }; }
// J avec des questions : la dernière carte ne le finit pas, ce sont les QCM (« Terminer »).
export const cartesFinies = (ouverte: Seance, finie: Seance, maintenant: number): Seance => ({ ...finie, fin: null, ...(ouverte.tous ? { tous: ouverte.tous } : {}), qs: ouverte.qs!, cf: maintenant });
export const attendQcm = (s: Seance): boolean => s.fin === null && s.cf !== undefined;
// Relecture de la fiche, avant les cartes.
export const aRelire = (s: Seance): boolean => s.fin === null && !!s.rl && !s.rl.f;
export const relectureCommencee = (s: Seance, maintenant: number): Seance => ({ ...s, dernier: maintenant, rl: { d: maintenant, ms: 0, f: false } });
export const relectureFinie = (s: Seance, maintenant: number): Seance => ({ ...s, dernier: maintenant, rl: { d: null, ms: s.rl!.d === null ? 0 : Math.max(0, maintenant - s.rl!.d), f: true } });
export const tempsJ = (s: Seance): number => s.ms + (s.rl?.ms ?? 0);
// Pour le placement (étape 13) : la minute du jour où la séance a commencé (null : un autre jour), et les minutes déjà faites.
export const ouverture = (s: Seance, auj: number): Ouvert => ({ debut: jourRevision(s.debut) === auj ? minuteDuJour(s.debut) : null, actif: Math.round(tempsJ(s) / 60_000) });
// Quand une séance finie a eu lieu ce jour-là : ses minutes de travail, jusqu'à sa fin. Null : pas finie, ou finie un autre jour.
export interface Heures { debut: number; fin: number }
export function heuresDe(s: Seance, jour: number): Heures | null {
  if (s.fin === null || jourRevision(s.fin) !== jour) return null;
  const fin = minuteDuJour(s.fin), debut = fin - Math.round(tempsJ(s) / 60_000);
  return { debut: jourRevision(s.debut) === jour ? Math.max(minuteDuJour(s.debut), debut) : debut, fin };
}
// Le travail que je viens de finir dans le site, séances enchaînées comprises (moins de 5 min entre deux) : la pause du J suivant en tient compte.
export function travailFini(l: Seance[], auj: number): { minutes: number; fin: number } | null {
  const faites = l.map((s) => heuresDe(s, auj)).filter((x) => x !== null).filter((x) => x.fin > x.debut).sort((a, b) => b.fin - a.fin);
  let r: { debut: number; fin: number; minutes: number } | null = null;
  for (const x of faites) {
    if (r && r.debut - x.fin >= 5) break;
    r = r ? { debut: Math.min(r.debut, x.debut), fin: r.fin, minutes: r.minutes + Math.max(0, Math.min(x.fin, r.debut) - x.debut) } : { ...x, minutes: x.fin - x.debut };
  }
  return r && { minutes: r.minutes, fin: r.fin };
}
export const entamee = (s: Seance): boolean => s.faits > 0 || s.cf !== undefined || !!s.rl && (s.rl.f || s.rl.d !== null);
// « Terminer » : toutes les cartes vues au moins une fois.
export const toutVu = (s: Seance, reste: string[]): boolean => !aRelire(s) && (s.tour > 1 || !reste.length);
// Tours où j'ai répondu au moins une fois ; 0 : séance terminée avant les tours, on ne sait pas.
export const nbTours = (s: Seance): number => (s.vus ? s.tour : Math.max(0, s.tour - 1));
// Séance écrite par la version d'avant les tours (23/12/2026) : une carte notée 1 y restait dans la file. Les réponses données restent comptées ;
// les ratées passent à la fin du tour 1, avec les « Partiellement », que la séance ne nommait pas : retrouvées dans leur historique.
export function moderne(s: Seance, e: Etat): Seance {
  if (typeof s.tour === 'number') return s;
  if (s.fin !== null) return { ...s, tour: 0, vus: 0 };
  const debut = jourRevision(s.debut);
  const partielles = s.niv[1] ? dansLOrdre(e, e.cartes.filter((c) => {
    const der = e.suivis.get(c.id)?.at(-1);
    return der?.[1] === 2 && der[0] >= debut && c.matiere === s.m && (s.c === null || c.chapitre === s.c) && (s.p === null || c.partie === s.p) && e.visible(c) && !s.file.includes(c.id);
  })) : [];
  return { ...s, file: s.file.filter((id) => !s.revoir.includes(id)), revoir: [...s.revoir, ...partielles.map((c) => c.id)], tour: 1, vus: s.faits };
}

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
  return base.map((c) => parId.get(c.id)!).sort((a, b) => rangNumero(a.chapitre) - rangNumero(b.chapitre) || vue(a) - vue(b) || (vue(a) ? 0 : a.partie - b.partie) || urgente(a) - urgente(b) || rang(a) - rang(b));
}
export const duJ = (e: Etat, cartes: Carte[], renfort: boolean, contenu: Contenu): Carte[] => cartesDuJ(dansLOrdre(e, cartes), e.suivis, renfort, contenu);
export const duChapitre = (e: Etat, m: IdMatiere, c: number, p: number | null = null): Carte[] => dansLOrdre(e, e.cartes.filter((x) => x.matiere === m && x.chapitre === c && (p === null || x.partie === p) && e.visible(x)));
// Partie commencée (décision du 23/12/2026) : une de ses cartes a déjà été révisée, ou l'a été avant d'être refaite (sa séance, ou la ligne vide
// laissée par « Refaire »). Une séance sur tout le chapitre ne dit pas jusqu'où elle est allée : elle ne compte que s'il n'a qu'une partie.
export const clePartie = (m: IdMatiere, c: number, p: number): string => `${cleChapitre(m, c)}:${p}`;
const cleLigne = (l: string): string => `ligne ${l}`;
export function partiesCommencees(e: Etat): Set<string> {
  const r = new Set<string>([...(e.lignesCommencees ?? [])].map(cleLigne));
  const parties = new Map<string, Set<number>>();
  for (const c of e.cartes) {
    const chapitre = cleChapitre(c.matiere, c.chapitre);
    parties.set(chapitre, (parties.get(chapitre) ?? new Set()).add(c.partie));
    if (e.suivis.has(c.id)) { r.add(clePartie(c.matiere, c.chapitre, c.partie)); const l = e.ligneDe?.(c); if (l) r.add(cleLigne(l)); }
  }
  for (const s of e.seances) if (s.g === 'chapitre' && s.faits) {
    const seules = [...parties.get(cleChapitre(s.m, s.c!)) ?? []];
    const p = s.p ?? (seules.length === 1 ? seules[0]! : null);
    if (p !== null) r.add(clePartie(s.m, s.c!, p));
  }
  return r;
}
export interface PaquetMatiere { dues: Carte[]; nouvelles: Carte[]; aPart: number } // aPart : jamais vues, pas dans le paquet du jour
// Cartes à revoir ce jour-là : la plus en retard d'abord, puis les étoiles, puis l'ordre du cours. Plusieurs matières : toutes mélangées.
export function cartesDues(e: Etat, l: Carte[], jour: number): Carte[] {
  const quand = new Map(l.map((c) => [c.id, retour(e.suivis.get(c.id), e.vacances)]));
  const ordre = new Map(dansLOrdre(e, l).map((c, i) => [c.id, i]));
  return l.filter((c) => { const j = quand.get(c.id); return j !== null && j! <= jour; })
    .sort((a, b) => quand.get(a.id)! - quand.get(b.id)! || b.etoiles - a.etoiles || ordre.get(a.id)! - ordre.get(b.id)!);
}
// Le jour où revient chaque carte déjà révisée.
export const retours = (e: Etat): { c: Carte; jour: number }[] => e.cartes.flatMap((c) => { const jour = e.visible(c) ? retour(e.suivis.get(c.id), e.vacances) : null; return jour === null ? [] : [{ c, jour }]; });
export const duesAnatomie = (e: Etat, jour: number): Carte[] => cartesDues(e, e.cartes.filter((c) => ANATOMIES.includes(c.matiere) && e.visible(c)), jour);
export function paquetMatiere(e: Etat, m: IdMatiere, jour: number): PaquetMatiere {
  const l = e.cartes.filter((c) => c.matiere === m && e.visible(c));
  const dues = cartesDues(e, l, jour);
  const neuves = dansLOrdre(e, l.filter((c) => jamaisVue(e, c)));
  // Pendant les vacances, une carte jamais vue attend la rentrée (section 10.5 bis) : elle reste comptée à part.
  const commencees = vacancesLe(jour, e.vacances) ? new Set<string>() : partiesCommencees(e);
  const nouvelles = neuves.filter((c) => { const l = e.ligneDe?.(c); return commencees.has(l ? cleLigne(l) : clePartie(c.matiere, c.chapitre, c.partie)); });
  return { dues, nouvelles, aPart: neuves.length - nouvelles.length };
}

// ---- J éclair (section 9.7) ---------------------------------------------------------------------------------------------------------
const ECLAIR_JOURS = 14;
const dernierEclair = (e: Etat, m?: IdMatiere): Seance | undefined => e.seances.filter((s) => s.g === 'eclair' && s.fin !== null && !s.ab && !s.vc && (!m || s.m === m)).sort((a, b) => b.debut - a.debut)[0];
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
export type EtatEclair = { etat: 'vacances' | 'vide' } | { etat: 'fait'; m: IdMatiere } | { etat: 'pret'; m: IdMatiere; cartes: Carte[]; veille?: IdMatiere[] }; // `veille` : les matières des colles de demain
// Veille de colle : les cartes déjà vues de ses chapitres, sans limite de date. Celles notées 1 et 2 d'abord, étoilées en tête, puis les mieux sues ; en dernier celles
// jamais vues d'un cours dont le J0 est fait. Les 20 minutes décident de la fin.
export function contenuVeille(e: Etat, colles: Colle[]): Carte[] {
  const niveau = (c: Carte): number => niveauDe(e.suivis.get(c.id)) ?? 9;
  const l = e.cartes.filter((c) => e.visible(c) && colles.some((x) => x.m === c.matiere && (x.chapitres === null || x.chapitres.includes(c.chapitre))) && (niveau(c) < 9 || !!e.lignesCommencees?.has(e.ligneDe?.(c) ?? '')));
  const ordre = new Map(dansLOrdre(e, l).map((c, i) => [c.id, i])), rang = (c: Carte): number => (niveau(c) <= 2 ? 0 : niveau(c));
  return l.sort((a, b) => rang(a) - rang(b) || b.etoiles - a.etoiles || ordre.get(a.id)! - ordre.get(b.id)!);
}
// Une matière par jour, dans l'ordre des matières, après celle du dernier J éclair terminé. Un soir manqué, ou commencé sans être terminé, ne
// fait donc pas perdre son tour ; une matière sans rien à revoir est sautée.
export function eclairDuJour(e: Etat, jour: number): EtatEclair {
  if (vacancesLe(jour, e.vacances)) return { etat: 'vacances' };
  const der = dernierEclair(e), veille = e.seances.find((s) => s.g === 'eclair' && s.vc && s.fin !== null && !s.ab && s.jour === jour);
  if (veille || (der && der.jour >= jour)) return { etat: 'fait', m: (veille ?? der)!.m };
  const colles = e.colles?.(jour + 1) ?? [], pourColle = colles.length ? contenuVeille(e, colles) : [];
  if (pourColle.length) return { etat: 'pret', m: pourColle[0]!.matiere, cartes: pourColle, veille: [...new Set(colles.map((c) => c.m))] };
  const depart = der ? MATIERES.findIndex((x) => x.id === der.m) + 1 : 0;
  for (let i = 0; i < MATIERES.length; i++) {
    const m = MATIERES[(depart + i) % MATIERES.length]!.id;
    const cartes = contenuEclair(e, m, jour);
    if (cartes.length) return { etat: 'pret', m, cartes };
  }
  return { etat: 'vide' };
}
