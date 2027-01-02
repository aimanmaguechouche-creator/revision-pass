// Le pense-bête (étape 15) : mes notes. Calculs purs. Une ligne `postit:<id>` des réglages par note ; rien de calculé n'y est écrit.
export const PREFIXE_POSTIT = 'postit:';
export const LONGUEUR_NOTE = 140, NB_COULEURS = 4;
// `jour` : jour de révision, facultatif. `rang` : mon ordre, le plus petit en premier.
export interface Note { id: string; texte: string; jour: number | null; cree: number; couleur: number; rang: number }
export const idPostit = (id: string): string => PREFIXE_POSTIT + id;
export const texteValable = (t: string): boolean => t.trim().length > 0 && t.trim().length <= LONGUEUR_NOTE;
// Une ligne illisible est ignorée, jamais effacée.
export function lireNote(ligne: { id?: unknown; valeur?: unknown }): Note | null {
  const id = String(ligne.id), v = (ligne.valeur ?? {}) as Partial<Note>;
  if (!id.startsWith(PREFIXE_POSTIT) || typeof v.texte !== 'string' || !texteValable(v.texte)) return null;
  if (!(v.jour === null || Number.isInteger(v.jour)) || !Number.isFinite(v.cree) || !Number.isFinite(v.rang) || !(Number.isInteger(v.couleur) && v.couleur! >= 0 && v.couleur! < NB_COULEURS)) return null;
  return { id: id.slice(PREFIXE_POSTIT.length), texte: v.texte, jour: v.jour!, cree: v.cree!, couleur: v.couleur!, rang: v.rang! };
}
export const valeurDeNote = ({ id: _, ...v }: Note): Omit<Note, 'id'> => v;
export const ordreNotes = (a: Note, b: Note): number => a.rang - b.rang || b.cree - a.cree || a.id.localeCompare(b.id);
// Une note nouvelle ou remise arrive en premier.
export const rangEnTete = (notes: readonly Note[]): number => (notes.length ? Math.min(...notes.map((n) => n.rang)) - 1 : 0);
// À tour de rôle : la couleur qui suit celle de la dernière note créée, faites comprises.
export function couleurSuivante(notes: readonly Note[]): number {
  const derniere = notes.reduce<Note | null>((d, n) => (!d || n.cree > d.cree ? n : d), null);
  return derniere ? (derniere.couleur + 1) % NB_COULEURS : 0;
}
// La date du jour ou passée : la note reste à sa place, sa date en gras.
export const dateEnGras = (n: Note, aujourdhui: number): boolean => n.jour !== null && n.jour <= aujourdhui;
