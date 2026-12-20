// Quels fichiers du Drive suivi sont lus à cette étape (sections 6.1 et 6.2) : les fiches « FC … » du dossier « Cours » de
// chaque matière, et en anatomie les fonds de schéma où qu'ils soient. Le reste est enregistré sans être lu.
import { indicesDuNom, type Genre } from './fiches';
import { devinerMatiere, dossiersDe, importParDefaut, matiere as infoMatiere, situer, type Annee, type IdMatiere, type ImportPrecedente } from './matieres';
import { sansAccents } from './reglages';

export type Associations = Record<string, IdMatiere | null>; // clé du dossier de matière → matière, ou null : ignoré
export interface ReglagesMatieres { associations: Associations; imports: Partial<Record<IdMatiere, ImportPrecedente>> }
export const reglagesMatieresParDefaut = (): ReglagesMatieres => ({ associations: {}, imports: {} });
export const importDe = (r: ReglagesMatieres, m: IdMatiere): ImportPrecedente => r.imports[m] ?? importParDefaut(m);

export interface Classement { genre: Genre; matiere: IdMatiere | null; annee: Annee | null; aLire: boolean; raison: string | null; cleDossier: string | null }
export const MIME_PDF = 'application/pdf';
export const RAISON_VIDEO = 'vidéo : listée dans la page de sa matière (onglet Cours)';

// Matière d'un dossier : mon association si elle existe, sinon la proposition tirée du nom (que je peux changer).
// Avant le 20/12/2026, les dossiers CAPEC étaient pris pour des dossiers SupMédical (dossiers suivis nommés « S2 ») : une
// association faite alors sous « supmed:… » sert encore au dossier CAPEC de même nom, tant que je n'en ai pas choisi une autre.
export function matiereDuDossier(r: ReglagesMatieres, cle: string, nom: string): IdMatiere | null | undefined {
  if (cle in r.associations) return r.associations[cle];
  const ancienne = cle.startsWith('cappec:') ? `supmed:${cle.slice('cappec:'.length)}` : null;
  if (ancienne && ancienne in r.associations) return r.associations[ancienne];
  return devinerMatiere(nom);
}

export function classer(f: { nom: string; chemin: string; mime: string }, nomRacine: string, r: ReglagesMatieres): Classement {
  const p = situer(dossiersDe(nomRacine, f.chemin));
  const ind = indicesDuNom(f.nom);
  const c: Classement = { genre: ind.genre, matiere: null, annee: p.annee, aLire: false, raison: null, cleDossier: p.cle };
  if (p.ignore) return { ...c, raison: p.ignore };
  if (!p.cle || !p.dossierMatiere) return { ...c, raison: 'hors d\'un dossier de matière (sous « S2 »)' };
  const m = matiereDuDossier(r, p.cle, p.dossierMatiere);
  if (m === undefined) return { ...c, raison: `dossier « ${p.dossierMatiere} » pas encore associé à une matière (Réglages > Mes cours et le Drive)` };
  if (m === null) return { ...c, raison: `dossier « ${p.dossierMatiere} » ignoré` };
  c.matiere = m;
  // Vidéo (section 6.7) : jamais lue ni téléchargée, seulement listée dans la page de sa matière (nom, date, lien Drive).
  if (f.mime.startsWith('video/')) return { ...c, genre: 'video', raison: RAISON_VIDEO };
  if (f.mime !== MIME_PDF) return { ...c, raison: 'pas un PDF' };
  const anat = infoMatiere(m)!.anatomie;
  if (ind.genre === 'fond') {
    if (!anat) return { ...c, raison: 'fond de schéma hors anatomie' };
    return { ...c, aLire: true };
  }
  if (ind.genre !== 'fiche') return { ...c, raison: 'lu à une étape suivante (annales, QCM, examens blancs, Séances)' };
  // CAPEC : seules ses annales servent (section 6.1) ; ses cours ne sont jamais importés.
  if (p.source === 'cappec') return { ...c, raison: 'cours du CAPEC : jamais importés (seules les annales du CAPEC servent)' };
  // SupMédical : seules les fiches « FC actu … » (section 6.1). L'anatomie garde ses fiches « FC2-… » (format vérifié).
  if (!anat && !/^\s*fc\s*-?\s*actu/.test(sansAccents(f.nom))) return { ...c, raison: 'fiche sans « FC actu » dans son nom : seules les « FC actu » sont importées (section 6.1)' };
  // Seules les fiches directement dans « Cours » : « FC Anticipées », « BCCA » et tout autre sous-dossier sont ignorés.
  if (p.reste.length !== 1 || sansAccents(p.reste[0]!) !== 'cours') return { ...c, raison: p.reste.length > 1 ? `sous-dossier « ${p.reste.at(-1)} » ignoré` : 'fiche hors du dossier « Cours »' };
  if (p.annee === 'precedente') {
    if (anat) return { ...c, raison: 'anatomie : jamais la fiche de l\'année précédente' };
    if (!importDe(r, m).cours) return { ...c, raison: 'import des cours de l\'année précédente décoché pour cette matière' };
  }
  return { ...c, aLire: true };
}
