// Fichiers du Drive suivi et chapitres en plusieurs parties (sections 6.4 et 6.5 bis). Un chapitre se recalcule toujours
// à partir des fichiers enregistrés (un calcul ne modifie jamais rien d'enregistré).
import type { Couverture, Genre, Identification, Plage } from './fiches';
import type { Generation } from './flashcards';
import type { Annee, IdMatiere } from './matieres';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, ANNEE_PRECEDENTE } from './matieres';
import { ecartHabituel, partRetrouvee, type InfoPage } from './pages';
import { numeroReuni, type Lien } from './memeCours';
import { aDesVersions, avecChoix, choixPour, enSommeil, lireNumero, memesTitres, memeTitre, nomChapitre, numeroVersion, rangNumero, ressemblance, titreIdentique, titresProches, type ChoixVersion, type Occupation } from './versions';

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
  juge?: string; // ouvert à cause de son nom (`Classement.ouvrir`) et pas reconnu comme fiche : pour quel contenu et quelle matière ; plus relu tant qu'ils ne changent pas
  verifie?: Verifie | null; // « C'est bon, j'ai vérifié » (27/12/2026), sur la fiche principale du chapitre : seul l'avertissement est masqué
}
// Ce que j'ai vérifié : les raisons (chaque nom de fichier remplacé par son identifiant, un fichier renommé ne change rien) et le contenu exact de tous les
// fichiers du chapitre. Un seul contenu, un seul fichier ou une seule raison de plus : l'avertissement revient.
export interface Verifie { raisons: string[]; fichiers: string[] }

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
  avis?: Verifie; // seulement avec un avertissement : ce qu'il faut enregistrer pour « C'est bon, j'ai vérifié »
  decoupage?: number; // 2026-2027 n'est pas découpée comme l'ancienne, dont des pages restent : le numéro de la dernière partie de 2026-2027
  // Numéros (domain/versions.ts). `numero` est celui de mes cartes : il ne change pas quand 2026-2027 remplace l'ancienne fiche.
  fiche?: number; // le numéro de fiche à montrer, quand celui de `numero` n'est pas le bon (fiche 5 devenue la fiche 4)
  homonyme?: true; // un autre chapitre montre le même numéro de fiche : l'année s'écrit
  numeros?: number[]; // les autres numéros qui mènent à ce chapitre
  propre?: number; // fiche 2026-2027 seule, montrée sous le numéro de mes anciennes cartes : son propre numéro
  version?: string; // année du cours montré : la donnée à garder dans chaque ligne du tableau de suivi (étape 12)
  commun?: number; // biostatistique : numéro commun à toutes les versions du cours, pour ce qui ne dépend pas de la version (QCM, annales, carnet, vidéos)
  choix?: ChoixDuCours; // absent : une seule année, rien à choisir ni à remplacer
  // « C'est le même cours ? » (domain/memeCours.ts) :
  jumeau?: AutreFiche; // l'autre année a une fiche du même numéro, d'un autre cours
  proche?: AutreFiche; // l'autre année a une fiche d'un autre numéro au titre proche
  memeCours?: { numeros: number[]; neufs: string | null; avant: string | null }; // réunis par moi : titres de 2026-2027 et de l'ancienne année
}
export interface AutreFiche { numero: number; propre?: number; titre: string; edition: string; doute: boolean }
export interface ChoixDuCours {
  versions: { version: string; numero: number }[]; // la plus récente d'abord ; `numero` : le chapitre de ses cartes
  principale: string | null; // la fiche principale : 2026-2027 dès qu'elle est là, sinon celle que j'ai cochée ; null : rien de coché
  remplace: string | null; // l'année que 2026-2027 remplace, partie par partie
  choisie: string | null; // mon choix parmi les anciennes années, retenu même quand 2026-2027 la remplace ; null : je n'ai rien coché
  numeroChoisi: number | null; // le numéro de ses cartes, connu même quand sa fiche n'est plus dans le site
  absente: string | null; // choisie, mais sa fiche n'est plus dans le site
  nouveaux: string[]; // les fichiers de 2026-2027
  aussi: number[]; // autres numéros de ce cours qui ont des cartes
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

// ---- 2026-2027 remplace l'ancienne année partie par partie (section 6.5 bis) ---------------------------------------------------------------
type Edition = { e: string } & ReturnType<typeof partiesDUneEdition>;
interface PageLue { p: PartieChapitre; page: number; sig: Set<string> | null }
const pagesDesParties = (l: PartieChapitre[], fichiers: FichierSuivi[]): PageLue[] => l.flatMap((p) => {
  const pages = fichiers.find((f) => f.id === p.document)?.pages ?? [];
  return [{ debut: p.debut, fin: p.fin }, ...(p.suite ?? [])].flatMap((s) => Array.from({ length: s.fin - s.debut + 1 }, (_, i) => { const sig = pages[s.debut + i - 1]?.sig; return { p, page: s.debut + i, sig: sig ? new Set(sig.split(' ')) : null }; }));
});
const dernierRang = <T>(l: T[], f: (x: T) => boolean): number => { let k = l.length - 1; while (k >= 0 && !f(l[k]!)) k--; return k; };
// Toutes les parties de cette année sont arrivées : l'ancienne ne complète plus rien.
function anneeComplete(ed: Edition, fichiers: FichierSuivi[]): boolean {
  const ns = new Set(ed.parties.map((p) => p.n));
  const toutes = (n: number): boolean => Array.from({ length: n }, (_, i) => i + 1).every((k) => ns.has(k));
  return ed.fin || (ed.total !== null && (ed.atteinte >= ed.total || toutes(ed.total)))
    || fichiers.some((f) => f.identification!.edition === ed.e && f.dernierePartie != null && f.dernierePartie >= Math.max(0, ed.atteinte, ...ns) && toutes(Math.min(f.dernierePartie, Math.max(1, ...ns))));
}
// Les parties qui restent de l'ancienne année. Quand les découpages ne correspondent pas, aucune page ne disparaît : la suite d'une partie remplacée
// par une plus courte est gardée (après la dernière page retrouvée ; sans texte, par le nombre de pages), et `decoupage` le dit.
function resteDeLAncienne(neuve: Edition, vieilles: PartieChapitre[], totalVieux: number | null, fichiers: FichierSuivi[]): { parties: PartieChapitre[]; decoupage: boolean } {
  const pages = pagesDesParties(neuve.parties, fichiers);
  const [ns, avant] = [new Set(neuve.parties.map((p) => p.n)), new Set(vieilles.map((p) => p.n))];
  const ou = (x: PageLue, n: number): number => (x.sig ? dernierRang(pages, (y) => y.sig !== null && partRetrouvee(x.sig!, y.sig) >= (y.p.n === n ? SEUIL : SEUIL_AUTRE_PARTIE)) : -1);
  const parties = [...neuve.parties];
  let ecart = false;
  for (const n of avant) {
    const siennes = pagesDesParties(vieilles.filter((p) => p.n === n), fichiers);
    const places = siennes.map((x) => ou(x, n));
    if (!ns.has(n)) { // pas encore remplacée : elle reste ; déjà reprise dans une autre partie de 2026-2027 ?
      const [vues, lisibles] = [places.filter((k) => k >= 0).length, siennes.filter((x) => x.sig).length];
      if (vues && vues >= Math.min(2, lisibles) && vues * 4 >= lisibles) ecart = true;
      parties.push(...vieilles.filter((p) => p.n === n));
      continue;
    }
    // Après la dernière page retrouvée, 2026-2027 a-t-elle au moins autant de pages ? Sinon, celles qui manquent restent.
    const der = dernierRang(places, (k) => k >= 0);
    const dans = der >= 0 ? pages[places[der]!]!.p.n : n;
    const suivent = pages.filter((x, k) => (der >= 0 ? k > places[der]! : true) && (x.p.n === dans || (x.p.n > dans && !avant.has(x.p.n)))).length;
    const manquent = siennes.slice(der + 1 + suivent);
    if (!manquent.length) continue;
    ecart = true;
    for (const p of new Set(manquent.map((x) => x.p))) {
      const [premier, ...suite] = segments(manquent.filter((x) => x.p === p).map((x) => x.page));
      parties.push({ n: dans, etape: 0, edition: p.edition, fichier: p.fichier, document: p.document, debut: premier!.debut, fin: premier!.fin, nouvelles: manquent.filter((x) => x.p === p).length, ...(suite.length ? { suite } : {}) });
    }
  }
  for (const n of new Set(parties.filter((p) => p.etape === 0).map((p) => p.n))) { let k = 0; parties.forEach((p, i) => { if (p.n === n) parties[i] = { ...p, etape: ++k }; }); }
  const reste = parties.length > neuve.parties.length;
  const sansNumero = fichiers.every((f) => f.identification!.edition !== neuve.e || f.identification!.partie.n === null);
  const nbVieux = Math.max(totalVieux ?? 0, ...avant);
  return { parties, decoupage: ecart || (reste && ((neuve.total !== null && neuve.total !== nbVieux) || Math.max(0, ...ns) > nbVieux || (sansNumero && nbVieux > 1))) };
}

// Un chapitre, à partir de toutes ses fiches.
function unChapitre(matiere: IdMatiere, numero: number, liste: FichierSuivi[]): Chapitre {
  // La comparaison « pages nouvelles » se fait entre fichiers de la même année (section 6.5 bis).
  const editions = [...new Set(liste.map((f) => f.identification!.edition))].sort().reverse();
  const parEdition: Edition[] = editions.map((e) => ({ e, ...partiesDUneEdition(liste.filter((f) => f.identification!.edition === e), e) }));
  const recente = parEdition[0]!;
  // Tant qu'une partie n'a pas sa version de l'année, celle de l'année précédente est affichée.
  const parNum = (l: Edition[]): PartieChapitre[] => { const r = new Map<number, PartieChapitre[]>(); for (const ed of [...l].reverse()) for (const n of new Set(ed.parties.map((p) => p.n))) r.set(n, ed.parties.filter((p) => p.n === n)); return [...r.values()].flat(); };
  const total = (l: Edition[]): number | null => Math.max(0, ...l.map((x) => x.total ?? 0)) || null;
  const neuve = recente.e === ANNEE_COURANTE && parEdition.length > 1;
  const complete = neuve && anneeComplete(recente, liste);
  const vues = complete ? [recente] : parEdition;
  const { parties, decoupage } = neuve && !complete ? resteDeLAncienne(recente, parNum(parEdition.slice(1)), total(parEdition.slice(1)), liste) : { parties: parNum(vues), decoupage: false };
  const annoncees = total(vues);
  const maxN = Math.max(0, ...parties.map((p) => p.n), ...vues.map((x) => x.atteinte));
  const derniere = liste.some((f) => f.dernierePartie != null && f.dernierePartie >= maxN); // dit par moi : passe avant le nombre de parties annoncé
  const incomplete = complete || derniere || vues.some((x) => x.fin) ? false : annoncees !== null ? maxN < annoncees : null;
  return {
    cle: `${matiere}:${numero}`,
    matiere,
    numero,
    titre: recente.doc.identification!.titre,
    document: { fichier: recente.doc.id, edition: recente.e, pages: recente.doc.pages?.length ?? 0 },
    parties: parties.sort((a, b) => a.n - b.n || (a.etape ?? 0) - (b.etape ?? 0)),
    incomplete,
    editions,
    remplaces: parEdition.flatMap((x) => x.remplaces),
    aVerifier: [...vues.flatMap((x) => x.aVerifier), ...(decoupage ? [`la fiche ${ANNEE_COURANTE} n'est pas découpée en parties comme celle de ${editions[1]} : des pages de ${editions[1]} sont gardées, vérifie qu'elles ne sont pas en double`] : [])],
    ...(decoupage ? { decoupage: Math.max(...recente.parties.map((p) => p.n)) } : {}),
  };
}
// L'avertissement que j'ai déjà vérifié n'est plus montré ; le reste du chapitre ne change jamais.
function sansVerifies(c: Chapitre, liste: FichierSuivi[]): Chapitre {
  if (!c.aVerifier.length) return c;
  const parNom = [...liste].sort((a, b) => b.nom.length - a.nom.length || (a.id < b.id ? -1 : 1));
  const avis: Verifie = { raisons: c.aVerifier.map((r) => parNom.reduce((t, f) => t.split(f.nom).join(f.id), r)), fichiers: liste.map((f) => `${f.id}:${f.md5 ?? f.modifie}`).sort() };
  const vu = liste.some(({ verifie: v }) => !!v && v.fichiers.join('\n') === avis.fichiers.join('\n') && avis.raisons.every((r) => v.raisons.includes(r)));
  return vu ? { ...c, aVerifier: [] } : { ...c, avis };
}
const estRangee = (f: FichierSuivi): boolean => f.statut === 'range' && f.genre === 'fiche' && !!f.identification && !!f.matiere;
const parNumero = (l: FichierSuivi[]): Map<number, FichierSuivi[]> => {
  const r = new Map<number, FichierSuivi[]>();
  for (const f of l) r.set(f.identification!.numero, [...(r.get(f.identification!.numero) ?? []), f]);
  return r;
};

// ---- un cours, plusieurs années (domain/versions.ts, domain/memeCours.ts) ------------------------------------------------------------------
// La fiche de cette année fait foi, dans toutes les matières : elle remplace l'ancienne, partie par partie, sous le numéro de chapitre de mes cartes.
// Même cours : titre identique, une seule fois dans chaque année (même sous un autre numéro) ; sinon même numéro et titres qui se correspondent ; sinon,
// seulement si je le dis. L'année d'une fiche est celle de son dossier ; sans dossier d'année dans le chemin, celle de sa première page.
const estAncienne = (f: FichierSuivi): boolean => f.annee === 'ancienne' || (f.annee === null && f.identification!.edition === ANNEE_ANCIENNE);
const estActuelle = (f: FichierSuivi): boolean => f.identification!.edition === ANNEE_COURANTE;
const anneeDe = (l: FichierSuivi[]): string => (estActuelle(l[0]!) ? ANNEE_COURANTE : ANNEE_PRECEDENTE);
const titresDe = (l: FichierSuivi[]): string[] => l.map((f) => f.identification!.titre);
// Quel numéro de chapitre pour la fiche n° `n` de 2026-2027 (`neufs`) et pour celle de 2025-2026 (`avant`) ? Le même pour un même cours. 2025-2026 garde
// le numéro simple ; 2026-2027 en a un à part si c'est un autre cours. Un numéro qui a déjà des cartes (`occupes`) ou mon choix (`aMoi`) reste au même
// cours ; `lies` : les numéros de mes « C'est le même cours ».
function numerotation(m: IdMatiere, tous: FichierSuivi[], occupes: Occupation[], lies: (l: FichierSuivi[], n: number) => number | undefined, aMoi: (l: FichierSuivi[], numero: number) => boolean, reserve: (n: number) => boolean, meme: (a: FichierSuivi[], b: FichierSuivi[]) => boolean) {
  const occupants = (numero: number): string[] | undefined => occupes.find((x) => x.m === m && x.numero === numero)?.fichiers;
  // Numéro déjà pris par les fiches d'une année : à part si elle y a des cartes ou mon choix, simple si ses cartes ou mon choix y sont. null : libre.
  const attache = (l: FichierSuivi[], n: number): number | null => {
    if (!l.length) return null;
    const lie = lies(l, n);
    if (lie !== undefined) return lie;
    const aPart = numeroVersion(anneeDe(l), n);
    if (occupants(aPart) || aMoi(l, aPart)) return aPart;
    // Ses cartes : faites sur l'un de ses fichiers, ou sur un autre fichier de la même fiche, sorti du rangement depuis.
    const sien = (id: string): boolean => l.some((f) => f.id === id) || tous.some((f) => f.id === id && f.matiere === m && f.identification?.numero === n && estActuelle(f) === estActuelle(l[0]!) && meme([f], l));
    return occupants(n)?.some(sien) || aMoi(l, n) ? n : null;
  };
  // Fiche seule, numéro libre : il est peut-être à une fiche de l'autre année, retirée depuis, avec un autre titre (ses cartes, ou un choix que j'ai fait).
  const prisParUnAutre = (l: FichierSuivi[], n: number): boolean => {
    const autres = tous.filter((f) => f.identification && estActuelle(f) !== estActuelle(l[0]!) && (occupants(n)?.includes(f.id) || (reserve(n) && f.matiere === m && !estAncienne(f) && f.identification.numero === n)));
    return autres.length > 0 && !autres.some((f) => meme([f], l));
  };
  const numeros = (n: number, neufs: FichierSuivi[], avant: FichierSuivi[], pareils: () => boolean): { neufs: number | null; avant: number | null } => {
    if (n > 99) return { neufs: neufs.length ? n : null, avant: avant.length ? n : null }; // pas de numéro à part possible
    const [a, b] = [attache(neufs, n), attache(avant, n)];
    const seul = (l: FichierSuivi[], x: number | null): number | null => (l.length ? x ?? (prisParUnAutre(l, n) ? numeroVersion(anneeDe(l), n) : n) : null);
    if (!neufs.length || !avant.length) return { neufs: seul(neufs, a), avant: seul(avant, b) };
    const numeroAvant = b ?? (a === n && !pareils() ? numeroVersion(ANNEE_PRECEDENTE, n) : n);
    return { avant: numeroAvant, neufs: a ?? (numeroAvant === n && !pareils() ? numeroVersion(ANNEE_COURANTE, n) : n) };
  };
  return { occupants, attache, numeros };
}

// Les fiches d'un même numéro et d'une même année.
interface Groupe { n: number; fichiers: FichierSuivi[]; titres: string[]; titre: string }
// Un cours : ses fiches de 2026-2027 (`n`), de 2025-2026 (`p`) et de 2024-2025 (`a`), chacune avec son numéro de chapitre.
interface Cours { n?: Groupe; p?: Groupe; a?: Groupe; lien?: Lien; nNeuf: number | null; nAvant: number | null; nAncien: number | null }
interface CoursMontre { x: Cours; actif: Chapitre; autres: Chapitre[] }

function coursDe(m: IdMatiere, fichiers: FichierSuivi[], choix: ChoixVersion[], tous: FichierSuivi[], occupes: Occupation[], mesLiens: readonly Lien[], toutes: boolean): { chapitres: Chapitre[]; liens: Lien[] } {
  const versions = aDesVersions(m);
  const groupes = (l: FichierSuivi[]): Map<number, Groupe> => new Map([...parNumero(l)].map(([n, x]) => [n, { n, fichiers: x, titres: titresDe(x), titre: versions ? unChapitre(m, n, x).titre : '' }]));
  const [anciennes, autres] = versions ? [fichiers.filter(estAncienne), fichiers.filter((f) => !estAncienne(f))] : [[], fichiers];
  const N = groupes(autres.filter(estActuelle));
  const P = groupes(autres.filter((f) => !estActuelle(f)));
  const A = groupes(anciennes.map((f) => ({ ...f, identification: { ...f.identification!, edition: ANNEE_ANCIENNE } })));
  const f = (g: Groupe | undefined): FichierSuivi[] => g?.fichiers ?? [];
  const memeCours = (x: Groupe, y: Groupe): boolean => (versions ? memeTitre(x.titre, y.titre) : memesTitres(x.titres, y.titres));
  const identiques = (x: string[], y: string[]): boolean => x.some((t) => y.some((u) => titreIdentique(t, u)));

  // ---- les numéros
  const miens = choix.filter((x) => x.m === m);
  const liens = mesLiens.filter((x) => x.m === m);
  const versAncien = (x: Lien): boolean => versions && lireNumero(x.avant).annee === ANNEE_ANCIENNE;
  const lieNeuf = (n: number): Lien | undefined => liens.find((x) => lireNumero(x.neufs).fiche === n);
  const lieAvant = (n: number): Lien | undefined => liens.find((x) => x.n === n && !versAncien(x));
  const { occupants, attache, numeros } = numerotation(m, tous, occupes, (l, n) => (estActuelle(l[0]!) ? lieNeuf(n)?.neufs : lieAvant(n)?.avant),
    (l, k) => miens.some((x) => (k === lireNumero(k).fiche ? x.numero === k && x.version === anneeDe(l) : x.membres.includes(k))),
    (n) => miens.some((x) => x.membres.includes(n)) || liens.some((x) => x.avant === n || x.neufs === n),
    (x, y) => (versions ? memeTitre(unChapitre(m, 1, x).titre, unChapitre(m, 1, y).titre) : memesTitres(titresDe(x), titresDe(y))));
  const tousLesN = [...new Set([...N.keys(), ...P.keys()])];
  const numeroter = (pareils: (n: number) => boolean) => new Map(tousLesN.map((n) => [n, numeros(n, f(N.get(n)), f(P.get(n)), () => pareils(n))]));
  const brut = numeroter((n) => memeCours(N.get(n)!, P.get(n)!));
  // Des cartes de ce numéro viennent déjà des deux années : elles restent ensemble, quels que soient les titres.
  const tenues = (n: number): boolean => { const [x, y] = [N.get(n), P.get(n)]; return !!x && !!y && (n > 99 || (attache(x.fichiers, n) !== null && attache(x.fichiers, n) === attache(y.fichiers, n))); };

  // ---- 2025-2026 et 2024-2025 (biostatistique) : celle que j'ai déjà choisie, sinon le même numéro avec un titre qui correspond, sinon un titre
  // identique, unique des deux côtés, sous un autre numéro. Dans le doute, deux chapitres séparés. Une fiche 2026-2027 n'y change rien.
  type Vieux = { p?: Groupe; a?: Groupe };
  const mien = (n: number | null | undefined): ChoixVersion | undefined => (n == null ? undefined : miens.find((x) => x.membres.includes(n)));
  const numAncien = (g: Groupe): number => numeroVersion(ANNEE_ANCIENNE, g.n);
  const vieux: Vieux[] = [...P.values()].map((p) => ({ p }));
  const libresA = new Set(A.values());
  const relier = (v: Vieux | undefined, a: Groupe | undefined): void => {
    if (!v?.p || !a || v.a || !libresA.has(a)) return;
    const [x, y] = [mien(brut.get(v.p.n)!.avant), mien(numAncien(a))];
    if (x && y && x !== y) return; // choisis chacun de leur côté
    v.a = a;
    libresA.delete(a);
  };
  if (versions) {
    for (const x of liens) if (versAncien(x) && tenues(lireNumero(x.neufs).fiche)) relier(vieux.find((v) => v.p!.n === lireNumero(x.neufs).fiche), A.get(x.n)); // réunie par moi à 2024-2025, sous le numéro que 2025-2026 a aussi
    for (const x of miens) relier(vieux.find((v) => x.membres.includes(brut.get(v.p!.n)!.avant!)), [...A.values()].find((a) => x.membres.includes(numAncien(a))));
    for (const a of A.values()) relier(vieux.find((v) => v.p!.n === a.n && !v.a && memeTitre(v.p!.titre, a.titre)), a);
    const seules = (t: string): Vieux[] => vieux.filter((v) => !v.a && titreIdentique(v.p!.titre, t));
    for (const a of A.values()) { const l = seules(a.titre); if (l.length === 1 && [...libresA].filter((y) => titreIdentique(y.titre, a.titre)).length === 1) relier(l[0], a); }
    for (const a of libresA) vieux.push({ a });
  }

  // ---- 2026-2027 et l'ancien cours qu'elle remplace
  const paires = new Map<Groupe, { v: Vieux; lien?: Lien }>();
  const pris = new Set<Vieux>();
  const remplacer = (n: Groupe | undefined, v: Vieux | undefined, lien?: Lien): void => { if (n && v && !paires.has(n) && !pris.has(v)) { paires.set(n, { v, ...(lien ? { lien } : {}) }); pris.add(v); } };
  const dePrecedente = (n: number): Vieux | undefined => vieux.find((v) => v.p?.n === n);
  for (const x of liens) remplacer(N.get(lireNumero(x.neufs).fiche), versAncien(x) ? vieux.find((v) => v.a?.n === x.n) ?? (tenues(lireNumero(x.neufs).fiche) ? dePrecedente(lireNumero(x.neufs).fiche) : undefined) : dePrecedente(x.n), x);
  for (const x of miens) if (x.version === ANNEE_COURANTE) remplacer([...N.values()].find((n) => brut.get(n.n)!.neufs === x.numero), vieux.find((v) => [v.p && brut.get(v.p.n)!.avant, v.a && numAncien(v.a)].some((k) => k != null && x.membres.includes(k)))); // ancien « Passer à 2026-2027 »
  // Ce numéro est à une autre fiche que j'ai cochée (sortie du rangement), et 2024-2025 a ses propres cartes : les réunir seul les endormirait. Le site propose.
  const endormirait = (n: Groupe, v: Vieux): boolean => { const [k, c] = [v.a && !v.p ? numAncien(v.a) : null, mien(brut.get(n.n)!.neufs)]; return k !== null && !!c && !!occupants(k) && !mien(k); };
  const titresDuCours = (v: Vieux): string[] => [...(v.p?.titres ?? []), ...(v.a?.titres ?? [])];
  for (const n of N.values()) {
    if (n.n > 99 || tenues(n.n) || lieNeuf(n.n)) continue;
    const l = vieux.filter((v) => identiques(n.titres, titresDuCours(v)));
    if (l.length === 1 && !endormirait(n, l[0]!) && !(l[0]!.p && (l[0]!.p.n > 99 || tenues(l[0]!.p.n) || lieAvant(l[0]!.p.n))) && [...N.values()].filter((y) => identiques(y.titres, titresDuCours(l[0]!))).length === 1) remplacer(n, l[0]);
  }
  for (const n of N.values()) {
    if (lieNeuf(n.n)) continue;
    const v = dePrecedente(n.n);
    if (v && (tenues(n.n) || memeCours(n, v.p!))) { if (!lieAvant(n.n)) remplacer(n, v); }
    else if (versions) remplacer(n, vieux.find((y) => y.a?.n === n.n && memeTitre(n.titre, y.a.titre) && !endormirait(n, y) && !(y.p && (lieAvant(y.p.n) || tenues(y.p.n))))); // même si une fiche 2025-2026 d'un autre titre porte ce numéro
  }
  const num = numeroter((n) => { const v = paires.get(N.get(n)!)?.v; return !!v && v.p === P.get(n); });
  const cours: Cours[] = [...vieux.map((v): Cours => {
    const [n, y] = [...paires].find(([, z]) => z.v === v) ?? [];
    const lien = y?.lien ?? (n ? undefined : liens.find((x) => (versAncien(x) ? v.a?.n : v.p?.n) === x.n)); // l'autre fiche n'est plus là : le lien vaut toujours
    return { ...v, ...(n ? { n } : {}), ...(lien ? { lien } : {}), nNeuf: n ? num.get(n.n)!.neufs : null, nAvant: v.p ? num.get(v.p.n)!.avant : null, nAncien: v.a ? numAncien(v.a) : null };
  }), ...[...N.values()].filter((n) => !paires.has(n)).map((n): Cours => ({ n, ...(lieNeuf(n.n) ? { lien: lieNeuf(n.n)! } : {}), nNeuf: num.get(n.n)!.neufs, nAvant: null, nAncien: null }))];

  // ---- ce qui est montré
  const proprietaire = new Map<number, Cours>();
  for (const x of cours) for (const k of [x.nAvant, x.nAncien, x.nNeuf]) if (k !== null && !proprietaire.has(k)) proprietaire.set(k, x);
  const deLAnnee = new Set(tous.filter((y) => y.identification && estActuelle(y)).map((y) => y.id)); // les fichiers 2026-2027, même sortis du rangement
  const liensVus: Lien[] = [];
  const montrer = (x: Cours): CoursMontre => {
    const { n, p, a, lien } = x;
    // Mon choix pour ce cours. Celui d'un autre cours, dont ce numéro faisait partie avant un titre corrigé, ne compte pas.
    const c = [x.nAvant, x.nAncien, x.nNeuf].map(mien).find((y) => y && (proprietaire.get(y.numero) ?? x) === x);
    const nouveaux = f(n).map((y) => y.id).sort();
    const refusee = !!n && !!c && c.version !== ANNEE_COURANTE && nouveaux.every((id) => c.refus.includes(id));
    const partage = n !== undefined && x.nNeuf === x.nAvant;
    const seulesNeuves = partage && !!occupants(x.nNeuf!)?.every((id) => deLAnnee.has(id)); // 2025-2026 arrivée après elle : ce numéro n'a que les cartes de 2026-2027
    const reuni = lien && numeroReuni(lien);
    // L'ancienne année qui complète 2026-2027 : ma fiche principale d'avant ; sans choix, celle qui est seule à avoir des cartes, sinon la plus récente.
    const aDesCartes = (k: number | null): boolean => k !== null && !!occupants(k)?.some((id) => !deLAnnee.has(id)); // les siennes : celles de 2026-2027 ne comptent pas
    const seulement = (k: number | null, autre: number | null): boolean => aDesCartes(k) && !aDesCartes(autre);
    const base = a && (c ? c.numero === x.nAncien || !p : !p || seulement(x.nAncien, x.nAvant)) ? { l: a, version: ANNEE_ANCIENNE, numero: x.nAncien! } : p ? { l: p, version: ANNEE_PRECEDENTE, numero: x.nAvant! } : null;
    const simple = lien && !versions && lireNumero(lien.neufs).fiche === lien.n; // réunis avant le 24/12/2026 : le numéro simple
    // Revenir moi-même à 2026-2027 : sous le numéro où sont ses cartes, sinon celui de ma fiche principale.
    const deNeuves = (k: number | null): boolean => k !== null && !!occupants(k)?.some((id) => deLAnnee.has(id));
    const depuis = simple ? reuni! : base?.numero ?? reuni ?? x.nNeuf;
    const numeroNeuf = !refusee ? c?.numero ?? depuis : [c.numero, partage ? x.nNeuf : null, x.nAvant, x.nAncien].find(deNeuves) ?? (simple || proprietaire.get(c.numero) !== x ? depuis : c.numero);
    const v = [...(n ? [{ version: ANNEE_COURANTE, numero: numeroNeuf! }] : []), ...(p ? [{ version: ANNEE_PRECEDENTE, numero: lien && !n ? reuni! : x.nAvant! }] : []), ...(a ? [{ version: ANNEE_ANCIENNE, numero: x.nAncien! }] : [])];
    const version = n && !refusee ? ANNEE_COURANTE : v.find((y) => y.version === c?.version)?.version ?? v[0]!.version;
    const numero = v.find((y) => y.version === version)!.numero;
    const neuve = version === ANNEE_COURANTE;
    const l = neuve ? [...f(n), ...f(base?.l)] : version === ANNEE_ANCIENNE ? f(a) : f(p);
    const absente = c && !(n && !refusee) && !v.some((y) => y.version === c.version) ? c.version : null;
    const montre = unChapitre(m, numero, neuve ? enOrdre(l) : l);

    // Les cartes d'un autre numéro, montrées avec celles-ci : par mon « C'est le même cours », ou parce que 2026-2027 a repris une fiche d'un autre numéro.
    if (lien && (neuve || !n)) liensVus.push({ ...lien, avant: numero === lien.neufs ? lien.avant : numero, montre: numero });
    else if (neuve && x.nNeuf !== numero && (!partage || seulesNeuves)) liensVus.push({ m, n: lireNumero(numero).fiche, neufs: x.nNeuf!, avant: numero, montre: numero });
    const connus = new Set([numero, ...v.map((y) => y.numero)]);
    const plus = [...new Set([x.nNeuf, x.nAvant, x.nAncien, lien?.neufs, lien?.avant])].filter((k): k is number => k != null && !connus.has(k));
    const titre = (g: Groupe | undefined): string | null => (g ? unChapitre(m, g.n, g.fichiers).titre : null);
    const { annee, fiche } = lireNumero(numero);
    const actif: Chapitre = {
      ...montre,
      // Cartes faites sur les deux fiches quand elles étaient encore mélangées : les séparer déplacerait des cartes. Le site le dit, sans rien toucher.
      ...(neuve && partage && base?.version === ANNEE_PRECEDENTE && !lien && !memeCours(n!, p!) && !identiques(n!.titres, p!.titres) ? { aVerifier: [...montre.aVerifier, `les fiches ${ANNEE_PRECEDENTE} et ${ANNEE_COURANTE} de ce numéro ont des titres différents, et des cartes viennent des deux : elles restent ensemble`] } : {}),
      ...(neuve && (fiche !== n!.n || (annee !== null && annee !== ANNEE_COURANTE)) ? { fiche: n!.n } : {}),
      ...(plus.length ? { numeros: plus } : {}),
      ...(n && !p && !a && !lien && x.nNeuf !== numero ? { propre: x.nNeuf! } : {}),
      ...(versions || v.length > 1 || absente !== null ? { version } : {}),
      ...(versions ? { commun: x.nAvant ?? x.nNeuf ?? numero } : {}),
      ...(v.length > 1 || absente !== null ? { choix: {
        versions: v, principale: n && !refusee ? ANNEE_COURANTE : absente ? null : c?.version ?? null, remplace: neuve ? base?.version ?? null : null,
        choisie: c?.version ?? null, numeroChoisi: c?.numero ?? null, absente, nouveaux, aussi: plus.filter((k) => occupants(k)),
      } } : {}),
      ...(lien && (neuve || !n) ? { memeCours: { numeros: [lien.neufs, lien.avant], neufs: titre(n), avant: titre(versAncien(lien) ? a : p) } } : {}),
    };
    // Les années qui ne sont pas montrées, chacune sous son propre numéro (« Fiches rangées », réglages).
    const reste: Chapitre[] = [];
    const ajouter = (k: number | null, y: FichierSuivi[], annee: string): void => { if (toutes && k !== null && y.length && k !== numero && !reste.some((z) => z.numero === k)) reste.push({ ...sansVerifies(unChapitre(m, k, y), y), ...(versions || v.length > 1 ? { version: annee } : {}) }); };
    if (!neuve) { if (partage) ajouter(x.nNeuf, enOrdre([...f(n), ...f(p)]), ANNEE_COURANTE); else ajouter(x.nNeuf, f(n), ANNEE_COURANTE); }
    if (!lien || !neuve) ajouter(x.nAvant, f(p), ANNEE_PRECEDENTE);
    ajouter(x.nAncien, f(a), ANNEE_ANCIENNE);
    return { x, actif: sansVerifies(actif, l), autres: reste };
  };
  const rang = new Map(fichiers.map((y, i) => [y.id, i])); // l'ordre d'enregistrement, comme si les années n'avaient jamais été séparées
  const enOrdre = (l: FichierSuivi[]): FichierSuivi[] => [...l].sort((y, z) => rang.get(y.id)! - rang.get(z.id)!);
  const montres = cours.map(montrer);
  // Réunies par moi, et plus aucune fiche rangée de ce cours : leurs cartes restent ensemble.
  for (const x of liens) if (!cours.some((y) => y.lien === x) && !proprietaire.has(x.neufs)) { const c = [mien(x.avant), mien(x.neufs)].find((y) => y && !proprietaire.has(y.numero)); liensVus.push(c ? { ...x, avant: c.numero === x.neufs ? x.avant : c.numero, montre: c.numero } : x); }

  // ---- « C'est le même cours ? » : jamais réuni sans ma réponse
  const autreFiche = (y: CoursMontre, doute: boolean): AutreFiche => ({ numero: y.actif.numero, ...(y.actif.propre === undefined ? {} : { propre: y.actif.propre }), titre: y.actif.titre, edition: y.actif.document.edition, doute });
  const seuls = montres.filter(({ x }) => !x.lien && !(x.n && (x.p || x.a)));
  const [neufs, vieilles] = [seuls.filter(({ x }) => x.n), seuls.filter(({ x }) => !x.n)];
  const titres = ({ x }: CoursMontre): string[] => [...(x.n?.titres ?? []), ...(x.p?.titres ?? []), ...(x.a?.titres ?? [])];
  for (const y of neufs) {
    const z = vieilles.find(({ x }) => x.p?.n === y.x.n!.n) ?? vieilles.find(({ x }) => !x.p && x.a!.n === y.x.n!.n);
    if (!z) continue;
    const doute = titres(y).some((t) => titres(z).some((u) => titresProches(t, u)));
    [y.actif.jumeau, z.actif.jumeau] = [autreFiche(z, doute), autreFiche(y, doute)];
  }
  const candidats = neufs.flatMap((y) => vieilles.filter((z) => z.actif.jumeau?.numero !== y.actif.numero).map((z) => ({ y, z, note: Math.max(0, ...titres(y).flatMap((t) => titres(z).map((u) => ressemblance(t, u)))), ecart: Math.abs(y.x.n!.n - (z.x.p ?? z.x.a)!.n) }))).filter((k) => k.note >= 0.5).sort((k, q) => q.note - k.note || k.ecart - q.ecart);
  for (const { y, z } of candidats) if (!y.actif.proche && !z.actif.proche) [y.actif.proche, z.actif.proche] = [autreFiche(z, true), autreFiche(y, true)];
  // Une fiche seule dont l'homonyme est montré sous un autre numéro : plus rien à distinguer, l'année ne s'écrit pas.
  for (const { x, actif } of montres) if (x.n && !x.p && !x.a && !actif.fiche && lireNumero(actif.numero).annee && (P.has(x.n.n) || A.has(x.n.n)) && !montres.some((y) => y.actif !== actif && ficheDe(y.actif) === x.n!.n)) actif.fiche = x.n.n;
  for (const { actif: c } of montres) for (const { actif: d } of montres) if (c !== d && ficheDe(c) === ficheDe(d) && (c.fiche !== undefined || d.fiche !== undefined)) c.homonyme = true;
  return { chapitres: montres.flatMap(({ actif, autres: l }) => [actif, ...l]), liens: liensVus.sort((y, z) => y.neufs - z.neufs) };
}

function construire(fichiers: FichierSuivi[], choix: ChoixVersion[], occupes: Occupation[], liens: readonly Lien[], toutes: boolean): { chapitres: Chapitre[]; liens: Lien[] } {
  const rangees = fichiers.filter(estRangee);
  const l = [...new Set([...rangees.map((f) => f.matiere!), ...liens.map((x) => x.m)])].map((m) => coursDe(m, rangees.filter((f) => f.matiere === m), choix, fichiers, occupes, liens, toutes));
  return { chapitres: l.flatMap((x) => x.chapitres).sort((a, b) => a.matiere.localeCompare(b.matiere) || rangDe(a) - rangDe(b)), liens: l.flatMap((x) => x.liens) };
}
// Le numéro de fiche à écrire à l'écran et dans les consignes : jamais le numéro de chapitre brut.
export const ficheDe = (c: Pick<Chapitre, 'numero' | 'fiche'>): number => c.fiche ?? lireNumero(c.numero).fiche;
export const rangDe = (c: Pick<Chapitre, 'numero' | 'fiche'>): number => rangNumero(c.fiche === undefined ? c.numero : numeroVersion(ANNEE_COURANTE, c.fiche));
// Les chapitres tels que je les vois : la fiche de cette année quand elle est là, sinon celle de ma fiche principale (la plus récente tant que rien n'est
// coché). `occupes` : les numéros qui ont déjà des cartes ; `liens` : « C'est le même cours ». Rendus aussi : les liens qui valent pour la lecture des
// cartes, les miens et ceux que 2026-2027 crée en remplaçant une fiche d'un autre numéro.
export const construireCours = (fichiers: FichierSuivi[], choix: ChoixVersion[] = [], occupes: Occupation[] = [], liens: readonly Lien[] = []): { chapitres: Chapitre[]; liens: Lien[] } => construire(fichiers, choix, occupes, liens, false);
export const construireChapitres = (fichiers: FichierSuivi[], choix: ChoixVersion[] = [], occupes: Occupation[] = [], liens: readonly Lien[] = []): Chapitre[] => construire(fichiers, choix, occupes, liens, false).chapitres;
// Toutes les années de chaque cours, pour « Fiches rangées ».
export const toutesLesFiches = (fichiers: FichierSuivi[], choix: ChoixVersion[] = [], occupes: Occupation[] = [], liens: readonly Lien[] = []): Chapitre[] => construire(fichiers, choix, occupes, liens, true).chapitres;
// L'année de ma fiche principale : 2026-2027 dès qu'elle est là, sinon celle que j'ai cochée ; null si rien n'est coché, ou si elle n'est plus dans le site.
export const fichePrincipale = (c: Chapitre): string | null => c.choix?.principale ?? null;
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
  const vu = x && construire(fichiers, avecChoix(choix, x), occupes, liens, false).chapitres.find((y) => y.matiere === c.matiere && y.numero === x.numero);
  return vu ? { ...vu, choix: c.choix } : c;
}
const aPourVersion = (c: Chapitre, m: IdMatiere, n: number): boolean => c.matiere === m && !!c.choix?.versions.some((v) => v.numero === n);
// En sommeil : par mon choix, ou parce que mon choix vaut maintenant aussi pour ce numéro (deux chapitres réunis par un titre corrigé). Un chapitre
// montré n'est jamais en sommeil, sauf si ma fiche principale n'est plus dans le site : la question est alors posée.
export const endormi = (chapitres: Chapitre[], choix: readonly ChoixVersion[], m: IdMatiere, n: number): boolean =>
  (enSommeil(choix, m, n) || chapitres.some((c) => !!c.choix?.choisie && c.numero !== n && aPourVersion(c, m, n))) && !chapitres.some((c) => c.matiere === m && c.numero === n && !c.choix?.absente);
