import { describe, expect, it } from 'vitest';
import { chercherReglages, RUBRIQUES } from '../src/domain/reglages';

describe('rubriques et recherche des réglages', () => {
  it('a les 12 rubriques de la section 13, dans l\'ordre', () => {
    expect(RUBRIQUES.map((r) => r.titre)).toEqual([
      'Fonctions par onglet', 'Planning et horaires', 'Matières', 'Mes cours et le Drive', 'Flashcards', 'QCM et examens',
      'Apparence et animations', 'Audio et voix', 'Tutorat', 'Compte et Gemini', 'Sauvegardes et données', 'Diagnostic et aide',
    ]);
  });
  it('trouve un réglage par un mot de son nom ou de son explication, sans tenir compte des accents ni des majuscules', () => {
    expect(chercherReglages('PROBLEME').some((r) => r.reglage?.id === 'signaler')).toBe(true);
    expect(chercherReglages('journal').some((r) => r.reglage?.id === 'journal')).toBe(true);
    expect(chercherReglages('mise a jour').some((r) => r.reglage?.id === 'version')).toBe(true);
  });
  it('trouve une rubrique par son titre', () => {
    expect(chercherReglages('flashcards')).toContainEqual({ rubrique: 'flashcards', reglage: null });
  });
  it('ne renvoie rien pour une recherche vide ou sans résultat', () => {
    expect(chercherReglages('')).toEqual([]);
    expect(chercherReglages('   ')).toEqual([]);
    expect(chercherReglages('zzzzqqq')).toEqual([]);
  });
});
