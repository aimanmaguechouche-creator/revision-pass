// Les 8 matières du S2 (section 3) et l'association des dossiers du Drive à ces matières (section 6.1).
import { sansAccents } from './reglages';

export type IdMatiere = 'biomarqueurs' | 'biostat' | 'biophysique' | 'reproduction' | 'bca' | 'anat-abdomen' | 'anat-tronc' | 'anat-tete';
export interface Matiere { id: IdMatiere; nom: string; court: string; anatomie: boolean }
export const MATIERES: Matiere[] = [
  { id: 'biomarqueurs', nom: 'Biomarqueurs et génétique moléculaire', court: 'Biomarqueurs', anatomie: false },
  { id: 'biostat', nom: 'Biostatistiques', court: 'Biostatistique', anatomie: false },
  { id: 'biophysique', nom: 'Biophysique appliquée / physiologie', court: 'Biophysique', anatomie: false },
  { id: 'reproduction', nom: 'Biologie de la reproduction – Embryologie', court: 'Reproduction', anatomie: false },
  { id: 'bca', nom: 'Biologie cellulaire approfondie', court: 'Biologie cellulaire', anatomie: false },
  { id: 'anat-abdomen', nom: 'Anatomie abdomen, petit bassin et organes génitaux', court: 'Anatomie abdomen', anatomie: true },
  { id: 'anat-tronc', nom: 'Anatomie paroi du tronc, membre scapulaire, membre pelvien', court: 'Anatomie tronc et membres', anatomie: true },
  { id: 'anat-tete', nom: 'Anatomie tête et cou', court: 'Anatomie tête et cou', anatomie: true },
];
export const matiere = (id: string): Matiere | undefined => MATIERES.find((m) => m.id === id);
export const estMatiere = (id: unknown): id is IdMatiere => typeof id === 'string' && MATIERES.some((m) => m.id === id);

// ---- dossiers du Drive ------------------------------------------------------------------------------------------
export type Source = 'supmed' | 'cappec';
export type Annee = 'courante' | 'precedente' | 'ancienne'; // ancienne : seulement le dossier de biostatistique 2024-2025 (domain/rangement.ts)
export const ANNEE_COURANTE = '2026-2027';
export const ANNEE_PRECEDENTE = '2025-2026';
export const ANNEE_ANCIENNE = '2024-2025';
export const EDITIONS: Record<Annee, string> = { courante: ANNEE_COURANTE, precedente: ANNEE_PRECEDENTE, ancienne: ANNEE_ANCIENNE };

// Dossiers ignorés partout (section 6.1) : autres prépas, ressources, mineures, corrections, années non utilisées.
const IGNORES = ['galien', 'ressources etudiants', 'mineures', 'correction s', 'correction l', 'annales corpo'];
const ANNEE_DOSSIER = /prepa\s*(\d{4})\s*-\s*(\d{4})/;

export interface PlaceDossier {
  annee: Annee | null; // null : aucun dossier d'année reconnu dans le chemin
  source: Source | null;
  dossierMatiere: string | null; // nom du dossier de matière (sous « S2 », ou sous « Anatomie par module » pour l'anatomie)
  cle: string | null; // clé d'association : source + nom normalisé du dossier de matière
  ignore: string | null; // raison, si le fichier est dans un dossier ignoré
  reste: string[]; // dossiers sous le dossier de matière (« Cours », « ACC », « FC Anticipées »…)
}

// Dossiers d'un fichier : le nom complet du dossier suivi (ses parents compris, « … / Cappec 25-26 / S2 ») puis son chemin dessous.
export const dossiersDe = (nomRacine: string, chemin: string): string[] =>
  [...nomRacine.split(' / '), ...(chemin ? chemin.split(' / ') : [])].filter(Boolean);

