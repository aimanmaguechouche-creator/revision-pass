// Redessiner une rubrique sans jamais gêner : pendant que j'écris dans un champ, ou le doigt sur un bouton, le dessin attend que
// j'aie fini (redessinée trop tôt, la rubrique perdrait la frappe ou le toucher), puis se fait tout seul. Un curseur garde la sélection
// après le toucher, sans que rien ne soit en cours : une fois lâché, il ne retient plus le dessin.
const enSaisie = (e: Element): boolean => ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName) && (e as HTMLInputElement).type !== 'range';
const CLIC_MAX_MS = 700; // sans clic d'ici là (doigt levé à côté, bouton grisé), le dessin reprend
// `autres` : d'autres morceaux de la page redessinés en même temps, protégés pareil.
export function redessinPrudent(zone: HTMLElement, dessiner: () => void, autres: HTMLElement[] = []): { redessiner: () => void; apresAction: () => void; nettoyer: () => void } {
  const zones = [zone, ...autres];
  let attendu = false;
  let appui = false;
  let sansSaisie = false;
  let clic: ReturnType<typeof setTimeout> | undefined; // doigt levé, le clic n'est pas encore arrivé
  const redessiner = (): void => {
    if (!zone.isConnected) return;
    const actif = document.activeElement;
    attendu = appui || (!sansSaisie && !!actif && zones.some((z) => z.contains(actif)) && enSaisie(actif));
    if (attendu) return;
    sansSaisie = false;
    dessiner();
  };
  // Ce que j'ai demandé est fait : le champ où j'écrivais (Safari y laisse le curseur quand je touche un bouton) ne retient plus le dessin, un nouvel appui si.
  const apresAction = (): void => { sansSaisie = true; redessiner(); };
  const bientot = (): void => void setTimeout(() => { if (attendu) redessiner(); }, 60);
  const finir = (): void => { clearTimeout(clic); if (!appui) return; appui = false; bientot(); };
  // Sur l'iPad, le clic est envoyé à part, après le doigt levé : redessiner entre les deux retirerait le bouton et perdrait l'appui.
  const lever = (): void => { if (!appui) return; clearTimeout(clic); clic = setTimeout(finir, CLIC_MAX_MS); };
  for (const z of zones) {
    z.addEventListener('focusout', bientot);
    z.addEventListener('pointerdown', () => { appui = true; clearTimeout(clic); });
  }
  window.addEventListener('pointerup', lever);
  window.addEventListener('pointercancel', finir); // la page défile : il n'y aura pas de clic
  window.addEventListener('click', finir, true);
  return { redessiner, apresAction, nettoyer: () => { window.removeEventListener('pointerup', lever); window.removeEventListener('pointercancel', finir); window.removeEventListener('click', finir, true); clearTimeout(clic); } };
}
// Plusieurs annonces d'affilée (au démarrage, chaque lecture en fait une) : un seul dessin par image. Pour un écran lent à calculer : sinon ses dessins font
// la queue, et le prochain écran les attend tous. App en arrière-plan : le dessin se fait au retour.
export function parImage(dessiner: () => void): { demander: () => void; arreter: () => void } {
  let image = 0;
  return { demander: () => { image ||= requestAnimationFrame(() => { image = 0; dessiner(); }); }, arreter: () => { cancelAnimationFrame(image); image = 0; } };
}
