// Tableau de suivi (étape 12) : ce qui s'écrit quand je supprime ou restaure une ligne, et les cartes en sommeil. Calculs purs ; un seul fichier écrit
// ces données, src/services/tableau.ts.
import type { Op } from '../services/base';
import type { Chapitre, FichierSuivi } from './chapitres';
import type { Carte } from './flashcards';
import { estMatiere, type IdMatiere } from './matieres';
import { horairesParDefaut, lireHoraires, type JourJ, type Ligne, type PagesLigne, type PeriodeHoraires } from './methodeJ';
import { lireVacances, type Periode } from './revision';
import { cartesDesLignes, suitePages, type VuePages } from './pagesLigne';

// ---- réglages -------------------------------------------------------------------------------------------------------------------------------
export interface ReglagesTableau { limite: number; pause: Periode[]; horaires: PeriodeHoraires[] } // limite : minutes de rattrapage par jour ; pause : pause pédagogique, sans limite
export const reglagesTableauParDefaut = (): ReglagesTableau => ({ limite: 180, pause: [], horaires: horairesParDefaut() });
export function lireReglagesTableau(v: unknown): ReglagesTableau {
  const x = (v ?? {}) as Partial<ReglagesTableau>;
  const limite = typeof x.limite === 'number' && Number.isInteger(x.limite) && x.limite >= 0 && x.limite <= 600 ? x.limite : 180;
  const pause = Array.isArray(x.pause) ? lireVacances(x.pause) : [];
  return { limite, pause, horaires: x.horaires === undefined ? horairesParDefaut() : lireHoraires(x.horaires) };
}

const brut = (x: object): Record<string, unknown> => x as Record<string, unknown>;

// ---- lignes supprimées ------------------------------------------------------------------------------------------------------------------
// Une ligne supprimée et ses J ne font qu'UN élément de la corbeille : ils reviennent ensemble, et sont effacés ensemble 30 jours après. Rangés à part,
// les J restaient sans leur ligne et le contrôle d'intégrité bloquait la sauvegarde.
export interface LigneSupprimee { id: string; magasin: 'lignes'; idOrigine: string; enregistrement: Ligne; jours: JourJ[]; date: number }
// Ses cartes ne sont jamais effacées : elles dorment tant qu'aucune ligne n'a ces pages. Gardé dans les réglages, parce que la corbeille se vide.
export interface PagesEndormies { ligne: string; m: IdMatiere; c: number; pages: PagesLigne[] }
export const REGLAGE_ENDORMIES = 'lignes-supprimees';
export const lireEndormies = (v: unknown): PagesEndormies[] => (Array.isArray(v) ? (v as (Partial<PagesEndormies> | null)[]).filter((x): x is PagesEndormies => !!x && typeof x.ligne === 'string' && estMatiere(x.m) && typeof x.c === 'number' && Array.isArray(x.pages)) : []);
const poserEndormies = (l: PagesEndormies[]): Op => ({ store: 'reglages', put: { id: REGLAGE_ENDORMIES, valeur: l } });

export function opsSupprimerLigne(l: Ligne, jours: JourJ[], endormies: unknown, date: number): Op[] {
  const corbeille: LigneSupprimee = { id: `lignes:${l.id}`, magasin: 'lignes', idOrigine: l.id, enregistrement: l, jours, date };
  return [
    { store: 'lignes', id: l.id, attendu: brut(l) }, ...jours.map((j): Op => ({ store: 'jours', id: j.id, attendu: brut(j) })),
    { store: 'lignes', supprimer: l.id }, ...jours.map((j): Op => ({ store: 'jours', supprimer: j.id })), { store: 'corbeille', put: brut(corbeille) },
    ...(l.c !== null && l.pages.length ? [poserEndormies([...lireEndormies(endormies).filter((x) => x.ligne !== l.id), { ligne: l.id, m: l.m, c: l.c, pages: l.pages }])] : []),
  ];
}
export function opsRestaurerLigne(x: LigneSupprimee, endormies: unknown): Op[] {
  const l = lireEndormies(endormies);
  const reste = l.filter((y) => y.ligne !== x.idOrigine);
  return [
    { store: 'corbeille', id: x.id, attendu: brut(x) }, { store: 'lignes', id: x.idOrigine, attendu: null },
    { store: 'lignes', put: brut(x.enregistrement) }, ...x.jours.map((j): Op => ({ store: 'jours', put: brut(j) })), { store: 'corbeille', supprimer: x.id },
    ...(reste.length < l.length ? [poserEndormies(reste)] : []),
  ];
}
// Les cartes d'un chapitre qui viennent des pages d'une ligne supprimée et d'aucune ligne du tableau (`avecLigne`). Une carte dont les pages n'ont
// jamais eu de ligne reste éveillée.
export function cartesEndormies(cartes: Carte[], endormies: PagesEndormies[], avecLigne: ReadonlyMap<string, string>, c: Chapitre | undefined, fichiers: FichierSuivi[]): Set<string> {
  if (!endormies.length) return new Set();
  const pseudo = endormies.map((x) => ({ id: x.ligne, pages: x.pages }) as Ligne);
  const vues = new Map(pseudo.map((l): [string, VuePages] => [l.id, { etat: 'a-verifier', plage: null, pages: l.pages, proposition: null, exacte: false }]));
  return new Set([...cartesDesLignes(cartes.filter((x) => !avecLigne.has(x.id)), pseudo, vues, c ? suitePages(c, fichiers) : [], fichiers).keys()]);
}
