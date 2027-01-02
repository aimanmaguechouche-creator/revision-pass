// Étape 6 : les vrais chapitres d'annales SupMédical (dossier Annales/ du dépôt privé) contre la grille transcrite à la main (annales.json). Ce dépôt-ci est
// public : aucun nom de fichier ni énoncé ici.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { IDBFactory } from 'fake-indexeddb';
import { beforeAll, describe, expect, it } from 'vitest';
import { anneeMin, assembler, cleExamen, estCalcul, idQuestion, lireCorrige, lireCouvertureAnnale, lireSujet, preparer, type PageAnnale, type PageLue, type QuestionLue, type SujetLu } from '../src/domain/annales';
import type { FichierSuivi } from '../src/domain/chapitres';
import type { IdMatiere } from '../src/domain/matieres';
import { appliquerEcarts } from '../src/domain/numerosAnnales';
import { RAISON_ANNALES } from '../src/domain/rangement';
import { Annales } from '../src/services/annales';
import { BaseLocale } from '../src/services/base';
import { dessinerZone, lirePageAnnale } from '../src/services/pdf';

const ICI = resolve(import.meta.dirname, '../../revision-pass-tests');
// suite : documents du 02/01/2027, vérifiés à l'œil pour leurs réponses seulement (certains ont une question en image, un titre « QCM 4 »…). avisDocument : ce que la lecture signale.
interface Attendu { suite?: true; sous?: string; association?: Record<string, string>; avisDocument?: string[]; desaccord?: string; m: IdMatiere; sujet: string; corrige: string; titre: string; partie: string | null; grille: boolean; consignes?: number; formulaire?: number; questions: Record<string, string | null>; figures?: Record<string, number[]>; avis?: Record<string, string>; partages?: [string, string, string, string][] } // avis : signalements voulus ; partages : question, items groupés, début et fin de leur explication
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
    expect(lireCouvertureAnnale(s[0]!, brutS[0]!)).toMatchObject({ titre: a.titre, partie: a.partie, role: 'sujet', ...(a.sous ? { sous: a.sous } : {}) });
    expect(lireCouvertureAnnale(c[0]!, brutC[0]!)).toMatchObject({ titre: a.titre, partie: a.partie, role: 'corrige' });
  });
  it('chaque question a son année, son numéro et les réponses de SupMédical', () => {
    expect(Object.fromEntries(lu.questions.map((q) => [cle(q), q.rep]))).toEqual(a.questions);
    if (a.grille) expect(lu.questions.filter((q) => !q.grille && !q.vide).map(cle)).toEqual([]);
    expect(lu.avis).toEqual(a.avisDocument ?? []);
    expect(Object.fromEntries(lu.questions.filter((q) => q.avis.length).map((q) => [cle(q), q.avis.join(' ; ')]))).toEqual(a.avis ?? {});
  });
  it('consignes et formulaire repérés', () => { expect([sujet.consignes, sujet.formulaire]).toEqual([a.consignes ?? null, a.formulaire ?? null]); });
  if (a.suite) return;
  it('items groupés sur une ligne : la même explication entière pour chacun', () => {
    for (const [k, lettres, debut, fin] of a.partages ?? []) for (const l of lettres) {
      const j = lu.questions.find((q) => cle(q) === k)!.just[l] ?? '';
      expect([j.startsWith(debut), j.endsWith(fin)], `${k} ${l}`).toEqual([true, true]);
    }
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
  it('chaque corrigé détaillé commence par le titre de sa question, et ne contient aucun autre titre', () => {
    for (const q of lu.questions) for (const [i, z] of q.zonesCorrige.entries()) {
      const l = c[z.p - 1]!.lignes.filter((x) => x.y > z.y0 && x.y < z.y1).map((x) => x.t);
      if (!i) expect(l[0], cle(q)).toMatch(new RegExp(`^(?:Question )?${q.n}\\b\\s*\\.?$`));
      expect(l.slice(i ? 0 : 1).filter((t) => /^Question \d+\.?$|^\d+\.$/.test(t)), cle(q)).toEqual([]);
    }
  });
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

// Le même chemin que dans le site : vraie base, vrai ordre, tous les chapitres, sans Gemini. App fermée au milieu, puis rouverte.
it('lecture complète, coupée puis reprise : rien n’est refait, tout est là, sans un appel à Gemini', async () => {
  const fichiers = attendus.flatMap((a) => [a.sujet, a.corrige].map((nom) => ({ id: nom, drive: nom, canCopy: true, nom, chemin: 'ACC', racine: a.m, md5: 'v1', modifie: '', taille: 1, genre: 'annale', matiere: a.m, annee: 'precedente', statut: 'autre', raison: RAISON_ANNALES,
    identification: null, confirme: false, lecture: null, modele: null, pages: null, couverture: false, disparu: null, archive: null, anciennes: [], ajoute: 0 }) satisfies FichierSuivi));
  const base = new BaseLocale('annales', new IDBFactory());
  const ouverts: string[] = [];
  let gemini = 0, ouvert = true;
  const neuf = (): Annales => new Annales({
    lire: () => base.lireTout('questions'), ecrire: async (ops) => { await base.ecrire(ops); }, fichiers: () => fichiers,
    ouvrir: async (f) => { ouverts.push(f.id); if (ouverts.length === 4) { ouvert = false; throw new Error('app fermée'); } const p = await lire(f.nom); return { nb: p.length, page: async (n) => p[n - 1]!, jpeg: async () => new Uint8Array(1), fermer: async () => undefined }; },
    chapitres: () => [], repondre: async () => { throw new Error('jamais'); }, associer: async () => { throw new Error('jamais'); }, repondue: () => false, inutile: () => false, ranger: async () => { throw new Error('pas ici'); }, gemini: async () => { gemini++; throw new Error('jamais'); }, voulus: () => ({ suivi: [], aVenir: [] }), auto: () => true, relire: () => true, peutLire: () => ouvert, limite: null, obstacle: () => null, attend: () => false, arret: () => false, pause: async () => undefined, horloge: () => 1, journal: () => undefined, notifier: () => undefined });
  let annales = neuf();
  await annales.recharger();
  await annales.travailler();
  const finis = annales.chapitres().length;
  expect(finis).toBe(1);
  ouvert = true;
  annales = neuf();
  await annales.recharger();
  await annales.travailler();
  const encore = ouverts.slice(4).filter((f, i, l) => l.indexOf(f) < i);
  expect(encore).toEqual(attendus.filter((a) => 'desaccord' in a).map((a) => a.corrige)); // tableau et détail en désaccord : ce corrigé est rouvert pour Gemini, lui seul
  expect(ouverts).toHaveLength(2 + 2 + 2 * (attendus.length - 1) + encore.length); // le chapitre fini n'est pas rouvert
  expect(gemini).toBe(0);
  const toutes = Object.fromEntries(annales.toutes().map((q) => [q.id, q.rep]));
  expect(toutes).toEqual(Object.assign({}, ...attendus.map((a) => Object.fromEntries(Object.entries(a.questions).map(([k, v]) => [`${a.m}:${k}`, v])))));
  expect(annales.toutes().filter((q) => q.a < (q.m === 'biostat' || q.m === 'biophysique' ? 2011 : 2021))).toEqual([]);
  expect(annales.chapitres().flatMap((c) => c.avis)).toEqual(attendus.flatMap((a) => a.avisDocument ?? []));
  console.log(`${annales.toutes().length} questions, ${Math.round(JSON.stringify(await base.lireTout('questions')).length / 1024)} Ko`);
}, 60_000);

// Images montrées à l'écran : fond blanc, ni filigrane ni voile gris (B et C).
it('découpes dessinées sans filigrane ni voile', async () => {
  const { createCanvas } = await import('@napi-rs/canvas');
  for (const a of attendus.filter((x) => !x.suite)) { // les autres ont des photos, grises elles-mêmes : découpes regardées à l'œil
    const doc = await getDocument({ data: new Uint8Array(readFileSync(resolve(ICI, 'Annales', a.sujet))), isEvalSupported: false, verbosity: 0 } as never).promise;
    const brutes: PageAnnale[] = [];
    for (let n = 1; n <= doc.numPages; n++) brutes.push(await lirePageAnnale(doc, n, OPS as never));
    const pages = preparer(brutes);
    const choisies = lireSujet(pages, { calcul: estCalcul(a.m) }).questions.filter((q) => q.b.annee >= anneeMin(a.m)).flatMap((q) => (q.image ? q.zones : q.figures)).slice(0, 6);
    for (const z of choisies) {
      const canvas = await dessinerZone(doc, z, pages[0]!.cadre.recurrentes, OPS as never, 500, () => createCanvas(1, 1) as never) as unknown as ReturnType<typeof createCanvas>;
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let blancs = 0, gris = 0;
      for (let i = 0; i < data.length; i += 4) { if (data[i]! > 245) blancs++; else if (data[i]! > 110 && data[i]! < 225) gris++; }
      expect(blancs / (data.length / 4), `${a.m}, page ${z.p}`).toBeGreaterThan(0.65);
      expect(gris / (data.length / 4), `${a.m}, page ${z.p}`).toBeLessThan(0.12);
    }
  }
}, 60_000);

// Numéros différents : l'association acceptée donne les réponses du corrigé, relevées à l'œil (champ `association`).
it('association acceptée : les bonnes réponses', async () => {
  for (const a of attendus.filter((x) => x.association)) {
    const sujet = lireSujet(preparer(await lire(a.sujet)), { calcul: estCalcul(a.m) });
    const lu = assembler(sujet, lireCorrige(preparer(await lire(a.corrige)), sujet.questions), anneeMin(a.m)), cle = (q: QuestionLue): string => idQuestion(a.m, q.b, q.n).replace(`${a.m}:`, '');
    const l = appliquerEcarts(lu.questions, lu.ecarts.map((e) => ({ ...e, prop: e.questions.map((_, i) => i), accord: 'oui' as const })), (q) => cleExamen(q.b));
    expect(Object.fromEntries(l.filter((q) => cle(q) in a.association!).map((q) => [cle(q), q.rep]))).toEqual(a.association);
  }
});
