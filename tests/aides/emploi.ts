// Emplois du temps inventés, avec la mise en page des vrais PDF de la fac (positions seulement) : aucun cours, aucun nom ni horaire réel ici.
import type { PageTexte, Texte } from '../../src/domain/emploiDuTemps';

export interface CaseFac { h: string; med?: string; ue?: string; sous?: string | string[]; titre?: string | string[]; prof?: string; bcc?: string }
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const TIRETS = '----';
export const X = [405, 1007, 1606, 2209, 2813], HAUTS = [2042, 1543, 1023, 523];
export function enLettres(iso: string, plus = 0): string {
  const d = new Date(Date.parse(`${iso}T00:00:00Z`) + plus * 86_400_000);
  return `${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export const centre = (t: string, x: number, y: number, h = 30): Texte => { const l = t.length * h * 0.45; return { t, x: x - l / 2, y, l, h }; };
// `rangs` : de haut en bas, une case par jour du lundi au jeudi. `taille` : la typographie change d'une semaine à l'autre.
export function pageFac(lundi: string, rangs: (CaseFac | null)[][], o: { semaine?: string; edite?: string; taille?: number; vendredi?: string[] } = {}): PageTexte {
  const t: Texte[] = [centre('PASS', 170, 2192, 48), centre(enLettres(lundi), 946, 2192, 48), centre('au', 1488, 2192, 48), centre(enLettres(lundi, 4), 1965, 2192, 48), centre('SEMAINE', 2754, 2192, 48), centre(o.semaine ?? '09', 2990, 2192, 48)];
  JOURS.forEach((_, i) => t.push(centre(enLettres(lundi, i), X[i]!, 2115, 40)));
  (o.vendredi ?? ['Suivre les indications', 'de la formation']).forEach((l, i) => t.push(centre(l, X[4]!, 1700 - 35 * i)));
  t.push(centre('Pour toute information complémentaire, merci de contacter le bureau', 344, 95, 20), centre('bureau@exemple.fr', 105, 67, 20), centre(o.edite ?? '01/12/2026', 3134, 68, 24));
  const taille = o.taille ?? 30;
  rangs.forEach((rang, r) => rang.forEach((c, i) => {
    if (!c) return;
    const x = X[i]!, y = HAUTS[r]!;
    t.push(centre(c.h, x, y, 35));
    ['MED', 'MAIEU', 'DENT', 'PHARMA', 'KINE'].forEach((n, k) => { const cx = x + (k - 2) * 117; t.push(centre(n, cx, y - 44, 20), centre(k === 0 ? c.med ?? 'OUI' : 'NON', cx, y - 88, 20)); });
    const lignes = (v: string | string[] | undefined, milieu: number, h: number): void => { const l = v === undefined ? [] : [v].flat(); l.forEach((z, k) => t.push(centre(z, x, y - milieu + ((l.length - 1) / 2 - k) * h * 1.17, h))); };
    lignes(c.bcc ?? (c.ue && c.ue !== TIRETS ? 'BCC2' : TIRETS), 146, taille);
    lignes(c.ue, 196, taille); lignes(c.sous, 258, taille); lignes(c.titre, 338, taille - 5); lignes(c.prof, 412, taille);
  }));
  return { largeur: 3218, textes: t };
}
export const pageMineure = (jours: { date: string; cases: string[] }[]): PageTexte => ({ largeur: 842, textes: jours.flatMap((j, i) => {
  const x = 72 + i * 95, d = enLettres(j.date).replace(/ (\d) /, ' 0$1 ').replace(/\b[a-zéû]/g, (c) => c.toUpperCase());
  return [centre(d.replace(' ', '  '), x, 380, 5), ...j.cases.map((c, k) => centre(c, x, 360 - 12 * k, 5))];
}).concat([centre('Module inventé 4h', 140, 271, 5)]) });

// Le même emploi du temps, dans un vrai fichier PDF.
export function pdfEmploi(pages: PageTexte[]): Uint8Array {
  const objets: string[] = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'], kids: number[] = [];
  const latin1 = (t: string): string => t.replace(/([\\()])/g, '\\$1');
  for (const p of pages) {
    // Tz : chaque texte prend exactement la largeur annoncée, à peu près (Helvetica, 0,5 em en moyenne).
    const flux = p.textes.map((x) => `BT /F1 ${x.h} Tf 90 Tz ${x.x.toFixed(1)} ${x.y.toFixed(1)} Td (${latin1(x.t)}) Tj ET`).join('\n');
    objets.push(`<< /Length ${flux.length} >>\nstream\n${flux}\nendstream`);
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.largeur} ${Math.round(p.largeur * 0.707)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objets.length} 0 R >>`);
    kids.push(objets.length);
  }
  objets[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objets[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let s = '%PDF-1.4\n';
  const places = objets.map((o, i) => { const n = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; });
  const xref = s.length;
  s += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${places.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
}
