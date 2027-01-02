// Méthode des J (étape 12, docs/etape-12-preparation-v3.md, point 3) : dates, J en retard ou raté, renfort, score, contenu, liste du jour.
// Calculs purs. Une ligne du tableau = un CM. Seul ce qui a eu lieu est enregistré (magasin « jours ») ; dates, retards, tailles et ordre se recalculent
// toujours, donc changer la date du CM ou les vacances ne laisse jamais une ancienne date derrière.
import { matiere, type IdMatiere } from './matieres';
import { jourDe, HEURE_DEBUT_JOUR, vacancesLe, type Plage } from './revision';

// ---- ce qui est enregistré ---------------------------------------------------------------------------------------------------------
export const RANGS = [0, 1, 3, 7, 14, 30] as const;
export type Rang = (typeof RANGS)[number];
export type Longueur = 'courte' | 'moyenne' | 'longue';
export type Difficulte = 'facile' | 'moyen' | 'difficile';
export interface PagesLigne { fichier: string; md5: string | null; ed: string; de: number; a: number } // positions dans le PDF, comme partout dans le site
// page : ses pages sont proposées, ses cartes attendent ma réponse ou le soir ; soir : pareil, cartes demandées ; chapitre : je dois le choisir.
export type Confirmation = 'page' | 'soir' | 'chapitre';
export interface Ligne {
  id: string;
  m: IdMatiere;
  c: number | null; // numéro du chapitre dans la base (domain/versions.ts, domain/memeCours.ts) ; null : titre seul, pas de fiche dans le site
  titre: string;
  j0: number; // jour du CM
  pages: PagesLigne[];
  ed: string | null; // version de la fiche au moment de l'ajout
  dif: Difficulte;
  long: Longueur;
  attente: boolean; // pas encore de pages : proposées quand la fiche arrive
  cree: number;
  prevu?: true; // CM importé, pas encore ajouté (domain/prevus.ts) : calculé, jamais enregistré
  conf?: Confirmation; // ajouté tout seul à la fin du CM : ce que je n'ai pas encore dit (facultatif)
  fin?: number; // heure de fin du CM, en minutes depuis minuit : son J0 n'est jamais placé avant (étape 13, facultatif)
  dep?: number | number[]; // anatomie seulement : le jour d'où partent ses J (fiche rattachée, ou « Faire quand même ») ; absent : de `j0` ; une liste : en attente, avec les numéros des chapitres que j'ai refusés
}
export type Ressenti = 0 | 33 | 67 | 100;
export const RESSENTIS: { valeur: Ressenti; nom: string }[] = [{ valeur: 0, nom: 'Pas du tout' }, { valeur: 33, nom: 'Partiellement' }, { valeur: 67, nom: 'Maîtrisé' }, { valeur: 100, nom: 'Tout à fait' }];
export type Contenu = 'court' | 'normal' | 'complet';
export type Photo = [maitrisees: number, affichees: number];
// Un J (`<ligne>:<rang>`) ou le renfort laissé par ce J (`<ligne>:R<rang>`) : l'identifiant interdit tout doublon, même sur deux appareils.
export interface JourJ {
  id: string;
  ligne: string;
  r: Rang;
  etat: 'fait' | 'regroupe' | 'prevu' | 'absorbe';
  avec?: Rang; // le J qui l'a regroupé, ou absorbé
  d: number; // jour où c'est arrivé (renfort prévu : jour de la séance qui l'a créé)
  s?: Ressenti | null;
  f?: Photo | null; // les cartes de la ligne ce jour-là : un score passé ne change plus quand les cartes changent
  n?: number | null; // note de QCM ou d'annales
  ct?: Contenu; // fixé au départ du J ; d'un renfort : complet (le plus long), normal ou court
  prev?: number; // durée du cahier, en minutes
  ms?: number; // temps réel, mesuré dans le site puis corrigé par moi ; absent : fait hors du site
  t?: number; // tours
  q?: boolean; // avec questions ou non : les temps mesurés ne se mélangent pas
  sr?: true; // « Déjà relu » : la relecture n'est pas dans `ms`, qui ne sert donc pas à la prévision ; retiré si je corrige le temps
}
export const idJ = (ligne: string, r: Rang): string => `${ligne}:${r}`;
export const idRenfort = (ligne: string, r: Rang): string => `${ligne}:R${r}`;
export const estRenfort = (j: Pick<JourJ, 'id' | 'ligne' | 'r'>): boolean => j.id === idRenfort(j.ligne, j.r);

