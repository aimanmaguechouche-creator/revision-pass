// Une question (ou sa correction) tient sur l'écran, le plus grand possible : l'écran est mesuré, puis tout est réduit du strict nécessaire (src/ecrans.css).
//   --q : taille des textes, des cases et des espaces. 1 : ma référence (plein écran, cinq propositions courtes) ; MIN : le plus petit qui reste lisible.
//   --t : taille des images, de la plus petite lisible (0) à la plus grande (1) ; les toucher les agrandit.
// Rien n'est lisible plus petit : l'écran défile, et les boutons du bas restent visibles (`defile`).
import { h } from './dom';

export const MIN = 0.5; // les espaces ; les textes, eux, ne descendent jamais sous 14 px (13 px pour une explication)
// Le plus grand nombre de [min, 1] qui convient, à un pas près ; `min` s'il n'y en a aucun.
export function plusGrand(convient: (x: number) => boolean, min: number): number {
  if (convient(1)) return 1;
  let bas = min, haut = 1;
  for (let i = 0; i < 6; i++) { const x = (bas + haut) / 2; if (convient(x)) bas = x; else haut = x; }
  return bas;
}
export function ajusterQcm(ecran: HTMLElement): { mesurer: () => void; nettoyer: () => void } {
  let vu = '';
  const mesurer = (): void => {
    const centre = ecran.closest<HTMLElement>('.centre'), bloc = ecran.querySelector<HTMLElement>('.qcm-seance');
    if (!centre || !bloc || !bloc.querySelector('[data-question], [data-correction]')) return;
    vu = `${centre.clientWidth} ${centre.clientHeight}`;
    if (bloc.querySelector('details[open]')) return; // une page de consignes ouverte : elle défile, la question ne rapetisse pas
    const essai = (q: number, t: number): boolean => { bloc.style.setProperty('--q', String(q)); bloc.style.setProperty('--t', String(t)); return centre.scrollHeight <= centre.clientHeight; };
    bloc.classList.remove('defile');
    let q = 1, t = 1;
    if (!essai(1, 1)) {
      // Question en image : c'est elle qu'on lit, elle prend la place d'abord. Sinon, le texte d'abord, puis la figure.
      if (bloc.querySelector('.qcm-props.lettres')) { t = plusGrand((x) => essai(MIN, x), 0); q = plusGrand((x) => essai(x, t), MIN); } else { q = plusGrand((x) => essai(x, 0), MIN); t = plusGrand((x) => essai(q, x), 0); }
      bloc.classList.toggle('defile', !essai(q, t));
    }
  };
  // Dès que l'écran est affiché, puis à chaque changement de place (écran tourné). Après la mesure, jamais pendant : sinon le navigateur signale une boucle.
  let image = 0;
  const observateur = new ResizeObserver(() => {
    const centre = ecran.closest<HTMLElement>('.centre');
    if (!centre || `${centre.clientWidth} ${centre.clientHeight}` === vu) return;
    cancelAnimationFrame(image);
    image = requestAnimationFrame(() => { observateur.unobserve(ecran); observateur.observe(centre); mesurer(); });
  });
  observateur.observe(ecran);
  // Plein écran ou non : tout de suite, sans montrer un instant l'ancienne taille.
  const coque = document.querySelector('.coque'), mode = new MutationObserver(mesurer);
  if (coque) mode.observe(coque, { attributes: true, attributeFilter: ['class'] });
  ecran.addEventListener('load', mesurer, true);
  return { mesurer, nettoyer: () => { cancelAnimationFrame(image); observateur.disconnect(); mode.disconnect(); } };
}

// Une image touchée : en grand, par-dessus tout, au moins une fois et demie ce qu'elle était (elle glisse si elle dépasse). Un appui n'importe où, ou Échap, la referme.
export function agrandir(src: string, alt: string, largeur: number, montree: number): void {
  const fermer = h('button', { type: 'button', class: 'bouton icone qcm-grande-fermer', 'aria-label': 'Fermer' }, '×');
  const d = h('dialog', { class: 'qcm-grande', 'aria-label': `${alt} en grand`, 'data-image-grande': '' }, h('img', { src, alt, style: `width: max(min(100%, ${Math.round(largeur * 3)}px), ${Math.round(montree * 1.5)}px)` }), fermer) as HTMLDialogElement;
  d.addEventListener('click', () => d.close());
  d.addEventListener('keydown', (e) => e.stopPropagation()); // Échap ne quitte pas aussi le plein écran
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
export const fermerGrande = (): void => document.querySelectorAll<HTMLDialogElement>('.qcm-grande').forEach((d) => d.remove());
