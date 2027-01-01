// Lecture des PDF avec pdf.js (section 2.4 « iPad et Safari ») : texte de chaque page, nombre d'images, rendu d'une page en
// JPEG pour Gemini. Une page à la fois, chaque page et chaque canvas libérés juste après usage (mémoire limitée de Safari).
// Les fonctions de lecture prennent le document pdf.js déjà ouvert : les mêmes servent dans les tests (Node).
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Boite, ImageAnnale, PageAnnale } from '../domain/annales';
import type { PageTexte } from '../domain/emploiDuTemps';
import type { PageBrute } from '../domain/pages';
import type { PageElements, Zone } from '../domain/texteFiche';

interface Element { str?: string; transform?: number[]; hasEOL?: boolean }
// Lignes de texte de haut en bas : éléments regroupés par hauteur (à 2 points près), puis de gauche à droite.
export function lignesDepuisElements(items: Element[]): string[] {
  const lignes: { y: number; parts: { x: number; t: string }[] }[] = [];
  for (const it of items) {
    if (!it.str || !it.transform) continue;
    const y = it.transform[5]!;
    const x = it.transform[4]!;
    let l = lignes.find((z) => Math.abs(z.y - y) <= 2);
    if (!l) lignes.push((l = { y, parts: [] }));
    l.parts.push({ x, t: it.str });
  }
  return lignes.sort((a, b) => b.y - a.y).map((l) => l.parts.sort((a, b) => a.x - b.x).map((p) => p.t).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// Codes d'opérations « dessiner une image » de pdf.js (OPS), passés par l'appelant.
export interface CodesImages { paintImageXObject: number; paintInlineImageXObject: number; paintImageMaskXObject: number; paintImageXObjectRepeat?: number; paintInlineImageXObjectGroup?: number; paintImageMaskXObjectGroup?: number }
const NOMS_IMAGES = ['paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject', 'paintImageXObjectRepeat', 'paintInlineImageXObjectGroup', 'paintImageMaskXObjectGroup'] as const;
const codes = (o: CodesImages): Set<number> => new Set(NOMS_IMAGES.map((n) => o[n]).filter((x): x is number => typeof x === 'number'));

export async function lirePage(doc: PDFDocumentProxy, n: number, ops: CodesImages): Promise<PageBrute> {
  const page = await doc.getPage(n);
  try {
    const liste = await page.getOperatorList();
    const c = codes(ops);
    const images = liste.fnArray.filter((f) => c.has(f)).length;
    const tc = await page.getTextContent();
    return { lignes: lignesDepuisElements(tc.items as Element[]), images };
  } finally {
    page.cleanup();
  }
}
export async function lirePages(doc: PDFDocumentProxy, ops: CodesImages, surPage?: (n: number) => void): Promise<PageBrute[]> {
  const pages: PageBrute[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    pages.push(await lirePage(doc, n, ops));
    surPage?.(n);
  }
  return pages;
}

// Une page en JPEG (environ 1 600 px de large, qualité 0,85) pour Gemini ; le canvas est libéré aussitôt.
export async function pageEnJpeg(doc: PDFDocumentProxy, n: number, largeur = 1600, qualite = 0.85): Promise<Blob> {
  const page = await doc.getPage(n);
  const canvas = document.createElement('canvas');
  try {
    const v1 = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: largeur / v1.width });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport, background: '#ffffff' }).promise;
    return await new Promise<Blob>((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('Image de la page impossible à créer.'))), 'image/jpeg', qualite));
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}

