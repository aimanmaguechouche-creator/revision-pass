// Étape 10 : une carte révisée puis supprimée. Son niveau de maîtrise reste (restaurée, elle le retrouve) ; quand la corbeille se vide,
// 30 jours plus tard, il part avec elle. Sinon il pointait vers une carte absente et le contrôle d'intégrité bloquait la sauvegarde.
import { describe, expect, it } from 'vitest';
import { agir, ids, jeu, Monde } from './aides/monde';

const suivi = (id: string) => ({ store: 'niveaux-cartes', put: { id, h: [[20806, 4, 7]] } });
describe('corbeille et niveaux de maîtrise', () => {
  it('carte révisée, supprimée, puis corbeille vidée 30 jours plus tard : la sauvegarde continue', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await agir(a, [suivi('f0'), suivi('f1')]);
    await agir(a, [{ vers: 'corbeille', magasin: 'flashcards', id: 'f0', date: m.ms }]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage).toBeNull();
    expect(await ids(a, 'niveaux-cartes')).toEqual(['f0', 'f1']); // supprimée depuis peu : son niveau attend une restauration
    m.avancer(31);
    const b = m.recharger(a); // réouverture de l'app : la corbeille se vide
    await b.sauv.demarrer();
    expect(await ids(b, 'corbeille')).toEqual([]);
    await agir(b, [suivi('f2')]);
    await b.sauv.envoyerMaintenant();
    expect(b.sauv.blocage).toBeNull();
    expect((await b.base.lireMeta()).revisionEnvoyee).toBe((await b.base.lireMeta()).revisionLocale);
    expect(await ids(b, 'niveaux-cartes')).toEqual(['f1', 'f2']);
  });

  it('carte supprimée puis restaurée : elle retrouve son niveau, et une corbeille vidée plus tard n\'y touche pas', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, [...jeu(3), suivi('f0')]);
    await agir(a, [{ vers: 'corbeille', magasin: 'flashcards', id: 'f0', date: m.ms }]);
    expect(await a.base.restaurerDeCorbeille('flashcards:f0')).toBe(true);
    await agir(a, [{ store: 'corbeille', put: { id: 'flashcards:f0', magasin: 'flashcards', idOrigine: 'f0', enregistrement: {}, date: m.ms } }]); // vieille trace restée là
    expect(await a.base.purgerCorbeille(m.ms + 31 * 86_400_000)).toBe(1);
    expect(await a.base.lire('niveaux-cartes', 'f0')).toEqual(suivi('f0').put);
  });
  it('le contrôle d\'intégrité voit toujours un niveau sans carte (rien n\'est assoupli)', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await agir(a, [suivi('inconnue')]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage?.code).toBe('integrite');
  });
});
