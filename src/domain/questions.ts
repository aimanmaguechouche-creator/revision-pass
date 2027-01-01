// Les questions d'annales gardées dans le site (étape 6) : une ligne par question, une par chapitre d'annales, une par fichier scanné, toutes dans le magasin
// « questions » (sauvegardé). Calculs purs : quoi écrire quand un fichier est lu ou relu, à quel chapitre de mes fiches il correspond, quoi lire d'abord.
// Une question n'est JAMAIS supprimée : mes réponses (étape 7) la désignent par son identifiant.
import { idQuestion, type Boite, type QuestionLue, type TypeQuestion, type Zone } from './annales';
import type { Chapitre } from './chapitres';
import { estMatiere, type Annee, type IdMatiere } from './matieres';
import { sansAccents } from './reglages';
import { memeTitre, ressemblance, titreIdentique } from './versions';

export interface ItemQuestion { l: string; t: string; v?: boolean; j?: string } // v : VRAI ou FAUX dans le corrigé détaillé ; j : sa justification
export interface Question {
  id: string; k: 'q'; m: IdMatiere; a: number; v: string | null; n: number; bandeau: string; annulee: boolean; type: TypeQuestion;
  enonce: string; commun: string | null; items: ItemQuestion[]; rep: string | null; grille: string | null; detail: string | null;
  image: boolean; zones: Zone[]; zonesCommun: Zone[]; figures: Zone[]; zonesCorrige: Zone[]; // places dans le sujet, sauf la dernière
  ch: string; sujet: string; corrige: string | null; ed: string | null; par: 'texte' | 'gemini'; avis: string[];
  mod?: string[]; // ce qui a changé à la dernière édition : lettres des items, « énoncé », « réponses »
  aussi?: { ch: string; rep: string | null }[]; // la même question, classée aussi dans un autre chapitre
}
export interface FichierLu { f: string; v: string; sans: Boite[] } // v : version du fichier lue ; sans : filigrane et logo, à ne pas dessiner
export interface PaireLue { sujet: FichierLu; corrige: FichierLu | null; refuse?: FichierLu } // refuse : le corrigé trouvé portait un autre titre
export interface ChapitreAnnales extends PaireLue {
  id: string; k: 'c'; m: IdMatiere; titre: string; partie: string | null; ed: string | null; regles: number;
  avis: string[]; attente: number; // attente : pages scannées pas encore lues
  consignes: number | null; formulaire: number | null;
  lien?: number | null; // mon choix : numéro du chapitre de mes fiches, null : aucun. Absent : calculé d'après le titre
  avant?: PaireLue[]; // éditions d'avant : certaines de leurs questions n'ont pas été reprises
}
export interface PagesScannees { id: string; k: 'f'; v: string; pages: Record<string, unknown> } // ce que Gemini a lu, page par page : jamais redemandé
export const idChapitreAnnales = (m: IdMatiere, titre: string, partie: string | null): string => `chapitre:${m}:${sansAccents(titre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}${partie ? `:${partie.replace('/', '-')}` : ''}`;
export const idPages = (fichier: string): string => `fichier:${fichier}`;

const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';
export const estQuestion = (x: unknown): x is Question => objet(x) && x.k === 'q' && typeof x.id === 'string' && estMatiere(x.m) && typeof x.a === 'number' && Array.isArray(x.items);
export const estChapitreAnnales = (x: unknown): x is ChapitreAnnales => objet(x) && x.k === 'c' && typeof x.id === 'string' && estMatiere(x.m) && typeof x.titre === 'string' && objet(x.sujet);
export const estPages = (x: unknown): x is PagesScannees => objet(x) && x.k === 'f' && typeof x.id === 'string' && objet(x.pages);

// ---- signalements d'une question, à l'écran --------------------------------------------------------------------------------------------------
export const SCAN = 'lue par Gemini sur une page scannée : à vérifier';
export function signalements(q: Question): string[] {
  return [...(q.par === 'gemini' ? [SCAN] : []), ...q.avis, ...(q.aussi ?? []).filter((x) => x.rep && q.rep && x.rep !== q.rep).map((x) => `le même numéro est classé dans un autre chapitre, avec une autre réponse : ${x.rep}`)];
}

