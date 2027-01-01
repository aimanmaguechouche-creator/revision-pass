// Étape 13, livraison 2 : lire Google Agenda sans jamais y écrire (services/agenda.ts), avec un faux Google. Titres, dates et horaires inventés.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ETIQUETTE, lireReglagesAgenda, marqueAgenda, PRINCIPAL, type AgendaBrut, type EvenementBrut, type ReglagesAgenda } from '../src/domain/agenda';
import { jourDe } from '../src/domain/revision';
import { FRAIS_MS, LecteurAgenda, type DepsAgenda } from '../src/services/agenda';

const MARDI = jourDe('2027-01-12')!;
const TITRE = 'Titre secret fictif';
const evenement = (id: string, de: string, a: string, x: Partial<EvenementBrut> = {}): EvenementBrut => ({ id, summary: TITRE, start: { dateTime: `2027-01-12T${de}:00+01:00` }, end: { dateTime: `2027-01-12T${a}:00+01:00` }, ...x });
type Panne = { status: number; corps?: string } | 'reseau' | { json: unknown };
function monde() {
  const e = {
    t: Date.parse('2027-01-11T12:00:00Z'), compte: 'P1' as string | null, jeton: 'j' as string | null, reglages: lireReglagesAgenda({ vu: true }) as ReglagesAgenda,
    agendas: [{ id: 'moi@exemple.fr', summary: 'moi@exemple.fr', primary: true }, { id: 'sport@g', summary: 'Sport fictif' }, { id: 'site@g', summary: 'Révisions', description: marqueAgenda('stable') }] as AgendaBrut[],
    contenu: { [PRINCIPAL]: [evenement('a', '14:00', '15:00'), evenement('b', '15:00', '16:00'), evenement('c', '16:00', '17:00')], 'sport@g': [evenement('s', '18:00', '19:00')], 'site@g': [evenement('x', '10:00', '11:00')] } as Record<string, EvenementBrut[]>,
    parPage: 1, panne: null as null | ((u: URL, n: number) => Panne | null), pendant: null as null | (() => Promise<void> | void),
    magasin: [] as Record<string, unknown>[], file: [] as (() => Promise<void>)[], journal: [] as unknown[], changes: 0, expirees: 0, appels: [] as { u: URL; o: RequestInit | undefined }[],
  };
  const fetch = (async (url: string, o?: RequestInit) => {
    const u = new URL(url);
    e.appels.push({ u, o });
    await e.pendant?.();
    const p = e.panne?.(u, e.appels.length);
    if (p === 'reseau') throw new TypeError(`réseau coupé ${TITRE}`);
    const rep = (status: number, corps: unknown): Response => ({ ok: status < 300, status, json: async () => corps, text: async () => (typeof corps === 'string' ? corps : JSON.stringify(corps)) }) as Response;
    if (p && 'status' in p) return rep(p.status, p.corps ?? '');
    if (p) return rep(200, p.json);
    const de = Number(u.searchParams.get('pageToken') ?? 0), liste = u.pathname.endsWith('/calendarList');
    const tout: unknown[] = liste ? e.agendas : e.contenu[decodeURIComponent(/calendars\/([^/]+)\/events$/.exec(u.pathname)![1]!)] ?? [];
    return rep(200, { kind: liste ? 'calendar#calendarList' : 'calendar#events', items: tout.slice(de, de + e.parPage), ...(de + e.parPage < tout.length ? { nextPageToken: String(de + e.parPage) } : {}) });
  }) as typeof globalThis.fetch;
  const deps: DepsAgenda = {
    google: { jeton: () => e.jeton, fetch, dormir: async () => undefined }, compte: () => e.compte, reglages: () => e.reglages, lire: async () => structuredClone(e.magasin), garder: (l) => { e.magasin = structuredClone(l); },
    attendreSession: (f) => { e.file.push(f); }, sessionExpiree: () => { e.jeton = null; e.expirees++; }, horloge: () => e.t, journal: (q, x) => { e.journal.push([q, x]); }, change: () => { e.changes++; },
  };
  const neuf = async (): Promise<LecteurAgenda> => { const a = new LecteurAgenda(deps); await a.charger(); return a; };
  return Object.assign(e, { neuf });
}
const vus = (a: LecteurAgenda): string[] => a.bloque(MARDI).map((p) => p.evenement.id);