// ---- jours ---------------------------------------------------------------------------------------------------------------------------
// Les jours de vacances ne comptent jamais. Ce n'est pas la règle des cartes (`ajouterJours`), qui compte ceux de la période où elles ont été révisées.
export const DERNIER_TOUR = jourDe('2027-04-19')!; // période de révision finale : plus de J (étape 18)
export function ajouterJoursJ(depuis: number, n: number, v: Plage[]): number {
  let jour = depuis;
  for (let reste = n; reste > 0;) if (!vacancesLe(++jour, v)) reste--;
  return jour;
}
export function joursSansVacances(depuis: number, jusqua: number, v: Plage[]): number {
  let n = 0;
  for (let j = depuis + 1; j <= jusqua; j++) if (!vacancesLe(j, v)) n++;
  return n;
}
// ---- le J0 d'anatomie attend la fiche (décision du 01/01/2027) ----------------------------------------------------------------------------
// La fiche de l'année arrive 3 à 12 jours après le CM. Sans elle : aucun J. Ses J partent du jour où elle est rattachée ; `j0` reste la date du CM, affichée.
export const estAnatomie = (m: IdMatiere): boolean => !!matiere(m)?.anatomie;
export const departJ = (l: Pick<Ligne, 'j0' | 'dep'>): number => typeof l.dep === 'number' ? Math.max(l.j0, l.dep) : l.j0;
export const refusees = (l: Pick<Ligne, 'dep'>): number[] => (Array.isArray(l.dep) ? l.dep : []);
// Un J déjà fait : le cours a commencé, il garde ses J. Ligne d'avant cette règle, sans pages et sans J fait : elle attend aussi.
export const attendFiche = (l: Pick<Ligne, 'm' | 'pages' | 'dep'>, jours: readonly JourJ[] = []): boolean => estAnatomie(l.m) && !l.pages.length && typeof l.dep !== 'number' && !jours.some((j) => j.etat === 'fait');
export const QUAND_MEME = 14; // jours après le CM, sans fiche : « Faire quand même »
export const peutQuandMeme = (l: Ligne, jours: readonly JourJ[], auj: number): boolean => attendFiche(l, jours) && auj >= l.j0 + QUAND_MEME;
// Le jour de départ d'une ligne qui s'écrit : posé quand elle reçoit ses pages, retiré si elle les perd. Un J fait : plus rien ne bouge. Les autres matières ne l'ont jamais.
export function avecDepart(l: Ligne, avant: Ligne | null, jours: readonly JourJ[], auj: number): Ligne {
  const { dep, ...sans } = l;
  if (!estAnatomie(l.m)) return dep === undefined ? l : sans;
  if (jours.some((j) => j.etat === 'fait')) return l;
  const avait = !!avant && estAnatomie(avant.m) && avant.pages.length > 0;
  if (l.pages.length) return avait ? l : { ...sans, dep: auj };
  return avait ? sans : l;
}