// ---- une lecture arrive : ce qui change -------------------------------------------------------------------------------------------------------------
const lettres = (t: string): string => sansAccents(t).replace(/[^\p{L}\p{N}]+/gu, '');
// Part des mots en commun : deux énoncés du même numéro parlent-ils de la même question ?
export function proches(a: Pick<Question, 'enonce' | 'items'>, b: Pick<Question, 'enonce' | 'items'>): boolean {
  const sac = (q: Pick<Question, 'enonce' | 'items'>): Set<string> => new Set(sansAccents(`${q.enonce} ${q.items.map((i) => i.t).join(' ')}`).split(/[^a-z0-9]+/).filter((m) => m.length > 3));
  const [x, y] = [sac(a), sac(b)];
  if (!x.size || !y.size) return true;
  return [...x].filter((m) => y.has(m)).length / Math.min(x.size, y.size) >= 0.5;
}
// « 2025-2026 » < « 2026-2027 » ; une édition inconnue ne passe jamais avant une édition connue.
const plusAncienne = (a: string | null, b: string | null): boolean => (a ?? '') < (b ?? '');

export interface Lecture { chapitre: ChapitreAnnales; questions: QuestionLue[]; fichiers: { sujet: string; corrige: string | null } }
export function enQuestion(m: IdMatiere, q: QuestionLue, l: Pick<Lecture, 'chapitre' | 'fichiers'>): Question {
  return {
    id: idQuestion(m, q.b, q.n), k: 'q', m, a: q.b.annee, v: q.b.variante, n: q.n, bandeau: q.b.libelle, annulee: q.annulee, type: q.type, enonce: q.enonce, commun: q.commun,
    items: q.items.map((i) => ({ l: i.l, t: i.t, ...(q.vf[i.l] !== undefined ? { v: q.vf[i.l]! } : {}), ...(q.just[i.l] ? { j: q.just[i.l]! } : {}) })),
    rep: q.rep, grille: q.grille, detail: q.detail, image: q.image, zones: q.zones, zonesCommun: q.zonesCommun, figures: q.figures, zonesCorrige: q.zonesCorrige,
    ch: l.chapitre.id, sujet: l.fichiers.sujet, corrige: l.fichiers.corrige, ed: l.chapitre.ed, par: q.gemini ? 'gemini' : 'texte', avis: q.avis,
  };
}
const identique = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
// Une question déjà là, relue dans le même chapitre. L'identifiant ne change jamais ; `null` : rien à écrire.
function relue(a: Question, n: Question): Question | null {
  if (plusAncienne(n.ed, a.ed) || (a.par === 'texte' && n.par === 'gemini')) return null; // une édition d'avant ou un scan n'écrase jamais mieux qu'eux
  const q: Question = { ...n, ...(a.aussi ? { aussi: a.aussi } : {}) };
  // Une lecture plus pauvre (item mal lu, corrigé absent) n'efface pas ce que le site savait.
  if (!n.items.length && a.items.length) return null;
  const memes = lettres(a.enonce) === lettres(n.enonce) && a.items.length === n.items.length && a.items.every((i, k) => i.l === n.items[k]!.l && lettres(i.t) === lettres(n.items[k]!.t));
  if (!n.rep && a.rep && memes) Object.assign(q, { rep: a.rep, grille: a.grille, detail: a.detail, items: a.items, corrige: a.corrige, zonesCorrige: a.zonesCorrige, avis: a.avis });
  const change = [
    ...(lettres(a.enonce) !== lettres(q.enonce) || lettres(a.commun ?? '') !== lettres(q.commun ?? '') ? ['énoncé'] : []),
    ...q.items.filter((i) => { const x = a.items.find((y) => y.l === i.l); return !x || lettres(x.t) !== lettres(i.t) || x.v !== i.v; }).map((i) => i.l),
    ...(a.rep !== q.rep ? ['réponses'] : []),
  ];
  if (change.length) q.mod = change; else if (a.mod) q.mod = a.mod;
  return identique({ ...a, aussi: null }, { ...q, aussi: null }) ? null : q;
}
export interface Fusion { ecrire: Question[]; nouvelles: number; modifiees: number; avis: string[] }
export function fusionner(anciennes: ReadonlyMap<string, Question>, l: Lecture): Fusion {
  const r: Fusion = { ecrire: [], nouvelles: 0, modifiees: 0, avis: [] };
  for (const lue of l.questions) {
    const n = enQuestion(l.chapitre.m, lue, l);
    const a = anciennes.get(n.id);
    if (!a) { r.ecrire.push(n); r.nouvelles++; continue; }
    if (a.ch !== n.ch) {
      if (!proches(a, n)) { r.avis.push(`${n.bandeau}, question ${n.n} : un autre chapitre a déjà une question différente avec cette année et ce numéro, celle-ci n'est pas ajoutée`); continue; }
      const aussi = [...(a.aussi ?? []).filter((x) => x.ch !== n.ch), { ch: n.ch, rep: n.rep }];
      if (!identique(aussi, a.aussi)) r.ecrire.push({ ...a, aussi });
      continue;
    }
    if (!proches(a, n) && !plusAncienne(n.ed, a.ed)) r.avis.push(`${n.bandeau}, question ${n.n} : son énoncé a beaucoup changé depuis la lecture d'avant`);
    const q = relue(a, n);
    if (q) { r.ecrire.push(q); r.modifiees++; }
  }
  return r;
}
export const questionsDe = (toutes: Iterable<Question>, ch: string): Question[] => [...toutes].filter((q) => q.ch === ch || q.aussi?.some((x) => x.ch === ch)).sort((a, b) => b.a - a.a || (a.v ?? '').localeCompare(b.v ?? '') || a.n - b.n);

