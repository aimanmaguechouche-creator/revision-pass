// QE, Séances, colles et examens blancs de SupMédical (étape 6, sections 6.3 et 8.9) : quel fichier est quoi, et quel corrigé va avec quel sujet. Aucun n'a
// d'année d'examen écrite : une question y est « cette série, ce numéro ». Calculs purs, d'après les noms puis la première page.
import type { Bandeau, PageAnnale, PageLue, Role } from './annales';
import { lignesDe, roleDuTexte } from './annales';
import type { Annee, IdMatiere } from './matieres';
import { sansAccents } from './reglages';
import { ressemblance, titreIdentique } from './versions';

export type TypeSerie = 'qe' | 'seance' | 'colle' | 'ebc';
// qs : « QCM supplémentaires » (Qsupp) d'une Séance, un autre document que son sujet. video : mot « Video » dans le nom, sans autre effet que de les distinguer.
export interface Serie { t: TypeSerie; n: number | null; qs: boolean; video: boolean; titre: string | null; partie: string | null }
export const NOMS_SERIES: Record<TypeSerie, string> = { qe: 'QE', seance: 'Séance', colle: 'Colle', ebc: 'EBC' };
const NUMERO = String.raw`[\s:]*(?:n\s*[°º]?\s*)?(\d{1,2})(?!\d)`;
const SORTES: [TypeSerie, RegExp][] = [
  ['ebc', new RegExp(String.raw`(?<![a-z])(?:ebc|epreuves?\s+blanches?|examens?\s+blancs?)(?:${NUMERO})?`)],
  ['colle', new RegExp(String.raw`(?<![a-z])colles?(?![a-z])(?:${NUMERO})?`)],
  ['seance', new RegExp(String.raw`(?<![a-z])seances?(?![a-z])(?:${NUMERO})?`)],
  ['qe', new RegExp(String.raw`(?<![a-z])(?:qe|qcm\s+d\s*entrainement)(?![a-z])(?:[\s:]*(?:fc|fiche(?:\s+de\s+cours)?))?(?:${NUMERO})?`)],
];
// Listes de notes des colles : ni un sujet, ni un corrigé.
const RESULTATS = /classement|resultats?|(?<![a-z])(?:stats?|statistiques|notes?|moyennes?)(?![a-z])/;
const QSUPP = /(?<![a-z])q(?:cm)?\s*\.?\s*(?:supp?|supplementaires?)(?![a-z])/;
const PARTIES = /(?<![a-z])parties?\s*(\d(?:\s*(?:,|et|and|a|&|\+)?\s*\d)*)(?!\d)|(?<!\d)(\d)\s*(?:sur|\/)\s*(\d)(?!\d)/;
const ROLE = /(?<![a-z])(?:corr(?:ig|ec)[a-z]*|cor|sujets?|enonces?)(?![a-z])/g;
const espaces = (t: string): string => t.replace(/\s+/g, ' ').trim();
// Même longueur que le nom d'origine, lettre pour lettre : le titre garde ses accents.
const plat = (t: string): string => [...t].map((c) => { const s = sansAccents(c); return s.length === 1 ? s : c.toLowerCase(); }).join('').replace(/['’_.–-]/g, ' ');

export const roleSerie = (nom: string): Role | null => roleDuTexte(nom) ?? (/(?<![a-z])cor(?![a-z])/.test(plat(nom)) ? 'corrige' : null);
export function serieDuNom(nom: string): Serie | null {
  const brut = nom.normalize('NFC').replace(/\.pdf$/i, '');
  let s = plat(brut), t = brut;
  const oter = (e: RegExp): RegExpExecArray | null => { const m = e.exec(s); if (m) { s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length); t = t.slice(0, m.index) + ' '.repeat(m[0].length) + t.slice(m.index + m[0].length); } return m; };
  const sorte = SORTES.find(([, e]) => e.test(s));
  if (!sorte || (sorte[0] !== 'qe' && RESULTATS.test(s))) return null;
  const n = oter(sorte[1])![1], qs = sorte[0] === 'seance' && !!oter(QSUPP), video = !!oter(/(?<![a-z])videos?(?![a-z])/), p = oter(PARTIES);
  for (const e of [new RegExp(ROLE.source), new RegExp(ROLE.source), /\((?:f|v\d|\d)\)/, /(?<![a-z])(?:en\s+ligne|etudiants?)(?![a-z])/]) oter(e);
  const titre = espaces(t.replace(/[-–_.]+/g, ' ').replace(/\(\s*\)/g, ' '));
  return { t: sorte[0], n: n ? Number(n) : null, qs, video, titre: sorte[0] === 'qe' && /\p{L}{2}/u.test(titre) ? titre : null, partie: p ? (p[2] ? `${p[2]}/${p[3]}` : p[1]!.match(/\d/g)!.join('-')) : null };
}

// ---- nom à l'écran et identité -------------------------------------------------------------------------------------------------------------------------
export function nomSerie(s: Serie): string {
  const base = `${NOMS_SERIES[s.t]}${s.n === null ? '' : ` ${s.n}`}`;
  return `${base}${s.titre ? ` · ${s.titre}` : ''}${s.partie ? `, partie ${s.partie.replace('/', ' sur ').replace(/-/g, ' et ')}` : ''}${s.qs ? ' · QCM supplémentaires' : ''}${s.video ? ' · vidéo' : ''}`;
}
const morceau = (t: string): string => sansAccents(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Ne change jamais : mes réponses (étape 7) désigneront une question par lui. L'édition en fait partie : la Séance 5 de l'an dernier est un autre sujet.
export const idSerie = (m: IdMatiere, s: Serie, ed: string | null): string => `serie:${m}:${s.t}:${ed ?? 'sans-annee'}:${morceau(`${s.n ?? ''} ${s.titre ?? ''} ${s.partie ? `p${s.partie}` : ''} ${s.qs ? 'qsupp' : ''} ${s.video ? 'video' : ''}`) || 'seul'}`;
// Le « bandeau » de ses questions : l'année de fin de l'édition, pour l'ordre ; jamais montrée comme une année d'examen.
export const bandeauSerie = (s: Serie, ed: string | null): Bandeau => ({ annee: Number(ed?.slice(5) ?? 0) || 0, variante: null, annulee: false, libelle: nomSerie(s) });

// ---- première page ------------------------------------------------------------------------------------------------------------------------------------------
export interface CouvertureSerie { serie: Serie | null; role: Role | null; edition: string | null }
export function lireCouvertureSerie(g: PageLue, brut: PageAnnale): CouvertureSerie {
  const r: CouvertureSerie = { serie: null, role: null, edition: null };
  for (const x of lignesDe(brut, g.p)) { const e = /^(20\d\d)\s*[-–/]\s*(20\d\d)$/.exec(x.t); if (e) r.edition = `${e[1]}-${e[2]}`; }
  const t = g.lignes.map((l) => l.t), fin = t.findIndex((x) => /^(?:sujets?|enonces?|corriges?|corrections?)$/.test(sansAccents(x)));
  if (fin >= 0) r.role = roleDuTexte(t[fin]!);
  const tete = t.slice(0, fin >= 0 ? fin : 8);
  const k = tete.findIndex((x) => x.length < 60 && !!serieDuNom(x));
  if (k < 0) return r;
  const s = serieDuNom(tete[k]!)!;
  s.titre = null; s.partie = null; s.video = false;
  if (s.t === 'seance') s.qs = tete.some((x) => /qcm\s+supplementaires?/.test(sansAccents(x)));
  if (s.t === 'qe') { // « Fiche de cours n°7 », puis le titre du chapitre, parfois avec sa partie
    const suite = tete.slice(k + 1), f = suite.map((x) => /fiche(?:\s+de\s+cours)?\s*(?:n\s*[°º]?\s*)?(\d{1,2})\s*(?:[:–-]\s*(.*))?$/i.exec(x)).find(Boolean);
    if (f) s.n = Number(f[1]);
    const titre = espaces([f?.[2] ?? '', ...suite.filter((x) => !/fiche(?:\s+de\s+cours)?\s*(?:n\s*[°º]?\s*)?\d/i.test(x))].join(' ')), p = PARTIES.exec(plat(titre));
    s.partie = p ? (p[2] ? `${p[2]}/${p[3]}` : p[1]!.match(/\d/g)!.join('-')) : null;
    s.titre = espaces((p ? titre.slice(0, p.index) + titre.slice(p.index + p[0].length) : titre).replace(/[\s:–(-]+$/, '')) || null;
  }
  r.serie = s;
  return r;
}
// Numéros différents : il faut le même titre, mot pour mot (deux chapitres voisins ont souvent la moitié de leurs mots en commun). Sinon, des titres proches suffisent.
const titresVont = (a: Serie, b: Serie): boolean => titreIdentique(a.titre!, b.titre!) || ((a.n === null || b.n === null || a.n === b.n) && ressemblance(a.titre!, b.titre!) >= 0.5);
// Deux premières pages (ou un nom et une première page) qui ne parlent pas du même document : en une phrase, sinon null.
export function desaccord(a: Serie, b: Serie): string | null {
  if (a.t !== b.t) return `l'un est « ${NOMS_SERIES[a.t]} », l'autre « ${NOMS_SERIES[b.t]} »`;
  if (a.qs !== b.qs) return 'l\'un est la Séance, l\'autre ses QCM supplémentaires : deux documents différents';
  if (a.titre && b.titre) { if (!titresVont(a, b)) return `deux titres différents : « ${a.titre} » et « ${b.titre} »`; } else if (a.n !== null && b.n !== null && a.n !== b.n) return `numéros différents : ${a.n} et ${b.n}`;
  return a.partie && b.partie && a.partie !== b.partie ? 'ce n\'est pas la même partie' : null;
}

// ---- quel corrigé va avec quel sujet (leurs noms seulement) -----------------------------------------------------------------------------------------------------
export interface FichierSerie { id: string; nom: string; m: IdMatiere; annee: Annee | null; version: string; dossier: string }
export interface GroupeSerie<F extends FichierSerie = FichierSerie> { s: Serie; sujet: F | null; corrige: F | null }
// 0 : jamais ensemble. Séance, colle, EBC : même numéro et même série. QE : le titre autant que le numéro.
export function note(a: Serie, b: Serie): number {
  if (a.t !== b.t || a.qs !== b.qs || (a.partie !== b.partie && (a.t !== 'qe' || (a.partie && b.partie)))) return 0;
  const meme = a.n !== null && a.n === b.n, partie = a.partie === b.partie ? 0.5 : 0;
  if (a.t !== 'qe') return a.n !== b.n ? 0 : a.video === b.video ? 3 : 1;
  if (!a.titre || !b.titre) return meme ? 1 + partie : 0;
  const t = titreIdentique(a.titre, b.titre) ? 2 : ressemblance(a.titre, b.titre);
  return titresVont(a, b) ? t + (meme ? 1 : 0) + partie : 0;
}
export function grouperSeries<F extends FichierSerie>(fichiers: readonly F[], liens: ReadonlyMap<string, string> = new Map()): GroupeSerie<F>[] {
  const l = fichiers.flatMap((f) => { const s = serieDuNom(f.nom); return s ? [{ f, s, corrige: roleSerie(f.nom) === 'corrige' }] : []; });
  const sujets = l.filter((x) => !x.corrige), corriges = l.filter((x) => x.corrige);
  const paires = new Map<F, (typeof l)[number]>(), pris = new Set<F>();
  const lier = (a: (typeof l)[number], c: (typeof l)[number]): void => { if (!paires.has(a.f) && !pris.has(c.f)) { paires.set(a.f, c); pris.add(c.f); } };
  const memeDossier = (a: F, b: F): boolean => a.dossier === b.dossier;
  for (const a of sujets) { const c = corriges.find((x) => x.f.id === liens.get(a.f.id)); if (c && note(a.s, c.s)) lier(a, c); }
  const notes = sujets.flatMap((a) => corriges.filter((c) => a.f.m === c.f.m && a.f.annee === c.f.annee).map((c) => ({ a, c, n: note(a.s, c.s) + (memeDossier(a.f, c.f) ? 0.2 : 0) }))).filter((x) => x.n >= 0.5).sort((x, y) => y.n - x.n);
  for (const x of notes) lier(x.a, x.c);
  // Noms sans rapport, mais déjà reconnus par leur première page : toujours ensemble, pour qu'un PDF remplacé soit relu.
  for (const a of sujets) { const c = corriges.find((x) => x.f.id === liens.get(a.f.id)); if (c && a.f.m === c.f.m && a.s.t === c.s.t && a.s.qs === c.s.qs) lier(a, c); }
  return [...sujets.map((a) => ({ s: a.s, sujet: a.f, corrige: paires.get(a.f)?.f ?? null })), ...corriges.filter((c) => !pris.has(c.f)).map((c) => ({ s: c.s, sujet: null, corrige: c.f }))];
}
