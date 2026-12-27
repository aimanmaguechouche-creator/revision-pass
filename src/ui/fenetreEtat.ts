// Petite fenêtre dont l'ouverture est décidée par l'état de l'écran (un formulaire en cours, un détail ouvert), pas par un bouton : elle est dessinée
// tant que cet état existe. Même aspect que `fenetre` (voile, croix, Échap). Fermer = appeler `fermer`, qui remet l'état à zéro et redessine.
// Rien de ce qui est tapé n'est perdu par un redessin : l'écran passe par `redessinPrudent`, qui attend tant qu'un champ est en cours de saisie.
import { h } from './dom';
import { fermerParEchap } from './echap';
import { icone } from './icones';

export function fenetreEtat(titre: string, id: string, contenu: Node[], fermer: () => void): HTMLElement {
  const croix = h('button', { class: 'bouton icone', type: 'button', 'aria-label': 'Fermer', 'data-fermer-fenetre': '' }, icone('X', 20));
  const voile = h('div', { class: 'voile', 'data-voile': '' });
  const boite = h('div', { class: 'fenetre fenetre-etat', role: 'dialog', 'aria-label': titre, 'data-fenetre': id },
    h('div', { class: 'fenetre-haut' }, h('h2', {}, titre), croix), h('div', { class: 'fenetre-corps' }, ...contenu));
  croix.addEventListener('click', fermer);
  // Le voile ne ferme rien : un toucher à côté ne doit jamais faire perdre ce qui est tapé. Seules la croix et Échap ferment.
  const racine = h('div', { class: 'fenetre-etat-racine' }, voile, boite);
  fermerParEchap(racine, fermer);
  return racine;
}
