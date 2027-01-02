// Étape 15, le pense-bête : mes notes (domain/postit.ts, services/postit.ts). Textes inventés.
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { couleurSuivante, dateEnGras, lireNote, LONGUEUR_NOTE, type Note } from '../src/domain/postit';
import { BaseLocale, type Op } from '../src/services/base';
import { CHANGE_NOTE, Notes } from '../src/services/postit';
import { agir, jeu, Monde } from './aides/monde';

async function monde() {
  const base = new BaseLocale('t', new IDBFactory());
  await base.ouvrir();
  const e = { ecrit: true, panne: false, t: 1000, n: 0, file: Promise.resolve() as Promise<unknown> };
  const ouvrir = async (): Promise<Notes> => {
    const notes = new Notes({ lire: async (id) => (await base.lire('reglages', id))?.valeur,
      ecrire: async (ops: Op[]) => { if (e.panne) throw new Error('iPad plein'); await base.ecrire(ops); },
      enFile: (f) => { const p = e.file.then(f, f); e.file = p.catch(() => undefined); return p; },
      corbeille: () => base.lireTout('corbeille'), peutEcrire: () => e.ecrit, horloge: () => (e.t += 1000), identifiant: () => `n${++e.n}`, notifier: () => undefined });
    notes.charger(await base.lireTout('reglages'));
    return notes;
  };
  return Object.assign(e, { base, ouvrir });
}
const textes = (l: Note[]): string[] => l.map((n) => n.texte);

