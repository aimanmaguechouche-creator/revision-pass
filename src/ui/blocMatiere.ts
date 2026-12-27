// Éléments communs des grands écrans : bloc de matière (fond, bord et texte de la matière, icône en grand en décor), numéro de chapitre.
import { matiere, type IdMatiere } from '../domain/matieres';
import type { Fraicheur } from '../domain/faireJ';
import { h } from './dom';
import { icone } from './icones';
import { couleurDe, iconeDeMatiere } from './tuile';

// Nom en deux morceaux : le nom (23 px) et sa suite (16 px).
export const NOM_BLOC: Record<IdMatiere, [string, string]> = {
  biomarqueurs: ['Biomarqueurs', ''], biostat: ['Biostatistique', ''], biophysique: ['Biophysique', 'et physiologie'], reproduction: ['Reproduction', ''], bca: ['Biologie cellulaire', ''],
  'anat-abdomen': ['Anatomie', 'abdomen'], 'anat-tronc': ['Anatomie', 'tronc et membres'], 'anat-tete': ['Anatomie', 'tête et cou'],
};
export const nomComplet = (m: IdMatiere): string => matiere(m)!.nom;
export const decor = (m: IdMatiere, taille = 190): HTMLElement => {
  const i = icone(iconeDeMatiere(m), taille);
  i.setAttribute('stroke-width', '1');
  return h('span', { class: 'decor', 'aria-hidden': 'true' }, i);
};
// Un bloc de matière : `corps` est son contenu, l'icône en décor derrière. `balise` : lien ou bouton, toujours lui qui porte le fond et reçoit l'appui.
export function blocMatiere(m: IdMatiere, balise: 'a' | 'button' | 'div', classe: string, attrs: Record<string, string>, ...corps: (Node | string | null)[]): HTMLElement {
  const el = h(balise, { class: `bloc-matiere ${couleurDe(m)} ${classe}`.trim(), ...(balise === 'button' ? { type: 'button' } : {}), ...attrs }, decor(m), ...corps);
  return el;
}
// Carré du numéro d'un chapitre : bord et fond de la couleur « récent à oublié » ; jamais vu : ni bord ni fond, chiffre de la matière.
export const numeroChapitre = (texte: string | number, m: IdMatiere, f: Fraicheur | null): HTMLElement =>
  h('span', { class: `numero-chap ${couleurDe(m)} ${f ? f.couleur : 'jamais'}${String(texte).length > 3 ? ' long' : ''}`, 'data-couleur': f?.couleur ?? '', 'data-jours-depuis': f ? String(f.n) : '', 'aria-hidden': 'true' }, String(texte));
