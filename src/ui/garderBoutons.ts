// Un redessin crée tout de nouveau. Ici, un bouton (ou un lien) qui n'a pas changé reste le même élément dans la page : ni un appui, ni le curseur
// du clavier ou de VoiceOver ne le perdent. Le bouton gardé n'agit jamais avec ses anciennes données : touché, il laisse d'abord sa place au
// nouveau, tout de suite, et c'est le nouveau qui reçoit le clic.
const BOUTONS = 'button, a[href]';
const nouveaux = new WeakMap<Element, HTMLElement>(); // bouton gardé -> le nouveau, qui attend

function ceder(e: Event): void {
  const ancien = e.currentTarget as HTMLElement, neuf = nouveaux.get(ancien);
  if (!neuf) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  nouveaux.delete(ancien);
  const curseur = document.activeElement === ancien;
  ancien.replaceWith(neuf);
  if (curseur) neuf.focus({ preventScroll: true });
  neuf.click();
}

// Le même bouton : même fenêtre, même titre, même proposition affichée, même dessin. Une autre proposition sous « Confirmer » : ce n'est plus le même.
function parIdentite(racines: Element[]): Map<string, HTMLElement[]> {
  const m = new Map<string, HTMLElement[]>(), contextes = new Map<Element | null, string>();
  for (const b of racines.flatMap((r) => [...(r.matches(BOUTONS) ? [r] : []), ...r.querySelectorAll(BOUTONS)]) as HTMLElement[]) {
    const f = b.closest('[data-fenetre-reglage]');
    if (!contextes.has(f)) contextes.set(f, f ? [f.getAttribute('data-fenetre-reglage'), f.querySelector('.fenetre')?.getAttribute('aria-label'), ...[...f.querySelectorAll('[data-proposition]')].map((x) => x.textContent)].join('|') : '');
    const cle = `${contextes.get(f)}\n${b.outerHTML}`;
    m.set(cle, [...(m.get(cle) ?? []), b]);
  }
  return m;
}

// À appeler juste avant de remplacer le contenu de `zone` par `neufs` : met les boutons gardés à la place des nouveaux.
export function garderBoutons(zone: HTMLElement, neufs: Element[]): void {
  const anciens = parIdentite([...zone.children]);
  for (const [cle, l] of parIdentite(neufs)) {
    const a = anciens.get(cle);
    // Plusieurs boutons pareils (un par ligne, sans rien qui les distingue) : impossible de dire lequel est lequel, ils sont refaits.
    if (l.length !== 1 || a?.length !== 1) continue;
    const [ancien, neuf] = [a[0]!, l[0]!];
    if (!nouveaux.has(ancien)) ancien.addEventListener('click', ceder, true);
    neuf.replaceWith(ancien);
    nouveaux.set(ancien, neuf);
  }
}
