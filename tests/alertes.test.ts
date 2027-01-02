// Étape 15, les alertes du pense-bête (domain/alertes.ts) : titre et détail, ordre, regroupement, disparition. Noms inventés.
import { describe, expect, it } from 'vitest';
import { alertes, HEURE_COMMENCE, surAccueil, type Alerte, type SourcesAlertes } from '../src/domain/alertes';

const AUJ = 20_800;
const rien: SourcesAlertes = { auj: AUJ, minute: 10 * 60, repos: false, sauvegarde: { bloquee: null, question: null, liste: [] }, colles: [], demain: 0, niveaux: [], aCompleter: [], sansPlace: 0, commences: [] };
const cours = (cle: string, question: string, titre: string, jour = AUJ) => ({ cle, question, titre, jour });
const tout: SourcesAlertes = {
  ...rien, minute: HEURE_COMMENCE, sauvegarde: { bloquee: 'Sauvegarde bloquée', question: null, liste: [] }, colles: [{ m: 'biophysique', debut: 17 * 60 }],
  niveaux: [{ nom: 'J7 Cours inventé', jour: AUJ - 1 }], aCompleter: [cours('c1', 'Jusqu\'à quelle page ?', 'Titre inventé')], sansPlace: 1, commences: ['J3 Autre cours'],
};
const vu = (l: Alerte[]): string[] => l.map((a) => `${a.titre} | ${a.detail}`);

describe('alertes', () => {
  it('aucune cause : aucune alerte', () => { expect(alertes(rien)).toEqual([]); });
  it('toutes les causes : titre et détail, dans l\'ordre demandé, rouge pour la seule sauvegarde bloquée', () => {
    const l = alertes(tout);
    expect(l.map((a) => a.genre)).toEqual(['sauvegarde', 'colle', 'ressenti', 'completer', 'sans-place', 'commence']);
    expect(l.map((a) => a.rouge)).toEqual([true, false, false, false, false, false]);
    expect(vu(l)).toEqual(['Sauvegarde bloquée | Sauvegarde bloquée', 'Colle de Biophysique demain | 17 h', 'Ton niveau manque | J7 Cours inventé, fait hier',
      'Jusqu\'à quelle page ? | Titre inventé, aujourd\'hui', '1 J à reprendre | Aucune place avant le 19 avril', 'J commencé, pas fini | J3 Autre cours']);
    expect([surAccueil(l).montrees.length, surAccueil(l).autres]).toEqual([3, 3]);
  });
  it('chaque alerte disparaît seule quand sa cause disparaît', () => {
    for (const [genre, sans] of [['sauvegarde', { sauvegarde: rien.sauvegarde }], ['colle', { colles: [] }], ['ressenti', { niveaux: [] }], ['completer', { aCompleter: [] }], ['sans-place', { sansPlace: 0 }], ['commence', { commences: [] }]] as const)
      expect(alertes({ ...tout, ...sans }).map((a) => a.genre), genre).toEqual(alertes(tout).map((a) => a.genre).filter((g) => g !== genre));
  });
  it('plusieurs du même type : une seule ligne avec le nombre', () => {
    const l = alertes({ ...tout, colles: [{ m: 'bca', debut: 18 * 60 }, { m: 'biostat', debut: 13 * 60 + 15 }], niveaux: [{ nom: 'a', jour: AUJ }, { nom: 'b', jour: AUJ }, { nom: 'c', jour: AUJ }], aCompleter: [cours('1', 'Quel chapitre ?', 'x'), cours('2', 'Quelle matière ?', 'y')], sansPlace: 3, commences: ['a', 'b'], sauvegarde: { bloquee: null, question: null, liste: [{ id: 'retard', texte: 'Retard.' }, { id: 'doublons', texte: 'Doublons.' }] } });
    expect(l.map((a) => a.titre)).toEqual(['Sauvegarde : 2 alertes', '2 colles demain', 'Ton niveau manque sur 3 J', '2 cours à compléter', '3 J à reprendre', '2 J commencés, pas finis']);
    expect(l[1]!.detail).toBe('Biostatistique à 13 h 15, Biologie cellulaire à 18 h');
    expect(l[3]!.detail).toBe('x, y');
    expect(l[0]!.rouge).toBe(false);
  });
  it('sauvegarde : le blocage n\'est pas compté deux fois ; une question en attente se voit, sans rouge', () => {
    expect(alertes({ ...rien, sauvegarde: { bloquee: 'Sauvegarde bloquée', question: null, liste: [{ id: 'blocage-garde-fou', texte: 'Envoi bloqué.' }] } })).toEqual([{ genre: 'sauvegarde', nombre: 1, titre: 'Sauvegarde bloquée', detail: 'Envoi bloqué.', rouge: true }]);
    expect(alertes({ ...rien, sauvegarde: { bloquee: null, question: 'Une question sur tes données', liste: [] } })).toEqual([{ genre: 'sauvegarde', nombre: 1, titre: 'La sauvegarde attend ta réponse', detail: 'Une question sur tes données', rouge: false }]);
  });
  it('J commencé : seulement à partir de 20 h 30, et après minuit', () => {
    const l = (minute: number) => alertes({ ...rien, minute, commences: ['J1 x'] }).length;
    expect([l(HEURE_COMMENCE - 1), l(HEURE_COMMENCE), l(25 * 60), l(4 * 60)]).toEqual([0, 1, 1, 0]);
  });
  it('cours de demain : à partir de 18 h, juste après la colle, jamais un jour de repos ni sans CM', () => {
    const s = { ...tout, demain: 3 };
    expect(alertes({ ...s, minute: 18 * 60 - 1 }).some((a) => a.genre === 'demain')).toBe(false);
    const l = alertes({ ...s, minute: 18 * 60 });
    expect(l.map((a) => a.genre).slice(0, 3)).toEqual(['sauvegarde', 'colle', 'demain']);
    expect(vu(l)[2]).toBe('Cours de demain | 3 CM');
    expect(alertes({ ...rien, demain: 2, minute: 26 * 60 }).map((a) => a.genre)).toEqual(['demain']); // après minuit, c'est encore le même soir
    expect(alertes({ ...s, repos: true }).some((a) => a.genre === 'demain')).toBe(false);
    expect(alertes({ ...rien, minute: 19 * 60 })).toEqual([]);
  });
  it('jour de repos : seulement la sauvegarde et la colle', () => { expect(alertes({ ...tout, repos: true }).map((a) => a.genre)).toEqual(['sauvegarde', 'colle']); });
  it('cours à compléter : le même cours n\'est compté qu\'une fois, avec sa première question', () => {
    const l = alertes({ ...rien, aCompleter: [cours('c1', 'Quel chapitre ?', 'x'), cours('c1', 'Jusqu\'à quelle page ?', 'x')] });
    expect(vu(l)).toEqual(['Quel chapitre ? | x, aujourd\'hui']);
  });
});
