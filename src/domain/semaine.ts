// L'onglet Agenda (étape 14) : une semaine, du lundi au dimanche, en blocs triés par heure de début. Calculs purs : rien n'est recalculé ni écrit, chaque
// bloc vient de ce que les services rendent (le plan, mes J faits, mes cours importés, le tutorat, Google Agenda, « Occupé »). Les deux présentations
// (Liste et Grille) partent de ces mêmes blocs.
import type { Passage } from './agenda';
import { aLieu, vuDe, type Cours } from './emploi';
import { matiere, type IdMatiere } from './matieres';
import { estRenfort, type Entree, type JourJ, type Ligne } from './methodeJ';
import type { Bloc } from './plages';
import { titreTutorat, type Creneau } from './tutorat';
import type { Heures } from './seance';
import type { Place } from './placement';
import type { JourAVenir, ListeJour } from '../services/tableau';

// `genre` dit ce que c'est (et quel détail ouvrir) ; `etat` dit comment le dessiner.
export type Ref =
  | { t: 'j'; e: Entree; place: Place | { debut: number; fin: number } }
  | { t: 'fait'; ligne: Ligne; j: JourJ }
  | { t: 'eclair-fait'; m: IdMatiere }
  | { t: 'place'; place: Place } // cartes à revoir, J éclair, anatomie, temps gardé
  | { t: 'j-commence'; ligne: Ligne; j: string } // J commencé hier, absent de la liste du jour
  | { t: 'cours'; cours: Cours }
  | { t: 'tutorat'; creneau: Creneau }
  | { t: 'google'; passage: Passage }
  | { t: 'occupe'; bloc: Bloc };
// rempli : un J, une séance de cartes ; contour : un cours, une colle ; libre : mes rendez-vous ; prevu : un J prévu ; fait : gris.
export type Style = 'rempli' | 'contour' | 'libre' | 'fait' | 'prevu';
export interface BlocSemaine {
  cle: string; // unique dans la semaine
  jour: number;
  debut: number | null; // minutes dans le jour de révision ; null : ligne « journée »
  fin: number | null;
  titre: string;
  m: IdMatiere | null;
  style: Style;
  retard: boolean; // contour fin, sans mot
  vers: boolean; // heure indicative : après aujourd'hui
  tutorat: boolean; // la seule étiquette
  discret: boolean; // ne bloque rien
  ref: Ref;
}
export interface Colonne { jour: number; blocs: BlocSemaine[]; journee: BlocSemaine[]; repos: boolean; vacances: boolean }
export interface Semaine { lundi: number; jours: Colonne[]; attente: Entree[] } // attente : les J sans place aucun jour, pour la pastille d'aujourd'hui

export interface Sources {
  auj: number;
  liste: () => ListeJour;
  demain: () => ListeJour;
  aVenir: (jour: number) => JourAVenir;
  faits: () => { ligne: Ligne; j: JourJ; heures: Heures | null }[]; // tous mes J faits
  eclairs: () => { jour: number; m: IdMatiere; heures: Heures | null }[]; // tous mes J éclair faits
  eclairM: (jour: number) => IdMatiere | null; // la matière du J éclair prévu, quand le site la connaît (aujourd'hui, ou demain la veille d'une colle)
  cours: (jour: number) => Cours[];
  tutorat: (jour: number) => Creneau[];
  google: (jour: number) => Passage[];
  occupes: (jour: number) => Bloc[];
  repos: (jour: number) => boolean;
  vacances: (jour: number) => boolean;
  nom: (l: Ligne) => string; // avec sa lettre A ou B
  // Aujourd'hui seulement, ce qui se lance sans avoir d'heure (comme dans « Ma journée »).
  eclairPossible: () => boolean;
  cartesCommencees: () => IdMatiere[]; // séances commencées qu'aucun bloc de cartes ne montre
  jCommences: () => { ligne: Ligne; j: string }[];
}

const vierge = { retard: false, vers: false, tutorat: false, discret: false };
export const nomJ = (r: number, renfort: boolean): string => `${renfort ? 'Renfort ' : ''}J${r}`;
export const RELIRE = 'Relire le CM d\'anatomie';
const NOMS_PLACES: Record<Place['genre'], string> = { cartes: 'Cartes à revoir', eclair: 'J éclair', anatomie: 'Anatomie', reserve: 'Gardé pour les J0', relire: RELIRE, j: '' };
const NOMS_COURS: Record<Cours['genre'], string> = { cours: 'CM', stage: 'Stage', mineure: 'Mineure' };
const avec = (nom: string, m: IdMatiere | null): string => (m ? `${nom} · ${matiere(m)!.court}` : nom);
export const ordreBlocs = (a: BlocSemaine, b: BlocSemaine): number => (a.debut ?? 0) - (b.debut ?? 0) || (a.fin ?? 0) - (b.fin ?? 0) || a.titre.localeCompare(b.titre, 'fr') || a.cle.localeCompare(b.cle);