// Le chapitre d'annales déjà connu qui est celui-ci : même titre et même partie, sinon plus de la moitié de ses questions (titre changé d'une édition à l'autre).
export function memeChapitre(l: readonly ChapitreAnnales[], toutes: ReadonlyMap<string, Question>, n: Pick<ChapitreAnnales, 'm' | 'titre' | 'partie' | 'ed'>, lues: readonly QuestionLue[], present: (fichier: string) => boolean): ChapitreAnnales | null {
  const memes = l.filter((c) => c.m === n.m);
  const t = memes.find((c) => titreIdentique(c.titre, n.titre) && c.partie === n.partie);
  if (t) return t;
  for (const c of memes) {
    if (c.ed === n.ed && present(c.sujet.f)) continue; // deux fichiers de la même édition : deux chapitres
    const communes = lues.filter((q) => { const a = toutes.get(idQuestion(n.m, q.b, q.n)); return !!a && a.ch === c.id && proches(a, q); }).length;
    if (communes >= 2 && communes > lues.length / 2) return c;
  }
  return null;
}

// ---- le chapitre de mes fiches ---------------------------------------------------------------------------------------------------------------------------
// Relié tout seul seulement si un seul titre est le même (« FC : » et les parties ignorés). Sinon le site propose, et c'est moi qui dis. Rien de calculé n'est écrit.
export interface LienFiche { numero: number | null; choisi: boolean; propositions: Chapitre[] } // numero null : à me demander, ou « aucun » si `choisi`
const numeroCommun = (c: Chapitre): number => c.commun ?? c.numero;
export function lienFiche(c: Pick<ChapitreAnnales, 'm' | 'titre' | 'lien'>, chapitres: readonly Chapitre[], montre: (n: number) => number = (n) => n): LienFiche {
  const l = chapitres.filter((x) => x.matiere === c.m);
  const propositions = l.map((x) => ({ x, n: memeTitre(x.titre, c.titre) ? 1 : ressemblance(x.titre, c.titre) })).filter((p) => p.n >= 0.5).sort((a, b) => b.n - a.n).slice(0, 4).map((p) => p.x);
  if (c.lien !== undefined) return { numero: c.lien === null ? null : montre(c.lien), choisi: true, propositions };
  const memes = [...new Set(l.filter((x) => titreIdentique(x.titre, c.titre)).map(numeroCommun))];
  return { numero: memes.length === 1 ? memes[0]! : null, choisi: false, propositions };
}

// ---- quels fichiers vont ensemble (avant de les ouvrir : leurs noms seulement) --------------------------------------------------------------------------------
export interface FichierAnnales { id: string; nom: string; m: IdMatiere; annee: Annee | null; version: string; dossier: string }
export interface Groupe { cle: string; m: IdMatiere; annee: Annee | null; nom: string; sujet: FichierAnnales | null; corrige: FichierAnnales | null }
export const roleDuNom = (nom: string): 'sujet' | 'corrige' | null => { const s = sansAccents(nom); return /corr(?:ig|ec)|\bcor\b/.test(s) ? 'corrige' : /sujet|enonce/.test(s) ? 'sujet' : null; };
export const titreDuNom = (nom: string): string => nom.normalize('NFC').replace(/\.pdf$/i, '').replace(/(?<![\p{L}\d])(?:acc|sujets?|[ée]nonc[ée]s?|corr(?:ig|ec)\p{L}*|cor|actu\p{L}*|annales?|class[ée]es)(?![\p{L}\d])/giu, ' ')
  .replace(/\((?:f|v\d|\d)\)/gi, ' ').replace(/([a-zà-ÿ])([A-ZÀ-Þ])/g, '$1 $2').replace(/[-–_.]+/g, ' ').replace(/\s+/g, ' ').trim();
