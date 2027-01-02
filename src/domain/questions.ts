// Les questions d'annales gardées dans le site (étape 6) : une ligne par question, une par chapitre d'annales, une par fichier scanné, toutes dans le magasin
// « questions » (sauvegardé). Calculs purs : quoi écrire quand un fichier est lu ou relu, à quel chapitre de mes fiches il correspond, quoi lire d'abord.
// Une question n'est JAMAIS supprimée : mes réponses (étape 7) la désignent par son identifiant.
import { memeSousPartie, ANNONCE_UNIQUE, chercheLeFaux, estCalcul, idQuestion, MAL_LU, patronDeLaLettre, SANS_CORRIGE, TRES_DIFFERENT, type Boite, type QuestionLue, type TypeQuestion, type Zone } from './annales';
import type { Chapitre } from './chapitres';
import { estMatiere, type Annee, type IdMatiere } from './matieres';
import { sansAccents } from './reglages';
import type { EcartGarde } from './numerosAnnales';
import { grouperSeries, nomSerie, type Serie, type TypeSerie } from './series';
import { listeDesMots, lireNumero, memeTitre, ressemblance, titreIdentique } from './versions';

export interface ItemQuestion { l: string; t: string; v?: boolean; j?: string } // v : VRAI ou FAUX dans le corrigé détaillé ; j : sa justification
export interface Question {
  id: string; k: 'q'; m: IdMatiere; a: number; v: string | null; n: number; bandeau: string; annulee: boolean; type: TypeQuestion;
  enonce: string; commun: string | null; items: ItemQuestion[]; rep: string | null; grille: string | null; detail: string | null;
  image: boolean; zones: Zone[]; zonesCommun: Zone[]; figures: Zone[]; zonesCorrige: Zone[]; // places dans le sujet, sauf la dernière
  ch: string; sujet: string; corrige: string | null; ed: string | null; par: 'texte' | 'gemini'; avis: string[];
  justes?: string; // patron de réponses : les propositions justes écrites dans le tableau (« E (1,3,5) » : '135')
  vide?: true; // « Q9 : - » dans le tableau : le corrigé ne donne pas de réponse. Rien à vérifier ni à chercher
  mod?: string[]; // ce qui a changé à la dernière édition : lettres des items, « énoncé », « réponses »
  aussi?: { ch: string; rep: string | null }[]; // la même question, classée aussi dans un autre chapitre
  hors?: true; // lue à tort sous cette année par d'anciennes règles, jamais eu de réponse : gardée, plus montrée, et sa place est libre pour la vraie question
  s?: TypeSerie; // QE, Séance, colle ou EBC : `a` est alors l'année de fin de l'édition, pas une année d'examen
  chap?: ChapitreQuestion; // Séance, colle, EBC : le chapitre de cette question (domain/chapitreQuestion.ts)
  pl?: PlaceCours; // sa place dans ma fiche (étape 7, domain/placeCours.ts)
  rg?: ReponseGemini; // réponse cherchée par Gemini dans le corrigé (domain/reponseCorrige.ts), une seule fois
  moi?: ReponseMoi; // ma réponse, qui l'emporte sur tout ; `rep` vaut toujours la réponse qui compte
}
export interface ReponseGemini { v: string; rep: string | null } // v : corrigé où elle a été cherchée (fichier et version) ; null : Gemini ne sait pas
export interface ReponseMoi { rep: string; d: number }
// page : celle de la notion ; fin : la dernière nécessaire pour répondre ; null : Gemini n'était pas sûr, et `vus` dit ce qu'il avait lu.
export interface PagePlace { f: string; md5: string | null; p: number }
export interface PlaceCours { par: 'moi' | 'gemini'; page: PagePlace | null; fin: PagePlace | null; vus?: string }
// n : numéro du chapitre de mes fiches, null : « sans chapitre ». vus : chapitres déjà proposés à Gemini quand il n'a pas su choisir.
export interface ChapitreQuestion { n: number | null; par: 'moi' | 'gemini'; vus?: number[] }
export interface FichierLu { f: string; v: string; sans: Boite[] } // v : version du fichier lue ; sans : filigrane et logo, à ne pas dessiner
export interface PaireLue { sujet: FichierLu; corrige: FichierLu | null; refuse?: FichierLu; attente?: number; regles?: number } // refuse : le corrigé trouvé portait un autre titre ; attente : pages scannées pas encore lues ; regles : REGLES_ANNALES de cette lecture
export interface ChapitreAnnales extends PaireLue {
  id: string; k: 'c'; m: IdMatiere; titre: string; partie: string | null; ed: string | null; regles: number;
  s?: Serie; // absent : annales classées
  sous?: string; theme?: string; // première page : nom de la partie (« Les miroirs »), et thème écrit au-dessus du titre (« Tests statistiques »)
  ecarts?: EcartGarde[]; // numéros différents entre le sujet et le corrigé (domain/numerosAnnales.ts)
  avis: string[]; attente: number;
  consignes: number | null; formulaire: number | null;
  bloque?: string[]; // questions pas ajoutées : un autre chapitre avait déjà cette année et ce numéro
  lien?: number | null; // mon choix : numéro du chapitre de mes fiches, null : aucun. Absent : calculé d'après le titre
  avant?: PaireLue[]; // éditions d'avant : certaines de leurs questions n'ont pas été reprises
}
export interface PagesScannees { id: string; k: 'f'; v: string; pages: Record<string, unknown> } // ce que Gemini a lu, page par page : jamais redemandé
export const idChapitreAnnales = (m: IdMatiere, titre: string, partie: string | null): string => `chapitre:${m}:${sansAccents(titre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}${partie ? `:${partie.replace('/', '-')}` : ''}`;
export const idQuestionSerie = (serie: string, n: number): string => `${serie.replace(/^serie:/, '')}:${n}`;
export const versionCorrige = (f: Pick<FichierLu, 'f' | 'v'>): string => `${f.f}:${f.v}`;
export const idPages = (fichier: string): string => `fichier:${fichier}`;

