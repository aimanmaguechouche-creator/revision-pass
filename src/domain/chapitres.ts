// Fichiers du Drive suivi et chapitres en plusieurs parties (sections 6.4 et 6.5 bis). Un chapitre se recalcule toujours
// à partir des fichiers enregistrés (un calcul ne modifie jamais rien d'enregistré).
import type { Couverture, Genre, Identification } from './fiches';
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
  // Ajoutés le 20/12/2026 (absents des fichiers enregistrés avant) :
  regles?: number; // version des règles de lecture qui ont rangé ce fichier : relu une fois quand elles sont corrigées
  couvGemini?: Couverture | null; // première page lue par Gemini, gardée pour ne jamais refaire l'appel
}

// etape : 1, 2, 3… quand une même partie arrive en plusieurs fichiers cumulatifs (« partie 2 Pages 1 a 6 », « … Pages 1 a 15 », « … FIN »)
export interface PartieChapitre { n: number; etape: number | null; edition: string; fichier: string; debut: number; fin: number; nouvelles: number }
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

// Ordre d'arrivée des fichiers d'un chapitre : par partie, la version « FIN » d'une partie après ses étapes, puis par longueur.
const ordre = (f: FichierSuivi): [number, number, number, string] => {
  const p = f.identification!.partie;
  return [p.n ?? (p.fin ? 1e6 : 0), p.fin ? 1 : 0, f.pages?.length ?? 0, f.modifie];
};
const comparer = (a: FichierSuivi, b: FichierSuivi): number => {
  const [x, y] = [ordre(a), ordre(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3].localeCompare(y[3]);
};

function partiesDUneEdition(fichiers: FichierSuivi[], edition: string): { parties: PartieChapitre[]; doc: FichierSuivi; remplaces: string[]; aVerifier: string[]; total: number | null; fin: boolean } {
  const tries = [...fichiers].sort(comparer);
  const parties: PartieChapitre[] = [];
  const aVerifier: string[] = [];
  const remplaces: string[] = [];
  const garde: FichierSuivi[] = [];
  let prec: FichierSuivi | null = null;
  for (const f of tries) {
    const avant = prec as FichierSuivi | null;
    const c = comparerFichiers(avant?.pages ?? null, f.pages ?? [], f.couverture);
    const nPrec = avant?.identification!.partie.n ?? null;
    const nF = f.identification!.partie.n;
    if (!c.nouvelles.length && avant) {
      // Rien de nouveau : la même partie redéposée (nouvelle version, copie, « FIN » sans page de plus). La plus récente compte.
      if (nF === null || nF === nPrec || f.identification!.partie.fin) {
        const [ancien, recent] = avant.modifie > f.modifie ? [f, avant] : [avant, f];
        remplaces.push(ancien.id);
        garde.splice(garde.indexOf(avant), 1, recent);
        for (const p of parties) if (p.fichier === avant.id) p.fichier = recent.id;
        prec = recent;
      } else {
        aVerifier.push(`${f.nom} : aucune page nouvelle par rapport au fichier précédent`);
        garde.push(f);
        prec = f;
      }
      continue;
    }
    if (c.aVerifier) aVerifier.push(`${f.nom} : ${c.aVerifier}`);
    const n = nF ?? (avant ? (parties.at(-1)?.n ?? 0) + 1 : 1);
    if (c.nouvelles.length) parties.push({ n, etape: null, edition, fichier: f.id, debut: c.nouvelles[0]!, fin: c.nouvelles.at(-1)!, nouvelles: c.nouvelles.length });
    garde.push(f);
    prec = f;
  }
  // Une partie arrivée en plusieurs fichiers cumulatifs : chaque fichier est une étape de cette partie (son CM, ses pages).
  for (const n of new Set(parties.map((p) => p.n))) {
    const memes = parties.filter((p) => p.n === n);
    if (memes.length > 1) memes.forEach((p, k) => { p.etape = k + 1; });
  }
  const doc = garde.reduce((a, b) => ((b.pages?.length ?? 0) >= (a.pages?.length ?? 0) ? b : a));
  // Les plages lues sur la couverture du fichier le plus complet comblent les parties sans fichier à elles (import d'une fiche déjà avancée).
  const plages = doc.identification!.plages;
  if (plages.length) {
    const avec = new Set(parties.map((p) => p.n));
    const derniere = parties.at(-1);
    for (const pl of plages) {
      const p = parties.find((x) => x.n === pl.n);
      if (p && p.fichier === doc.id && (p.debut !== pl.debut || p.fin !== pl.fin) && parties.length > 1) aVerifier.push(`partie ${pl.n} : pages ${p.debut}-${p.fin} trouvées, ${pl.debut}-${pl.fin} annoncées sur la couverture`);
      if (!avec.has(pl.n)) parties.push({ n: pl.n, etape: null, edition, fichier: doc.id, debut: pl.debut, fin: pl.fin, nouvelles: pl.fin - pl.debut + 1 });
    }
    // Seul fichier : ses pages nouvelles sont tout le fichier ; la couverture dit lesquelles sont à la dernière partie.
    if (garde.length === 1 && derniere && plages.some((pl) => pl.n === derniere.n)) {
      const pl = plages.find((x) => x.n === derniere.n)!;
      derniere.debut = pl.debut;
      derniere.fin = pl.fin;
      derniere.nouvelles = pl.fin - pl.debut + 1;
    }
    parties.sort((a, b) => a.n - b.n || (a.etape ?? 0) - (b.etape ?? 0));
  }
  const total = Math.max(0, ...tries.map((f) => f.identification!.partie.total ?? 0)) || null;
  return { parties, doc, remplaces, aVerifier, total, fin: tries.some((f) => f.identification!.partie.fin) };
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
    const parties = new Map<number, PartieChapitre[]>();
    for (const ed of [...parEdition].reverse()) for (const n of new Set(ed.parties.map((p) => p.n))) parties.set(n, ed.parties.filter((p) => p.n === n));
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
      parties: [...parties.values()].flat().sort((a, b) => a.n - b.n || (a.etape ?? 0) - (b.etape ?? 0)),
      incomplete,
      editions,
      remplaces: parEdition.flatMap((x) => x.remplaces),
      aVerifier: parEdition.flatMap((x) => x.aVerifier),
    });
  }
  return chapitres.sort((a, b) => a.matiere.localeCompare(b.matiere) || a.numero - b.numero);
}
export const estEditionCourante = (e: string): boolean => e === ANNEE_COURANTE;
export const sommaire = (c: Chapitre): string => c.parties.map((p) => `Partie ${p.n}${p.etape ? 'abcdefghijklmnopqrstuvwxyz'[p.etape - 1] ?? `.${p.etape}` : ''} : p. ${p.debut}-${p.fin}${p.edition !== c.document.edition ? ` (${p.edition})` : ''}`).join(' · ');
