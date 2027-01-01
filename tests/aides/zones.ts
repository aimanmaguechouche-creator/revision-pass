// Zones de toucher : le bouton que je vois est celui qui reçoit l'appui (docs/style.md). Réutilisable pour tout écran du site : amener la page
// dans l'état voulu, puis `await verifierZones(page, 'nom de l'état')`. Vérifié en paysage, en portrait, en fenêtre étroite et au format « vrai iPad »
// (marges de sécurité et bande de la version de test), avec et sans défilement ; pendant une séance, barre du bas cachée puis visible.
// CAPTURES=<dossier> : garde aussi une capture de chaque état.
import { expect, type Page } from '@playwright/test';

export const TAILLES = { paysage: { width: 1210, height: 834 }, portrait: { width: 834, height: 1210 }, etroit: { width: 600, height: 834 }, ipad: { width: 1210, height: 834 } } as const;
export const MARGES_IPAD = { haut: 24, bas: 20 };
type Taille = keyof typeof TAILLES;

// Tout se passe dans la page. Renvoie la liste des défauts, en clair ; vide : tout va bien. `sans` : écrans dont la mise en page n'est pas encore refaite,
// seule la barre du bas est vérifiée.
export function defautsDeZones(o: { barreSeule: boolean; margeHaut: number; margeBas: number }): { defauts: string[]; vus: number } {
  const TOUCHABLE = 'a[href], button, input, select, textarea, summary, label, [role="button"], [data-carte-seance][data-cote="recto"]';
  const defauts: string[] = [];
  const centre = document.querySelector<HTMLElement>('.centre')!;
  const nav = document.querySelector<HTMLElement>('.nav')!;
  const fenetre = [...document.querySelectorAll<HTMLElement>('.fenetre')].find((f) => f.getClientRects().length > 0) ?? null;
  const cadre = fenetre?.querySelector<HTMLElement>('.fenetre-corps') ?? centre; // ce qui défile
  const barreCachee = nav.getClientRects().length === 0;
  const basLibre = barreCachee ? innerHeight - o.margeBas : nav.getBoundingClientRect().top;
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
  const tous = [...document.querySelectorAll(TOUCHABLE)].filter((e) => garde(e) && !e.matches('[data-afficher-boutons]')); // celui de VoiceOver : invisible, ne prend aucun appui
  const barre = tous.filter((e) => nav.contains(e));
  const contenu = o.barreSeule ? [] : fenetre ? tous.filter((e) => fenetre.contains(e)) : tous.filter((e) => !nav.contains(e));
  const touche = (e: Element, x: number, y: number): boolean => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
  const points = (r: DOMRect, d = 4): [string, number, number][] => [['centre', r.left + r.width / 2, r.top + r.height / 2], ['haut gauche', r.left + d, r.top + d], ['haut droite', r.right - d, r.top + d], ['bas gauche', r.left + d, r.bottom - d], ['bas droite', r.right - d, r.bottom - d]];
  // Un coin arrondi n'est pas à toucher : le point d'essai est rentré d'un tiers du rayon (au moins 4 px), pour rester dans la forme que je vois.
  const dedans = (e: Element): number => Math.max(4, 0.35 * (parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0));
  const quiEst = (x: number, y: number): string => { const t = document.elementFromPoint(x, y); return t ? `${t.tagName.toLowerCase()}.${String(t.getAttribute('class') ?? '')}` : 'rien'; };
  const examiner = (e: Element, quand: string, coupe: DOMRect | null): void => {
    // Un lien au milieu d'une phrase peut être sur deux lignes : chaque morceau répond, à 4 px de ses bords comme les autres (le vide entre eux n'est pas lui).
    for (const [ou, x, y] of (dansUnePhrase(e) ? [...e.getClientRects()] : [e.getBoundingClientRect()]).flatMap((r) => points(r, dedans(e)))) {
      if (coupe && (x < coupe.left + 2 || x > coupe.right - 2 || y < coupe.top + 2 || y > coupe.bottom - 2)) continue; // caché par le défilement : vu à son tour
      if (!touche(e, x, y)) defauts.push(`${quand} : ${nom(e)}, ${ou} : l'appui va à ${quiEst(x, y)}`);
    }
  };
  // Une liste qui défile dans l'écran (aperçu d'un import, tous les chapitres d'une matière, la semaine de l'Agenda) : seul ce qui en dépasse est caché.
  // Plusieurs peuvent s'emboîter (la semaine défile de haut en bas, et de côté sur un écran étroit) : la coupe est leur partie commune.
  const commun = (a: DOMRect, b: DOMRect): DOMRect => { const x = Math.max(a.left, b.left), y = Math.max(a.top, b.top); return new DOMRect(x, y, Math.max(0, Math.min(a.right, b.right) - x), Math.max(0, Math.min(a.bottom, b.bottom) - y)); };
  const listeDe = (e: Element): DOMRect | null => {
    let r: DOMRect | null = null;
    for (let p = e.parentElement; p && p !== cadre && cadre.contains(p); p = p.parentElement) {
      const s = getComputedStyle(p);
      if ((/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) || (p.matches('.ag-table') && p.scrollWidth > p.clientWidth + 1)) r = r ? commun(r, p.getBoundingClientRect()) : p.getBoundingClientRect();
    }
    return r;
  };
  const visibleDe = (e: Element): DOMRect => { const r = e.getBoundingClientRect(), l = listeDe(e); return l ? commun(r, l) : r; };
  const chevauchements = (l: Element[]): void => {
    const rs = l.map(visibleDe);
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
    if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight - o.margeBas) defauts.push(`hors de l'écran : ${nom(e)}`);
  }
  chevauchements(barre);
  for (const e of contenu) taille(e);
  chevauchements(contenu);
  if (!o.barreSeule && document.documentElement.scrollWidth > innerWidth + 1) defauts.push('la page déborde en largeur');
  if (!o.barreSeule && centre.scrollWidth > centre.clientWidth + 1) defauts.push('le contenu déborde en largeur');
  // Sans défilement, puis tout en bas : ce qui est visible répond sous le doigt.
  const depart = cadre.scrollTop;
  const fixes = contenu.filter((e) => !cadre.contains(e)); // bandeaux du haut, croix d'une petite fenêtre : toujours entiers
  const cadreDe = (e: Element): DOMRect | null => { if (fixes.includes(e)) return null; const c = cadre.getBoundingClientRect(), l = listeDe(e); return l ? commun(c, l) : c; };
  for (const [quand, y] of [['sans défilement', 0], ['défilé en bas', cadre.scrollHeight]] as const) { cadre.scrollTop = y; for (const e of contenu) examiner(e, quand, cadreDe(e)); }
  // Chacun, amené à l'écran : il doit pouvoir y être entier, au-dessus de la barre du bas.
  for (const e of contenu) {
    e.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = e.getBoundingClientRect(), c = cadreDe(e) ?? cadre.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth + 0.5) defauts.push(`hors de l'écran : ${nom(e)}`);
    if (!fixes.includes(e) && r.height <= c.height && (r.top < c.top - 0.5 || r.bottom > Math.min(c.bottom, fenetre ? innerHeight - o.margeBas : basLibre) + 0.5)) defauts.push(`pas entier à l'écran, même en défilant : ${nom(e)}`);
    examiner(e, 'défilé jusqu\'à lui', r.height > c.height && !fixes.includes(e) ? c : null);
  }
  for (const e of [...fixes, ...(fenetre ? [fenetre, fenetre.querySelector('h2')!] : [])]) {
    const r = e.getBoundingClientRect();
    if (r.top < o.margeHaut || r.bottom > innerHeight - o.margeBas || r.left < 0 || r.right > innerWidth) defauts.push(`pas entier dans l'écran : ${nom(e)}`);
  }
  // Une carte de séance : en paysage, l'écran ne défile jamais, et le titre est entier sous les bandeaux.
  if (!o.barreSeule && document.querySelector('.carte-seance') && innerWidth > innerHeight) {
    if (centre.scrollHeight > centre.clientHeight) defauts.push(`l'écran de la carte défile de ${centre.scrollHeight - centre.clientHeight} px`);
    if (document.querySelector('.plein-total .ligne-progression, .coque:not(.plein-total) h1')!.getBoundingClientRect().top < centre.getBoundingClientRect().top) defauts.push('titre de la séance coupé en haut');
  }
  cadre.scrollTop = depart;
  return { defauts, vus: barre.length + contenu.length };
}

