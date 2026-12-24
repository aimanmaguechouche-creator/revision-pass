// Fichiers du Drive suivi et chapitres en plusieurs parties (sections 6.4 et 6.5 bis). Un chapitre se recalcule toujours
// à partir des fichiers enregistrés (un calcul ne modifie jamais rien d'enregistré).
import type { Couverture, Genre, Identification, Plage } from './fiches';
import type { Annee, IdMatiere } from './matieres';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, ANNEE_PRECEDENTE } from './matieres';
import { ecartHabituel, partRetrouvee, type InfoPage } from './pages';
import { lienDe, numeroReuni, type Lien } from './memeCours';
import { aDesVersions, avecChoix, choixPour, enSommeil, lireNumero, memesTitres, memeTitre, nomChapitre, numeroVersion, rangNumero, titreIdentique, titresProches, type ChoixVersion, type Occupation } from './versions';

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
  // Ajoutés à l'étape 5 (vidéos et fonds de schéma, sections 6.7, 7.2 et 7.4) : ce que j'ai saisi moi-même, jamais remplacé par la relecture du Drive.
  nomAffiche?: string | null; // nom lisible que je donne à une vidéo ou à un fond de schéma (ne vaut que dans le site)
  rattache?: number | null; // numéro du chapitre (de la même matière) auquel j'ai rattaché cette vidéo
  modelesRates?: { version: string; modeles: string[] }; // modèles Gemini qui ont mal lu la première page de cette version du fichier : plus rappelés pour elle
  dernierePartie?: number | null; // « C'est la seule partie (ou la dernière) » : le numéro de cette partie. Une partie suivante qui arrive passe avant.
}

// Fiche rangée dont le Drive a une nouvelle version que le site n'a pas encore pu lire : l'ancienne sert en attendant.
export const NOUVELLE_PAS_LUE = 'nouvelle version pas encore lue';
export const nouvellePasLue = (f: FichierSuivi): boolean => f.statut === 'range' && !!f.raison?.startsWith(NOUVELLE_PAS_LUE);

// etape : 1, 2, 3… quand une même partie arrive en plusieurs fichiers cumulatifs (« partie 2 Pages 1 a 6 », « … Pages 1 a 15 », « … FIN »).
// fichier : le fichier qui a apporté ces pages (sa version la plus récente) ; document : le fichier où elles sont lues, le plus
// complet qui les contient (debut, fin : pages dans ce document) ; suite : autres morceaux de la partie (« pages 14 à 20 + 24 à 31 »).
export interface PartieChapitre { n: number; etape: number | null; edition: string; fichier: string; document: string; debut: number; fin: number; nouvelles: number; suite?: { debut: number; fin: number }[] }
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
  // Biostatistique seulement (domain/versions.ts) :
  version?: string; // année du cours montré : la donnée à garder dans chaque ligne du tableau de suivi (étape 12)
  commun?: number; // numéro commun à toutes les versions du cours, pour ce qui ne dépend pas de la version (QCM, annales, carnet, vidéos)
  choix?: ChoixDuCours; // absent : une seule version, rien à choisir
  // Les autres matières (domain/memeCours.ts) :
  jumeau?: { numero: number; titre: string; edition: string; doute: boolean }; // l'autre année a une fiche du même numéro, d'un autre cours
  memeCours?: { numeros: number[]; neufs: string | null; avant: string | null }; // réunis par moi : titres de 2026-2027 et de 2025-2026
}
export interface ChoixDuCours {
  versions: { version: string; numero: number }[]; // la plus récente d'abord ; `numero` : le chapitre de ses cartes
  choisie: string | null; // null : pas encore choisie par moi
  numeroChoisi: number | null; // le numéro de ses cartes, connu même quand sa fiche n'est plus dans le site
  absente: string | null; // choisie, mais sa fiche n'est plus dans le site
  proposee: string | null; // 2026-2027 est arrivée après mon choix
  nouveaux: string[]; // les fichiers de 2026-2027
}

