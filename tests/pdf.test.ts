// Lecture de PDF fictifs avec pdf.js (Node) : texte par ligne, images, type de page, fichiers cumulatifs (sections 6.3 bis, 6.5 bis).
import { describe, expect, it } from 'vitest';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { analyserPages, comparerFichiers } from '../src/domain/pages';
import { lireCouverture } from '../src/domain/fiches';
import { lirePages } from '../src/services/pdf';
import { creerPdf, type PageFictive } from './aides/pdf';
import { couverture, fichier } from './aides/fiches';

const polices = new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname;
const ouvrir = (octets: Uint8Array) => getDocument({ data: octets, standardFontDataUrl: polices }).promise;
const versPdf = (pages: { lignes: string[]; images: number }[], filigrane = false): Uint8Array =>
  creerPdf(pages.map((p): PageFictive => ({ lignes: p.lignes, image: filigrane || p.images > 1 })));

describe('lecture d\'un PDF avec pdf.js', () => {
  it('fiche tapée avec une image pleine page sur CHAQUE page (filigrane) : toutes les pages de cours sont tapées', async () => {
    const doc = await ouvrir(versPdf(fichier(1, 6).map((p) => ({ ...p, images: 1 })), true));
    const pages = await lirePages(doc, OPS);
    expect(pages.every((p) => p.images >= 1)).toBe(true);
    expect(lireCouverture(pages[0]!.lignes)).toMatchObject({ reconnue: true, numero: 1, edition: '2026-2027' });
    const info = analyserPages(pages);
    expect(info.filter((p, i) => i > 0 && (i % 4 !== 0)).every((p) => p.type === 'tapee')).toBe(true);
    expect(info.map((p) => p.numero)).toEqual([null, 1, 2, 3, 4, 5, 6]);
  });
  it('page scannée avec une couche de texte cachée très incomplète : scannée ; page sans texte : scannée', async () => {
    const doc = await ouvrir(creerPdf([
      { lignes: ['mots épars cachés sous le scan', 'encore quelques mots ici'], image: true, texteInvisible: true },
      { lignes: [], image: true },
    ]));
    const info = analyserPages(await lirePages(doc, OPS));
    expect(info.map((p) => p.type)).toEqual(['scannee', 'scannee']);
  });
  it('deux parties successives : la partie 2 (9 pages) n\'apporte que ses 4 pages nouvelles', async () => {
    const p1 = analyserPages(await lirePages(await ouvrir(versPdf(fichier(2, 5, '1sur2'))), OPS));
    const p2 = analyserPages(await lirePages(await ouvrir(versPdf(fichier(2, 9, '2sur2'))), OPS));
    expect(comparerFichiers(p1, p2, true).nouvelles).toEqual([7, 8, 9, 10]);
  });
  it('accents et ligatures du texte extrait', async () => {
    const doc = await ouvrir(creerPdf([{ lignes: couverture({ numero: 3, titre: 'Électricité' }).lignes }]));
    expect((await lirePages(doc, OPS))[0]!.lignes).toContain('Électricité');
  });
});
