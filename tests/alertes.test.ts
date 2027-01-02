// Étape 15, les alertes du pense-bête (domain/alertes.ts) : ordre, regroupement, disparition. Noms inventés.
import { describe, expect, it } from 'vitest';
import { alertes, HEURE_COMMENCE, nombreACompleter, surAccueil, type SourcesAlertes } from '../src/domain/alertes';

const rien: SourcesAlertes = { minute: 10 * 60, repos: false, sauvegarde: { bloquee: null, question: null, liste: [] }, colles: [], niveaux: [], aCompleter: 0, sansPlace: 0, commences: [] };
const tout: SourcesAlertes = {
  minute: HEURE_COMMENCE, repos: false, sauvegarde: { bloquee: 'Sauvegarde bloquée', question: null, liste: [] }, colles: [{ m: 'biophysique', debut: 17 * 60 }],
  niveaux: ['J7 Cours inventé'], aCompleter: 2, sansPlace: 1, commences: ['J3 Autre cours'],
};

describe('alertes', () => {
  it('aucune cause : aucune alerte', () => { expect(alertes(rien)).toEqual([]); });
  it('toutes les causes : dans l\'ordre demandé, rouge pour la seule sauvegarde bloquée', () => {
    const l = alertes(tout);
    expect(l.map((a) => a.genre)).toEqual(['sauvegarde', 'colle', 'ressenti', 'completer', 'sans-place', 'commence']);
    expect(l.map((a) => a.rouge)).toEqual([true, false, false, false, false, false]);
    expect(l.map((a) => a.texte)).toEqual(['Sauvegarde bloquée', 'Colle de Biophysique demain, à 17 h', 'Ton niveau manque : J7 Cours inventé', '2 cours à compléter', '1 J sans place', 'J3 Autre cours : commencé, pas fini']);
    expect([surAccueil(l).montrees.length, surAccueil(l).autres]).toEqual([3, 3]);
  });
  it('chaque alerte disparaît seule quand sa cause disparaît', () => {
    for (const [genre, sans] of [['sauvegarde', { sauvegarde: rien.sauvegarde }], ['colle', { colles: [] }], ['ressenti', { niveaux: [] }], ['completer', { aCompleter: 0 }], ['sans-place', { sansPlace: 0 }], ['commence', { commences: [] }]] as const)
      expect(alertes({ ...tout, ...sans }).map((a) => a.genre), genre).toEqual(alertes(tout).map((a) => a.genre).filter((g) => g !== genre));
  });
  it('plusieurs du même type : une seule ligne avec le nombre', () => {
    const l = alertes({ ...tout, colles: [{ m: 'bca', debut: 18 * 60 }, { m: 'biostat', debut: 13 * 60 + 15 }], niveaux: ['a', 'b', 'c'], sansPlace: 3, commences: ['a', 'b'], sauvegarde: { bloquee: null, question: null, liste: [{ id: 'retard', texte: 'x' }, { id: 'doublons', texte: 'y' }] } });
    expect(l.map((a) => a.texte)).toEqual(['Sauvegarde : 2 alertes', '2 colles demain, dès 13 h 15', 'Ton niveau manque sur 3 J', '2 cours à compléter', '3 J sans place', '2 J commencés, pas finis']);
    expect(l[0]!.rouge).toBe(false);
  });
  it('sauvegarde : le blocage n\'est pas compté deux fois ; une question en attente se voit, sans rouge', () => {
    expect(alertes({ ...rien, sauvegarde: { bloquee: 'Sauvegarde bloquée', question: null, liste: [{ id: 'blocage-garde-fou', texte: 'Envoi bloqué.' }] } })).toEqual([{ genre: 'sauvegarde', nombre: 1, texte: 'Envoi bloqué.', rouge: true }]);
    expect(alertes({ ...rien, sauvegarde: { bloquee: null, question: 'Une question t\'attend', liste: [] } })).toEqual([{ genre: 'sauvegarde', nombre: 1, texte: 'Une question t\'attend', rouge: false }]);
  });
  it('J commencé : seulement à partir de 20 h 30, et après minuit', () => {
    const l = (minute: number) => alertes({ ...rien, minute, commences: ['J1 x'] }).length;
    expect([l(HEURE_COMMENCE - 1), l(HEURE_COMMENCE), l(25 * 60), l(4 * 60)]).toEqual([0, 1, 1, 0]);
  });
  it('jour de repos : seulement la sauvegarde et la colle', () => { expect(alertes({ ...tout, repos: true }).map((a) => a.genre)).toEqual(['sauvegarde', 'colle']); });
  it('cours à compléter : le même cours n\'est compté qu\'une fois', () => {
    const coursDe = (l: string): string | undefined => (l.startsWith('edt-c1-x') ? 'c1' : undefined);
    expect(nombreACompleter(['edt-c1-xauto', 'edt-c1-xauto', 'l2'], ['c1', 'c3'], coursDe)).toBe(3);
    expect(nombreACompleter([], [], coursDe)).toBe(0);
  });
});
