// « C'est le même cours » (24/12/2026), toutes les matières : deux fiches d'années différentes restent deux chapitres quand leurs titres ne
// correspondent pas ; si je dis que c'est le même cours, elles n'en font plus qu'un. Mon choix est la SEULE chose écrite : dans la base, chaque carte et
// chaque génération garde son numéro de chapitre, seule la lecture les montre ensemble. Annuler suffit donc à tout retrouver comme avant.
// Même mécanisme, sans rien écrire du tout, quand 2026-2027 remplace une fiche d'un autre numéro (même titre) : ses cartes sont montrées sous le numéro
// de l'ancienne, donc mes cartes, mes dates et mes séances continuent (`montre`, calculé par domain/chapitres.ts). Calculs purs.
import type { Chapitre, FichierSuivi } from './chapitres';
import { generationVide, type Carte, type Generation } from './flashcards';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, estMatiere, type IdMatiere } from './matieres';
import { aDesVersions, lireNumero, numeroValide } from './versions';
import type { Op } from '../services/base';

// `n` : numéro de la fiche d'avant ; `neufs` et `avant` : numéros de chapitre de 2026-2027 et de l'ancienne année au moment de mon choix.
// `montre` : le numéro sous lequel les deux sont montrées, toujours recalculé, jamais enregistré.
export interface Lien { m: IdMatiere; n: number; neufs: number; avant: number; montre?: number }
const estLien = (v: unknown): v is Lien => {
  const x = v as Partial<Lien> | null;
  return !!x && estMatiere(x.m) && [x.neufs, x.avant].every((k) => typeof k === 'number' && numeroValide(k)) && x.neufs !== x.avant && lireNumero(x.avant!).fiche === x.n;
};
export const lireLiens = (v: unknown): Lien[] => (Array.isArray(v) ? v.filter(estLien).map(({ m, n, neufs, avant }) => ({ m, n, neufs, avant })) : []);
// « Annuler » : le lien qui porte l'un de ces numéros.
export const sansNumeros = (l: readonly Lien[], m: IdMatiere, numeros: readonly number[]): Lien[] => l.filter((x) => x.m !== m || !(numeros.includes(x.neufs) || numeros.includes(x.avant)));
const memeFicheAvant = (x: Lien, y: Lien): boolean => x.n === y.n && (lireNumero(x.avant).annee === ANNEE_ANCIENNE) === (lireNumero(y.avant).annee === ANNEE_ANCIENNE);
// Une fiche n'est jamais dans deux liens : le dernier choix remplace l'autre.
export const avecLien = (l: readonly Lien[], x: Lien): Lien[] => [...l.filter((y) => y.m !== x.m || !(lireNumero(y.neufs).fiche === lireNumero(x.neufs).fiche || memeFicheAvant(x, y))), x];
// Ce chapitre et l'autre fiche (`jumeau` : même numéro ; `proche` : titre proche) sont le même cours.
export function lienPour(c: Pick<Chapitre, 'matiere' | 'numero' | 'propre' | 'document'>, autre: { numero: number; propre?: number; edition: string }): Lien | null {
  const neuve = c.document.edition === ANNEE_COURANTE;
  if (neuve === (autre.edition === ANNEE_COURANTE)) return null;
  const [neufs, avant] = neuve ? [c.propre ?? c.numero, autre.numero] : [autre.propre ?? autre.numero, c.numero];
  return { m: c.matiere, n: lireNumero(avant).fiche, neufs, avant };
}