// Le vrai iPad : barre d'état en haut, trait d'accueil en bas, et la bande « VERSION DE TEST » (ajoutée si la page testée est la version stable).
export async function vraiIpad(page: Page, oui: boolean): Promise<void> {
  await page.evaluate(([v, m]) => {
    const r = document.documentElement.style;
    for (const [k, x] of [['--marge-haut', m.haut], ['--marge-bas', m.bas]] as const) if (v) r.setProperty(k, `${x}px`); else r.removeProperty(k);
    document.querySelector('[data-bande-essai]')?.remove();
    if (v && !document.querySelector('.bandeau-test')) {
      const b = document.createElement('div');
      b.className = 'bandeau-test'; b.dataset.bandeEssai = ''; b.textContent = 'VERSION DE TEST';
      document.querySelector('.coque')!.prepend(b);
    }
  }, [oui, MARGES_IPAD] as const);
}
// Nouvelle taille prise en compte par la page : WebKit n'envoie « resize » qu'environ 0,1 s après.
async function redessinee(page: Page, largeur: number): Promise<void> {
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(largeur);
  await page.waitForTimeout(300);
}

// Plein écran d'une séance : le montre ou le cache. L'en-tête est caché avec le reste ; Échap fait comme le double appui.
export async function autreEtat(page: Page): Promise<void> {
  const avant = await page.locator('.coque.sans-barre').count();
  if (await page.locator('[data-plein-ecran]').isVisible()) await page.locator('[data-plein-ecran]').click(); else await page.keyboard.press('Escape');
  await expect(page.locator('.coque.sans-barre')).toHaveCount(1 - avant);
  await expect(page.locator('.figee')).toHaveCount(0);
}
// L'en-tête d'une séance à l'écran (flèche, Annuler, Terminer), s'il est caché.
export async function montrerBoutons(page: Page): Promise<void> {
  await expect(page.locator('[data-quitter], [data-plein-ecran]').first()).toBeAttached();
  if (await page.locator('.coque.plein-total').count()) await page.keyboard.press('Escape');
  await expect(page.locator('.coque.plein-total')).toHaveCount(0);
}

