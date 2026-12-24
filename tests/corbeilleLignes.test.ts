// Étape 12 : une ligne du tableau supprimée part avec ses J, revient avec eux, et disparaît avec eux 30 jours après sans bloquer la sauvegarde.
// La perte de toutes les lignes ou de tous les J bloque l'envoi, même noyée dans des milliers de cartes.
import { describe, expect, it } from 'vitest';
import { compterSuivi, gardeFouSuivi } from '../src/domain/sauvegarde';
import { opsRestaurerLigne, opsSupprimerLigne, type LigneSupprimee } from '../src/domain/tableau';
import type { JourJ, Ligne } from '../src/domain/methodeJ';
import { agir, ids, Monde, type Contexte } from './aides/monde';

const ligne = (id: string): Ligne => ({ id, m: 'bca', c: 3, titre: 'Fictif', j0: 20_800, pages: [{ fichier: 'f', md5: 'm', ed: '2025-2026', de: 2, a: 5 }], ed: '2025-2026', dif: 'moyen', long: 'moyenne', attente: false, cree: 1 });
const jours = (id: string, n = 2): JourJ[] => ([0, 1, 3, 7] as const).slice(0, n).map((r) => ({ id: `${id}:${r}`, ligne: id, r, etat: 'fait', d: 20_800 + r, s: 67, f: [1, 2] }));
const put = (store: string, x: object) => ({ store, put: x as Record<string, unknown> });
const semer = (n: number, cartes = 200) => [...Array.from({ length: n }, (_, i) => [put('lignes', ligne(`l${i}`)), ...jours(`l${i}`).map((j) => put('jours', j))]).flat(), ...Array.from({ length: cartes }, (_, i) => put('flashcards', { id: `f${i}` }))];
const reglage = async (c: Contexte): Promise<unknown> => ((await c.base.lire('reglages', 'lignes-supprimees')) as { valeur?: unknown } | undefined)?.valeur;
const enregistre = async (c: Contexte, l: Record<string, unknown>[]): Promise<Record<string, unknown>[]> => l.map((x) => structuredClone(x)).sort((a, b) => String(a.id).localeCompare(String(b.id)));

describe('ligne supprimée', () => {
  it('part avec ses J en un bloc ; restaurée, tout revient à l\'identique', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, semer(2, 3));
    const avant = [await enregistre(a, await a.base.lireTout('lignes')), await enregistre(a, await a.base.lireTout('jours'))];
    await agir(a, opsSupprimerLigne(ligne('l0'), jours('l0'), await reglage(a), m.ms));
    expect([await ids(a, 'lignes'), await ids(a, 'jours'), await ids(a, 'corbeille')]).toEqual([['l1'], ['l1:0', 'l1:1'], ['lignes:l0']]);
    expect(await reglage(a)).toEqual([{ ligne: 'l0', m: 'bca', c: 3, pages: ligne('l0').pages }]); // ses cartes dorment, même une fois la corbeille vidée
    const x = (await a.base.lire('corbeille', 'lignes:l0')) as unknown as LigneSupprimee;
    await agir(a, opsRestaurerLigne(x, await reglage(a)));
    expect([await enregistre(a, await a.base.lireTout('lignes')), await enregistre(a, await a.base.lireTout('jours')), await ids(a, 'corbeille'), await reglage(a)]).toEqual([...avant, [], []]);
  });
  it('corbeille vidée 30 jours après : plus aucune trace d\'elle, et la sauvegarde continue', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, semer(6, 3));
    await a.sauv.demarrer();
    await agir(a, opsSupprimerLigne(ligne('l0'), jours('l0'), await reglage(a), m.ms));
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage).toBeNull();
    m.avancer(31);
    const b = m.recharger(a);
    await b.sauv.demarrer();
    expect([await ids(b, 'corbeille'), (await ids(b, 'jours')).length]).toEqual([[], 10]);
    await agir(b, [put('reglages', { id: 'x', valeur: 1 })]);
    await b.sauv.envoyerMaintenant();
    expect(b.sauv.blocage).toBeNull();
    expect((await b.base.lireMeta()).revisionEnvoyee).toBe((await b.base.lireMeta()).revisionLocale);
    expect(await reglage(b)).toHaveLength(1);
  });
});

describe('garde-fou propre aux lignes et aux J', () => {
  it.each(['lignes', 'jours'])('tout perdu dans « %s », parmi 2 000 cartes : envoi bloqué, Drive intact, puis « Envoyer quand même »', async (magasin) => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, semer(12, 2000));
    await a.sauv.demarrer();
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage).toBeNull();
    // Perte des lignes : leurs J aussi, sinon c'est déjà le contrôle d'intégrité qui bloque.
    await agir(a, [{ store: 'jours', vider: true }, ...(magasin === 'lignes' ? [{ store: 'lignes', vider: true } as const] : [])]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage).toMatchObject({ code: 'garde-fou', action: 'envoyer-quand-meme' });
    expect(a.sauv.blocage?.message).toMatch(magasin === 'lignes' ? /0 cours au lieu de 12/ : /0 J au lieu de 24/);
    const b = m.recharger(a);
    await b.sauv.demarrer();
    expect(b.sauv.blocage?.code).toBe('garde-fou');
    await b.sauv.envoyerQuandMeme();
    expect(b.sauv.blocage).toBeNull();
  });
  it('seuils : annuler un J ou en supprimer légitimement ne bloque jamais', () => {
    const garde = (a: [number, number], b: [number, number]): boolean => gardeFouSuivi({ lignes: a[0], jours: a[1] }, { lignes: b[0], jours: b[1] }).bloque;
    expect(garde([12, 0], [12, 7])).toBe(false); // une séance annulée : 6 J et un renfort au plus
    expect(garde([12, 0], [12, 8])).toBe(true);
    expect(garde([12, 79], [12, 100])).toBe(true);
    expect(garde([12, 80], [12, 100])).toBe(false);
    expect([garde([0, 0], [1, 0]), garde([11, 9], [12, 9]), garde([9, 9], [12, 9])]).toEqual([true, false, true]);
    expect(gardeFouSuivi({ lignes: 0, jours: 0 }, null).bloque).toBe(false);
  });
  it('une ligne à la corbeille compte encore, avec ses J', () => {
    expect(compterSuivi({ lignes: [{ id: 'a' }], jours: [{ id: 'a:0', ligne: 'a' }], corbeille: [{ id: 'lignes:b', magasin: 'lignes', jours: [{}, {}] }, { id: 'flashcards:x', magasin: 'flashcards' }] })).toEqual({ lignes: 2, jours: 3 });
  });
});
