// Coque de l'app : bandeau de version de test, bandeau de mise à jour, zone centrale, barre de navigation en bas.
import { ONGLETS } from '../domain/routes';
import { appliquerMiseAJour, miseAJourBloquee, miseAJourDisponible, surChangementMiseAJour } from '../services/miseAJour';
import { MESSAGE_SESSION_EXPIREE } from '../domain/google';
import { lireEtatGoogle, reconnecter, surChangementGoogle } from '../services/google';
import { EST_TEST } from '../services/version';
import { etatBase, surChangementBase } from '../services/donnees';
import { creerIndicateur } from './indicateur';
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
  const indicateur = creerIndicateur();
  const nav = h('nav', { class: 'nav', 'aria-label': 'Navigation principale' }, h('div', { class: 'nav-onglets' }, ...liens), h('div', { class: 'nav-droite' }, indicateur.bouton, reglages));

  // Version de test : bandeau toujours visible, pour ne jamais la confondre avec la version stable.
  const test = EST_TEST ? h('div', { class: 'bandeau-test', role: 'note' }, 'VERSION DE TEST') : null;

  const texte = h('span', {}, 'Nouvelle version disponible — toucher pour mettre à jour');
  const retour = h('span', { class: 'bandeau-retour', role: 'status' });
  const maj = h('button', { class: 'bandeau-maj', type: 'button', hidden: true }, texte);
  let enCours = false;
  maj.addEventListener('click', async () => {
    if (enCours) return;
    enCours = true;
    retour.textContent = 'Préparation de la nouvelle version…'; // une réponse visible tout de suite, même si Safari fait attendre
    const probleme = await appliquerMiseAJour(undefined, undefined, (m) => { retour.textContent = m; });
    enCours = false;
    retour.textContent = probleme ?? '';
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

  // Bandeau Google : session expirée (toucher pour reconnecter) ou mauvais compte. Le bouton est lui-même le geste.
  const texteGoogle = h('span', {});
  const google = h('button', { class: 'bandeau-google', type: 'button', hidden: true, 'data-geste': '' }, texteGoogle);
  google.addEventListener('click', () => { reconnecter(); });
  const rafraichirGoogle = (): void => {
    const s = lireEtatGoogle();
    const visible = (s.etat === 'expiree' || s.etat === 'mauvais-compte') && !!s.compte;
    google.hidden = !visible;
    texteGoogle.textContent = s.etat === 'mauvais-compte' ? `${s.message} Toucher pour reconnecter.` : MESSAGE_SESSION_EXPIREE;
  };
  surChangementGoogle(rafraichirGoogle);
  rafraichirGoogle();

  // Base du navigateur : version plus récente qui demande à l'ouvrir, version plus ancienne qui attend, second onglet.
  const base = h('button', { class: 'bandeau-info', type: 'button', hidden: true, 'data-bandeau-base': '' });
  base.addEventListener('click', () => { if (etatBase.nouvelleVersion) location.reload(); });
  const rafraichirBase = (): void => {
    const texte = etatBase.nouvelleVersion ? 'Nouvelle version : toucher pour recharger'
      : etatBase.bloquee ? 'Une autre fenêtre du site, plus ancienne, est encore ouverte : ferme-la. En attendant, cette version n\'écrit rien.'
      : etatBase.lectureSeule;
    base.hidden = !texte;
    base.textContent = texte;
  };
  surChangementBase(rafraichirBase);
  rafraichirBase();

  const racine = h('div', { class: 'coque' }, test, bandeauMaj, google, base, h('div', { class: 'milieu' }, centre), indicateur.panneau, nav);

  const marquerActif = (page: string): void => {
    for (const a of racine.querySelectorAll<HTMLElement>('[data-nav]')) {
      if (a.dataset.nav === page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  };
  return { racine, centre, marquerActif };
}
