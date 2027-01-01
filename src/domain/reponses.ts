// Mes réponses aux QCM (étape 7), dans le magasin « reponses » (sauvegardé) : une ligne par réponse (`k: 'r'`), une par séance (`k: 's'`), ouverte ou finie.
// Calculs purs : le barème, la note, ce qui est à refaire, quelles questions prendre. Une question est toujours comparée aux lettres à cocher (`rep`), jamais aux
// mots VRAI et FAUX : question « inexacte », ce sont les FAUX qu'il faut cocher. Une réponse n'est jamais effacée ni remplacée : refaire en ajoute une.
import { patronDeLaLettre } from './annales';
import type { Question } from './questions';
import { jourRevision } from './revision';
import type { IdMatiere } from './matieres';

export const ERREURS = ['pas-appris', 'confusion', 'trop-vite', 'calcul', 'inattention'] as const;
export type TypeErreur = (typeof ERREURS)[number];
export const NOMS_ERREURS: Record<TypeErreur, string> = { 'pas-appris': 'Pas appris', confusion: 'Confusion', 'trop-vite': 'Lu trop vite', calcul: 'Calcul', inattention: 'Inattention' };
export interface Saisie { c: string; h: string } // lettres cochées, lettres où j'hésite
export const VIDE: Saisie = { c: '', h: '' };
export interface Reponse extends Saisie {
  id: string; k: 'r'; question: string; m: IdMatiere; se: string; // se : sa séance
  d: number; // heure où la réponse a été donnée
  rep: string; // les lettres à cocher, ce jour-là
  e?: Partial<Record<string, TypeErreur>>; // type d'erreur, par proposition ratée
}
export type Mode = 'fin' | 'direct'; // correction à la fin, ou après chaque question
export interface SeanceQcm {
  id: string; k: 's'; m: IdMatiere; titre: string;
  doc: string | null; // le document (chapitre d'annales, QE, Séance…), null : plusieurs
  qs: string[]; i: number; mode: Mode;
  cas: Record<string, Saisie>; // mes cases, tant que la question n'est pas validée
  vues: string[]; // questions validées : verrouillées, déjà enregistrées comme réponses
  debut: number; dernier: number; ms: number; fin: number | null;
  j?: string; // le J dont ce sont les questions (étape 7, partie B)
  pv?: string[]; // « Pas encore vu » : sorties de la séance, sans compter
}
// « Pas encore vu » : la question attend le prochain CM de ce chapitre, ou qu'il soit fini. `l` : les lignes du chapitre déjà commencées à ce moment-là.
export interface PasVue { id: string; k: 'v'; question: string; d: number; l: string[] }

const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';
export const estReponse = (x: unknown): x is Reponse => objet(x) && x.k === 'r' && typeof x.question === 'string' && typeof x.d === 'number' && typeof x.c === 'string' && typeof x.h === 'string';
export const estSeanceQcm = (x: unknown): x is SeanceQcm => objet(x) && x.k === 's' && Array.isArray(x.qs) && objet(x.cas) && Array.isArray(x.vues);
export const estPasVue = (x: unknown): x is PasVue => objet(x) && x.k === 'v' && typeof x.question === 'string' && Array.isArray(x.l);

// ---- ce qu'on coche ---------------------------------------------------------------------------------------------------------------------------
type Cochable = Pick<Question, 'type' | 'items' | 'rep'>;
export const aUneSeule = (q: Pick<Question, 'type'>): boolean => q.type !== 'multiple';
// Toujours A à E. Patron : ses propositions sont numérotées, on coche la lettre d'une combinaison. Question sans items lus (cause à effet, image) : les lettres seules.
export const lettresDe = (q: Cochable): string[] => (q.type === 'patron' || !q.items.length ? [...'ABCDE'] : [...new Set([...'ABCDE', ...q.items.map((i) => i.l)])].sort());
// Cause à effet : le sens des lettres est sur la page de consignes du sujet, jamais deviné ici.
export function texteLettre(q: Cochable, l: string): string {
  if (q.type === 'patron') { const c = patronDeLaLettre(l); return c ? [...c].join(', ') : 'Autre combinaison'; }
  return q.items.find((i) => i.l === l)?.t ?? '';
}
const ranger = (t: string): string => [...new Set(t)].sort().join('');
export function cocher(q: Pick<Question, 'type'>, s: Saisie, l: string): Saisie {
  if (s.c.includes(l)) return { ...s, c: s.c.replace(l, '') };
  return { ...s, c: aUneSeule(q) ? l : ranger(s.c + l) };
}
export const hesiter = (s: Saisie, l: string): Saisie => ({ ...s, h: s.h.includes(l) ? s.h.replace(l, '') : ranger(s.h + l) });

