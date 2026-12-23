// Copie de sécurité avant d'écraser quoi que ce soit (audit du 22/12/2026, n° 5 et 6) : ce que le Drive contient et que cet appareil n'a pas
// est copié aussi. Si une copie promise ne peut pas être faite, rien n'est écrasé et l'écran le dit.
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { agir, ids, jeu, Monde, type Contexte } from './aides/monde';

const dansUneCopie = (m: Monde, id: string): boolean => [...m.drive.fichiers.values()].some((f) => f.appProperties.ty === 'copie-fichier' && gunzipSync(f.contenu!).toString().includes(`"${id}"`));
const surLeDrive = (m: Monde, id: string): boolean => m.drive.courants().some((f) => gunzipSync(f.contenu!).toString().includes(`"${id}"`));
const reponse = (id: string) => [{ store: 'reponses', put: { id, question: 'q0' } }];
const securites = async (c: Contexte): Promise<string[]> => (await c.sauv.listerCopies()).filter((x) => x.genre === 'securite').map((x) => x.nom);
// Deux appareils à jour, une copie nommée « depart », puis l'autre appareil (B) envoie « travailB ».
async function deux(): Promise<{ m: Monde; a: Contexte; b: Contexte; depart: string }> {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(3));
  await a.sauv.demarrer();
  const b = m.contexte('B');
  await b.sauv.demarrer();
  await b.sauv.restaurerProposition();
  await a.sauv.creerCopieNommee('depart');
  const depart = (await a.sauv.listerCopies()).find((x) => x.genre === 'nommee')!.id;
  await agir(b, reponse('travailB'));
  await b.sauv.envoyerMaintenant();
  return { m, a, b, depart };
}
const refuserCopies = (m: Monde, quand: (nom: string) => boolean): void => void m.drive.avant.push((r) => (r.url.pathname.endsWith('/copy') || r.methode === 'POST') && r.corps.length && quand(new TextDecoder().decode(r.corps.slice(0, 400)))
  ? new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'cannotCopyFile' }] } }), { status: 403 }) : undefined);

