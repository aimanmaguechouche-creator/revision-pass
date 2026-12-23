// Un seul fichier de la sauvegarde long à partir (audit du 23/12/2026, n° 1) : l'autre appareil comptait ses lectures du Drive, pas le temps. Il
// prenait l'envoi incomplet avec son dernier numéro, ne voyait jamais sa fin, et l'écrasait sans copie ni question.
import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { agir, ids, jeu, Monde, type Contexte } from './aides/monde';

const reponse = (id: string) => ({ store: 'reponses' as const, put: { id, question: 'q0' } });
const carte = (id: string) => ({ store: 'flashcards' as const, put: { id, r: 'r', v: 'v' } });
const MINUTE = 60_000;

// A a commencé un envoi (une carte et une réponse) : tout est arrivé, sauf la progression, encore en route.
async function envoiEnRoute(): Promise<{ m: Monde; a: Contexte; b: Contexte; fin: (r: 'arrive' | 'coupe') => Promise<void> }> {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  const b = m.contexte('B');
  await b.sauv.demarrer();
  await b.sauv.restaurerProposition();
  await agir(a, [carte('c2'), reponse('derniere')]);
  let ouvrir = (_: 'arrive' | 'coupe'): void => undefined;
  const porte = new Promise<'arrive' | 'coupe'>((ok) => { ouvrir = ok; });
  let envoi: Promise<unknown> = Promise.resolve();
  await new Promise<void>((arrive) => {
    const progression = a.sauv.meta!.idsDrive.progression!;
    a.fetchHook = async (u, i, suite) => {
      if (i?.method !== 'PATCH' || !u.includes(progression)) return suite();
      a.fetchHook = null; // seulement ce premier essai
      arrive();
      if ((await porte) === 'coupe') throw new TypeError('coupé');
      return suite();
    };
    envoi = a.sauv.envoyerMaintenant();
  });
  return { m, a, b, fin: async (r) => { ouvrir(r); await envoi; } };
}
const partout = (m: Monde, id: string): boolean => [...m.drive.fichiers.values()].some((f) => f.contenu && gunzipSync(f.contenu).toString('utf8').includes(`"${id}"`));

describe('envoi long d\'un seul fichier', () => {
  it('l\'autre appareil regarde dix fois en cinq minutes : il attend, puis reçoit la fin', async () => {
    const { m, a, b, fin } = await envoiEnRoute();
    for (let k = 0; k < 10; k++) { m.ms += MINUTE / 2; await b.sauv.reprendre(); }
    expect(await ids(b, 'flashcards')).not.toContain('c2'); // jamais un mélange
    await fin('arrive');
    await b.sauv.reprendre();
    expect(await ids(b, 'reponses')).toContain('derniere');
    await agir(b, [reponse('deB')]);
    await b.sauv.envoyerMaintenant();
    await a.sauv.reprendre();
    for (const c of [a, b]) {
      expect(await ids(c, 'reponses')).toEqual(expect.arrayContaining(['derniere', 'deB']));
      expect([c.sauv.phase, c.sauv.blocage, c.sauv.enAttente]).toEqual(['pret', null, 0]);
    }
  });

  // iPad verrouillé pendant l'envoi : l'essai suivant ne part qu'au retour, une heure plus tard. Entre-temps, l'autre appareil a continué sans lui.
  for (const travailB of [true, false]) it(`appareil endormi une heure en plein envoi, ${travailB ? 'l\'autre a travaillé' : 'l\'autre a seulement lu'} : rien n'est écrasé en silence`, async () => {
    const { m, a, b, fin } = await envoiEnRoute();
    for (let k = 0; k < 6; k++) { m.ms += 10 * MINUTE; await b.sauv.reprendre(); }
    expect(b.sauv.phase).toBe('pret');
    if (travailB) { await agir(b, [reponse('deB')]); await b.sauv.envoyerMaintenant(); expect(b.sauv.enAttente).toBe(0); }
    await fin('coupe');
    for (let k = 0; k < 4 && a.sauv.phase !== 'conflit'; k++) await a.sauv.reprendre();
    if (travailB) {
      expect(a.sauv.phase).toBe('conflit'); // le choix m'est demandé, après copie des deux versions
      await a.sauv.resoudreConflit('drive');
    }
    await b.sauv.reprendre();
    await a.sauv.reprendre();
    if (travailB) for (const c of [a, b]) expect(await ids(c, 'reponses')).toContain('deB');
    else for (const c of [a, b]) expect(await ids(c, 'reponses')).toContain('derniere');
    expect(partout(m, 'derniere')).toBe(true); // sur le Drive ou dans une copie de sécurité
    for (const c of [a, b]) expect([c.sauv.phase, c.sauv.blocage, c.sauv.enAttente]).toEqual(['pret', null, 0]);
  });

  it('l\'autre a envoyé sa version pendant qu\'un premier fichier restait en route : elle n\'est pas recouverte au réveil', async () => {
    const { m, a, b, fin } = await envoiEnRoute();
    await fin('arrive');
    await b.sauv.reprendre();
    await agir(a, [carte('c3')]);
    let coupe = true;
    a.fetchHook = async (u, i, suite) => {
      if (!coupe || i?.method !== 'PATCH') return suite();
      coupe = false;
      m.ms += 60 * MINUTE; // endormi dès le premier fichier
      await agir(b, [reponse('deB')]);
      await b.sauv.envoyerMaintenant();
      throw new TypeError('coupé');
    };
    await a.sauv.envoyerMaintenant();
    await a.sauv.reprendre();
    expect(a.sauv.phase).toBe('conflit');
    expect(partout(m, 'deB')).toBe(true);
  });
});

