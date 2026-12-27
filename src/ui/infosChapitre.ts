// Ce qu'un chapitre montre dans les grands écrans (page d'une matière, onglet Flashcards) : depuis quand je l'ai vu, son score, ses cartes du jour,
// ses prochains J. Tout est lu dans le tableau de suivi et la révision, rien n'est écrit.
import type { Chapitre } from '../domain/chapitres';
import { texteDuree } from '../domain/tableau';
import { dateLisible } from '../domain/revision';
import type { Fraicheur } from '../domain/faireJ';
import { revision, tableau } from '../services/flashcards';

export interface InfosChapitre { fraicheur: Fraicheur | null; vu: boolean; score: number | null; dues: number; nouvelles: number; aFaire: { r: number; date: number } | null; prochain: { r: number; date: number } | null }
export function infosChapitre(c: Chapitre): InfosChapitre {
  const lignes = tableau.lignesDuChapitre(c), auj = tableau.aujourdhui();
  const vues = lignes.map((l) => tableau.vue(l));
  // Plusieurs lignes pour un chapitre : celle vue il y a le plus longtemps (jamais vue : la plus ancienne de toutes).
  const f = vues.length && vues.every((v) => v.fraicheur) ? vues.map((v) => v.fraicheur!).sort((a, b) => b.n - a.n)[0]! : null;
  const faire = vues.flatMap((v) => (v.etat.seance ? [v.etat.seance] : [])).sort((a, b) => a.date - b.date)[0];
  const venir = vues.flatMap((v) => v.etat.cases.filter((x) => x.date >= auj && (x.etat === 'a-venir' || x.etat === 'attend-j0' || x.etat === 'a-faire' || x.etat === 'rate')).map((x) => ({ r: x.r as number, date: x.date }))).sort((a, b) => a.date - b.date);
  return {
    fraicheur: f, vu: f !== null, score: tableau.scoreDuChapitre(c)?.score ?? null, dues: revision.duesChapitre(c.matiere, c.numero), nouvelles: revision.nouvellesChapitre(c.matiere, c.numero),
    aFaire: faire ? { r: faire.r, date: faire.date } : null, prochain: venir[0] ?? null,
  };
}
export const texteVu = (f: Fraicheur | null): string => (!f ? 'Jamais vu' : f.n === 0 ? 'Vu aujourd\'hui' : `Vu il y a ${f.n} jour${f.n > 1 ? 's' : ''}`);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
// « J3, 9 cartes » : seulement ce qui existe.
export function texteAFaire(i: InfosChapitre): string {
  return [i.aFaire ? `J${i.aFaire.r}` : null, i.dues ? pluriel(i.dues, 'carte') : null].filter(Boolean).join(', ');
}
export const dateCourteJ = (jour: number): string => dateLisible(jour, { day: '2-digit', month: '2-digit' });
// Étiquette de la page d'un chapitre : « J3 aujourd'hui puis J7 le 20/03 », « J7 le 20/03 puis J14 le 27/03 », « J3 à faire ». Mêmes dates que le tableau de suivi.
export function etiquetteJ(c: Chapitre): { fort: string; suite: string | null } | null {
  const auj = tableau.aujourdhui();
  const toutes = tableau.lignesDuChapitre(c).map((l) => tableau.vue(l).etat);
  const aFaire = toutes.flatMap((e) => (e.seance ? [e.seance] : [])).sort((a, b) => a.date - b.date)[0];
  const venir = toutes.flatMap((e) => e.cases.filter((x) => x.date > auj && (x.etat === 'a-venir' || x.etat === 'attend-j0' || x.etat === 'a-faire')).map((x) => ({ r: x.r, date: x.date }))).filter((x) => !aFaire || x.r > aFaire.r)
    .sort((a, b) => a.date - b.date);
  const un = (x: { r: number; date: number }): string => `J${x.r} le ${dateCourteJ(x.date)}`;
  if (aFaire) return aFaire.date < auj ? { fort: `J${aFaire.r} à faire`, suite: null } : { fort: `J${aFaire.r} aujourd'hui`, suite: venir[0] ? `puis ${un(venir[0])}` : null };
  if (!venir.length) return null;
  return { fort: un(venir[0]!), suite: venir[1] ? `puis ${un(venir[1])}` : null };
}
export { texteDuree };