export const dateJ = (l: Pick<Ligne, 'j0' | 'dep'>, r: Rang, v: Plage[]): number => ajouterJoursJ(departJ(l), r, v);
export const jourSemaine = (jour: number): number => (((jour + 3) % 7) + 7) % 7; // 0 = lundi … 6 = dimanche
// Minutes écoulées depuis minuit, dans le jour de révision : 0 h 30 = 24 h 30 de la veille.
const heure = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
export function minuteDuJour(ms: number): number {
  const p = Object.fromEntries(heure.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return p.hour! * 60 + p.minute! + (p.hour! < HEURE_DEBUT_JOUR ? 24 * 60 : 0);
}

// ---- score, contenu, durées --------------------------------------------------------------------------------------------------------------
// Toujours arrondi : c'est le score affiché, et c'est lui qui est comparé aux seuils. null : aucun critère.
export function scoreDe(x: { f?: Photo | null; s?: Ressenti | null; n?: number | null; colle?: number }): number | null {
  const f = x.f && x.f[1] > 0 ? (100 * x.f[0]) / x.f[1] : null;
  const avecNote = typeof x.n === 'number';
  const criteres = ([[f, avecNote ? 40 : 60], [avecNote ? x.n! : null, 40], [x.s ?? null, avecNote ? 20 : 40]] as [number | null, number][]).filter((c): c is [number, number] => c[0] !== null);
  if (!criteres.length) return null;
  const total = criteres.reduce((t, [v, p]) => t + v * p, 0) / criteres.reduce((t, [, p]) => t + p, 0);
  return Math.round(Math.max(0, total - Math.min(20, 5 * (x.colle ?? 0))) + 1e-9);
}
const faits = (jours: JourJ[]): JourJ[] => jours.filter((j) => j.etat === 'fait').sort((a, b) => a.r - b.r || Number(estRenfort(a)) - Number(estRenfort(b)));
// Dernier score d'une ligne : la dernière photo de ses cartes (J ou renfort), et le dernier ressenti (un renfort ne le redemande pas).
export function scoreLigne(jours: JourJ[]): number | null {
  const l = faits(jours);
  const j = l.filter((x) => !estRenfort(x));
  return scoreDe({ f: l.filter((x) => x.f).at(-1)?.f, s: j.filter((x) => typeof x.s === 'number').at(-1)?.s, n: j.filter((x) => typeof x.n === 'number').at(-1)?.n });
}
export type Taille = 10 | 20 | 30; // les trois sortes de renfort, sous leur durée de départ ; leur vraie durée se règle
// Réglages de la méthode des J. `renfort.long` : score sous lequel il est long ; `renfort.bref` : à partir duquel il est court.
export interface ReglesJ { durees: Record<Rang, number>; j0Anatomie: number; contenu: { complet: number; court: number }; renfort: { long: number; bref: number; durees: Record<Taille, number> } }
export const reglesJParDefaut = (): ReglesJ => ({ durees: { 0: 90, 1: 30, 3: 45, 7: 60, 14: 60, 30: 75 }, j0Anatomie: 120, contenu: { complet: 60, court: 80 }, renfort: { long: 60, bref: 80, durees: { 10: 10, 20: 20, 30: 30 } } });
const DEPART = reglesJParDefaut();
export const DUREE_MAX = 300;
// Une valeur illisible, ou deux seuils à l'envers : ceux de départ.
export function lireReglesJ(brut: unknown): ReglesJ {
  const d = reglesJParDefaut();
  const x = (brut && typeof brut === 'object' ? brut : {}) as { durees?: Record<string, unknown>; j0Anatomie?: unknown; contenu?: Record<string, unknown>; renfort?: { long?: unknown; bref?: unknown; durees?: Record<string, unknown> } };
  const duree = (v: unknown, defaut: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= DUREE_MAX ? v : defaut);
  const seuils = (bas: unknown, haut: unknown): bas is number => [bas, haut].every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 101) && (bas as number) < (haut as number); // 0 : jamais sous le premier ; 101 : jamais au-dessus du second
  for (const r of RANGS) d.durees[r] = duree(x.durees?.[r], d.durees[r]);
  d.j0Anatomie = duree(x.j0Anatomie, d.j0Anatomie);
  if (seuils(x.contenu?.complet, x.contenu?.court)) d.contenu = { complet: x.contenu!.complet as number, court: x.contenu!.court as number };
  if (seuils(x.renfort?.long, x.renfort?.bref)) Object.assign(d.renfort, { long: x.renfort!.long, bref: x.renfort!.bref });
  for (const t of TAILLES) d.renfort.durees[t] = duree(x.renfort?.durees?.[t], d.renfort.durees[t]);
  return d;
}
export const TAILLES: readonly Taille[] = [10, 20, 30];
export const contenuPour = (r: Rang, score: number | null, x: ReglesJ = DEPART): Contenu => (r <= 1 || score === null ? 'normal' : score < x.contenu.complet ? 'complet' : score >= x.contenu.court ? 'court' : 'normal');
export const tailleRenfort = (score: number | null, x: ReglesJ = DEPART): Taille => (score === null ? 20 : score < x.renfort.long ? 30 : score >= x.renfort.bref ? 10 : 20);
export const CONTENU_RENFORT: Record<Taille, Contenu> = { 10: 'court', 20: 'normal', 30: 'complet' };
// Durée du CM, sous son nom enregistré : courte = 1 h, moyenne = 2 h, longue = plus de 2 h. En anatomie, un CM de 1 h garde 0,8 (décision du 24/12/2026).
const LONGUEURS: Record<Longueur, number> = { courte: 0.6, moyenne: 1, longue: 1.25 };
const COURTE_ANATOMIE = 0.8;
const CONTENUS: Record<Contenu, number> = { court: 0.75, normal: 1, complet: 1.25 };
export const SECONDES_PAR_CARTE = 10; // au départ (cahier, 10.5)
// `cartes4` : cartes de niveau 4 d'un J court. Elles sont toutes revues, leur temps s'ajoute donc.
export function dureeJ(l: Pick<Ligne, 'm' | 'long'>, r: Rang, contenu: Contenu, cartes4 = 0, x: ReglesJ = DEPART): number {
  const anatomie = !!matiere(l.m)?.anatomie;
  if (r === 0 && anatomie) return x.j0Anatomie;
  return Math.round(x.durees[r] * (anatomie && l.long === 'courte' ? COURTE_ANATOMIE : LONGUEURS[l.long]) * CONTENUS[contenu]) + (contenu === 'court' ? Math.round((cartes4 * SECONDES_PAR_CARTE) / 60) : 0);
}

