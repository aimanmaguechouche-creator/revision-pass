// Lecteur PDF intégré (pdf.js, sections 2.4 « iPad et Safari » et 7.3) : défilement fluide, zoom, texte sélectionnable, bouton « Télécharger ».
// Le document est ouvert en entier, mais seules les pages visibles et leurs voisines sont dessinées : les autres sont libérées
// en sortant de l'écran (canvas à 0, couche de texte retirée, page.cleanup()), jamais plus de MAX_DESSINEES à la fois et une
// seule en cours de dessin. Tout texte venu du PDF passe par pdf.js (couche de texte) ou textContent, jamais par du HTML.
import 'pdfjs-dist/web/pdf_viewer.css';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { chargerPdfjs, ouvrirPdf } from '../services/pdfjs';
import { ZOOM_MAX, ZOOM_MIN, zoomPince, zoomSuivant } from '../domain/cours';
import { h } from './dom';
import { icone } from './icones';
import { partager, preparerPdf } from './partage';

export const MAX_DESSINEES = 5; // pages dessinées en même temps (visibles + voisines), au plus
const MAX_PIXELS = 6_000_000; // aire maximale d'un canvas : Safari recharge la page brutalement quand la mémoire des canvas déborde
const MARGE = 12; // px autour des pages

export interface OptionsLecteur {
  octets: Uint8Array;
  nomFichier: string;
  page: number;
  // Éléments ajoutés au début de la barre (bouton retour, titre) par l'écran qui contient le lecteur.
  debutBarre?: (Node | string)[];
  surPage?: (n: number, total: number) => void;
}
export interface Lecteur {
  element: HTMLElement;
  ouvrir: () => Promise<void>;
  allerA: (n: number) => void;
  detruire: () => Promise<void>;
  pageCourante: () => number;
  nbPages: () => number;
}

interface Dessinee { n: number; page: PDFPageProxy; canvas: HTMLCanvasElement | null; couche: HTMLElement | null; tache: RenderTask | null; texte: { cancel: () => void } | null }

