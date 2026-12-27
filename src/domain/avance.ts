// Cartes préparées d'avance (étape 13 bis, cahier 9.1) et budget du jour (2.4). Calculs purs.
import { fichePrincipale, type Chapitre } from './chapitres';
import { proposerChapitre, remplacement, vuDe, type Cours } from './emploi';
import type { Carte } from './flashcards';
import type { CoursDuJour } from './gemini';
import { estMatiere, matiere, type IdMatiere } from './matieres';

export const REGLAGE_AVANCE = 'avance';
export interface ReglagesAvance { matieres: IdMatiere[]; jours: 1 | 2 | 3 } // `matieres` : celles que je dis stables, aucune au départ
export const JOURS_AVANCE = 3;
export function lireReglagesAvance(brut: unknown): ReglagesAvance {
  const r = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const l = Array.isArray(r.matieres) ? r.matieres.filter((m): m is IdMatiere => estMatiere(m) && !matiere(m)!.anatomie) : []; // jamais l'anatomie : pas de fiche de l'année précédente
  return { matieres: [...new Set(l)], jours: r.jours === 1 || r.jours === 2 ? r.jours : JOURS_AVANCE };
}
// Le quota du soir : de 18 h à la remise à zéro (9 h à Paris, soit les 15 dernières heures du jour de quota).
export const estLeSoir = (maintenant: number, remise: number): boolean => remise - maintenant <= 15 * 3_600_000;

// Le chapitre d'un cours importé, et sa partie. `sur` : dit par moi, ou titre presque identique ; sinon rien n'est préparé.
export interface Vise { chapitre: Chapitre; partie: number | null; sur: boolean }
export function chapitreVise(c: Cours, chapitres: Chapitre[], trouver: (m: IdMatiere, n: number) => Chapitre | undefined): Vise | null {
  const v = vuDe(c), r = remplacement(c);
  if (r) { const x = r.m && r.c !== null ? trouver(r.m, r.c) : undefined; return x ? { chapitre: x, partie: r.p, sur: true } : null; }
  return v.aChoisir || !v.m ? null : proposerChapitre(v.titre, chapitres.filter((x) => x.matiere === v.m));
}
// Une seule partie, sans hésiter : celle qui est écrite, ou la seule du chapitre. Fiche principale pas encore choisie : non.
export function partieSure(v: Vise): number | null {
  const n = [...new Set(v.chapitre.parties.map((p) => p.n))];
  if (v.chapitre.choix && !fichePrincipale(v.chapitre)) return null;
  return v.partie !== null ? (n.includes(v.partie) ? v.partie : null) : n.length === 1 ? n[0]! : null;
}

// Que devient une carte préparée ? Dans un cours du tableau : active, sans appel. Son cours n'est plus dans l'emploi du temps, a changé, ou est ajouté sans
// cette page : archivée, jamais effacée. Elle garde alors `avance` : si un cours la reprend un jour, elle redevient active.
export const COURS_RETIRE = 'préparée, cours retiré';
// En réserve : prête, mais aucun cours ne la montre encore. Une carte écartée par la relecture (doublon, inutile) n'en fait jamais partie.
export const enReserve = (c: Carte): boolean => !!c.avance && (c.etat === 'preparee' || (c.etat === 'archivee' && c.raison === COURS_RETIRE));
export function suiteAvance(c: Carte, o: { dansUneLigne: (c: Carte) => boolean; attendue: (cours: string, c: Carte) => boolean }): Carte | null {
  if (!enReserve(c)) return null;
  if (o.dansUneLigne(c)) return activer(c);
  return c.etat === 'preparee' && !o.attendue(c.avance!, c) ? { ...c, etat: 'archivee', raison: COURS_RETIRE } : null;
}
export function activer({ avance: _, ...c }: Carte): Carte { return { ...c, etat: 'active', ...(c.raison === COURS_RETIRE ? { raison: null } : {}) }; }

// Ce que le budget du jour réserve : les cours d'aujourd'hui qui attendent encore leurs cartes. null : rien d'importé, ou tableau vide (6 appels par défaut).
export function coursDuBudget(o: { importe: boolean; tableauVide: boolean; pagesLignes: (number | null)[]; pagesImportes: (number | null)[] }): CoursDuJour[] | null {
  if (!o.importe || o.tableauVide) return null;
  return [...o.pagesLignes, ...o.pagesImportes].filter((n) => n !== null).map((pages) => ({ pages, cartesPretes: pages === 0 }));
}