// ---- renfort : date ------------------------------------------------------------------------------------------------------------------------
// Premier samedi ou dimanche, 2 jours plus tard au moins et avant le J suivant de la ligne ; sinon 2 jours plus tard ; sinon pas de renfort.
export function dateRenfort(seance: number, suivant: number | null, v: Plage[]): number | null {
  const limite = Math.min(suivant ?? Infinity, DERNIER_TOUR);
  for (let j = seance + 2; j < limite; j++) if (jourSemaine(j) >= 5 && !vacancesLe(j, v)) return j;
  const j = ajouterJoursJ(seance, 2, v);
  return j < limite ? j : null;
}

// ---- état d'une ligne, un jour donné ------------------------------------------------------------------------------------------------------------
export type EtatCase = 'fait' | 'regroupe' | 'a-faire' | 'rate' | 'a-venir' | 'attend-j0' | 'attend-fiche' | 'dernier-tour'; // attend-fiche : anatomie sans fiche, aucune date
export interface Case { r: Rang; date: number; etat: EtatCase; jour: JourJ | null }
export interface SeanceJ { r: Rang; regroupes: Rang[]; date: number; premier: number; retard: number } // `premier` : date du premier J pas fait
export interface RenfortJ { r: Rang; date: number; taille: Taille; duree: number; retard: number }
export interface EtatLigne {
  cases: Case[];
  seance: SeanceJ | null; // ce qui peut se faire ce jour-là : une seule séance par ligne, celle du J le plus avancé
  renfort: RenfortJ | null; // prévu, pas encore fait ni absorbé (sa date peut être à venir)
  suivant: { r: Rang; date: number } | null; // la prochaine séance à venir
  score: number | null;
}
const parRang = (jours: JourJ[], renfort: boolean): Map<Rang, JourJ> => new Map(jours.filter((j) => estRenfort(j) === renfort).map((j) => [j.r, j]));
// Le J le plus avancé qui est fait ; null : même pas le J0.
export const dernierFait = (jours: JourJ[]): JourJ | null => faits(jours).filter((j) => !estRenfort(j)).at(-1) ?? null;
// `avance` : le J qui tombe dans ce nombre de jours (1 ou 2) peut se faire aujourd'hui, parce que le plan l'a avancé (domain/equilibre.ts, domain/repos.ts) ;
// jamais au choix. Sa date ne change pas.
export function etatLigne(l: Ligne, jours: JourJ[], auj: number, v: Plage[], x: ReglesJ = DEPART, avance = 0): EtatLigne {
  if (attendFiche(l, jours)) return { cases: RANGS.map((r) => ({ r, date: dateJ(l, r, v), etat: 'attend-fiche', jour: null })), seance: null, renfort: null, suivant: null, score: null };
  const j = parRang(jours, false);
  const dates = new Map(RANGS.map((r) => [r, dateJ(l, r, v)]));
  const date = (r: Rang): number => dates.get(r)!;
  const der = dernierFait(jours);
  const j0 = j.get(0);
  const j0Fait = j0?.etat === 'fait' ? j0 : null;
  const passe = (r: Rang): boolean => (der !== null && r <= der.r) || j.has(r); // un J d'avant le dernier fait est toujours derrière moi, même sans trace
  const finie = (r: Rang): boolean => (r === 0 ? l.j0 : date(r)) >= DERNIER_TOUR || (r > 0 && auj >= DERNIER_TOUR);
  // Après un J0 fait en retard, le J suivant vient au plus tôt le lendemain.
  const des = (r: Rang): number => Math.max(date(r), j0Fait ? j0Fait.d + 1 : -Infinity);
  const montree = (r: Rang): number => (r > 0 && j0Fait && j0Fait.d >= date(r) ? Math.max(date(r), ajouterJoursJ(j0Fait.d, 1, v)) : date(r));
  const reste = RANGS.filter((r) => !passe(r) && !finie(r));
  const prets = !j0Fait && !passe(0) ? reste.filter((r) => r === 0 && departJ(l) <= auj) : reste.filter((r) => des(r) <= auj + avance);
  const r = prets.at(-1);
  const seance: SeanceJ | null = r === undefined ? null : { r, regroupes: prets.slice(0, -1), date: date(r), premier: date(prets[0]!), retard: joursSansVacances(date(prets[0]!), auj, v) };
  const venir = passe(0) ? reste.filter((x) => !prets.includes(x)) : departJ(l) > auj ? reste.slice(0, 1) : [];
  const prochaine = venir.length ? Math.min(...venir.map(montree)) : null;
  const cases = RANGS.map((x): Case => {
    const jour = j.get(x) ?? null;
    const etat: EtatCase = jour?.etat === 'fait' ? 'fait' : passe(x) ? 'regroupe' : finie(x) ? 'dernier-tour' : x === r ? 'a-faire' : prets.includes(x) ? 'rate' : !passe(0) && x > 0 ? 'attend-j0' : 'a-venir';
    return { r: x, date: montree(x), etat, jour };
  });
  return { cases, seance, renfort: renfortDe(l, jours, der, seance, auj, v, x), suivant: prochaine === null ? null : { r: venir.filter((x) => montree(x) <= prochaine).at(-1)!, date: prochaine }, score: scoreLigne(jours) };
}
// Un seul renfort par ligne : celui laissé par le dernier J fait. Pas fait, il disparaît dans le J suivant dès que celui-ci arrive.
function renfortDe(l: Ligne, jours: JourJ[], der: JourJ | null, seance: SeanceJ | null, auj: number, v: Plage[], x: ReglesJ): RenfortJ | null {
  if (!der || auj >= DERNIER_TOUR || (seance && seance.r > der.r)) return null;
  if (parRang(jours, true).get(der.r)?.etat !== 'prevu') return null;
  const date = dateRenfort(der.d, suivantDe(l, der.r, v), v);
  const taille = tailleRenfort(scoreLigne(jours), x);
  return date === null ? null : { r: der.r, date, taille, duree: x.renfort.durees[taille], retard: joursSansVacances(date, auj, v) };
}
const suivantDe = (l: Ligne, r: Rang, v: Plage[]): number | null => { const n = RANGS.find((x) => x > r); const d = n === undefined ? null : dateJ(l, n, v); return d !== null && d < DERNIER_TOUR ? d : null; };