describe('mes notes', () => {
  it('ajouter : la nouvelle arrive en premier, les couleurs tournent, tout revient à la réouverture', async () => {
    const e = await monde(), t = await e.ouvrir();
    for (const x of ['un', 'deux', 'trois', 'quatre', 'cinq']) await t.ajouter(x, null);
    const apres = (await e.ouvrir()).toutes();
    expect(textes(apres)).toEqual(['cinq', 'quatre', 'trois', 'deux', 'un']);
    expect(apres.map((n) => n.couleur)).toEqual([0, 3, 2, 1, 0]);
  });
  it('texte vide ou fait d\'espaces : rien n\'est ajouté ; 140 signes au plus', async () => {
    const e = await monde(), t = await e.ouvrir();
    expect([await t.ajouter('', null), await t.ajouter('   ', null)]).toEqual([null, null]);
    await expect(t.ajouter('x'.repeat(LONGUEUR_NOTE + 1), null)).rejects.toThrow('140');
    expect((await t.ajouter('x'.repeat(LONGUEUR_NOTE), null))!.texte).toHaveLength(140);
  });
  it('modifier : texte et jour ; place, couleur et date de création gardées', async () => {
    const e = await monde(), t = await e.ouvrir();
    const a = (await t.ajouter('a', null))!;
    await t.ajouter('b', null);
    await t.modifier(a, 'a changé', 20000);
    const [b, la] = (await e.ouvrir()).toutes();
    expect([b!.texte, la]).toEqual(['b', { ...a, texte: 'a changé', jour: 20000 }]);
  });
  it('« Fait » : à la corbeille, gardée sous « Faites » ; « Remettre » la rend en premier, en une seule écriture', async () => {
    const e = await monde(), t = await e.ouvrir();
    const a = (await t.ajouter('a', null))!;
    await t.ajouter('b', null);
    const cle = (await t.faite(a))!;
    expect([textes(t.toutes()), textes((await t.faites()).map((x) => x.note))]).toEqual([['b'], ['a']]);
    expect(await t.remettre(cle)).toBe(true);
    const apres = await e.ouvrir();
    expect([textes(apres.toutes()), await apres.faites()]).toEqual([['a', 'b'], []]);
    expect(await t.remettre(cle)).toBe(false); // deux appuis : une seule fois
  });
  it('enregistrement refusé : l\'erreur remonte, rien ne change', async () => {
    const e = await monde(), t = await e.ouvrir();
    const a = (await t.ajouter('a', null))!;
    e.panne = true;
    await expect(t.ajouter('b', null)).rejects.toThrow('plein');
    await expect(t.modifier(a, 'c', null)).rejects.toThrow('plein');
    await expect(t.faite(a)).rejects.toThrow('plein');
    expect(textes(t.toutes())).toEqual(['a']);
  });
  it('changée ailleurs ou lecture seule : rien n\'est écrit', async () => {
    const e = await monde(), t = await e.ouvrir();
    const a = (await t.ajouter('a', null))!;
    const autre = await e.ouvrir();
    await autre.modifier(a, 'a2', null);
    await expect(t.modifier(a, 'a3', null)).rejects.toThrow(CHANGE_NOTE);
    await expect(t.faite(a)).rejects.toThrow(CHANGE_NOTE);
    e.ecrit = false;
    expect([await t.ajouter('b', null), await t.faite(a)]).toEqual([null, null]);
    expect(textes((await e.ouvrir()).toutes())).toEqual(['a2']);
  });
  it('mon ordre : toutes les notes déplacées en une seule écriture, gardé à la réouverture ; refusé, rien ne change', async () => {
    const e = await monde(), t = await e.ouvrir();
    for (const x of ['a', 'b', 'c']) await t.ajouter(x, null); // à l'écran : c, b, a
    const id = (x: string): string => t.toutes().find((n) => n.texte === x)!.id, voulu = [id('a'), id('c'), id('b')];
    e.panne = true;
    await expect(t.ordonner(voulu)).rejects.toThrow('plein');
    expect(textes(t.toutes())).toEqual(['c', 'b', 'a']);
    e.panne = false;
    await t.ordonner(voulu);
    expect([textes(t.toutes()), textes((await e.ouvrir()).toutes())]).toEqual([['a', 'c', 'b'], ['a', 'c', 'b']]);
    await t.ajouter('d', null);
    expect(textes(t.toutes())).toEqual(['d', 'a', 'c', 'b']);
  });
  it('ligne illisible : ignorée, jamais effacée', async () => {
    const e = await monde(), valeur = { texte: 12, jour: null };
    await e.base.ecrire([{ store: 'reglages', put: { id: 'postit:x', valeur } }]);
    const t = await e.ouvrir();
    await t.ajouter('a', null);
    expect([textes(t.toutes()), await e.base.lire('reglages', 'postit:x')]).toEqual([['a'], { id: 'postit:x', valeur }]);
    expect(lireNote({ id: 'tutorat:1', valeur: { texte: 'a', jour: null, cree: 1, couleur: 0, rang: 0 } })).toBeNull();
    expect(lireNote({ id: 'postit:1', valeur: { texte: 'a', jour: null, cree: 1, couleur: 4, rang: 0 } })).toBeNull();
  });
  it('couleur : celle qui suit la dernière note créée, faites comprises ; date du jour ou passée en gras', () => {
    const n = (cree: number, couleur: number, jour: number | null = null): Note => ({ id: String(cree), texte: 'a', jour, cree, couleur, rang: 0 });
    expect([couleurSuivante([]), couleurSuivante([n(2, 3), n(1, 1)])]).toEqual([0, 0]);
    expect([dateEnGras(n(1, 0, 9), 10), dateEnGras(n(1, 0, 10), 10), dateEnGras(n(1, 0, 11), 10), dateEnGras(n(1, 0), 10)]).toEqual([true, true, false, false]);
  });
  it('sauvegarde puis restauration : notes et notes faites reviennent sur un autre appareil', async () => {
    const m = new Monde(), a = m.contexte('A'), valeur = { texte: 'a', jour: 20000, cree: 1, couleur: 2, rang: -3 };
    await agir(a, [...jeu(2), { store: 'reglages', put: { id: 'postit:a', valeur } }, { store: 'reglages', put: { id: 'postit:b', valeur } }] as never);
    await agir(a, [{ vers: 'corbeille', magasin: 'reglages', id: 'postit:b', date: m.ms }] as never);
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    expect(await b.base.lire('reglages', 'postit:a')).toEqual({ id: 'postit:a', valeur });
    expect(await b.base.lire('corbeille', 'reglages:postit:b')).toMatchObject({ magasin: 'reglages', enregistrement: { valeur } });
  });
});