// ---- barème -------------------------------------------------------------------------------------------------------------------------------------
// En cinquièmes de point, donc en entiers. Choix multiples : 5, moins 1 par proposition mal traitée, 0 au moins ; rien de coché : 0. Une seule réponse : 5 ou 0.
export const mauvaises = (s: Pick<Saisie, 'c'>, rep: string): string[] => [...'ABCDE'].filter((l) => s.c.includes(l) !== rep.includes(l));
export function points(q: Pick<Question, 'type'>, s: Saisie, rep: string): number {
  if (!s.c) return 0;
  const n = mauvaises(s, rep).length;
  return aUneSeule(q) ? (n ? 0 : 5) : Math.max(0, 5 - n);
}
// Pour le score seulement, sur 10 : 2 par proposition fausse, 1 par proposition juste où j'hésitais ; une seule réponse : 10 ou 0, moins 1 si elle est juste et hésitante.
export function pointsScore(q: Pick<Question, 'type'>, s: Saisie, rep: string): number {
  if (!s.c) return 0;
  const n = mauvaises(s, rep);
  if (aUneSeule(q)) return n.length ? 0 : s.h ? 9 : 10;
  return Math.max(0, 10 - 2 * n.length - [...s.h].filter((l) => !n.includes(l)).length);
}
export const note20 = (p: readonly number[]): number | null => (p.length ? (p.reduce((a, b) => a + b, 0) * 4) / p.length : null); // somme de cinquièmes × 20 / (5 × n)
export const noteScore = (p: readonly number[]): number | null => (p.length ? Math.round((p.reduce((a, b) => a + b, 0) * 10) / p.length) : null);
export const MIN_NOTE = 5; // moins de questions : pas de note pour le score
export const enFrancais = (x: number): string => (Math.round(x * 10) / 10).toFixed(1).replace('.0', '').replace('.', ',');
export const texteNote = (n: number): string => `${enFrancais(n)} / 20`;
export const textePoints = (p: number): string => `${enFrancais(p / 5)} / 1`;

// La réponse d'une question telle qu'elle se juge aujourd'hui : le corrigé du moment, ou celui d'alors s'il n'y en a plus.
export const repDe = (q: Question | undefined, r: Pick<Reponse, 'rep'>): string => q?.rep || r.rep;
export const pointsDe = (q: Question | undefined, r: Reponse): number => points(q ?? { type: 'multiple' }, r, repDe(q, r));
export const scoreDe = (q: Question | undefined, r: Reponse): number => pointsScore(q ?? { type: 'multiple' }, r, repDe(q, r));
export const douteuse = (q: Question | undefined, r: Reponse): boolean => scoreDe(q, r) < 10; // ratée, ou juste mais hésitante

// ---- la dernière fois ------------------------------------------------------------------------------------------------------------------------------
export function dernieres(l: Iterable<Reponse>): Map<string, Reponse> {
  const r = new Map<string, Reponse>();
  for (const x of l) { const y = r.get(x.question); if (!y || x.d >= y.d) r.set(x.question, x); }
  return r;
}
export const JOURS_A_REFAIRE = 14, JOURS_REUSSIES = 42;
export const ilYa = (r: Reponse, auj: number): number => auj - jourRevision(r.d);
export const aRefaire = (q: Question, r: Reponse | undefined, auj: number): boolean => !!r && ilYa(r, auj) >= JOURS_A_REFAIRE && douteuse(q, r);
// Une question sans ses lettres à cocher n'est jamais proposée.
export const faisable = (q: Question): boolean => !!q.rep;

export interface EtatDocument { total: number; faites: number; note: number | null; aRefaire: number }
// `note` : celle de la dernière séance finie, ou en cours, où une de ces questions a été faite.
export function etatDocument(qs: readonly Question[], parQuestion: ReadonlyMap<string, readonly Reponse[]>, der: ReadonlyMap<string, Reponse>, auj: number): EtatDocument {
  const l = qs.filter(faisable), rs = l.flatMap((q) => (parQuestion.get(q.id) ?? []).map((r) => ({ q, r })));
  const recente = rs.reduce<Reponse | null>((a, x) => (!a || x.r.d >= a.d ? x.r : a), null);
  return { total: l.length, faites: l.filter((q) => der.has(q.id)).length, note: recente ? note20(rs.filter((x) => x.r.se === recente.se).map((x) => pointsDe(x.q, x.r))) : null, aRefaire: l.filter((q) => aRefaire(q, der.get(q.id), auj)).length };
}

