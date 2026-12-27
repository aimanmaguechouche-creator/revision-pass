// « C'est bon, j'ai vérifié » (27/12/2026) : l'avertissement « à vérifier » d'une fiche disparaît, et lui seul. Il revient si un fichier du chapitre
// change ou si une raison différente apparaît. Fiches fictives.
import { describe, expect, it } from 'vitest';
import { construireChapitres, toutesLesFiches, type Chapitre, type FichierSuivi } from '../src/domain/chapitres';
import type { Op } from '../src/services/base';
import { image } from './aides/fiches';
import { agir, Monde, type Contexte } from './aides/monde';
import { fiche, suite } from './aides/suivis';
import { analyserPages } from '../src/domain/pages';

// Une 2e partie surtout scannée : « peu de pages avec du texte ».
const deux = (): FichierSuivi[] => {
  const b = fiche('b', 'courante', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 2', pages: suite('b', 1, 1) });
  return [fiche('a', 'courante', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: suite('a', 1, 4) }), { ...b, pages: [...b.pages!, ...analyserPages([image(2), image(3), image(4)])] }];
};
const un = (l: FichierSuivi[]): Chapitre => construireChapitres(l)[0]!;
const verifier = (l: FichierSuivi[], c = un(l)): FichierSuivi[] => l.map((f) => (f.id === c.document.fichier ? { ...f, verifie: c.avis! } : f));
const sansAvis = ({ aVerifier: _a, avis: _s, ...reste }: Chapitre) => reste;

describe('« C\'est bon, j\'ai vérifié »', () => {
  it('absent des anciennes données : l\'avertissement est montré ; vérifié : il disparaît partout, et rien d\'autre ne change', () => {
    const l = deux(), avant = un(l);
    expect(avant.aVerifier.join()).toMatch(/peu de pages avec du texte/);
    const v = verifier(l), apres = un(v);
    expect(apres.aVerifier).toEqual([]);
    expect(sansAvis(apres)).toEqual(sansAvis(avant)); // pages, parties, « incomplète », document : identiques
    expect(toutesLesFiches(v)[0]!.aVerifier).toEqual([]); // Réglages > Fiches rangées
    expect(un(v.map((f) => ({ ...f, verifie: null }))).aVerifier).toEqual(avant.aVerifier); // « Annuler »
    expect(un([...v].reverse()).aVerifier).toEqual([]); // l'ordre des fichiers ne compte pas
  });
  it('revient si un des fichiers du chapitre change, même celui qui ne porte pas ma réponse, ou si un fichier s\'ajoute', () => {
    const v = verifier(deux());
    for (const id of ['a', 'b']) expect(un(v.map((f) => (f.id === id ? { ...f, md5: 'neuf' } : f))).aVerifier, id).toHaveLength(1);
    expect(un([...v, fiche('c', 'courante', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 3', pages: suite('c', 1, 4) })]).aVerifier.length).toBeGreaterThan(0);
    // Une date, un nom ou un dossier différents : le même contenu, rien ne revient.
    expect(un(v.map((f) => ({ ...f, modifie: '2027-03-01T00:00:00Z', chemin: 'Ailleurs' }))).aVerifier).toEqual([]);
    expect(un(v.map((f) => ({ ...f, nom: `Renommé ${f.nom}` }))).aVerifier).toEqual([]);
    // Un autre chapitre qui change ne ramène rien ici.
    expect(construireChapitres([...v, fiche('z', 'courante', 9, 'Autre cours', { matiere: 'bca' })]).find((c) => c.numero === 3)!.aVerifier).toEqual([]);
  });
  it('revient si une raison différente apparaît, avec les mêmes fichiers', () => {
    const l = deux(), c = un(l);
    const autre = l.map((f) => (f.id === c.document.fichier ? { ...f, verifie: { raisons: ['une autre raison'], fichiers: c.avis!.fichiers } } : f));
    expect(un(autre).aVerifier).toEqual(c.aVerifier);
    const plus = l.map((f) => (f.id === c.document.fichier ? { ...f, verifie: { raisons: [...c.avis!.raisons, 'une raison disparue depuis'], fichiers: c.avis!.fichiers } } : f));
    expect(un(plus).aVerifier).toEqual([]);
  });
  it('découpage différent de l\'ancienne année : vérifié, les anciennes pages gardées ne bougent pas', () => {
    const l = [fiche('p1', 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 1', pages: suite('v', 1, 3) }), fiche('p2', 'precedente', 3, 'Lois fictives', { matiere: 'bca', partie: 'Partie 2', pages: suite('v', 4, 9) }),
      fiche('n', 'courante', 3, 'Lois fictives', { matiere: 'bca', pages: suite('v', 1, 5) })];
    const avant = un(l);
    expect(avant.aVerifier.join()).toMatch(/pas découpée/);
    const apres = un(verifier(l));
    expect(apres.aVerifier).toEqual([]);
    expect(sansAvis(apres)).toEqual(sansAvis(avant));
  });
  it('sauvegardé sur le Drive, et toujours là après une restauration et un retour à une ancienne copie', async () => {
    const m = new Monde(), a = m.contexte('A');
    const l = verifier(deux());
    const lire = async (c: Contexte): Promise<FichierSuivi[]> => (await c.base.lireTout('fichiers-drive')) as unknown as FichierSuivi[];
    await agir(a, l.map((f): Op => ({ store: 'fichiers-drive', put: f as unknown as Record<string, unknown> })));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('Vérifiée');
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    expect((await lire(b)).find((f) => f.id === un(l).document.fichier)!.verifie).toEqual(l.find((f) => f.verifie)!.verifie);
    expect(un(await lire(b)).aVerifier).toEqual([]);
    await agir(a, l.map((f): Op => ({ store: 'fichiers-drive', put: { ...f, verifie: null } as unknown as Record<string, unknown> })));
    await a.sauv.envoyerMaintenant();
    expect(un(await lire(a)).aVerifier).toHaveLength(1);
    await a.sauv.restaurerCopie((await a.sauv.listerCopies()).find((c) => c.nom.includes('Vérifiée'))!.id);
    expect(un(await lire(a)).aVerifier).toEqual([]);
  });
});