// Le numéro sous lequel le cours réuni est montré : le numéro simple pour deux fiches du même numéro, sinon celui de l'ancienne (ses cartes et ses séances).
export const numeroReuni = (x: Lien): number => x.montre ?? (x.neufs === x.n && !aDesVersions(x.m) ? x.neufs : x.avant);
export const numeroMontre = (l: readonly Lien[], m: IdMatiere, c: number): number => { const x = l.find((y) => y.m === m && (y.neufs === c || y.avant === c)); return x ? numeroReuni(x) : c; };
// Le numéro à garder dans la base pour ce qui vient d'une fiche de cette année-là : la même règle que pour une carte nouvelle (`pourLaBase`).
export const numeroPour = (l: readonly Lien[], m: IdMatiere, montre: number, edition: string | null): number => { const x = l.find((y) => y.m === m && numeroReuni(y) === montre); return !x || edition === null ? montre : edition === ANNEE_COURANTE ? x.neufs : estAvant(x, edition) ? x.avant : montre; };
const numeroCache = (x: Lien): number => (numeroReuni(x) === x.neufs ? x.avant : x.neufs);
const cle = (m: IdMatiere, c: number): string => generationVide(m, c).id;
// Un lien vers 2024-2025 ne range pas sous son numéro ce qui vient de 2025-2026 (biostatistique : les trois années d'un même cours).
const estAvant = (x: Lien, edition: string): boolean => edition !== ANNEE_COURANTE && (!aDesVersions(x.m) || (lireNumero(x.avant).annee === ANNEE_ANCIENNE) === (edition === ANNEE_ANCIENNE));
const editionDe = (f: FichierSuivi): string => (f.annee === 'ancienne' ? ANNEE_ANCIENNE : f.identification!.edition);

// ---- lecture ---------------------------------------------------------------------------------------------------------------------------
type Lignes<T> = ReadonlyMap<string, T>;
export function cartesVues(liens: readonly Lien[], cartes: Map<string, Carte>): Map<string, Carte> {
  if (!liens.length) return cartes;
  return new Map([...cartes].map(([id, c]) => { const n = numeroMontre(liens, c.matiere, c.chapitre); return [id, n === c.chapitre ? c : { ...c, chapitre: n }]; }));
}
export function generationsVues(liens: readonly Lien[], generations: Map<string, Generation>): Map<string, Generation> {
  if (!liens.length) return generations;
  const r = new Map(generations);
  for (const x of liens) {
    const autre = r.get(cle(x.m, numeroCache(x)));
    if (!autre) continue;
    r.delete(autre.id);
    const g = r.get(cle(x.m, numeroReuni(x)));
    const l = g ? (numeroReuni(x) === x.avant ? [g, autre] : [autre, g]) : [autre]; // 2025-2026 d'abord
    r.set(cle(x.m, numeroReuni(x)), {
      ...(g ?? autre), id: cle(x.m, numeroReuni(x)), chapitre: numeroReuni(x),
      faites: uniques(l.flatMap((y) => y.faites), cleFaite), lectures: Object.assign({}, ...l.map((y) => y.lectures)) as Generation['lectures'],
      bilans: l.flatMap((y) => y.bilans).sort((a, b) => a.date - b.date), manquantes: uniques(l.flatMap((y) => y.manquantes), cleManquante), travail: g?.travail ?? autre.travail,
    });
  }
  return r;
}

