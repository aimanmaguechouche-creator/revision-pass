// Onglet Cours (étape 5, sections 7.1 à 7.4) : ce que la liste des fichiers du Drive donne à afficher, sans rien de graphique.
// Chapitres d'une matière (la reproduction en deux sections), vidéos à classer ou rattachées, fonds de schéma par chapitre,
// ouverture d'un chapitre, nom lisible, lien vers le Drive.
import { comparer, estEditionCourante, ficheDe, fichePrincipale, rangDe, type Chapitre, type FichierSuivi } from './chapitres';
import { indicesDuNom } from './fiches';
import { ANNEE_ANCIENNE, ANNEE_COURANTE, matiere, type IdMatiere } from './matieres';
import type { RouteCours } from './routes';
import { aDesVersions, lireNumero } from './versions';

export const sansExtension = (nom: string): string => nom.replace(/\.[A-Za-z0-9]{2,5}$/, '');
const propre = (t: string | null | undefined): string => (t ?? '').replace(/\s+/g, ' ').trim();

// Lien qui ouvre un fichier dans Google Drive (une vidéo n'est jamais copiée dans le site, section 6.7).
export const lienDrive = (idDrive: string): string => `https://drive.google.com/file/d/${encodeURIComponent(idDrive)}/view`;

// Nom lisible d'une vidéo ou d'un fond de schéma : celui que j'ai donné, sinon le nom du fichier.
export function nomLisible(f: FichierSuivi): string {
  const mien = propre(f.nomAffiche);
  if (mien) return mien;
  if (f.genre === 'fond') {
    const t = indicesDuNom(f.nom).titre;
    if (t) return t;
  }
  return propre(sansExtension(f.nom).replace(/[_]+/g, ' ')) || f.nom;
}

// ---- chapitres d'une matière -----------------------------------------------------------------------------------------------
export const chapitresDe = (chapitres: Chapitre[], id: IdMatiere): Chapitre[] => chapitres.filter((c) => c.matiere === id).sort((a, b) => rangDe(a) - rangDe(b));

export interface Section { titre: string | null; chapitres: Chapitre[] }
// Une seule liste par matière : la reproduction et l'embryologie sont réunies dans « Reproduction » (décision du 21/12/2026,
// qui remplace la séparation en deux sections de la section 3 : il n'y a que 8 matières).
export function sectionsDeMatiere(id: IdMatiere, chapitres: Chapitre[]): Section[] {
  return [{ titre: null, chapitres: chapitresDe(chapitres, id) }];
}

// Un chapitre en un seul document et une seule partie s'ouvre directement dans le lecteur (section 7.3) ; sinon, sa page. Une question à me poser (quelle
// fiche, même cours ou non), ou un choix que j'ai fait : toujours sa page. Une fiche 2026-2027 qui remplace celle de 2025-2026 ne demande rien.
const rienAChoisir = (c: Chapitre): boolean => !c.choix || (c.choix.principale === ANNEE_COURANTE && !c.choix.choisie && c.choix.versions.every((v) => v.version !== ANNEE_ANCIENNE));
export const ouvertureDirecte = (c: Chapitre): boolean => rienAChoisir(c) && !c.jumeau && !c.proche && !c.memeCours && c.parties.length <= 1 && new Set(c.parties.map((p) => p.document)).size <= 1;
// Sans fiche principale, l'adresse garde l'année que je regarde : je la retrouve en sortant de la lecture.
export const anneeVue = (c: Chapitre): { version?: string } => (c.choix && !fichePrincipale(c) && c.version ? { version: c.version } : {});
export const routeChapitre = (c: Chapitre): RouteCours => ({ vue: 'chapitre', matiere: c.matiere, chapitre: c.numero, fichier: null, page: 1, ...anneeVue(c) });
export const premierePage = (c: Chapitre): RouteCours => ({ vue: 'lecteur', matiere: c.matiere, chapitre: c.numero, fichier: c.document.fichier, page: 1, ...anneeVue(c) });
export const pageDePartie = (c: Chapitre, n: number, etape: number | null = null): RouteCours => {
  const p = c.parties.find((x) => x.n === n && x.etape === etape) ?? c.parties.find((x) => x.n === n);
  return { vue: 'lecteur', matiere: c.matiere, chapitre: c.numero, fichier: p?.document ?? c.document.fichier, page: p?.debut ?? 1, ...anneeVue(c) };
};
export const ouvrirChapitre = (c: Chapitre): RouteCours => (ouvertureDirecte(c) ? premierePage(c) : routeChapitre(c));

