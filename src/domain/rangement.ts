// Quels fichiers du Drive suivi sont lus à cette étape (sections 6.1 et 6.2) : les fiches « FC … » du dossier « Cours » de
// chaque matière, et en anatomie les fonds de schéma où qu'ils soient. Le reste est enregistré sans être lu.
import { indicesDuNom, type Genre } from './fiches';
import { ANNEE_ANCIENNE, devinerMatiere, dossiersDe, importParDefaut, matiere as infoMatiere, situer, situerAncienne, type Annee, type IdMatiere, type ImportPrecedente } from './matieres';
import { sansAccents } from './reglages';

export type Associations = Record<string, IdMatiere | null>; // clé du dossier de matière → matière, ou null : ignoré
export interface ReglagesMatieres { associations: Associations; imports: Partial<Record<IdMatiere, ImportPrecedente>> }
export const reglagesMatieresParDefaut = (): ReglagesMatieres => ({ associations: {}, imports: {} });
export const importDe = (r: ReglagesMatieres, m: IdMatiere): ImportPrecedente => r.imports[m] ?? importParDefaut(m);

export interface Classement { genre: Genre; matiere: IdMatiere | null; annee: Annee | null; aLire: boolean; raison: string | null; cleDossier: string | null;
  // Laissé dehors seulement à cause de son nom, dans un dossier « Cours » de SupMédical : sa première page est lue, et je décide (31/12/2026).
  ouvrir?: true;
  annale?: true } // annales classées SupMédical (étape 6) : pas une fiche, lue par l'onglet QCM (services/annales.ts)
export const MIME_PDF = 'application/pdf';
export const RAISON_ANNALES = 'annales classées : lues dans l\'onglet QCM';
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

// Une seule ancienne année est lue (demande de l'utilisateur, 23/12/2026) : le dossier de biostatistique 2024-2025, et seulement si je le suis
// lui-même. Un dossier plus large de 2024-2025 reste ignoré en entier. `nomSuivi` : nom complet d'un dossier suivi, ses parents compris.
export function ancienneAcceptee(nomSuivi: string, r: ReglagesMatieres): boolean {
  const p = situerAncienne(dossiersDe(nomSuivi, ''));
  return !!p?.cle && !!p.dossierMatiere && p.source !== 'cappec' && matiereDuDossier(r, p.cle, p.dossierMatiere) === 'biostat';
}

// Une phrase par dossier 2024-2025 suivi, pour les réglages : ce qui en est lu, ou pourquoi il est ignoré.
export function etatAncienne(suivis: { id: string; nom: string | null }[], fichiers: { racine: string; annee: Annee | null; statut: string; disparu: number | null }[], r: ReglagesMatieres): string[] {
  const nb = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;
  return suivis.flatMap(({ id, nom }) => {
    if (!nom || !situer(dossiersDe(nom, '')).ignore?.includes(ANNEE_ANCIENNE)) return [];
    if (!ancienneAcceptee(nom, r)) return [`« ${nom} » est ignoré : pour ${ANNEE_ANCIENNE}, seul le dossier de biostatistique est lu. Suis ce dossier-là, pas un dossier plus large.`];
    const l = fichiers.filter((f) => f.disparu === null && (f.annee === 'ancienne' || f.racine === id));
    const [rangees, autres] = [l.filter((f) => f.statut === 'range').length, l.filter((f) => f.statut === 'autre').length];
    const attente = l.length - rangees - autres;
    return [`Biostatistique ${ANNEE_ANCIENNE} : ${[rangees ? nb(rangees, 'fiche rangée', 'fiches rangées') : 'aucune fiche rangée pour l\'instant', attente ? `${nb(attente, 'fichier', 'fichiers')} à confirmer` : '',
      autres ? `${nb(autres, 'fichier laissé', 'fichiers laissés')} de côté (seules les fiches « FC actu » du dossier « Cours » servent)` : ''].filter(Boolean).join(', ')}.`];
  });
}