export function creerLecteur(o: OptionsLecteur): Lecteur {
  const defilement = h('div', { class: 'lecteur-defilement', tabindex: '0', 'data-defilement': '', 'aria-label': 'Pages de la fiche' });
  const zoomTexte = h('span', { class: 'lecteur-zoom', 'data-zoom': '', 'aria-live': 'polite' }, '100 %');
  const champPage = h('input', { class: 'champ court lecteur-page-champ', type: 'text', inputmode: 'numeric', 'aria-label': 'Numéro de page', 'data-numero-page': '', value: String(o.page) });
  const total = h('span', { class: 'lecteur-total', 'data-total-pages': '' }, '/ …');
  const moins = h('button', { class: 'bouton-icone lecteur-bouton', type: 'button', 'aria-label': 'Zoom arrière', 'data-zoom-moins': '' }, icone('Minus', 18));
  const plus = h('button', { class: 'bouton-icone lecteur-bouton', type: 'button', 'aria-label': 'Zoom avant', 'data-zoom-plus': '' }, icone('Plus', 18));
  const telecharger = h('button', { class: 'bouton lecteur-telecharger', type: 'button', 'data-telecharger': '', 'aria-label': 'Télécharger' }, icone('Download', 18), h('span', {}, 'Télécharger'));
  const barre = h('div', { class: 'lecteur-barre' }, ...(o.debutBarre ?? []),
    h('div', { class: 'lecteur-outils' }, moins, zoomTexte, plus, h('span', { class: 'lecteur-sep' }), champPage, total, telecharger));
  const element = h('div', { class: 'lecteur', 'data-lecteur': '' }, barre, defilement);

  // Le fichier à partager est préparé dès l'ouverture : l'appui l'envoie tout de suite, sans attente (section 7.3 bis).
  const fichierPret = preparerPdf(o.octets, o.nomFichier);
  telecharger.addEventListener('click', () => { void partager(fichierPret); });

  let doc: PDFDocumentProxy | null = null;
  let fermerDoc: (() => Promise<void>) | null = null;
  let pdfjs: Awaited<ReturnType<typeof chargerPdfjs>> | null = null;
  let tailles: { l: number; h: number }[] = []; // taille de chaque page en points PDF
  let zoom = 1; // 1 = largeur de la page ajustée à l'écran
  let echelle = 1; // pixels CSS par point PDF
  let generation = 0; // augmente à chaque changement de zoom ou de largeur : un dessin d'avant est jeté
  let detruit = false;
  const cases: HTMLElement[] = [];
  const dessinees = new Map<number, Dessinee>();
  const proches = new Set<number>(); // pages dans la zone visible élargie
  let voulues = new Set<number>(); // pages choisies par le dernier `planifier` (au plus MAX_DESSINEES)
  let courante = o.page;
  let enCours: Promise<void> = Promise.resolve();
  let planifie = false;
  let reference = 0; // largeur (en points) de la page qui fixe l'échelle

  const nb = (): number => doc?.numPages ?? 0;
  const calculerEchelle = (): void => {
    const dispo = Math.max(200, defilement.clientWidth - 2 * MARGE);
    echelle = (dispo / reference) * zoom;
  };
  const dimensionner = (i: number): void => {
    const t = tailles[i]!;
    cases[i]!.style.width = `${Math.round(t.l * echelle)}px`;
    cases[i]!.style.height = `${Math.round(t.h * echelle)}px`;
  };

  // ---- dessin d'une page, libération ------------------------------------------------------------------------------------
  function liberer(n: number): void {
    const d = dessinees.get(n);
    if (!d) return;
    dessinees.delete(n);
    try { d.tache?.cancel(); } catch { /* déjà terminé */ }
    try { d.texte?.cancel(); } catch { /* déjà terminé */ }
    if (d.canvas) { d.canvas.width = 0; d.canvas.height = 0; d.canvas.remove(); }
    d.couche?.remove();
    cases[n - 1]?.removeAttribute('data-etat');
    try { d.page.cleanup(); } catch { /* sans importance */ }
  }
  async function dessiner(n: number, gen: number): Promise<void> {
    if (!doc || dessinees.has(n)) return;
    const page = await doc.getPage(n);
    const d: Dessinee = { n, page, canvas: null, couche: null, tache: null, texte: null };
    if (detruit || gen !== generation || !voulues.has(n)) { try { page.cleanup(); } catch { /* */ } return; }
    dessinees.set(n, d);
    const boite = cases[n - 1]!;
    try {
      const vue = page.getViewport({ scale: echelle });
      boite.style.width = `${Math.round(vue.width)}px`;
      boite.style.height = `${Math.round(vue.height)}px`;
      boite.style.setProperty('--total-scale-factor', String(echelle));
      boite.style.setProperty('--scale-round-x', '1px');
      boite.style.setProperty('--scale-round-y', '1px');
      let sortie = Math.min(window.devicePixelRatio || 1, 3);
      while (sortie > 1 && vue.width * vue.height * sortie * sortie > MAX_PIXELS) sortie = Math.max(1, sortie - 0.25);
      // Même à 1 pixel par pixel CSS (zoom fort), jamais plus de MAX_PIXELS : la page est alors un peu moins nette, jamais un rechargement.
      sortie = Math.min(sortie, Math.sqrt(MAX_PIXELS / (vue.width * vue.height)));
      const canvas = document.createElement('canvas');
      canvas.className = 'lecteur-canvas';
      canvas.width = Math.round(vue.width * sortie);
      canvas.height = Math.round(vue.height * sortie);
      canvas.style.width = `${Math.round(vue.width)}px`;
      canvas.style.height = `${Math.round(vue.height)}px`;
      d.canvas = canvas;
      const tache = page.render({ canvas, viewport: page.getViewport({ scale: echelle * sortie }), background: '#ffffff' });
      d.tache = tache;
      await tache.promise;
      d.tache = null;
      if (detruit || gen !== generation || dessinees.get(n) !== d) return;
      if (boite.dataset.etat === 'erreur') boite.replaceChildren();
      boite.append(canvas);
      // Couche de texte : texte sélectionnable, invisible, par-dessus l'image de la page.
      const couche = h('div', { class: 'textLayer', 'data-couche-texte': '' });
      boite.append(couche);
      d.couche = couche;
      const texte = new pdfjs!.TextLayer({ textContentSource: page.streamTextContent(), container: couche, viewport: vue });
      d.texte = texte;
      await texte.render();
      d.texte = null;
      boite.setAttribute('data-etat', 'dessinee');
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'RenderingCancelledException') return; // page libérée pendant son dessin
      liberer(n);
      boite.setAttribute('data-etat', 'erreur');
      boite.textContent = `La page ${n} n'a pas pu être dessinée.`;
    }
  }

  // Choisit les pages à dessiner : les plus proches de la page courante parmi celles de la zone visible élargie.
  function planifier(): void {
    if (planifie || detruit) return;
    planifie = true;
    queueMicrotask(() => {
      planifie = false;
      if (detruit || !doc) return;
      const centre = courante;
      const choisies = [...proches].sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre) || a - b).slice(0, MAX_DESSINEES);
      voulues = new Set(choisies);
      for (const n of [...dessinees.keys()]) if (!voulues.has(n)) liberer(n);
      const gen = generation;
      for (const n of choisies) {
        if (dessinees.has(n)) continue;
        enCours = enCours.then(() => dessiner(n, gen)).catch(() => undefined); // une page à la fois : mémoire et fluidité
      }
    });
  }

  // ---- position, numéro de page -------------------------------------------------------------------------------------------
  function pageAuMilieu(): number {
    const repere = defilement.scrollTop + defilement.clientHeight * 0.35;
    let r = 1;
    for (let i = 0; i < cases.length; i++) { if (cases[i]!.offsetTop <= repere) r = i + 1; else break; }
    return r;
  }
  let rafScroll = 0;
  defilement.addEventListener('scroll', () => {
    if (rafScroll) return;
    rafScroll = requestAnimationFrame(() => {
      rafScroll = 0;
      const n = pageAuMilieu();
      if (n !== courante) { courante = n; planifier(); o.surPage?.(n, nb()); }
      if (document.activeElement !== champPage) champPage.value = String(n);
    });
  }, { passive: true });
  const allerA = (n: number): void => {
    const i = Math.min(Math.max(1, Math.round(n)), Math.max(1, nb())) - 1;
    const c = cases[i];
    if (!c) return;
    defilement.scrollTop = c.offsetTop - MARGE / 2;
    courante = i + 1;
    champPage.value = String(courante);
    planifier();
  };
  champPage.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const n = Number(champPage.value.replace(/\D/g, '')); if (n) allerA(n); champPage.blur(); } });
  champPage.addEventListener('change', () => { const n = Number(champPage.value.replace(/\D/g, '')); if (n) allerA(n); });

  // ---- zoom, largeur -------------------------------------------------------------------------------------------------------
  // Remet toutes les cases à la bonne taille en gardant à l'écran la même partie de la fiche.
  function remettreEnPage(): void {
    const n = pageAuMilieu();
    const c = cases[n - 1];
    const fraction = c && c.offsetHeight ? (defilement.scrollTop + defilement.clientHeight * 0.35 - c.offsetTop) / c.offsetHeight : 0;
    generation++;
    for (const k of [...dessinees.keys()]) liberer(k);
    calculerEchelle();
    for (let i = 0; i < cases.length; i++) dimensionner(i);
    const apres = cases[n - 1];
    if (apres) defilement.scrollTop = apres.offsetTop + fraction * apres.offsetHeight - defilement.clientHeight * 0.35;
    zoomTexte.textContent = `${Math.round(zoom * 100)} %`;
    moins.disabled = zoom <= ZOOM_MIN;
    plus.disabled = zoom >= ZOOM_MAX;
    planifier();
  }
  const appliquerZoom = (z: number): void => {
    if (Math.abs(z - zoom) < 1e-6) return;
    zoom = z;
    remettreEnPage();
  };
  const changerZoom = (sens: 1 | -1): void => appliquerZoom(zoomSuivant(zoom, sens));
  moins.addEventListener('click', () => changerZoom(-1));
  plus.addEventListener('click', () => changerZoom(1));
  // Pincement à deux doigts (ou au pavé tactile) : il zoome le PDF seulement, jamais toute la page du site. Pendant le geste, les pages
  // sont agrandies par une simple transformation (aucun redessin) ; le vrai zoom est appliqué quand les doigts se lèvent.
  const pages = h('div', { class: 'lecteur-pages' });
  let pince: { depart: number; facteur: number; x: number; y: number } | null = null;
  const pincerDebut = (x: number, y: number): void => {
    const r = defilement.getBoundingClientRect();
    pince = { depart: zoom, facteur: 1, x: x - r.left + defilement.scrollLeft, y: y - r.top + defilement.scrollTop };
    pages.style.transformOrigin = `${pince.x}px ${pince.y}px`;
  };
  const pincerPendant = (facteur: number): void => {
    if (!pince) return;
    const f = zoomPince(pince.depart, facteur) / pince.depart;
    pince.facteur = f;
    pages.style.transform = `scale(${f})`;
  };
  const pincerFin = (): void => {
    if (!pince) return;
    const { depart, facteur } = pince;
    pince = null;
    pages.style.transform = '';
    pages.style.transformOrigin = '';
    appliquerZoom(zoomPince(depart, facteur));
  };
  const ecart = (t: TouchList): number => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
  let ecartDepart = 0;
  defilement.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) { ecartDepart = ecart(e.touches) || 1; pincerDebut((e.touches[0]!.clientX + e.touches[1]!.clientX) / 2, (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2); }
  }, { passive: true });
  defilement.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2 || !pince) return;
    e.preventDefault(); // sinon Safari agrandit toute la page
    pincerPendant(ecart(e.touches) / ecartDepart);
  }, { passive: false });
  const finTouche = (e: TouchEvent): void => { if (pince && e.touches.length < 2) pincerFin(); };
  defilement.addEventListener('touchend', finTouche);
  defilement.addEventListener('touchcancel', finTouche);
  // Safari de bureau (pavé tactile) : événements « gesture » ; autres navigateurs : molette avec Ctrl.
  let gestureDepart = 1;
  for (const nom of ['gesturestart', 'gesturechange', 'gestureend'] as const) {
    defilement.addEventListener(nom, (e) => {
      e.preventDefault();
      const scale = (e as unknown as { scale?: number }).scale ?? 1;
      if (nom === 'gesturestart') { const r = defilement.getBoundingClientRect(); pincerDebut(r.left + r.width / 2, r.top + r.height / 2); gestureDepart = scale || 1; }
      else if (nom === 'gesturechange') pincerPendant(scale / gestureDepart);
      else pincerFin();
    });
  }
  let finMolette = 0;
  defilement.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    if (!pince) pincerDebut(e.clientX, e.clientY);
    pincerPendant((pince?.facteur ?? 1) * Math.exp(-e.deltaY * 0.01));
    clearTimeout(finMolette);
    finMolette = window.setTimeout(pincerFin, 160);
  }, { passive: false });

  let largeurVue = 0;
  let minuteurTaille = 0;
  const surTaille = new ResizeObserver(() => {
    if (!doc || defilement.clientWidth === largeurVue) return;
    clearTimeout(minuteurTaille);
    minuteurTaille = window.setTimeout(() => { if (!detruit && doc && defilement.clientWidth !== largeurVue) { largeurVue = defilement.clientWidth; remettreEnPage(); } }, 150);
  });

  // Tailles exactes de toutes les pages, mesurées en arrière-plan ; une page au-dessus de l'écran qui change de hauteur
  // décale la position (Safari n'a pas d'ancrage de défilement) : on compense.
  async function mesurer(): Promise<void> {
    for (let n = 2; n <= nb() && !detruit; n++) {
      const page = await doc!.getPage(n);
      const v = page.getViewport({ scale: 1 });
      try { page.cleanup(); } catch { /* */ }
      const i = n - 1;
      const ancien = tailles[i]!;
      if (Math.abs(ancien.l - v.width) > 0.5 || Math.abs(ancien.h - v.height) > 0.5) {
        tailles[i] = { l: v.width, h: v.height };
        const c = cases[i]!;
        const avant = c.offsetHeight;
        const dessus = c.offsetTop + avant <= defilement.scrollTop;
        dimensionner(i);
        if (dessus) defilement.scrollTop += c.offsetHeight - avant;
      }
      if (n % 8 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  }

  const observateur = new IntersectionObserver((entrees) => {
    for (const e of entrees) {
      const n = Number((e.target as HTMLElement).dataset.page);
      if (e.isIntersecting) proches.add(n);
      else proches.delete(n);
    }
    planifier();
  }, { root: defilement, rootMargin: '100% 0px 100% 0px' });

  async function ouvrir(): Promise<void> {
    // pdf.js « emporte » le tableau d'octets qu'on lui donne : il en reçoit une copie, l'original sert au téléchargement.
    const ouvert = await ouvrirPdf(o.octets.slice());
    if (detruit) { await ouvert.fermer().catch(() => undefined); return; }
    doc = ouvert.doc;
    fermerDoc = ouvert.fermer;
    pdfjs = await chargerPdfjs();
    if (detruit) { await detruire(); return; }
    const premiere = await doc.getPage(1);
    const v = premiere.getViewport({ scale: 1 });
    try { premiere.cleanup(); } catch { /* */ }
    reference = v.width;
    tailles = Array.from({ length: doc.numPages }, () => ({ l: v.width, h: v.height }));
    total.textContent = `/ ${doc.numPages}`;
    largeurVue = defilement.clientWidth;
    calculerEchelle();
    defilement.append(pages);
    for (let i = 0; i < doc.numPages; i++) {
      const c = h('div', { class: 'lecteur-page', 'data-page': String(i + 1), 'data-page-lecteur': String(i + 1) });
      cases.push(c);
      pages.append(c);
      dimensionner(i);
    }
    courante = Math.min(Math.max(1, o.page), doc.numPages);
    champPage.value = String(courante);
    allerA(courante);
    for (const c of cases) observateur.observe(c);
    surTaille.observe(defilement);
    moins.disabled = zoom <= ZOOM_MIN;
    plus.disabled = zoom >= ZOOM_MAX;
    void mesurer().catch(() => undefined);
    o.surPage?.(courante, doc.numPages);
  }

  async function detruire(): Promise<void> {
    if (detruit && !doc) return;
    detruit = true;
    generation++;
    observateur.disconnect();
    surTaille.disconnect();
    cancelAnimationFrame(rafScroll);
    clearTimeout(minuteurTaille);
    clearTimeout(finMolette);
    for (const n of [...dessinees.keys()]) liberer(n);
    const f = fermerDoc;
    doc = null;
    fermerDoc = null;
    element.remove();
    await f?.().catch(() => undefined);
  }

  return { element, ouvrir, allerA, detruire, pageCourante: () => courante, nbPages: nb };
}
