// Le tutorat (étape 13 bis, cahier 10.6) : colles et séances. Calculs purs. Une ligne `tutorat:<id>` des réglages par créneau ; rien de calculé n'y est écrit.
import { COULEURS, type Voulu } from './envoiAgenda';
import { estMatiere, matiere, type IdMatiere } from './matieres';
import { MINUIT, texteHeure, type Bloc } from './plages';

export const PREFIXE_TUTORAT = 'tutorat:';
export type GenreTutorat = 'colle' | 'seance';
export const DUREE_TUTORAT = 90, DUREE_PAS = 15, DUREE_MIN = 30, DUREE_MAX = 240;
// `chapitres` : colle seulement ; null : tous ceux déjà vus. Numéros tels que dans mes cartes, montrés par `chapitreMontre`.
export interface Creneau { id: string; genre: GenreTutorat; m: IdMatiere; jour: number; debut: number; duree: number; chapitres: number[] | null }
export const idTutorat = (id: string): string => PREFIXE_TUTORAT + id;
export function creneauValable(c: Pick<Creneau, 'jour' | 'debut' | 'duree'>): boolean {
  return Number.isInteger(c.jour) && Number.isInteger(c.debut) && Number.isInteger(c.duree) && c.debut >= 4 * 60 && c.duree >= DUREE_MIN && c.duree <= DUREE_MAX && c.debut + c.duree <= MINUIT;
}
// Une ligne illisible est ignorée, jamais effacée.
export function lireCreneau(ligne: { id?: unknown; valeur?: unknown }): Creneau | null {
  const id = String(ligne.id), v = (ligne.valeur ?? {}) as Partial<Creneau>;
  if (!id.startsWith(PREFIXE_TUTORAT) || (v.genre !== 'colle' && v.genre !== 'seance') || !estMatiere(v.m) || !creneauValable(v as Creneau)) return null;
  const chapitres = v.genre === 'colle' && Array.isArray(v.chapitres) ? v.chapitres.filter((n) => Number.isInteger(n)) : [];
  return { id: id.slice(PREFIXE_TUTORAT.length), genre: v.genre, m: v.m, jour: v.jour!, debut: v.debut!, duree: v.duree!, chapitres: chapitres.length ? chapitres : null };
}
export const valeurDe = ({ id: _, ...v }: Creneau): Omit<Creneau, 'id'> => v;
export const ordreTutorat = (a: Creneau, b: Creneau): number => a.jour - b.jour || a.debut - b.debut || a.id.localeCompare(b.id);
export const objetTutorat = (id: string): string => `tut:${id}`;
export const NOM_GENRE: Record<GenreTutorat, string> = { colle: 'Colle', seance: 'Séance' };
export const titreTutorat = (c: Creneau): string => `${NOM_GENRE[c.genre]} · ${matiere(c.m)!.court}`;
export const heuresTutorat = (c: Creneau): string => `${texteHeure(c.debut)} – ${texteHeure(c.debut + c.duree)}`;
// Bloque le temps ; le type « colle » ajoute la pause de 15 min, après une colle comme après une séance.
export const blocTutorat = (c: Creneau): Bloc => ({ id: objetTutorat(c.id), debut: c.debut, fin: c.debut + c.duree, type: 'colle' });
// Google Agenda : rappel un jour avant, dans les deux versions. `chapitres` : leurs noms, pour la description.
export const voulusTutorat = (l: Creneau[], stable: boolean, noms: (c: Creneau) => string): Voulu[] => l.map((c) => ({
  objet: objetTutorat(c.id), type: c.genre, jour: c.jour, heures: { debut: c.debut, fin: c.debut + c.duree }, titre: titreTutorat(c), couleur: COULEURS[c.m], ...(c.genre === 'colle' ? { description: noms(c) } : {}), ...(stable ? { perso: true as const } : { rappel: true as const }),
}));