describe('lecture', () => {
  it('toutes les pages de l\'agenda principal, d\'aujourd\'hui au 18 avril, répétitions dépliées ; que des lectures, le jeton jamais dans l\'adresse', async () => {
    const m = monde(), a = await m.neuf();
    await a.actualiser();
    expect([a.etat, vus(a), a.lu, m.changes]).toEqual(['a-jour', ['a', 'b', 'c'], m.t, 1]);
    expect(m.appels.map((x) => x.u.pathname.split('/').at(-1))).toEqual([...Array<string>(3).fill('calendarList'), ...Array<string>(3).fill('events')]);
    for (const { u, o } of m.appels) { expect([o?.method ?? 'GET', o?.body]).toEqual(['GET', undefined]); expect(u.href).not.toContain('Bearer'); }
    const p = m.appels.at(-1)!.u.searchParams;
    expect([p.get('singleEvents'), p.get('timeMin'), p.get('timeMax'), p.has('syncToken')]).toEqual(['true', '2027-01-11T00:00:00Z', '2027-04-19T04:00:00Z', false]);
    expect(a.agendas.map((x) => x.id)).toEqual([PRINCIPAL, 'sport@g']); // jamais celui du site
  });
  it('étape 14 : lu depuis le lundi de la semaine en cours, pour montrer lundi et mardi ; ce qui bloque le plan reste à partir d\'aujourd\'hui', async () => {
    const m = monde();
    m.t = Date.parse('2027-01-13T12:00:00Z'); // mercredi
    const a = await m.neuf();
    await a.actualiser();
    expect(m.appels.at(-1)!.u.searchParams.get('timeMin')).toBe('2027-01-11T00:00:00Z');
    expect([a.jour(MARDI).map((p) => p.evenement.id), a.bloque(MARDI)]).toEqual([['a', 'b', 'c'], []]);
    expect([a.jour(MARDI - 2), a.bloque(MARDI + 1)]).toEqual([[], []]); // dimanche d'avant : jamais
  });
  it('relue à l\'identique : rien n\'est à refaire', async () => {
    const m = monde(), a = await m.neuf();
    await a.actualiser(); await a.actualiser();
    expect(m.changes).toBe(1);
  });
  it('événements répétés : chaque date à part, avec sa série', async () => {
    const m = monde();
    m.contenu[PRINCIPAL] = [12, 19, 26].map((d) => ({ id: `r_${d}`, recurringEventId: 'r', summary: TITRE, start: { dateTime: `2027-01-${d}T14:00:00+01:00` }, end: { dateTime: `2027-01-${d}T15:00:00+01:00` } }));
    const a = await m.neuf();
    await a.actualiser();
    const semaines = (): number[] => [0, 7, 14].map((k) => a.bloque(MARDI + k).length);
    expect(semaines()).toEqual([1, 1, 1]);
    m.reglages = { ...m.reglages, ignores: ['r_19'] };
    expect(semaines()).toEqual([1, 0, 1]);
    m.reglages = { ...m.reglages, ignores: ['r'] };
    expect(semaines()).toEqual([0, 0, 0]);
  });
  it('ouverture, retour après 5 minutes : relu ; avant : non', async () => {
    const m = monde(), a = await m.neuf();
    await a.siBesoin();
    const n = m.appels.length;
    m.t += FRAIS_MS - 1000; await a.siBesoin();
    expect(m.appels.length).toBe(n);
    m.t += 2000; await a.siBesoin();
    expect(m.appels.length).toBe(2 * n);
  });
  it('après le 18 avril : plus rien à lire, aucune erreur', async () => {
    const m = monde(); m.t = Date.parse('2027-04-20T10:00:00Z');
    const a = await m.neuf();
    await a.actualiser();
    expect([a.etat, m.appels.filter((x) => x.u.pathname.endsWith('/events')).length]).toEqual(['a-jour', 0]);
  });
});

