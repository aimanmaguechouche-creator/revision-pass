// Tuile carrée : une icône ou un numéro, dans la couleur d'une matière ou d'un outil (docs/style.md). Un décor : jamais le seul endroit à toucher.
import type { IdMatiere } from '../domain/matieres';
import { h } from './dom';
import { icone } from './icones';

const ICONES: Record<IdMatiere, string> = {
  biomarqueurs: 'Dna', biostat: 'Sigma', biophysique: 'Atom', reproduction: 'Reproduction', bca: 'Microscope', 'anat-abdomen': 'Abdomen', 'anat-tronc': 'Bone', 'anat-tete': 'Brain',
};
export const iconeDeMatiere = (m: IdMatiere): string => ICONES[m];
export const couleurDe = (m: IdMatiere): string => `couleur-${m}`; // classe CSS : contour, fond et texte secondaire de la matière
export type Outil = 'fiche' | 'cartes' | 'qcm' | 'annales' | 'carnet';

export const tuileMatiere = (m: IdMatiere, taille: 42 | 48 | 58 = 42): HTMLElement => h('span', { class: `tuile t${taille} ${couleurDe(m)}`, 'data-tuile': m, 'aria-hidden': 'true' }, icone(ICONES[m], Math.round(taille * 0.55)));
export const tuileOutil = (o: Outil, nom: string, taille: 42 | 48 | 58 = 42): HTMLElement => h('span', { class: `tuile t${taille} outil-${o}`, 'aria-hidden': 'true' }, icone(nom, Math.round(taille * 0.55)));
export const tuileNumero = (n: number, m: IdMatiere): HTMLElement => h('span', { class: `tuile t42 ${couleurDe(m)}`, 'aria-hidden': 'true' }, String(n));
