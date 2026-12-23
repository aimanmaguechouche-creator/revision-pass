// Réponses du Drive coupées en route (audit du 22/12/2026, n° 8) : une panne de réseau comme une autre, jamais un arrêt de la sauvegarde ;
// et une création dont la réponse est perdue n'est jamais refaite sans avoir cherché le fichier.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClientDrive } from '../src/services/driveSauvegarde';
import type { Proprietes } from '../src/domain/sauvegarde';
import { FauxDrive, type Requete } from './aides/fauxDrive';
import { agir, ids, jeu, Monde, reponseCoupee } from './aides/monde';

const lecture = (u: unknown, i?: RequestInit): boolean => !i?.method || i.method === 'GET' ? /\/drive\/v3\/files/.test(String(u)) : false;

describe('réponse coupée pendant sa lecture', () => {
  for (const quoi of ['recherche', 'téléchargement'] as const) it(`${quoi} : réessayé tout de suite, sans aucun message`, async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    const b = m.contexte('B');
    await b.sauv.demarrer();
    await b.sauv.restaurerProposition();
    await agir(b, [{ store: 'reponses', put: { id: 'travailB', question: 'q0' } }]);
    await b.sauv.envoyerMaintenant();
    let n = 0;
    a.fetchHook = async (u, i, suite) => (lecture(u, i) && (quoi === 'téléchargement') === /alt=media/.test(u) && n++ === 0 ? reponseCoupee() : suite());
    await a.sauv.reprendre();
    expect(n).toBeGreaterThan(1);
    expect(a.sauv.blocage).toBeNull();
    expect(await ids(a, 'reponses')).toContain('travailB');
  });

  it('réseau mauvais pendant plusieurs essais : la sauvegarde attend, puis repart toute seule, sans « Réessayer »', async () => {
    const m = new Monde();
    const a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    a.fetchHook = async (u, i, suite) => (lecture(u, i) ? reponseCoupee() : suite());
    await agir(a, [{ store: 'reponses', put: { id: 'pendant', question: 'q0' } }]);
    await a.sauv.envoyerMaintenant();
    expect(a.sauv.blocage).toBeNull();
    expect(a.sauv.meta!.revisionEnvoyee).toBeLessThan(a.sauv.meta!.revisionLocale);
    a.fetchHook = null;
    await agir(a, [{ store: 'reponses', put: { id: 'apres', question: 'q0' } }]);
    m.avancer(0, 1);
    await a.sauv.reprendre();
    expect(a.sauv.meta!.revisionEnvoyee).toBe(a.sauv.meta!.revisionLocale);
  });

  it('pendant l\'ouverture de l\'app : l\'ouverture reprend toute seule', async () => {
    const m = new Monde();
    let a = m.contexte('A');
    await agir(a, jeu(3));
    await a.sauv.demarrer();
    a = m.recharger(a);
    a.fetchHook = async (u, i, suite) => (lecture(u, i) ? reponseCoupee() : suite());
    await a.sauv.demarrer();
    a.fetchHook = null;
    m.avancer(0, 1);
    await a.sauv.reprendre();
    expect([a.sauv.phase, a.sauv.blocage]).toEqual(['pret', null]);
  });
});

