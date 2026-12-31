// Mes cours de la fac et de la mineure, une fois importés (étape 13 bis) : ce qui est gardé, mes corrections, et ce que change une nouvelle importation.
// Une ligne des réglages par semaine : « edt:<date du lundi> ». Calculs purs ; un seul fichier l'écrit, src/services/emploi.ts.
import type { Chapitre } from './chapitres';
import { demiDe, cleTexte, fusionner, lundiDe, matiereDe, nomLu, type CoursLu, type Genre, type Lu, type TableUE } from './emploiDuTemps';
import { estMatiere, matiere, type IdMatiere } from './matieres';
import type { Bloc } from './plages';
import { isoDe, jourDe } from './revision';
import { ressemblance } from './versions';

export const REGLAGE_SEMAINE = 'edt:';
export const REGLAGE_UE = 'ue-matieres';
export const idSemaine = (jour: number): string => `${REGLAGE_SEMAINE}${isoDe(lundiDe(jour))}`;

// Ce que le prof a vraiment fait : un autre chapitre, une autre matière, ou pas de cours. Une nouvelle importation n'y touche jamais.
export interface Remplacement { m: IdMatiere | null; c: number | null; p: number | null; titre: string } // c : numéro du chapitre dans la base ; p : sa partie
export type Correction = Remplacement | { annule: true };
export interface Cours extends CoursLu {
  id: string; // « 2027-02-01T480 » : le même après une nouvelle importation, sert aussi d'étiquette dans Google Agenda
  m: IdMatiere | null;
  corr?: Correction;
  exclu?: true; // décoché dans l'aperçu
  ag?: true; // importé avant d'avoir lieu : il est dans mon agenda
  suivi?: true; // déjà passé à l'importation, coché : il attend d'être ajouté à Mes cours
  valide?: true; // fini, et sa ligne a été faite (toute seule ou par moi) : jamais une deuxième fois, même si je la supprime
}
const annule = (c?: Correction): c is { annule: true } => !!c && 'annule' in c;
export const estAnnule = (c: Pick<Cours, 'corr'>): boolean => annule(c.corr);
export const remplacement = (c: Pick<Cours, 'corr'>): Remplacement | null => (c.corr && !annule(c.corr) ? c.corr : null);

// ---- lecture de la base ---------------------------------------------------------------------------------------------------------------------
const texte = (x: unknown): string => (typeof x === 'string' ? x : '');
const entier = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const GENRES: readonly string[] = ['cours', 'stage', 'mineure'] satisfies Genre[];
function lireCorrection(x: unknown): Correction | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const c = x as Partial<Remplacement> & { annule?: unknown };
  if (c.annule === true) return { annule: true };
  return typeof c.titre === 'string' ? { m: estMatiere(c.m) ? c.m : null, c: entier(c.c) ? c.c : null, p: entier(c.p) ? c.p : null, titre: c.titre } : undefined;
}
export function lireSemaine(brut: unknown): Cours[] {
  const l = (brut as { cours?: unknown } | null | undefined)?.cours;
  return !Array.isArray(l) ? [] : (l as Partial<Cours>[]).flatMap((x) => {
    if (!x || typeof x.id !== 'string' || !entier(x.jour) || !entier(x.debut) || !entier(x.fin) || x.debut >= x.fin || !GENRES.includes(x.genre ?? '')) return [];
    const corr = lireCorrection(x.corr);
    return [{ id: x.id, jour: x.jour, debut: x.debut, fin: x.fin, genre: x.genre!, ue: texte(x.ue), sous: texte(x.sous), titre: texte(x.titre), prof: texte(x.prof), m: estMatiere(x.m) ? x.m : null, ...(corr ? { corr } : {}), ...(x.exclu === true ? { exclu: true as const } : {}), ...(x.ag === true ? { ag: true as const } : {}), ...(x.suivi === true ? { suivi: true as const } : {}), ...(x.valide === true ? { valide: true as const } : {}) }];
  });
}
export const ordre = (a: Pick<Cours, 'jour' | 'debut' | 'fin' | 'id'>, b: Pick<Cours, 'jour' | 'debut' | 'fin' | 'id'>): number => a.jour - b.jour || a.debut - b.debut || a.fin - b.fin || a.id.localeCompare(b.id);

