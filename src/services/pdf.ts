// Lecture des PDF avec pdf.js (section 2.4 « iPad et Safari ») : texte de chaque page, nombre d'images, rendu d'une page en
// JPEG pour Gemini. Une page à la fois, chaque page et chaque canvas libérés juste après usage (mémoire limitée de Safari).
// Les fonctions de lecture prennent le document pdf.js déjà ouvert : les mêmes servent dans les tests (Node).
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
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
export interface CodesDessin extends CodesImages { constructPath: number; setFillRGBColor: number }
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