describe('client Drive seul', () => {
  afterEach(() => void vi.useRealTimers());
  function client(crochet: (u: string, i: RequestInit | undefined, suite: () => Promise<Response>) => Promise<Response>, dormir: () => Promise<void> = async () => undefined): { d: FauxDrive; c: ClientDrive } {
    const d = new FauxDrive();
    return { d, c: new ClientDrive({ jeton: () => 'j', dormir, fetch: (u, i) => crochet(String(u), i, () => d.fetch(u, i)) }, 'stable') };
  }

  it('quota : celui d\'un seul fichier (trop téléchargé) est distingué de la limite de demandes, qui touche tout le monde', async () => {
    for (const [raison, seul] of [['downloadQuotaExceeded', true], ['userRateLimitExceeded', false], ['rateLimitExceeded', false]] as const) {
      const { c } = client(async () => new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: raison }] } }), { status: 403 }));
      await expect(c.telecharger('x')).rejects.toMatchObject({ classe: 'passagere', statut: 403, fichierSeul: seul });
    }
  });
  it('réponse figée en route : coupée par le délai, puis réessayée', async () => {
    vi.useFakeTimers();
    let n = 0;
    const { d, c } = client(async (_u, i, suite) => (n++ === 0 ? reponseCoupee('fige', i) : suite()));
    d.ajouter({ name: 'x', id: 'X' });
    let fini = false;
    const p = c.chercher('name = \'x\'').then((l) => { fini = true; return l; });
    await vi.advanceTimersByTimeAsync(14_000);
    expect(fini).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect((await p).map((f) => f.id)).toEqual(['X']);
    expect(n).toBe(2);
  });
  it('gros fichier qui avance lentement : jamais coupé tant qu\'il avance, même au-delà du délai', async () => {
    vi.useFakeTimers();
    let n = 0;
    const { c } = client(async (_u, i) => {
      n++;
      return new Response(new ReadableStream({
        start(ctl) {
          i?.signal?.addEventListener('abort', () => ctl.error(new DOMException('aborted', 'AbortError')));
          for (let k = 1; k <= 10; k++) setTimeout(() => { ctl.enqueue(new Uint8Array([k])); if (k === 10) ctl.close(); }, k * 20_000);
        },
      }), { status: 200 });
    });
    const p = c.telecharger('X', 30_000);
    await vi.advanceTimersByTimeAsync(210_000);
    expect([...(await p)]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(n).toBe(1);
  });

  const petit = new Uint8Array([1, 2, 3]);
  const gros = new Uint8Array(9 * 1024 * 1024);
  const courant: Proprietes = { ed: 'stable', type: 'courant', fichier: 'contenu', rev: 4, fmt: 1 };
  const creations: [string, (c: ClientDrive) => Promise<{ id: string }>, (r: Requete) => boolean][] = [
    ['dossier', (c) => c.creerDossier('D', 'P', { ed: 'stable', type: 'copie', genre: 'jour', date: '2026-12-22' }), (r) => r.methode === 'POST'],
    ['petit fichier', (c) => c.envoyer({ id: null, nom: 'N', parent: 'P', octets: petit, props: courant }), (r) => r.methode === 'POST'],
    ['copie faite par Google', (c) => c.copier('SRC', 'N', 'P', { ed: 'stable', type: 'copie-fichier', fichier: 'contenu', rev: 4, fmt: 1 }), (r) => r.methode === 'POST'],
    ['gros fichier par morceaux', (c) => c.envoyer({ id: null, nom: 'N', parent: 'P', octets: gros, props: courant }), (r) => r.methode === 'PUT' && /^bytes \d+-9437183/.test(r.entetes['content-range'] ?? '')],
  ];
  for (const [nom, faire, vise] of creations) for (const perte of ['réponse jamais reçue', 'réponse coupée en route', 'erreur 503 après coup'] as const) it(`création (${nom}), ${perte} : un seul exemplaire sur le Drive`, async () => {
    const { d, c } = client((_u, _i, suite) => suite());
    d.ajouter({ name: 'source', id: 'SRC', appProperties: { app: 'pass', ed: 'stable', ty: 'courant' }, contenu: petit });
    let n = 0;
    d.apres.push((r) => {
      if (!vise(r) || n++ > 0) return undefined;
      return perte === 'réponse jamais reçue' ? 'reseau' : perte === 'réponse coupée en route' ? reponseCoupee() : new Response('{}', { status: 503 });
    });
    const avant = d.fichiers.size;
    const f = await faire(c);
    expect(d.fichiers.size).toBe(avant + 1);
    expect(d.fichiers.has(f.id)).toBe(true);
  });

  it('création jamais arrivée chez Google : refaite, une seule fois', async () => {
    const { d, c } = client((_u, _i, suite) => suite());
    let n = 0;
    d.avant.push((r) => (r.methode === 'POST' && n++ === 0 ? 'reseau' : undefined));
    await c.creerDossier('D', null, { ed: 'stable', type: 'dossier' });
    expect(d.parNom('D')).toHaveLength(1);
  });
  it('réponse perdue et recherche impossible : rien n\'est recréé à l\'aveugle', async () => {
    const { d, c } = client((_u, _i, suite) => suite());
    let perdue = false;
    d.apres.push((r) => { if (r.methode === 'POST') { perdue = true; return 'reseau'; } return undefined; });
    d.avant.push((r) => (perdue && r.methode === 'GET' ? 'reseau' : undefined));
    await expect(c.creerDossier('D', null, { ed: 'stable', type: 'dossier' })).rejects.toMatchObject({ classe: 'passagere' });
    expect(d.parNom('D')).toHaveLength(1);
  });
  it('un ancien fichier du même nom, d\'une autre révision, de l\'autre version du site ou une copie déjà remplie n\'est jamais pris pour le nouveau', async () => {
    const { d, c } = client((_u, _i, suite) => suite());
    const copie = { app: 'pass', ed: 'stable', ty: 'copie', ge: 'jour', dt: '2026-12-22' };
    d.ajouter({ name: 'N', id: 'VIEUX', parents: ['P'], appProperties: { app: 'pass', ed: 'stable', ty: 'courant', fi: 'contenu', rv: '3', fm: '1' } });
    d.ajouter({ name: 'N', id: 'AUTRE', parents: ['P'], appProperties: { app: 'pass', ed: 'test', ty: 'courant', fi: 'contenu', rv: '4', fm: '1' } });
    d.ajouter({ name: 'D', id: 'PLEINE', parents: ['P'], appProperties: copie });
    d.ajouter({ name: 'dedans', parents: ['PLEINE'] });
    d.ajouter({ name: 'D', id: 'FINIE', parents: ['P'], appProperties: { ...copie, rv: '9' } });
    expect(await c.retrouver('N', 'P', courant)).toBeNull();
    expect(await c.retrouver('D', 'P', { ed: 'stable', type: 'copie', genre: 'jour', date: '2026-12-22' })).toBeNull();
  });
});

