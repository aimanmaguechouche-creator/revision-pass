// Étape 6, livraison 2 : les vrais QE, Séances, colles et EBC (dossier Annales/ du dépôt privé) contre leurs réponses transcrites à la main (series.json).
// Ce dépôt-ci est public : aucun nom de fichier ni énoncé ici.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { assembler, chercheLeFaux, estCalcul, lireCorrige, lireSujet, preparer, reponsesDuDetail, type CorrigeLu, type PageAnnale, type PageLue, type QuestionLue, type SujetLu } from '../src/domain/annales';
import { LOT } from '../src/domain/chapitreQuestion';
import type { IdMatiere } from '../src/domain/matieres';
import { itemsMontres } from '../src/domain/questions';
import { bandeauSerie, desaccord, grouperSeries, lireCouvertureSerie, nomSerie, serieDuNom, type FichierSerie } from '../src/domain/series';
import { RAISON_SERIES } from '../src/domain/rangement';
import type { PageGemini } from '../src/domain/scanAnnales';
import { lirePageAnnale } from '../src/services/pdf';
import { fichier, monde } from '../tests/aides/mondeAnnales';

const ICI = resolve(import.meta.dirname, '../../revision-pass-tests');
interface Paire { m: IdMatiere; sujet: string; corrige: string; nom: string; questions: Record<string, string>; figures: string[] }
interface Attendus { paires: Paire[]; seuls: { m: IdMatiere; sujet?: string; corrige?: string; nom: string; nb: number; formulaire?: number }[]; ebc: Omit<Paire, 'figures'> & { pages: Record<string, [number, number]> }; ignores: string[]; inexactes: { seul: Record<string, string>; paires: { sujet: string; corrige: string; n: number; rep: string; libre?: boolean }[] } }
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
it('« laquelle est inexacte » : la réponse à cocher est l’item FAUX, d’après le détail comme d’après la lettre', async () => {
  const seul = a.seuls.find((x) => x.corrige)!, fixe = bandeauSerie(serieDuNom(seul.corrige!)!, null), c = lireCorrige((await lire(seul.corrige!)).pages, null, new Map(), 0, fixe);
  for (const [n, rep] of Object.entries(a.inexactes.seul)) expect(reponsesDuDetail('unique', [], 'Parmi les propositions suivantes, quelle est la proposition inexacte ?', c.details.find((d) => d.n === Number(n))!.vf), n).toBe(rep);
  for (const x of a.inexactes.paires) {
    const [s, k] = [await lire(x.sujet), await lire(x.corrige)], annale = x.libre ? fixe : undefined; // `libre` : un sujet sans année au-dessus de ses questions
    const q = lireSujet(s.pages, { calcul: true, ...(annale ? { fixe: annale } : {}) }), lu = assembler(q, lireCorrige(k.pages, q.questions, new Map(), 0, annale ?? null), annale ? 0 : 2011).questions.find((y) => y.n === x.n && (annale || y.b.annee === 2025))!;
    expect(chercheLeFaux(lu.enonce)).toBe(true);
    if (x.libre) continue; // document CAPEC : son corrigé (énoncé recopié, puis la lettre) sera lu à l'étape 8
    expect(lu.rep).toBe(x.rep);
    expect(itemsMontres({ ...lu, items: lu.items.map((i) => ({ ...i, ...(lu.vf[i.l] === undefined ? {} : { v: lu.vf[i.l]! }) })) }).map((i) => [i.l, i.vrai, i.juste])).toEqual([...'ABCDE'].map((l) => [l, l !== x.rep, l === x.rep]));
  }
}, 60_000);
it('tous les fichiers du dossier : chaque sujet avec son corrigé, les listes de notes ignorées', () => {
  const noms = readdirSync(resolve(ICI, 'Annales')).filter((n) => /colle|ebc|qe|seance/i.test(n));
  const g = grouperSeries(noms.map((nom): FichierSerie => ({ id: nom, nom, m: 'bca', annee: 'precedente', version: '1', dossier: 'QE' })));
  expect(g.filter((x) => x.sujet && x.corrige).map((x) => [x.sujet!.nom, x.corrige!.nom]).sort()).toEqual([...a.paires, a.ebc].map((x) => [x.sujet, x.corrige]).sort());
  expect(noms.filter((n) => !serieDuNom(n)).sort()).toEqual([...a.ignores].sort());
});

