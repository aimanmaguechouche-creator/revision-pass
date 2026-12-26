// Petite fenêtre ouverte par un bouton : fermée par la croix, un appui à côté ou Échap. Fermée, elle n'est pas affichée (`hidden`) : elle ne prend
// aucun appui. Son contenu reste dans la page, prêt avant l'ouverture (les PDF à partager doivent partir dans le geste).
import { h } from './dom';
import { icone } from './icones';

export interface Fenetre { element: HTMLElement; ouvrir: () => void; fermer: () => void; nettoyer: () => void }
const MARGE = 12;

export function fenetre(declencheur: HTMLElement, titre: string, id: string, contenu: Node[], surChangement: (ouverte: boolean) => void = () => undefined): Fenetre {
  const croix = h('button', { class: 'bouton icone', type: 'button', 'aria-label': 'Fermer', 'data-fermer-fenetre': '' }, icone('X', 20));
  const boite = h('div', { class: 'fenetre', role: 'dialog', 'aria-label': titre, 'data-fenetre': id }, h('div', { class: 'fenetre-haut' }, h('h2', {}, titre), croix), ...contenu);
  const voile = h('div', { class: 'voile', 'data-voile': '' });
  const element = h('div', { hidden: true }, voile, boite);
  // Sous le bouton, ou au-dessus s'il y a plus de place ; toujours entière à l'écran au-dessus de la barre du bas (elle défile si besoin), même si le
  // bouton est sorti de l'écran, par exemple quand je tourne l'iPad.
  const placer = (): void => {
    if (element.hidden) return;
    const b = declencheur.getBoundingClientRect();
    const zone = document.querySelector('.centre')?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
    const [min, max] = [zone.top + MARGE, zone.bottom - MARGE];
    const [debut, fin] = [b.top, b.bottom].map((y) => Math.max(zone.top, Math.min(y, zone.bottom))) as [number, number];
    const dessous = max - fin - 8, dessus = debut - 8 - min;
    const bas = dessous >= 280 || dessous >= dessus;
    const l = boite.offsetWidth;
    boite.style.left = `${Math.max(MARGE, Math.min(b.right - l, innerWidth - l - MARGE))}px`;
    boite.style.maxHeight = `${Math.min(Math.max(200, bas ? dessous : dessus), max - min)}px`;
    const haut = boite.offsetHeight;
    boite.style.top = `${Math.max(min, Math.min(bas ? fin + 8 : debut - 8 - haut, max - haut))}px`;
  };
  const touche = (e: KeyboardEvent): void => { if (e.key === 'Escape') fermer(); };
  const ouvrir = (): void => {
    if (!element.hidden) return;
    element.hidden = false;
    declencheur.setAttribute('aria-expanded', 'true');
    placer();
    window.addEventListener('resize', placer);
    window.addEventListener('keydown', touche);
    surChangement(true);
  };
  const ranger = (): void => { window.removeEventListener('resize', placer); window.removeEventListener('keydown', touche); };
  const fermer = (): void => {
    if (element.hidden) return;
    element.hidden = true;
    declencheur.setAttribute('aria-expanded', 'false');
    ranger();
    surChangement(false);
  };
  declencheur.setAttribute('aria-haspopup', 'dialog');
  declencheur.setAttribute('aria-expanded', 'false');
  declencheur.addEventListener('click', ouvrir);
  croix.addEventListener('click', fermer);
  voile.addEventListener('click', fermer);
  return { element, ouvrir, fermer, nettoyer: ranger };
}
