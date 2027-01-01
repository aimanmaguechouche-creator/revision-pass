// Le lien entre les questions lues (services/annales.ts), mes réponses (services/reponses.ts), mes fiches et le tableau de suivi (étape 7). Rien n'est écrit ici.
import { seRange } from '../domain/chapitreQuestion';
import type { Chapitre } from '../domain/chapitres';
import { anneeVue } from '../domain/cours';
import { lienFiche, type ChapitreAnnales, type FichierLu, type Question } from '../domain/questions';
import { estFini, estPossible, placeDe, type Place } from '../domain/placeQuestion';
import { ancreCours } from '../domain/routes';
import type { IdMatiere } from '../domain/matieres';
import { chapitreMontre, chapitres, etatCours } from './cours';
import { tableau } from './flashcards';
import { annales } from './qcm';

export const documentDe = (q: Question): ChapitreAnnales | undefined => annales.chapitres().find((c) => c.id === q.ch);
// Le chapitre de mes fiches qui a ce numéro commun.
export const ficheNumero = (m: IdMatiere, n: number | null): Chapitre | undefined => (n === null ? undefined : chapitres().find((c) => c.matiere === m && (c.commun ?? c.numero) === n) ?? chapitres().find((c) => c.matiere === m && c.numero === n));
export const ficheDuDocument = (d: ChapitreAnnales): Chapitre | undefined => ficheNumero(d.m, lienFiche(d, chapitres(), (n) => chapitreMontre(d.m, n)).numero);
// Annales et QE : le chapitre du document. Séance, colle, EBC : celui de la question, ou aucun.
export function ficheDeQuestion(q: Question): Chapitre | undefined {
  if (seRange(q)) return q.chap && q.chap.n !== null ? ficheNumero(q.m, chapitreMontre(q.m, q.chap.n)) : undefined;
  const d = documentDe(q);
  return d && ficheDuDocument(d);
}
// Le nombre de parties annoncé par la fiche, s'il est connu.
export function totalDeLaFiche(c: Chapitre): number | null {
  const ids = new Set(c.parties.flatMap((p) => [p.fichier, p.document]));
  const l = etatCours().fichiersSuivis.flatMap((f) => (ids.has(f.id) && f.identification?.partie.total ? [f.identification.partie.total] : []));
  return l.length ? Math.max(...l) : null;
}
// « Où est cette question » : la seule porte, pour l'onglet comme pour les J.
export const placeDeQuestion = (q: Question, c: Chapitre): Place => placeDe(documentDe(q)?.partie, c, tableau.vueChapitre(c).suite, totalDeLaFiche(c));
// « Est-elle possible » : d'après ce que j'ai vu de son chapitre. `null` : chapitre inconnu, ou pas commencé dans mon tableau de suivi.
export function possible(q: Question): boolean | null {
  const c = ficheDeQuestion(q);
  if (!c) return null;
  const v = tableau.vuDuChapitre(c);
  return v.commencees.length ? estPossible(placeDeQuestion(q, c), v) : null;
}
export const chapitreFini = (c: Chapitre): boolean => estFini(tableau.vuDuChapitre(c));
// « Lire le cours » : la page de la notion, sinon la première page de sa partie, sinon la première du chapitre. `null` : pas de fiche.
export function lireLeCours(q: Question): string | null {
  const c = ficheDeQuestion(q);
  if (!c) return null;
  const { suite } = tableau.vueChapitre(c), p = placeDeQuestion(q, c), x = suite[p && p !== 'absente' ? p.page ?? p.ou[0]! : 0];
  return ancreCours({ vue: 'lecteur', matiere: c.matiere, chapitre: c.numero, fichier: x?.fichier ?? c.document.fichier, page: x?.page ?? 1, ...anneeVue(c) });
}
export const fichierLu = (id: string | null): FichierLu | undefined => annales.chapitres().flatMap((c) => [c, ...(c.avant ?? [])]).flatMap((p) => [p.sujet, ...(p.corrige ? [p.corrige] : [])]).find((f) => f.f === id);
