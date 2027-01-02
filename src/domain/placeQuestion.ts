// Où est une question dans la fiche, et puis-je déjà y répondre (étape 7, point 11 bis). Deux fonctions seulement : `placeDe` et `estPossible`. Tout est
// calculé, rien n'est écrit. La partie C ne complète que la première (la page trouvée par Gemini ou dite par moi : `place`).
// Un chapitre se fait souvent en plusieurs CM : après le premier, aucune question sur une notion du deuxième.
import type { Chapitre } from './chapitres';
import type { Etendue, PageSuite } from './pagesLigne';

// Des rangs dans les pages du chapitre (`suitePages`). `ou` : là où est la notion ; `besoin` : tout ce qu'il faut avoir vu.
export interface PlaceConnue { ou: number[]; besoin: number[]; page?: number } // page : la page principale, si elle est connue (partie C)
// 'absente' : sa partie n'est pas encore dans ma fiche. null : sans place connue.
export type Place = PlaceConnue | 'absente' | null;
// « 5/5 », « 5 », « 3-4 » (« Parties 3 and 4 »), comme les gardent les annales et les QE.
export function partiesDe(partie: string | null | undefined): { n: number[]; total: number | null } | null {
  if (!partie) return null;
  const m = /^(\d+)\/(\d+)$/.exec(partie);
  const n = m ? [Number(m[1])] : partie.split('-').map(Number);
  return n.length && n.every((x) => Number.isInteger(x) && x > 0) ? { n, total: m ? Number(m[2]) : null } : null;
}
export const textePartie = (partie: string | null | undefined): string => (partie ? `partie${partie.includes('-') ? 's' : ''} ${partie.replace('/', ' sur ').replace(/-(?=\d+$)/, ' et ').replace(/-/g, ', ')}` : '');
const suiteDe = (c: Pick<Chapitre, 'parties'>, suite: readonly PageSuite[], n: readonly number[]): number[] => suite.flatMap((p, i) => (n.includes(c.parties[p.morceau]?.n ?? NaN) ? [i] : []));

// `totalFiche` : le nombre de parties annoncé par ma fiche, s'il est connu. `trouvee` : les rangs de la page principale et de la dernière page nécessaire
// (partie C), déjà retrouvés dans la fiche du moment.
export function placeDe(partie: string | null | undefined, c: Pick<Chapitre, 'parties' | 'incomplete'>, suite: readonly PageSuite[], totalFiche: number | null = null, trouvee: { page: number; fin: number } | null = null): Place {
  const p = partiesDe(partie), numeros = new Set(c.parties.map((x) => x.n)), max = Math.max(0, ...numeros);
  const total = totalFiche ?? (c.incomplete === false ? max : null);
  let sa: number[] | 'absente' | null = null;
  if (p && (p.total === null || (total === null ? max <= p.total : total === p.total))) { // la fiche est coupée comme le document
    if (!p.n.every((n) => numeros.has(n))) sa = c.incomplete === false ? null : 'absente';
    else if (p.total !== null || numeros.size > 1) { const l = suiteDe(c, suite, p.n); sa = l.length ? l : null; } // fiche d'un seul morceau, sans total : rien ne dit qu'elle est coupée pareil
  }
  if (trouvee && suite[trouvee.page] && suite[trouvee.fin]) {
    const debut = Array.isArray(sa) && sa.includes(trouvee.fin) ? sa[0]! : 0, fin = Math.max(trouvee.page, trouvee.fin);
    return { ou: [trouvee.page], besoin: Array.from({ length: fin - debut + 1 }, (_, i) => debut + i).filter((r) => r <= fin), page: trouvee.page };
  }
  return Array.isArray(sa) ? { ou: sa, besoin: sa } : sa;
}

// ---- ce que j'ai déjà vu -----------------------------------------------------------------------------------------------------------------------
export const JOURS_SANS_CM = 14;
// derniers : jours des CM de ce chapitre déjà faits (CM sans page compris) ; prevu : un autre CM de ce chapitre est dans l'emploi du temps importé.
export interface Vu { rangs: ReadonlySet<number>; nb: number; incomplete: boolean | null; dernierCm: number | null; prevu: boolean; auj: number }
export const rangsVus = (l: readonly (Etendue | null)[]): Set<number> => new Set(l.flatMap((e) => (e ? Array.from({ length: e[1] - e[0] + 1 }, (_, i) => e[0] + i) : [])));
// Aucun nouveau CM depuis 14 jours, ni prévu.
export const plusDeCm = (v: Vu): boolean => !v.prevu && v.dernierCm !== null && v.auj - v.dernierCm >= JOURS_SANS_CM;
// Le chapitre est fini : sa dernière page est vue (une fiche dont je ne sais pas si elle est complète n'a pas dit son dernier mot tant qu'un CM est prévu), ou plus de CM.
export const estFini = (v: Vu): boolean => (v.nb > 0 && v.rangs.has(v.nb - 1) && v.incomplete !== true && (v.incomplete === false || !v.prevu)) || plusDeCm(v);
export function estPossible(p: Place, v: Vu): boolean {
  if (p === 'absente') return plusDeCm(v);
  return p ? p.besoin.every((r) => v.rangs.has(r)) : estFini(v);
}
