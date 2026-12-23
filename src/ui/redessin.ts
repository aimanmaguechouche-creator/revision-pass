// Redessiner une rubrique sans jamais gêner : pendant que j'écris dans un champ, ou le doigt sur un bouton, le dessin attend que
// j'aie fini (redessinée trop tôt, la rubrique perdrait la frappe ou le toucher), puis se fait tout seul. Un curseur garde la sélection
// après le toucher, sans que rien ne soit en cours : une fois lâché, il ne retient plus le dessin.
const enSaisie = (e: Element): boolean => ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName) && (e as HTMLInputElement).type !== 'range';
export function redessinPrudent(zone: HTMLElement, dessiner: () => void): { redessiner: () => void; nettoyer: () => void } {
  let attendu = false;
  let appui = false;
  const redessiner = (): void => {
    if (!zone.isConnected) return;
    const actif = document.activeElement;
    attendu = appui || (!!actif && zone.contains(actif) && enSaisie(actif));
    if (!attendu) dessiner();
  };
  const bientot = (): void => void setTimeout(() => { if (attendu) redessiner(); }, 60);
  const lever = (): void => { appui = false; bientot(); };
  zone.addEventListener('focusout', bientot);
  zone.addEventListener('pointerdown', () => { appui = true; });
  window.addEventListener('pointerup', lever);
  window.addEventListener('pointercancel', lever);
  return { redessiner, nettoyer: () => { window.removeEventListener('pointerup', lever); window.removeEventListener('pointercancel', lever); } };
}