const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';
export const estQuestion = (x: unknown): x is Question => objet(x) && x.k === 'q' && typeof x.id === 'string' && estMatiere(x.m) && typeof x.a === 'number' && Array.isArray(x.items);
export const estChapitreAnnales = (x: unknown): x is ChapitreAnnales => objet(x) && x.k === 'c' && typeof x.id === 'string' && estMatiere(x.m) && typeof x.titre === 'string' && objet(x.sujet);
export const estPages = (x: unknown): x is PagesScannees => objet(x) && x.k === 'f' && typeof x.id === 'string' && objet(x.pages);

// ---- signalements d'une question, à l'écran --------------------------------------------------------------------------------------------------
// Pages scannées : une seule mention, en haut du document (décision de l'utilisateur, 01/01/2027) ; le « ! » d'une question ne reste que pour une vraie anomalie.
export function mentionGemini(l: readonly Question[]): string | null {
  const lues = l.filter((q) => q.par === 'gemini');
  if (!lues.length) return null;
  return `${lues.length === l.length ? 'Ce document a été lu' : `${lues.length} question${lues.length > 1 ? 's' : ''} sur ${l.length} ${lues.length > 1 ? 'ont été lues' : 'a été lue'}`} par Gemini sur des pages scannées : en cas de doute, compare à l'image de la page.`;
}
// ---- d'où vient la réponse : moi, le corrigé détaillé, le tableau, puis Gemini --------------------------------------------------------------------------
export type Source = 'moi' | 'detail' | 'tableau' | 'gemini';
const duPdf = (q: Pick<Question, 'detail' | 'grille'>): string | null => q.detail || q.grille || null;
// Le tableau et le corrigé détaillé, même incomplet, ne disent pas la même chose. Le détail sert en attendant ; Gemini regarde le corrigé, et sa réponse ne compte que
// si elle est celle de l'un des deux (domain/reponseCorrige.ts).
export const enDesaccord = (q: Pick<Question, 'detail' | 'grille' | 'type' | 'items' | 'enonce'>): boolean => !!q.grille && (typeof q.detail === 'string' ? q.detail !== q.grille : q.type !== 'patron' && q.items.some((i) => i.v !== undefined && q.grille!.includes(i.l) === (i.v === (q.type !== 'cause' && chercheLeFaux(q.enonce)))));
const tranchee = (q: Pick<Question, 'detail' | 'grille' | 'type' | 'items' | 'enonce' | 'rg'>): string | null => (q.rg?.rep && enDesaccord(q) ? q.rg.rep : null);
export const sourceReponse = (q: Question): Source | null => (q.moi ? 'moi' : !q.rep ? null : tranchee(q) ? 'gemini' : q.detail ? 'detail' : q.grille ? 'tableau' : q.rg?.rep ? 'gemini' : 'detail');
// Ce que disent les documents, sans ma correction.
export const reponseDuCorrige = (q: Question): string | null => tranchee(q) ?? duPdf(q) ?? q.rg?.rep ?? null;
// La question telle que les PDF la donnent, puis avec ce que Gemini ou moi y avons ajouté : une relecture ne compare et ne change que la première.
function sansAjouts(q: Question): Question { if (!q.rg && !q.moi) return q; const { rg, moi, ...x } = q; return { ...x, rep: duPdf(q) }; }
export function avecAjouts(q: Question, a: Pick<Question, 'rg' | 'moi'>): Question {
  if (!a.rg && !a.moi && !q.rg && !q.moi) return q;
  const { rg: _, moi: __, ...x } = q;
  return { ...x, rep: a.moi?.rep ?? tranchee({ ...q, rg: a.rg }) ?? duPdf(q) ?? a.rg?.rep ?? null, ...(a.rg ? { rg: a.rg } : {}), ...(a.moi ? { moi: a.moi } : {}) };
}
export const ranger = (t: string): string => [...new Set(t.toUpperCase().replace(/[^A-E]/g, ''))].sort().join('');
const SANS_REPONSE = /^(?:corrigé détaillé incomplet|pas de réponse trouvée|le corrigé donne deux réponses|La grille et le corrigé détaillé)|aucun corrigé rattaché$/;
const INCOMPLET = /^corrigé détaillé incomplet/;
// Le tableau complète un corrigé détaillé où il manque des mots, s'il est d'accord avec ceux qui y sont.
const tableauSuffit = (q: Question): boolean => q.detail === null && !!q.grille && q.type !== 'patron' && q.items.every((i) => i.v === undefined || q.grille!.includes(i.l) === (i.v !== (q.type !== 'cause' && chercheLeFaux(q.enonce))));

