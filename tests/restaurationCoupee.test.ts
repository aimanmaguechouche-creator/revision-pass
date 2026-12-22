// Restauration coupée avant (ou pendant) l'envoi de ses fichiers, pendant que l'autre appareil envoie (audit du 22/12/2026, n° 7) : la version
// du Drive est copiée avant d'être écrasée, la restauration passe au-dessus d'elle, et l'appareil n'est jamais bloqué ensuite.
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { agir, ids, jeu, Monde, type Contexte } from './aides/monde';

const dansUneCopie = (m: Monde, id: string): boolean => [...m.drive.fichiers.values()].some((f) => f.appProperties.ty === 'copie-fichier' && gunzipSync(f.contenu!).toString().includes(`"${id}"`));
const surLeDrive = (m: Monde, id: string): boolean => m.drive.courants().some((f) => gunzipSync(f.contenu!).toString().includes(`"${id}"`));
const reponse = (id: string) => [{ store: 'reponses', put: { id, question: 'q0' } }];
const securites = async (c: Contexte): Promise<string[]> => (await c.sauv.listerCopies()).filter((x) => x.genre === 'securite').map((x) => x.nom);
// Coupe le réseau de `c` à partir du n-ième fichier de sauvegarde envoyé (les copies, elles, passent).
const couperApres = (m: Monde, c: Contexte, n: number): void => {
  let faits = 0;
  c.fetchHook = async (url, i, suite) => {
    if (i?.method === 'PATCH' && m.drive.courants().some((f) => url.includes(f.id)) && faits++ >= n) throw new TypeError('coupé');
    return suite();
  };
};
const etat = (c: Contexte): unknown => [c.sauv.phase, c.sauv.blocage, c.sauv.enAttente, c.sauv.meta!.restaurationEnCours];
const TRANQUILLE = ['pret', null, 0, null];

// A et B à jour ; A a `retard` modifications pas envoyées, restaure « depart » (sans « avant »), coupé avant le premier fichier. B envoie
// ensuite `envois` fois.
async function coupee(envois: number, retard = 0): Promise<{ m: Monde; a: Contexte; b: Contexte }> {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  const b = m.contexte('B');
  await b.sauv.demarrer();
  await b.sauv.restaurerProposition();
  await a.sauv.creerCopieNommee('depart');
  const depart = (await a.sauv.listerCopies()).find((x) => x.genre === 'nommee')!.id;
  await agir(a, reponse('avant'));
  await a.sauv.envoyerMaintenant();
  await b.sauv.reprendre();
  for (let k = 0; k < retard; k++) await agir(a, reponse(`retardA${k}`));
  couperApres(m, a, 0);
  expect(await a.sauv.restaurerCopie(depart)).toBe(true);
  expect(a.sauv.message).toMatch(/pas encore sur ton Drive/);
  a.fetchHook = null;
  for (let k = 0; k < envois; k++) { await agir(b, reponse(`travailB${k}`)); await b.sauv.envoyerMaintenant(); }
  return { m, a, b };
}

