// Le service des réponses (étape 7) avec une vraie base : chaque appui est écrit, la séance se reprend, un échec ne change rien, rien n'est effacé.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Question } from '../src/domain/questions';
import { compterParMagasin, controleIntegrite } from '../src/domain/sauvegarde';
import { BaseLocale } from '../src/services/base';
import { Reponses } from '../src/services/reponses';
import { question } from './aides/qcm';

const QS = [question({ id: 'q1', rep: 'AC' }), question({ id: 'q2', rep: 'B', type: 'unique' }), question({ id: 'q3', rep: 'E' })];
async function monde(idb = new IDBFactory(), qs: Question[] = QS) {
  const base = new BaseLocale('b', idb), e = { t: 1_000_000, panne: false, base, idb, rep: null as unknown as Reponses };
  await base.ouvrir();
  if (!(await base.lireTout('questions')).length) await base.ecrire(qs.map((put) => ({ store: 'questions', put: put as unknown as Record<string, unknown> })));
  e.rep = new Reponses({ lire: () => base.lireTout('reponses'), ecrire: async (ops) => { if (e.panne) throw new Error('plein'); await base.ecrire(ops); }, question: (id) => qs.find((q) => q.id === id), horloge: () => e.t, notifier: () => undefined });
  await e.rep.recharger();
  return e;
}
const depart = { m: 'bca' as const, titre: 'Inventé', doc: 'chapitre:bca:invente', questions: QS, mode: 'fin' as const };
describe('séance de QCM', () => {
  it('app fermée : même question, mêmes cases, mêmes hésitations ; puis la note', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!;
    await e.rep.cocher(s.id, 'q1', 'A'); await e.rep.cocher(s.id, 'q1', 'D'); await e.rep.hesiter(s.id, 'q1', 'C'); await e.rep.aller(s.id, 1); await e.rep.cocher(s.id, 'q2', 'A'); await e.rep.cocher(s.id, 'q2', 'B');
    const f = await monde(e.idb), x = f.rep.ouvertes()[0]!;
    expect([x.id, x.i, x.cas]).toEqual([s.id, 1, { q1: { c: 'AD', h: 'C' }, q2: { c: 'B', h: '' } }]);
    await f.rep.finir(x.id);
    expect(f.rep.ouvertes()).toEqual([]);
    expect(f.rep.toutes().map((r) => [r.question, r.c, r.h, r.rep])).toEqual([['q1', 'AD', 'C', 'AC'], ['q2', 'B', '', 'B']]);
    const { tables } = await f.base.instantane();
    expect(controleIntegrite(tables, { locale: 1, envoyee: 0 })).toEqual([]); // rien ne bloque la sauvegarde
    expect(compterParMagasin(tables).reponses).toBe(2); // la ligne de la séance n'est pas une réponse
    expect(tables.seances).toEqual([]); // jamais dans le magasin des flashcards
  });
  it('réponse obligatoire : sans case cochée, rien n\'est validé ; une hésitation seule n\'est pas une réponse', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!;
    await e.rep.hesiter(s.id, 'q1', 'A');
    expect(await e.rep.valider(s.id, 'q1')).toBe(false);
    await e.rep.cocher(s.id, 'q1', 'A');
    expect(await e.rep.valider(s.id, 'q1')).toBe(true);
    await e.rep.finir(s.id);
    expect([e.rep.seance(s.id)!.qs, e.rep.toutes().length]).toEqual([['q1'], 1]); // les deux autres : ni faites, ni dans la note
  });
  it('« Voir la réponse » verrouille : enregistrée tout de suite, plus modifiable, comptée une seule fois', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!;
    await e.rep.cocher(s.id, 'q1', 'A');
    expect(await e.rep.valider(s.id, 'q1')).toBe(true);
    expect([await e.rep.cocher(s.id, 'q1', 'C'), await e.rep.hesiter(s.id, 'q1', 'C'), await e.rep.valider(s.id, 'q1')]).toEqual([false, false, false]);
    expect(e.rep.reponse(s.id, 'q1')!.c).toBe('A');
    await e.rep.finir(s.id);
    expect(e.rep.toutes().map((r) => r.question)).toEqual(['q1']);
    expect(e.rep.seance(s.id)!.qs).toEqual(['q1']); // sans case cochée : ni faites, ni dans la note
  });
  it('échec d\'enregistrement : l\'erreur remonte et rien ne change, ni à l\'écran ni dans la base', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!;
    await e.rep.cocher(s.id, 'q1', 'A');
    e.panne = true;
    await expect(e.rep.cocher(s.id, 'q1', 'C')).rejects.toThrow('plein');
    await expect(e.rep.finir(s.id)).rejects.toThrow('plein');
    expect([e.rep.seance(s.id)!.cas.q1!.c, e.rep.seance(s.id)!.fin, e.rep.toutes()]).toEqual(['A', null, []]);
    e.panne = false;
    await e.rep.cocher(s.id, 'q1', 'C'); // et la suite marche
    expect((await monde(e.idb)).rep.seance(s.id)!.cas.q1!.c).toBe('AC');
  });
  it('refaire ajoute une réponse ; type d\'erreur gardé après réouverture, puis enlevé', async () => {
    const e = await monde();
    for (const c of ['A', 'C']) { e.t += 60_000; const s = (await e.rep.commencer({ ...depart, questions: [QS[0]!] }))!; await e.rep.cocher(s.id, 'q1', c); await e.rep.finir(s.id); }
    expect(e.rep.toutes()).toHaveLength(2);
    const r = e.rep.dernieres().get('q1')!;
    expect(r.c).toBe('C');
    await e.rep.typer(r.id, 'A', 'confusion'); await e.rep.typer(r.id, 'B', 'calcul');
    const f = await monde(e.idb);
    expect(f.rep.dernieres().get('q1')!.e).toEqual({ A: 'confusion', B: 'calcul' });
    await f.rep.typer(r.id, 'A', null); await f.rep.typer(r.id, 'B', null);
    expect(f.rep.dernieres().get('q1')!.e).toBeUndefined();
  });
  it('appuis rapprochés : aucun perdu', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!;
    await Promise.all([...'ABCDE'].map((l) => e.rep.cocher(s.id, 'q1', l)));
    expect((await monde(e.idb)).rep.seance(s.id)!.cas.q1!.c).toBe('ABCDE');
  });
  it('« Pas encore vu » : la question sort sans compter ; à la dernière place, la question d\'avant', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!;
    await e.rep.cocher(s.id, 'q1', 'A'); await e.rep.cocher(s.id, 'q2', 'B'); await e.rep.cocher(s.id, 'q3', 'E'); await e.rep.aller(s.id, 2);
    await e.rep.pasEncoreVu(s.id, 'q3', ['l1']);
    expect([e.rep.seance(s.id)!.qs, e.rep.seance(s.id)!.i, e.rep.pasVue('q3')!.l]).toEqual([['q1', 'q2'], 1, ['l1']]);
    await e.rep.finir(s.id);
    expect(e.rep.toutes().map((r) => r.question)).toEqual(['q1', 'q2']);
    expect((await monde(e.idb)).rep.pasVue('q3')).toBeDefined();
  });
  it('temps : app ouverte seulement, 5 minutes au plus par action', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!;
    e.rep.reperer(); e.t += 60_000; await e.rep.cocher(s.id, 'q1', 'A');
    e.t += 30_000; e.rep.suspendre(); e.t += 3_600_000; e.rep.reperer(); e.t += 3_600_000;
    await e.rep.finir(s.id);
    expect(e.rep.seance(s.id)!.ms).toBe(60_000 + 30_000 + 300_000);
  });
  it('temps resté en réserve en quittant une séance : il ne passe pas dans une autre', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart))!, z = (await e.rep.commencer(depart))!;
    e.rep.entrer(s.id); e.rep.reperer(); e.t += 60_000; e.rep.suspendre();
    e.rep.entrer(z.id); e.rep.reperer(); e.t += 10_000; await e.rep.cocher(z.id, 'q1', 'A');
    expect(e.rep.seance(z.id)!.ms).toBe(10_000);
  });
  it('réponses pas encore lues : commencer est refusé, la séance déjà ouverte n\'est pas écrasée', async () => {
    const e = await monde(), s = (await e.rep.commencer(depart, 'fixe'))!;
    await e.rep.cocher(s.id, 'q1', 'A');
    const b = await monde(e.idb);
    b.rep.charge = false;
    await expect(b.rep.commencer(depart, 'fixe')).rejects.toThrow('pas encore lues');
    await b.rep.recharger();
    expect(b.rep.seance('fixe')!.cas.q1!.c).toBe('A');
  });
  it('une séance sans question ne commence pas ; un même identifiant rend la même séance', async () => {
    const e = await monde();
    expect(await e.rep.commencer({ ...depart, questions: [] })).toBeNull();
    const a = await e.rep.commencer(depart, 'x');
    await e.rep.cocher('x', 'q1', 'A');
    expect((await e.rep.commencer(depart, 'x'))!.cas.q1!.c).toBe('A');
    expect(a!.id).toBe('x');
  });
});
