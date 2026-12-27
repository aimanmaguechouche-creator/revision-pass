// Onglets encore vides : titre et message d'état vide. L'accueil porte, en haut à droite, l'état de la sauvegarde et le bouton des Réglages.
import { ONGLETS, type IdOnglet } from '../domain/routes';
import { boutonReglages } from './boutonReglages';
import { h } from './dom';

export function ecranOnglet(id: IdOnglet): HTMLElement {
  const onglet = ONGLETS.find((o) => o.id === id)!;
  return h(
    'section',
    { class: 'ecran', 'data-ecran': id },
    h(
      'header',
      { class: 'entete' },
      h('h1', {}, onglet.titre),
      // L'état de la sauvegarde (le nuage) vient s'y poser : `marquerActif`, src/ui/coque.ts.
      id === 'accueil' ? h('div', { class: 'accueil-etat' }, h('span', { class: 'accueil-fente', 'data-fente-nuage': '' }), boutonReglages('#/reglages', 'Réglages', 44)) : null,
    ),
    h('p', { class: 'vide' }, `L'onglet ${onglet.titre} est vide pour l'instant. Son contenu arrive dans une prochaine étape.`),
  );
}
