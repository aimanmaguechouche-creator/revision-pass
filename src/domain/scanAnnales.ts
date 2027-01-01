// Pages d'annales scannées (section 8.3) : ce qui est demandé à Gemini pour UNE page, et sa réponse vérifiée. Une page tapée n'est jamais envoyée.
import { lireBandeau, lireReponse, sansEntete, scansUtiles, type PageCorrigeScannee, type PageLue, type QuestionScannee } from './annales';

export const CONSIGNE_ANNALES = [
  'Tu recopies une page d\'annales de PASS, donnée en image : un sujet, un corrigé, ou un tableau de réponses. Recopie seulement ce qui est écrit, sans corriger, deviner, résumer ni répondre aux questions.',
  '- couverture : rempli seulement pour une première page (« Annales classées ») : titre du chapitre sans « FC : », partie (« 1/2 ») ou null, role (« sujet » ou « corrige »), edition (« 2025-2026 ») ou null. Sinon null.',
  '- grille : seulement pour un tableau de réponses, une entrée par case : annee (telle qu\'écrite au-dessus de la case, avec « PASS », « PACES », « Juin », « annulée »… s\'ils y sont), numero, reponses (les lettres, ou « annulée » si c\'est écrit). Sinon liste vide.',
  '- questions : chaque question de la page, de haut en bas.',
  '  - annee : le bandeau d\'année écrit au-dessus d\'elle SUR CETTE PAGE, tel quel ; null s\'il n\'est pas sur la page.',
  '  - numero : son numéro d\'examen, tel quel. Si la page commence par la fin d\'une question de la page d\'avant, numero est null pour ce morceau.',
  '  - commun : le texte des données communes à plusieurs questions, recopié pour chacune d\'elles ; sinon null.',
  '  - enonce, puis items : lettre (A à E, ou 1 à 5 pour une question à patron de réponses) et texte. Dans un corrigé : vrai (true pour VRAI, false pour FAUX, null si ce n\'est pas écrit) et justification (le texte qui suit, ou null).',
  '  - figure : vrai si la question contient un dessin, un arbre, un graphique, un tableau, une photo ou une formule compliquée.',
  '  - haut et bas : où commence et où finit la question dans la page, en millièmes de la hauteur (0 : tout en haut, 1000 : tout en bas).',
  '- Ignore le logo, l\'en-tête, le pied de page et le filigrane : « Nom », « Prénom », numéro d\'étudiant, titre de l\'examen répété, numéro de page. Ils n\'entrent jamais dans un énoncé ni dans un item, même entre deux morceaux d\'une question. Un mot illisible s\'écrit « [illisible] ».',
].join('\n');
// Le modèle d'une page : le réglage habituel ; page que je renvoie moi-même (`fort`) : en partant du meilleur. Priorité 3 : les priorités 1 et 2 pourraient ouvrir la clé
// payante. Son quota épuisé, ou ce qui en reste réservé aux cours du jour : `choisirModele` descend au modèle habituel, et l'écran le dit.
export const choixDuModele = (demande: boolean, fort: boolean): { priorite: 1 | 3 | 4; depart?: 1 } => (fort ? { priorite: 3, depart: 1 } : { priorite: demande ? 1 : 4 });
const nul = (type: string): object => ({ type, nullable: true });
export const SCHEMA_ANNALES = {
  type: 'OBJECT',
  properties: {
    couverture: { type: 'OBJECT', nullable: true, properties: { titre: { type: 'STRING' }, partie: nul('STRING'), role: nul('STRING'), edition: nul('STRING') }, required: ['titre', 'partie', 'role', 'edition'] },
    grille: { type: 'ARRAY', items: { type: 'OBJECT', properties: { annee: { type: 'STRING' }, numero: { type: 'INTEGER' }, reponses: { type: 'STRING' } }, required: ['annee', 'numero', 'reponses'] } },
    questions: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      annee: nul('STRING'), numero: nul('INTEGER'), commun: nul('STRING'), enonce: { type: 'STRING' },
      items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { lettre: { type: 'STRING' }, texte: { type: 'STRING' }, vrai: nul('BOOLEAN'), justification: nul('STRING') }, required: ['lettre', 'texte', 'vrai', 'justification'] } },
      figure: { type: 'BOOLEAN' }, haut: { type: 'INTEGER' }, bas: { type: 'INTEGER' },
    }, required: ['annee', 'numero', 'commun', 'enonce', 'items', 'figure', 'haut', 'bas'] } },
  },
  required: ['couverture', 'grille', 'questions'],
} as const;