// Le même chemin que dans le site, avec les vrais PDF ; seules les réponses de Gemini sont simulées (B : le chapitre ; C : la lecture des images).
const suivi = (nom: string, m: IdMatiere) => fichier(nom, nom, { matiere: m, chemin: '', raison: RAISON_SERIES, genre: 'qcm' });
it('B : les questions des Séances et des colles, rangées une par une, jamais celles des QE ; rien de redemandé', async () => {
  const l = a.paires, connus = [{ n: 1, titre: 'Chapitre un' }, { n: 2, titre: 'Chapitre deux' }], pdf: Record<string, PageAnnale[]> = {};
  for (const x of l) { pdf[x.sujet] = (await lire(x.sujet)).brutes; pdf[x.corrige] = (await lire(x.corrige)).brutes; }
  const w = await monde({ fichiers: l.flatMap((x) => [suivi(x.sujet, x.m), suivi(x.corrige, x.m)]), pdf, connus });
  w.e.ranger = (q) => (q.n % 3 ? 1 + (q.n % 2) : null);
  await w.annales.travailler();
  const nb = (x: Paire): number => Object.keys(x.questions).length, rangees = l.filter((x) => serieDuNom(x.sujet)!.t !== 'qe');
  expect(w.annales.toutes()).toHaveLength(l.reduce((n, x) => n + nb(x), 0));
  expect(w.e.lots.flat().sort()).toEqual(w.annales.toutes().filter((q) => q.s !== 'qe').map((q) => q.id).sort());
  expect(w.e.lots.flat()).toHaveLength(rangees.reduce((n, x) => n + nb(x), 0));
  expect(w.e.lots.length).toBe([...new Set(rangees.map((x) => x.m))].reduce((n, m) => n + Math.ceil(rangees.filter((x) => x.m === m).reduce((k, x) => k + nb(x), 0) / LOT), 0)); // par lots de 25, une matière à la fois
  expect(w.annales.toutes().every((q) => (q.s === 'qe' ? !q.chap : q.chap?.n === (q.n % 3 ? 1 + (q.n % 2) : null)))).toBe(true);
  expect(w.annales.chapitres().flatMap((c) => c.avis)).toEqual([]);
  const avant = w.e.lots.length;
  await (await w.rouvrir()).travailler();
  expect([w.e.lots.length, w.e.jpeg]).toEqual([avant, []]);
}, 60_000);
it('C : examen blanc tout en images, chaque page envoyée une fois, schéma sans question, bonnes réponses, « à vérifier »', async () => {
  const x = a.ebc, s = (await lire(x.sujet)).brutes, c = (await lire(x.corrige)).brutes;
  const w = await monde({ fichiers: [suivi(x.sujet, 'anat-tronc'), suivi(x.corrige, 'anat-tronc')], pdf: { [x.sujet]: s, [x.corrige]: c } });
  const question = (n: number, rep: string | null) => ({ annee: null, numero: n, commun: null, enonce: `Question lue ${n}`, items: [...'ABCDE'].map((l) => ({ l, t: rep === null ? `item ${l}` : '', v: rep === null ? null : rep.includes(l), j: null })), figure: false, haut: 100, bas: 300 });
  w.e.gemini = (id): PageGemini => {
    const p = Number(id.split(':').pop()), vide = { couverture: null, grille: [], questions: [] };
    if (id.startsWith(x.corrige)) return p === 2 ? { ...vide, questions: Object.entries(x.questions).map(([n, r]) => question(Number(n), r)) } : vide;
    const [de, a] = x.pages[String(p)] ?? [1, 0];
    return { ...vide, questions: Array.from({ length: a - de + 1 }, (_, i) => question(de + i, null)) };
  };
  await w.annales.travailler();
  expect(w.e.jpeg).toEqual([...s.map((_, i) => `${x.sujet}:${i + 1}`), ...c.map((_, i) => `${x.corrige}:${i + 1}`)]);
  expect(Object.fromEntries(w.annales.toutes().map((q) => [q.n, q.rep]))).toEqual(x.questions);
  expect(new Set(w.annales.toutes().map((q) => q.par))).toEqual(new Set(['gemini']));
  expect(w.annales.chapitres().map((y) => [y.titre, y.avis, y.attente])).toEqual([[x.nom, [], 0]]);
}, 60_000);
