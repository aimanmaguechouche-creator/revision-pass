// « Transaction annulée. » (journal de l'iPad, du 20 au 24/12/2026) : une transaction annulée par le navigateur est refaite en entier, et la sauvegarde
// ne reste jamais arrêtée. Avant la correction : rien n'était refait, et le blocage « inattendu » arrêtait tous les envois suivants.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BaseLocale, ErreurBase } from '../src/services/base';
import { navigateur, prochaines, remettre } from './aides/annulations';
import { agir, ids, jeu, Monde, type Contexte } from './aides/monde';

const neuve = () => new BaseLocale('b', new IDBFactory());
const rep = (id: string, x = 0) => ({ store: 'reponses' as const, put: { id, x } });
beforeEach(remettre);
afterEach(() => { remettre(); vi.useRealTimers(); });

describe('base du navigateur : transaction annulée par iPadOS', () => {
  for (const genre of ['fin', 'pendant'] as const) it(`${genre === 'fin' ? 'au moment d\'enregistrer' : 'pendant les demandes'} : refaite en entier, comptée une seule fois`, async () => {
    const b = neuve();
    await b.ecrire([rep('r0')]);
    prochaines(1, genre);
    await b.ecrire([rep('r1'), rep('r2')]);
    expect(navigateur.annulees).toBe(1);
    expect((await b.lireTout('reponses')).map((x) => x.id)).toEqual(['r0', 'r1', 'r2']);
    expect((await b.lireMeta()).revisionLocale).toBe(2);
    prochaines(1, genre);
    expect((await b.instantane()).tables.reponses).toHaveLength(3); // une lecture aussi
    expect(navigateur.annulees).toBe(2);
  });
  it('annulée par le site (données changées entre-temps) : jamais refaite', async () => {
    const b = neuve();
    await b.ecrire([rep('r0')]);
    remettre();
    const e = await b.ecrire([{ store: 'reponses', id: 'r0', attendu: { id: 'r0', x: 9 } }, rep('r0', 1)]).catch((x: unknown) => x);
    expect([(e as ErreurBase).code, navigateur.transactions]).toEqual(['modifie', 1]);
  });
  it('iPad plein : jamais refaite comme une annulation, le message « place » reste', async () => {
    const b = neuve();
    await b.ecrire([rep('r0')]);
    remettre();
    navigateur.annuler = (s) => (s.includes('reponses') ? 'place' : false);
    const e = await b.ecrire([rep('r1')]).catch((x: unknown) => x);
    expect([(e as ErreurBase).code, navigateur.transactions]).toEqual(['place', 3]); // l'écriture, le ménage de ce qui est recréable, l'écriture
  });
  it('toujours annulée : nombre d\'essais limité, message clair, rien d\'écrit ; la suivante marche', async () => {
    const b = neuve();
    await b.ecrire([rep('r0')]);
    remettre();
    prochaines(Infinity);
    const e = await b.ecrire([rep('r1')]).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErreurBase);
    expect([(e as ErreurBase).code, navigateur.transactions]).toEqual(['interrompue', 4]);
    remettre();
    expect([(await b.lireTout('reponses')).length, (await b.lireMeta()).revisionLocale]).toEqual([1, 1]);
    await b.ecrire([rep('r1')]);
    expect((await b.lireMeta()).revisionLocale).toBe(2);
  });
  it('une lecture demandée après des écritures les voit toujours, annulées ou non', async () => {
    for (const n of [0, 1, 3]) {
      const b = neuve();
      await b.ecrire([rep('r0')]);
      prochaines(n);
      const ecritures = [b.ecrireMeta({ derniereSauvegarde: 5 }), b.ecrire([rep('r1')]), b.ecrire([rep('r2')])];
      const [meta, lues, tout] = await Promise.all([b.lireMeta(), b.lireTout('reponses'), b.instantane()]);
      expect([meta.revisionLocale, lues.length, tout.tables.reponses!.length, tout.meta.revisionLocale]).toEqual([3, 3, 3, 3]);
      await Promise.all(ecritures);
      remettre();
    }
  });
  it('écriture refaite : jamais après une écriture plus récente de la même ligne', async () => {
    for (const genre of ['fin', 'pendant'] as const) for (const n of [1, 2, 3]) {
      const b = neuve();
      await b.ecrire([rep('r', 0)]);
      prochaines(n, genre);
      await Promise.all([b.ecrire([rep('r', 1)]), b.ecrire([rep('r', 2)]), b.ecrireMeta({ derniereSauvegarde: 5 }), b.ecrire([rep('r', 3)])]);
      expect([(await b.lire('reponses', 'r'))!.x, (await b.lireMeta()).revisionLocale]).toEqual([3, 4]);
      remettre();
    }
  });
});