// QE, Séance, colle, examen blanc : aucune année, pas de tableau de réponses ; un corrigé peut ne donner que « Réponse : AD ».
export const CONSIGNE_SERIES = [
  'Tu recopies une page d\'un sujet de QCM de PASS (examen blanc, Séance, colle, QCM d\'entraînement) ou de son corrigé, donnée en image. Recopie seulement ce qui est écrit, sans corriger, deviner, résumer ni répondre aux questions.',
  '- couverture : rempli seulement pour une première page : titre (le nom du document avec son numéro, par exemple « Épreuve blanche n°1 » ou « Séance n°5 »), role (« sujet » ou « corrige »), edition (« 2025-2026 ») ou null. Sinon null.',
  '- questions : chaque QCM de la page, de haut en bas.',
  '  - numero : son numéro, tel quel. Si la page commence par la fin d\'une question de la page d\'avant, numero est null pour ce morceau.',
  '  - commun : le texte des données communes à plusieurs questions, recopié pour chacune d\'elles ; sinon null.',
  '  - enonce, puis items : lettre (A à E, ou 1 à 5) et texte. Dans un corrigé : vrai (true pour VRAI, false pour FAUX, null si ce n\'est pas écrit) et justification (le texte qui suit, ou null).',
  '  - reponse : dans un corrigé, les lettres écrites après « Réponse : » pour la question entière, ou null.',
  '  - figure : vrai si la question contient un dessin, un arbre, un graphique, un tableau, une photo ou une formule compliquée.',
  '  - haut et bas : où commence et où finit la question dans la page, en millièmes de la hauteur (0 : tout en haut, 1000 : tout en bas).',
  '- Ne sont PAS des questions, et ne donnent rien : un schéma à compléter, à dessiner ou à légender, un formulaire, une table de valeurs, des constantes, des consignes, une grille de réponses vide. Une page sans QCM : questions est une liste vide.',
  '- Ignore le logo, l\'en-tête, le pied de page et le filigrane : « Nom », « Prénom », numéro d\'étudiant, titre de l\'examen répété, numéro de page. Ils n\'entrent jamais dans un énoncé ni dans un item, même entre deux morceaux d\'une question. Un mot illisible s\'écrit « [illisible] ».',
].join('\n');
export const SCHEMA_SERIES = {
  type: 'OBJECT',
  properties: {
    couverture: { type: 'OBJECT', nullable: true, properties: { titre: { type: 'STRING' }, role: nul('STRING'), edition: nul('STRING') }, required: ['titre', 'role', 'edition'] },
    questions: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      numero: nul('INTEGER'), commun: nul('STRING'), enonce: { type: 'STRING' }, items: SCHEMA_ANNALES.properties.questions.items.properties.items, reponse: nul('STRING'),
      figure: { type: 'BOOLEAN' }, haut: { type: 'INTEGER' }, bas: { type: 'INTEGER' },
    }, required: ['numero', 'commun', 'enonce', 'items', 'reponse', 'figure', 'haut', 'bas'] } },
  },
  required: ['couverture', 'questions'],
} as const;

export interface PageGemini {
  couverture: { titre: string; partie: string | null; role: 'sujet' | 'corrige' | null; edition: string | null } | null;
  illisible?: true; // Gemini a répondu deux fois de travers : page laissée, dite à l'écran, renvoyée seulement si je le demande
  grille: { annee: string; numero: number; reponses: string; annulee?: true }[];
  questions: { annee: string | null; numero: number | null; commun: string | null; enonce: string; items: { l: string; t: string; v: boolean | null; j: string | null }[]; figure: boolean; haut: number; bas: number; rep?: string }[];
}
const o = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const t = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);
const numero = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 120;
// null : réponse inutilisable. Une année ou une lettre impossible fait refuser la page entière : mieux vaut relire que garder une fausse question.
export function pageDepuisGemini(json: unknown): PageGemini | null {
  const j = o(json);
  if (!Array.isArray(j.grille) || !Array.isArray(j.questions)) return null;
  const c = j.couverture ? o(j.couverture) : null;
  const r: PageGemini = { couverture: c && t(c.titre) ? { titre: t(c.titre)!.replace(/^(?:fc|chapitre)\s*:\s*/i, ''), partie: t(c.partie), role: c.role === 'sujet' || c.role === 'corrige' ? c.role : null, edition: /^20\d\d-20\d\d$/.test(String(c.edition)) ? String(c.edition) : null } : null, grille: [], questions: [] };
  for (const x of j.grille.map(o)) {
    // Une question annulée n'a parfois aucune lettre : « annulée » est retiré avant de lire les lettres (il contient un A et un E).
    const ecrit = t(x.reponses) ?? '', annulee = /annul/i.test(ecrit);
    const rep = ecrit.replace(/annul\p{L}*/giu, '').toUpperCase().replace(/[\s,;.()\-–—/?]/g, '');
    if (!t(x.annee) || !lireBandeau(t(x.annee)!) || !numero(x.numero) || !/^[A-E]{0,5}$/.test(rep)) return null;
    if (rep || annulee) r.grille.push({ annee: t(x.annee)!, numero: x.numero, reponses: rep, ...(annulee ? { annulee } : {}) });
  }
  for (const x of j.questions.map(o)) {
    const annee = t(x.annee);
    if (!Array.isArray(x.items) || (annee && !lireBandeau(annee)) || !(x.numero === null || x.numero === undefined || numero(x.numero))) return null;
    const items = x.items.map(o).map((i) => ({ l: (t(i.lettre) ?? '').toUpperCase().replace(/[.)\s]/g, ''), t: t(i.texte) ?? '', v: typeof i.vrai === 'boolean' ? i.vrai : null, j: t(i.justification) }));
    if (items.some((i) => !/^[A-E1-6]$/.test(i.l)) || new Set(items.map((i) => i.l)).size !== items.length) return null;
    const [haut, bas] = [Number(x.haut), Number(x.bas)];
    const place = haut >= 0 && bas <= 1000 && bas - haut >= 10;
    r.questions.push({ annee, numero: numero(x.numero) ? x.numero : null, commun: t(x.commun), enonce: t(x.enonce) ?? '', items, figure: x.figure === true, haut: place ? haut : 0, bas: place ? bas : 1000 });
  }
  return r;
}
// Une page de série : mêmes vérifications, sans année ni tableau ; « Réponse : AD » en plus.
export function pageSerieDepuisGemini(json: unknown): PageGemini | null {
  const j = o(json);
  if (!Array.isArray(j.questions)) return null;
  const qs = j.questions.map(o), c = j.couverture ? o(j.couverture) : null;
  const p = pageDepuisGemini({ couverture: c && { ...c, partie: null }, grille: [], questions: qs.map((q) => ({ ...q, annee: null })) });
  if (!p) return null;
  for (const [i, q] of qs.entries()) { const e = t(q.reponse), rep = e && (lireReponse(`Réponse : ${e}`) ?? lireReponse(e)); if (rep) p.questions[i]!.rep = rep; }
  return p;
}
const zone = (q: { haut: number; bas: number }, g: PageLue): { x0: number; y0: number; x1: number; y1: number } =>
  ({ x0: 0, x1: g.largeur, y1: g.hauteur * (1 - Math.max(0, q.haut - 10) / 1000), y0: g.hauteur * (1 - Math.min(1000, q.bas + 10) / 1000) });
