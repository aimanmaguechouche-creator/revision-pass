// Zones de toucher : le bouton que je vois est celui qui reçoit l'appui (docs/style.md). Réutilisable pour tout écran du site : amener la page
// dans l'état voulu, puis `await verifierZones(page, 'nom de l'état')`. Vérifié en paysage, en portrait et en fenêtre étroite, avec et sans défilement.
// CAPTURES=<dossier> : garde aussi une capture de chaque état.
import { expect, type Page } from '@playwright/test';

export const TAILLES = { paysage: { width: 1210, height: 834 }, portrait: { width: 834, height: 1210 }, etroit: { width: 600, height: 834 } } as const;
type Taille = keyof typeof TAILLES;

// Tout se passe dans la page. Renvoie la liste des défauts, en clair ; vide : tout va bien. `sans` : écrans dont la mise en page n'est pas encore refaite,
// seule la barre du bas est vérifiée.
export function defautsDeZones(o: { barreSeule: boolean }): { defauts: string[]; vus: number } {
  const TOUCHABLE = 'a[href], button, input, select, textarea, summary, label, [role="button"], [data-carte-seance][data-cote="recto"]';
  const defauts: string[] = [];
  const centre = document.querySelector<HTMLElement>('.centre')!;
  const nav = document.querySelector<HTMLElement>('.nav')!;
  const fenetre = [...document.querySelectorAll<HTMLElement>('.fenetre')].find((f) => f.getClientRects().length > 0) ?? null;
  const nom = (e: Element): string => {
    const d = [...e.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-geste').map((a) => (a.value ? `${a.name}=${a.value}` : a.name)).join(' ');
    return `« ${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)} » [${d || e.className}]`;
  };
  const visible = (e: Element): boolean => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  // Une case dans son étiquette : c'est l'étiquette qui est touchée. Une étiquette sans champ à cocher n'est pas un bouton.
  const garde = (e: Element): boolean => {
    if (e.tagName === 'LABEL') return !!e.querySelector('input[type=checkbox], input[type=radio]');
    if (e.matches('input[type=checkbox], input[type=radio]') && e.closest('label')) return false;
    return visible(e);
  };
  const dansUnePhrase = (e: Element): boolean => e.tagName === 'A' && e.classList.contains('lien') && [...e.parentElement!.childNodes].some((n) => n !== e && n.nodeType === 3 && !!n.textContent!.trim());
  const tous = [...document.querySelectorAll(TOUCHABLE)].filter(garde);
  const barre = tous.filter((e) => nav.contains(e));
  const contenu = o.barreSeule ? [] : fenetre ? tous.filter((e) => fenetre.contains(e)) : tous.filter((e) => !nav.contains(e));
  const touche = (e: Element, x: number, y: number): boolean => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
  const points = (r: DOMRect): [string, number, number][] => [['centre', r.left + r.width / 2, r.top + r.height / 2], ['haut gauche', r.left + 4, r.top + 4], ['haut droite', r.right - 4, r.top + 4], ['bas gauche', r.left + 4, r.bottom - 4], ['bas droite', r.right - 4, r.bottom - 4]];
  const quiEst = (x: number, y: number): string => { const t = document.elementFromPoint(x, y); return t ? `${t.tagName.toLowerCase()}.${String(t.getAttribute('class') ?? '')}` : 'rien'; };
  const examiner = (e: Element, quand: string, coupe: DOMRect | null): void => {
    // Un lien au milieu d'une phrase peut être sur deux lignes : chaque morceau répond, à 4 px de ses bords comme les autres (le vide entre eux n'est pas lui).
    for (const [ou, x, y] of (dansUnePhrase(e) ? [...e.getClientRects()] : [e.getBoundingClientRect()]).flatMap(points)) {
      if (coupe && (x < coupe.left + 2 || x > coupe.right - 2 || y < coupe.top + 2 || y > coupe.bottom - 2)) continue; // caché par le défilement : vu à son tour
      if (!touche(e, x, y)) defauts.push(`${quand} : ${nom(e)}, ${ou} : l'appui va à ${quiEst(x, y)}`);
    }
  };
  const chevauchements = (l: Element[]): void => {
    const rs = l.map((e) => e.getBoundingClientRect());
    l.forEach((a, i) => l.slice(i + 1).forEach((b, j) => {
      const r = rs[i]!, s = rs[i + 1 + j]!;
      if (a.contains(b) || b.contains(a)) return;
      if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 0.5 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 0.5) defauts.push(`chevauchement : ${nom(a)} et ${nom(b)}`);
    }));
  };
  const taille = (e: Element): void => {
    const r = e.getBoundingClientRect();
    if (!dansUnePhrase(e) && (r.width < 43.5 || r.height < 43.5)) defauts.push(`trop petit : ${nom(e)}, ${Math.round(r.width)} × ${Math.round(r.height)}`);
  };
  // La barre du bas : toujours entière à l'écran. Sous une petite fenêtre, son voile la recouvre exprès.
  for (const e of barre) {
    taille(e);
    if (!fenetre) examiner(e, 'barre', null);
    const r = e.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) defauts.push(`hors de l'écran : ${nom(e)}`);
  }
  chevauchements(barre);
  for (const e of contenu) taille(e);
  chevauchements(contenu);
  if (!o.barreSeule && document.documentElement.scrollWidth > innerWidth + 1) defauts.push('la page déborde en largeur');
  if (!o.barreSeule && centre.scrollWidth > centre.clientWidth + 1) defauts.push('le contenu déborde en largeur');
  // Sans défilement, puis tout en bas : ce qui est visible répond sous le doigt.
  const cadre = fenetre ?? centre;
  const depart = cadre.scrollTop;
  const fixes = contenu.filter((e) => !centre.contains(e)); // bandeaux du haut
  const cadreDe = (e: Element): DOMRect | null => (fixes.includes(e) ? null : cadre.getBoundingClientRect());
  for (const [quand, y] of [['sans défilement', 0], ['défilé en bas', cadre.scrollHeight]] as const) { cadre.scrollTop = y; for (const e of contenu) examiner(e, quand, cadreDe(e)); }
  // Chacun, amené à l'écran : il doit pouvoir y être entier, au-dessus de la barre du bas.
  for (const e of contenu) {
    e.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = e.getBoundingClientRect(), c = cadre.getBoundingClientRect(), n = nav.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth + 0.5) defauts.push(`hors de l'écran : ${nom(e)}`);
    if (!fixes.includes(e) && r.height <= c.height && (r.top < c.top - 0.5 || r.bottom > Math.min(c.bottom, fenetre ? innerHeight : n.top) + 0.5)) defauts.push(`pas entier à l'écran, même en défilant : ${nom(e)}`);
    examiner(e, 'défilé jusqu\'à lui', r.height > c.height && !fixes.includes(e) ? c : null);
  }
  cadre.scrollTop = depart;
  return { defauts, vus: barre.length + contenu.length };
}

