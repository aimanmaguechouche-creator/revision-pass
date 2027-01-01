// Étape 6, livraison 2 : les vrais QE, Séances, colles et EBC (dossier Annales/ du dépôt privé) contre leurs réponses transcrites à la main (series.json).
// Ce dépôt-ci est public : aucun nom de fichier ni énoncé ici.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { assembler, estCalcul, lireCorrige, lireSujet, preparer, type CorrigeLu, type PageAnnale, type PageLue, type QuestionLue, type SujetLu } from '../src/domain/annales';
import type { IdMatiere } from '../src/domain/matieres';
import { bandeauSerie, desaccord, grouperSeries, lireCouvertureSerie, nomSerie, serieDuNom, type FichierSerie } from '../src/domain/series';
import { lirePageAnnale } from '../src/services/pdf';

const ICI = resolve(import.meta.dirname, '../../revision-pass-tests');
interface Paire { m: IdMatiere; sujet: string; corrige: string; nom: string; questions: Record<string, string>; figures: string[] }
interface Attendus { paires: Paire[]; seuls: { m: IdMatiere; sujet?: string; corrige?: string; nom: string; nb: number; formulaire?: number }[]; ebc: Omit<Paire, 'figures'> & { pages: Record<string, [number, number]> }; ignores: string[] }
const a = JSON.parse(readFileSync(resolve(ICI, 'series.json'), 'utf8')) as Attendus;
async function lire(nom: string): Promise<{ brutes: PageAnnale[]; pages: PageLue[] }> {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(resolve(ICI, 'Annales', nom))), isEvalSupported: false, verbosity: 0 } as never).promise;
  const brutes: PageAnnale[] = [];
  for (let n = 1; n <= doc.numPages; n++) brutes.push(await lirePageAnnale(doc, n, OPS as never));
  return { brutes, pages: preparer(brutes) };
}
it('les résultats attendus sont là', () => { expect(existsSync(resolve(ICI, 'series.json')) && a.paires.length).toBeGreaterThan(3); });

describe.each(a.paires.map((x, i) => ({ nom: `série ${i + 1} (${x.m})`, x })))('$nom', ({ x }) => {
  let lu: { questions: QuestionLue[]; avis: string[] }, s: Awaited<ReturnType<typeof lire>>, c: Awaited<ReturnType<typeof lire>>;
  beforeAll(async () => {
    s = await lire(x.sujet); c = await lire(x.corrige);
    const fixe = bandeauSerie(serieDuNom(x.sujet)!, '2025-2026'), calcul = estCalcul(x.m), sujet = lireSujet(s.pages, { calcul, fixe });
    lu = assembler(sujet, lireCorrige(c.pages, sujet.questions, new Map(), 0, fixe), 0);
  }, 60_000);
  it('chaque question a son numéro et sa bonne réponse, sans rien à vérifier', () => {
    expect(Object.fromEntries(lu.questions.map((q) => [q.n, q.rep]))).toEqual(x.questions);
    expect([lu.avis, lu.questions.flatMap((q) => q.avis)]).toEqual([[], []]);
  });
  it('énoncé, cinq propositions, zones, figures', () => {
    for (const q of lu.questions) { expect(q.items.length, `Q${q.n}`).toBe(5); expect(q.enonce.length).toBeGreaterThan(20); expect(q.enonce).not.toMatch(/SUJET|[Gg]rille de réponses|Prénom/); expect(q.zones.length * q.zonesCorrige.length).toBeGreaterThan(0); }
    if (!estCalcul(x.m)) expect(lu.questions.filter((q) => q.figures.length || q.image).map((q) => String(q.n))).toEqual(x.figures);
  });
  it('nom et première page disent la même chose', () => {
    expect(nomSerie(serieDuNom(x.sujet)!)).toBe(x.nom);
    const [cs, cc] = [lireCouvertureSerie(s.pages[0]!, s.brutes[0]!), lireCouvertureSerie(c.pages[0]!, c.brutes[0]!)];
    expect([cs.role, cc.role]).toEqual([x.sujet.startsWith('Colle 5') ? null : 'sujet', 'corrige']);
    expect([desaccord(cs.serie!, cc.serie!), desaccord(serieDuNom(x.sujet)!, cs.serie!)]).toEqual([null, null]);
  });
});

describe('séance dont le sujet et le corrigé ne vont pas ensemble', () => {
  it('jamais appariés, ni par leur nom ni par leur première page ; formulaire en images et pages blanches : pas des questions', async () => {
    const [s, c] = [a.seuls.find((x) => x.sujet)!, a.seuls.find((x) => x.corrige)!];
    const f = (nom: string): FichierSerie => ({ id: nom, nom, m: s.m, annee: 'precedente', version: '1', dossier: 'QE' });
    expect(grouperSeries([f(s.sujet!), f(c.corrige!)]).map((g) => [nomSerie(g.s), g.sujet?.nom ?? null, g.corrige?.nom ?? null])).toEqual([[s.nom, s.sujet, null], [c.nom, null, c.corrige]]);
    const [ps, pc] = [await lire(s.sujet!), await lire(c.corrige!)];
    expect(desaccord(lireCouvertureSerie(ps.pages[0]!, ps.brutes[0]!).serie!, lireCouvertureSerie(pc.pages[0]!, pc.brutes[0]!).serie!)).toMatch(/deux documents différents/);
    const fixe = bandeauSerie(serieDuNom(s.sujet!)!, null), sujet: SujetLu = lireSujet(ps.pages, { calcul: true, fixe }), corrige: CorrigeLu = lireCorrige(pc.pages, null, new Map(), 0, fixe);
    expect([sujet.questions.map((q) => q.n), sujet.avis, sujet.formulaire]).toEqual([Array.from({ length: s.nb }, (_, i) => i + 1), [], s.formulaire]);
    expect(new Set(sujet.questions.map((q) => q.type))).toEqual(new Set(['unique']));
    expect(corrige.details.map((d) => d.n)).toEqual(Array.from({ length: c.nb }, (_, i) => i + 1));
  }, 60_000);
});
it('tous les fichiers du dossier : chaque sujet avec son corrigé, les listes de notes ignorées', () => {
  const noms = readdirSync(resolve(ICI, 'Annales')).filter((n) => /colle|ebc|qe|seance/i.test(n));
  const g = grouperSeries(noms.map((nom): FichierSerie => ({ id: nom, nom, m: 'bca', annee: 'precedente', version: '1', dossier: 'QE' })));
  expect(g.filter((x) => x.sujet && x.corrige).map((x) => [x.sujet!.nom, x.corrige!.nom]).sort()).toEqual([...a.paires, a.ebc].map((x) => [x.sujet, x.corrige]).sort());
  expect(noms.filter((n) => !serieDuNom(n)).sort()).toEqual([...a.ignores].sort());
});
