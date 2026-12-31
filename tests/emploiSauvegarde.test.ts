// Étape 13 bis : mes cours importés dans la sauvegarde. Cours inventés.
import { describe, expect, it } from 'vitest';
import { idSemaine, lireSemaine } from '../src/domain/emploi';
import { agir, jeu, Monde } from './aides/monde';

const cours = { jour: 20833, debut: 480, fin: 540, genre: 'cours', ue: 'UE inventée', sous: '', titre: 'Sujet', prof: '', id: '2027-01-15T480', m: 'bca', ag: true, corr: { m: 'bca', c: 4, p: 2, titre: 'Mon chapitre' } };
const LIGNES = [{ store: 'reglages', put: { id: idSemaine(20833), valeur: { cours: [cours] } } }, { store: 'reglages', put: { id: 'ue-matieres', valeur: { 'ue inventee': 'bca' } } }];

describe('sauvegarde', () => {
  it('mes cours, ma correction et la matière de l\'UE reviennent sur un autre appareil', async () => {
    const m = new Monde(), a = m.contexte('A');
    await agir(a, [...jeu(2), ...LIGNES] as never);
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    expect(b.sauv.phase).toBe('proposition');
    await b.sauv.restaurerProposition();
    expect(lireSemaine((await b.base.lire('reglages', idSemaine(20833)) as { valeur: unknown }).valeur)).toEqual([cours]);
    expect(await b.base.lire('reglages', 'ue-matieres')).toMatchObject({ valeur: { 'ue inventee': 'bca' } });
  });
});
