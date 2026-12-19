// Journal d'erreurs simple (section 12 bis) : consultable dans Réglages > Diagnostic et aide,
// copié par « Signaler un problème ». Les secrets sont masqués à l'écriture et encore à la copie.
import { masquer } from '../domain/masquage';
import { cleLocale } from './espace';

export interface EntreeJournal {
  date: string;
  source: string;
  message: string;
  detail?: string;
}

const CLE = cleLocale('pass.journal');
export const MAX_ENTREES = 100;
const MAX_MESSAGE = 500;
const MAX_DETAIL = 1500;

let entrees: EntreeJournal[] = [];
let ecouteurs: (() => void)[] = [];
let charge = false;

function charger(): void {
  if (charge) return;
  charge = true;
  try {
    const brut = localStorage.getItem(CLE);
    const lu: unknown = brut ? JSON.parse(brut) : [];
    if (Array.isArray(lu)) entrees = lu.filter((e): e is EntreeJournal => !!e && typeof e.message === 'string').slice(-MAX_ENTREES);
  } catch {
    entrees = []; // journal illisible : on repart d'un journal vide plutôt que de bloquer le site
  }
}

function sauver(): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(entrees));
  } catch {
    /* stockage plein ou refusé : le journal reste en mémoire pour cette séance */
  }
}

export function consigner(source: string, erreur: unknown, maintenant: Date = new Date()): void {
  charger();
  const e = erreur as { message?: unknown; stack?: unknown } | null;
  const message = typeof e?.message === 'string' ? e.message : String(erreur);
  const detail = typeof e?.stack === 'string' ? e.stack : undefined;
  entrees.push({
    date: maintenant.toISOString(),
    source,
    message: masquer(message).slice(0, MAX_MESSAGE),
    ...(detail ? { detail: masquer(detail).slice(0, MAX_DETAIL) } : {}),
  });
  if (entrees.length > MAX_ENTREES) entrees = entrees.slice(-MAX_ENTREES);
  sauver();
  ecouteurs.forEach((f) => f());
}

export function lireJournal(): EntreeJournal[] {
  charger();
  return [...entrees];
}

export function viderJournal(): void {
  charger();
  entrees = [];
  sauver();
  ecouteurs.forEach((f) => f());
}

export function surChangementJournal(f: () => void): () => void {
  ecouteurs.push(f);
  return () => {
    ecouteurs = ecouteurs.filter((x) => x !== f);
  };
}

// Texte à donner à Claude Code. Préparé à l'avance : Safari n'autorise la copie que directement dans le geste.
export function texteDuJournal(contexte: Record<string, string>): string {
  charger();
  const entete = Object.entries(contexte).map(([k, v]) => `${k} : ${v}`);
  const corps = entrees.length
    ? entrees.map((e) => `[${e.date}] (${e.source}) ${e.message}${e.detail ? '\n' + e.detail : ''}`)
    : ['Aucune erreur enregistrée.'];
  return masquer([...entete, '', ...corps].join('\n'));
}

// Capture des erreurs non rattrapées.
export function installerCapture(cible: Window = window): void {
  cible.addEventListener('error', (ev) => consigner('erreur', ev.error ?? ev.message));
  cible.addEventListener('unhandledrejection', (ev) => consigner('promesse refusée', ev.reason));
}

export function reinitialiserPourTests(): void {
  entrees = [];
  ecouteurs = [];
  charge = false;
}