const MOT_ILLISIBLE = 'un mot que Gemini n\'a pas pu lire : regarde la page';
export const DISPARUE = 'pas retrouvée dans la dernière version du PDF : son texte et ses réponses sont gardés, pas ses images';
// Annoncée à réponse unique, plusieurs bonnes réponses : expliquée, sans doute, si le détail VRAI ou FAUX est complet et si le tableau ne dit pas le contraire.
const plusieursSures = (q: Question): boolean => q.avis.includes(ANNONCE_UNIQUE) && (!!q.moi || (!!q.detail && (!q.grille || q.grille === q.detail)));
// Petites notes grises : à savoir, rien à vérifier.
export function notes(q: Question): string[] {
  const l = (t: string): string => [...t].join(', '), contraires = enDesaccord(q) && !q.moi && !!q.detail;
  return [...(plusieursSures(q) ? ['Annoncée à réponse unique, mais le corrigé donne plusieurs bonnes réponses\u00a0: elle est notée en choix multiple.'] : []),
    ...(contraires && !q.rg ? [`Le tableau dit ${l(q.grille!)}, le corrigé détaillé ${l(q.detail!)}\u00a0: le détail sert, et Gemini regardera le corrigé.`] : []),
    ...(contraires && q.rg?.rep ? [`Le tableau dit ${l(q.grille!)}, le corrigé détaillé ${l(q.detail!)}\u00a0: Gemini a regardé le corrigé et lit ${l(q.rg.rep)}.`] : [])];
}
export const CONTRAIRES = 'le tableau et le corrigé détaillé se contredisent';
export function signalements(q: Question): string[] {
  const sure = plusieursSures(q), avis = q.avis.filter((x) => !(q.detail && x.startsWith(TRES_DIFFERENT)) && !(sure && x === ANNONCE_UNIQUE)); // enregistré avant le 01/01/2027 : le détail l'emporte, plus rien à signaler
  const source = sourceReponse(q), utiles = source === 'moi' || source === 'gemini' ? avis.filter((x) => !SANS_REPONSE.test(x)) : source === 'tableau' && tableauSuffit(q) ? avis.filter((x) => !INCOMPLET.test(x)) : avis;
  const illisible = q.par === 'gemini' && [q.enonce, q.commun ?? '', ...q.items.map((i) => i.t)].some((t) => /\[illisible\]/i.test(t));
  const doute = q.rg && !q.rg.rep && !q.moi && q.rep && enDesaccord(q) ? [`${CONTRAIRES} : ${q.grille} dans le tableau, ${q.detail || 'autre chose'} dans le corrigé détaillé, et Gemini ne peut pas trancher. Compare, et corrige la réponse si besoin`] : [];
  return [...(illisible ? [MOT_ILLISIBLE] : []), ...utiles, ...doute, ...(q.rg && !q.rep && !q.vide ? ['Gemini n\'a pas trouvé la réponse dans le corrigé : tu peux la mettre toi-même'] : []), ...(q.aussi ?? []).filter((x) => x.rep && q.rep && x.rep !== q.rep).map((x) => `le même numéro est classé dans un autre chapitre, avec une autre réponse : ${x.rep}`)];
}

// ---- les propositions d'une question, à l'écran ------------------------------------------------------------------------------------------------------
// vrai : ce que dit le corrigé, sinon ce que la réponse permet d'affirmer ; juste : fond vert. Rien d'enregistré.
export interface ItemMontre extends ItemQuestion { vrai: boolean | undefined; juste: boolean }
export function itemsMontres(q: Pick<Question, 'type' | 'items' | 'image' | 'rep' | 'enonce'> & Partial<Pick<Question, 'moi' | 'justes'>>): ItemMontre[] {
  const patron = q.type === 'patron', combinaison = patron ? patronDeLaLettre(q.rep) ?? (!q.moi && q.justes ? q.justes : null) : null, faux = q.type !== 'cause' && chercheLeFaux(q.enonce);
  // Question en image : les cinq, même celles que la lecture du texte n'a pas trouvées (l'image les montre). Un patron peut n'en avoir que quatre.
  const complets = !q.image || (patron && q.items.length === 4) ? q.items : [...(patron ? '12345' : 'ABCDE')].map((l) => q.items.find((i) => i.l === l) ?? { l, t: '' });
  return complets.map((i) => {
    // À cocher (`juste`, en vert) et VRAI sont deux choses : question « inexacte », on coche les FAUX.
    const cochee = patron ? combinaison?.includes(i.l) : !!q.rep?.includes(i.l);
    const vrai = (q.moi ? undefined : i.v) ?? (patron ? (combinaison ? cochee !== faux : undefined) : q.rep && q.type !== 'cause' ? cochee !== faux : undefined);
    return { ...i, vrai, juste: patron ? vrai === !faux : !!cochee };
  });
}

