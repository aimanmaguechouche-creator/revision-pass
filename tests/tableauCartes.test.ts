// Défauts trouvés à la relecture de l'étape 12 (24/12/2026) : cartes écrites pour les mauvaises pages, demande oubliée, cours restauré en double.
import { describe, expect, it } from 'vitest';
import type { FichierSuivi } from '../src/domain/chapitres';
import { jourRevision } from '../src/domain/revision';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const G: Record<string, string[]> = { v1: ['va', 'vb', 'vc', 'vd'], v2: ['va', 'vb', 'q1', 'q2'], w: ['wa', 'wb', 'wc', 'wd'] };
const f = (id: string, n = 3, titre = 'Lois fictives'): FichierSuivi => fiche(id, 'precedente', n, titre, { matiere: 'bca', partie: 'Partie 1', pages: G[id]! });
const AUJ = jourRevision(Date.parse('2027-01-12T18:00:00Z'));
type Site = Awaited<ReturnType<typeof site>>;
const ouvrir = (o: Partial<Parameters<typeof site>[0]> = {}) => site({ fichiers: [f('v1'), f('w', 4, 'Autre sujet')], graines: G, tableau: true, ...o });
const ajouter = (s: Site, id: string, plage: [number, number], n = 3) => s.tableau.ajouter({ id, m: 'bca', chapitre: s.chapitre('bca', n)!, titre: '', j0: AUJ, plage, dif: 'moyen', long: 'moyenne' });
const travail = (s: Site, n = 3) => s.vues().generations.get(`bca:${n}`)?.travail ?? null;
const generer = async (s: Site): Promise<void> => { s.e.travaille = true; await s.generateur.reprendre(); await s.attendre(); };
const pages = (s: Site): string[] => [...new Set(s.actives().map((c) => `${c.source.fichier} ${c.source.page}`))].sort();