describe('restaurer une copie sur un appareil en retard', () => {
  it('modifications non envoyées ici, envoi plus récent de l\'autre appareil : une copie de chacun', async () => {
    const { m, a, b, depart } = await deux();
    await agir(a, reponse('travailA')); // pas encore envoyée
    expect(await a.sauv.restaurerCopie(depart)).toBe(true);
    expect(dansUneCopie(m, 'travailA')).toBe(true);
    expect(dansUneCopie(m, 'travailB')).toBe(true);
    expect(await securites(a)).toHaveLength(2);
    // Les deux copies se restaurent vraiment.
    await b.sauv.reprendre();
    const duDrive = (await b.sauv.listerCopies()).find((x) => /version du Drive/.test(x.nom))!;
    expect(await b.sauv.restaurerCopie(duDrive.id)).toBe(true);
    expect(await ids(b, 'reponses')).toContain('travailB');
  });
  it('envoi de l\'autre appareil coupé en route : ce qui est arrivé sur le Drive est copié aussi', async () => {
    const { m, a, b, depart } = await deux();
    await agir(b, [{ store: 'flashcards', put: { id: 'carteB' } }]);
    let n = 0;
    b.fetchHook = async (_u, i, suite) => { if (i?.method && i.method !== 'GET' && ++n > 1) throw new TypeError('coupé'); return suite(); }; // seul « contenu » arrive
    await b.sauv.envoyerMaintenant();
    expect(await a.sauv.restaurerCopie(depart)).toBe(true);
    expect(dansUneCopie(m, 'travailB')).toBe(true);
    expect(dansUneCopie(m, 'carteB')).toBe(true);
  });
  it('appareil seul, modifications non envoyées : une seule copie, celle de cet appareil', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('depart');
    const depart = (await a.sauv.listerCopies()).find((x) => x.genre === 'nommee')!.id;
    await agir(a, reponse('travailA'));
    await a.sauv.restaurerCopie(depart);
    expect(await securites(a)).toHaveLength(1);
    expect(dansUneCopie(m, 'travailA')).toBe(true);
  });
  for (const laquelle of ['de cet appareil', 'du Drive'] as const) it(`copie ${laquelle} refusée par Google : rien n'est écrasé, ni ici ni sur le Drive, et l'écran le dit`, async () => {
    const { m, a, depart } = await deux();
    await agir(a, reponse('travailA'));
    refuserCopies(m, (nom) => /Avant restauration/.test(nom) && /version du Drive/.test(nom) === (laquelle === 'du Drive'));
    expect(await a.sauv.restaurerCopie(depart)).toBe(false);
    expect(await ids(a, 'reponses')).toContain('travailA');
    expect(surLeDrive(m, 'travailB')).toBe(true);
    expect(a.sauv.message).toMatch(/Rien n'a été changé\.$/);
  });
  it('dossier de sauvegardes dans la corbeille de Drive : refusé (la copie y serait aussi), avec le bouton pour l\'en sortir', async () => {
    const { m, a } = await deux();
    await a.sauv.reprendre();
    const texte = await a.sauv.exporterDonnees();
    await agir(a, reponse('travailA'));
    m.drive.parNom('Révision PASS — Sauvegardes')[0]!.trashed = true;
    expect(await a.sauv.importerDonnees(texte)).toBe(false);
    expect(await ids(a, 'reponses')).toContain('travailA');
    expect(a.sauv.message).toMatch(/corbeille.*Rien n'a été changé\.$/);
    expect(a.sauv.blocage?.action).toBe('sortir-corbeille');
    await a.sauv.sortirDeLaCorbeille();
    expect(await a.sauv.importerDonnees(texte)).toBe(true);
    expect(dansUneCopie(m, 'travailA')).toBe(true);
  });
});

describe('conflit : l\'écran promet une copie de sécurité des deux versions', () => {
  // B a envoyé « travailB », puis son envoi suivant est coupé après « contenu » : la série du Drive est incomplète.
  async function coupe(): Promise<Awaited<ReturnType<typeof deux>>> {
    const x = await deux();
    await agir(x.b, [{ store: 'flashcards', put: { id: 'carteB' } }]);
    let n = 0;
    x.b.fetchHook = async (_u, i, suite) => { if (i?.method && i.method !== 'GET' && ++n > 1) throw new TypeError('coupé'); return suite(); };
    await x.b.sauv.envoyerMaintenant();
    await agir(x.a, reponse('travailA'));
    return x;
  }
  // Une lecture toutes les 5 minutes : l'autre appareil est tenu pour disparu au bout de 10 minutes sans changement (audit du 23/12/2026, n° 1).
  const jusquAuConflit = async (m: Monde, c: Contexte): Promise<void> => { for (let k = 0; k < 5 && c.sauv.phase !== 'conflit' && !/pas encore pu être faite/.test(c.sauv.message); k++) { m.ms += 5 * 60_000; await c.sauv.reprendre(); } };
  it('envoi de l\'autre appareil coupé en route : la version du Drive a bien sa copie, et garder cet appareil n\'efface rien pour de bon', async () => {
    const { m, a } = await coupe();
    await jusquAuConflit(m, a);
    expect(a.sauv.phase).toBe('conflit');
    expect((await securites(a)).map((x) => /Version Drive/.test(x)).sort()).toEqual([false, true]);
    expect(dansUneCopie(m, 'travailB')).toBe(true);
    expect(dansUneCopie(m, 'travailA')).toBe(true);
    await a.sauv.resoudreConflit('local');
    for (let k = 0; k < 4 && a.sauv.enAttente; k++) await a.sauv.reprendre(); // l'autre appareil a encore le temps de finir son envoi
    expect(surLeDrive(m, 'travailA')).toBe(true);
    const drive = (await a.sauv.listerCopies()).find((x) => /Version Drive/.test(x.nom))!;
    expect((await a.sauv.apercuCopie(drive.id))?.comptes.reponses).toBe(10); // relue : elle contient « travailB »
  });
  for (const panne of ['refus', 'réseau'] as const) it(`copie impossible (${panne}) : pas de choix proposé, rien d'écrasé, l'écran le dit ; le choix vient ensuite`, async () => {
    const { m, a } = await coupe();
    if (panne === 'refus') refuserCopies(m, (nom) => /résolution du conflit/.test(nom));
    else m.drive.avant.push((r) => (r.methode === 'POST' ? 'reseau' : undefined));
    await jusquAuConflit(m, a);
    expect(a.sauv.phase).not.toBe('conflit');
    expect(a.sauv.message).toMatch(/copie de sécurité n'a pas encore pu être faite.*rien n'est écrasé/);
    expect(await ids(a, 'reponses')).toContain('travailA');
    expect(surLeDrive(m, 'travailB')).toBe(true);
    m.drive.avant = [];
    if (a.sauv.blocage) await a.sauv.reessayer();
    a.sauv.message = '';
    await jusquAuConflit(m, a);
    expect(a.sauv.phase).toBe('conflit');
    expect(a.sauv.message).toBe('');
    expect(dansUneCopie(m, 'travailB')).toBe(true);
  });
});

// Réponse écrite pendant que la restauration se prépare (la copie de sécurité est déjà faite, sans elle) : rien n'est remplacé.
describe('modification faite pendant la préparation d\'une restauration', () => {
  const pendant = (a: Contexte): void => {
    let fait = false;
    a.fetchHook = async (url, i, suite) => {
      const r = await suite();
      if (!fait && i?.method === 'POST' && /copy|upload/.test(url)) { fait = true; await agir(a, reponse('pendant')); }
      return r;
    };
  };
  const actions: [string, (a: Contexte, depart: string, texte: string) => Promise<boolean>][] = [
    ['restaurer une copie', (a, depart) => a.sauv.restaurerCopie(depart)],
    ['importer un fichier', (a, _d, texte) => a.sauv.importerDonnees(texte)],
  ];
  for (const [nom, action] of actions) it(`${nom} : rien n'est remplacé, l'écran le dit ; la deuxième fois, la réponse est dans la copie de sécurité`, async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    await a.sauv.creerCopieNommee('depart');
    const depart = (await a.sauv.listerCopies()).find((x) => x.genre === 'nommee')!.id;
    const texte = await a.sauv.exporterDonnees();
    await agir(a, reponse('avant'));
    pendant(a);
    expect(await action(a, depart, texte)).toBe(false);
    expect(await ids(a, 'reponses')).toEqual(expect.arrayContaining(['avant', 'pendant']));
    expect(a.sauv.message).toMatch(/modifications ont été faites pendant la préparation.*rien n'a été remplacé/);
    a.fetchHook = null;
    expect(await action(a, depart, texte)).toBe(true);
    expect(await ids(a, 'reponses')).not.toContain('pendant');
    expect(dansUneCopie(m, 'pendant')).toBe(true);
  });
});

// Trouvé par les parties au hasard à deux appareils (graine 1015) : B envoie, son envoi est coupé avant son dernier fichier, A lit ce qui est arrivé,
// puis B finit. La fin de B portait le même numéro : A la croyait déjà lue et l'écrasait, sans copie ni question.
describe('envoi coupé, lu par l\'autre appareil, puis terminé', () => {
  async function coupeAvantLaFin(): Promise<Awaited<ReturnType<typeof deux>>> {
    const x = await deux();
    await x.a.sauv.reprendre();
    await agir(x.b, [{ store: 'flashcards', put: { id: 'carteB' } }, ...reponse('finB')]); // « finB » est dans le dernier fichier
    let n = 0;
    x.b.fetchHook = async (_u, i, suite) => { if (i?.method && i.method !== 'GET' && ++n > 1) throw new TypeError('coupé'); return suite(); };
    await x.b.sauv.envoyerMaintenant();
    x.b.fetchHook = null;
    expect([surLeDrive(x.m, 'carteB'), surLeDrive(x.m, 'finB')]).toEqual([true, false]);
    return x;
  }
  const chacunSonTour = async (...l: Contexte[]): Promise<void> => { for (let k = 0; k < 4; k++) for (const c of l) { await c.sauv.reprendre(); if (c.sauv.phase === 'conflit') await c.sauv.resoudreConflit('local'); } };
  const quelquePart = async (m: Monde, id: string, ...l: Contexte[]): Promise<boolean> => dansUneCopie(m, id) || surLeDrive(m, id) || (await Promise.all(l.map((c) => ids(c, 'reponses')))).flat().includes(id);
  it('A sans rien en attente : il lit aussi la fin, et l\'a encore après son propre envoi', async () => {
    const { m, a, b } = await coupeAvantLaFin();
    for (let k = 0; k < 5; k++) { m.ms += 5 * 60_000; await a.sauv.reprendre(); } // attend, puis lit ce qui est arrivé
    expect(await ids(a, 'flashcards')).toContain('carteB');
    await b.sauv.reprendre(); // B finit son envoi
    expect(surLeDrive(m, 'finB')).toBe(true);
    await a.sauv.reprendre();
    expect(await ids(a, 'reponses')).toContain('finB');
    await agir(a, reponse('travailA'));
    await a.sauv.envoyerMaintenant();
    await b.sauv.reprendre();
    for (const id of ['finB', 'travailA', 'travailB']) for (const c of [a, b]) expect(await ids(c, 'reponses')).toContain(id);
  });
  it('conflit tranché par « garder cet appareil » avant la fin de l\'envoi de B : la fin de B n\'est pas écrasée sans copie', async () => {
    const { m, a, b } = await coupeAvantLaFin();
    await agir(a, reponse('travailA'));
    for (let k = 0; k < 6 && a.sauv.phase !== 'conflit'; k++) { m.ms += 5 * 60_000; await a.sauv.reprendre(); }
    expect(a.sauv.phase).toBe('conflit');
    await a.sauv.resoudreConflit('local');
    await b.sauv.reprendre(); // B finit son envoi avant que A ait envoyé le sien
    await chacunSonTour(a, b);
    for (const id of ['finB', 'travailA']) expect(await quelquePart(m, id, a, b)).toBe(true);
    for (const c of [a, b]) expect([c.sauv.phase, c.sauv.enAttente, c.sauv.blocage]).toEqual(['pret', 0, null]);
  });
});

// Relecture du lot : la copie de sécurité ne doit pas non plus enfermer. Un autre navigateur a coupé son tout premier envoi (un seul fichier sur
// le Drive), puis a disparu : importer mon fichier d'export est la seule sortie.
it('premier envoi d\'un autre navigateur resté coupé : l\'import passe, et ce qui était sur le Drive est copié', async () => {
  const ailleurs = new Monde().contexte('X');
  await agir(ailleurs, jeu(2, 'export-'));
  await ailleurs.sauv.demarrer();
  const texte = await ailleurs.sauv.exporterDonnees();
  const m = new Monde();
  const b = m.contexte('B');
  await agir(b, [...jeu(2), { store: 'flashcards', put: { id: 'carteB' } }]);
  b.fetchHook = async (_u, i, suite) => { if (i?.method && i.method !== 'GET' && m.drive.courants().length) throw new TypeError('coupé'); return suite(); };
  await b.sauv.demarrer();
  expect(m.drive.courants()).toHaveLength(1);
  const a = m.contexte('A');
  await a.sauv.demarrer();
  expect(await a.sauv.importerDonnees(texte)).toBe(true);
  expect(await ids(a, 'flashcards')).toContain('export-f0');
  expect([dansUneCopie(m, 'carteB'), surLeDrive(m, 'export-f0')]).toEqual([true, true]);
  expect(await securites(a)).toEqual([]); // copie incomplète : gardée sur le Drive, mais jamais proposée à la restauration
});