// `suivis` : noms complets de tous les dossiers suivis (un fichier peut être listé par un dossier plus large que je suis aussi).
export function classer(f: { nom: string; chemin: string; mime: string }, nomRacine: string, r: ReglagesMatieres, suivis: string[] = [nomRacine]): Classement {
  const dossiers = dossiersDe(nomRacine, f.chemin);
  let p = situer(dossiers);
  if (p.ignore) {
    const complet = `${dossiers.join(' / ')} / `;
    if (suivis.some((s) => complet.startsWith(`${s} / `) && ancienneAcceptee(s, r))) p = situerAncienne(dossiers) ?? p;
  }
  const ind = indicesDuNom(f.nom);
  const c: Classement = { genre: ind.genre, matiere: null, annee: p.annee, aLire: false, raison: null, cleDossier: p.cle };
  if (p.ignore) return { ...c, raison: p.ignore };
  if (!p.cle || !p.dossierMatiere) return { ...c, raison: 'hors d\'un dossier de matière (sous « S2 »)' };
  const m = matiereDuDossier(r, p.cle, p.dossierMatiere);
  if (m === undefined) return { ...c, raison: `dossier « ${p.dossierMatiere} » pas encore associé à une matière (Réglages > Mes cours et le Drive)` };
  if (m === null) return { ...c, raison: `dossier « ${p.dossierMatiere} » ignoré` };
  c.matiere = m;
  if (p.annee === 'ancienne' && f.mime !== MIME_PDF) return { ...c, raison: `année ${ANNEE_ANCIENNE} : seules les fiches de cours servent` };
  // Vidéo (section 6.7) : jamais lue ni téléchargée, seulement listée dans la page de sa matière (nom, date, lien Drive).
  if (f.mime.startsWith('video/')) return { ...c, genre: 'video', raison: RAISON_VIDEO };
  if (f.mime !== MIME_PDF) return { ...c, raison: 'pas un PDF' };
  const anat = infoMatiere(m)!.anatomie;
  const dansCours = p.reste.length === 1 && sansAccents(p.reste[0]!) === 'cours';
  const precedente = p.annee !== 'precedente' ? null : anat ? 'anatomie : jamais la fiche de l\'année précédente' : !importDe(r, m).cours ? 'import des cours de l\'année précédente décoché pour cette matière' : null;
  const ouvrir = dansCours && !precedente && p.source !== 'cappec' ? { ouvrir: true as const } : {};
  // Dossier « ACC » d'une matière (section 6.1). Celles du CAPEC sont des sujets entiers, pas classés par chapitre : étape 8.
  if (/^(?:acc\b|annales classees)/.test(sansAccents(p.reste[0] ?? '').trim()) && ind.genre !== 'fiche' && ind.genre !== 'fond') {
    const a: Classement = { ...c, genre: 'annale' };
    if (p.source === 'cappec') return { ...a, raison: 'annales du CAPEC : lues à une étape suivante (étape 8)' };
    if (p.annee === 'ancienne') return { ...a, raison: `année ${ANNEE_ANCIENNE} : seules les fiches de cours servent` };
    if (p.annee === 'precedente' && !importDe(r, m).annales) return { ...a, raison: 'import des annales de l\'année précédente décoché pour cette matière' };
    return { ...a, annale: true, raison: RAISON_ANNALES };
  }
  if (ind.genre === 'fond' && anat) return { ...c, aLire: true };
  if (ind.genre === 'fond') return { ...c, ...ouvrir, raison: 'fond de schéma hors anatomie' };
  if (ind.genre !== 'fiche') return { ...c, ...ouvrir, raison: ind.genre === 'annale' ? 'annales hors du dossier « ACC » de la matière' : 'lu à une étape suivante (QCM, examens blancs, Séances)' };
  // CAPEC : seules ses annales servent (section 6.1) ; ses cours ne sont jamais importés.
  if (p.source === 'cappec') return { ...c, raison: 'cours du CAPEC : jamais importés (seules les annales du CAPEC servent)' };
  // SupMédical : seules les fiches « FC actu … », avec ou sans numéro au milieu (« FC 4 actu », « FC4 actu », « FC-4 actu » ; section 6.1).
  // L'anatomie garde ses fiches « FC2-… » (format vérifié).
  if (!anat && !/^\s*fc\s*-?\s*(?:\d{1,2}\s*-?\s*)?actu/.test(sansAccents(f.nom))) return { ...c, ...ouvrir, raison: 'fiche sans « FC actu » dans son nom : seules les « FC actu » sont importées (section 6.1)' };
  // Seules les fiches directement dans « Cours » : « FC Anticipées », « BCCA » et tout autre sous-dossier sont ignorés.
  if (!dansCours) return { ...c, raison: p.reste.length > 1 ? `sous-dossier « ${p.reste.at(-1)} » ignoré` : 'fiche hors du dossier « Cours »' };
  if (precedente) return { ...c, raison: precedente };
  return { ...c, aLire: true };
}