// Plusieurs années et pas de fiche principale (ou elle n'est plus dans le site) : aucun appel à Gemini avant ma réponse, même pour une génération
// déjà commencée.
export const aChoisir = (chapitres: Chapitre[], m: IdMatiere, n: number): boolean => chapitres.some((c) => !!c.choix && !fichePrincipale(c) && aPourVersion(c, m, n));
// Le chapitre qui porte ce numéro, ou celui où il a été réuni (« C'est le même cours », fiche d'un autre numéro reprise par 2026-2027).
export const chapitreNumero = (chapitres: Chapitre[], m: IdMatiere, n: number): Chapitre | undefined =>
  chapitres.find((c) => c.matiere === m && c.numero === n) ?? chapitres.find((c) => c.matiere === m && (c.memeCours?.numeros.includes(n) || c.numeros?.includes(n)));
// Le chapitre d'une adresse, d'une vidéo ou d'une carte : le numéro d'une version en sommeil mène à celle qui est montrée.
export const trouverChapitre = (chapitres: Chapitre[], m: IdMatiere, n: number): Chapitre | undefined => chapitreNumero(chapitres, m, n) ?? chapitres.find((c) => aPourVersion(c, m, n));
// « 3. Titre », avec l'année quand deux chapitres montrent le même numéro de fiche.
export function nomDuChapitre(chapitres: Chapitre[], m: IdMatiere, n: number): string {
  const c = chapitreNumero(chapitres, m, n);
  if (!c) return nomChapitre(n);
  const annee = c.fiche === undefined && lireNumero(c.numero).annee;
  return `${nomChapitre(c.fiche ?? c.numero, c.titre)}${!annee && (c.jumeau || c.homonyme) ? ` (${c.document.edition})` : ''}`;
}
// ---- « Fiche 2026-2027 arrivée : elle remplace 2025-2026 » ---------------------------------------------------------------------------------
export interface Arrivee { c: Chapitre; remplace: string; parties: number[] } // `parties` : celles qui viennent d'arriver, vide quand toute la fiche est remplacée
const nouvellesDe = (c: Chapitre, ids: readonly string[]): Arrivee[] => {
  if (!c.choix?.remplace || !ids.length) return [];
  const siennes = [...new Set(c.parties.filter((p) => ids.includes(p.document) || ids.includes(p.fichier)).map((p) => p.n))];
  return [{ c, remplace: c.choix.remplace, parties: c.parties.every((p) => ids.includes(p.document)) ? [] : siennes }];
};
// `avant` : les fichiers d'avant la vérification. Une fiche déjà là, disparue puis revenue, ou relue n'est pas une arrivée.
export function arrivees(avant: FichierSuivi[], chapitres: Chapitre[]): Arrivee[] {
  const connues = new Set(avant.filter((f) => estRangee(f) && estActuelle(f)).map((f) => f.id));
  return chapitres.flatMap((c) => nouvellesDe(c, c.choix?.nouveaux.filter((id) => !connues.has(id)) ?? []));
}
// Sur la page du chapitre, pendant 7 jours, calculé d'après la date d'arrivée des fichiers.
const JOURS_ARRIVEE = 7;
export function arriveeRecente(c: Chapitre, fichiers: FichierSuivi[], maintenant: number): (Arrivee & { date: number }) | null {
  const l = fichiers.filter((f) => c.choix?.nouveaux.includes(f.id) && f.ajoute > maintenant - JOURS_ARRIVEE * 86_400_000);
  const x = nouvellesDe(c, l.map((f) => f.id))[0];
  return x ? { ...x, date: Math.max(...l.map((f) => f.ajoute)) } : null;
}
const parties = (l: number[]): string => (l.length ? ` (partie${l.length > 1 ? 's' : ''} ${l.length > 1 ? `${l.slice(0, -1).join(', ')} et ` : ''}${l.at(-1)})` : '');
export const phraseArrivee = (x: Arrivee, date = ''): string => `Fiche ${ANNEE_COURANTE}${parties(x.parties)} arrivée${date} : elle remplace ${x.remplace}`;
export function texteArrivees(l: Arrivee[]): string {
  const nom = ({ c }: Arrivee): string => `${ficheDe(c)}. ${c.titre}`;
  if (l.length === 1) return `${phraseArrivee(l[0]!)} (${nom(l[0]!)}).`;
  return `${l.length} fiches ${ANNEE_COURANTE} arrivées : elles remplacent les anciennes (${l.slice(0, 3).map(nom).join(' ; ')}${l.length > 3 ? ` ; et ${l.length - 3} autre${l.length > 4 ? 's' : ''}` : ''}).`;
}
// Une génération attendait que je dise quelle fiche garder ; une fiche 2026-2027 est arrivée entre-temps. La question n'a plus lieu d'être, mais rien ne
// repart tout seul : c'est moi qui continue. Elle date d'avant si aucune page de 2026-2027 n'y est, ni faite ni à faire (`ajoute` ne le dit pas : un
// fichier peut être vu longtemps avant d'être rangé).
export function attendMonAccord(c: Chapitre | undefined, g: Pick<Generation, 'faites' | 'travail'>): boolean {
  const x = c?.choix;
  if (x?.principale !== ANNEE_COURANTE || !g.travail) return false;
  const anciennes = x.versions.filter((v) => v.version !== ANNEE_COURANTE).map((v) => v.version);
  if (x.choisie ? x.choisie === ANNEE_COURANTE || anciennes.includes(x.choisie) : anciennes.length < 2) return false; // elle n'attendait pas
  return ![...g.faites, ...g.travail.lots, ...(g.travail.ecrits ?? [])].some((y) => x.nouveaux.includes(y.fichier));
}

export const estEditionCourante = (e: string): boolean => e === ANNEE_COURANTE;
const plage = (d: number, f: number): string => (d === f ? `${d}` : `${d}-${f}`);
export const sommaire = (c: Chapitre): string => c.parties.map((p) => `Partie ${p.n}${p.etape ? 'abcdefghijklmnopqrstuvwxyz'[p.etape - 1] ?? `.${p.etape}` : ''} : p. ${[{ debut: p.debut, fin: p.fin }, ...(p.suite ?? [])].map((x) => plage(x.debut, x.fin)).join(' + ')}${p.edition !== c.document.edition ? ` (${p.edition})` : ''}`).join(' · ');
// Nombre de fichiers distincts qui portent les parties (un par partie quand les fichiers sont séparés).
export const nombreDeFichiers = (c: Chapitre): number => new Set(c.parties.map((p) => p.document)).size;
