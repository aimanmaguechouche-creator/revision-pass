// Vraies fiches (dépôt privé) : toutes les étoiles sont rattachées à une notion. Le nombre de signes est recompté directement dans la
// page, sans passer par le découpage en lignes. Aucun contenu de cours ici : les nombres vus à l'œil sont dans etoiles.json (dépôt privé).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { estRetire, lireLegende, policeDeSymboles, preparerPages, type PageElements } from '../src/domain/texteFiche';
import { lireElements } from '../src/services/pdf';

const DOSSIER = resolve(process.env.PASS_TESTS ?? resolve(__dirname, '../../revision-pass-tests'));
const polices = resolve(__dirname, '../node_modules/pdfjs-dist/standard_fonts/') + '/';
const VUES = resolve(DOSSIER, 'etoiles.json');
const vues = (existsSync(VUES) ? JSON.parse(readFileSync(VUES, 'utf8')) : {}) as Record<string, Record<string, number>>; // fichier → page → signes ✪

describe('étoiles des vraies fiches', () => {
  it('les nombres relevés à l\'œil sont présents', () => { expect(Object.keys(vues).length).toBeGreaterThan(0); });
  for (const nom of readdirSync(DOSSIER).filter((n) => /^FC.*\.pdf$/i.test(n))) {
    it(nom, async () => {
      const tache = getDocument({ data: new Uint8Array(readFileSync(resolve(DOSSIER, nom))), standardFontDataUrl: polices, fontExtraProperties: true, verbosity: 0 });
      try {
        const doc = await tache.promise;
        const els: PageElements[] = [];
        for (let p = 1; p <= doc.numPages; p++) els.push(await lireElements(doc, p, OPS));
        const legende = lireLegende(els[0]!.elements);
        const pages = preparerPages(els, els.slice(1).map((_, i) => i + 2), legende);
        for (const p of pages) {
          const src = els[p.page - 1]!;
          const bruts = src.elements.filter((e) => policeDeSymboles(e.police) && !estRetire(e, src)).flatMap((e) => [...e.t.replace(/\s/g, '')]).filter((c) => legende.signes.has(c)).length;
          expect(p.notions.reduce((s, n) => s + n.etoiles, 0), `page ${p.page}`).toBe(bruts);
          expect(p.notions.every((n) => /\p{L}/u.test(n.texte)), `page ${p.page} : notion sans texte`).toBe(true);
          expect(new Set(p.notions.map((n) => n.cle)).size).toBe(p.notions.length);
          for (const n of p.notions) expect(p.lignes.join('\n')).toContain('✪'.repeat(n.etoiles));
          const oeil = vues[nom.normalize('NFC')]?.[String(p.page)];
          if (oeil !== undefined) expect(p.notions.reduce((s, n) => s + n.etoiles, 0), `page ${p.page}, vu à l'œil`).toBe(oeil);
        }
        if (process.env.DETAIL) console.log(nom, JSON.stringify(Object.fromEntries(pages.map((p) => [p.page, p.notions.reduce((s, n) => s + n.etoiles, 0)]))), [...legende.signes].map((c) => c.codePointAt(0)!.toString(16)).join(), legende.illisible);
      } finally {
        await tache.destroy();
      }
    });
  }
});
