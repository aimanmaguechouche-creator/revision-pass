// Petite fenêtre ouverte par un bouton : fermée par la croix, un appui à côté ou Échap. Fermée, elle n'est pas affichée (`hidden`) : elle ne prend
// aucun appui. Son contenu reste dans la page, prêt avant l'ouverture (les PDF à partager doivent partir dans le geste).
// Sa place est donnée par le CSS seulement (`.fenetre`, src/styles.css) : calculée ici, elle restait fausse au retour d'une autre app (26/12/2026).
import { h } from './dom';
import { icone } from './icones';

// Un double appui sur le bouton : le deuxième tombe sur la fenêtre à peine ouverte (son voile la fermerait, un bouton dessous partirait). Il est ignoré,
// au même endroit et pendant un instant seulement. L'heure est celle de l'appui (`timeStamp`), pas celle de l'iPad.
const DOUBLE_MS = 350, PROCHE_PX = 30;
let ouverture: { t: number; x: number; y: number } | null = null;
const deuxiemeAppui = (e: MouseEvent): void => { if (ouverture && e.detail > 0 && e.timeStamp - ouverture.t < DOUBLE_MS && Math.hypot(e.clientX - ouverture.x, e.clientY - ouverture.y) < PROCHE_PX) { e.preventDefault(); e.stopPropagation(); } };

export interface Fenetre { element: HTMLElement; ouvrir: () => void; fermer: () => void; nettoyer: () => void }

// `sousLeBouton` : en haut à droite, sous le bouton de l'en-tête (« Options ») ; sinon au milieu de l'écran.
export function fenetre(declencheur: HTMLElement, titre: string, id: string, contenu: Node[], surChangement: (ouverte: boolean) => void = () => undefined, sousLeBouton = false): Fenetre {
  const croix = h('button', { class: 'bouton icone', type: 'button', 'aria-label': 'Fermer', 'data-fermer-fenetre': '' }, icone('X', 20));
  const boite = h('div', { class: `fenetre${sousLeBouton ? ' sous-bouton' : ''}`, role: 'dialog', 'aria-label': titre, 'data-fenetre': id },
    h('div', { class: 'fenetre-haut' }, h('h2', {}, titre), croix), h('div', { class: 'fenetre-corps' }, ...contenu));
  const voile = h('div', { class: 'voile', 'data-voile': '' });
  const element = h('div', { hidden: true }, voile, boite);
  const touche = (e: KeyboardEvent): void => { if (e.key === 'Escape') fermer(); };
  const ouvrir = (): void => {
    if (!element.hidden) return;
    element.hidden = false;
    declencheur.setAttribute('aria-expanded', 'true');
    window.addEventListener('keydown', touche);
    surChangement(true);
  };
  const ranger = (): void => window.removeEventListener('keydown', touche);
  const fermer = (): void => {
    if (element.hidden) return;
    element.hidden = true;
    declencheur.setAttribute('aria-expanded', 'false');
    ranger();
    surChangement(false);
  };
  declencheur.setAttribute('aria-haspopup', 'dialog');
  declencheur.setAttribute('aria-expanded', 'false');
  declencheur.addEventListener('click', (e) => { if (element.hidden) ouverture = { t: e.timeStamp, x: e.clientX, y: e.clientY }; ouvrir(); });
  element.addEventListener('click', deuxiemeAppui, true);
  croix.addEventListener('click', fermer);
  voile.addEventListener('click', fermer);
  return { element, ouvrir, fermer, nettoyer: ranger };
}
