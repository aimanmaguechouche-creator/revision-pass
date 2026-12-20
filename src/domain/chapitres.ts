// Fichiers du Drive suivi et chapitres en plusieurs parties (sections 6.4 et 6.5 bis). Un chapitre se recalcule toujours
// à partir des fichiers enregistrés (un calcul ne modifie jamais rien d'enregistré).
import type { Genre, Identification } from './fiches';
import type { Annee, IdMatiere } from './matieres';
import { ANNEE_COURANTE } from './matieres';
import { comparerFichiers, type InfoPage } from './pages';

export type Statut = 'range' | 'a-confirmer' | 'attente-gemini' | 'signale' | 'a-lire' | 'autre';
export interface VersionAncienne { md5: string | null; modifie: string; pages: InfoPage[] | null; archive: string | null; remplaceeLe: number }
// Enregistrement d'un fichier du Drive suivi (magasin « fichiers-drive », sauvegardé avec le contenu).
export interface FichierSuivi {
  id: string; // identifiant stable dans le site : le premier identifiant Drive vu (jamais changé, même si le fichier est redéposé)
  drive: string; // identifiant Drive actuel (celui du fichier visé pour un raccourci)
  canCopy: boolean | null; // le propriétaire autorise-t-il la copie (archive) ?
  nom: string;
  chemin: string;
  racine: string;
  md5: string | null;
  modifie: string;
  taille: number | null;
  genre: Genre;
  matiere: IdMatiere | null;
  annee: Annee | null;
  statut: Statut;
  raison: string | null; // pourquoi signalé, à confirmer, ou en attente
  identification: Identification | null;
  confirme: boolean; // rangement confirmé ou corrigé par moi
  lecture: 'texte' | 'gemini' | 'mixte' | null;
  modele: string | null; // modèle Gemini qui a lu la première page, s'il y en a eu un
  pages: InfoPage[] | null;
  couverture: boolean;
  disparu: number | null; // date de disparition du Drive suivi
  archive: string | null; // identifiant de la copie d'archive
  anciennes: VersionAncienne[]; // versions remplacées : rien n'est effacé (leurs flashcards restent rattachées, étape 16)
  ajoute: number;
}

export interface PartieChapitre { n: number; edition: string; fichier: string; debut: number; fin: number; nouvelles: number }
export interface Chapitre {
  cle: string;
  matiere: IdMatiere;
  numero: number;
  titre: string;
  document: { fichier: string; edition: string; pages: number };
  parties: PartieChapitre[];
  incomplete: boolean | null; // null : nombre total de parties inconnu
  editions: string[];
  remplaces: string[]; // fichiers remplacés par une version plus récente de la même partie
  aVerifier: string[];
}

const ordre = (f: FichierSuivi): [number, number, string] => [f.identification!.partie.fin ? 1e6 : f.identification!.partie.n ?? 0, f.pages?.length ?? 0, f.modifie];
const comparer = (a: FichierSuivi, b: FichierSuivi): number => {
  const [x, y] = [ordre(a), ordre(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]);
};

