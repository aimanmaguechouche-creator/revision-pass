// Dossiers suivis (27/12/2026) : « 0 fichier » seulement quand le dossier est vraiment vide.
import { describe, expect, it } from 'vitest';
import { texteDossier } from '../src/ui/dossiers';

describe('nombre de fichiers d\'un dossier suivi', () => {
  it('pas encore lu, en lecture, vide pour de bon', () => {
    expect(['jamais', 'attente-session', 'echec', 'a-jour'].map((e) => texteDossier(0, e as never, false))).toEqual(Array(4).fill('pas encore lu'));
    expect([texteDossier(0, 'lecture', false), texteDossier(0, 'lecture', true)]).toEqual(['lecture…', 'lecture…']);
    expect(['a-jour', 'attente-session', 'echec'].map((e) => texteDossier(0, e as never, true))).toEqual(Array(3).fill('0 fichier'));
  });
  it('un nombre déjà connu reste affiché, même pendant une lecture ou après un échec', () => {
    expect([texteDossier(1, 'lecture', true), texteDossier(12, 'echec', true), texteDossier(3, 'jamais', false)]).toEqual(['1 fichier', '12 fichiers', '3 fichiers']);
  });
});
