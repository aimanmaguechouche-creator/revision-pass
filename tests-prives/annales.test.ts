// Étape 6 : les vrais chapitres d'annales SupMédical (dossier Annales/ du dépôt privé) contre la grille transcrite à la main (annales.json). Ce dépôt-ci est
// public : aucun nom de fichier ni énoncé ici.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { anneeMin, assembler, estCalcul, idQuestion, lireCorrige, lireCouvertureAnnale, lireSujet, preparer, type PageAnnale, type PageLue, type QuestionLue, type SujetLu } from '../src/domain/annales';
import type { IdMatiere } from '../src/domain/matieres';
import { lirePageAnnale } from '../src/services/pdf';

const ICI = resolve(import.meta.dirname, '../../revision-pass-tests');
interface Attendu { m: IdMatiere; sujet: string; corrige: string; titre: string; partie: string | null; grille: boolean; consignes?: number; formulaire?: number; questions: Record<string, string>; figures?: Record<string, number[]> }
const attendus = existsSync(resolve(ICI, 'annales.json')) ? JSON.parse(readFileSync(resolve(ICI, 'annales.json'), 'utf8')) as Attendu[] : [];

async function lire(nom: string): Promise<PageAnnale[]> {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(resolve(ICI, 'Annales', nom))), isEvalSupported: false, verbosity: 0 } as never).promise;
  const r: PageAnnale[] = [];
  for (let n = 1; n <= doc.numPages; n++) r.push(await lirePageAnnale(doc, n, OPS as never));
  return r;
}
it('les résultats attendus sont là', () => { expect(attendus.length).toBeGreaterThan(3); });

describe.each(attendus.map((a, i) => ({ nom: `chapitre ${i + 1} (${a.m})`, a })))('$nom', ({ a }) => {
  let brutS: PageAnnale[], brutC: PageAnnale[], s: PageLue[], c: PageLue[], sujet: SujetLu, lu: { questions: QuestionLue[]; avis: string[] };
  const cle = (q: QuestionLue): string => idQuestion(a.m, q.b, q.n).replace(`${a.m}:`, '');
  beforeAll(async () => {
    brutS = await lire(a.sujet); brutC = await lire(a.corrige);
    s = preparer(brutS); c = preparer(brutC);
    sujet = lireSujet(s, { calcul: estCalcul(a.m) });
    lu = assembler(sujet, lireCorrige(c, sujet.questions), anneeMin(a.m));
  }, 60_000);

  it('première page : titre, partie, sujet ou corrigé', () => {
    expect(lireCouvertureAnnale(s[0]!, brutS[0]!)).toMatchObject({ titre: a.titre, partie: a.partie, role: 'sujet' });
    expect(lireCouvertureAnnale(c[0]!, brutC[0]!)).toMatchObject({ titre: a.titre, partie: a.partie, role: 'corrige' });
  });
  it('chaque question a son année, son numéro et les réponses de SupMédical', () => {
    expect(Object.fromEntries(lu.questions.map((q) => [cle(q), q.rep]))).toEqual(a.questions);
    if (a.grille) expect(lu.questions.filter((q) => !q.grille).map(cle)).toEqual([]);
    expect(lu.avis).toEqual([]);
    expect(lu.questions.filter((q) => q.avis.length).map((q) => [cle(q), q.avis])).toEqual([]);
  });
  it('aucune question avant la limite', () => {
    expect(Math.min(...lu.questions.map((q) => q.b.annee))).toBeGreaterThanOrEqual(a.m === 'biostat' || a.m === 'biophysique' ? 2011 : 2021);
  });
  it('cinq propositions, un énoncé, une zone dans le sujet et dans le corrigé', () => {
    for (const q of lu.questions) {
      expect(q.items.length, cle(q)).toBe(5);
      expect(q.enonce.length, cle(q)).toBeGreaterThan(20);
      expect(q.zones.length, cle(q)).toBeGreaterThan(0);
      if (q.b.annee >= 2020) expect(q.zonesCorrige.length, cle(q)).toBeGreaterThan(0); // avant 2020, le corrigé détaillé n'existe pas : la grille seule
      expect(q.gemini).toBe(false);
      expect(q.image, cle(q)).toBe(estCalcul(a.m));
    }
  });
  it('consignes et formulaire repérés', () => { expect([sujet.consignes, sujet.formulaire]).toEqual([a.consignes ?? null, a.formulaire ?? null]); });
  it('figures découpées autour de l’image, sans rien autour', () => {
    expect(lu.questions.filter((q) => q.figures.length).map(cle).sort()).toEqual(Object.keys(a.figures ?? {}).sort());
    for (const [k, [p, x0, y0, x1, y1]] of Object.entries(a.figures ?? {}) as [string, [number, number, number, number, number]][]) {
      const f = lu.questions.find((q) => cle(q) === k)!.figures[0]!;
      expect(f.p).toBe(p);
      expect(f.x0).toBeLessThanOrEqual(x0 + 1); expect(f.y0).toBeLessThanOrEqual(y0 + 1);
      expect(f.x1).toBeGreaterThanOrEqual(x1 - 1); expect(f.y1).toBeGreaterThanOrEqual(y1 - 1);
      expect((f.x1 - f.x0) * (f.y1 - f.y0)).toBeLessThan((x1 - x0) * (y1 - y0) * 1.6);
    }
  });
});
