// Étape 15, l'accueil (domain/accueil.ts) : le grand bloc et la réouverture. Cours inventés.
import { describe, expect, it } from 'vitest';
import { ABSENCE_MS, grandBloc, pageGardee, revenirALAccueil, type Travail, sensGlisser } from '../src/domain/accueil';
import { analyserAncre, ancreDe } from '../src/domain/routes';

const t = (nom: string, debut: number | null, x: Partial<Travail> = {}) => ({ nom, debut, fin: debut === null ? null : debut + 60, commence: false, ...x });
const choix = (travaux: ReturnType<typeof t>[], x: { minute?: number; repos?: boolean; vacances?: boolean; faits?: number } = {}) => {
  const g = grandBloc({ travaux, minute: 10 * 60, repos: false, vacances: false, faits: 0, ...x });
  return g.etat === 'travail' ? `${g.quand} ${g.travail.nom}` : g.etat;
};

describe('grand bloc', () => {
  const matin = t('matin', 10 * 60), midi = t('midi', 13 * 60), soir = t('soir', 18 * 60);
  it('un travail commencé d\'abord, même prévu plus tard', () => { expect(choix([matin, midi, { ...soir, commence: true }])).toBe('reprendre soir'); });
  it('sinon celui de maintenant, sinon le prochain, quel que soit l\'ordre reçu', () => {
    expect(choix([soir, midi, matin])).toBe('maintenant matin');
    expect(choix([soir, midi, matin], { minute: 11 * 60 + 30 })).toBe('prochain midi');
    expect(choix([soir, midi], { minute: 8 * 60 })).toBe('prochain midi');
  });
  it('heure passée ou sans heure : il reste à faire', () => {
    expect(choix([matin], { minute: 20 * 60 })).toBe('maintenant matin');
    expect(choix([t('sans', null)])).toBe('maintenant sans');
  });
  it('fini, rien, repos, vacances', () => {
    expect([choix([], { faits: 2 }), choix([]), choix([matin], { repos: true }), choix([matin], { vacances: true }), choix([], { repos: true, faits: 1 })]).toEqual(['fait', 'rien', 'repos', 'vacances', 'repos']);
    expect(choix([{ ...matin, commence: true }], { repos: true })).toBe('reprendre matin');
  });
});

describe('réouverture', () => {
  const T = 1_000_000;
  it('9 min 59 : la même page ; 10 min : l\'accueil', () => {
    expect([revenirALAccueil(T, T + ABSENCE_MS - 1000, false), revenirALAccueil(T, T + ABSENCE_MS, false)]).toEqual([false, true]);
  });
  it('jamais sans heure de départ, ni quand la page est à garder', () => {
    expect([revenirALAccueil(null, T, false), revenirALAccueil(T, T + 10 * ABSENCE_MS, true)]).toEqual([false, false]);
  });
  it('une séance et une fiche ouverte se gardent, pas les autres pages', () => {
    const garde = (a: string): boolean => { const r = analyserAncre(a, []); return !!(r.page !== 'reglages' && (r.seance || r.qcm?.vue === 'seance' || r.cours?.vue === 'lecteur')); };
    for (const a of ['#/planning/j/x/7', '#/planning/eclair', '#/planning/anatomie', '#/planning/cartes/bca', '#/flashcards/eclair', '#/flashcards/bca/seance', '#/flashcards/bca/3/seance', '#/flashcards/bca/3/seance/1/onglet', '#/qcm/seance/qcm-1', '#/qcm/seance/qcm-1/2', '#/cours/bca/3/lire/f1/2', '#/cours/bca/lire/f1', '#/cours/biostat/3/2025-2026/lire/f1'])
      expect([a, pageGardee(a), garde(a)]).toEqual([a, true, true]);
    for (const a of ['#/accueil', '#/planning', '#/planning/tutorat', '#/agenda', '#/cours', '#/cours/bca', '#/cours/bca/3', '#/flashcards', '#/flashcards/gerer', '#/qcm', '#/qcm/options', '#/reglages'])
      expect([a, pageGardee(a)]).toEqual([a, false]);
    expect(ancreDe(analyserAncre('#/planning/eclair', []))).toBe('#/planning/eclair');
  });
});

describe('glisser sur l\'agenda du jour', () => {
  it('seulement un geste nettement horizontal', () => {
    expect([sensGlisser(-80, 10), sensGlisser(80, -30), sensGlisser(-59, 0), sensGlisser(0, 0), sensGlisser(-80, 60), sensGlisser(10, 300)]).toEqual([1, -1, 0, 0, 0, 0]);
  });
});
