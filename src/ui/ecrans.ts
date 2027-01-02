// Onglets encore vides : titre et message d'état vide.
import { ONGLETS, type IdOnglet } from '../domain/routes';
import { h } from './dom';

export function ecranOnglet(id: IdOnglet): HTMLElement {
  const onglet = ONGLETS.find((o) => o.id === id)!;
  return h(
    'section',
    { class: 'ecran', 'data-ecran': id },
    h('header', { class: 'entete' }, h('h1', {}, onglet.titre)),
    h('p', { class: 'vide' }, `L'onglet ${onglet.titre} est vide pour l'instant. Son contenu arrive dans une prochaine étape.`),
  );
}
