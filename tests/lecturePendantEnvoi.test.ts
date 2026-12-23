// La sauvegarde du Drive est remplacée par l'autre appareil PENDANT que celui-ci la lit (trouvé le 22/12/2026 en rejouant les parties au hasard) :
// un mélange d'ancien et de nouveau n'est jamais pris pour la dernière version, sinon l'envoi suivant écrasait la fin sans question ni copie.
import { describe, expect, it } from 'vitest';
import { agir, ids, jeu, Monde, type Contexte } from './aides/monde';

const reponse = (id: string) => ({ store: 'reponses' as const, put: { id, question: 'q0' } });
const carte = (id: string) => ({ store: 'flashcards' as const, put: { id, r: 'r', v: 'v' } });
const telecharge = (u: string): boolean => /alt=media/.test(u);

// B lit la version N ; à son `k`-ième téléchargement, A envoie N+1 (une carte et une réponse), arrêté juste avant son dernier fichier.
async function croise(k: number, enAttenteSurB = false): Promise<{ a: Contexte; b: Contexte; finirA: () => Promise<void> }> {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  const b = m.contexte('B');
  await b.sauv.demarrer();
  await b.sauv.restaurerProposition();
  await agir(a, [carte('c1')]);
  await a.sauv.envoyerMaintenant();
  if (enAttenteSurB) await agir(b, [reponse('deB')]);
  let ouvrir = (): void => undefined;
  const porte = new Promise<void>((ok) => { ouvrir = ok; });
  let envoiA: Promise<unknown> = Promise.resolve();
  let n = 0;
  b.fetchHook = async (u, _i, suite) => {
    if (telecharge(u) && ++n === k) {
      await agir(a, [carte('c2'), reponse('derniere')]);
      await new Promise<void>((arrive) => {
        const progression = a.sauv.meta!.idsDrive.progression!;
        a.fetchHook = async (ua, i, s) => { if (i?.method === 'PATCH' && ua.includes(progression)) { arrive(); await porte; } return s(); };
        envoiA = a.sauv.envoyerMaintenant();
      });
    }
    return suite();
  };
  await b.sauv.reprendre();
  b.fetchHook = null;
  return { a, b, finirA: async () => { ouvrir(); await envoiA; a.fetchHook = null; } };
}

describe('lecture du Drive pendant l\'envoi de l\'autre appareil', () => {
  for (const k of [1, 2, 3]) it(`remplacée au téléchargement n° ${k} : B ne se croit jamais à jour, puis reçoit tout`, async () => {
    const { a, b, finirA } = await croise(k);
    await finirA();
    expect(a.sauv.enAttente).toBe(0);
    expect(b.sauv.blocage).toBeNull(); // jamais « abîmé » à tort
    await b.sauv.reprendre();
    expect(await ids(b, 'reponses')).toContain('derniere');
    await agir(b, [reponse('deB')]);
    await b.sauv.envoyerMaintenant();
    await a.sauv.reprendre();
    for (const c of [a, b]) {
      expect(await ids(c, 'reponses')).toEqual(expect.arrayContaining(['derniere', 'deB']));
      expect(await ids(c, 'flashcards')).toEqual(expect.arrayContaining(['c1', 'c2']));
      expect([c.sauv.phase, c.sauv.blocage, c.sauv.enAttente]).toEqual(['pret', null, 0]);
    }
  });
  it('avec une modification en attente sur B : le choix proposé montre la version entière de A', async () => {
    const { a, b, finirA } = await croise(1, true);
    await finirA();
    for (let k = 0; k < 2 && b.sauv.phase !== 'conflit'; k++) await b.sauv.reprendre();
    expect(b.sauv.phase).toBe('conflit');
    await b.sauv.resoudreConflit('drive');
    await b.sauv.reprendre();
    expect(await ids(b, 'reponses')).toEqual(await ids(a, 'reponses'));
    expect(await ids(b, 'reponses')).toContain('derniere');
  });
});

it('envoi lent mais toujours en cours : jamais pris pour celui d\'un appareil disparu', async () => {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  const b = m.contexte('B');
  await b.sauv.demarrer();
  await b.sauv.restaurerProposition();
  await agir(a, [carte('c1'), reponse('derniere')]);
  // Entre chaque fichier envoyé par A, B regarde deux fois le Drive.
  a.fetchHook = async (_u, i, suite) => {
    const r = await suite();
    if (i?.method === 'PATCH' && a.sauv.meta!.revisionEnvoyee < a.sauv.meta!.revisionLocale) for (let k = 0; k < 2; k++) await b.sauv.reprendre();
    return r;
  };
  await a.sauv.envoyerMaintenant();
  a.fetchHook = null;
  await b.sauv.reprendre();
  expect(await ids(b, 'reponses')).toContain('derniere');
  await agir(b, [reponse('deB')]);
  await b.sauv.envoyerMaintenant();
  await a.sauv.reprendre();
  for (const c of [a, b]) expect(await ids(c, 'reponses')).toEqual(expect.arrayContaining(['derniere', 'deB']));
});