describe('l\'autre appareil a envoyé entre-temps', () => {
  for (const envois of [1, 3]) it(`${envois} envoi(s) : sa version est copiée, puis la restauration arrive sur le Drive et chez lui`, async () => {
    const { m, a, b } = await coupee(envois);
    expect(surLeDrive(m, 'travailB0')).toBe(true);
    await a.sauv.reprendre();
    for (let k = 0; k < envois; k++) expect(dansUneCopie(m, `travailB${k}`)).toBe(true);
    expect([surLeDrive(m, 'travailB0'), surLeDrive(m, 'avant')]).toEqual([false, false]);
    expect(etat(a)).toEqual(TRANQUILLE);
    await b.sauv.reprendre();
    expect(await ids(b, 'reponses')).toEqual(await ids(a, 'reponses')); // il voit la restauration, même s'il avait envoyé plusieurs fois
    expect(etat(b)).toEqual(TRANQUILLE);
    // La copie se restaure vraiment.
    const copie = (await b.sauv.listerCopies()).find((x) => x.genre === 'securite' && /restauration en attente/.test(x.nom))!;
    expect(await b.sauv.restaurerCopie(copie.id)).toBe(true);
    expect(await ids(b, 'reponses')).toContain('travailB0');
  });
  it('modification faite après la restauration, avant sa reprise : gardée, elle aussi', async () => {
    const { m, a, b } = await coupee(2);
    await agir(a, reponse('apres'));
    await a.sauv.reprendre();
    await b.sauv.reprendre();
    for (const c of [a, b]) expect([await ids(c, 'reponses').then((l) => l.includes('apres')), etat(c)]).toEqual([true, TRANQUILLE]);
    expect([surLeDrive(m, 'apres'), dansUneCopie(m, 'travailB1')]).toEqual([true, true]);
  });
  for (const panne of ['réseau', 'refus'] as const) it(`copie impossible (${panne}) : rien n'est écrasé, l'écran le dit, et la restauration reprend plus tard`, async () => {
    const { m, a } = await coupee(1);
    m.drive.avant.push((r) => (!(r.url.pathname.endsWith('/copy') || (r.methode === 'POST' && /Copie|copie/.test(new TextDecoder().decode(r.corps)))) ? undefined
      : panne === 'réseau' ? 'reseau' : new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'cannotCopyFile' }] } }), { status: 403 })));
    await a.sauv.reprendre();
    expect([surLeDrive(m, 'travailB0'), a.sauv.meta!.restaurationEnCours?.restants.length]).toEqual([true, 3]);
    expect(a.sauv.message).toMatch(/restauration.*pas encore.*rien n'est écrasé/i);
    m.drive.avant = [];
    if (a.sauv.blocage) await a.sauv.reessayer(); else await a.sauv.reprendre();
    expect([surLeDrive(m, 'travailB0'), dansUneCopie(m, 'travailB0')]).toEqual([false, true]);
    expect([etat(a), a.sauv.message]).toEqual([TRANQUILLE, '']);
  });
});

// Trouvé en relisant `finirRestauration` : les cartes changées après une restauration à moitié envoyée étaient notées « déjà envoyées ».
for (const quand of ['avant la reprise', 'pendant la reprise'] as const) it(`restauration coupée après son premier fichier, carte ajoutée ${quand} : elle arrive bien sur le Drive`, async () => {
  const { m, a, b } = await coupee(0);
  couperApres(m, a, 1);
  await a.sauv.reprendre();
  expect(a.sauv.meta!.restaurationEnCours!.restants).toEqual(['traits', 'progression']);
  a.fetchHook = null;
  const carte = [{ store: 'flashcards', put: { id: 'carteApres', r: 'x', v: 'y' } }];
  if (quand === 'avant la reprise') await agir(a, carte);
  else {
    let fait = false;
    a.fetchHook = async (_u, i, suite) => { const r = await suite(); if (!fait && i?.method === 'PATCH') { fait = true; await agir(a, carte); } return r; };
  }
  for (let k = 0; k < 2; k++) await a.sauv.reprendre();
  expect([surLeDrive(m, 'carteApres'), etat(a)]).toEqual([true, TRANQUILLE]);
  await b.sauv.reprendre();
  expect([(await ids(b, 'flashcards')).includes('carteApres'), etat(b)]).toEqual([true, TRANQUILLE]);
});

it('personne n\'a envoyé entre-temps : pas de copie en double à la reprise', async () => {
  const { a } = await coupee(0);
  const avant = await securites(a);
  await a.sauv.reprendre();
  expect([await securites(a), etat(a)]).toEqual([avant, TRANQUILLE]);
});

// Blocage « intégrité » (envoyée au-dessus de la locale) : la restauration coupée repartait après que le conflit avait été tranché.
describe('app rouverte : le conflit est proposé, puis tranché', () => {
  for (const choix of ['drive', 'local'] as const) for (const [envois, retard] of [[1, 0], [3, 0], [1, 3]] as const) it(`« ${choix} » après ${envois} envoi(s) de l'autre, ${retard} modification(s) en retard ici : plus de restauration en attente, aucun blocage, rien de perdu`, async () => {
    const x = await coupee(envois, retard);
    const { m, b } = x;
    const a = m.recharger(x.a);
    await a.sauv.demarrer();
    expect(a.sauv.phase).toBe('conflit');
    await a.sauv.resoudreConflit(choix);
    await agir(a, reponse('suite'));
    await a.sauv.envoyerMaintenant();
    expect(etat(a)).toEqual(TRANQUILLE);
    await b.sauv.reprendre();
    expect(etat(b)).toEqual(TRANQUILLE);
    expect(await ids(b, 'reponses')).toEqual(await ids(a, 'reponses'));
    expect((await ids(a, 'reponses')).includes('travailB0')).toBe(choix === 'drive');
    expect([surLeDrive(m, 'suite'), dansUneCopie(m, 'travailB0')]).toEqual([true, true]);
  });
});
