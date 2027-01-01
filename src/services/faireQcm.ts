// Le lien entre les questions lues (services/annales.ts), mes réponses (services/reponses.ts), mes fiches et le tableau de suivi (étape 7). Rien n'est écrit ici.
import type { Chapitre } from '../domain/chapitres';
import { anneeVue } from '../domain/cours';
import type { FichierLu, Question } from '../domain/questions';
import { idQcmDuJ } from '../domain/reponses';
import { ancreCours } from '../domain/routes';
import { CONSIGNE_PLACES, demandePlaces, placeMoi, placesDepuisGemini, SCHEMA_PLACES, type Rangs } from '../domain/placeCours';
import type { PageSuite } from '../domain/pagesLigne';
import { ChoixQcm } from './choixQcm';
import { chapitreMontre, chapitres, etatCours, gemini } from './cours';
import { base } from './donnees';
import { brancherQcm, etatFlashcards, pageLisible, tableau, textesDesPages, versionDesCartes } from './flashcards';
import { consigner } from './journal';
import { Placeur } from './placeur';
import { annales, placementQcm, reponses } from './qcm';

export const choix: ChoixQcm = new ChoixQcm({
  tableau: () => tableau, reponses: () => reponses, version: () => annales.version, questions: () => annales.toutes(), documents: () => annales.chapitres(),
  chapitres, montre: chapitreMontre, fichiers: () => etatCours().fichiersSuivis, placer: () => etatFlashcards().placerQuestions,
});
// Gemini cherche la page de chaque question (partie C) ; la lecture des PDF passe d'abord : c'est elle qui l'appelle.
export const placeur: Placeur = new Placeur({
  actif: () => etatFlashcards().placerQuestions && annales.charge && !base.lectureSeule,
  cles: () => [annales.version, chapitres(), tableau.version, versionDesCartes()],
  questions: () => annales.toutes(), fiche: (q) => choix.ficheDeQuestion(q), partie: choix.partie, suite: (c) => tableau.vueChapitre(c).suite, fichiers: () => etatCours().fichiersSuivis,
  lisible: pageLisible, textes: textesDesPages,
  demander: async (titre, pages, questions) => (await gemini.generer({
    tache: 'rattachement', priorite: 4, consigne: CONSIGNE_PLACES, schema: SCHEMA_PLACES, extraction: true, contexte: `place de ${questions.length} questions`,
    parties: [{ text: demandePlaces(titre, pages, questions) }], verifier: (j) => placesDepuisGemini(j, pages, questions.length),
  })).resultat,
  // Les chapitres du tableau de suivi, celui du prochain J d'abord.
  voulus: () => {
    const r = new Map<string, number>();
    for (const l of tableau.toutes()) { const c = tableau.chapitreDe(l); if (!c) continue; const x = tableau.etatDe(l), quand = x.seance?.date ?? x.suivant?.date ?? 1e6; r.set(c.cle, Math.min(quand, r.get(c.cle) ?? Infinity)); }
    return [...r].sort((a, b) => a[1] - b[1]).map(([cle]) => cle);
  },
  ...placementQcm, journal: consigner,
});
annales.placement = placeur;
export const toutPlacer = (): void => { placeur.toutPlacer(); void annales.travailler(); };
// Ma correction : à partir de la question telle qu'elle est au moment d'écrire (deux appuis de suite comptent pour deux).
export function corrigerPlace(id: string, changer: (r: Rangs, suite: readonly PageSuite[]) => Rangs): Promise<void> {
  return annales.placer(id, (q) => {
    const c = choix.ficheDeQuestion(q), suite = c ? tableau.vueChapitre(c).suite : [];
    if (!c || !suite.length) return q;
    const p = choix.partie(q, c), debut = p && p !== 'absente' ? p.ou[0]! : 0, max = suite.length - 1, r = changer(choix.trouvee(q, c) ?? { page: debut, fin: debut }, suite);
    const page = Math.max(0, Math.min(max, r.page));
    return { ...q, pl: placeMoi(suite, { page, fin: Math.max(page, Math.min(max, r.fin)) }) };
  });
}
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
