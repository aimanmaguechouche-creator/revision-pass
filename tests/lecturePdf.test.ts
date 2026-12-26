import { describe, expect, it } from 'vitest';
import type { FichierSuivi } from '../src/domain/chapitres';
import { ErreurGoogle } from '../src/services/drive';
import { cacheValable, ErreurLecture, LecturePdf, type EntreeCachePdf } from '../src/services/lecturePdf';

const octets = (n: number, v = 1): Uint8Array => new Uint8Array(n).fill(v);
const fiche = (o: Partial<FichierSuivi> = {}): FichierSuivi => ({
  id: 'F1', drive: 'D1', canCopy: true, nom: 'FC actu 3.pdf', chemin: '', racine: 'R', md5: 'M1', modifie: '2027-01-01T00:00:00Z', taille: 100, genre: 'fiche', matiere: 'bca', annee: 'courante',
  statut: 'range', raison: null, identification: null, confirme: false, lecture: 'texte', modele: null, pages: null, couverture: false, disparu: null, archive: null, anciennes: [], ajoute: 0, ...o,
});
function monde(o: { cache?: EntreeCachePdf; enLigne?: boolean; drive?: (id: string) => Promise<Uint8Array>; ecritureEnEchec?: boolean } = {}) {
  const m = {
    cache: new Map<string, EntreeCachePdf>(o.cache ? [[o.cache.id, o.cache]] : []), appels: [] as string[], erreurs: [] as string[], enLigne: o.enLigne ?? true,
    drive: o.drive ?? (async () => octets(100)),
  };
  const l = new LecturePdf({
    lireCache: async (id) => m.cache.get(id),
    ecrireCache: async (e) => { if (o.ecritureEnEchec) throw new Error('place'); m.cache.set(e.id, e); },
    telecharger: async (id) => { m.appels.push(id); return m.drive(id); },
    enLigne: () => m.enLigne, horloge: () => 5, journal: (c) => m.erreurs.push(c),
  });
  return { m, l };
}
const entree = (o: Partial<EntreeCachePdf> = {}): EntreeCachePdf => ({ id: 'F1', md5: 'M1', modifie: '2027-01-01T00:00:00Z', taille: 100, octets: octets(100, 7), date: 1, ...o });

