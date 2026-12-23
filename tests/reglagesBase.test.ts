import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { completer, lireReglagesGemini, PLAFOND_TEST, reglagesGeminiParDefaut } from '../src/domain/modeles';
import { BaseLocale } from '../src/services/base';
import { MagasinReglages } from '../src/services/reglages';
import { Monde, agir, jeu } from './aides/monde';

const monde = (pret: Promise<void> = Promise.resolve()) => {
  const base = new BaseLocale('t', new IDBFactory());
  const e = { panne: false, ecritures: 0 };
  const m = new MagasinReglages({
    pret,
    lire: async (id) => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur,
    ecrire: async (id, valeur) => { if (e.panne) throw new Error('refus'); e.ecritures++; await base.ecrire([{ store: 'reglages', put: { id, valeur } }]); },
  });
  return { base, m, e };
};
const lireVal = async (b: BaseLocale) => lireReglagesGemini(((await b.lire('reglages', 'gemini')) as { valeur?: unknown } | undefined)?.valeur);

describe('écriture des réglages (test iPad du 22/12/2026)', () => {
  it('un changement fait avant la lecture des réglages part de la base, pas des valeurs par défaut en mémoire', async () => {
    let ouvrir = (): void => undefined;
    const { base, m } = monde(new Promise<void>((ok) => { ouvrir = ok; }));
    await base.ecrire([{ store: 'reglages', put: { id: 'gemini', valeur: { ...reglagesGeminiParDefaut(), classement: [{ id: 'a', niveau: 1 }], marge: 5 } } }]);
    const p = m.changer('gemini', lireReglagesGemini, (r) => { r.plafondTest = 12; }, () => undefined);
    ouvrir();
    expect(await p).toBe(true);
    expect(await lireVal(base)).toMatchObject({ classement: [{ id: 'a', niveau: 1 }], marge: 5, plafondTest: 12 });
  });
  it('deux changements coup sur coup sont gardés tous les deux ; sans changement réel, rien n\'est écrit', async () => {
    const { base, m, e } = monde();
    await Promise.all([m.changer('gemini', lireReglagesGemini, (r) => { r.marge = 9; }, () => undefined), m.changer('gemini', lireReglagesGemini, (r) => { r.plafondTest = 3; }, () => undefined)]);
    expect(await lireVal(base)).toMatchObject({ marge: 9, plafondTest: 3 });
    expect(await m.changer('gemini', lireReglagesGemini, (r) => { r.marge = 9; }, () => undefined)).toBe(false);
    expect(e.ecritures).toBe(2);
  });
  it('écriture refusée : l\'erreur remonte, l\'écran ne reçoit pas la nouvelle valeur, et le changement suivant marche', async () => {
    const { m, e } = monde();
    const vus: number[] = [];
    e.panne = true;
    await expect(m.changer('gemini', lireReglagesGemini, (r) => { r.marge = 9; }, (r) => vus.push(r.marge))).rejects.toThrow('refus');
    e.panne = false;
    await m.changer('gemini', lireReglagesGemini, (r) => { r.marge = 4; }, (r) => vus.push(r.marge));
    expect(vus).toEqual([4]);
  });
});

describe('réglages Gemini perdus puis retrouvés', () => {
  it('plafond de la version de test : 20 par défaut ; l\'ancien 4 enregistré tout seul passe à 20, un 4 choisi depuis reste', () => {
    expect(PLAFOND_TEST).toBe(20);
    expect(lireReglagesGemini({ classement: [], marge: 2, plafondTest: 4 }).plafondTest).toBe(20);
    expect(lireReglagesGemini({ plafondTest: 7 }).plafondTest).toBe(7);
    expect(lireReglagesGemini({ ...reglagesGeminiParDefaut(), plafondTest: 4 }).plafondTest).toBe(4);
  });
  it('seul ce qui est vide ou par défaut est repris de la copie', () => {
    const d = reglagesGeminiParDefaut();
    const ancien = { ...d, classement: [{ id: 'a', niveau: 1 as const }], voix: ['v'], marge: 6, limites: { a: { parMinute: 5, jetonsMinute: null, parJour: 20 } } };
    const r = completer({ ...d, marge: 3 }, ancien);
    expect(r).toMatchObject({ classement: ancien.classement, voix: ['v'], marge: 3, limites: ancien.limites });
    expect(completer({ ...d, classement: [{ id: 'b', niveau: 2 }] }, ancien).classement).toEqual([{ id: 'b', niveau: 2 }]);
  });
  it('le réglage est retrouvé dans la copie la plus récente qui le contient, sans rien restaurer', async () => {
    const m = new Monde();
    const a = m.contexte('a');
    await a.sauv.demarrer();
    await a.sauv.confirmerPremiereUtilisation();
    const garder = async (marge: number, classement: { id: string; niveau: number }[], nom: string): Promise<void> => {
      m.avancer(0, 1);
      await agir(a, [...jeu(2), { store: 'reglages', put: { id: 'gemini', valeur: { marge, classement } } }]);
      await a.sauv.creerCopieNommee(nom);
    };
    await garder(1, [{ id: 'vieux', niveau: 1 }], 'Un');
    await garder(5, [{ id: 'bon', niveau: 1 }], 'Deux');
    await garder(2, [], 'Trois'); // réglages déjà effacés
    const avant = (await a.base.lireMeta()).revisionLocale;
    const r = await a.sauv.chercherReglage('gemini', (v) => lireReglagesGemini(v).classement.length > 0);
    expect(r?.valeur).toMatchObject({ marge: 5, classement: [{ id: 'bon' }] });
    expect((await a.base.lireMeta()).revisionLocale).toBe(avant);
    expect(await a.sauv.chercherReglage('gemini', () => false)).toBeNull();
  });
  it('au démarrage, les données de l\'iPad sont lues avant le premier échange avec le Drive', async () => {
    const m = new Monde();
    const a = m.contexte('a');
    const ordre: string[] = [];
    a.fetchHook = (_u, _i, suite) => { ordre.push('drive'); return suite(); };
    await a.sauv.demarrer(async () => { ordre.push('local'); });
    expect(ordre[0]).toBe('local');
    expect(ordre).toContain('drive');
  });
});