// Les J sans place aucun jour : les mêmes que « Sans place » de « Ma journée ».
export const sansAucunJour = (x: ListeJour): Entree[] => [...x.sansPlace, ...x.notables, ...x.repousses].filter((e, i, l) => !x.ailleurs.get(e.id) && l.findIndex((y) => y.id === e.id) === i);

export function semaine(lundi: number, s: Sources): Semaine {
  const jours = Array.from({ length: 7 }, (_, i) => colonne(lundi + i, s));
  const auj = s.auj >= lundi && s.auj < lundi + 7;
  return { lundi, jours, attente: auj ? sansAucunJour(s.liste()) : [] };
}

// Un seul jour, le même contenu que dans la semaine (agenda du jour de l'accueil, étape 15).
export const unJour = (jour: number, s: Sources): Colonne => colonne(jour, s);

function colonne(jour: number, s: Sources): Colonne {
  const { auj } = s;
  const tous: Omit<BlocSemaine, 'jour'>[] = [];
  const vers = jour > auj;
  const leJ = (e: Entree, place: Place | { debut: number; fin: number }): void => {
    const prevu = !!e.ligne.prevu;
    tous.push({ ...vierge, cle: `j:${e.id}`, debut: place.debut, fin: place.fin, titre: `${nomJ(e.r, e.renfort)} · ${s.nom(e.ligne)}`, m: e.ligne.m, style: prevu ? 'prevu' : 'rempli', retard: !prevu && e.date < auj, vers, ref: { t: 'j', e, place } });
  };
  let places: Place[] = [];
  if (jour === auj) {
    const x = s.liste();
    for (const e of [...x.aujourdhui, ...x.prevus]) leJ(e, e.place);
    places = x.places.filter((p) => p.genre !== 'j');
    const sansHeure = (cle: string, titre: string, m: IdMatiere | null, genre: Place['genre']): void => { tous.push({ ...vierge, cle, debut: null, fin: null, titre, m, style: 'rempli', ref: { t: 'place', place: { id: genre, genre, debut: 0, fin: 0 } } }); };
    if (x.anatomie && x.anatomie.etat !== 'fait' && !places.some((p) => p.genre === 'anatomie')) sansHeure('anatomie-sans-heure', 'Anatomie, sans heure', null, 'anatomie');
    if (x.manque.eclair && s.eclairPossible()) sansHeure('eclair-sans-heure', 'J éclair (facultatif)', null, 'eclair');
    for (const m of s.cartesCommencees()) sansHeure(`cartes-commencee:${m}`, `${avec('Cartes à revoir', m)} : commencée`, m, 'cartes');
    for (const { ligne, j } of s.jCommences()) tous.push({ ...vierge, cle: `j-commence:${j}`, debut: null, fin: null, titre: `Commencé hier : ${s.nom(ligne)}`, m: ligne.m, style: 'rempli', ref: { t: 'j-commence', ligne, j } });
    // Les 15 min d'anatomie finies n'ont plus de place dans le plan : elles restent à la ligne « journée ».
    if (x.anatomie?.etat === 'fait' && !places.some((p) => p.genre === 'anatomie')) tous.push({ ...vierge, cle: 'anatomie-faite', debut: null, fin: null, titre: 'Fait : anatomie', m: null, style: 'fait', ref: { t: 'place', place: { id: 'anatomie', genre: 'anatomie', debut: 0, fin: 0 } } });
  } else if (jour === auj + 1) {
    const x = s.demain();
    for (const e of [...x.aujourdhui, ...x.prevus]) leJ(e, e.place);
    places = x.places.filter((p) => p.genre !== 'j');
  } else if (jour > auj) {
    const x = s.aVenir(jour);
    for (const { prevue, debut, fin } of x.places) leJ(prevue, { debut, fin });
    places = x.autres;
  }
  const rangs = new Map<string, number>();
  for (const p of places) {
    const n = rangs.get(p.genre) ?? 0;
    rangs.set(p.genre, n + 1);
    const m = p.genre === 'eclair' ? s.eclairM(jour) : null;
    tous.push({ ...vierge, cle: `${p.genre}:${jour}:${n}`, debut: p.debut, fin: p.fin, titre: avec(NOMS_PLACES[p.genre], m), m, style: p.genre === 'reserve' ? 'libre' : 'rempli', vers, discret: p.genre === 'reserve', ref: { t: 'place', place: p } });
  }
  if (jour <= auj) {
    for (const { ligne, j, heures } of s.faits()) {
      if (j.d !== jour) continue;
      const nom = `${nomJ(j.r, estRenfort(j))} · ${s.nom(ligne)}`;
      tous.push({ ...vierge, cle: `fait:${j.id}`, debut: heures?.debut ?? null, fin: heures?.fin ?? null, titre: heures ? nom : `Fait : ${nom}`, m: ligne.m, style: 'fait', ref: { t: 'fait', ligne, j } });
    }
    for (const [i, e] of s.eclairs().filter((x) => x.jour === jour).entries()) {
      const nom = avec('J éclair', e.m);
      tous.push({ ...vierge, cle: `eclair-fait:${jour}:${i}`, debut: e.heures?.debut ?? null, fin: e.heures?.fin ?? null, titre: e.heures ? nom : `Fait : ${nom}`, m: e.m, style: 'fait', ref: { t: 'eclair-fait', m: e.m } });
    }
  }
  for (const c of s.cours(jour)) {
    const v = vuDe(c), annule = !aLieu(c);
    tous.push({ ...vierge, cle: `cours:${c.id}`, debut: c.debut, fin: c.fin, titre: annule ? `Pas de cours · ${v.titre}` : `${NOMS_COURS[c.genre]} · ${v.titre}`, m: v.m, style: annule ? 'libre' : 'contour', discret: annule, ref: { t: 'cours', cours: c } });
  }
  for (const c of s.tutorat(jour)) tous.push({ ...vierge, cle: `tutorat:${c.id}`, debut: c.debut, fin: c.debut + c.duree, titre: c.genre === 'seance' ? matiere(c.m)!.court : titreTutorat(c), m: c.m, style: 'contour', tutorat: true, ref: { t: 'tutorat', creneau: c } });
  for (const p of s.google(jour)) {
    // Créés par le site (ils viennent déjà d'ailleurs), lieu de travail, invitation refusée, sans durée : jamais dessinés.
    if (p.etat === 'site' || p.etat === 'lieu' || p.etat === 'refuse' || p.etat === 'vide') continue;
    const entier = !!p.evenement.jours;
    // Décision de l'utilisateur (01/01/2027) : les journées entières « [Mineure]… » ne sont pas montrées dans l'Agenda (affichage seulement).
    if (entier && p.evenement.titre.startsWith('[Mineure]')) continue;
    tous.push({ ...vierge, cle: p.id, debut: entier ? null : p.debut, fin: entier ? null : p.fin, titre: p.evenement.titre || 'Sans titre', m: null, style: 'libre', discret: p.etat !== 'bloque', ref: { t: 'google', passage: p } });
  }
  for (const b of s.occupes(jour)) tous.push({ ...vierge, cle: `occupe:${b.id}`, debut: b.debut, fin: b.fin, titre: 'Occupé', m: null, style: 'libre', ref: { t: 'occupe', bloc: b } });
  const l = tous.map((b): BlocSemaine => ({ ...b, jour }));
  return { jour, blocs: l.filter((b) => b.debut !== null).sort(ordreBlocs), journee: l.filter((b) => b.debut === null).sort(ordreBlocs), repos: s.repos(jour), vacances: s.vacances(jour) };
}