// ---- écriture --------------------------------------------------------------------------------------------------------------------------
// Ce qui a été lu ensemble est rendu à sa ligne : une carte garde son numéro, une carte nouvelle prend celui de l'année de sa fiche, et chaque page
// traitée va dans la génération de l'année de son fichier. Une ligne qui n'a pas changé n'est pas réécrite.
export function pourLaBase(ops: Op[], e: { liens: readonly Lien[]; cartes: Lignes<Carte>; generations: Lignes<Generation>; fichiers: readonly FichierSuivi[] }): Op[] {
  const lienDuNumero = (m: IdMatiere, c: number): Lien | undefined => e.liens.find((x) => x.m === m && numeroReuni(x) === c);
  const r = ops.flatMap((o): Op[] => {
    if (!('put' in o)) return [o];
    if (o.store === 'flashcards') {
      const c = o.put as unknown as Carte;
      const x = lienDuNumero(c.matiere, c.chapitre);
      const n = e.cartes.get(c.id)?.chapitre ?? (x && (c.source.edition === ANNEE_COURANTE ? x.neufs : estAvant(x, c.source.edition) ? x.avant : undefined)); // une carte déjà là ne change jamais de numéro
      return n === undefined || n === c.chapitre ? [o] : [{ store: o.store, put: { ...o.put, chapitre: n } }];
    }
    if (o.store !== 'generations') return [o];
    const g = o.put as unknown as Generation;
    const x = lienDuNumero(g.matiere, g.chapitre);
    return x ? repartir(g, x, e).map((y) => ({ store: o.store, put: y as unknown as Record<string, unknown> })) : [o];
  });
  return r.length === ops.length && r.every((o, i) => o === ops[i]) ? ops : r;
}
const cleFaite = (p: Generation['faites'][number]): string => [p.fichier, p.md5, p.page, p.partie].join(' ');
const cleManquante = (k: Generation['manquantes'][number]): string => [k.lot.fichier, k.page, k.cle].join(' ');
const uniques = <T>(l: T[], cleDe: (x: T) => string): T[] => [...new Map(l.map((x) => [cleDe(x), x])).values()];
function repartir(g: Generation, x: Lien, e: { generations: Lignes<Generation>; fichiers: readonly FichierSuivi[] }): Generation[] {
  const [montre, cache] = [numeroReuni(x), numeroCache(x)];
  const ici = e.generations.get(cle(x.m, montre)) ?? generationVide(x.m, montre);
  const autre = e.generations.get(cle(x.m, cache)) ?? generationVide(x.m, cache);
  const neufs = new Set(e.fichiers.filter((f) => f.identification?.edition === ANNEE_COURANTE).map((f) => f.id));
  const avant = new Set(e.fichiers.filter((f) => f.identification && !neufs.has(f.id) && estAvant(x, editionDe(f))).map((f) => f.id));
  // Ce qui est déjà noté dans une ligne y reste ; ce qui est nouveau va avec l'année de sa fiche.
  const partager = <T>(l: T[], dIci: T[], dAutre: T[], cleDe: (y: T) => string, fichierDe: (y: T) => string | null): [T[], T[]] => {
    const [a, b] = [new Set(dIci.map(cleDe)), new Set(dAutre.map(cleDe))];
    const nouveauCache = (y: T): boolean => { const f = fichierDe(y); return f !== null && (cache === x.neufs ? neufs : avant).has(f); };
    const dedans = (y: T): boolean => a.has(cleDe(y)) || b.has(cleDe(y));
    return [l.filter((y) => a.has(cleDe(y)) || (!dedans(y) && !nouveauCache(y))), l.filter((y) => b.has(cleDe(y)) || (!dedans(y) && nouveauCache(y)))];
  };
  const faites = partager(g.faites, ici.faites, autre.faites, cleFaite, (p) => p.fichier);
  const manquantes = partager(g.manquantes, ici.manquantes, autre.manquantes, cleManquante, (k) => k.lot.fichier);
  const bilans = partager(g.bilans, ici.bilans, autre.bilans, (b) => JSON.stringify(b), () => null);
  const lectures = partager(Object.entries(g.lectures), Object.entries(ici.lectures), Object.entries(autre.lectures), ([k]) => k, ([k]) => k.split(':')[0]!);
  const travailCache = !!autre.travail && !ici.travail;
  const n: [Generation, Generation][] = [
    [ici, { ...g, faites: faites[0], lectures: Object.fromEntries(lectures[0]), bilans: bilans[0], manquantes: manquantes[0], travail: travailCache ? null : g.travail }],
    [autre, { ...autre, faites: faites[1], lectures: Object.fromEntries(lectures[1]), bilans: bilans[1], manquantes: manquantes[1], travail: travailCache ? g.travail : g.travail && autre.travail }],
  ];
  return n.filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b)).map(([, b]) => b);
}
