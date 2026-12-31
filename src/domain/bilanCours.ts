// Réglages > Mes cours et le Drive > « Fiches par matière » (31/12/2026) : combien de fiches sont rangées, et pourquoi chaque PDF d'un dossier
// « Cours » ne l'est pas. Lecture seule : tout vient de ce que la dernière vérification a enregistré.
import type { FichierSuivi } from './chapitres';
import { dossiersDe, situer, situerAncienne, MATIERES, type IdMatiere } from './matieres';
import { matiereDuDossier, type ReglagesMatieres } from './rangement';
import { sansAccents } from './reglages';

export interface Dehors { id: string; nom: string; raison: string }
export interface BilanMatiere { matiere: IdMatiere | null; rangees: number; dehors: Dehors[] } // null : dossiers pas encore associés à une matière

const estPdf = (f: FichierSuivi): boolean => f.genre !== 'video' && f.raison !== 'pas un PDF' && (!f.raison?.startsWith('doublon') || /\.pdf$/i.test(f.nom));
const DANS_ATTENTE = 'regarde « Fichiers à confirmer »';

// Une phrase simple. `reste` : les dossiers entre celui de la matière et le fichier.
export function raisonSimple(f: FichierSuivi, reste: string[], capec: boolean): string {
  const r = f.raison ?? '';
  if (f.statut === 'a-confirmer') return `Attend ta réponse : ${DANS_ATTENTE}.`;
  if (f.statut === 'signale') return `Le site n'a pas su le lire : ${DANS_ATTENTE}.`;
  if (f.statut === 'attente-gemini') return 'Attend que Gemini lise sa première page (elle est scannée).';
  if (f.confirme) return 'Tu as choisi de l\'ignorer.';
  const double = /^doublon de « (.*) » \(même contenu\)/.exec(r);
  if (double) return `Même contenu que « ${double[1]} » : un seul exemplaire est gardé.`;
  if (/pas encore associé/.test(r)) return 'Son dossier n\'est associé à aucune matière.';
  if (capec) return 'Cours du CAPEC : seules ses annales servent.';
  if (reste.length > 1) return `Dans le sous-dossier « ${reste.at(-1)} » : seul le dossier « Cours » lui-même est lu.`;
  if (sansAccents(reste[0] ?? '') !== 'cours') return `Son dossier s'appelle « ${reste[0]} », pas « Cours ».`;
  if (/jamais la fiche de l'année précédente/.test(r)) return 'Anatomie : la fiche de l\'année précédente n\'est jamais prise.';
  if (/décoché/.test(r)) return 'Tu as décoché les cours de l\'année précédente pour cette matière.';
  if (/pas encore lue/.test(r)) return 'Sa première page est scannée : Gemini la lira dès que possible.';
  if (/pas celle d'une fiche/.test(r)) return 'Ouvert : sa première page n\'est pas celle d\'une fiche de cours.';
  const autre = /autre matière \(« (.*) »\)/.exec(r);
  if (autre) return `Ouvert : sa première page est celle d'une autre matière (« ${autre[1]} »).`;
  if (/illisible par Gemini/.test(r)) return 'Sa première page est scannée, et Gemini n\'a pas su la lire.';
  if (/^(PDF illisible|téléchargement refusé)/.test(r)) return 'Le site n\'a pas pu l\'ouvrir.';
  return 'Pas encore ouvert : touche « Actualiser ».';
}

export function bilanCours(fichiers: readonly FichierSuivi[], nomRacine: (id: string) => string | null, r: ReglagesMatieres): BilanMatiere[] {
  const vide = (matiere: IdMatiere | null): BilanMatiere => ({ matiere, rangees: 0, dehors: [] });
  const l = new Map<IdMatiere | null, BilanMatiere>(MATIERES.map((m) => [m.id, vide(m.id)]));
  for (const f of fichiers) {
    if (f.disparu !== null || !estPdf(f)) continue;
    if (f.statut === 'range') { if (f.genre === 'fiche' && f.matiere) l.get(f.matiere)!.rangees++; continue; }
    const dossiers = dossiersDe(nomRacine(f.racine) ?? '', f.chemin);
    const p = f.annee === 'ancienne' ? situerAncienne(dossiers) : situer(dossiers);
    // « Cours », mais aussi « Cours 2026 » ou « Les cours » : un dossier presque bien nommé est justement ce que je cherche.
    if (!p || p.ignore || !p.cle || !p.dossierMatiere || !p.reste.some((d) => /\bcours\b/.test(sansAccents(d)))) continue;
    const m = matiereDuDossier(r, p.cle, p.dossierMatiere);
    if (m === null) continue; // dossier que j'ignore : rien à y chercher
    const b = l.get(m ?? null) ?? vide(null);
    l.set(m ?? null, b);
    b.dehors.push({ id: f.id, nom: f.nom, raison: raisonSimple(f, p.reste, p.source === 'cappec') });
  }
  const tri = new Intl.Collator('fr', { numeric: true });
  for (const b of l.values()) b.dehors.sort((a, c) => tri.compare(a.nom, c.nom));
  return [...l.values()];
}
