// Étape 12 : les flashcards d'une ligne du tableau. Seulement ses pages, le cours du jour d'abord, et jamais les pages d'un autre CM quand la fiche change
// en route. Gemini simulé, textes fictifs.
import { describe, expect, it } from 'vitest';
import type { FichierSuivi } from '../src/domain/chapitres';
import type { PagesLigne } from '../src/domain/methodeJ';
import { site } from './aides/site';
import { fiche } from './aides/suivis';

const G: Record<string, string[]> = { v1: ['va', 'vb', 'vc', 'vd'], n1: ['va', 'vb', 'vc', 'vd'], n9: ['zz', 'va', 'vb', 'vc', 'vd'], w: ['wa', 'wb'], y: ['ya', 'yb'] };
const f = (id: string, n: number, plus: Partial<{ annee: 'courante' | 'precedente'; titre: string }> = {}): FichierSuivi => fiche(id, plus.annee ?? 'precedente', n, plus.titre ?? 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: G[id]! });
const pages = (id: string, de: number, a: number): PagesLigne[] => [{ fichier: id, md5: `md5-${id}`, ed: '2025-2026', de, a }];
const demander = async (s: Awaited<ReturnType<typeof site>>, n: number, ligne: string, p: PagesLigne[]): Promise<void> => {
  s.pagesLignes.set(ligne, p);
  const op = s.generateur.preparerLigne('bca', n, ligne, p);
  if (op) await s.ecrire([op]);
  s.generateur.lancer(`bca:${n}`);
  await s.attendre();
};
const sources = (s: Awaited<ReturnType<typeof site>>): string[] => [...new Set(s.actives().map((c) => `${c.source.fichier}:${c.source.page}`))].sort();

describe('flashcards d\'une ligne', () => {
  it('seulement ses pages : un appel et une relecture ; le CM suivant de la même partie, les siennes ; rien à refaire, aucun appel', async () => {
    const s = await site({ fichiers: [f('v1', 3)], graines: G });
    await demander(s, 3, 'l1', pages('v1', 2, 3));
    expect([sources(s), s.appels.map((x) => x.genre)]).toEqual([['v1:2', 'v1:3'], ['cartes', 'relecture']]);
    await demander(s, 3, 'l2', pages('v1', 4, 5));
    expect([sources(s), s.appels.length]).toEqual([['v1:2', 'v1:3', 'v1:4', 'v1:5'], 4]);
    expect(s.generateur.preparerLigne('bca', 3, 'l3', pages('v1', 2, 5))).toBeNull(); // cartes déjà là : rattachées sans appel
  });
  it('le cours du jour passe avant ceux ajoutés avant lui', async () => {
    const s = await site({ fichiers: [f('v1', 3), f('w', 4, { titre: 'Autre' }), f('y', 5, { titre: 'Encore' })], graines: G });
    s.urgentes.add('l3');
    for (const [n, l, p] of [[3, 'l1', pages('v1', 2, 5)], [4, 'l2', pages('w', 2, 3)], [5, 'l3', pages('y', 2, 3)]] as const) { s.pagesLignes.set(l, p); await s.ecrire([s.generateur.preparerLigne('bca', n, l, p)!]); s.e.t += 1000; }
    await s.generateur.reprendre();
    await s.attendre();
    const ordre = s.appels.filter((x) => x.genre === 'cartes').map((x) => ['ya', 'va', 'wa'].findIndex((g) => x.texte.includes(`${g}mot`)));
    expect(ordre).toEqual([0, 1, 2]);
  });
  it('la fiche de l\'année arrive pendant l\'écriture : la suite est écrite d\'après elle, toujours sans les pages des autres CM', async () => {
    const s = await site({ fichiers: [f('v1', 3)], graines: G });
    s.pendant = async (genre) => { if (genre === 'cartes' && s.appels.length === 1) { await s.arrivee(f('n9', 3, { annee: 'courante' })); s.pagesLignes.set('l1', pages('n9', 3, 4)); } };
    await demander(s, 3, 'l1', pages('v1', 2, 3));
    expect(s.appels.some((x) => x.texte.includes('vcmot') || x.texte.includes('zzmot'))).toBe(false);
    expect((await s.lignes()).generations.every((g) => g.travail === null)).toBe(true);
  });
  it('fiche remplacée avant le premier appel : pages retrouvées ; « à vérifier » : aucun appel', async () => {
    const s = await site({ fichiers: [f('v1', 3)], graines: G });
    await s.ecrire([s.generateur.preparerLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    await s.arrivee(f('n9', 3, { annee: 'courante' }));
    s.pagesLignes.set('l1', pages('n9', 3, 4));
    await s.generateur.reprendre();
    await s.attendre();
    expect(sources(s)).toEqual(['n9:3', 'n9:4']);
    const t = await site({ fichiers: [f('v1', 3)], graines: G });
    await t.ecrire([t.generateur.preparerLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    await t.arrivee(f('n9', 3, { annee: 'courante' }));
    t.pagesLignes.set('l1', pages('v1', 2, 3)); // anciennes pages gardées, en attendant ma réponse
    await t.generateur.reprendre();
    await t.attendre();
    expect([t.appels, t.actives(), (await t.lignes()).generations.map((g) => g.travail)]).toEqual([[], [], [null]]);
  });
  it('ligne supprimée avant son tour : plus aucun appel pour elle, les autres continuent', async () => {
    const s = await site({ fichiers: [f('v1', 3)], graines: G });
    await s.ecrire([s.generateur.preparerLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    await s.ecrire([s.generateur.preparerLigne('bca', 3, 'l2', pages('v1', 4, 5))!]);
    await s.ecrire([s.generateur.sansLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    await s.generateur.reprendre();
    await s.attendre();
    expect(sources(s)).toEqual(['v1:4', 'v1:5']);
    const t = await site({ fichiers: [f('v1', 3)], graines: G });
    await t.ecrire([t.generateur.preparerLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    await t.ecrire([t.generateur.sansLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    expect((await t.lignes()).generations.map((g) => g.travail)).toEqual([null]);
    expect(t.generateur.sansLigne('bca', 3, 'l1', pages('v1', 2, 3))).toBeNull();
  });
  it('ligne supprimée pendant son écriture : le morceau en cours finit sans décaler les autres', async () => {
    const s = await site({ fichiers: [f('v1', 3)], graines: G });
    await s.ecrire([s.generateur.preparerLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    await s.ecrire([s.generateur.preparerLigne('bca', 3, 'l2', pages('v1', 4, 5))!]);
    s.pendant = async (genre) => { if (genre === 'cartes' && s.appels.length === 1) { s.pagesLignes.delete('l1'); const op = s.generateur.sansLigne('bca', 3, 'l1', pages('v1', 2, 3)); if (op) await s.ecrire([op]); } };
    await s.generateur.reprendre();
    await s.attendre();
    expect(sources(s)).toEqual(['v1:2', 'v1:3', 'v1:4', 'v1:5']);
  });
  it('« Générer » tout le chapitre pendant qu\'une ligne attend : plus de limite', async () => {
    const s = await site({ fichiers: [f('v1', 3)], graines: G });
    await s.ecrire([s.generateur.preparerLigne('bca', 3, 'l1', pages('v1', 2, 3))!]);
    await s.generateur.demander('bca', 3);
    await s.attendre();
    expect(sources(s)).toEqual(['v1:2', 'v1:3', 'v1:4', 'v1:5']);
  });
});
