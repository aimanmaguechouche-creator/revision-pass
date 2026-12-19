// Onglets vides de l'étape 1 : titre, raccourci vers les réglages de l'onglet, message d'état vide.
import { ONGLETS, type IdOnglet } from '../domain/routes';
import { h } from './dom';
import { icone } from './icones';

export function ecranOnglet(id: IdOnglet): HTMLElement {
  const onglet = ONGLETS.find((o) => o.id === id)!;
  return h(
    'section',
    { class: 'ecran', 'data-ecran': id },
    h(
      'header',
      { class: 'entete' },
      h('h1', {}, onglet.titre),
      h('a', { class: 'bouton-icone', href: `#/reglages/fonctions/${id}`, 'aria-label': `Réglages de l'onglet ${onglet.titre}`, title: `Réglages de l'onglet ${onglet.titre}` }, icone('Settings', 18)),
    ),
    h('p', { class: 'vide' }, `L'onglet ${onglet.titre} est vide pour l'instant. Son contenu arrive dans une prochaine étape.`),
  );
}