// ---- ce qui s'écrit ----------------------------------------------------------------------------------------------------------------------------------
// Fait dans le site : `ct` et `prev` fixés au départ du J, `ms` et `t` mesurés. Fait ailleurs : le contenu du moment, et aucun temps.
export interface Mesure { ct?: Contenu; prev?: number; ms?: number; t?: number; q?: boolean; sr?: true; n?: number }
export interface Resultat extends Mesure { s: Ressenti | null; f: Photo | null; cartes4?: number }
const mesure = ({ ms, t, q, sr, n }: Mesure): Mesure => ({ ...(ms === undefined ? {} : { ms }), ...(t === undefined ? {} : { t }), ...(q === undefined ? {} : { q }), ...(sr ? { sr } : {}), ...(n === undefined ? {} : { n }) });
// Le J du jour de cette ligne est fait : lui, les J ratés qu'il regroupe, le renfort qu'il absorbe et celui qu'il laisse. Tout s'écrit en un seul bloc.
export function finirJ(l: Ligne, jours: JourJ[], auj: number, v: Plage[], x: Resultat, regles: ReglesJ = DEPART, avance = 0): JourJ[] | null {
  const { seance, score } = etatLigne(l, jours, auj, v, regles, avance);
  if (!seance) return null;
  const { r, regroupes } = seance;
  const ct = x.ct ?? contenuPour(r, score, regles);
  const fait: JourJ = { id: idJ(l.id, r), ligne: l.id, r, etat: 'fait', d: auj, s: x.s, f: x.f, ct, prev: x.prev ?? dureeJ(l, r, ct, x.cartes4, regles), ...mesure(x) };
  const ecrits: JourJ[] = [fait, ...regroupes.map((y): JourJ => ({ id: idJ(l.id, y), ligne: l.id, r: y, etat: 'regroupe', avec: r, d: auj }))];
  for (const y of jours) if (estRenfort(y) && y.etat === 'prevu') ecrits.push({ ...y, etat: 'absorbe', avec: r });
  if (regroupes.length && dateRenfort(auj, suivantDe(l, r, v), v) !== null) ecrits.push({ id: idRenfort(l.id, r), ligne: l.id, r, etat: 'prevu', d: auj });
  return ecrits;
}
export function finirRenfort(l: Ligne, jours: JourJ[], auj: number, v: Plage[], x: { f: Photo | null } & Mesure, regles: ReglesJ = DEPART): JourJ[] | null {
  const n = etatLigne(l, jours, auj, v, regles).renfort;
  return !n || n.date > auj ? null : [{ id: idRenfort(l.id, n.r), ligne: l.id, r: n.r, etat: 'fait', d: auj, f: x.f, ct: x.ct ?? CONTENU_RENFORT[n.taille], prev: x.prev ?? n.duree, ...mesure(x) }];
}
// Annule le dernier travail de la ligne (son renfort, sinon son J le plus avancé) : tout redevient exactement comme avant lui.
export function annulerDernier(jours: JourJ[]): { supprimer: string[]; poser: JourJ[] } | null {
  const der = dernierFait(jours);
  if (!der) return null;
  const renfort = parRang(jours, true).get(der.r);
  const prevu = (y: JourJ): JourJ => ({ id: y.id, ligne: y.ligne, r: y.r, etat: 'prevu', d: jours.find((x) => x.id === idJ(y.ligne, y.r))?.d ?? y.d });
  if (renfort?.etat === 'fait') return { supprimer: [], poser: [prevu(renfort)] };
  const lies = jours.filter((y) => y.avec === der.r);
  return { supprimer: [der.id, ...lies.filter((y) => y.etat === 'regroupe').map((y) => y.id), ...(renfort ? [renfort.id] : [])], poser: lies.filter((y) => y.etat === 'absorbe').map(prevu) };
}
// Cours déjà passés : pour chaque J passé, mon ressenti (fait) ou null (pas fait). Exactement ce que j'aurais écrit en le disant chaque jour à sa date.
export type Reponses = Partial<Record<Rang, Ressenti | null>>;
export function reponsesPassees(l: Ligne, x: Reponses, auj: number, v: Plage[], photo: (jour: number) => Photo | null, regles: ReglesJ = DEPART): JourJ[] {
  const jours = new Map<string, JourJ>();
  l = attendFiche(l) ? { ...l, dep: l.j0 } : l; // déjà fait sans la fiche : à la date que je dis
  for (const r of RANGS) {
    const jour = dateJ(l, r, v);
    const s = x[r];
    if (jour >= auj || s === null || s === undefined || etatLigne(l, [...jours.values()], jour, v).seance?.r !== r) continue; // J0 pas fait : les suivants n'ont pas pu l'être
    for (const y of finirJ(l, [...jours.values()], jour, v, { s, f: photo(jour) }, regles) ?? []) jours.set(y.id, y);
  }
  return [...jours.values()];
}
export const passes = (l: Pick<Ligne, 'j0' | 'dep'>, auj: number, v: Plage[]): Rang[] => RANGS.filter((r) => dateJ(l, r, v) < Math.min(auj, DERNIER_TOUR));

