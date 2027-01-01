// Ce que le plan entier doit toujours respecter (décision du 31/12/2026, cahier 10.5) : aucun J sans heure, rien au-delà de l'heure de fin plus 15 min, aucun doublon.
import { expect } from 'vitest';
import { departJ, DERNIER_TOUR } from '../../src/domain/methodeJ';
import { MARGE_FIN, type Place } from '../../src/domain/placement';
import { matiere } from '../../src/domain/matieres';
import { jourPlagesLe, plagesDuJour, type Journee, type ReglagesPlages } from '../../src/domain/plages';
import type { Tableau } from '../../src/services/tableau';

interface Horaire { debut: number; fin: number }
// `sansJour` : combien de J peuvent n'avoir plus aucune place avant le 19 avril (fin de semestre trop pleine).
export function verifierEnsemble(tableau: Tableau, de: (jour: number) => Horaire[], sansJour = 0): number {
  const auj = tableau.aujourdhui(), { liste, demain, aVenir } = tableau.ensemble(), vus = new Map<string, number>();
  let restes = 0;
  const jour = (d: number, places: Place[], ids: string[]): void => {
    const plages = de(d), fin = plages.at(-1)?.fin ?? 0, l = [...places].sort((a, b) => a.debut - b.debut);
    expect(places.filter((p) => p.genre === 'j').map((p) => p.id).sort(), `jour ${d}`).toEqual([...ids].sort());
    for (const [i, p] of l.entries()) {
      if (i) expect(p.debut, `jour ${d}, ${p.id}`).toBeGreaterThanOrEqual(l[i - 1]!.fin);
      if (p.tard) continue; // « Placer ce soir », touché par moi
      expect(p.debut, `jour ${d}, ${p.id}`).toBeLessThan(fin);
      expect(p.fin, `jour ${d}, ${p.id}`).toBeLessThanOrEqual(p.genre === 'j' ? fin + MARGE_FIN : fin);
      expect(plages.some((x) => p.debut >= x.debut && (p.fin <= x.fin || (x.fin === fin && p.fin <= fin + MARGE_FIN))), `jour ${d}, ${p.id} : ${p.debut}-${p.fin}`).toBe(true);
    }
    for (const id of ids) { expect(vus.has(id), `${id} : jours ${vus.get(id)} et ${d}`).toBe(false); vus.set(id, d); }
  };
  jour(auj, liste.places, [...liste.aujourdhui, ...liste.prevus].map((e) => e.id));
  jour(auj + 1, demain.places, [...demain.aujourdhui, ...demain.prevus].map((e) => e.id));
  const partis = [...liste.sansPlace, ...liste.prevusSansPlace, ...demain.sansPlace, ...demain.prevusSansPlace];
  for (let d = auj + 2; d < DERNIER_TOUR; d++) {
    const x = aVenir(d);
    jour(d, [...x.places.map((p) => ({ id: p.prevue.id, genre: 'j' as const, debut: p.debut, fin: p.fin })), ...x.autres], x.places.map((p) => p.prevue.id));
    partis.push(...x.partis);
  }
  // Ce qui n'a pas de place à son jour en a une un autre jour, ou se regroupe avec le J suivant du même cours.
  for (const e of partis) {
    const y = liste.ailleurs.get(e.id);
    if (!y) { restes++; continue; }
    if ('avec' in y) expect(liste.ailleurs.has(y.avec) || partis.some((z) => z.id === y.avec), `${e.id} avec ${y.avec}`).toBe(true);
    else if (vus.has(e.id)) expect(vus.get(e.id), e.id).toBe(y.jour);
  }
  expect(restes, 'sans aucun jour').toBeLessThanOrEqual(sansJour);
  return restes;
}

// Mes plages de chaque jour, dans un site de test : fin des cours du matin et soir d'anatomie compris.
interface SiteVu { e: { plages: ReglagesPlages; journees: Map<number, Journee> }; tableau: Tableau }
export const plagesDuSite = ({ e, tableau }: SiteVu) => (d: number): Horaire[] => {
  const { plages, soir } = plagesDuJour(jourPlagesLe(e.plages.periodes, d), e.journees.get(d)?.matin, tableau.toutes().some((l) => departJ(l) === d && matiere(l.m)!.anatomie && !tableau.sansFiche(l)));
  return [...plages, ...(soir ? [soir] : [])];
};