describe('appareil vraiment disparu en plein envoi', () => {
  it('l\'autre continue sans lui au bout de dix minutes, même si l\'app est refermée à chaque fois', async () => {
    const { m, b } = await envoiEnRoute();
    let c = b;
    await agir(c, [reponse('deB')]);
    for (let k = 0; k < 5; k++) { // cinq ouvertures d'une minute
      c = m.recharger(c);
      await c.sauv.demarrer();
      m.ms += MINUTE;
      await c.sauv.reprendre();
      expect(['pret', 'attente-serie']).toContain(c.sauv.phase);
      expect(c.sauv.enAttente).toBeGreaterThan(0);
    }
    m.ms += 10 * MINUTE;
    c = m.recharger(c);
    await c.sauv.demarrer();
    expect(c.sauv.phase).toBe('conflit'); // mes changements et ce qui était arrivé : le choix m'est demandé, plus d'attente
    await c.sauv.resoudreConflit('local');
    expect([c.sauv.phase, c.sauv.blocage, c.sauv.enAttente]).toEqual(['pret', null, 0]);
    expect(await ids(c, 'reponses')).toContain('deB');
  });
  it('une fois sa série lue, il n\'est plus attendu : mes modifications partent tout de suite', async () => {
    const { m, b } = await envoiEnRoute();
    await b.sauv.reprendre();
    m.ms += 11 * MINUTE;
    await b.sauv.reprendre();
    expect(await ids(b, 'flashcards')).toContain('c2');
    await agir(b, [reponse('deB')]);
    await b.sauv.envoyerMaintenant();
    expect([b.sauv.phase, b.sauv.blocage, b.sauv.enAttente]).toEqual(['pret', null, 0]);
  });
});

