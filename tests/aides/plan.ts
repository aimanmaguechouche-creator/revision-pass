// De quoi écrire une journée en une ligne : entrées de la liste du jour, sans passer par un vrai tableau. Horaires et cours inventés.
import type { Entree, Groupe, Horaire, Ligne, Rang } from '../../src/domain/methodeJ';
import type { OptionsPlan, Place, Plan } from '../../src/domain/placement';
import { texteHeure } from '../../src/domain/plages';

export const h = (a: number, b: number): Horaire => ({ debut: Math.round(a * 60), fin: Math.round(b * 60) });
const RANG: Record<Groupe, Rang> = { 1: 0, 2: 1, 3: 7, 4: 7, 5: 7, 6: 3 };
export const entree = (id: string, groupe: Groupe, duree: number, x: Partial<Entree> = {}): Entree => ({
  id, ligne: { id: `ligne-${id}`, m: 'bca', c: null, titre: id, j0: 0, pages: [], ed: null, dif: 'moyen', long: 'moyenne', attente: true, cree: 0 } as Ligne,
  renfort: groupe === 6, r: RANG[groupe], regroupes: [], date: 0, retard: 0, groupe, score: null, contenu: 'normal', duree, depart: duree, reel: false, commence: false, ouvert: null, soir: false, dispo: 0, ...x,
});
export const options = (ordre: Entree[], x: Partial<OptionsPlan> = {}): OptionsPlan => ({ minute: 0, plages: [h(14, 19)], soir: null, pris: [], limite: 180, eclair: 0, anatomie: 0, cartes: () => 0, reserve: 0, ceSoir: [], ...x, ordre });
export const texte = (p: Pick<Plan, 'places'>): string[] => p.places.map((x: Place) => `${x.id} ${texteHeure(x.debut)}-${texteHeure(x.fin)}`);
