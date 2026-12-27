// Échap ferme la petite fenêtre ouverte, où que soit le curseur, comme sa croix. Un seul écouteur : la fenêtre se redessine souvent, rien n'est à défaire.
const fermetures = new WeakMap<Element, () => void>();
export const fermerParEchap = (racine: HTMLElement, fermer: () => void): void => { fermetures.set(racine, fermer); };
if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const f = [...document.querySelectorAll('.fenetre-etat-racine:not([hidden])')].reverse().map((x) => fermetures.get(x)).find((x) => x);
  if (!f) return;
  e.preventDefault(); // seulement cette fenêtre : le plein écran, lui, ne bouge pas
  f();
}, true);