export const sansReponseDite = (q: Pick<Question, 'rep' | 'vide'>): boolean => !q.rep && !!q.vide;
// Patron : « 1, 3, 5 », la liste écrite dans le tableau, quand aucun corrigé détaillé ne dit VRAI ou FAUX.
export const listeJustes = (q: Pick<Question, 'type' | 'detail' | 'justes'> & Partial<Pick<Question, 'moi'>>): string | null => (q.type === 'patron' && !q.moi && !q.detail && q.justes ? [...q.justes].join(', ') : null);

// Une explication avec une fraction ou une formule perd sa mise en page dans le texte d'un PDF (« e−λλk P(X = k) = k ! ») : l'image du corrigé est montrée à la place.
// En biostatistique et en biophysique, tout calcul écrit ; ailleurs, seulement les signes d'un éditeur de formules. Le texte reste enregistré.
const SIGNES = /[\u{1d400}-\u{1d7ff}\u2211\u222b\u222c\u0302\u0304\u0305]/u, CALCUL = /[=≈≠≤≥×÷√∝]|\d\s?!|\d\s*\/\s*\d/;
export const corrigeEnImage = (q: Pick<Question, 'm' | 'items' | 'zonesCorrige'>): boolean => q.zonesCorrige.length > 0 && q.items.some((i) => !!i.j && (SIGNES.test(i.j) || MAL_LU.test(i.j) || (estCalcul(q.m) && CALCUL.test(i.j))));

// ---- une lecture arrive : ce qui change -------------------------------------------------------------------------------------------------------------
const lettres = (t: string): string => sansAccents(t).replace(/[^\p{L}\p{N}]+/gu, '');
// Part des mots en commun : deux énoncés du même numéro parlent-ils de la même question ?
export function proches(a: Pick<Question, 'enonce' | 'items'>, b: Pick<Question, 'enonce' | 'items'>): boolean {
  const sac = (q: Pick<Question, 'enonce' | 'items'>): Set<string> => new Set(sansAccents(`${q.enonce} ${q.items.map((i) => i.t).join(' ')}`).split(/[^a-z0-9]+/).filter((m) => m.length > 3));
  const [x, y] = [sac(a), sac(b)];
  if (!x.size || !y.size) return true;
  return [...x].filter((m) => y.has(m)).length / Math.min(x.size, y.size) >= 0.5;
}
// Le même texte, à coup sûr : au moins trois propositions identiques.
const memeTexte = (a: Pick<Question, 'items'>, b: Pick<Question, 'items'>): boolean => a.items.filter((i) => lettres(i.t).length > 3 && b.items.some((y) => lettres(y.t) === lettres(i.t))).length >= 3;
// « 2025-2026 » < « 2026-2027 » ; une édition inconnue ne passe jamais avant une édition connue.
const plusAncienne = (a: string | null, b: string | null): boolean => (a ?? '') < (b ?? '');