// « Afficher les J » coupé : les J et les J éclair sont cachés, ni les cartes, ni les cours. Rien d'autre ne change.
export const estUnJ = (b: Pick<BlocSemaine, 'ref'>): boolean => b.ref.t === 'j' || b.ref.t === 'fait' || b.ref.t === 'j-commence' || b.ref.t === 'eclair-fait' || (b.ref.t === 'place' && b.ref.place.genre === 'eclair');
export const sansJ = (x: Semaine): Semaine => ({ lundi: x.lundi, attente: [], jours: x.jours.map((c) => ({ ...c, blocs: c.blocs.filter((b) => !estUnJ(b)), journee: c.journee.filter((b) => !estUnJ(b)) })) });

// « 8:00 – 10:00 » pour un cours ou un rendez-vous, « 14:30 » (« vers 14:30 » après aujourd'hui) pour ce que le plan place.
export const heure = (minute: number): string => { const m = minute % (24 * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export function heuresBloc(b: Pick<BlocSemaine, 'debut' | 'fin' | 'vers' | 'ref'>): string {
  if (b.debut === null) return '';
  const deBout = b.ref.t === 'cours' || b.ref.t === 'tutorat' || b.ref.t === 'google' || b.ref.t === 'occupe';
  return deBout && b.fin !== null ? `${heure(b.debut)} – ${heure(b.fin)}` : `${b.vers ? 'vers ' : ''}${heure(b.debut)}`;
}

// ---- la Grille : à l'échelle des heures -----------------------------------------------------------------------------------------------------------------
export const PX_HEURE = 96, HAUTEUR_MIN = 44;
export const DEBUT_GRILLE = 8 * 60, FIN_GRILLE = 22 * 60;
export interface Posee { b: BlocSemaine; haut: number; hauteur: number; col: number; cols: number }
export interface Plus { haut: number; blocs: BlocSemaine[]; caches: number } // à partir de trois à la fois : « +N » ouvre la liste de tous
export interface Disposition { posees: Posee[]; plus: Plus[] }
// L'heure de départ et de fin de la Grille : 8 h à 22 h, plus large si un bloc de la semaine en sort.
export function bornes(s: Semaine): { de: number; a: number } {
  const l = s.jours.flatMap((c) => c.blocs);
  return { de: Math.floor(Math.min(DEBUT_GRILLE, ...l.map((b) => b.debut!)) / 60) * 60, a: Math.ceil(Math.max(FIN_GRILLE, ...l.map((b) => b.fin ?? b.debut!)) / 60) * 60 };
}
export const hautDe = (minute: number, de: number): number => ((minute - de) * PX_HEURE) / 60;
// Deux choses à la même heure : côte à côte, deux au plus ; au-delà, « +N ». 44 px au minimum : le bloc suivant descend alors d'autant, sans jamais le recouvrir.
export function disposer(blocs: BlocSemaine[], de: number): Disposition {
  const r: Disposition = { posees: [], plus: [] };
  const fin = (b: BlocSemaine): number => Math.max(b.fin ?? b.debut!, b.debut! + 1);
  const tries = [...blocs].sort(ordreBlocs);
  let bas = -Infinity; // le bas, en px, de ce qui est déjà posé
  for (let i = 0; i < tries.length;) {
    // Un groupe : tout ce qui se touche dans le temps.
    let j = i, limite = fin(tries[i]!);
    while (j + 1 < tries.length && tries[j + 1]!.debut! < limite) limite = Math.max(limite, fin(tries[++j]!));
    const groupe = tries.slice(i, j + 1);
    i = j + 1;
    const colonnes: BlocSemaine[][] = [];
    for (const b of groupe) { const c = colonnes.find((x) => fin(x.at(-1)!) <= b.debut!); if (c) c.push(b); else colonnes.push([b]); }
    const cols = Math.min(2, colonnes.length), depart = Math.max(hautDe(groupe[0]!.debut!, de), bas);
    const decalage = depart - hautDe(groupe[0]!.debut!, de);
    let dernier = depart;
    for (const [col, c] of colonnes.slice(0, 2).entries()) {
      let sous = -Infinity;
      for (const b of c) {
        const haut = Math.max(hautDe(b.debut!, de) + decalage, sous), hauteur = Math.max(HAUTEUR_MIN, hautDe(fin(b), b.debut!));
        r.posees.push({ b, haut, hauteur, col, cols });
        sous = haut + hauteur;
        dernier = Math.max(dernier, sous);
      }
    }
    if (colonnes.length > 2) r.plus.push({ haut: depart, blocs: groupe, caches: colonnes.slice(2).reduce((n, c) => n + c.length, 0) });
    bas = dernier;
  }
  return r;
}
// Ce que la Grille met en haut quand elle s'ouvre : 30 min avant maintenant, ou avant la première chose pas faite d'aujourd'hui ; entre 12 h et 15 h,
// juste après les cours du matin, la bande « Midi » en haut. Un bloc à cheval fait remonter à son début. Autre semaine (`maintenant` absent) : 8 h.
export function ouvertureGrille(aujourdhui: BlocSemaine[], maintenant: number | null): number {
  if (maintenant === null) return 8 * 60;
  const aFaire = aujourdhui.filter((b) => b.style !== 'fait' && (b.fin ?? b.debut!) > maintenant);
  let t = maintenant >= 12 * 60 && maintenant < 15 * 60 ? 12 * 60 : Math.min(maintenant, ...aFaire.map((b) => b.debut!)) - 30;
  const achevalDebuts = aujourdhui.filter((b) => b.debut! < t && (b.fin ?? b.debut!) > t).map((b) => b.debut!);
  if (achevalDebuts.length) t = Math.min(...achevalDebuts);
  return Math.max(0, t);
}