// ---- un cours, tel qu'il est montré -----------------------------------------------------------------------------------------------------------
export interface CoursVu { m: IdMatiere | null; titre: string; aChoisir: boolean } // aChoisir : « chapitre à choisir au CM »
export function vuDe(c: Cours): CoursVu {
  const r = remplacement(c);
  if (r) return { m: r.m, titre: r.titre, aChoisir: false };
  const n = nomLu(c);
  // La sous-partie d'une anatomie est le nom de la matière, trop long pour une ligne : son nom court.
  return { m: c.m, titre: n.aChoisir && c.m && matiere(c.m)!.anatomie ? matiere(c.m)!.court : n.titre, aChoisir: c.genre === 'cours' && n.aChoisir };
}
// Ce qui occupe vraiment mon temps : ni décoché, ni « pas de cours ».
export const aLieu = (c: Cours): boolean => !c.exclu && !estAnnule(c);
export const blocDe = (c: Cours): Bloc => ({ id: `edt:${c.id}`, debut: c.debut, fin: c.fin, type: 'cours' });

// ---- importer, et importer de nouveau --------------------------------------------------------------------------------------------------------------
// Les PDF choisis, réunis : deux versions d'une même journée, la plus récente (date écrite en bas du PDF) l'emporte.
export interface Plusieurs { fac: Map<number, CoursLu[]>; mineure: Map<number, CoursLu[]>; signales: Lu['signales']; demis: Set<string>; numeros: Map<number, number> } // par jour décrit, même vide ; demis : matinées et après-midis lues ; numeros : celui que la fac écrit, par lundi
export function reunir(l: Lu[]): Plusieurs {
  const r: Plusieurs = { fac: new Map(), mineure: new Map(), signales: [], demis: new Set(), numeros: new Map() };
  for (const x of [...l].sort((a, b) => (a.edite ?? 0) - (b.edite ?? 0))) {
    r.signales = r.signales.filter((s) => s.jour === null || x.genre !== 'fac' || !x.jours.includes(s.jour));
    const lues = new Set(x.demis ?? x.jours.flatMap((j) => [demiDe(j, 0), demiDe(j, 1439)]));
    // Une moitié de journée que ce PDF n'a pas montrée garde ce qu'en disait un autre PDF (matin et après-midi dans deux fichiers).
    for (const j of x.jours) r[x.genre].set(j, fusionner([...(x.genre === 'fac' ? r.fac.get(j) ?? [] : []).filter((c) => !lues.has(demiDe(j, c.debut))), ...x.cours.filter((c) => c.jour === j)]));
    if (x.genre === 'fac') for (const d of lues) r.demis.add(d);
    for (const [lundi, n] of x.numeros ?? []) r.numeros.set(lundi, n);
    r.signales.push(...x.signales);
  }
  return r;
}
// Le numéro écrit par la fac. Une semaine sans numéro (mineure) suit celui de la semaine la plus proche de la même année civile ; aucun : null, jamais un numéro deviné.
export function numeroDeSemaine(numeros: ReadonlyMap<number, number>, lundi: number): number | null {
  const an = (l: number): string => isoDe(l + 3).slice(0, 4);
  const [l, n] = [...numeros].filter(([x]) => an(x) === an(lundi)).sort((a, b) => Math.abs(a[0] - lundi) - Math.abs(b[0] - lundi))[0] ?? [];
  const r = l === undefined ? 0 : n! + (lundi - l) / 7;
  return r >= 1 && r <= 53 ? r : null;
}
const memeTexte = (a: CoursLu, b: CoursLu): boolean => a.genre === b.genre && cleTexte(a.ue) === cleTexte(b.ue) && cleTexte(a.sous) === cleTexte(b.sous) && cleTexte(a.titre) === cleTexte(b.titre);
export interface Fusion { cours: Cours[]; retires: Cours[]; neufs: string[]; pasRelus?: string[] } // pasRelus : gardés, car leur demi-journée n'est pas dans le PDF
// Même UE et intitulé proche, ou pas encore écrit : le même cours, renommé. Sinon un autre cours a pris le créneau : ma correction ne le concerne pas.
const renomme = (a: CoursLu, b: CoursLu): boolean => cleTexte(a.ue) === cleTexte(b.ue) && (!a.titre || !b.titre || ressemblance(a.titre, b.titre) >= 0.5);
// Une semaine déjà importée et ce que disent les nouveaux PDF. Un cours déplacé dans la semaine reste le même cours ; mes corrections et mes cases restent.
// Ce que le nouveau PDF ne montre plus s'en va, sauf un cours passé que j'ai corrigé, qui attend d'aller dans Mes cours ou qui y est déjà : il a eu lieu.
export function fusionnerSemaine(anciens: Cours[], x: Plusieurs, lundi: number, auj: number, table: TableUE): Fusion {
  const decrit = (c: Pick<CoursLu, 'jour' | 'genre' | 'debut'>): boolean => (c.genre === 'mineure' ? x.mineure.has(c.jour) : x.fac.has(c.jour) && x.demis.has(demiDe(c.jour, c.debut))) || (c.genre === 'mineure' && entreVendredis(x.mineure, c.jour));
  const garde = anciens.filter((c) => !decrit(c)), pris = new Map<CoursLu, Cours>(), restants = new Set(anciens.filter(decrit));
  const lus = [...x.fac, ...x.mineure].filter(([j]) => lundiDe(j) === lundi).flatMap(([, l]) => l);
  const associer = (pareil: (a: Cours, b: CoursLu) => boolean): void => { for (const b of lus) if (!pris.has(b)) { const l = [...restants].filter((y) => pareil(y, b)); const a = l[0]; if (a) { pris.set(b, a); restants.delete(a); } } };
  associer((a, b) => a.jour === b.jour && a.debut === b.debut && memeTexte(a, b));
  associer((a, b) => a.jour === b.jour && memeTexte(a, b));
  associer((a, b) => a.jour === b.jour && a.debut === b.debut && a.genre === b.genre && (a.jour < auj || a.valide || a.genre !== 'cours' || renomme(a, b)));
  // Déplacé un autre jour : seulement un cours dont l'intitulé est écrit, et sans hésitation possible.
  associer((a, b) => !a.valide && !!b.titre && b.genre === 'cours' && memeTexte(a, b) && lus.filter((y) => memeTexte(y, b)).length === 1 && anciens.filter((y) => memeTexte(y, b)).length === 1);
  const ids = new Set(anciens.map((c) => c.id)), neufs: string[] = [];
  const cours = lus.map((b): Cours => {
    const a = pris.get(b);
    if (a) return { ...b, id: a.id, m: matiereDe(b, table), ...(a.corr ? { corr: a.corr } : {}), ...(a.exclu && memeTexte(a, b) ? { exclu: true as const } : {}), ...(a.ag ? { ag: true as const } : {}), ...(a.suivi ? { suivi: true as const } : {}), ...(a.valide ? { valide: true as const } : {}) };
    const base = `${isoDe(b.jour)}T${b.debut}`;
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    ids.add(id);
    neufs.push(id);
    return { ...b, id, m: matiereDe(b, table) };
  });
  const pasRelus = garde.filter((c) => c.genre !== 'mineure' && x.fac.has(c.jour)).map((c) => c.id);
  const eu = [...restants].filter((c) => (c.jour < auj && (!!remplacement(c) || c.suivi)) || c.valide);
  return { cours: [...garde, ...cours, ...eu].sort(ordre), retires: [...restants].filter((c) => !eu.includes(c)), neufs, ...(pasRelus.length ? { pasRelus } : {}) };
}
// La mineure est un seul PDF pour tout le semestre : un vendredi qui n'y est plus, entre le premier et le dernier, n'a plus cours.
const entreVendredis = (m: Map<number, unknown>, jour: number): boolean => m.size > 0 && jour >= Math.min(...m.keys()) && jour <= Math.max(...m.keys());

