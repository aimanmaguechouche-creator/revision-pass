// Lecture des PDF avec pdf.js (section 2.4 « iPad et Safari ») : texte de chaque page, nombre d'images, rendu d'une page en
// JPEG pour Gemini. Une page à la fois, chaque page et chaque canvas libérés juste après usage (mémoire limitée de Safari).
// Les fonctions de lecture prennent le document pdf.js déjà ouvert : les mêmes servent dans les tests (Node).
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PageBrute } from '../domain/pages';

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