// Nettoyées ici, et pas à l'arrivée de la réponse : celles déjà gardées en profitent, sans rien redemander.
export const pourSujet = (x: PageGemini, g: PageLue, titre: string | null = null): QuestionScannee[] => x.questions.map((q) => ({ annee: q.annee, numero: q.numero, commun: q.commun && (sansEntete(q.commun, titre) || null), enonce: sansEntete(q.enonce, titre), items: q.items.map((i) => ({ l: i.l, t: sansEntete(i.t, titre) })), figure: q.figure, zone: zone(q, g) }));
export const pourCorrige = (x: PageGemini, g: PageLue, titre: string | null = null): PageCorrigeScannee => ({ grille: x.grille, questions: x.questions.map((q) => ({
  annee: q.annee, numero: q.numero, vf: Object.fromEntries(q.items.filter((i) => i.v !== null).map((i) => [i.l, i.v!])), just: Object.fromEntries(q.items.flatMap((i) => { const j = i.j && sansEntete(i.j, titre); return j ? [[i.l, j]] : []; })), zone: zone(q, g), ...(q.rep ? { rep: q.rep } : {}) })) });

// Les années d'une page, tapée ou déjà lue par Gemini : la plus récente et la dernière écrite.
function anneesDe(g: PageLue, lue: PageGemini | undefined): number[] {
  // Un tableau de réponses montre toutes les années : il ne dit pas où en sont les questions.
  const l = lue ? lue.questions.map((q) => q.annee) : g.lignes.some((x) => /\bQ\s*\d+\s*:/.test(x.t)) ? [] : g.lignes.map((x) => x.t);
  return l.flatMap((x) => { const b = x ? lireBandeau(x) : null; return b ? [b.annee] : []; });
}
// La prochaine page scannée à envoyer, d'après ce qui est déjà lu ; null : plus rien. Les années descendent : une fois passée la limite (2021, ou 2011),
// les pages suivantes ne sont pas envoyées. Une image avant la première année d'un PDF tapé est un formulaire : jamais envoyée.
export function prochaineAEnvoyer(pages: readonly PageLue[], lues: Readonly<Record<number, PageGemini>>, min: number, ratees: ReadonlySet<number> = new Set()): number | null {
  const tape = pages.some((g) => g.type === 'texte' && g.lignes.some((l) => lireBandeau(l.t)));
  let derniere: number | null = null;
  for (const g of pages) {
    const lue = lues[g.p];
    if (g.type === 'scan' && !lue && !(derniere === null ? tape : derniere < min) && !ratees.has(g.p)) return g.p;
    derniere = anneesDe(g, lue).at(-1) ?? derniere;
  }
  return null;
}
// Série : les pages en image qui peuvent porter des questions (domain/annales.ts, `scansUtiles`) ; `tapees` : les questions déjà lues dans le texte.
export const prochaineDeSerie = (pages: readonly PageLue[], lues: Readonly<Record<number, PageGemini>>, tapees: readonly { p: number; n: number }[], ratees: ReadonlySet<number> = new Set(), max = 0): number | null =>
  scansUtiles(pages, tapees, max).find((p) => !lues[p] && !ratees.has(p)) ?? null;