// ---- le chapitre d'un cours, proposé d'après son intitulé --------------------------------------------------------------------------------------------
const NUMERO_FINAL = /[\s(]*(?:partie\s*)?(\d{1,2})\)?\s*$/i;
export interface Propose { chapitre: Chapitre; partie: number | null; sur: boolean } // sur : titre presque identique (assez pour préparer des cartes sans me demander)
// Jamais écrit tout seul : c'est le choix montré d'avance, que je peux changer. Rien si deux chapitres vont aussi bien.
export function proposerChapitre(titre: string, liste: Chapitre[]): Propose | null {
  if (!titre.trim() || !liste.length) return null;
  const n = NUMERO_FINAL.exec(titre), sans = n ? titre.slice(0, n.index).trim() : titre;
  const note = (c: Chapitre): number => Math.max(cleTexte(c.titre) === cleTexte(titre) ? 2 : 0, cleTexte(c.titre) === cleTexte(sans) ? 1.5 : 0, ressemblance(c.titre, titre), sans ? ressemblance(c.titre, sans) : 0);
  const l = liste.map((c) => ({ c, note: note(c) })).sort((a, b) => b.note - a.note);
  if (l[0]!.note < 0.5 || (l[1] && l[1].note >= l[0]!.note - 0.05)) return null;
  const partie = n && cleTexte(l[0]!.c.titre) !== cleTexte(titre) ? Number(n[1]) : null;
  return { chapitre: l[0]!.c, partie: partie !== null && l[0]!.c.parties.some((p) => p.n === partie) ? partie : null, sur: l[0]!.note >= 0.7 };
}
export const dateSemaine = (id: string): number | null => (id.startsWith(REGLAGE_SEMAINE) ? jourDe(id.slice(REGLAGE_SEMAINE.length)) : null);