// Trouvé en rejouant les parties au hasard à deux appareils : l'autre a envoyé sa version entre ma lecture du Drive et mon essai suivant.
describe('l\'autre appareil a envoyé sa version pendant que mon essai restait en route', () => {
  it('ma dernière demande était arrivée, sa réponse perdue : l\'essai suivant ne recouvre pas ce que l\'autre a envoyé depuis', async () => {
    const { m, a, b, fin } = await envoiEnRoute();
    await fin('arrive');
    await b.sauv.reprendre();
    await agir(a, [reponse('deA')]);
    const progression = a.sauv.meta!.idsDrive.progression!;
    let premier = true;
    a.fetchHook = async (u, i, suite) => {
      if (!premier || i?.method !== 'PATCH' || !u.includes(progression)) return suite();
      premier = false;
      await suite(); // arrivée, mais A ne le sait pas
      m.ms += 2 * MINUTE;
      await b.sauv.reprendre();
      await agir(b, [reponse('deB')]);
      await b.sauv.envoyerMaintenant();
      expect(b.sauv.enAttente).toBe(0);
      throw new TypeError('coupé');
    };
    await a.sauv.envoyerMaintenant();
    for (let k = 0; k < 3 && a.sauv.phase !== 'conflit'; k++) await a.sauv.reprendre();
    if (a.sauv.phase === 'conflit') await a.sauv.resoudreConflit('drive');
    await b.sauv.reprendre();
    await a.sauv.reprendre();
    for (const c of [a, b]) expect(await ids(c, 'reponses')).toEqual(expect.arrayContaining(['deA', 'deB']));
  });

  it('mon premier fichier part deux minutes après ma lecture du Drive : l\'autre a envoyé entre-temps, le choix m\'est demandé', async () => {
    const { m, a, b, fin } = await envoiEnRoute();
    await fin('arrive');
    await b.sauv.reprendre();
    const a2 = m.recharger(a); // l'app vient d'être ouverte : le fichier est vérifié avant d'être remplacé, et c'est là qu'elle s'endort
    await a2.sauv.demarrer();
    await agir(a2, [reponse('deA')]);
    let premier = true;
    a2.fetchHook = async (u, i, suite) => {
      const r = await suite();
      if (premier && (i?.method ?? 'GET') === 'GET' && /\/files\?/.test(u)) {
        premier = false;
        m.ms += 2 * MINUTE;
        await agir(b, [reponse('deB')]);
        await b.sauv.envoyerMaintenant();
      }
      return r;
    };
    await a2.sauv.envoyerMaintenant();
    for (let k = 0; k < 3 && a2.sauv.phase !== 'conflit'; k++) await a2.sauv.reprendre();
    expect(a2.sauv.phase).toBe('conflit');
    expect(partout(m, 'deB') && partout(m, 'deA')).toBe(true);
  });

  it('mon premier fichier est gros et lent : l\'autre voit déjà que j\'envoie, et attend', async () => {
    const { m, a, b, fin } = await envoiEnRoute();
    await fin('arrive');
    await b.sauv.reprendre();
    const gros = randomBytes(400_000).toString('base64');
    await agir(a, [{ store: 'flashcards', put: { id: 'grosse', r: 'r', v: gros } }, reponse('deA')]);
    const contenu = a.sauv.meta!.idsDrive.contenu!;
    let vu = 0;
    a.fetchHook = async (u, i, suite) => {
      if (i?.method === 'PATCH' && /upload/.test(u) && u.includes(contenu)) {
        vu++;
        m.ms += MINUTE; // une minute de Wi-Fi faible, pendant que l'autre travaille
        await agir(b, [reponse('deB')]);
        await b.sauv.envoyerMaintenant();
        expect(b.sauv.enAttente).toBeGreaterThan(0);
      }
      return suite();
    };
    await a.sauv.envoyerMaintenant();
    expect([vu, a.sauv.enAttente]).toEqual([1, 0]);
    await b.sauv.reprendre();
    expect(b.sauv.phase).toBe('conflit'); // rien n'a été écrasé : le choix m'est demandé, après copie des deux versions
    expect(partout(m, 'deA') && partout(m, 'deB')).toBe(true);
  });
});

it('appareil disparu juste après avoir annoncé son numéro : sa série est lue une fois, sans question à chaque modification', async () => {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  const b = m.contexte('B');
  await b.sauv.demarrer();
  await b.sauv.restaurerProposition();
  await agir(a, [reponse('derniere')]);
  let ecritures = 0;
  a.fetchHook = async (_u, i, suite) => { if (i?.method === 'PATCH' && ++ecritures > 1) throw new TypeError('coupé'); return suite(); };
  await a.sauv.envoyerMaintenant(); // seul le numéro du premier fichier est arrivé, puis plus rien
  for (let k = 0; k < 3; k++) { m.ms += 6 * MINUTE; await b.sauv.reprendre(); }
  await agir(b, [reponse('deB')]);
  await b.sauv.envoyerMaintenant();
  expect([b.sauv.phase, b.sauv.blocage, b.sauv.enAttente]).toEqual(['pret', null, 0]);
});