// Nouvelle taille prise en compte par la page : WebKit n'envoie « resize » qu'environ 0,1 s après, et une fenêtre ouverte ne se replace qu'alors.
async function redessinee(page: Page, largeur: number): Promise<void> {
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(largeur);
  await page.waitForTimeout(300);
}

export async function verifierZones(page: Page, etat: string, o: { tailles?: Taille[]; barreSeule?: boolean } = {}): Promise<void> {
  const avant = page.viewportSize()!;
  const tout: string[] = [];
  for (const t of o.tailles ?? (['paysage', 'portrait', 'etroit'] as Taille[])) {
    if (o.tailles?.length !== 1) { await page.setViewportSize(TAILLES[t]); await redessinee(page, TAILLES[t].width); }
    const r = await page.evaluate(defautsDeZones, { barreSeule: o.barreSeule ?? false });
    expect(r.vus, `${etat} (${t}) : des éléments à toucher`).toBeGreaterThan(9);
    tout.push(...r.defauts.map((d) => `${etat} (${t}) : ${d}`));
    if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/${etat.replace(/[^\p{L}\d]+/gu, '-')}--${t}.png` });
  }
  if (o.tailles?.length !== 1) { await page.setViewportSize(avant); await redessinee(page, avant.width); }
  expect.soft(tout, `zones de toucher, ${etat}`).toEqual([]); // la suite du test continue : tous les défauts en une fois
}
