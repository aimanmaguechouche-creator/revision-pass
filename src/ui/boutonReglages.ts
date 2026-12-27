// Bouton à curseurs qui ouvre les Réglages (docs/style.md) : 44 px sur l'accueil, 46 px dans l'en-tête d'un onglet.
import { h } from './dom';
import { icone } from './icones';

export const boutonReglages = (href: string, nom: string, taille: 44 | 46 = 46): HTMLElement =>
  h('a', { class: `bouton-reglages t${taille}`, href, 'aria-label': nom, title: nom, 'data-reglages-onglet': '' }, icone('SlidersHorizontal', 20));