// Fichiers d'un chapitre (tous les fichiers d'origine, dans l'ordre d'arrivée), téléchargeables un par un.
export function fichiersDuChapitre(c: Chapitre, fichiers: FichierSuivi[]): FichierSuivi[] {
  const ids = new Set([c.document.fichier, ...c.parties.flatMap((p) => [p.document, p.fichier]), ...c.remplaces]);
  return fichiers.filter((f) => ids.has(f.id) && f.genre === 'fiche' && f.statut === 'range').sort((a, b) => comparer(a, b) || a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
}
// L'année en cours n'est pas écrite, sauf si un autre chapitre a le même numéro de fiche, ou en biostatistique quand l'année est un choix.
export const editionMontree = (c: Chapitre): string => (c.choix && c.version) || c.document.edition;
export function libelleEdition(c: Chapitre): string | null {
  if (c.choix && aDesVersions(c.matiere) && !rienAChoisir(c)) return `édition ${editionMontree(c)}`;
  const aDire = c.jumeau || c.homonyme || (c.fiche === undefined && lireNumero(c.numero).annee);
  return estEditionCourante(c.document.edition) && !aDire ? null : `édition ${c.document.edition}`;
}

// ---- vidéos (sections 6.7 et 7.2) ------------------------------------------------------------------------------------------
export interface VideosDeMatiere { aClasser: FichierSuivi[]; parChapitre: Map<number, FichierSuivi[]> }
const parDate = (a: FichierSuivi, b: FichierSuivi): number => b.modifie.localeCompare(a.modifie) || nomLisible(a).localeCompare(nomLisible(b));
export function videosDeMatiere(fichiers: FichierSuivi[], id: IdMatiere, chapitres: Chapitre[]): VideosDeMatiere {
  // Une vidéo rattachée à une version du cours reste avec lui quand je change de version, ou quand je réunis deux fiches.
  const numeros = new Map(chapitresDe(chapitres, id).flatMap((c) => [...(c.choix?.versions ?? []).map((v) => v.numero), ...(c.memeCours?.numeros ?? []), ...(c.numeros ?? []), c.numero].map((n) => [n, c.numero] as const)));
  const r: VideosDeMatiere = { aClasser: [], parChapitre: new Map() };
  for (const f of fichiers.filter((x) => x.genre === 'video' && x.matiere === id && x.disparu === null).sort(parDate)) {
    // Un rattachement vers un chapitre qui n'existe plus : la vidéo revient dans la liste de la matière (rien n'est perdu).
    const n = f.rattache != null ? numeros.get(f.rattache) : undefined;
    if (n !== undefined) r.parChapitre.set(n, [...(r.parChapitre.get(n) ?? []), f]);
    else r.aClasser.push(f);
  }
  return r;
}

// ---- fonds de schéma (section 7.4) -----------------------------------------------------------------------------------------
export interface GroupeFonds { chapitre: Chapitre | null; fonds: FichierSuivi[] }
export const estFond = (f: FichierSuivi): boolean => f.genre === 'fond' && f.disparu === null && (f.statut === 'range' || f.statut === 'a-confirmer');
// Numéro de fiche annoncé par le nom d'un fond (« F3 - fond … ») : sert à le ranger dans le chapitre de ce numéro.
const numeroDuFond = (f: FichierSuivi): number | null => indicesDuNom(f.nom).numero;
// Deux cours du même numéro, ou un cours qui a changé de numéro : un fond va avec la fiche de l'année de son dossier.
function estSonFond(f: FichierSuivi, c: Chapitre): boolean {
  const n = numeroDuFond(f);
  if (!c.jumeau && !c.homonyme && c.fiche === undefined) return n === ficheDe(c);
  const neuve = estEditionCourante(c.document.edition);
  if (f.annee === 'courante') return neuve && n === ficheDe(c);
  const ancienne = c.choix?.versions.find((v) => v.version !== ANNEE_COURANTE);
  return n === (ancienne ? lireNumero(ancienne.numero).fiche : neuve ? null : ficheDe(c));
}
export function fondsDeMatiere(fichiers: FichierSuivi[], id: IdMatiere, chapitres: Chapitre[]): GroupeFonds[] {
  const liste = chapitresDe(chapitres, id);
  const parNumero = new Map(liste.map((c) => [c.numero, c]));
  const groupes = new Map<number | null, FichierSuivi[]>();
  for (const f of fichiers.filter((x) => x.matiere === id && estFond(x))) {
    const cle = liste.find((c) => estSonFond(f, c))?.numero ?? null;
    groupes.set(cle, [...(groupes.get(cle) ?? []), f]);
  }
  const trier = (l: FichierSuivi[]): FichierSuivi[] => l.sort((a, b) => nomLisible(a).localeCompare(nomLisible(b), 'fr', { numeric: true }));
  const rang = (n: number | null): number => (n === null ? Infinity : rangDe(parNumero.get(n)!));
  return [...groupes].sort((a, b) => (a[0] === b[0] ? 0 : rang(a[0]) - rang(b[0]))).map(([n, fonds]) => ({ chapitre: n === null ? null : parNumero.get(n)!, fonds: trier(fonds) }));
}
export const nombreDeFonds = (fichiers: FichierSuivi[], id: IdMatiere): number => fichiers.filter((f) => f.matiere === id && estFond(f)).length;
export const fondsDuChapitre = (fichiers: FichierSuivi[], c: Chapitre): number => fichiers.filter((f) => f.matiere === c.matiere && estFond(f) && estSonFond(f, c)).length;
// L'onglet « Fonds de schéma » n'existe que pour les 3 matières d'anatomie (section 7.4).
export const aDesFonds = (id: IdMatiere): boolean => !!matiere(id)?.anatomie;

// Date d'une vidéo (jour/mois/année, heure de Paris).
export function dateCourte(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

// Nom d'un fichier à télécharger : le nom du fichier du Drive, avec .pdf.
export const nomTelechargement = (f: FichierSuivi): string => (/\.pdf$/i.test(f.nom) ? f.nom : `${f.nom}.pdf`);

// Zoom du lecteur : 1 = largeur de la page ajustée à l'écran. Les boutons « + » et « − » passent d'un cran au suivant ; le pincement
// à deux doigts donne n'importe quelle valeur entre les deux bornes.
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
export const ZOOM_MIN = ZOOMS[0]!;
export const ZOOM_MAX = ZOOMS.at(-1)!;
export const zoomPince = (depart: number, facteur: number): number => (Number.isFinite(facteur) && facteur > 0 ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(depart * facteur * 100) / 100)) : depart);
export function zoomSuivant(zoom: number, sens: 1 | -1): number {
  const e = 1e-6;
  if (sens > 0) return ZOOMS.find((z) => z > zoom + e) ?? ZOOM_MAX;
  return [...ZOOMS].reverse().find((z) => z < zoom - e) ?? ZOOM_MIN;
}