// ---- quelles questions prendre, hors d'un J -----------------------------------------------------------------------------------------------------------
export type Lesquelles = 'jamais' | 'refaire' | 'toutes';
export interface Choix { quoi: Lesquelles; combien: number | null; annees: ReadonlySet<string> | null; possible: ((q: Question) => boolean) | null }
export function candidates(qs: readonly Question[], der: ReadonlyMap<string, Reponse>, auj: number, c: Omit<Choix, 'combien'>): Question[] {
  return qs.filter((q) => faisable(q) && (!c.annees || c.annees.has(anneeDe(q))) && (!c.possible || c.possible(q)) && (c.quoi === 'toutes' || (c.quoi === 'jamais' ? !der.has(q.id) : aRefaire(q, der.get(q.id), auj))));
}
export const anneeDe = (q: Pick<Question, 'bandeau' | 'a'>): string => q.bandeau || String(q.a);
export function melanger<T>(l: readonly T[], hasard: () => number): T[] {
  const r = [...l];
  for (let i = r.length - 1; i > 0; i--) { const k = Math.floor(hasard() * (i + 1)); [r[i], r[k]] = [r[k]!, r[i]!]; }
  return r;
}
// Annales mélangées ; QE, Séances, colles et EBC dans l'ordre du PDF.
export function choisir(qs: readonly Question[], der: ReadonlyMap<string, Reponse>, auj: number, c: Choix, hasard: () => number): Question[] {
  const l = candidates(qs, der, auj, c);
  return (l.some((q) => !q.s) ? melanger(l, hasard) : l).slice(0, c.combien ?? l.length);
}

export const MAX_ACTION_MS = 5 * 60_000; // question laissée ouverte : 5 minutes au plus comptent

// ---- une séance ------------------------------------------------------------------------------------------------------------------------------------------
export const idReponse = (seance: string, question: string): string => `${seance}:${question}`;
export const saisieDe = (s: SeanceQcm, q: string): Saisie => s.cas[q] ?? VIDE;
export const restantes = (s: SeanceQcm): string[] => s.qs.filter((q) => !s.vues.includes(q));
export const sansCase = (s: SeanceQcm): string[] => restantes(s).filter((q) => !saisieDe(s, q).c);
export const avecUneCase = (s: SeanceQcm): number => s.qs.filter((q) => s.vues.includes(q) || !!saisieDe(s, q).c).length;
export const idQcmDuJ = (seance: string): string => `qcm-j-${seance}`; // `seance` : celle des flashcards du J
export const estSeanceDuJ = (s: SeanceQcm): boolean => !!s.j && s.id.startsWith(idQcmDuJ(''));
export const enReponse = (s: SeanceQcm, q: Question, d: number): Reponse => ({ id: idReponse(s.id, q.id), k: 'r', question: q.id, m: q.m, se: s.id, d, ...saisieDe(s, q.id), rep: q.rep ?? '' });

// ---- le texte pour Gemini ou Claude ----------------------------------------------------------------------------------------------------------------------
export function texteDemande(q: Question, r: Saisie, matiere: string): string {
  const coche = (t: string): string => (t ? [...t].join(', ') : 'aucune');
  const items = q.type === 'patron' ? [...q.items.map((i) => `${i.l}. ${i.t}`), ...lettresDe(q).map((l) => `${l} : ${texteLettre(q, l)}`)] : lettresDe(q).map((l) => `${l}. ${texteLettre(q, l)}`.trim());
  const just = q.items.filter((i) => i.v !== undefined || i.j).map((i) => `${i.l}. ${i.v === undefined ? '' : i.v ? 'VRAI' : 'FAUX'}${i.j ? ` : ${i.j}` : ''}`);
  return [
    `Je révise ${matiere} en première année de santé (PASS). Explique-moi cette question de QCM : pourquoi chaque proposition est vraie ou fausse, et où je me suis trompé.`,
    q.image ? 'La question est dans l\'image jointe.' : [q.commun, q.enonce].filter(Boolean).join('\n'), q.image && q.type !== 'patron' ? '' : items.join('\n'),
    `Mes réponses : ${coche(r.c)}${r.h ? ` (j'hésitais sur ${coche(r.h)})` : ''}\nRéponses du corrigé : ${coche(q.rep ?? '')}`, just.length ? `Corrigé :\n${just.join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}
