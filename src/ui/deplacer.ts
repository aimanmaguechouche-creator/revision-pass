// Appui long (0,4 s) puis glisser, au doigt, pour changer l'ordre d'éléments d'une même boîte (étape 15, point 17). Un appui court reste un appui.
// Seul l'ordre à l'écran bouge pendant le geste ; à la fin, `fini` reçoit les identifiants dans le nouvel ordre, ou `null` si rien n'a changé.
export const APPUI_LONG_MS = 400;
const BOUGE_PX = 10;
let porte: HTMLElement | null = null;
let tenu: HTMLElement | null = null; // le doigt est posé dessus, l'appui long n'est peut-être pas encore là
// Vrai dès que le doigt est posé : l'écran ne doit pas être redessiné, sinon l'élément s'en irait sous le doigt.
export const enDeplacement = (): boolean => !!tenu && tenu.isConnected;

export function deplacable(boite: HTMLElement, selecteur: string, fini: (ids: string[] | null) => void): HTMLElement {
  const attribut = selecteur.slice(1, -1);
  const ids = (): string[] => [...boite.querySelectorAll(selecteur)].map((x) => x.getAttribute(attribut)!);
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  let depart = { x: 0, y: 0 };
  let premier = 0; // le doigt qui porte
  let avant: string[] = [];
  const laisser = (): void => {
    clearTimeout(minuteur);
    porte?.classList.remove('porte');
    porte = tenu = null;
  };
  boite.addEventListener('touchstart', (e) => {
    if (porte?.isConnected) return; // la paume ou un second doigt pendant le glisser : le geste continue
    laisser();
    const t = e.touches[0], x = (e.target as Element).closest<HTMLElement>(selecteur);
    if (e.touches.length !== 1 || !t || !x || (e.target as Element).closest('[data-faire-note]')) return;
    depart = { x: t.clientX, y: t.clientY };
    tenu = x;
    premier = t.identifier;
    minuteur = setTimeout(() => { avant = ids(); porte = x; x.classList.add('porte'); }, APPUI_LONG_MS);
  }, { passive: true });
  boite.addEventListener('touchmove', (e) => {
    const t = [...e.touches].find((x) => x.identifier === premier);
    if (!t) return;
    if (!porte) { if (Math.hypot(t.clientX - depart.x, t.clientY - depart.y) > BOUGE_PX) { clearTimeout(minuteur); tenu = null; } return; } // je défile
    if (e.cancelable) e.preventDefault();
    // Près du bord, la boîte défile : les notes cachées se rejoignent aussi.
    const defile = boite.scrollHeight > boite.clientHeight ? boite : boite.closest<HTMLElement>('.fenetre-corps');
    if (defile) { const r = defile.getBoundingClientRect(); if (t.clientY < r.top + 36) defile.scrollTop -= 14; else if (t.clientY > r.bottom - 36) defile.scrollTop += 14; }
    const sous = document.elementFromPoint(t.clientX, t.clientY)?.closest<HTMLElement>(selecteur);
    if (!sous || sous === porte || sous.parentElement !== porte.parentElement) return;
    // Avant ou après celui que je survole, selon d'où je viens.
    porte.compareDocumentPosition(sous) & Node.DOCUMENT_POSITION_FOLLOWING ? sous.after(porte) : sous.before(porte);
  }, { passive: false });
  boite.addEventListener('touchend', (e) => {
    if (porte && [...e.touches].some((t) => t.identifier === premier)) return; // c'est l'autre doigt qui se lève
    const etaitPorte = !!porte;
    laisser();
    if (!etaitPorte) return;
    if (e.cancelable) e.preventDefault(); // un appui long ne s'ouvre pas
    const apres = ids();
    fini(apres.join() === avant.join() ? null : apres);
  });
  boite.addEventListener('touchcancel', () => {
    if (!porte) { laisser(); return; }
    laisser();
    fini(null); // le geste est interrompu : l'écran redessiné reprend l'ordre d'avant
  });
  boite.addEventListener('contextmenu', (e) => e.preventDefault());
  return boite;
}