describe('lecture d\'une fiche : cache, Drive, archive', () => {
  it('nouvelle version pas encore lue : l\'ancienne vient du cache ou de l\'archive, jamais les octets de la nouvelle ; sinon le message le dit', async () => {
    const f = fiche({ raison: 'nouvelle version pas encore lue (déposée le 02/01/2027 10:00) : PDF illisible' });
    const a = monde({ cache: entree() });
    expect(await a.l.obtenir(f)).toMatchObject({ source: 'cache', ancienne: false });
    const b = monde();
    expect(await b.l.obtenir({ ...f, archive: 'ARCH' })).toMatchObject({ source: 'archive' });
    expect(b.m.appels).toEqual(['ARCH']);
    const c = monde();
    await expect(c.l.obtenir(f)).rejects.toThrow(/nouvelle version.*pas encore pu la lire/);
    expect(c.m.appels).toEqual([]);
  });
  it('téléchargée une fois, gardée dans le cache, puis relue sans réseau', async () => {
    const { m, l } = monde();
    const a = await l.obtenir(fiche());
    expect(a).toMatchObject({ source: 'drive', ancienne: false });
    expect(m.cache.get('F1')).toMatchObject({ md5: 'M1', taille: 100 });
    m.enLigne = false;
    expect(await l.obtenir(fiche())).toMatchObject({ source: 'cache', ancienne: false });
    expect(m.appels).toEqual(['D1']);
  });
  it('deux écrans qui demandent la même fiche en même temps : un seul téléchargement', async () => {
    const { m, l } = monde();
    await Promise.all([l.obtenir(fiche()), l.obtenir(fiche())]);
    expect(m.appels).toEqual(['D1']);
  });
  it('le cache ne vaut que pour la version actuelle du fichier (empreinte, sinon date, et taille)', () => {
    expect(cacheValable(entree(), fiche())).toBe(true);
    expect(cacheValable(entree(), fiche({ md5: 'M2' }))).toBe(false);
    expect(cacheValable(entree({ md5: null }), fiche({ md5: null }))).toBe(true);
    expect(cacheValable(entree({ md5: null }), fiche({ md5: null, modifie: '2027-02-01T00:00:00Z' }))).toBe(false);
    expect(cacheValable(entree({ octets: octets(50) }), fiche())).toBe(false); // taille différente de celle du Drive
    expect(cacheValable(entree({ octets: new Uint8Array(0) }), fiche({ taille: null }))).toBe(false);
    expect(cacheValable(undefined, fiche())).toBe(false);
  });
  it('fichier modifié sur le Drive : la nouvelle version est téléchargée et remplace le cache', async () => {
    const { m, l } = monde({ cache: entree(), drive: async () => octets(120, 9) });
    const r = await l.obtenir(fiche({ md5: 'M2', taille: 120 }));
    expect(r).toMatchObject({ source: 'drive', ancienne: false });
    expect(m.cache.get('F1')).toMatchObject({ md5: 'M2', taille: 120 });
  });
  it('hors ligne avec une ancienne version en cache : elle est montrée, signalée comme ancienne ; sans cache : message clair', async () => {
    const a = monde({ cache: entree(), enLigne: false });
    expect(await a.l.obtenir(fiche({ md5: 'M2' }))).toMatchObject({ source: 'cache', ancienne: true });
    expect(a.m.appels).toEqual([]);
    const b = monde({ enLigne: false });
    await expect(b.l.obtenir(fiche())).rejects.toMatchObject({ code: 'hors-ligne' });
    await expect(b.l.obtenir(fiche())).rejects.toThrow(/Pas de réseau/);
  });
  it('un téléchargement incomplet n\'est jamais gardé', async () => {
    const { m, l } = monde({ drive: async () => octets(60) });
    await expect(l.obtenir(fiche())).rejects.toMatchObject({ code: 'incomplet' });
    expect(m.cache.size).toBe(0);
    const avecAncien = monde({ cache: entree(), drive: async () => octets(60) });
    expect(await avecAncien.l.obtenir(fiche({ md5: 'M2' }))).toMatchObject({ source: 'cache', ancienne: true });
  });
  it('fiche remplacée sur le Drive, pas encore actualisée : au deuxième essai, le message dit quoi faire, et rien n\'est gardé', async () => {
    const { m, l } = monde({ drive: async () => octets(120) });
    await expect(l.obtenir(fiche())).rejects.toThrow('Le téléchargement de la fiche est incomplet. Touche « Réessayer ».');
    const remplacee = /sans doute été remplacée sur le Drive.*Touche « Actualiser » dans Réglages > Mes cours et le Drive\./;
    await expect(l.obtenir(fiche())).rejects.toMatchObject({ code: 'incomplet', message: expect.stringMatching(remplacee) });
    await expect(l.obtenir(fiche())).rejects.toThrow(remplacee);
    expect(m.cache.size).toBe(0);
    // Après « Actualiser », la taille connue est la bonne : la fiche s'ouvre.
    expect(await l.obtenir(fiche({ md5: 'M2', taille: 120 }))).toMatchObject({ source: 'drive' });
  });
  it('une coupure suivie d\'un téléchargement réussi : la coupure suivante redit seulement « incomplet »', async () => {
    let n = 100;
    const { m, l } = monde({ drive: async () => octets(n) });
    n = 60;
    await expect(l.obtenir(fiche())).rejects.toThrow(/incomplet/);
    n = 100;
    await l.obtenir(fiche());
    m.cache.clear();
    n = 60;
    await expect(l.obtenir(fiche())).rejects.toThrow('Le téléchargement de la fiche est incomplet. Touche « Réessayer ».');
  });
  it('fichier disparu du Drive ou refusé : la copie d\'archive prend le relais', async () => {
    const a = monde();
    expect(await a.l.obtenir(fiche({ disparu: 9, archive: 'ARCH' }))).toMatchObject({ source: 'archive' });
    expect(a.m.appels).toEqual(['ARCH']);
    const b = monde({ drive: async (id) => { if (id === 'D1') throw new ErreurGoogle('definitive', 404, 'non'); return octets(100); } });
    expect(await b.l.obtenir(fiche({ archive: 'ARCH' }))).toMatchObject({ source: 'archive' });
    expect(b.m.appels).toEqual(['D1', 'ARCH']);
    await expect(monde().l.obtenir(fiche({ disparu: 9 }))).rejects.toMatchObject({ code: 'introuvable' });
  });
  it('session Google expirée : message qui dit quoi faire, sans essayer l\'archive', async () => {
    const { m, l } = monde({ drive: async () => { throw new ErreurGoogle('session', 401, 'x'); } });
    const e = await l.obtenir(fiche({ archive: 'ARCH' })).catch((x) => x as ErreurLecture);
    expect(e).toMatchObject({ code: 'session' });
    expect((e as Error).message).toMatch(/reconnecte-toi/);
    expect(m.appels).toEqual(['D1']);
  });
  it('panne du réseau : message clair, journal ; cache plein : la fiche s\'ouvre quand même', async () => {
    const a = monde({ drive: async () => { throw new TypeError('réseau'); } });
    await expect(a.l.obtenir(fiche())).rejects.toMatchObject({ code: 'reseau' });
    expect(a.m.erreurs).toContain('téléchargement d\'une fiche à lire');
    const b = monde({ ecritureEnEchec: true });
    expect(await b.l.obtenir(fiche())).toMatchObject({ source: 'drive' });
    expect(b.m.erreurs).toContain('cache des PDF (écriture)');
  });
  it('enCache : sait si la fiche est déjà sur l\'iPad', async () => {
    const { l } = monde({ cache: entree() });
    expect(await l.enCache(fiche())).toBe(true);
    expect(await l.enCache(fiche({ md5: 'M2' }))).toBe(false);
  });
});