// `remplaces` : ceux de ces deux fichiers dont une autre version avait été lue.
export interface Lecture { chapitre: ChapitreAnnales; questions: QuestionLue[]; fichiers: { sujet: string; corrige: string | null }; remplaces?: readonly string[];
  ecartees?: readonly Pick<Question, 'items'>[]; // questions du même sujet d'avant la limite (2021) : jamais ajoutées
  las?: readonly Pick<Question, 'enonce' | 'items'>[]; // questions LAS de ce sujet : plus jamais montrées
  repondue?: (question: string) => boolean; // j'y ai déjà répondu
}
export function enQuestion(m: IdMatiere, q: QuestionLue, l: Pick<Lecture, 'chapitre' | 'fichiers'>): Question {
  return {
    id: l.chapitre.s ? idQuestionSerie(l.chapitre.id, q.n) : idQuestion(m, q.b, q.n), k: 'q', m, ...(l.chapitre.s ? { s: l.chapitre.s.t } : {}), a: q.b.annee, v: q.b.variante, n: q.n, bandeau: q.b.libelle, annulee: q.annulee, type: q.type, enonce: q.enonce, commun: q.commun,
    items: q.items.map((i) => ({ l: i.l, t: i.t, ...(q.vf[i.l] !== undefined ? { v: q.vf[i.l]! } : {}), ...(q.just[i.l] ? { j: q.just[i.l]! } : {}) })),
    rep: q.rep, grille: q.grille, detail: q.detail, image: q.image, zones: q.zones, zonesCommun: q.zonesCommun, figures: q.figures, zonesCorrige: q.zonesCorrige,
    ch: l.chapitre.id, sujet: l.fichiers.sujet, corrige: l.fichiers.corrige, ed: l.chapitre.ed, par: q.gemini ? 'gemini' : 'texte', avis: q.avis, ...(q.justes ? { justes: q.justes } : {}), ...(q.vide ? { vide: true as const } : {}),
  };
}
// Deux chapitres, deux questions différentes, le même numéro : la seconde prend un identifiant à elle, le même sur tous mes appareils, et n'est pas perdue.
export const idAPart = (id: string, chapitre: string): string => `${id}@${chapitre}`;
const identique = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
// Les places viennent toujours de la dernière lecture du fichier : gardées d'une version d'avant, elles montreraient un autre morceau du PDF.
function placesDe(a: Question, n: Question): Question {
  const sujet = a.sujet === n.sujet && n.zones.length, corrige = !!a.corrige && a.corrige === n.corrige;
  return { ...a, ...(sujet ? { zones: n.zones, zonesCommun: n.zonesCommun, figures: n.figures, image: a.image || n.image } : {}), ...(corrige ? { zonesCorrige: n.zonesCorrige } : {}), avis: a.avis.filter((x) => x !== DISPARUE || !sujet) };
}
// Ce qu'une lecture dit d'autre qu'avant. Un blanc (réponse pas encore lue, item sans VRAI ni FAUX) n'est jamais un changement.
function changements(a: Question, n: Question): string[] {
  return [
    ...(lettres(a.enonce) !== lettres(n.enonce) || lettres(a.commun ?? '') !== lettres(n.commun ?? '') ? ['énoncé'] : []),
    ...n.items.filter((i) => { const x = a.items.find((y) => y.l === i.l); return !x || lettres(x.t) !== lettres(i.t) || (x.v !== undefined && i.v !== undefined && x.v !== i.v); }).map((i) => i.l),
    ...(a.rep && a.rep !== n.rep ? ['réponses'] : []),
  ];
}
// Une question déjà là, relue dans le même chapitre. L'identifiant ne change jamais ; `null` : rien à écrire. `remplace` : un de ses deux PDF a changé.
function relue(a: Question, n: Question, remplace: boolean): Question | null {
  if (plusAncienne(n.ed, a.ed)) return null;
  const nouvelle = plusAncienne(a.ed, n.ed), change = changements(a, n);
  // Un scan ne remplace une lecture du texte que s'il apporte du nouveau : des réponses qui manquaient, ou une édition plus récente qui dit autre chose (« à vérifier »).
  const garder = !a.hors && ((!n.items.length && a.items.length > 0) || (a.par === 'texte' && n.par === 'gemini' && !(!a.rep && n.rep) && !(nouvelle && change.length && n.rep)));
  const q: Question = garder ? placesDe(a, n) : { ...n, ...(a.aussi ? { aussi: a.aussi } : {}), ...(a.chap && (a.chap.par === 'moi' || proches(a, n)) ? { chap: a.chap } : {}), ...(a.pl && (a.pl.par === 'moi' || proches(a, n)) ? { pl: a.pl } : {}) };
  if (!garder) {
    // Une lecture plus pauvre (corrigé absent) n'efface pas ce que le site savait.
    const memes = lettres(a.enonce) === lettres(n.enonce) && a.items.length === n.items.length && a.items.every((i, k) => i.l === n.items[k]!.l && lettres(i.t) === lettres(n.items[k]!.t));
    if (!n.rep && a.rep && memes && !n.avis.some((x) => x.includes(SANS_CORRIGE))) Object.assign(q, { rep: a.rep, grille: a.grille, detail: a.detail, items: a.items, ...(a.justes ? { justes: a.justes } : {}), corrige: a.corrige, zonesCorrige: a.corrige === n.corrige ? n.zonesCorrige : a.zonesCorrige, avis: a.avis.filter((x) => x !== DISPARUE) });
    const mod = nouvelle || remplace || a.sujet !== n.sujet ? changements(a, q) : [];
    if (mod.length) q.mod = mod; else if (a.mod) q.mod = a.mod;
  }
  return identique({ ...a, aussi: null }, { ...q, aussi: null }) ? null : q;
}
// Les avis d'un chapitre à l'écran : sans l'ancien message sur deux questions au même numéro, encore enregistré pour les chapitres lus avant le 02/01/2027.
export const avisMontres = (c: Pick<ChapitreAnnales, 'avis' | 'ecarts'>): string[] => c.avis.filter((x) => !x.includes('a déjà une question différente avec cette année et ce numéro') && !c.ecarts?.some((e) => e.corrections.some((y) => x === `${y.libelle}, question ${y.n} : dans le corrigé, pas dans le sujet`)));
export interface Fusion { ecrire: Question[]; nouvelles: number; modifiees: number; avis: string[]; bloque: string[] }
export function fusionner(anciennes: ReadonlyMap<string, Question>, l: Lecture): Fusion {
  const r: Fusion = { ecrire: [], nouvelles: 0, modifiees: 0, avis: [], bloque: [] };
  const remplaces = l.remplaces ?? [], lues = new Set<string>();
  // Une question LAS lue comme PASS par d'anciennes règles. Si j'y ai répondu, elle garde sa place et mes réponses, cachée ; la vraie question prend une place à elle.
  const deLas = (a: Question): boolean => !a.s && (l.las ?? []).some((x) => memeTexte(a, x) || (lettres(a.enonce) === lettres(x.enonce) && a.items.length === x.items.length && a.items.every((i, k) => lettres(i.t) === lettres(x.items[k]!.t)) && lettres(a.enonce + a.items.map((i) => i.t).join('')).length > 30));
  const occupee = (a: Question, n: Question): boolean => a.ch === n.ch && (!!a.moi || !!l.repondue?.(a.id)) && (a.hors || deLas(a)) && !memeTexte(a, n);
  for (const lue of l.questions) {
    let n = enQuestion(l.chapitre.m, lue, l), a = anciennes.get(n.id);
    if (a && occupee(a, n)) { if (!a.hors) r.ecrire.push({ ...a, hors: true }); lues.add(a.id); n = { ...n, id: idAPart(n.id, n.ch) }; a = anciennes.get(n.id); }
    const autre = a && a.ch !== n.ch ? a : undefined, aPart = idAPart(n.id, n.ch), dejaAPart = anciennes.get(aPart);
    if (autre && (dejaAPart || (!autre.hors && !proches(autre, n)))) {
      // Rien à signaler : ces doublons existent vraiment dans les annales (vérifié par l'utilisateur dans les PDF, 02/01/2027).
      if (!autre.hors && !proches(autre, n)) r.bloque.push(n.id);
      n = { ...n, id: aPart }; a = dejaAPart;
    }
    lues.add(n.id);
    if (!a) { r.ecrire.push(n); r.nouvelles++; continue; }
    if (a.ch !== n.ch) {
      if (a.hors) { r.ecrire.push(n); r.nouvelles++; continue; }
      const aussi = [...(a.aussi ?? []).filter((x) => x.ch !== n.ch), { ch: n.ch, rep: n.rep }];
      if (!identique(aussi, a.aussi)) r.ecrire.push({ ...a, aussi });
      continue;
    }
    // Même PDF, mieux lu par une version plus récente du site : ce n'est pas la question qui a changé.
    if (!proches(a, n) && !plusAncienne(n.ed, a.ed) && (remplaces.length || a.sujet !== n.sujet)) r.avis.push(`${n.bandeau}, question ${n.n} : son énoncé a beaucoup changé depuis la lecture d'avant`);
    const q = relue(sansAjouts(a), n, remplaces.length > 0);
    // La réponse de Gemini ne vaut que pour le corrigé où il l'a cherchée ; la mienne, toujours.
    const c = l.chapitre.corrige, rg = a.rg && (!c || a.rg.v === versionCorrige(c)) ? a.rg : undefined;
    if (q) { r.ecrire.push(avecAjouts(q, { rg, moi: a.moi })); r.modifiees++; } else if (rg !== a.rg) r.ecrire.push(avecAjouts(a, { moi: a.moi }));
  }
  // Une question qui n'est plus dans un PDF remplacé garde son texte et ses réponses, mais plus ses images : leurs places ne valent que pour l'ancien.
  for (const a of anciennes.values()) {
    if (a.ch !== l.chapitre.id || lues.has(a.id)) continue;
    // Même PDF, tout lu, et cette question n'y est pas : elle venait d'une autre année (ou d'un morceau de texte).
    // Avec une réponse : seulement si son texte est retrouvé ailleurs dans ce sujet, et si je n'y ai jamais répondu.
    const ailleurs = (): boolean => !a.moi && !l.repondue?.(a.id) && [...l.questions, ...(l.ecartees ?? [])].some((q) => memeTexte(a, q));
    if (!a.hors && a.sujet === l.fichiers.sujet && deLas(a)) { r.ecrire.push({ ...a, hors: true }); continue; }
    if (!a.hors && a.par === 'texte' && a.sujet === l.fichiers.sujet && !remplaces.length && !l.chapitre.attente && l.questions.length && (!a.rep || ailleurs())) { r.ecrire.push({ ...a, hors: true }); continue; }
    const sujet = remplaces.includes(a.sujet) && !a.avis.includes(DISPARUE), corrige = !!a.corrige && remplaces.includes(a.corrige) && a.zonesCorrige.length > 0;
    if (sujet || corrige) r.ecrire.push({ ...a, ...(sujet ? { zones: [], zonesCommun: [], figures: [], image: false, avis: [...a.avis, DISPARUE] } : {}), ...(corrige ? { zonesCorrige: [] } : {}) });
  }
  return r;
}
export const questionsDe = (toutes: Iterable<Question>, ch: string): Question[] => [...toutes].filter((q) => !q.hors && (q.ch === ch || q.aussi?.some((x) => x.ch === ch))).sort((a, b) => b.a - a.a || (a.v ?? '').localeCompare(b.v ?? '') || a.n - b.n);