// Une page est « déjà connue » quand au moins cette part de ses suites de mots se retrouve dans un fichier précédent.
// Vrais fichiers : dans une même partie, 50 à 100 % pour une page reprise (même surlignée ou recoupée), 0 à 6 % pour une page
// nouvelle ; entre deux parties séparées d'un même chapitre, jusqu'à 40 % par hasard (vocabulaire et formules communs).
const SEUIL = 0.4;
const SEUIL_AUTRE_PARTIE = 0.6;
// Ordre d'arrivée des fichiers d'un chapitre : par partie, la version « FIN » après les étapes, puis par longueur, puis par date.
const ordre = (f: FichierSuivi): [number, number, number, string] => {
  const p = f.identification!.partie;
  return [p.n ?? 1e6, p.fin ? 1 : 0, f.pages?.length ?? 0, f.modifie]; // sans numéro de partie : après les parties numérotées
};
export const comparer = (a: FichierSuivi, b: FichierSuivi): number => {
  const [x, y] = [ordre(a), ordre(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3].localeCompare(y[3]);
};
interface Lu { f: FichierSuivi; sigs: (Set<string> | null)[]; tout: Set<string> }
// Contenu de chaque page (hors couverture) : sa signature, ou à défaut (fichier lu avant le 21/12/2026) son empreinte exacte.
function lirePagesDe(f: FichierSuivi): Lu {
  const sigs = (f.pages ?? []).map((p, i) => (i === 0 && f.couverture ? null : p.sig ? new Set(p.sig.split(' ')) : p.empreinte ? new Set([p.empreinte]) : null));
  const tout = new Set<string>();
  for (const x of sigs) if (x) for (const v of x) tout.add(v);
  return { f, sigs, tout };
}
const segments = (pos: number[]): { debut: number; fin: number }[] => {
  const r: { debut: number; fin: number }[] = [];
  for (const p of [...pos].sort((a, b) => a - b)) {
    const der = r.at(-1);
    if (der && p === der.fin + 1) der.fin = p;
    else r.push({ debut: p, fin: p });
  }
  return r;
};

// Plages annoncées sur la première page (« Partie 2 (pages 14 à 20 + 24 à 31) ») : numéros imprimés, situés dans le fichier par l'écart habituel
// entre numéro et position. null : aucune, ou hors du fichier. La partie que j'ai dite dernière va jusqu'à la fin du fichier.
// `sures` : situées par des numéros vraiment imprimés sur les pages.
function situer(f: FichierSuivi): { plages: Plage[]; sures: boolean } | null {
  const { plages } = f.identification!;
  const nb = f.pages?.length ?? 0;
  const bout = f.dernierePartie != null && plages.every((p) => p.n <= f.dernierePartie!) ? plages.map((p) => p.n).lastIndexOf(f.dernierePartie) : -1;
  const avecEcart = (e: number) => plages.map((pl, k) => ({ n: pl.n, debut: pl.debut + e, fin: k === bout ? nb : pl.fin + e })).filter((pl) => pl.debut >= 1 && pl.fin <= nb && pl.debut <= pl.fin);
  if (!plages.length) return null;
  // Écart introuvable ou plages qui débordent avec lui : les numéros annoncés sont pris comme positions.
  const l = avecEcart(ecartHabituel(f.pages ?? []));
  if (l.length === plages.length) return { plages: l, sures: (f.pages ?? []).some((p) => p.numero !== null) };
  const positions = avecEcart(0);
  return positions.length === plages.length ? { plages: positions, sures: false } : null;
}
// Pages sans texte (scannées) : la première page dit à quelle partie est chacune, quand le contenu ne peut pas le dire (moins de la moitié des
// pages ont du texte). Seulement pour les fichiers lus depuis les règles 6 (24/12/2026) : le découpage des fiches rangées avant ne change pas.
function annonceDesPages(f: FichierSuivi): { partie: (page: number) => number | undefined; sure: boolean } | null {
  const pages = (f.pages ?? []).slice(f.couverture ? 1 : 0);
  const s = (f.regles ?? 1) >= 6 && pages.filter((p) => p.sig ?? p.empreinte).length * 2 < pages.length ? situer(f) : null;
  if (!s || !s.plages.some((p) => p.n === f.identification!.partie.n) || s.plages.every((p) => p.n === f.identification!.partie.n)) return null;
  return { partie: (page) => s.plages.find((p) => page >= p.debut && page <= p.fin)?.n, sure: s.sures };
}

// Parties d'une édition, par le CONTENU des pages (section 6.5 bis) : chaque page d'un fichier est rattachée au premier fichier
// (dans l'ordre d'arrivée) qui la contient. Ainsi, des fichiers cumulatifs (chaque fichier reprend les précédents) comme des
// fichiers séparés (un fichier par partie, numéroté à partir de 1) donnent les bonnes plages ; les numéros imprimés ne servent pas.
function partiesDUneEdition(fichiers: FichierSuivi[], edition: string): { parties: PartieChapitre[]; doc: FichierSuivi; remplaces: string[]; aVerifier: string[]; total: number | null; fin: boolean; atteinte: number } {
  const lus = [...fichiers].sort(comparer).map(lirePagesDe);
  const aVerifier: string[] = [];
  // Origine de chaque page de chaque fichier : l'indice du premier fichier (parmi `parmi`) qui la contient ; null sans texte.
  const origine = (s: Set<string> | null, i: number, parmi: (j: number) => boolean): number | null => {
    if (!s) return null;
    for (let j = 0; j < i; j++) {
      if (!parmi(j)) continue;
      const memePartie = lus[j]!.f.identification!.partie.n === lus[i]!.f.identification!.partie.n;
      if (partRetrouvee(s, lus[j]!.tout) >= (memePartie ? SEUIL : SEUIL_AUTRE_PARTIE)) return j;
    }
    return i;
  };
  const origines = lus.map((l, i) => l.sigs.map((s) => origine(s, i, () => true)));
  // Partie de chaque fichier : lue sur la première page (ou le nom) ; sinon celle du fichier dont il reprend les pages.
  const numerotes = lus.some((l) => l.f.identification!.partie.n !== null);
  const partieDe: (number | null)[] = [];
  lus.forEach((l, i) => {
    const n = l.f.identification!.partie.n;
    if (n !== null || !numerotes) { partieDe.push(n); return; }
    const j = origines[i]!.find((x) => x !== null && x < i);
    partieDe.push(j !== undefined && j !== null ? partieDe[j]! : Math.max(0, ...partieDe.map((x) => x ?? 0)) + 1);
  });
  const groupe = (i: number): number => partieDe[i] ?? 0;
  lus.forEach((l, i) => {
    const o = origines[i]!;
    // Pages prises à une AUTRE partie : seulement si ce fichier reprend vraiment cette partie (au moins la moitié des pages de
    // son fichier le plus complet, toutes étapes comptées) ; sinon, ressemblance de hasard entre fichiers séparés : la page est
    // cherchée dans sa propre partie.
    for (const g of new Set(o.filter((x): x is number => x !== null && groupe(x) !== groupe(i)).map(groupe))) {
      const pagesAutre = Math.max(...lus.map((x, j) => (groupe(j) === g ? x.sigs.filter(Boolean).length : 0)));
      if (o.filter((x) => x !== null && groupe(x) === g).length * 2 < pagesAutre) o.forEach((x, k) => { if (x !== null && groupe(x) === g) o[k] = origine(l.sigs[k]!, i, (j) => groupe(j) === groupe(i)); });
    }
    // Une page sans texte (scannée, schéma seul) : entre deux pages venues du même fichier, elle vient de lui aussi. Sinon, par
    // la position : elle vient du fichier précédent tant que celui-ci a encore des pages à « rendre » (un fichier cumulatif
    // reprend les précédents dans l'ordre), au-delà elle est nouvelle (pages nouvelles scannées en fin de fichier).
    const debut = l.f.couverture ? 1 : 0;
    const pagesDe = (j: number): number => (j === i ? Infinity : lus[j]!.sigs.length - (lus[j]!.f.couverture ? 1 : 0));
    const annonce = annonceDesPages(l.f);
    const rienAComparer = !!annonce || (i === 0 && lus.slice(1).every((x) => annonceDesPages(x.f))); // les pages annoncées suffisent
    if (annonce) for (let k = debut; k < o.length; k++) {
      const n = o[k] === null ? annonce.partie(k + 1) : undefined;
      if (n === undefined) continue;
      const memes = lus.map((_, j) => j).filter((j) => j <= i && groupe(j) === n);
      o[k] = memes.find((j) => lus[j]!.sigs.length > k) ?? memes.at(-1) ?? i;
    }
    // Rien ne le prouve (ce fichier n'a peut-être que sa partie) : le site le dit, sinon des pages pourraient manquer sans que je le sache.
    if (annonce && !annonce.sure && lus.length > 1) aVerifier.push(`${l.f.nom} : pages sans texte ni numéro, parties situées seulement par la première page : plages à vérifier`);
    const pris = new Map<number, number>();
    for (const x of o.slice(debut)) if (x !== null) pris.set(x, (pris.get(x) ?? 0) + 1);
    for (let k = debut; k < o.length; k++) {
      if (o[k] !== null) continue;
      const avant = o.slice(debut, k).reverse().find((x) => x !== null) ?? null;
      const apres = o.slice(k + 1).find((x) => x !== null) ?? null;
      let choix: number;
      if (avant === null) choix = apres ?? i;
      else if (avant === apres || (pris.get(avant) ?? 0) < pagesDe(avant)) choix = avant;
      else choix = apres ?? i;
      o[k] = choix;
      pris.set(choix, (pris.get(choix) ?? 0) + 1);
    }
    const lisibles = l.sigs.slice(debut).filter(Boolean).length;
    // Seulement s'il y a quelque chose à comparer : une fiche courte en un seul fichier n'a aucune page « déjà vue » à chercher.
    if (lus.length > 1 && !rienAComparer && o.length - debut > 0 && lisibles < (o.length - debut) / 2) aVerifier.push(`${l.f.nom} : peu de pages avec du texte, impossible de reconnaître les pages déjà vues : plages à vérifier`);
  });
  // Règle de l'utilisateur (21/12/2026) : un fichier d'une autre partie qui a exactement les mêmes pages qu'une partie déjà
  // arrivée, sans aucune page nouvelle (« Partie2sur2 » = « Partie1sur2 » actualisé, passages en bleu), est la nouvelle
  // version de cette partie : le numéro le plus haut est gardé, l'ancien est remplacé. Les passages bleus : étape 16.
  const fusionnes: number[] = [];
  lus.forEach((l, i) => {
    const g = groupe(i);
    const o = origines[i]!.slice(l.f.couverture ? 1 : 0);
    if (!o.length || o.some((x) => x === null || groupe(x) === g) || lus.some((_, j) => j !== i && groupe(j) === g)) return;
    const autres = new Set(o.map((x) => groupe(x!)));
    if (autres.size !== 1) return;
    const cible = [...autres][0]!;
    const taille = Math.max(...lus.map((x, j) => (j !== i && groupe(j) === cible ? x.sigs.length - (x.f.couverture ? 1 : 0) : 0)));
    if (o.length !== taille) return; // pas les mêmes pages (moins ou plus) : règle habituelle
    partieDe[i] = cible === 0 ? null : cible;
    fusionnes.push(i);
  });
  // Document de chaque partie : son fichier le plus complet (le plus récent à longueur égale). Sans numéros : un seul document.
  const groupes = new Map<number, number[]>();
  lus.forEach((_, i) => { const k = groupe(i); groupes.set(k, [...(groupes.get(k) ?? []), i]); });
  const docs = [...groupes.values()].map((g) => g.reduce((a, b) => {
    const [x, y] = [lus[a]!.f, lus[b]!.f];
    const d = (y.pages?.length ?? 0) - (x.pages?.length ?? 0);
    const n = (y.identification!.partie.n ?? 0) - (x.identification!.partie.n ?? 0); // à longueur égale : le numéro le plus haut
    return d > 0 || (d === 0 && (n > 0 || (n === 0 && y.modifie >= x.modifie))) ? b : a;
  }));
  // Pages apportées par chaque fichier, situées dans le document qui les contient (la version la plus complète).
  const apport = new Map<number, { doc: number; pos: number[] }>();
  for (const d of docs) {
    const parFichier = new Map<number, number[]>();
    origines[d]!.forEach((o, k) => { if (o !== null && !(k === 0 && lus[d]!.f.couverture)) parFichier.set(o, [...(parFichier.get(o) ?? []), k + 1]); });
    for (const [o, pos] of parFichier) if (pos.length >= (apport.get(o)?.pos.length ?? 0)) apport.set(o, { doc: d, pos }); // le document qui en a le plus (le plus récent à égalité)
  }
  // Remplacé : un fichier dont le suivant de la même partie n'ajoute aucune page (même partie redéposée, corrigée ou renommée).
  const remplaces: string[] = [];
  for (const g of groupes.values()) g.forEach((i, k) => { const suivant = g[k + 1]; if (suivant !== undefined && !origines[suivant]!.includes(suivant)) remplaces.push(lus[i]!.f.id); });
  // Un document dont aucune page ne vient de sa partie : il ne fait que reprendre une autre partie.
  for (const [k, g] of groupes) {
    const d = docs[[...groupes.keys()].indexOf(k)]!;
    if (!origines[d]!.some((o) => o !== null && g.includes(o))) aVerifier.push(`${lus[d]!.f.nom} : aucune page nouvelle par rapport aux fichiers précédents`);
  }
  // Un fichier redéposé (remplacé) : c'est sa version la plus récente qui compte.
  const remplacant = (i: number): number => { const g = groupes.get(groupe(i))!; let k = g.indexOf(i); while (remplaces.includes(lus[g[k]!]!.f.id) && k + 1 < g.length) k++; return g[k]!; };
  let parties: PartieChapitre[] = [...apport].sort((a, b) => a[0] - b[0]).map(([o, { doc, pos }], k) => {
    const [premier, ...suite] = segments(pos);
    return { n: numerotes ? partieDe[o]! : k + 1, etape: null, edition, fichier: lus[remplacant(o)]!.f.id, document: lus[doc]!.f.id, debut: premier!.debut, fin: premier!.fin, nouvelles: pos.length, ...(suite.length ? { suite } : {}) };
  });
  // Le document affiché : celui de la dernière partie.
  const doc = lus[docs.reduce((a, b) => ((partieDe[b] ?? 0) >= (partieDe[a] ?? 0) ? b : a))]!.f;
  // Plages annoncées sur la première page. Un seul document : elles font foi ; sinon elles comblent les parties sans fichier.
  const situees = situer(doc)?.plages;
  if (situees) {
    const seul = docs.length === 1;
    const avec = new Set(parties.map((p) => p.n));
    if (seul) { const annoncees = new Set(situees.map((pl) => pl.n)); parties = parties.filter((p) => !annoncees.has(p.n)); }
    for (const n of [...new Set(situees.map((pl) => pl.n))]) {
      if (!seul && avec.has(n)) continue;
      const [premier, ...suite] = situees.filter((pl) => pl.n === n);
      parties.push({ n, etape: null, edition, fichier: doc.id, document: doc.id, debut: premier!.debut, fin: premier!.fin, nouvelles: situees.filter((pl) => pl.n === n).reduce((t, pl) => t + pl.fin - pl.debut + 1, 0),
        ...(suite.length ? { suite: suite.map((pl) => ({ debut: pl.debut, fin: pl.fin })) } : {}) });
    }
  } else if (doc.identification!.plages.length) aVerifier.push(`${doc.nom} : plages de la première page hors du fichier`);
  parties.sort((a, b) => a.n - b.n);
  // Une partie arrivée en plusieurs fichiers : chaque fichier est une étape de cette partie (son CM, ses pages).
  for (const n of new Set(parties.map((p) => p.n))) {
    const memes = parties.filter((p) => p.n === n);
    if (memes.length > 1) memes.forEach((p, k) => { p.etape = k + 1; });
  }
  const total = Math.max(0, ...lus.map((l) => l.f.identification!.partie.total ?? 0)) || null;
  // « FIN » termine le chapitre seulement sans numéro de partie (« partie 2 FIN » termine la partie 2, d'autres peuvent suivre).
  const fin = lus.some((l) => l.f.identification!.partie.fin && l.f.identification!.partie.n === null);
  // La partie annoncée par un fichier gardé comme nouvelle version (« 2sur2 ») est arrivée : la fiche n'est pas « incomplète ».
  const atteinte = Math.max(0, ...fusionnes.map((i) => lus[i]!.f.identification!.partie.n ?? 0));
  return { parties, doc, remplaces, aVerifier, total, fin, atteinte };
}

// Un chapitre, à partir de toutes ses fiches.
function unChapitre(matiere: IdMatiere, numero: number, liste: FichierSuivi[]): Chapitre {
  // La comparaison « pages nouvelles » se fait entre fichiers de la même année (section 6.5 bis).
  const editions = [...new Set(liste.map((f) => f.identification!.edition))].sort().reverse();
  const parEdition = editions.map((e) => ({ e, ...partiesDUneEdition(liste.filter((f) => f.identification!.edition === e), e) }));
  const recente = parEdition[0]!;
  // Tant qu'une partie n'a pas sa version de l'année, celle de l'année précédente est affichée.
  const parties = new Map<number, PartieChapitre[]>();
  for (const ed of [...parEdition].reverse()) for (const n of new Set(ed.parties.map((p) => p.n))) parties.set(n, ed.parties.filter((p) => p.n === n));
  const total = Math.max(0, ...parEdition.map((x) => x.total ?? 0)) || null;
  const fin = parEdition.some((x) => x.fin);
  const maxN = Math.max(0, ...parties.keys(), ...parEdition.map((x) => x.atteinte));
  const derniere = liste.some((f) => f.dernierePartie != null && f.dernierePartie >= maxN); // dit par moi : passe avant le nombre de parties annoncé
  const incomplete = fin || derniere ? false : total !== null ? maxN < total : null;
  return {
    cle: `${matiere}:${numero}`,
    matiere,
    numero,
    titre: recente.doc.identification!.titre,
    document: { fichier: recente.doc.id, edition: recente.e, pages: recente.doc.pages?.length ?? 0 },
    parties: [...parties.values()].flat().sort((a, b) => a.n - b.n || (a.etape ?? 0) - (b.etape ?? 0)),
    incomplete,
    editions,
    remplaces: parEdition.flatMap((x) => x.remplaces),
    aVerifier: parEdition.flatMap((x) => x.aVerifier),
  };
}
const estRangee = (f: FichierSuivi): boolean => f.statut === 'range' && f.genre === 'fiche' && !!f.identification && !!f.matiere;
const parNumero = (l: FichierSuivi[]): Map<number, FichierSuivi[]> => {
  const r = new Map<number, FichierSuivi[]>();
  for (const f of l) r.set(f.identification!.numero, [...(r.get(f.identification!.numero) ?? []), f]);
  return r;
};

// ---- biostatistique : plusieurs versions d'un même cours (domain/versions.ts) ------------------------------------------------------------
// L'année d'une fiche est celle de son dossier ; sans dossier d'année dans le chemin, celle de sa première page.
const estAncienne = (f: FichierSuivi): boolean => f.annee === 'ancienne' || (f.annee === null && f.identification!.edition === ANNEE_ANCIENNE);
const estActuelle = (f: FichierSuivi): boolean => f.identification!.edition === ANNEE_COURANTE;
const anneeDe = (l: FichierSuivi[]): string => (estActuelle(l[0]!) ? ANNEE_COURANTE : ANNEE_PRECEDENTE);
// Quel numéro de chapitre pour la fiche n° `n` de 2026-2027 (`neufs`) et pour celle de 2025-2026 (`avant`) ? Le même : un seul chapitre, que 2026-2027
// actualise partie par partie (section 6.5 bis). 2025-2026 garde le numéro simple ; 2026-2027 en a un à part si son titre est celui d'un autre
// cours. Un numéro qui a déjà des cartes (`occupes`) ou mon choix (`aMoi`) reste au même cours.
function numerotation(m: IdMatiere, tous: FichierSuivi[], occupes: Occupation[], aMoi: (l: FichierSuivi[], numero: number) => boolean, meme: (a: FichierSuivi[], b: FichierSuivi[], n: number) => boolean) {
  const occupants = (numero: number): string[] | undefined => occupes.find((x) => x.m === m && x.numero === numero)?.fichiers;
  // Numéro déjà pris par les fiches d'une année : à part si elle y a des cartes ou mon choix, simple si ses cartes ou mon choix y sont. null : libre.
  const attache = (l: FichierSuivi[], n: number): number | null => {
    if (!l.length) return null;
    const aPart = numeroVersion(anneeDe(l), n);
    if (occupants(aPart) || aMoi(l, aPart)) return aPart;
    return l.some((f) => occupants(n)?.includes(f.id)) || aMoi(l, n) ? n : null;
  };
  // Fiche seule, numéro libre : ses cartes y sont peut-être celles d'une fiche de l'autre année, retirée depuis, avec un autre titre.
  const prisParUnAutre = (l: FichierSuivi[], n: number): boolean => {
    const autres = tous.filter((f) => occupants(n)?.includes(f.id) && f.identification && estActuelle(f) !== estActuelle(l[0]!));
    return autres.length > 0 && !autres.some((f) => meme([f], l, n));
  };
  return (n: number, neufs: FichierSuivi[], avant: FichierSuivi[]): { neufs: number | null; avant: number | null } => {
    const [a, b] = [attache(neufs, n), attache(avant, n)];
    const seul = (l: FichierSuivi[], x: number | null): number | null => (l.length ? x ?? (prisParUnAutre(l, n) ? numeroVersion(anneeDe(l), n) : n) : null);
    if (!neufs.length || !avant.length) return { neufs: seul(neufs, a), avant: seul(avant, b) };
    const pareils = meme(neufs, avant, n);
    const numeroAvant = b ?? (a === n && !pareils ? numeroVersion(ANNEE_PRECEDENTE, n) : n);
    return { avant: numeroAvant, neufs: a ?? (numeroAvant === n && !pareils ? numeroVersion(ANNEE_COURANTE, n) : n) };
  };
}
interface Cours { numero: number; fiche: number; fichiers: FichierSuivi[]; titre: string }
function coursAVersions(m: IdMatiere, fichiers: FichierSuivi[], choix: ChoixVersion[], tous: FichierSuivi[], occupes: Occupation[]): { actif: Chapitre; autre: Chapitre | null }[] {
  const cours = (numero: number, l: FichierSuivi[]): Cours => ({ numero, fiche: lireNumero(numero).fiche, fichiers: l, titre: unChapitre(m, numero, l).titre });
  const miens = choix.filter((x) => x.m === m);
  const mien = (...numeros: number[]): ChoixVersion | undefined => miens.find((x) => numeros.some((n) => x.membres.includes(n)));
  const n0 = numerotation(m, tous, occupes, (l, k) => miens.some((x) => (k === lireNumero(k).fiche ? x.numero === k && x.version === anneeDe(l) : x.membres.includes(k))), (x, y, n) => memeTitre(cours(n, x).titre, cours(n, y).titre));
  const actuels = [...parNumero(fichiers.filter((f) => !estAncienne(f)))].flatMap(([n, l]) => {
    const [neufs, avant] = [l.filter(estActuelle), l.filter((f) => !estActuelle(f))];
    const x = n0(n, neufs, avant);
    return !neufs.length || !avant.length || x.neufs === x.avant ? [cours((neufs.length ? x.neufs : x.avant)!, l)] : [cours(x.avant!, avant), cours(x.neufs!, neufs)];
  });
  const anciens = [...parNumero(fichiers.filter(estAncienne))].map(([n, l]) => cours(numeroVersion(ANNEE_ANCIENNE, n), l.map((f) => ({ ...f, identification: { ...f.identification!, edition: ANNEE_ANCIENNE } }))));
  // Quelle fiche de 2024-2025 est le même cours ? Celle que j'ai déjà choisie, sinon le même numéro avec un titre qui correspond, sinon un titre
  // identique, unique des deux côtés, sous un autre numéro. Dans le doute, deux chapitres séparés.
  const paires = new Map<Cours, Cours>(); // actuel → ancien
  const pris = new Set<Cours>();
  const relier = (a: Cours | undefined, b: Cours | undefined): void => {
    if (!a || !b || pris.has(a) || pris.has(b)) return;
    const [x, y] = [mien(a.numero), mien(b.numero)];
    if (x && y && x !== y) return; // choisis chacun de leur côté
    paires.set(a, b);
    pris.add(a).add(b);
  };
  for (const x of miens) relier(actuels.find((c) => x.membres.includes(c.numero)), anciens.find((c) => x.membres.includes(c.numero)));
  for (const b of anciens) relier(actuels.find((a) => a.fiche === b.fiche && !pris.has(a) && memeTitre(a.titre, b.titre)), b);
  const libres = (l: Cours[], t: string): Cours[] => l.filter((c) => !pris.has(c) && titreIdentique(c.titre, t));
  for (const b of anciens) { const l = libres(actuels, b.titre); if (l.length === 1 && libres(anciens, b.titre).length === 1) relier(l[0], b); }

  const deux = new Set(paires.values());
  return [...actuels.map((a) => ({ a, b: paires.get(a) ?? null })), ...anciens.filter((b) => !deux.has(b)).map((b) => ({ a: null, b }))].map(({ a, b }) => {
    const c = mien(...[a, b].flatMap((x) => (x ? [x.numero] : [])));
    const [neufs, avant] = [a?.fichiers.filter(estActuelle) ?? [], a?.fichiers.filter((f) => !estActuelle(f)) ?? []];
    const versions = [...(neufs.length ? [{ version: ANNEE_COURANTE, numero: a!.numero }] : []), ...(avant.length ? [{ version: ANNEE_PRECEDENTE, numero: a!.numero }] : []), ...(b ? [{ version: ANNEE_ANCIENNE, numero: b.numero }] : [])];
    const version = versions.find((v) => v.version === c?.version)?.version ?? versions[0]!.version;
    const ancien = b && { ...unChapitre(m, b.numero, b.fichiers), version: ANNEE_ANCIENNE };
    const actuel = a && { ...unChapitre(m, a.numero, version === ANNEE_PRECEDENTE && avant.length ? avant : a.fichiers), version: version === ANNEE_ANCIENNE ? (neufs.length ? ANNEE_COURANTE : ANNEE_PRECEDENTE) : version };
    const [actif, autre] = version === ANNEE_ANCIENNE ? [ancien!, actuel] : [actuel!, ancien];
    const absente = c && !versions.some((v) => v.version === c.version) ? c.version : null;
    // Un vrai choix à montrer : 2024-2025 existe à côté, ou j'ai déjà choisi. Sinon, 2026-2027 actualise 2025-2026 sans rien demander, comme partout.
    const montrer = absente !== null || (versions.length > 1 && (!!b || !!c));
    const nouveaux = neufs.map((f) => f.id).sort();
    return { autre, actif: { ...actif, commun: a?.numero ?? actif.numero, ...(montrer ? { choix: {
      versions, choisie: c?.version ?? null, numeroChoisi: c?.numero ?? null, absente, nouveaux, proposee: c && version !== ANNEE_COURANTE && nouveaux.some((id) => !c.refus.includes(id)) ? ANNEE_COURANTE : null,
    } } : {}) } };
  });
}

// ---- les autres matières : jamais de choix de version, mais jamais deux cours mélangés (24/12/2026) ---------------------------------------
const titresDe = (l: FichierSuivi[]): string[] => l.map((f) => f.identification!.titre);
function coursSepares(m: IdMatiere, fichiers: FichierSuivi[], tous: FichierSuivi[], occupes: Occupation[], liens: readonly Lien[]): Chapitre[] {
  const numeros = numerotation(m, tous, occupes, () => false, (a, b) => memesTitres(titresDe(a), titresDe(b)));
  return [...parNumero(fichiers)].flatMap(([n, l]) => {
    const [neufs, avant] = [l.filter(estActuelle), l.filter((f) => !estActuelle(f))];
    const lien = lienDe(liens, m, n);
    // Le cas courant, sans rien comparer ; au-delà de 99, pas de numéro à part possible.
    if (n > 99 || ((!neufs.length || !avant.length) && !lien && !occupes.length)) return [unChapitre(m, n, l)];
    const x = numeros(n, neufs, avant);
    const reunis = !neufs.length || !avant.length || x.neufs === x.avant;
    if (lien) {
      const c = unChapitre(m, numeroReuni(lien), l);
      const titre = (y: FichierSuivi[]): string | null => (y.length ? unChapitre(m, n, y).titre : null);
      return [{ ...c, memeCours: { numeros: [lien.neufs, lien.avant], neufs: titre(neufs), avant: titre(avant) } }]; // toujours marqué, même quand une génération en cours occupe les deux fichiers
    }
    if (reunis) {
      const c = unChapitre(m, (x.neufs ?? x.avant)!, l);
      // Cartes faites sur les deux fiches quand elles étaient encore mélangées : les séparer déplacerait des cartes. Le site le dit, sans rien toucher.
      return [neufs.length && avant.length && !memesTitres(titresDe(neufs), titresDe(avant)) ? { ...c, aVerifier: [...c.aVerifier, `les fiches ${ANNEE_PRECEDENTE} et ${ANNEE_COURANTE} de ce numéro ont des titres différents, et des cartes viennent des deux : elles restent ensemble`] } : c];
    }
    const [a, b] = [unChapitre(m, x.avant!, avant), unChapitre(m, x.neufs!, neufs)];
    const doute = titresDe(neufs).some((t) => titresDe(avant).some((u) => titresProches(t, u)));
    const jumeau = (c: Chapitre): Chapitre['jumeau'] => ({ numero: c.numero, titre: c.titre, edition: c.document.edition, doute });
    return [{ ...a, jumeau: jumeau(b) }, { ...b, jumeau: jumeau(a) }];
  });
}

function construire(fichiers: FichierSuivi[], choix: ChoixVersion[], occupes: Occupation[], liens: readonly Lien[], toutes: boolean): Chapitre[] {
  const rangees = fichiers.filter(estRangee);
  const chapitres = [...new Set(rangees.map((f) => f.matiere!))].flatMap((m) => {
    const l = rangees.filter((f) => f.matiere === m);
    if (!aDesVersions(m)) return coursSepares(m, l, fichiers, occupes, liens);
    return coursAVersions(m, l, choix, fichiers, occupes).flatMap(({ actif, autre }) => (toutes && autre ? [actif, autre] : [actif]));
  });
  return chapitres.sort((a, b) => a.matiere.localeCompare(b.matiere) || rangNumero(a.numero) - rangNumero(b.numero));
}
// Les chapitres tels que je les vois : pour un cours qui a plusieurs versions, celle de ma fiche principale (la plus récente tant que rien n'est coché).
// `occupes` : les numéros qui ont déjà des cartes (domain/versions.ts) ; `liens` : « C'est le même cours » (domain/memeCours.ts).
export const construireChapitres = (fichiers: FichierSuivi[], choix: ChoixVersion[] = [], occupes: Occupation[] = [], liens: readonly Lien[] = []): Chapitre[] => construire(fichiers, choix, occupes, liens, false);
// Les deux versions de chaque cours, pour « Fiches rangées ».
export const toutesLesFiches = (fichiers: FichierSuivi[], choix: ChoixVersion[] = [], occupes: Occupation[] = [], liens: readonly Lien[] = []): Chapitre[] => construire(fichiers, choix, occupes, liens, true);
// L'année de ma fiche principale ; null si je n'ai rien coché, ou si elle n'est plus dans le site.
export const fichePrincipale = (c: Chapitre): string | null => (c.choix && !c.choix.absente ? c.choix.choisie : null);
// Tant que je n'ai pas coché de fiche principale, je peux lire chaque année : le chapitre exactement comme si je l'avais choisie, mais rien n'est
// choisi ni écrit. L'année d'une adresse : celle qui y est écrite, sinon celle du numéro (202403), sinon celle montrée par défaut.
export function anneeRegardee(c: Chapitre, n: number, version?: string): string | undefined {
  const x = c.choix;
  if (!x || fichePrincipale(c)) return c.version;
  return x.versions.find((v) => v.version === version)?.version ?? (n === c.numero ? c.version : x.versions.find((v) => v.numero === n)?.version ?? c.version);
}
export function regarder(fichiers: FichierSuivi[], choix: ChoixVersion[], occupes: Occupation[], liens: readonly Lien[], c: Chapitre, version: string | undefined): Chapitre {
  if (!c.choix || fichePrincipale(c) || !version || version === c.version) return c;
  const x = choixPour(choix, c, version);
  const vu = x && construire(fichiers, avecChoix(choix, x), occupes, liens, false).find((y) => y.matiere === c.matiere && y.numero === x.numero);
  return vu ? { ...vu, choix: c.choix } : c;
}
const aPourVersion = (c: Chapitre, m: IdMatiere, n: number): boolean => c.matiere === m && !!c.choix?.versions.some((v) => v.numero === n);
// En sommeil : par mon choix, ou parce que mon choix vaut maintenant aussi pour ce numéro (deux chapitres réunis par un titre corrigé).
export const endormi = (chapitres: Chapitre[], choix: readonly ChoixVersion[], m: IdMatiere, n: number): boolean =>
  enSommeil(choix, m, n) || (aDesVersions(m) && chapitres.some((c) => !!c.choix?.choisie && c.numero !== n && aPourVersion(c, m, n)));
// Plusieurs années et pas de fiche principale (ou elle n'est plus dans le site) : aucun appel à Gemini avant ma réponse, même pour une génération
// déjà commencée.
export const aChoisir = (chapitres: Chapitre[], m: IdMatiere, n: number): boolean => aDesVersions(m) && chapitres.some((c) => !!c.choix && !fichePrincipale(c) && aPourVersion(c, m, n));
// Le chapitre qui porte ce numéro, ou celui où il a été réuni par « C'est le même cours ».
export const chapitreNumero = (chapitres: Chapitre[], m: IdMatiere, n: number): Chapitre | undefined =>
  chapitres.find((c) => c.matiere === m && c.numero === n) ?? chapitres.find((c) => c.matiere === m && c.memeCours?.numeros.includes(n));
// Le chapitre d'une adresse, d'une vidéo ou d'une carte : le numéro d'une version en sommeil mène à celle qui est montrée.
export const trouverChapitre = (chapitres: Chapitre[], m: IdMatiere, n: number): Chapitre | undefined => chapitreNumero(chapitres, m, n) ?? chapitres.find((c) => aPourVersion(c, m, n));
// « 3. Titre », avec l'année quand deux chapitres ont le même numéro de fiche.
export function nomDuChapitre(chapitres: Chapitre[], m: IdMatiere, n: number): string {
  const c = chapitreNumero(chapitres, m, n);
  const numero = c?.numero ?? n;
  return `${nomChapitre(numero, c?.titre)}${c?.jumeau && !lireNumero(numero).annee ? ` (${c.document.edition})` : ''}`;
}
export const estEditionCourante = (e: string): boolean => e === ANNEE_COURANTE;
const plage = (d: number, f: number): string => (d === f ? `${d}` : `${d}-${f}`);
export const sommaire = (c: Chapitre): string => c.parties.map((p) => `Partie ${p.n}${p.etape ? 'abcdefghijklmnopqrstuvwxyz'[p.etape - 1] ?? `.${p.etape}` : ''} : p. ${[{ debut: p.debut, fin: p.fin }, ...(p.suite ?? [])].map((x) => plage(x.debut, x.fin)).join(' + ')}${p.edition !== c.document.edition ? ` (${p.edition})` : ''}`).join(' · ');
// Nombre de fichiers distincts qui portent les parties (un par partie quand les fichiers sont séparés).
export const nombreDeFichiers = (c: Chapitre): number => new Set(c.parties.map((p) => p.document)).size;
