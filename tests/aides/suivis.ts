// Fiches rangées fictives : l'année, le numéro, le titre et le contenu de chaque page au choix (deux pages de la même graine ont le même texte).
import type { FichierSuivi } from '../../src/domain/chapitres';
import { identifier, indicesDuNom, lireCouverture } from '../../src/domain/fiches';
import { EDITIONS, type Annee, type IdMatiere } from '../../src/domain/matieres';
import { analyserPages } from '../../src/domain/pages';
import { couverture, tapee } from './fiches';

export interface OptionsFiche { matiere?: IdMatiere; partie?: string; pages?: string[]; ajoute?: number }
export function fiche(id: string, annee: Annee, numero: number, titre: string, o: OptionsFiche = {}): FichierSuivi {
  const brutes = [couverture({ numero, titre, edition: EDITIONS[annee], partie: o.partie }), ...(o.pages ?? [1, 2, 3].map((i) => `${id}n${i}`)).map((g, i) => tapee(i + 1, g))];
  const { identification } = identifier(indicesDuNom(`FC actu ${numero}.pdf`), lireCouverture(brutes[0]!.lignes), annee);
  return { id, drive: id, canCopy: true, nom: `FC actu ${numero}.pdf`, chemin: 'Cours', racine: 'R', md5: `md5-${id}`, modifie: '2026-12-01T00:00:00Z', taille: 1, genre: 'fiche', matiere: o.matiere ?? 'biostat', annee,
    statut: 'range', raison: null, identification, confirme: false, lecture: 'texte', modele: null, pages: analyserPages(brutes), couverture: true, disparu: null, archive: null, anciennes: [], ajoute: o.ajoute ?? 0 };
}
// Graines de pages : `suite('x', 1, 4)` = x1 … x4.
export const suite = (g: string, debut: number, fin: number): string[] => Array.from({ length: fin - debut + 1 }, (_, i) => `${g}${debut + i}`);