describe('sauvegarde après une annulation', () => {
  async function pret(): Promise<{ m: Monde; a: Contexte; minute: (n?: number) => Promise<void> }> {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const m = new Monde();
    const a = m.contexte('A', { deps: { relancerMs: 60_000 } });
    const libre = async <T,>(p: Promise<T>): Promise<T> => { let fini = false; void p.then(() => { fini = true; }, () => { fini = true; }); while (!fini) { await vi.advanceTimersByTimeAsync(5); await new Promise((ok) => setImmediate(ok)); } return p; };
    await libre(agir(a, jeu(2)));
    await libre(a.sauv.demarrer());
    expect(a.sauv.enAttente).toBe(0);
    await libre(agir(a, [rep('neuve')]));
    const minute = async (n = 1): Promise<void> => {
      for (let k = 0; k < n; k++) {
        m.ms += 60_000;
        await vi.advanceTimersByTimeAsync(60_000);
        const occupe = (): boolean => m.contextes.some((c) => { const s = c.sauv as unknown as { enCours: unknown; enOuverture: boolean }; return !!s.enCours || s.enOuverture; });
        for (let i = 0; i < 60 || occupe(); i++) { // la compression et le Drive simulé finissent, même sur une machine chargée
          await new Promise((ok) => setImmediate(ok)); await vi.advanceTimersByTimeAsync(50); }
      }
    };
    return { m, a, minute, ...{ libre } } as never;
  }
  const finir = async <T,>(p: Promise<T>): Promise<T> => { let fini = false; void p.then(() => { fini = true; }, () => { fini = true; }); while (!fini) { await vi.advanceTimersByTimeAsync(50); await new Promise((ok) => setImmediate(ok)); } return p; };
  const surLeDrive = async (m: Monde): Promise<string[]> => { const c = m.contexte('B'); await finir(c.sauv.demarrer()); await finir(c.sauv.restaurerProposition()); return ids(c, 'reponses'); };

  it('une seule annulation, à n\'importe quel moment de l\'envoi : l\'envoi aboutit, rien ne se voit', async () => {
    for (let k = 1; k <= 12; k++) {
      const { m, a } = await pret();
      let n = 0;
      navigateur.annuler = () => (++n === k ? 'fin' : false);
      await finir(a.sauv.envoyerSiEnAttente());
      navigateur.annuler = null;
      expect([a.sauv.blocage, a.sauv.enAttente, a.erreurs], `transaction ${k}`).toEqual([null, 0, []]);
      expect(await surLeDrive(m)).toContain('neuve');
    }
  });
  for (const quoi of ['toutes', 'readwrite'] as const) it(`annulations pendant 2 minutes (${quoi === 'toutes' ? 'lectures et écritures' : 'écritures'}) : nuage jamais rouge, puis tout part sans que je touche à rien`, async () => {
    const { m, a, minute } = await pret();
    prochaines(Infinity, 'fin', quoi === 'toutes' ? undefined : quoi);
    await finir(a.sauv.envoyerSiEnAttente());
    expect([a.sauv.blocage, a.sauv.indicateur().etat]).toEqual([null, 'attente']);
    await minute(2);
    expect(a.sauv.blocage).toBeNull();
    navigateur.annuler = null;
    await minute(2);
    expect([a.sauv.blocage, a.sauv.enAttente, a.sauv.indicateur().etat]).toEqual([null, 0, 'ok']);
    expect(await surLeDrive(m)).toContain('neuve');
  });
  it('retour dans l\'app juste après : envoyé tout de suite, sans attendre la minute', async () => {
    const { a } = await pret();
    prochaines(Infinity);
    await finir(a.sauv.envoyerSiEnAttente());
    navigateur.annuler = null;
    await finir(a.sauv.reprendre());
    expect([a.sauv.blocage, a.sauv.enAttente]).toEqual([null, 0]);
  });
  it('si ça dure plus de 5 minutes : nuage rouge, mais les essais continuent ; dès que l\'iPad laisse faire, tout part et le rouge s\'en va', async () => {
    const { a, minute } = await pret();
    prochaines(Infinity);
    await finir(a.sauv.envoyerSiEnAttente());
    await minute(4);
    expect(a.sauv.indicateur().etat).toBe('attente');
    await minute(4);
    expect([a.sauv.blocage?.code, a.sauv.blocage?.action, a.sauv.indicateur().etat]).toEqual(['interrompue', 'reessayer', 'bloquee']);
    navigateur.annuler = null;
    await minute(2);
    expect([a.sauv.blocage, a.sauv.enAttente, a.sauv.indicateur().etat]).toEqual([null, 0, 'ok']);
  });
  it('app restée longtemps en arrière-plan entre deux annulations : pas de rouge pour autant', async () => {
    const { m, a } = await pret();
    prochaines(Infinity);
    await finir(a.sauv.envoyerSiEnAttente());
    m.avancer(0, 5);
    await finir(a.sauv.reprendre());
    expect(a.sauv.blocage).toBeNull();
  });
  it('au démarrage : la sauvegarde démarre dès que l\'iPad laisse faire, jamais « lecture seule »', async () => {
    const { m, a, minute } = await pret();
    const b = m.contexte('A+', { idb: a.idb, deps: { relancerMs: 60_000 } });
    prochaines(Infinity);
    await finir(b.sauv.demarrer());
    expect([b.sauv.blocage, b.sauv.phase === 'lecture-seule']).toEqual([null, false]);
    navigateur.annuler = null;
    await minute(2);
    expect([b.sauv.phase, b.sauv.enAttente, b.sauv.blocage]).toEqual(['pret', 0, null]);
  });
  it('coupée au démarrage plus de 5 minutes, puis « Réessayer » trop tôt : les essais continuent quand même', async () => {
    const { m, a, minute } = await pret();
    const b = m.contexte('A+', { idb: a.idb, deps: { relancerMs: 60_000 } });
    prochaines(Infinity);
    await finir(b.sauv.demarrer());
    await minute(8);
    expect(b.sauv.blocage?.code).toBe('interrompue');
    await finir(b.sauv.reessayer());
    navigateur.annuler = null;
    await minute(2);
    expect([b.sauv.phase, b.sauv.enAttente, b.sauv.blocage]).toEqual(['pret', 0, null]);
  });
  it('coupée au démarrage : deux reprises au même moment ne démarrent qu\'une fois', async () => {
    const { m, a } = await pret();
    const b = m.contexte('A+', { idb: a.idb, deps: { relancerMs: 60_000 } });
    prochaines(Infinity);
    await finir(b.sauv.demarrer());
    navigateur.annuler = null;
    const ouvertures = vi.spyOn(b.sauv, 'ouverture');
    await finir(Promise.all([b.sauv.reprendre(), b.sauv.reprendre(), b.sauv.reprendre()]));
    expect([ouvertures.mock.calls.length, b.sauv.phase, b.sauv.blocage]).toEqual([1, 'pret', null]);
  });
  for (const quoi of ['session expirée', 'hors ligne'] as const) it(`l'iPad laisse de nouveau faire, mais ${quoi} : le message d'interruption s'en va`, async () => {
    const { m, a, minute } = await pret();
    await finir(a.sauv.envoyerSiEnAttente());
    const b = m.contexte('A+', { idb: a.idb, deps: { relancerMs: 60_000 } });
    if (quoi === 'hors ligne') b.etat.enLigne = false; else b.etat.jeton = false;
    prochaines(Infinity);
    await finir(b.sauv.demarrer());
    await minute(8);
    expect(b.sauv.indicateur().etat).toBe('bloquee');
    navigateur.annuler = null;
    await minute(2);
    expect([b.sauv.phase, b.sauv.blocage, b.sauv.indicateur().etat]).toEqual(['pret', null, 'ok']); // rien n'attend
  });
  it('au hasard : écritures et envois mêlés à des annulations : rien de perdu, rien en double, jamais de blocage', async () => {
    let s = 7;
    const h = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
    for (let n = 0; n < Number(process.env.SCENARIOS ?? 12); n++) {
      const { m, a } = await pret();
      const vrai = new Map<string, number>([['neuve', 0]]);
      const depart = (await a.base.lireMeta()).revisionLocale;
      let ecrites = 0;
      navigateur.annuler = () => (h() < 0.25 ? (h() < 0.5 ? 'fin' : 'pendant') : false);
      const attentes: Promise<unknown>[] = [];
      for (let k = 0; k < 40; k++) {
        const id = `x${Math.floor(h() * 6)}`;
        attentes.push(a.base.ecrire([rep(id, k)]).then(() => { ecrites++; vrai.set(id, k); }, (e) => { if ((e as ErreurBase).code !== 'interrompue') throw e; }));
        if (h() < 0.2) attentes.push(a.sauv.envoyerSiEnAttente());
        if (h() < 0.4) await finir(Promise.all(attentes.splice(0)));
      }
      await finir(Promise.all(attentes));
      expect(a.sauv.blocage).toBeNull();
      navigateur.annuler = null;
      await finir(a.sauv.reprendre());
      const lues = new Map((await a.base.lireTout('reponses')).filter((x) => !String(x.id).startsWith('r')).map((x) => [x.id as string, x.x as number]));
      expect([...lues].sort()).toEqual([...vrai].sort());
      expect((await a.base.lireMeta()).revisionLocale - depart).toBe(ecrites);
      expect([a.sauv.enAttente, a.sauv.blocage]).toEqual([0, null]);
      expect(await surLeDrive(m)).toEqual(await ids(a, 'reponses'));
    }
  }, 60_000);
});