export async function verifierZones(page: Page, etat: string, o: { tailles?: Taille[]; barreSeule?: boolean } = {}): Promise<void> {
  await expect(page.locator('.figee')).toHaveCount(0); // un tiers de seconde après un changement de forme, l'écran ignore exprès les appuis
  const avant = page.viewportSize()!;
  const tout: string[] = [];
  const uneSeule = o.tailles?.length === 1;
  const seance = !o.barreSeule && (await page.locator('.fenetre:visible').count()) === 0 && (await page.locator('.coque.en-activite').count()) > 0;
  const sansBarre = (await page.locator('.coque.sans-barre:not(.en-activite)').count()) > 0 // l'aperçu d'un import : tout l'écran, sans les boutons de la barre
    || ((await page.locator('.fenetre:visible').count()) > 0 && (await page.locator('.coque.sans-barre.en-activite').count()) > 0); // une petite fenêtre pendant une séance en plein écran
  for (const t of o.tailles ?? (['paysage', 'portrait', 'etroit', 'ipad'] as Taille[])) {
    if (!uneSeule) { await page.setViewportSize(TAILLES[t]); await redessinee(page, TAILLES[t].width); }
    if (t === 'ipad') await vraiIpad(page, true);
    for (const barre of seance ? ['', ', autre barre'] : ['']) {
      if (barre) await autreEtat(page);
      const marges = t === 'ipad' ? MARGES_IPAD : { haut: 0, bas: 0 };
      const r = await page.evaluate(defautsDeZones, { barreSeule: o.barreSeule ?? false, margeHaut: marges.haut, margeBas: marges.bas });
      expect(r.vus, `${etat} (${t}${barre}) : des éléments à toucher`).toBeGreaterThan(!seance ? (sansBarre ? 1 : 7) : (await page.locator('.coque.plein-total').count()) ? 0 : 2); // plein écran : seulement ceux de l'écran
      tout.push(...r.defauts.map((d) => `${etat} (${t}${barre}) : ${d}`));
      if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/${etat.replace(/[^\p{L}\d]+/gu, '-')}--${t}${barre ? '-barre' : ''}.png` });
      if (barre) await autreEtat(page);
    }
    if (t === 'ipad') await vraiIpad(page, false);
  }
  if (!uneSeule) { await page.setViewportSize(avant); await redessinee(page, avant.width); }
  expect.soft(tout, `zones de toucher, ${etat}`).toEqual([]); // la suite du test continue : tous les défauts en une fois
}