// Le chapitre d'annales déjà connu qui est celui-ci : même titre et même partie, sinon plus de la moitié de ses questions (titre changé d'une édition à l'autre).
export function memeChapitre(l: readonly ChapitreAnnales[], toutes: ReadonlyMap<string, Question>, n: Pick<ChapitreAnnales, 'm' | 'titre' | 'partie' | 'ed' | 'sous'>, lues: readonly QuestionLue[], present: (fichier: string) => boolean): ChapitreAnnales | null {
  const memes = l.filter((c) => c.m === n.m);
  const t = memes.find((c) => titreIdentique(c.titre, n.titre) && c.partie === n.partie && memeSousPartie(c.sous, n.sous));
  if (t) return t;
  for (const c of memes) {
    if (c.ed === n.ed && present(c.sujet.f)) continue; // deux fichiers de la même édition : deux chapitres
    const communes = lues.filter((q) => { const a = toutes.get(idQuestion(n.m, q.b, q.n)); return !!a && a.ch === c.id && proches(a, q); }).length;
    if (communes >= 2 && communes > lues.length / 2) return c;
  }
  return null;
}

// ---- le chapitre de mes fiches ---------------------------------------------------------------------------------------------------------------------------
// Relié tout seul si un seul titre est le même (« FC : » et les parties ignorés), ou si une fiche se détache nettement (`detachee`). Sinon le site propose, et c'est moi
// qui dis. Rien de calculé n'est écrit.
export interface LienFiche { numero: number | null; choisi: boolean; propositions: Chapitre[] } // numero null : à me demander, ou « aucun » si `choisi`
const numeroCommun = (c: Chapitre): number => c.commun ?? c.numero;
// Une fiche se détache : ses mots sont tous dans le titre des annales (avec leur thème et le nom de leur partie), ou l'inverse, et aucune autre n'en est proche. Chaque mot
// compte autant de fois qu'il est écrit : « observé vs observé » n'est pas « observé vs théorique ». Un mot en trop de chaque côté : autre cours, jamais relié tout seul.
const ECART = 0.25;
function detachee(l: readonly Chapitre[], titres: readonly string[]): number | null {
  const note = (fiche: string, t: string): number => {
    const a = listeDesMots(fiche), b = listeDesMots(t), reste = [...b], communs = a.filter((m) => { const i = reste.indexOf(m); if (i >= 0) reste.splice(i, 1); return i >= 0; }).length;
    if (!communs || communs < Math.min(a.length, b.length) || !memeTitre(fiche, t) || [...a, ...b].some((m) => /^(?:san|hor)$/.test(m) && !(a.includes(m) && b.includes(m)))) return 0; // « sans », « hors »
    const n = communs / Math.max(a.length, b.length);
    return n === 1 || (communs >= 3 && n >= 0.5) ? n : 0; // deux mots communs et un en trop (« Volcans et séismes », « … récents ») : pas assez sûr
  };
  const notes = new Map<number, number>();
  for (const x of l) notes.set(numeroCommun(x), Math.max(notes.get(numeroCommun(x)) ?? 0, ...titres.map((t) => note(x.titre, t))));
  const [un, deux] = [...notes].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return un && un[1] - (deux?.[1] ?? 0) >= ECART ? un[0] : null;
}
export function lienFiche(c: Pick<ChapitreAnnales, 'm' | 'titre' | 'lien' | 's' | 'sous' | 'theme'>, chapitres: readonly Chapitre[], montre: (n: number) => number = (n) => n): LienFiche {
  const l = chapitres.filter((x) => x.matiere === c.m);
  // QE : son titre est celui d'une fiche, et son numéro le plus souvent aussi (section 6.3). Le numéro départage deux titres égaux ou proches, jamais seul.
  const titre = c.s ? c.s.titre ?? '' : c.titre, memeN = (x: Chapitre): boolean => !!c.s && c.s.n !== null && (x.fiche ?? lireNumero(x.numero).fiche) === c.s.n;
  const titres = [titre, ...(c.theme ? [`${c.theme} ${titre}`] : []), ...(c.sous ? [`${titre} ${c.sous}`, `${c.theme ?? ''} ${titre} ${c.sous}`] : [])];
  const propositions = l.map((x) => ({ x, n: Math.max(...titres.map((t) => (memeTitre(x.titre, t) ? 1 : ressemblance(x.titre, t)))) + (memeN(x) ? 0.5 : 0) })).filter((p) => p.n >= 0.5).sort((a, b) => b.n - a.n).slice(0, 4).map((p) => p.x);
  if (c.lien !== undefined) return { numero: c.lien === null ? null : montre(c.lien), choisi: true, propositions };
  const uns = (f: (x: Chapitre) => boolean): number[] => [...new Set(l.filter(f).map(numeroCommun))];
  const identiques = uns((x) => titreIdentique(x.titre, titre)), memes = identiques.length === 1 ? identiques : uns((x) => memeN(x) && (memeTitre(x.titre, titre) || ressemblance(x.titre, titre) >= 0.5));
  return { numero: memes.length === 1 ? memes[0]! : identiques.length ? null : detachee(l, titres), choisi: false, propositions };
}

