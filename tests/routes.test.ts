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
});