describe('pannes : jamais « agenda vide »', () => {
  const PANNES: [string, Panne][] = [['réseau coupé', 'reseau'], ['serveur', { status: 503 }], ['limite', { status: 403, corps: 'rateLimitExceeded' }], ['refus', { status: 403, corps: 'forbidden' }], ['introuvable', { status: 404 }], ['réponse vide', { json: {} }], ['réponse sans genre', { json: { items: [] } }], ['réponse nulle', { json: null }], ['événement illisible', { json: { kind: 'calendar#events', items: [{ id: 'z' }] } }]];
  it.each(PANNES)('%s, à chaque page : la dernière bonne lecture reste, avec son heure', async (_nom, panne) => {
    for (let page = 1; page <= 6; page++) {
      const m = monde(), a = await m.neuf();
      await a.actualiser();
      const lu = m.t, n = m.appels.length;
      m.t += 3_600_000;
      m.contenu[PRINCIPAL] = [evenement('nouveau', '14:00', '15:00'), evenement('n2', '15:00', '16:00'), evenement('n3', '16:00', '17:00')];
      m.panne = (_u, k) => (k >= n + page ? panne : null);
      await a.actualiser();
      expect([a.etat, vus(a), a.lu], `page ${page}`).toEqual(['echec', ['a', 'b', 'c'], lu]);
      expect(await m.neuf().then(async (b) => [vus(b), b.lu])).toEqual([['a', 'b', 'c'], lu]); // rouverte sans réseau : pareil
      m.panne = null;
      await a.siBesoin(); // une lecture ratée est reprise au retour, sans attendre 5 minutes
      expect([a.etat, vus(a), a.lu]).toEqual(['a-jour', ['nouveau', 'n2', 'n3'], m.t]);
      expect(JSON.stringify(m.journal.map((x) => String((x as unknown[])[1]) + ((x as [string, Error])[1].stack ?? '')))).not.toMatch(/secret|exemple\.fr|sport@g/);
    }
  });
  it('jamais lu et réseau coupé : `lu` reste nul, l\'agenda manquant est nommé, rien au journal', async () => {
    const m = monde(); m.panne = () => 'reseau';
    const a = await m.neuf();
    await a.actualiser();
    expect([a.etat, a.lu, a.manquants, a.erreur?.classe, m.magasin, m.journal]).toEqual(['echec', null, ['Agenda principal'], 'passagere', [], []]);
  });
  it('API pas activée : dit tout de suite, sans réessayer', async () => {
    const m = monde(); m.panne = () => ({ status: 403, corps: '{"error":{"errors":[{"domain":"usageLimits","reason":"accessNotConfigured"}]}}' });
    const a = await m.neuf();
    await a.actualiser();
    expect([a.erreur?.refus, m.appels.length]).toEqual(['api', 1]);
  });
  it('un agenda refusé par Google garde sa dernière lecture, les autres sont lus', async () => {
    const m = monde(); m.reglages = { ...m.reglages, coches: ['sport@g', PRINCIPAL] };
    const a = await m.neuf();
    await a.actualiser();
    expect(vus(a)).toEqual(['a', 'b', 'c', 's']);
    m.panne = (u) => (u.pathname.includes('sport') ? { status: 404 } : null);
    m.contenu[PRINCIPAL] = [evenement('a2', '14:00', '15:00')];
    await a.actualiser();
    expect([a.etat, vus(a)]).toEqual(['echec', ['a2', 's']]);
  });
  it('session expirée au milieu : rien de perdu, la lecture attend la reconnexion', async () => {
    const m = monde(), a = await m.neuf();
    await a.actualiser();
    m.contenu[PRINCIPAL] = [];
    m.panne = (u) => (u.pathname.endsWith('/events') ? { status: 401 } : null);
    await a.actualiser();
    expect([a.etat, vus(a), m.expirees, m.file.length, m.journal]).toEqual(['attente-session', ['a', 'b', 'c'], 1, 1, []]);
    m.panne = null; m.jeton = 'j2';
    await m.file[0]!();
    expect([a.etat, vus(a)]).toEqual(['a-jour', []]); // vraiment vide cette fois
  });
});

