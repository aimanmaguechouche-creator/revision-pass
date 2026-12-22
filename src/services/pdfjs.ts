// Chargement de pdf.js dans le navigateur (version « legacy », la plus compatible avec Safari), à la demande seulement.
// Réglé avec isEvalSupported: false (section 2.4, partie « Code ») ; worker, cmaps, polices standard, profils de couleur et
// wasm sont servis par le site lui-même, en chemins relatifs (GitHub Pages sert le site depuis un sous-dossier).
import urlWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { CodesDessin } from './pdf';

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let module: Promise<Pdfjs> | null = null;
export function chargerPdfjs(): Promise<Pdfjs> {
  module ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = urlWorker;
    return m;
  }).catch((e) => { module = null; throw e; });
  return module;
}
const dossier = (nom: string): string => new URL(`pdfjs/${nom}/`, document.baseURI).href;

// polices : transmettre le vrai nom de chaque police (étoiles des fiches) ; plus de mémoire, donc seulement quand il le faut.
export async function ouvrirPdf(octets: Uint8Array, polices = false): Promise<{ doc: PDFDocumentProxy; ops: CodesDessin; fermer: () => Promise<void> }> {
  const m = await chargerPdfjs();
  // pdf.js 6 n'a plus aucun « eval » (option retirée par Mozilla) : isEvalSupported: false reste écrit, sans effet, et la politique
  // de sécurité du site (pas de 'unsafe-eval') bloquerait de toute façon toute évaluation de code.
  const parametres: Parameters<Pdfjs['getDocument']>[0] & { isEvalSupported: false } = {
    data: octets,
    isEvalSupported: false,
    fontExtraProperties: polices,
    cMapUrl: dossier('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: dossier('standard_fonts'),
    iccUrl: dossier('iccs'),
    wasmUrl: dossier('wasm'),
  };
  const tache = m.getDocument(parametres);
  const doc = await tache.promise;
  return { doc, ops: m.OPS, fermer: () => tache.destroy() };
}