// ---- quels fichiers vont ensemble (avant de les ouvrir : leurs noms seulement) --------------------------------------------------------------------------------
export interface FichierAnnales { id: string; nom: string; m: IdMatiere; annee: Annee | null; version: string; dossier: string; serie?: true } // serie : QE, Séance, colle ou EBC
export interface Groupe { cle: string; m: IdMatiere; annee: Annee | null; nom: string; sujet: FichierAnnales | null; corrige: FichierAnnales | null; s?: Serie }
export const roleDuNom = (nom: string): 'sujet' | 'corrige' | null => { const s = sansAccents(nom); return /corr(?:ig|ec)|\bcor\b/.test(s) ? 'corrige' : /sujet|enonce/.test(s) ? 'sujet' : null; };
export const titreDuNom = (nom: string): string => nom.normalize('NFC').replace(/\.pdf$/i, '').replace(/(?<![\p{L}\d])(?:acc|sujets?|[ée]nonc[ée]s?|corr(?:ig|ec)\p{L}*|cor|actu\p{L}*|annales?|class[ée]es)(?![\p{L}\d])/giu, ' ')
  .replace(/\((?:f|v\d|\d)\)/gi, ' ').replace(/([a-zà-ÿ])([A-ZÀ-Þ])/g, '$1 $2').replace(/[-–_.]+/g, ' ').replace(/\s+/g, ' ').trim();
