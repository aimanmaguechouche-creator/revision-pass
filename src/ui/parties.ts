// Pages d'une partie, en clair. Une partie est un PDF ; ses morceaux (« étapes » dans les données) ne portent jamais de lettre à l'écran.
import type { Chapitre, PartieChapitre } from '../domain/chapitres';

const suite = (de: number, a: number): string => (de === a ? String(de) : `${de} à ${a}`);
export const pagesPartie = (p: PartieChapitre): string => [p, ...(p.suite ?? [])].map((x) => suite(x.debut, x.fin)).join(' et ');
// « Partie 1 : p. 2 à 7, p. 8 à 14 · Partie 2 : p. 2 à 6 »
export const lignesPages = (c: Chapitre): [string, string][] => [...new Set(c.parties.map((p) => p.n))]
  .map((n) => [`Partie ${n}`, `${c.parties.filter((p) => p.n === n).map((p) => `p. ${pagesPartie(p)}${p.edition !== c.document.edition ? ` (${p.edition})` : ''}`).join(', ')}`]);
export const sommairePages = (c: Chapitre): string => lignesPages(c).map(([n, p]) => `${n} : ${p}`).join(' · ');