describe('compte, agendas cochés', () => {
  it('mauvais compte ou pas de session : aucun appel, la dernière lecture reste', async () => {
    const m = monde(), a = await m.neuf();
    await a.actualiser();
    const n = m.appels.length;
    m.jeton = null;
    await a.actualiser(); await a.siBesoin();
    expect([m.appels.length, a.etat, vus(a)]).toEqual([n, 'attente-session', ['a', 'b', 'c']]);
  });
  it('jamais connecté : rien n\'est mis en attente', async () => {
    const m = monde(); m.jeton = null; m.compte = null;
    const a = await m.neuf();
    await a.siBesoin();
    expect([m.file.length, m.appels.length]).toEqual([0, 0]);
  });
  it('compte lié changé : les événements de l\'ancien ne comptent plus, même gardés, même si le compte change pendant la lecture', async () => {
    const m = monde(), a = await m.neuf();
    await a.actualiser();
    m.compte = 'P2';
    expect(vus(a)).toEqual([]);
    expect(vus(await m.neuf())).toEqual([]);
    m.compte = 'P1';
    const b = await m.neuf();
    m.pendant = () => { if (m.appels.at(-1)!.u.pathname.endsWith('/events')) { m.compte = 'P2'; m.pendant = null; m.contenu[PRINCIPAL] = [evenement('p2', '9:00'.padStart(5, '0'), '10:00')]; } };
    await b.actualiser();
    expect([vus(b), new Set(m.magasin.map((x) => x.compte))]).toEqual([['p2'], new Set(['P2'])]);
  });
  it('compte lié changé juste après une lecture : le nouveau est lu tout de suite, sans attendre 5 minutes', async () => {
    const m = monde(), a = await m.neuf();
    await a.siBesoin();
    m.compte = 'P2'; m.contenu[PRINCIPAL] = [evenement('p2', '09:00', '10:00')];
    await a.siBesoin();
    expect([a.etat, vus(a)]).toEqual(['a-jour', ['p2']]);
  });
  it('reconnexion et retour dans l\'app en même temps : une seule lecture', async () => {
    const m = monde(), a = await m.neuf();
    await Promise.all([a.siBesoin(), a.siBesoin(), a.siBesoin()]);
    expect(m.appels.length).toBe(6);
  });
  it('un agenda coché pendant une lecture est lu juste après ; décoché, il ne compte plus tout de suite', async () => {
    const m = monde(), a = await m.neuf();
    m.pendant = () => { m.pendant = null; m.reglages = { ...m.reglages, coches: [PRINCIPAL, 'sport@g'] }; void a.actualiser(); };
    await a.actualiser();
    expect(vus(a)).toEqual(['a', 'b', 'c', 's']);
    m.reglages = { ...m.reglages, coches: ['sport@g'] };
    expect(vus(a)).toEqual(['s']);
    m.reglages = { ...m.reglages, coches: [] };
    expect([vus(a), a.lu]).toEqual([[], null]);
  });
  it('agenda retiré de Google : il ne compte plus et il est nommé ; de retour, il est relu', async () => {
    const m = monde(); m.reglages = { ...m.reglages, coches: [PRINCIPAL, 'sport@g'] };
    const a = await m.neuf(), tous = m.agendas;
    await a.actualiser();
    m.agendas = tous.filter((x) => x.id !== 'sport@g');
    await a.actualiser();
    expect([a.etat, vus(a), a.retires, a.manquants]).toEqual(['a-jour', ['a', 'b', 'c'], [{ id: 'sport@g', nom: 'Sport fictif' }], []]);
    expect((await m.neuf()).retires).toEqual([{ id: 'sport@g', nom: 'Sport fictif' }]);
    m.agendas = tous;
    await a.actualiser();
    expect([vus(a), a.retires]).toEqual([['a', 'b', 'c', 's'], []]);
  });
  it('les J écrits par le site ne bloquent pas, ses colles si', async () => {
    const m = monde();
    const x = (type: string): Partial<EvenementBrut> => ({ extendedProperties: { private: { [ETIQUETTE.version]: 'test', [ETIQUETTE.type]: type } } });
    m.contenu[PRINCIPAL] = [evenement('j', '14:00', '15:00', x('j')), evenement('colle', '15:00', '16:00', x('colle'))];
    const a = await m.neuf();
    await a.actualiser();
    expect(vus(a)).toEqual(['colle']);
  });
  it('magasin abîmé : ignoré, jamais une erreur au démarrage', async () => {
    const m = monde(); m.magasin = [{ id: 'liste', compte: 'P1', agendas: 'x' }, { id: 'agenda:primary', compte: 'P1', agenda: 'primary', lu: null, evenements: [] }, { id: 'agenda:y', compte: 'P1', agenda: 'y', lu: 3 }];
    const a = await m.neuf();
    expect([a.agendas, a.lu, vus(a)]).toEqual([[], null, []]);
  });
});

it('Google Agenda n\'est appelé que par deux fichiers : celui de la lecture, qui ne sait que lire, et celui de l\'envoi (étape 13, livraison 3)', () => {
  const sources = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? sources(join(d, n)) : n.endsWith('.ts') ? [join(d, n)] : []));
  const appelants = sources('src').filter((f) => readFileSync(f, 'utf8').includes('googleapis.com/calendar'));
  expect(appelants.sort()).toEqual(['adresses.ts', 'agenda.ts', 'envoiAgenda.ts'].map((f) => join('src', 'services', f)));
  expect(readFileSync('src/services/agenda.ts', 'utf8')).not.toMatch(/\bmethod\b|POST|PUT|PATCH|DELETE|\bfetch\(/);
});