// Éléments d'une page avec le vrai nom de leur police, les surlignages bleus et les traits fins (étoiles et passages barrés).
// Le document doit être ouvert avec `fontExtraProperties: true` (pdf.js 6 : sinon le nom de la police n'est pas transmis).
// getOperatorList AVANT getTextContent : les polices ne sont prêtes qu'après.
export interface CodesDessin extends CodesImages { constructPath: number; setFillRGBColor: number; setStrokeRGBColor?: number }
const estBleu = (c: unknown): boolean => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(c)); if (!m) return false; const [r, v, b] = m.slice(1).map((x) => parseInt(x, 16)) as [number, number, number]; return r < 140 && v > 170 && b > 220; };
export async function lireElements(doc: PDFDocumentProxy, n: number, ops: CodesDessin): Promise<PageElements> {
  const page = await doc.getPage(n);
  try {
    const liste = await page.getOperatorList();
    const c = codes(ops);
    const traits: Zone[] = [];
    const bleus: Zone[] = [];
    let couleur: unknown = '';
    let images = 0;
    liste.fnArray.forEach((f, i) => {
      if (c.has(f)) images++;
      else if (f === ops.setFillRGBColor) couleur = (liste.argsArray[i] as unknown[])[0];
      else if (f === ops.constructPath) {
        const boite = (liste.argsArray[i] as unknown[])[2] as ArrayLike<number> | null | undefined;
        if (!boite || boite.length < 4) return;
        const z: Zone = { x0: boite[0]!, y0: boite[1]!, x1: boite[2]!, y1: boite[3]! };
        if (estBleu(couleur) && z.y1 - z.y0 > 3) bleus.push(z);
        else if (z.y1 - z.y0 <= 1.8 && z.x1 - z.x0 > 1) traits.push(z);
      }
    });
    const tc = await page.getTextContent();
    const noms = new Map<string, string | null>();
    const police = (id: string): string | null => {
      if (!noms.has(id)) {
        let nom: string | null = null;
        try { nom = (page.commonObjs.get(id) as { name?: string }).name ?? null; } catch { /* police inconnue */ }
        noms.set(id, nom);
      }
      return noms.get(id)!;
    };
    const elements = (tc.items as { str?: string; transform?: number[]; width?: number; height?: number; fontName?: string }[]).filter((e) => e.str?.trim() && e.transform)
      .map((e) => ({ t: e.str!, x: e.transform![4]!, y: e.transform![5]!, l: e.width ?? 0, h: e.height || Math.abs(e.transform![3]!) || 10, police: e.fontName ? police(e.fontName) : null }));
    return { elements, traits, bleus, images };
  } finally {
    page.cleanup();
  }
}

// Textes d'une page et leur place, pour un emploi du temps (domain/emploiDuTemps.ts).
export async function lirePositions(doc: PDFDocumentProxy, n: number): Promise<PageTexte> {
  const page = await doc.getPage(n);
  try {
    const tc = await page.getTextContent();
    return { largeur: page.getViewport({ scale: 1 }).width, textes: (tc.items as { str?: string; transform?: number[]; width?: number; height?: number }[]).filter((e) => e.str?.trim() && e.transform).map((e) => ({ t: e.str!, x: e.transform![4]!, y: e.transform![5]!, l: e.width ?? 0, h: e.height || Math.abs(e.transform![3]!) || 10 })) };
  } finally {
    page.cleanup();
  }
}

// ---- annales (étape 6) : texte, images et traits avec leur place, et une zone de page en image sans le filigrane -------------------------------
export interface CodesAnnales extends CodesDessin { save: number; restore: number; transform: number; paintFormXObjectBegin: number; paintFormXObjectEnd: number; endPath: number; stroke: number; closeStroke: number }
type Matrice = [number, number, number, number, number, number];
const fois = (m: Matrice, n: readonly number[]): Matrice => [m[0] * n[0]! + m[2] * n[1]!, m[1] * n[0]! + m[3] * n[1]!, m[0] * n[2]! + m[2] * n[3]!, m[1] * n[2]! + m[3] * n[3]!, m[0] * n[4]! + m[2] * n[5]! + m[4], m[1] * n[4]! + m[3] * n[5]! + m[5]];
const boiteDe = (m: Matrice, x0: number, y0: number, x1: number, y1: number): Boite => {
  const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m[0] * x! + m[2] * y! + m[4], m[1] * x! + m[3] * y! + m[5]]);
  const xs = pts.map((p) => p[0]!), ys = pts.map((p) => p[1]!);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