function partiesDUneEdition(fichiers: FichierSuivi[], edition: string): { parties: PartieChapitre[]; doc: FichierSuivi; remplaces: string[]; aVerifier: string[]; total: number | null; fin: boolean } {
  const tries = [...fichiers].sort(comparer);
  // Même partie déposée deux fois (nouvelle version) : la plus récente compte, l'autre est gardée comme remplacée.
  const parN = new Map<string, FichierSuivi>();
  const remplaces: string[] = [];
  for (const f of tries) {
    const p = f.identification!.partie;
    const cle = p.fin ? 'fin' : p.n !== null ? String(p.n) : `${f.pages?.length ?? 0}p`;
    const deja = parN.get(cle);
    if (deja && deja.modifie > f.modifie) { remplaces.push(f.id); continue; }
    if (deja) remplaces.push(deja.id);
    parN.set(cle, f);
  }
  const garde = tries.filter((f) => !remplaces.includes(f.id));
  const parties: PartieChapitre[] = [];
  const aVerifier: string[] = [];
  let prec: FichierSuivi | null = null;
  garde.forEach((f, k) => {
    const c = comparerFichiers(prec?.pages ?? null, f.pages ?? [], f.couverture);
    const n = f.identification!.partie.n ?? (prec ? (parties.at(-1)?.n ?? k) + 1 : 1);
    if (c.aVerifier) aVerifier.push(`${f.nom} : ${c.aVerifier}`);
    if (c.nouvelles.length) parties.push({ n, edition, fichier: f.id, debut: c.nouvelles[0]!, fin: c.nouvelles.at(-1)!, nouvelles: c.nouvelles.length });
    else if (prec) aVerifier.push(`${f.nom} : aucune page nouvelle par rapport au fichier précédent`);
    prec = f;
  });
  const doc = garde.reduce((a, b) => ((b.pages?.length ?? 0) >= (a.pages?.length ?? 0) ? b : a));
  // Les plages lues sur la couverture du fichier le plus complet comblent les parties sans fichier à elles (import d'une fiche déjà avancée).
  const plages = doc.identification!.plages;
  if (plages.length) {
    const avec = new Set(parties.map((p) => p.n));
    const derniere = parties.at(-1);
    for (const pl of plages) {
      const p = parties.find((x) => x.n === pl.n);
      if (p && p.fichier === doc.id && (p.debut !== pl.debut || p.fin !== pl.fin) && parties.length > 1) aVerifier.push(`partie ${pl.n} : pages ${p.debut}-${p.fin} trouvées, ${pl.debut}-${pl.fin} annoncées sur la couverture`);
      if (!avec.has(pl.n)) parties.push({ n: pl.n, edition, fichier: doc.id, debut: pl.debut, fin: pl.fin, nouvelles: pl.fin - pl.debut + 1 });
    }
    // Seul fichier : ses pages nouvelles sont tout le fichier ; la couverture dit lesquelles sont à la dernière partie.
    if (garde.length === 1 && derniere && plages.some((pl) => pl.n === derniere.n)) {
      const pl = plages.find((x) => x.n === derniere.n)!;
      derniere.debut = pl.debut;
      derniere.fin = pl.fin;
      derniere.nouvelles = pl.fin - pl.debut + 1;
    }
    parties.sort((a, b) => a.n - b.n);
  }
  const total = Math.max(0, ...garde.map((f) => f.identification!.partie.total ?? 0)) || null;
  return { parties, doc, remplaces, aVerifier, total, fin: garde.some((f) => f.identification!.partie.fin) };
}

export function construireChapitres(fichiers: FichierSuivi[]): Chapitre[] {
  const groupes = new Map<string, FichierSuivi[]>();
  for (const f of fichiers) {
    if (f.statut !== 'range' || f.genre !== 'fiche' || !f.identification || !f.matiere) continue;
    const cle = `${f.matiere}:${f.identification.numero}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), f]);
  }
  const chapitres: Chapitre[] = [];
  for (const [cle, liste] of groupes) {
    // La comparaison « pages nouvelles » se fait entre fichiers de la même année (section 6.5 bis).
    const editions = [...new Set(liste.map((f) => f.identification!.edition))].sort().reverse();
    const parEdition = editions.map((e) => ({ e, ...partiesDUneEdition(liste.filter((f) => f.identification!.edition === e), e) }));
    const recente = parEdition[0]!;
    // Tant qu'une partie n'a pas sa version de l'année, celle de l'année précédente est affichée.
    const parties = new Map<number, PartieChapitre>();
    for (const ed of [...parEdition].reverse()) for (const p of ed.parties) parties.set(p.n, p);
    const total = Math.max(0, ...parEdition.map((x) => x.total ?? 0)) || null;
    const fin = parEdition.some((x) => x.fin);
    const maxN = Math.max(0, ...parties.keys());
    const incomplete = fin ? false : total !== null ? maxN < total : null;
    chapitres.push({
      cle,
      matiere: liste[0]!.matiere!,
      numero: liste[0]!.identification!.numero,
      titre: recente.doc.identification!.titre,
      document: { fichier: recente.doc.id, edition: recente.e, pages: recente.doc.pages?.length ?? 0 },
      parties: [...parties.values()].sort((a, b) => a.n - b.n),
      incomplete,
      editions,
      remplaces: parEdition.flatMap((x) => x.remplaces),
      aVerifier: parEdition.flatMap((x) => x.aVerifier),
    });
  }
  return chapitres.sort((a, b) => a.matiere.localeCompare(b.matiere) || a.numero - b.numero);
}
export const estEditionCourante = (e: string): boolean => e === ANNEE_COURANTE;
export const sommaire = (c: Chapitre): string => c.parties.map((p) => `Partie ${p.n} : p. ${p.debut}-${p.fin}${p.edition !== c.document.edition ? ` (${p.edition})` : ''}`).join(' · ');