// ---- horaires de révision de l'étape 12 : lus une dernière fois pour être convertis en plages (domain/plages.ts), jamais effacés -------------------------------------------------------------------------------------------------------------------------------
export interface Horaire { debut: number; fin: number } // minutes depuis minuit
export interface PeriodeHoraires { des: string; jours: Horaire[] } // 7 jours, du lundi au dimanche ; chaque période vaut jusqu'à la suivante
const h = (debut: number, fin: number): Horaire => ({ debut: debut * 60, fin: fin * 60 });
const periode = (des: string, fin: number): PeriodeHoraires => ({ des, jours: [...Array.from({ length: 5 }, () => h(13, fin)), h(9, 16.5), h(9, 13.25)] });
export const horairesParDefaut = (): PeriodeHoraires[] => [periode('2026-12-14', 21), periode('2027-02-01', 20.75)];
export const horaireValable = (x: Partial<Horaire> | null | undefined): x is Horaire => !!x && [x.debut, x.fin].every((n) => Number.isInteger(n)) && x.debut! >= HEURE_DEBUT_JOUR * 60 && x.debut! <= x.fin! && x.fin! <= (24 + HEURE_DEBUT_JOUR) * 60;
export function lireHoraires(brut: unknown): PeriodeHoraires[] {
  const l = (Array.isArray(brut) ? (brut as (Partial<PeriodeHoraires> | null)[]) : []).filter((p): p is PeriodeHoraires => !!p && typeof p.des === 'string' && jourDe(p.des) !== null && Array.isArray(p.jours) && p.jours.length === 7 && p.jours.every(horaireValable));
  return l.length ? l.map((p) => ({ ...p, jours: p.jours.map((x) => ({ ...x })) })).sort((a, b) => a.des.localeCompare(b.des)) : horairesParDefaut();
}

