// Coque de l'app : bandeau de version de test, bandeau de mise à jour, zone centrale, barre de navigation en bas.
import { ONGLETS } from '../domain/routes';
import { appliquerMiseAJour, miseAJourBloquee, miseAJourDisponible, surChangementMiseAJour } from '../services/miseAJour';
import { EST_TEST } from '../services/version';
import { h } from './dom';
import { icone } from './icones';

export interface Coque {
  racine: HTMLElement;
  centre: HTMLElement;
  marquerActif: (page: string) => void;
}

export function creerCoque(): Coque {
  const centre = h('main', { class: 'centre', id: 'centre', tabindex: '-1' });

  const liens = ONGLETS.map((o) =>
    h('a', { class: 'nav-lien', href: `#/${o.id}`, 'data-nav': o.id, 'aria-label': o.titre }, icone(o.icone, 20), h('span', { class: 'nav-nom' }, o.titre)));
  const reglages = h('a', { class: 'nav-lien nav-reglages', href: '#/reglages', 'data-nav': 'reglages', 'aria-label': 'Réglages', title: 'Réglages' }, icone('Settings', 20));
  const nav = h('nav', { class: 'nav', 'aria-label': 'Navigation principale' }, h('div', { class: 'nav-onglets' }, ...liens), reglages);

  // Version de test : bandeau toujours visible, pour ne jamais la confondre avec la version stable.
  const test = EST_TEST ? h('div', { class: 'bandeau-test', role: 'note' }, 'VERSION DE TEST') : null;

  const texte = h('span', {}, 'Nouvelle version disponible — toucher pour mettre à jour');
  const retour = h('span', { class: 'bandeau-retour', role: 'status' });
  const maj = h('button', { class: 'bandeau-maj', type: 'button', hidden: true }, texte);
  maj.addEventListener('click', async () => {
    retour.textContent = '';
    const probleme = await appliquerMiseAJour();
    if (probleme) retour.textContent = probleme;
  });
  const bandeauMaj = h('div', { class: 'bandeau-maj-zone' }, maj, retour);
  const rafraichir = (): void => {
    maj.hidden = !miseAJourDisponible();
    maj.disabled = miseAJourBloquee();
    texte.textContent = miseAJourBloquee()
      ? 'Nouvelle version disponible — à installer quand l\'activité en cours sera terminée'
      : 'Nouvelle version disponible — toucher pour mettre à jour';
    if (maj.hidden) retour.textContent = '';
  };
  surChangementMiseAJour(rafraichir);

  const racine = h('div', { class: 'coque' }, test, bandeauMaj, centre, nav);

  const marquerActif = (page: string): void => {
    for (const a of racine.querySelectorAll<HTMLElement>('[data-nav]')) {
      if (a.dataset.nav === page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  };
  return { racine, centre, marquerActif };
}