// Situe un fichier d'après le chemin de ses dossiers, depuis le dossier suivi (son nom compris).
export function situer(dossiers: string[]): PlaceDossier {
  const n = dossiers.map((d) => sansAccents(d).replace(/\s+/g, ' ').trim());
  const p: PlaceDossier = { annee: null, source: null, dossierMatiere: null, cle: null, ignore: null, reste: [] };
  for (let i = 0; i < n.length; i++) {
    const d = n[i]!;
    if (IGNORES.includes(d)) return { ...p, ignore: `dossier « ${dossiers[i]} » ignoré` };
    const a = ANNEE_DOSSIER.exec(d);
    if (a && !/avant/.test(d)) {
      const annee = `${a[1]}-${a[2]}`;
      if (annee === ANNEE_COURANTE) p.annee = 'courante';
      else if (annee === ANNEE_PRECEDENTE) p.annee = 'precedente';
      else return { ...p, ignore: `année ${annee} non utilisée` };
    }
    if (/^supmed/.test(d)) p.source = 'supmed';
    if (/^cap+ec/.test(d)) p.source = 'cappec';
  }
  // Dossier de matière : celui qui suit « S2 » ; pour l'anatomie, celui qui suit « Anatomie par module ».
  let i = n.lastIndexOf('s2');
  if (i < 0) i = n.findIndex((d) => /^(s2|semestre 2)$/.test(d));
  let j = i >= 0 ? i + 1 : -1;
  if (j >= 0 && n[j] === 'anatomie par module') j++;
  if (j >= 0 && j < dossiers.length) {
    p.dossierMatiere = dossiers[j]!;
    p.cle = `${p.source ?? 'supmed'}:${n[j]}`;
    p.reste = dossiers.slice(j + 1);
  }
  return p;
}

// Le même chemin quand il passe par « PREPA 2024-2025 » : `situer` l'ignore toujours ; celui-ci dit où il mène, pour la seule exception permise.
// Tout ce qui est ignoré ailleurs (Galien, autres années…) l'est aussi. Sans « S2 » dans le chemin : le dossier nommé « Biostat… ».
export function situerAncienne(dossiers: string[]): PlaceDossier | null {
  const n = dossiers.map((d) => sansAccents(d).replace(/\s+/g, ' ').trim());
  const estAncien = n.map((d) => { const a = ANNEE_DOSSIER.exec(d); return !!a && !/avant/.test(d) && `${a[1]}-${a[2]}` === ANNEE_ANCIENNE; });
  const i = estAncien.indexOf(true);
  if (i < 0 || n.some((d) => /^(s1|semestre 1)$/.test(d))) return null;
  const p = situer(dossiers.map((d, k) => (estAncien[k] ? `PREPA ${ANNEE_PRECEDENTE}` : d)));
  if (p.ignore) return null;
  const k = n.findIndex((d, x) => x > i && /biostat/.test(d));
  if (!n.includes('s2') && k > 0) Object.assign(p, { dossierMatiere: dossiers[k]!, cle: `${p.source ?? 'supmed'}:${n[k]}`, reste: dossiers.slice(k + 1) });
  return { ...p, annee: 'ancienne' };
}

// Proposition d'association d'après le nom du dossier (je peux la changer dans les réglages). null : à ignorer ; undefined : inconnu.
export function devinerMatiere(nomDossier: string): IdMatiere | null | undefined {
  const d = sansAccents(nomDossier);
  if (/medicament|foeto|kine|dents|mineure/.test(d)) return null;
  if (/biomarqueur|genetique|biologie moleculaire/.test(d)) return 'biomarqueurs';
  if (/biostat/.test(d)) return 'biostat';
  if (/biophysique|physiologie/.test(d)) return 'biophysique';
  if (/reproduction|embryo/.test(d)) return 'reproduction';
  if (/cellulaire/.test(d)) return 'bca';
  if (/abdomen|bassin|genitaux|pelvis/.test(d)) return 'anat-abdomen';
  if (/tete|cou\b/.test(d)) return 'anat-tete';
  if (/tronc|thorax|paroi|membre|scapulaire/.test(d)) return 'anat-tronc';
  return undefined;
}

// Cases « importer de l'année précédente » (section 6.2), précochées : tout, sauf cours et QCM sup en anatomie.
export interface ImportPrecedente { cours: boolean; qcm: boolean; annales: boolean }
export const importParDefaut = (id: IdMatiere): ImportPrecedente => (matiere(id)!.anatomie ? { cours: false, qcm: false, annales: true } : { cours: true, qcm: true, annales: true });
