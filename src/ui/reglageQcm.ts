// Réglages > Fonctions par onglet > QCM (étape 7).
import { etatFlashcards, reglerPlacement } from '../services/flashcards';
import { caseCommande, interrupteur } from './briques';
import { enregistrement } from './enregistre';
import { bloc, type Bloc } from './reglagesRevision';

export const blocPlacement = (): Bloc => bloc('placer-questions', () => etatFlashcards().placerQuestions, () => [caseCommande({ nom: 'Placer les questions dans le cours', sous: 'Gemini cherche leur page', icone: 'SquareCheck', couleur: '#8fdcff', reglage: 'placer-questions' },
  interrupteur('Placer les questions dans le cours', etatFlashcards().placerQuestions, (v) => enregistrement(reglerPlacement(v)), { 'data-placer-questions': '' }))]);
