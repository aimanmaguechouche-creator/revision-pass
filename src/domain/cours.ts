// Onglet Cours (étape 5, sections 7.1 à 7.4) : ce que la liste des fichiers du Drive donne à afficher, sans rien de graphique.
// Chapitres d'une matière (la reproduction en deux sections), vidéos à classer ou rattachées, fonds de schéma par chapitre,
// ouverture d'un chapitre, nom lisible, lien vers le Drive.
import { estEditionCourante, type Chapitre, type FichierSuivi } from './chapitres';
import { indicesDuNom } from './fiches';
import { matiere, type IdMatiere } from './matieres';
import { sansAccents } from './reglages';
import type { RouteCours } from './routes';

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
export const chapitresDe = (chapitres: Chapitre[], id: IdMatiere): Chapitre[] => chapitres.filter((c) => c.matiere === id).sort((a, b) => a.numero - b.numero);

export interface Section { titre: string | null; chapitres: Chapitre[] }
// La matière 2.4 est séparée en deux sections (section 3) ; elle garde une seule moyenne. Les autres n'ont qu'une liste.
// Règle provisoire : un chapitre dont le titre parle d'embryologie va dans « Embryologie », les autres dans « Biologie de la reproduction ».
export function sectionsDeMatiere(id: IdMatiere, chapitres: Chapitre[]): Section[] {
  const liste = chapitresDe(chapitres, id);
  if (id !== 'reproduction') return [{ titre: null, chapitres: liste }];
  const embryo = liste.filter((c) => /embryo/.test(sansAccents(c.titre)));
  const repro = liste.filter((c) => !embryo.includes(c));
  return [{ titre: 'Biologie de la reproduction', chapitres: repro }, { titre: 'Embryologie', chapitres: embryo }].filter((s) => s.chapitres.length);
}

// Un chapitre en un seul document et une seule partie s'ouvre directement dans le lecteur (section 7.3) ; sinon, sa page.
export const ouvertureDirecte = (c: Chapitre): boolean => c.parties.length <= 1 && new Set(c.parties.map((p) => p.document)).size <= 1;
export const premierePage = (c: Chapitre): RouteCours => ({ vue: 'lecteur', matiere: c.matiere, chapitre: c.numero, fichier: c.document.fichier, page: 1 });
export const pageDePartie = (c: Chapitre, n: number, etape: number | null = null): RouteCours => {
  const p = c.parties.find((x) => x.n === n && x.etape === etape) ?? c.parties.find((x) => x.n === n);
  return { vue: 'lecteur', matiere: c.matiere, chapitre: c.numero, fichier: p?.document ?? c.document.fichier, page: p?.debut ?? 1 };
};
export const ouvrirChapitre = (c: Chapitre): RouteCours => (ouvertureDirecte(c) ? premierePage(c) : { vue: 'chapitre', matiere: c.matiere, chapitre: c.numero, fichier: null, page: 1 });

// Fichiers d'un chapitre (tous les fichiers d'origine, dans l'ordre d'arrivée), téléchargeables un par un.
export function fichiersDuChapitre(c: Chapitre, fichiers: FichierSuivi[]): FichierSuivi[] {
  const ids = new Set([c.document.fichier, ...c.parties.flatMap((p) => [p.document, p.fichier]), ...c.remplaces]);
  return fichiers.filter((f) => ids.has(f.id) && f.genre === 'fiche' && f.statut === 'range').sort((a, b) => a.modifie.localeCompare(b.modifie) || a.nom.localeCompare(b.nom));
}
export const libelleEdition = (c: Chapitre): string | null => (estEditionCourante(c.document.edition) ? null : `édition ${c.document.edition}`);

// ---- vidéos (sections 6.7 et 7.2) ------------------------------------------------------------------------------------------
export interface VideosDeMatiere { aClasser: FichierSuivi[]; parChapitre: Map<number, FichierSuivi[]> }
const parDate = (a: FichierSuivi, b: FichierSuivi): number => b.modifie.localeCompare(a.modifie) || nomLisible(a).localeCompare(nomLisible(b));
export function videosDeMatiere(fichiers: FichierSuivi[], id: IdMatiere, chapitres: Chapitre[]): VideosDeMatiere {
  const numeros = new Set(chapitresDe(chapitres, id).map((c) => c.numero));
  const r: VideosDeMatiere = { aClasser: [], parChapitre: new Map() };
  for (const f of fichiers.filter((x) => x.genre === 'video' && x.matiere === id && x.disparu === null).sort(parDate)) {
    // Un rattachement vers un chapitre qui n'existe plus : la vidéo revient dans la liste de la matière (rien n'est perdu).
    if (f.rattache != null && numeros.has(f.rattache)) r.parChapitre.set(f.rattache, [...(r.parChapitre.get(f.rattache) ?? []), f]);
    else r.aClasser.push(f);
  }
  return r;
}

// ---- fonds de schéma (section 7.4) -----------------------------------------------------------------------------------------
export interface GroupeFonds { chapitre: Chapitre | null; fonds: FichierSuivi[] }
export const estFond = (f: FichierSuivi): boolean => f.genre === 'fond' && f.disparu === null && (f.statut === 'range' || f.statut === 'a-confirmer');
// Numéro de fiche annoncé par le nom d'un fond (« F3 - fond … ») : sert à le ranger dans le chapitre de ce numéro.
const numeroDuFond = (f: FichierSuivi): number | null => indicesDuNom(f.nom).numero;
export function fondsDeMatiere(fichiers: FichierSuivi[], id: IdMatiere, chapitres: Chapitre[]): GroupeFonds[] {
  const liste = chapitresDe(chapitres, id);
  const parNumero = new Map(liste.map((c) => [c.numero, c]));
  const groupes = new Map<number | null, FichierSuivi[]>();
  for (const f of fichiers.filter((x) => x.matiere === id && estFond(x))) {
    const n = numeroDuFond(f);
    const cle = n !== null && parNumero.has(n) ? n : null;
    groupes.set(cle, [...(groupes.get(cle) ?? []), f]);
  }
  const trier = (l: FichierSuivi[]): FichierSuivi[] => l.sort((a, b) => nomLisible(a).localeCompare(nomLisible(b), 'fr', { numeric: true }));
  return [...groupes].sort((a, b) => (a[0] ?? 1e6) - (b[0] ?? 1e6)).map(([n, fonds]) => ({ chapitre: n === null ? null : parNumero.get(n)!, fonds: trier(fonds) }));
}
export const nombreDeFonds = (fichiers: FichierSuivi[], id: IdMatiere): number => fichiers.filter((f) => f.matiere === id && estFond(f)).length;
export const fondsDuChapitre = (fichiers: FichierSuivi[], c: Chapitre): number => fichiers.filter((f) => f.matiere === c.matiere && estFond(f) && numeroDuFond(f) === c.numero).length;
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