// Le même PDF déposé deux fois dans un dossier (« … (1).pdf ») ne compte qu'une fois : celui qui sert déjà, sinon le nom le plus court. Même contenu : l'empreinte de Google
// (md5) ; quand Google ne la donne pas, même version et même nom, « (1) » et « copie » ignorés.
const sansCopie = (nom: string): string => lettres(titreDuNom(nom.replace(/\s*\(\d{1,2}\)(?=\s*(?:\.pdf)?$)|\bcopie(?:\s+de)?\b/gi, ' ')));
function sansCopies(l: readonly FichierAnnales[], servent: ReadonlySet<string>): FichierAnnales[] {
  const meme = (a: FichierAnnales, b: FichierAnnales): boolean => a.m === b.m && a.dossier === b.dossier && a.annee === b.annee && !!a.serie === !!b.serie && a.version === b.version && roleDuNom(a.nom) === roleDuNom(b.nom) && (/^[0-9a-f]{32}$/i.test(a.version) || sansCopie(a.nom) === sansCopie(b.nom));
  const avant = (a: FichierAnnales, b: FichierAnnales): number => Number(servent.has(b.id)) - Number(servent.has(a.id)) || a.nom.length - b.nom.length || a.nom.localeCompare(b.nom) || a.id.localeCompare(b.id);
  return l.filter((f) => l.every((x) => x === f || !meme(x, f) || avant(f, x) < 0));
}
// `liens` : sujet → corrigé, déjà reconnus par leur première page alors que leurs noms ne se ressemblent pas.
export function grouper(tous: readonly FichierAnnales[], liens: ReadonlyMap<string, string> = new Map()): Groupe[] {
  const fichiers = sansCopies(tous, new Set([...liens].flat()));
  const series = grouperSeries([...fichiers].filter((f) => f.serie).sort((a, b) => a.nom.localeCompare(b.nom) || a.id.localeCompare(b.id)), liens)
    .map((x): Groupe => { const f = (x.sujet ?? x.corrige)!; return { cle: f.id, m: f.m, annee: f.annee, nom: nomSerie(x.s), sujet: x.sujet, corrige: x.corrige, s: x.s }; });
  return [...grouperAnnales(fichiers.filter((f) => !f.serie), liens), ...series];
}
function grouperAnnales(fichiers: readonly FichierAnnales[], liens: ReadonlyMap<string, string>): Groupe[] {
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
// Sa lecture à lui : celle du chapitre, ou celle d'une édition d'avant, relue elle aussi quand les règles changent.
export function paireDuGroupe(g: Groupe, l: readonly ChapitreAnnales[]): PaireLue | undefined {
  const c = chapitreDuGroupe(g, l);
  return c?.sujet.f === g.sujet?.id ? c : c?.avant?.find((x) => x.sujet.f === g.sujet?.id);
}
export function aJour(g: Groupe, l: readonly ChapitreAnnales[], regles: number): boolean {
  if (!g.sujet || (g.s && !g.corrige)) return true; // un corrigé seul, ou une série sans son corrigé : rien à lire, c'est dit à l'écran
  const e = paireDuGroupe(g, l);
  return !!e && e.regles === regles && e.sujet.v === g.sujet.version && !e.attente && (!g.corrige || [e.corrige, e.refuse].some((x) => x?.f === g.corrige!.id && x.v === g.corrige!.version));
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

// ---- séries : le même document, et les QE remplacés ---------------------------------------------------------------------------------------------------------
// Un PDF supprimé du Drive puis remis sous un autre nom : reconnu à ses questions, si l'ancien fichier n'est plus là. Sinon, c'est un autre document.
export function memeSerie(l: readonly ChapitreAnnales[], toutes: ReadonlyMap<string, Question>, id: string, n: Pick<ChapitreAnnales, 'm' | 'ed'> & { s: Serie }, lues: readonly QuestionLue[], present: (fichier: string) => boolean): ChapitreAnnales | null {
  const libres = l.filter((c) => c.s && c.m === n.m && c.ed === n.ed && c.s.t === n.s.t && c.s.qs === n.s.qs && !present(c.sujet.f));
  return libres.find((c) => c.id === id) ?? libres.find((c) => { const k = lues.filter((q) => { const a = toutes.get(idQuestionSerie(c.id, q.n)); return !!a && proches(a, q); }).length; return k >= 2 && k > lues.length / 2; }) ?? null;
}
// QE de l'année précédente dont le même chapitre a ceux de l'année en cours, déjà lus (section 6.2) : montrés à part. Calculé, rien n'est écrit ni effacé.
export function qeRemplaces<T extends { s: Serie | undefined; ed: string | null; lu: boolean }>(l: readonly T[]): Set<T> {
  const memes = (a: T, b: T): boolean => a.s?.t === 'qe' && b.s?.t === 'qe' && !!a.s.titre && !!b.s.titre && titreIdentique(a.s.titre, b.s.titre) && a.s.partie === b.s.partie;
  return new Set(l.filter((a) => {
    const recents = l.filter((b) => b.lu && plusAncienne(a.ed, b.ed) && memes(a, b)).length;
    return recents > 0 && recents >= l.filter((b) => b.ed === a.ed && memes(a, b)).length; // deux QE l'an dernier, un seul cette année : les deux anciens restent
  }));
}
