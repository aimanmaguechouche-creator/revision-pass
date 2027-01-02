// Versions d'un cours (étape à part, 23/12/2026). La fiche de cette année fait foi dans toutes les matières (24/12/2026) : elle devient la fiche
// principale toute seule. Tant qu'elle n'est pas là, en biostatistique seulement, le prof reprend le cours de 2025-2026 ou celui de 2024-2025, et je
// coche chapitre par chapitre. Une fiche de 2024-2025 a son propre numéro de chapitre, année comprise (fiche 3 : 202403) : ses cartes, ses séances
// et sa génération ne peuvent donc jamais se mélanger à celles de 2025-2026, qui gardent le numéro simple (3). Calculs purs.
import type { Chapitre } from './chapitres';
import type { Generation } from './flashcards';
import { sansBruit, titresEquivalents } from './fiches';
import { ANNEE_COURANTE, estMatiere, type IdMatiere } from './matieres';
import { sansAccents } from './reglages';

export const aDesVersions = (m: IdMatiere | null): boolean => m === 'biostat';

// ---- numéro de chapitre ---------------------------------------------------------------------------------------------------------
export const numeroVersion = (annee: string, fiche: number): number => Number(annee.slice(0, 4)) * 100 + fiche;
export function lireNumero(n: number): { fiche: number; annee: string | null } {
  if (n < 200_000) return { fiche: n, annee: null };
  const a = Math.floor(n / 100);
  return { fiche: n % 100, annee: `${a}-${a + 1}` };
}
export const numeroValide = (n: number): boolean => Number.isInteger(n) && ((n > 0 && n < 1000) || (n > 200_000 && n < 210_000 && n % 100 > 0));
// Ordre des chapitres : par numéro de fiche, puis le numéro simple avant les années à part, la plus récente d'abord.
export const rangNumero = (n: number): number => { const { fiche, annee } = lireNumero(n); return fiche * 10_000 + (annee ? 3000 - Number(annee.slice(0, 4)) : 0); };
// « 3. Titre », « 3. Titre (2024-2025) » ; sans titre : « Chapitre 3 (2024-2025) ».
export function nomChapitre(n: number, titre?: string | null): string {
  const { fiche, annee } = lireNumero(n);
  return `${titre ? `${fiche}. ${titre}` : `Chapitre ${fiche}`}${annee ? ` (${annee})` : ''}`;
}

// ---- titres de deux années ----------------------------------------------------------------------------------------------------------
// Plus strict que `titresEquivalents` (qui se contente du même début) : une erreur mélangerait deux cours. Dans le doute, deux chapitres séparés.
const PETITS = new Set(['le', 'la', 'les', 'un', 'une', 'de', 'du', 'des', 'd', 'l', 'et', 'en', 'a', 'au', 'aux', 'par', 'pour', 'sur', 'dans', 'avec']);
const DECISIFS = /^(?:non|sans|hors|\d+|[ivx]+)$/; // négation ou numéro : présent des deux côtés, ou d'aucun
export const listeDesMots = (t: string): string[] => sansAccents(sansBruit(t.replace(/_/g, ' ')).replace(/\b\d+\s*sur\s*\d+\b/gi, ' ')).split(/[^a-z0-9]+/).filter((m) => m && !PETITS.has(m)).map((m) => (m.length > 3 ? m.replace(/[sx]$/, '') : m));
const motsDuTitre = (t: string): Set<string> => new Set(listeDesMots(t));
const inclus = (a: Set<string>, b: Set<string>): boolean => [...a].every((x) => b.has(x));
export function titreIdentique(a: string, b: string): boolean {
  const [x, y] = [motsDuTitre(a), motsDuTitre(b)];
  return x.size > 0 && x.size === y.size && inclus(x, y);
}
// Même cours, pour deux fiches du MÊME numéro : les mots de l'un sont tous dans l'autre.
export function memeTitre(a: string, b: string): boolean {
  const [x, y] = [motsDuTitre(a), motsDuTitre(b)];
  if (!x.size || !y.size || !(inclus(x, y) || inclus(y, x))) return false;
  return [...x, ...y].every((m) => !DECISIFS.test(m) || (x.has(m) && y.has(m)));
}
// Autres matières : le titre d'un même cours varie parfois d'une partie à l'autre ; une seule paire de titres qui correspond suffit donc.
export const memesTitres = (a: string[], b: string[]): boolean => a.some((x) => b.some((y) => memeTitre(x, y)));
// Titres différents, mais assez proches pour douter (un mot important en commun, une faute de frappe, le même début, un sigle, un titre illisible) :
// les deux cours restent séparés, et le site pose la question plus clairement.
const uneLettrePres = (a: string, b: string): boolean => {
  const [x, y] = a.length <= b.length ? [a, b] : [b, a];
  if (x.length < 6 || y.length - x.length > 1) return false;
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return x.slice(x.length === y.length ? i + 1 : i) === y.slice(i + 1);
};
export function titresProches(a: string, b: string): boolean {
  const [x, y] = [[...motsDuTitre(a)], [...motsDuTitre(b)]];
  return !x.length || !y.length || titresEquivalents(a, b) || x.some((m) => m.length > 3 && y.some((n) => m === n || uneLettrePres(m, n)));
}
// Un même cours sous un autre titre et un autre numéro ? La part des mots en commun, à une lettre près (0 si un numéro ou une négation diffère). Le site
// ne réunit jamais rien là-dessus : à partir de la moitié, il propose « C'est le même cours ».
export function ressemblance(a: string, b: string): number {
  const [x, y] = [[...motsDuTitre(a)], [...motsDuTitre(b)]];
  if (!x.length || !y.length || [...x, ...y].some((m) => DECISIFS.test(m) && !(x.includes(m) && y.includes(m)))) return 0;
  const communs = x.filter((m) => y.some((n) => m === n || uneLettrePres(m, n))).length;
  return Math.max(communs / Math.max(x.length, y.length), memeTitre(a, b) ? 0.5 : 0);
}