// `liens` : sujet → corrigé, déjà reconnus par leur première page alors que leurs noms ne se ressemblent pas.
export function grouper(fichiers: readonly FichierAnnales[], liens: ReadonlyMap<string, string> = new Map()): Groupe[] {
  const parDossier = new Map<string, FichierAnnales[]>();
  for (const f of [...fichiers].sort((a, b) => a.nom.localeCompare(b.nom) || a.id.localeCompare(b.id))) { const k = `${f.m}|${f.dossier}`; parDossier.set(k, [...(parDossier.get(k) ?? []), f]); }
  return [...parDossier.values()].flatMap((l) => {
    const corriges = l.filter((f) => roleDuNom(f.nom) === 'corrige'), sujets = l.filter((f) => roleDuNom(f.nom) !== 'corrige');
    const paires = new Map<string, FichierAnnales>();
    const partie = (f: FichierAnnales): string => /(\d)\s*(?:sur|\/)\s*(\d)|partie\s*(\d)/i.exec(f.nom)?.slice(1).filter(Boolean).join('/') ?? '';
    const note = (s: FichierAnnales, c: FichierAnnales): number => { const [a, b] = [titreDuNom(s.nom), titreDuNom(c.nom)]; return partie(s) !== partie(c) ? 0 : lettres(a) === lettres(b) ? 2 : titreIdentique(a, b) ? 1.5 : ressemblance(a, b); };
    // Les noms identiques d'abord, puis les plus ressemblants : un corrigé ne sert qu'à un sujet.
    const notes = sujets.flatMap((s) => corriges.map((c) => ({ s, c, n: note(s, c) }))).filter((x) => x.n >= 0.5).sort((a, b) => b.n - a.n);
    const pris = new Set<string>();
    for (const s of sujets) { const c = corriges.find((x) => x.id === liens.get(s.id)); if (c && !pris.has(c.id)) { paires.set(s.id, c); pris.add(c.id); } }
    for (const x of notes) if (!paires.has(x.s.id) && !pris.has(x.c.id)) { paires.set(x.s.id, x.c); pris.add(x.c.id); }
    const un = (f: FichierAnnales, sujet: FichierAnnales | null, corrige: FichierAnnales | null): Groupe => ({ cle: f.id, m: f.m, annee: f.annee, nom: titreDuNom(f.nom) || f.nom, sujet, corrige });
    return [...sujets.map((s) => un(s, s, paires.get(s.id) ?? null)), ...corriges.filter((c) => !pris.has(c.id)).map((c) => un(c, null, c))];
  });
}
// Le chapitre déjà lu de ce groupe, et s'il est encore à jour (mêmes fichiers, même version, mêmes règles de lecture, aucune page en attente).
export const chapitreDuGroupe = (g: Groupe, l: readonly ChapitreAnnales[]): ChapitreAnnales | undefined => l.find((c) => c.sujet.f === g.sujet?.id || c.avant?.some((x) => x.sujet.f === g.sujet?.id));
export function aJour(g: Groupe, l: readonly ChapitreAnnales[], regles: number): boolean {
  if (!g.sujet) return true; // un corrigé seul : rien à lire, c'est dit à l'écran
  const c = chapitreDuGroupe(g, l);
  if (!c || c.regles !== regles) return false;
  const e = c.sujet.f === g.sujet.id ? c : c.avant!.find((x) => x.sujet.f === g.sujet!.id)!;
  return e.sujet.v === g.sujet.version && (e !== c || !c.attente) && (!g.corrige || [e.corrige, e.refuse].some((x) => x?.f === g.corrige!.id && x.v === g.corrige!.version));
}

// ---- dans quel ordre lire ---------------------------------------------------------------------------------------------------------------------------------
// Le chapitre ouvert, puis ceux du tableau de suivi, puis ceux des deux semaines à venir, puis le reste ; à égalité, l'édition la plus récente d'abord.
export interface Voulus { ouverts: readonly string[]; suivi: readonly { m: IdMatiere; titre: string }[]; aVenir: readonly { m: IdMatiere; titre: string }[] }
export const JOURS_A_VENIR = 14;
export const correspond = (g: Pick<Groupe, 'm' | 'nom'>, x: { m: IdMatiere; titre: string }, connu?: string): boolean => g.m === x.m && [g.nom, ...(connu ? [connu] : [])].some((t) => memeTitre(t, x.titre) || ressemblance(t, x.titre) >= 0.5);
export function rangLecture(g: Groupe, v: Voulus, connu?: string): number {
  if (v.ouverts.includes(g.cle)) return 0;
  return v.suivi.some((x) => correspond(g, x, connu)) ? 1 : v.aVenir.some((x) => correspond(g, x, connu)) ? 2 : 3;
}
export function ordonner(l: readonly Groupe[], v: Voulus, connu: (g: Groupe) => string | undefined = () => undefined): Groupe[] {
  const annee = (g: Groupe): number => (g.annee === 'courante' ? 0 : 1);
  return l.map((g, i) => ({ g, i, r: rangLecture(g, v, connu(g)) })).sort((a, b) => a.r - b.r || (a.r === 0 ? v.ouverts.indexOf(a.g.cle) - v.ouverts.indexOf(b.g.cle) : 0) || annee(a.g) - annee(b.g) || a.i - b.i).map((x) => x.g);
}