// ---- la liste du jour (point 3.5) ---------------------------------------------------------------------------------------------------------------------------
// Groupes : 1 J0 ; 2 J1 ; 3 retards de plus de 10 jours ; 4 J du jour et renforts de 30 min du jour ; 5 autres retards ; 6 renforts de 20 et 10 min.
export type Groupe = 1 | 2 | 3 | 4 | 5 | 6;
export interface Entree {
  id: string; // identifiant du J ou du renfort
  ligne: Ligne;
  renfort: boolean;
  r: Rang; // renfort : le J qui l'a laissé
  regroupes: Rang[];
  date: number;
  retard: number;
  groupe: Groupe;
  score: number | null;
  contenu: Contenu;
  duree: number; // mon temps réel quand il est connu, sinon la durée de départ
  depart: number; // durée du cahier
  reel: boolean;
  commence: boolean; // séance ouverte : son contenu est fixé, et elle passe avant tout
  ouvert: Ouvert | null;
  soir: boolean; // J0 d'anatomie du jour : le soir lui est réservé
  dispo: number; // jamais placé avant cette minute du jour : la fin de son CM
  deplace?: true; // ce n'est pas un retard : c'est le site qui l'a mis à ce jour-là, faute de place à sa date (domain/repartition.ts)
  avance?: true; // J de demain, ou d'un jour de repos qui suit, avancé par le plan : `date` est dans 1 ou 2 jours
}
export interface Ouvert { debut: number | null; actif: number } // séance ouverte : la minute où elle a commencé aujourd'hui (null : un autre jour), et les minutes déjà faites
export interface OptionsListe {
  auj: number;
  vacances: Plage[];
  cartes4?: (l: Ligne) => number;
  regles?: ReglesJ;
  duree?: (l: Ligne, r: Rang, contenu: Contenu) => number; // durée d'un J avant mes temps réels ; absent : la durée réglée
  prevoir?: (l: Ligne, renfort: boolean, r: Rang, depart: number) => number | null; // mon temps réel (domain/faireJ.ts) ; null : pas encore assez de mesures
  commence?: (id: string) => { ct: Contenu; prev: number; ouvert?: Ouvert } | null; // J ou renfort commencé, par son identifiant
  avance?: (l: Ligne) => number; // son J qui tombe dans ce nombre de jours est avancé à aujourd'hui ; 0 : non
}
// Qui passe avant qui ; un J1 qui n'a pas pu être fait hier passe juste après les J0. Ce qui rentre dans la journée, c'est le plan qui le dit (domain/placement.ts).
export interface ListeDuJour {
  ordre: Entree[];
  vacances: boolean; // pendant les vacances : rien n'est obligatoire
  rattrape: number; // minutes de rattrapage déjà faites aujourd'hui
}
export const RETARD_LONG = 10;
export const CARTES_MAX = 45;
const somme = (l: { duree: number }[]): number => l.reduce((s, x) => s + x.duree, 0);
function entrees(l: Ligne, jours: JourJ[], o: OptionsListe): Entree[] {
  const { seance: s, renfort: n, score } = etatLigne(l, jours, o.auj, o.vacances, o.regles, o.avance?.(l));
  const commun = { ligne: l, score };
  const temps = (renfort: boolean, r: Rang, depart: number, prevu = true): Pick<Entree, 'duree' | 'depart' | 'reel'> => { const p = prevu ? o.prevoir?.(l, renfort, r, depart) ?? null : null; return { duree: p ?? depart, depart, reel: p !== null }; };
  if (s) {
    const ouvert = o.commence?.(idJ(l.id, s.r)) ?? null;
    const contenu = ouvert?.ct ?? contenuPour(s.r, score, o.regles);
    const groupe: Groupe = s.r === 0 ? 1 : s.r === 1 ? 2 : s.retard > RETARD_LONG ? 3 : s.date >= o.auj ? 4 : 5;
    return [{ ...commun, id: idJ(l.id, s.r), renfort: false, r: s.r, regroupes: s.regroupes, date: s.date, retard: s.retard, groupe, contenu, ...temps(false, s.r, ouvert?.prev ?? o.duree?.(l, s.r, contenu) ?? dureeJ(l, s.r, contenu, o.cartes4?.(l), o.regles)), commence: !!ouvert, ouvert: ouvert?.ouvert ?? null, soir: s.r === 0 && s.date === o.auj && !!matiere(l.m)?.anatomie, dispo: s.r === 0 && s.date === o.auj && l.j0 === o.auj ? l.fin ?? 0 : 0, ...(s.date > o.auj ? { avance: true as const } : {}) }];
  }
  if (!n || n.date > o.auj) return [];
  const ouvert = o.commence?.(idRenfort(l.id, n.r)) ?? null;
  const contenu = ouvert?.ct ?? CONTENU_RENFORT[n.taille];
  const long = contenu === 'complet'; // les autres s'arrêtent au chronomètre : leur durée est connue
  return [{ ...commun, id: idRenfort(l.id, n.r), renfort: true, r: n.r, regroupes: [], date: n.date, retard: n.retard, groupe: !long ? 6 : n.date === o.auj ? 4 : 5, contenu, ...temps(true, n.r, ouvert?.prev ?? n.duree, long), commence: !!ouvert, ouvert: ouvert?.ouvert ?? null, soir: false, dispo: 0 }];
}
// Renfort long (30 min au départ) ; les tout premiers renforts notés, avant qu'on puisse régler les durées, n'ont pas de `ct`.
export const renfortLong = (x: Pick<JourJ, 'ct' | 'prev'>): boolean => (x.ct ? x.ct === 'complet' : (x.prev ?? 20) >= 30);
// Une mesure de moins d'une minute, ou de plus de 4 fois la durée du cahier (app laissée ouverte), ne vaut rien.
export const mesureValable = (x: Pick<JourJ, 'ms' | 'prev' | 'sr'>): boolean => !x.sr && typeof x.ms === 'number' && !!x.prev && x.ms >= 60_000 && x.ms <= 4 * x.prev * 60_000;
const minutesDe = (x: JourJ): number => (mesureValable(x) ? Math.round(x.ms! / 60_000) : x.prev ?? 0);
// Le rattrapage déjà fait ce jour-là : un J fait après sa date (J0 et J1 à part), un renfort court, ou un renfort de 30 min fait après la sienne.
function dejaRattrape(l: Ligne, jours: JourJ[], o: OptionsListe): number {
  return somme(jours.filter((x) => x.etat === 'fait' && x.d === o.auj && x.r + (estRenfort(x) ? 2 : 0) > 1).flatMap((x) => {
    if (estRenfort(x)) {
      const j = jours.find((y) => y.id === idJ(l.id, x.r));
      return !renfortLong(x) || (j && dateRenfort(j.d, suivantDe(l, x.r, o.vacances), o.vacances) !== o.auj) ? [{ duree: minutesDe(x) }] : [];
    }
    const premier = Math.min(...[x.r, ...jours.filter((y) => y.etat === 'regroupe' && y.avec === x.r).map((y) => y.r)].map((r) => dateJ(l, r, o.vacances)));
    return dateJ(l, x.r, o.vacances) < o.auj || joursSansVacances(premier, o.auj, o.vacances) > RETARD_LONG ? [{ duree: minutesDe(x) }] : [];
  }));
}
// L'ordre de la liste du jour, et celui d'un jour à venir.
export function comparerEntrees(a: Entree, b: Entree): number {
  const score = (x: Entree): number => (x.groupe === 1 || x.groupe === 3 ? 0 : x.score ?? 50);
  return Number(!!a.avance) - Number(!!b.avance) || a.groupe - b.groupe || (a.groupe === 2 ? Number(!!b.retard) - Number(!!a.retard) : 0) || score(a) - score(b) || b.retard - a.retard || a.date - b.date || a.ligne.cree - b.ligne.cree || a.ligne.id.localeCompare(b.ligne.id) || a.r - b.r;
}
export function listeDuJour(lignes: Ligne[], jours: JourJ[], o: OptionsListe): ListeDuJour {
  const de = new Map<string, JourJ[]>();
  for (const j of jours) de.set(j.ligne, [...(de.get(j.ligne) ?? []), j]);
  const toutes = lignes.flatMap((l) => entrees(l, de.get(l.id) ?? [], o)).sort(comparerEntrees);
  return { ordre: toutes, vacances: !!vacancesLe(o.auj, o.vacances), rattrape: lignes.reduce((s, l) => s + dejaRattrape(l, de.get(l.id) ?? [], o), 0) };
}