// ---- qui occupe un numéro ------------------------------------------------------------------------------------------------------------
// Les fichiers dont viennent les cartes d'un numéro de chapitre, relus dans sa génération (rien de plus n'est enregistré). Un numéro qui a des
// cartes reste au même cours, même si une autre fiche arrive, disparaît ou change de titre : ses cartes ne passent jamais sous un autre titre.
export interface Occupation { m: IdMatiere; numero: number; fichiers: string[] }
export const occupationDe = (g: Generation): Occupation => ({ m: g.matiere, numero: g.chapitre, fichiers: [...new Set([...g.faites, ...(g.travail?.lots ?? []), ...(g.travail?.ecrits ?? [])].map((x) => x.fichier))].sort() });

// Une phrase pour moi quand le choix ne peut pas être enregistré ou annulé.
export class ErreurChoix extends Error {}
// ---- mon choix : la fiche principale -------------------------------------------------------------------------------------------------------
// Une ligne par cours où j'ai choisi (magasin « reglages », ligne « versions-cours », donc dans la sauvegarde). Rien d'autre n'est écrit en
// changeant de version : les cartes, leurs niveaux et leurs dates ne bougent pas. `version` et `numero` : l'ancienne fiche que j'ai cochée et le
// chapitre de mes cartes actives. `membres` : les numéros des versions connues à ce moment ; ceux qui ne sont pas `numero` sont en sommeil.
// `refus` : les fichiers 2026-2027 déjà là quand je suis revenu à l'ancienne. Dès qu'un fichier 2026-2027 n'y est pas, 2026-2027 est la fiche
// principale, et elle actualise `numero` : une arrivée ne réécrit donc jamais cette ligne.
export interface ChoixVersion { m: IdMatiere; version: string; numero: number; membres: number[]; refus: string[] }
const estChoix = (v: unknown): v is ChoixVersion => {
  const x = v as Partial<ChoixVersion> | null;
  return !!x && estMatiere(x.m) && typeof x.version === 'string' && typeof x.numero === 'number' && Array.isArray(x.membres) && x.membres.every((n) => typeof n === 'number');
};
export const lireChoix = (v: unknown): ChoixVersion[] => (Array.isArray(v) ? v.filter(estChoix).map((x) => ({ ...x, refus: Array.isArray(x.refus) ? x.refus : [] })) : []);
// Mon nouveau choix remplace celui du même cours. Le choix d'un AUTRE cours (une fiche dont j'ai corrigé le titre depuis) garde ses propres numéros.
export const avecChoix = (l: ChoixVersion[], c: ChoixVersion): ChoixVersion[] => [...l.flatMap((x) => {
  if (x.m !== c.m || !x.membres.some((n) => c.membres.includes(n))) return [x];
  return c.membres.includes(x.numero) ? [] : [{ ...x, membres: x.membres.filter((n) => !c.membres.includes(n)) }];
}), c];
// « Annuler », juste après avoir coché `fait` : retiré, et le choix d'avant revient s'il y en avait un. null : j'ai choisi autre chose entre-temps.
export function annulerChoix(l: ChoixVersion[], fait: ChoixVersion, avant: ChoixVersion[]): ChoixVersion[] | null {
  const cle = JSON.stringify(fait);
  return l.some((x) => JSON.stringify(x) === cle) ? [...l.filter((x) => JSON.stringify(x) !== cle), ...avant] : null;
}
// Le sommeil vient SEULEMENT d'un choix que j'ai fait, jamais d'une fiche qui arrive, disparaît ou change de titre.
export const enSommeil = (l: readonly ChoixVersion[], m: IdMatiere, n: number): boolean => l.some((x) => x.m === m && x.numero !== n && x.membres.includes(n));
// Mon choix pour ce chapitre. Revenir à une ancienne année vaut refus des fichiers 2026-2027 déjà là ; revenir à 2026-2027 retire ce refus : c'est de
// nouveau elle qui actualise l'ancienne fiche, avec les mêmes cartes.
export function choixPour(l: ChoixVersion[], c: Chapitre, version: string): ChoixVersion | null {
  const versions = c.choix?.versions ?? (c.version ? [{ version: c.version, numero: c.numero }] : []);
  const v = versions.find((x) => x.version === version);
  if (!v) return null;
  const numeros = [...versions.map((x) => x.numero), c.numero, ...(c.choix?.aussi ?? [])];
  const duCours = l.filter((x) => x.m === c.matiere && x.membres.some((n) => numeros.includes(n)) && (numeros.includes(x.numero) || x.numero === c.choix?.numeroChoisi));
  // L'ancienne fiche qui a ce numéro ; plus rangée : celle que j'avais cochée.
  const vieille = versions.find((x) => x.version !== ANNEE_COURANTE && x.numero === v.numero)?.version ?? (c.choix?.numeroChoisi === v.numero ? c.choix.choisie : null);
  const garde = version === ANNEE_COURANTE ? vieille ?? version : version;
  return { m: c.matiere, version: garde, numero: v.numero, membres: [...new Set([...numeros, ...duCours.flatMap((x) => x.membres)])].sort((a, b) => a - b), refus: version === ANNEE_COURANTE ? [] : c.choix?.nouveaux ?? [] };
}
