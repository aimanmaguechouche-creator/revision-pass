// Une question inventée, complète, pour les tests de l'étape 7.
import type { Question } from '../../src/domain/questions';
export const question = (x: Partial<Question> = {}): Question => ({
  id: 'bca:2025:1', k: 'q', m: 'bca', a: 2025, v: null, n: 1, bandeau: '2025', annulee: false, type: 'multiple', enonce: 'Question inventée ?', commun: null,
  items: [...'ABCDE'].map((l) => ({ l, t: `proposition ${l}` })), rep: 'AC', grille: null, detail: null, image: false, zones: [], zonesCommun: [], figures: [], zonesCorrige: [],
  ch: 'chapitre:bca:invente', sujet: 'f', corrige: null, ed: null, par: 'texte', avis: [], ...x });