describe('cartes des cours suivis', () => {
  it('nouvelle version de la fiche pendant que la génération attend, pages à vérifier : aucune carte avant ma réponse, puis seulement les pages confirmées', async () => {
    const s = await ouvrir();
    s.e.travaille = false;
    await ajouter(s, 'l1', [2, 3]);
    await s.arrivee({ ...f('v2'), id: 'v1', drive: 'v1', md5: 'neuf', anciennes: [{ md5: 'md5-v1', pages: f('v1').pages, modifie: '2026-12-01T00:00:00Z' }] } as unknown as FichierSuivi);
    await s.relire();
    expect(s.tableau.pages(s.tableau.ligne('l1')!).etat).toBe('a-verifier');
    await generer(s);
    expect([s.actives().length, s.appels.length]).toEqual([0, 0]);
    await s.tableau.corriger('l1', { plage: [1, 2] });
    await s.attendre();
    expect(pages(s)).toEqual(['v1 3', 'v1 4']);
  });
  it('chapitre corrigé avant la génération : l\'ancien n\'est plus demandé', async () => {
    const s = await ouvrir();
    s.e.travaille = false;
    await ajouter(s, 'l1', [0, 3]);
    await s.tableau.corriger('l1', { chapitre: s.chapitre('bca', 4)!, plage: [0, 1] });
    expect(travail(s)).toBeNull();
    await generer(s);
    expect(pages(s)).toEqual(['w 2', 'w 3']);
  });
  it('pages réduites avec « − », ou déplacées, avant la génération : seulement celles qui restent', async () => {
    const s = await ouvrir();
    s.e.travaille = false;
    await ajouter(s, 'l1', [0, 3]);
    await s.tableau.corriger('l1', { plage: [0, 1] });
    expect(travail(s)!.lots.map((l) => l.pages)).toEqual([[2, 3]]);
    await s.tableau.corriger('l1', { plage: [1, 2] });
    expect(travail(s)!.lots.flatMap((l) => l.pages).sort()).toEqual([3, 4]);
    await generer(s);
    expect(pages(s)).toEqual(['v1 3', 'v1 4']);
  });
  it('cours supprimé avant sa génération, puis chapitre généré par son bouton : les cartes que je viens de demander ne dorment pas', async () => {
    const s = await ouvrir();
    await ajouter(s, 'l1', [0, 1]);
    await s.attendre();
    s.e.travaille = false;
    await ajouter(s, 'l2', [2, 3]);
    await s.tableau.supprimer('l1');
    await s.tableau.supprimer('l2');
    s.e.travaille = true;
    await s.generateur.demander('bca', 3);
    await s.attendre();
    expect(s.actives().filter((c) => !s.tableau.endormie(c)).map((c) => c.source.page).sort()).toEqual([4, 4, 5, 5]);
    expect(s.actives().filter((c) => s.tableau.endormie(c)).map((c) => c.source.page).sort()).toEqual([2, 2, 3, 3]);
  });
  it('autre cours supprimé pendant la recherche des notions oubliées : le morceau déjà écrit n\'est pas réécrit', async () => {
    const s = await ouvrir();
    s.e.travaille = false;
    await ajouter(s, 'l1', [0, 1]);
    await ajouter(s, 'l2', [2, 3]);
    const g = s.vues().generations.get('bca:3')!, t = g.travail!;
    await s.ecrire([{ store: 'generations', put: { ...g, travail: { ...t, etape: 'ciblee', lots: [{ ...t.lots[0]!, pages: [2, 3] }, { ...t.lots[0]!, pages: [4, 5] }] } } as never }]);
    await s.tableau.supprimer('l2');
    expect([travail(s)!.etape, travail(s)!.lots.map((l) => l.pages)]).toEqual(['ciblee', [[2, 3]]]);
  });
  it('cours ajoutés, corrigés et supprimés pendant que le générateur écrit : aucune demande perdue, aucune carte en double', async () => {
    for (let n = 1; n <= 12; n++) {
      const s = await ouvrir({ ecriture: async () => { for (let i = 0; i < 6; i++) await new Promise((ok) => setImmediate(ok)); } });
      await ajouter(s, 'l1', [0, 0]);
      const pause = async (): Promise<void> => { for (let i = 0; i < n * 3; i++) await new Promise((ok) => setImmediate(ok)); };
      await pause();
      await ajouter(s, 'l2', [1, 1]);
      await pause();
      await ajouter(s, 'l3', [2, 3]);
      await s.attendre(); await s.attendre();
      const vus = s.actives().map((c) => c.recto).sort();
      expect([travail(s), new Set(vus).size, vus.length, pages(s)], `décalage ${n}`).toEqual([null, 8, 8, ['v1 2', 'v1 3', 'v1 4', 'v1 5']]);
    }
  });
});
describe('restaurer un cours', () => {
  it('rajouté entre-temps : refusé avec l\'explication, rien ne change, la corbeille le garde ; l\'autre supprimé, il revient avec ses J', async () => {
    const s = await ouvrir();
    s.e.travaille = false;
    await ajouter(s, 'l1', [0, 3]);
    await s.tableau.fait('l1', 0, 67);
    await s.tableau.supprimer('l1');
    await ajouter(s, 'l2', [0, 1]);
    await expect(s.tableau.restaurer('lignes:l1')).rejects.toThrow('déjà dans le tableau');
    expect([s.tableau.toutes().map((l) => l.id), (await s.tableau.supprimees()).length]).toEqual([['l2'], 1]);
    await s.tableau.supprimer('l2');
    await s.tableau.restaurer('lignes:l1');
    expect([s.tableau.toutes().map((l) => l.id), s.tableau.joursDe('l1').map((j) => j.id)]).toEqual([['l1'], ['l1:0']]);
  });
  it('cours sans fiche rajouté sous le même titre le même jour : refusé aussi', async () => {
    const s = await ouvrir();
    const sans = (id: string) => s.tableau.ajouter({ id, m: 'bca', chapitre: null, titre: 'Sans fiche', j0: AUJ, plage: null, dif: 'moyen', long: 'moyenne' });
    await sans('l1');
    await s.tableau.supprimer('l1');
    await sans('l2');
    await expect(s.tableau.restaurer('lignes:l1')).rejects.toThrow('déjà dans le tableau');
  });
});