// Suit la position courante dans la suite des dessins. Le texte, les images et les traits ne sont placés qu'avec elle.
class Suivi {
  m: Matrice = [1, 0, 0, 1, 0, 0];
  private pile: Matrice[] = [];
  constructor(private ops: CodesAnnales) {}
  avancer(f: number, a: unknown): void {
    const o = this.ops;
    if (f === o.save) this.pile.push(this.m);
    else if (f === o.restore || f === o.paintFormXObjectEnd) this.m = this.pile.pop() ?? this.m;
    else if (f === o.transform) this.m = fois(this.m, a as number[]);
    else if (f === o.paintFormXObjectBegin) { this.pile.push(this.m); const t = (a as unknown[] | null)?.[0] as ArrayLike<number> | null; if (t) this.m = fois(this.m, Array.from({ length: 6 }, (_, i) => t[i]!)); }
  }
}
const estImage = (f: number, o: CodesAnnales): boolean => f === o.paintImageXObject || f === o.paintInlineImageXObject || f === o.paintImageMaskXObject;
export async function lirePageAnnale(doc: PDFDocumentProxy, n: number, ops: CodesAnnales): Promise<PageAnnale> {
  const page = await doc.getPage(n);
  try {
    const liste = await page.getOperatorList();
    const suivi = new Suivi(ops);
    const images: ImageAnnale[] = [], traits: Boite[] = [];
    let fond: unknown = '', trait: unknown = '';
    const blanc = (c: unknown): boolean => /^#f{6}$/i.test(String(c));
    liste.fnArray.forEach((f, i) => {
      const a = liste.argsArray[i] as unknown[];
      suivi.avancer(f, a);
      if (estImage(f, ops)) images.push({ ...boiteDe(suivi.m, 0, 0, 1, 1), px: `${String(a[1] ?? (a[0] as { width?: number })?.width)}x${String(a[2] ?? (a[0] as { height?: number })?.height)}` });
      else if (f === ops.setFillRGBColor) fond = a[0];
      else if (f === ops.setStrokeRGBColor) trait = a[0];
      else if (f === ops.constructPath) {
        const b = a[2] as ArrayLike<number> | null | undefined;
        if (a[0] === ops.endPath || !b || b.length < 4) return; // une découpe ne dessine rien
        if (blanc(a[0] === ops.stroke || a[0] === ops.closeStroke ? trait : fond)) return;
        traits.push(boiteDe(suivi.m, b[0]!, b[1]!, b[2]!, b[3]!));
      }
    });
    const v = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    return {
      largeur: v.width, hauteur: v.height, images, traits,
      textes: (tc.items as { str?: string; transform?: number[]; width?: number; height?: number }[]).filter((e) => e.str && e.transform)
        .map((e) => ({ t: e.str!, x: e.transform![4]!, y: e.transform![5]!, l: e.width ?? 0, h: e.height || Math.hypot(e.transform![2]!, e.transform![3]!) || 10 })),
    };
  } finally {
    page.cleanup();
  }
}
type FiltreDessin = (index: number, liste: { fnArray: number[]; argsArray: unknown[] }) => boolean;
// Ne dessine pas ce qui est exactement au même endroit que `sans` : l'image du filigrane ou du logo, repérée par domain/annales.ts, et le voile gris à
// moitié transparent que certains PDF posent sous elle (sans l'image, il assombrirait toute la page).
export function sansImages(sans: readonly Boite[], ops: CodesAnnales): FiltreDessin {
  const suivi = new Suivi(ops);
  let fait = -1;
  return (index, liste) => {
    while (fait < index) { fait++; suivi.avancer(liste.fnArray[fait]!, liste.argsArray[fait]); }
    const f = liste.fnArray[index]!, a = liste.argsArray[index] as unknown[] | null;
    const trace = f === ops.constructPath && a?.[0] !== ops.endPath ? (a?.[2] as ArrayLike<number> | null | undefined) : null;
    if (!estImage(f, ops) && !trace) return true;
    const b = trace ? boiteDe(suivi.m, trace[0]!, trace[1]!, trace[2]!, trace[3]!) : boiteDe(suivi.m, 0, 0, 1, 1);
    return !sans.some((s) => Math.abs(s.x0 - b.x0) < 3 && Math.abs(s.y0 - b.y0) < 3 && Math.abs(s.x1 - b.x1) < 3 && Math.abs(s.y1 - b.y1) < 3);
  };
}
// Un morceau de page en image, sans le filigrane. `nouveauCanvas` : pour les tests, qui n'ont pas de navigateur.
export async function dessinerZone(doc: PDFDocumentProxy, z: Boite & { p: number }, sans: readonly Boite[], ops: CodesAnnales, largeur: number, nouveauCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(z.p);
  try {
    const echelle = Math.min(4, largeur / Math.max(1, z.x1 - z.x0));
    const v0 = page.getViewport({ scale: echelle });
    const [xa, ya] = v0.convertToViewportPoint(z.x0, z.y1) as [number, number];
    const viewport = page.getViewport({ scale: echelle, offsetX: -xa, offsetY: -ya });
    const canvas = nouveauCanvas();
    canvas.width = Math.max(1, Math.round((z.x1 - z.x0) * echelle));
    canvas.height = Math.max(1, Math.round((z.y1 - z.y0) * echelle));
    await page.render({ canvas, viewport, background: '#ffffff', operationsFilter: sansImages(sans, ops) as never }).promise;
    return canvas;
  } finally {
    page.cleanup();
  }
}