it('image ajoutée déjà arrivée sur le Drive, envoi coupé ensuite : jamais une seconde fois', async () => {
  const m = new Monde();
  const a = m.contexte('A');
  await agir(a, jeu(2));
  await a.sauv.demarrer();
  const octets = new Uint8Array([1, 2, 3, 4]);
  const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', octets))].map((x) => x.toString(16).padStart(2, '0')).join('');
  await agir(a, [{ store: 'images-ajoutees', put: { id: sha, octets: octets.buffer } }]);
  let coupe = false;
  m.drive.apres.push((r) => { if (r.methode === 'POST' && r.url.searchParams.get('uploadType')) coupe = true; return coupe ? 'reseau' : undefined; });
  await a.sauv.envoyerMaintenant();
  expect(coupe).toBe(true);
  m.drive.apres = [];
  await a.sauv.envoyerMaintenant();
  expect(a.sauv.meta!.revisionEnvoyee).toBe(a.sauv.meta!.revisionLocale);
  expect([...m.drive.fichiers.values()].filter((f) => f.appProperties.ty === 'image')).toHaveLength(1);
});

for (const apres of [1, 2, 3, 4]) it(`tout premier envoi de l'appareil coupé après ${apres} écriture(s) sur le Drive : il reprend tout seul, même app rouverte`, async () => {
  for (const rouvrir of [false, true]) {
    const m = new Monde();
    let a = m.contexte('A');
    await agir(a, jeu(3));
    let n = 0;
    a.fetchHook = async (_u, i, suite) => { if (i?.method && i.method !== 'GET' && ++n > apres) throw new TypeError('coupé'); return suite(); };
    await a.sauv.demarrer();
    a.fetchHook = null;
    if (rouvrir) { a = m.recharger(a); await a.sauv.demarrer(); }
    await a.sauv.reprendre();
    expect({ rouvrir, phase: a.sauv.phase, blocage: a.sauv.blocage, attente: a.sauv.enAttente, fichiers: m.drive.courants().length }).toEqual({ rouvrir, phase: 'pret', blocage: null, attente: 0, fichiers: 3 });
  }
});

describe('Wi-Fi faible : le délai d\'un envoi dépend de sa taille (audit complémentaire, n° 4)', () => {
  afterEach(() => vi.useRealTimers());
  // Envoi à `debit` octets par seconde : la réponse n'arrive qu'une fois tout parti ; 0 : connexion morte.
  const envoyer = async (mo: number, debit: number, id: string | null = 'x') => {
    vi.useFakeTimers();
    const vu = { envois: 0, coupes: 0 };
    const fetchLent = (async (u: string, i?: RequestInit) => {
      if (String(u).includes('/upload/')) {
        vu.envois++;
        await new Promise<void>((ok, ko) => {
          const t = debit ? setTimeout(ok, ((i!.body as Uint8Array).length / debit) * 1000) : undefined;
          i!.signal!.addEventListener('abort', () => { clearTimeout(t); vu.coupes++; ko(new DOMException('coupé', 'AbortError')); });
        });
      }
      return new Response(JSON.stringify({ id: 'x', name: 'n', files: [], appProperties: { app: 'pass', ed: 'stable', ty: 'courant' } }), { status: 200 });
    }) as unknown as typeof fetch;
    const d = new ClientDrive({ jeton: () => 'j', fetch: fetchLent, dormir: async () => undefined }, 'stable');
    let fin = '';
    const p = d.envoyer({ id, nom: 'n', parent: null, octets: new Uint8Array(mo * 1024 * 1024), props: { ed: 'stable', type: 'courant', fichier: 'progression', rev: 1 } })
      .then(() => { fin = 'réussi'; }, (e: Error) => { fin = e.message; });
    await vi.advanceTimersByTimeAsync(9 * 60_000);
    await p;
    return { fin, ...vu };
  };
  const MBIT = 1e6 / 8;
  for (const [mo, mbit] of [[1, 0.5], [2, 1], [2, 0.5], [3.9, 2], [3.9, 0.5]] as const) for (const id of ['x', null]) {
    it(`${mo} Mo à ${mbit} Mbit/s, ${id ? 'mise à jour' : 'création'} : envoyé du premier coup`, async () => {
      expect(await envoyer(mo, mbit * MBIT, id)).toEqual({ fin: 'réussi', envois: 1, coupes: 0 });
    });
  }
  it('connexion morte : l\'envoi est toujours coupé, puis abandonné', async () => {
    expect(await envoyer(2, 0)).toEqual({ fin: 'Google ne répond pas pour l\'instant.', envois: 3, coupes: 3 });
  });
});
