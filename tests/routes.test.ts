import { describe, expect, it } from 'vitest';
import { analyserAncre, ancreDe, ONGLETS } from '../src/domain/routes';
import { IDS_RUBRIQUES } from '../src/domain/reglages';

describe('navigation par ancre', () => {
  it('a 8 onglets, dans l\'ordre du cahier', () => {
    expect(ONGLETS.map((o) => o.titre)).toEqual(['Accueil', 'Planning', 'Agenda', 'Cours', 'Flashcards', 'QCM', 'Carnet', 'Moyennes']);
  });
  it('ouvre chaque onglet', () => {
    for (const o of ONGLETS) expect(analyserAncre(`#/${o.id}`, IDS_RUBRIQUES)).toEqual({ page: o.id });
  });
  it('retombe sur l\'accueil si l\'ancre est vide ou inconnue', () => {
    for (const a of ['', '#', '#/', '#/nimportequoi', '#/%E0%A4%A']) expect(analyserAncre(a, IDS_RUBRIQUES)).toEqual({ page: 'accueil' });
  });
  it('ouvre les réglages, une rubrique, et le groupe d\'un onglet', () => {
    expect(analyserAncre('#/reglages', IDS_RUBRIQUES)).toEqual({ page: 'reglages', rubrique: null, onglet: null });
    expect(analyserAncre('#/reglages/diagnostic', IDS_RUBRIQUES)).toEqual({ page: 'reglages', rubrique: 'diagnostic', onglet: null });
    expect(analyserAncre('#/reglages/fonctions/qcm', IDS_RUBRIQUES)).toEqual({ page: 'reglages', rubrique: 'fonctions', onglet: 'qcm' });
  });
  it('ignore une rubrique ou un onglet inconnu dans les réglages', () => {
    expect(analyserAncre('#/reglages/zzz', IDS_RUBRIQUES)).toEqual({ page: 'reglages', rubrique: null, onglet: null });
    expect(analyserAncre('#/reglages/fonctions/zzz', IDS_RUBRIQUES)).toEqual({ page: 'reglages', rubrique: 'fonctions', onglet: null });
    expect(analyserAncre('#/reglages/diagnostic/qcm', IDS_RUBRIQUES)).toEqual({ page: 'reglages', rubrique: 'diagnostic', onglet: null });
  });
  it('reconstruit l\'ancre d\'une route', () => {
    for (const a of ['#/cours', '#/reglages', '#/reglages/diagnostic', '#/reglages/fonctions/carnet']) {
      expect(ancreDe(analyserAncre(a, IDS_RUBRIQUES))).toBe(a);
    }
  });
  it('séances lancées depuis « Ma journée » : leur adresse ramène au Planning', () => {
    expect(analyserAncre('#/planning/eclair', IDS_RUBRIQUES)).toEqual({ page: 'planning', seance: { g: 'eclair', planning: true } });
    expect(analyserAncre('#/planning/cartes/bca', IDS_RUBRIQUES)).toEqual({ page: 'planning', seance: { g: 'matiere', m: 'bca', planning: true } });
    expect(analyserAncre('#/planning/cartes/zzz', IDS_RUBRIQUES)).toEqual({ page: 'planning' });
    for (const a of ['#/planning/eclair', '#/planning/cartes/bca', '#/flashcards/eclair', '#/flashcards/bca/seance']) expect(ancreDe(analyserAncre(a, IDS_RUBRIQUES))).toBe(a);
  });
  it('flashcards : séance (avec l\'endroit d\'où elle est lancée), liste d\'un chapitre, choix du chapitre à gérer', () => {
    for (const a of ['#/flashcards/bca/3', '#/flashcards/gerer', '#/flashcards/eclair', '#/flashcards/bca/seance', '#/flashcards/bca/3/seance', '#/flashcards/bca/3/seance/2', '#/flashcards/bca/3/seance/onglet', '#/flashcards/bca/3/seance/2/onglet']) expect(ancreDe(analyserAncre(a, IDS_RUBRIQUES))).toBe(a);
    expect(analyserAncre('#/flashcards/bca/3/seance/onglet', IDS_RUBRIQUES)).toEqual({ page: 'flashcards', seance: { g: 'chapitre', m: 'bca', c: 3, p: null, onglet: true } });
    expect(analyserAncre('#/flashcards/bca/3/seance/2', IDS_RUBRIQUES)).toEqual({ page: 'flashcards', seance: { g: 'chapitre', m: 'bca', c: 3, p: 2 } });
    expect(analyserAncre('#/flashcards/gerer', IDS_RUBRIQUES)).toEqual({ page: 'flashcards', gerer: true });
  });
});
