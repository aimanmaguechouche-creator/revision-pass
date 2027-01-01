// Le lien entre les questions lues (services/annales.ts), mes réponses (services/reponses.ts), mes fiches et le tableau de suivi (étape 7). Rien n'est écrit ici.
import type { Chapitre } from '../domain/chapitres';
import { anneeVue } from '../domain/cours';
import type { FichierLu, Question } from '../domain/questions';
import { idQcmDuJ } from '../domain/reponses';
import { ancreCours } from '../domain/routes';
import { ChoixQcm } from './choixQcm';
import { chapitreMontre, chapitres, etatCours } from './cours';
import { brancherQcm, tableau } from './flashcards';
import { annales, reponses } from './qcm';

export const choix: ChoixQcm = new ChoixQcm({
  tableau: () => tableau, reponses: () => reponses, version: () => annales.version, questions: () => annales.toutes(), documents: () => annales.chapitres(),
  chapitres, montre: chapitreMontre, fichiers: () => etatCours().fichiersSuivis,
});
brancherQcm({
  choix: () => (annales.charge && reponses.charge ? choix : null),
  activite: (id) => { const s = reponses.seance(idQcmDuJ(id)); return s && s.fin === null ? s : null; },
});
export const { documentDe, ficheNumero, ficheDuDocument } = choix;
export const ficheDeQuestion = (q: Question): Chapitre | undefined => choix.ficheDeQuestion(q);
export const placeDeQuestion = choix.place;
export const possible = (q: Question): boolean | null => choix.possible(q);
// « Lire le cours » : la page de la notion, sinon la première page de sa partie, sinon la première du chapitre. `null` : pas de fiche.
export function lireLeCours(q: Question): string | null {
  const c = ficheDeQuestion(q);
  if (!c) return null;
  const { suite } = tableau.vueChapitre(c), p = placeDeQuestion(q, c), x = suite[p && p !== 'absente' ? p.page ?? p.ou[0]! : 0];
  return ancreCours({ vue: 'lecteur', matiere: c.matiere, chapitre: c.numero, fichier: x?.fichier ?? c.document.fichier, page: x?.page ?? 1, ...anneeVue(c) });
}
export const fichierLu = (id: string | null): FichierLu | undefined => annales.chapitres().flatMap((c) => [c, ...(c.avant ?? [])]).flatMap((p) => [p.sujet, ...(p.corrige ? [p.corrige] : [])]).find((f) => f.f === id);
