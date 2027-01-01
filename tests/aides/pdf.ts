// Fabrique de PDF fictifs pour les tests (section 12 bis : aucun de mes documents). Chaque page : des lignes de texte
// (police Helvetica), et si demandé une image pleine page (filigrane ou page scannée) dessinée sous le texte.
import type { PageAnnale } from '../../src/domain/annales';
export interface PageFictive { lignes: string[]; image?: boolean; texteInvisible?: boolean; annale?: PageAnnale } // annale : textes et images placés, tels quels

const latin1 = (t: string): string => t.replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?').replace(/([\\()])/g, '\\$1');

export function creerPdf(pages: PageFictive[]): Uint8Array {
  const objets: string[] = [];
  const ajouter = (o: string): number => { objets.push(o); return objets.length; };
  const catalogue = ajouter('');
  const arbre = ajouter('');
  const police = ajouter('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  // Étoiles des fiches : le signe « µ » dans une police Wingdings (« texte ✪✪ » dans une ligne).
  const symboles = ajouter('<< /Type /Font /Subtype /Type1 /BaseFont /AAAAAA+Wingdings-Regular /Encoding /WinAnsiEncoding >>');
  // Image grise 8 × 8 : étirée sur toute la page.
  const pixels = 'c0'.repeat(64);
  const image = ajouter(`<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${pixels.length + 1} >>\nstream\n${pixels}>\nendstream`);
  const kids: number[] = [];
  for (const p of pages) {
    const ops: string[] = [];
    for (const i of p.annale?.images ?? []) ops.push(`q ${i.x1 - i.x0} 0 0 ${i.y1 - i.y0} ${i.x0} ${i.y0} cm /Im1 Do Q`);
    for (const t of p.annale?.textes ?? []) ops.push(`BT /F1 ${t.h} Tf ${t.x} ${t.y} Td (${latin1(t.t)}) Tj ET`);
    if (p.image) ops.push('q 595 0 0 842 0 0 cm /Im1 Do Q');
    ops.push('BT /F1 11 Tf 14 TL');
    if (p.texteInvisible) ops.push('3 Tr');
    ops.push('50 800 Td');
    for (const l of p.lignes) {
      const [, texte, signes] = /^(.*?)(✪*)$/.exec(l)!;
      ops.push(`(${latin1(texte!)}) Tj${signes ? ` /F2 11 Tf (${'\u00b5'.repeat(signes.length)}) Tj /F1 11 Tf` : ''} T*`);
    }
    ops.push('ET');
    const flux = ops.join('\n');
    const contenu = ajouter(`<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`);
    kids.push(ajouter(`<< /Type /Page /Parent ${arbre} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${police} 0 R /F2 ${symboles} 0 R >> /XObject << /Im1 ${image} 0 R >> >> /Contents ${contenu} 0 R >>`));
  }
  objets[catalogue - 1] = `<< /Type /Catalog /Pages ${arbre} 0 R >>`;
  objets[arbre - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let sortie = '%PDF-1.4\n';
  const positions: number[] = [];
  objets.forEach((o, i) => { positions.push(sortie.length); sortie += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = sortie.length;
  sortie += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  sortie += `trailer\n<< /Size ${objets.length + 1} /Root ${catalogue} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(sortie, (c) => c.charCodeAt(0) & 0xff);
}
