// Pannes de Gemini (test iPad du 22/12/2026 : génération arrêtée sur « Gemini ne répond pas », sans rien au journal) : chaque panne est
// reproduite avec des réponses simulées. Quota du jour, limite par minute, surcharge, délai dépassé, réponse coupée, réseau, arrière-plan.
import { describe, expect, it } from 'vitest';
import type { UsageGemini } from '../src/domain/gemini';
import { reglagesGeminiParDefaut } from '../src/domain/modeles';
import { ClientGemini, ErreurGemini, type Demande, type DepsGemini } from '../src/services/gemini';

const CLE = 'AIza' + 'x'.repeat(35);
type Rep = Response | 'reseau' | 'muet' | (() => Response | 'reseau' | 'muet');
const erreur = (status: number, corps: object = {}): Response => new Response(JSON.stringify({ error: { code: status, ...corps } }), { status });
// Format d'une erreur 429 de Google (google.rpc.QuotaFailure et google.rpc.RetryInfo).
const quota = (quotaId: string, retryDelay?: string): Response => erreur(429, { status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.', details: [
  { '@type': 'type.googleapis.com/google.rpc.Help', links: [] },
  { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId, quotaDimensions: { location: 'global', model: 'haut' }, quotaValue: '20' }] },
  ...(retryDelay ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay }] : []),
] });
const JOUR = 'GenerateRequestsPerDayPerProjectPerModel-FreeTier';
const MINUTE = 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier';
const surcharge = (): Response => erreur(503, { status: 'UNAVAILABLE', message: 'The model is overloaded. Please try again later.' });
const morceau = (text: string, fin?: string, thought = false): string => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text, ...(thought ? { thought } : {}) }] }, ...(fin ? { finishReason: fin } : {}) }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10, thoughtsTokenCount: 5 } })}\r\n\r\n`;
const flux = (...l: string[]): Response => new Response(l.join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
// Réponse commencée, puis connexion coupée : `avant` se passe avant le premier morceau, `apres` entre ce morceau et la coupure.
const coupee = (avant = (): void => undefined, apres = (): void => undefined): Response => {
  let n = 0;
  return new Response(new ReadableStream({ pull: (c) => {
    if (n++) { apres(); c.error(new TypeError('Load failed')); } else { avant(); c.enqueue(new TextEncoder().encode(morceau('{"a"'))); }
  } }, { highWaterMark: 0 }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
};
const bon = (): Response => flux(morceau('je réfléchis', undefined, true), morceau('{"a"'), morceau(':1}', 'STOP'));

function monde(repondre: (modele: string, n: number) => Rep) {
  const appels: { modele: string; url: string; corps: string }[] = [];
  const attentes: number[] = [];
  const journal: string[] = [];
  const etats: string[] = [];
  let minuteries: { ms: number; f: () => void }[] = [];
  const e = { cachee: false, usage: null as UsageGemini | null, t: Date.parse('2027-01-12T12:00:00Z'), enLigne: true, masquee: null as number | null };
  const r = reglagesGeminiParDefaut();
  r.classement = [{ id: 'haut', niveau: 1 }, { id: 'second', niveau: 1 }, { id: 'milieu', niveau: 2 }];
  for (const m of ['haut', 'second', 'milieu']) r.limites[m] = { parMinute: null, jetonsMinute: null, parJour: 20 };
  const d: DepsGemini = {
    fetch: (async (url: string, init?: RequestInit) => {
      const modele = /models\/([^:]+):/.exec(url)?.[1] ?? '';
      appels.push({ modele, url, corps: String(init?.body) });
      let x = repondre(modele, appels.length);
      if (typeof x === 'function') x = x();
      if (x === 'reseau') throw new TypeError('Load failed');
      if (x === 'muet') {
        return new Promise<Response>((_ok, ko) => {
          init?.signal?.addEventListener('abort', () => ko(new DOMException('Aborted', 'AbortError')));
          setImmediate(() => { const l = minuteries; minuteries = []; const p = Math.min(...l.map((y) => y.ms)); e.t += p; l.filter((y) => y.ms === p).forEach((y) => y.f()); });
        });
      }
      return x;
    }) as typeof fetch,
    horloge: () => e.t,
    dormir: async (ms) => { attentes.push(ms); e.t += ms; },
    minuterie: (ms, f) => { const x = { ms, f }; minuteries.push(x); return () => { minuteries = minuteries.filter((y) => y !== x); }; },
    enLigne: () => e.enLigne, derniereMiseEnVeille: () => e.masquee, cachee: () => e.cachee,
    journal: (x) => { journal.push(x); },
    cles: async () => ({ normale: CLE, secours: null }),
    reglages: () => r,
    lireUsage: async () => e.usage,
    ecrireUsage: async (u) => { e.usage = u; },
    seuil: () => 6,
  };
  return { client: new ClientGemini(d), neuf: () => new ClientGemini(d), appels, attentes, journal, etats, e, d, modeles: () => appels.map((a) => a.modele) };
}
const SECRET = 'texte secret de mon cours';
const dem = (m?: ReturnType<typeof monde>): Demande<unknown> => ({
  tache: 'flashcards', priorite: 2, approfondie: true, consigne: 'c', parties: [{ text: SECRET.repeat(100) }], schema: {}, contexte: 'chapitre bca:3, morceau 2 sur 3',
  verifier: (j) => ((j as { a?: number }).a === 1 ? j : null), surEtat: (x) => { m?.etats.push(x); },
});
const echoue = async (p: Promise<unknown>): Promise<ErreurGemini> => { const e = await p.then(() => null, (x: unknown) => x); expect(e).toBeInstanceOf(ErreurGemini); return e as ErreurGemini; };
const appelsDe = (m: ReturnType<typeof monde>, id: string): number => m.e.usage!.parModele[id]?.appels ?? 0;

describe('quota du jour', () => {
  it('le compteur du site dit 5, Google dit épuisé : Google fait foi, le modèle suivant prend le relais tout de suite, et la suite ne rappelle plus le premier', async () => {
    const m = monde((id) => (id === 'haut' ? quota(JOUR, '31s') : bon()));
    expect((await m.client.generer(dem(m))).modele).toBe('second');
    expect(m.attentes).toEqual([]); // aucune attente, même si Google joint un « retryDelay »
    expect(m.e.usage!.epuises).toEqual(['haut']);
    await m.neuf().generer(dem()); // app fermée puis rouverte
    expect(m.modeles()).toEqual(['haut', 'second', 'second']);
    m.e.t = Date.parse('2027-01-13T08:00:01Z'); // remise à zéro : le meilleur modèle revient
    await m.client.generer(dem());
    expect(m.modeles().at(-2)).toBe('haut');
  });
  it('l\'écran dit la vraie raison et quel modèle prend le relais', async () => {
    const m = monde((id) => (id === 'haut' ? quota(JOUR) : bon()));
    await m.client.generer(dem(m));
    expect(m.etats.join(' | ')).toMatch(/haut : quota du jour atteint.*second prend le relais/);
  });
  it('erreur de quota rendue dans une liste : lue de la même façon', async () => {
    const m = monde((id) => (id === 'haut' ? new Response(JSON.stringify([{ error: { code: 429, details: [{ violations: [{ quotaId: JOUR }] }] } }]), { status: 429 }) : bon()));
    await m.client.generer(dem());
    expect(m.modeles()).toEqual(['haut', 'second']);
  });
  it('nouvelle forme d\'erreur de Google (« quota_exceeded ») : comprise aussi', async () => {
    const m = monde((id) => (id === 'haut' ? new Response(JSON.stringify({ error: { code: 'quota_exceeded', message: 'daily quota' } }), { status: 429 }) : bon()));
    await m.client.generer(dem());
    expect(m.modeles()).toEqual(['haut', 'second']);
    expect(m.journal[0]).toMatch(/quota_exceeded.*par jour/);
  });
  it('clé de secours invalide : les modèles gratuits prennent le relais', async () => {
    const m = monde((id, n) => (id === 'milieu' ? bon() : n <= 2 ? quota(JOUR) : erreur(403)));
    m.d.cles = async () => ({ normale: CLE, secours: `${CLE}s` });
    expect((await m.client.generer(dem())).modele).toBe('milieu');
  });
  it('clé de secours refusée pour la journée : jamais de boucle', async () => {
    const m = monde((id) => (id === 'milieu' ? bon() : quota(JOUR)));
    m.d.cles = async () => ({ normale: CLE, secours: `${CLE}s` });
    expect((await m.client.generer(dem())).modele).toBe('milieu');
    expect(m.appels.length).toBeLessThanOrEqual(5);
  });
});

describe('limite par minute', () => {
  it('attend le temps demandé par Google, puis réussit avec le même modèle', async () => {
    const m = monde((_id, n) => (n === 1 ? quota(MINUTE, '37.5s') : bon()));
    expect((await m.client.generer(dem())).modele).toBe('haut');
    expect(m.attentes).toEqual([37_500]);
    expect(m.e.usage!.epuises).toEqual([]);
  });
  it('la limite persiste, ou Google ne précise pas laquelle : quelques essais, puis le modèle suivant', async () => {
    for (const f of [() => quota(MINUTE, '20s'), () => erreur(429, { status: 'RESOURCE_EXHAUSTED', message: 'Resource has been exhausted (e.g. check quota).' })]) {
      const m = monde((id) => (id === 'haut' ? f() : bon()));
      expect((await m.client.generer(dem())).modele).toBe('second');
      expect(m.modeles()).toEqual(['haut', 'haut', 'haut', 'second']);
      expect(m.e.usage!.epuises).toEqual([]); // pas épuisé pour la journée : Google ne l'a pas dit
    }
  });
});

describe('surcharge', () => {
  it('503 : essais de plus en plus espacés, puis le modèle suivant prend le relais', async () => {
    const m = monde((id) => (id === 'haut' ? surcharge() : bon()));
    expect((await m.client.generer(dem(m))).modele).toBe('second');
    expect(m.modeles()).toEqual(['haut', 'haut', 'haut', 'second']);
    expect(m.attentes).toHaveLength(2);
    expect(m.attentes[1]!).toBeGreaterThan(m.attentes[0]!);
    expect(m.etats.join(' | ')).toMatch(/Google est surchargé, ton quota n'est pas épuisé\. haut : nouvel essai dans 10 s \(2 sur 3\)….*Google est surchargé, ton quota n'est pas épuisé \(haut\)\. second prend le relais/);
  });
  it('les demandes suivantes évitent un moment le modèle surchargé (même après fermeture), puis l\'essaient une seule fois', async () => {
    const m = monde((id) => (id === 'haut' ? surcharge() : bon()));
    await m.client.generer(dem());
    await m.neuf().generer(dem());
    expect(m.modeles().slice(4)).toEqual(['second']);
    m.e.t += 11 * 60_000;
    await m.client.generer(dem());
    expect(m.modeles().slice(5)).toEqual(['haut', 'second']);
  });
  it('le modèle utilisé et la surcharge sont dits à chaque demande, même longtemps après le changement de modèle', async () => {
    const m = monde((id) => (id === 'haut' ? surcharge() : bon()));
    await m.client.generer(dem());
    await m.neuf().generer(dem(m)); // app rouverte : « haut » est déjà mis de côté
    expect(m.etats).toEqual(['Google est surchargé, ton quota n\'est pas épuisé (haut). second prend le relais.']);
    const n = monde(() => bon());
    await n.client.generer(dem(n));
    expect(n.etats).toEqual(['Modèle utilisé : haut.']);
  });
  it('quota épuisé sur un modèle et surcharge sur un autre : les deux sont dits, sans prétendre que le quota est intact', async () => {
    const m = monde((id) => (id === 'haut' ? quota(JOUR) : id === 'second' ? surcharge() : bon()));
    await m.client.generer(dem(m));
    expect(m.etats.at(-1)).toBe('haut : quota du jour atteint. Google est surchargé sur second (ce n\'est pas ton quota). milieu prend le relais.');
    expect(m.etats.join()).not.toContain('n\'est pas épuisé');
  });
  it('plusieurs modèles surchargés : un seul essai sur les suivants, puis des pauses plus longues, pour ne pas vider le quota', async () => {
    const m = monde(() => surcharge());
    const debut = m.e.t;
    const e = await echoue(m.client.generer(dem()));
    expect(m.modeles()).toEqual(['haut', 'haut', 'haut', 'second', 'milieu']);
    expect(e.message).toMatch(/^Google est surchargé, ton quota n'est pas épuisé \(haut, second, milieu\)\./);
    expect(e.reprise! - debut).toBeGreaterThanOrEqual(30 * 60_000); // le premier modèle attend aussi : pas de reprise pour lui seul
    const reprises = [e.reprise!];
    for (let i = 0; i < 3; i++) { m.e.t = reprises.at(-1)! + 1; reprises.push((await echoue(m.client.generer(dem()))).reprise!); }
    expect(m.appels).toHaveLength(5 + 3 * 3); // un seul essai par modèle à chaque reprise
    const ecarts = reprises.slice(1).map((x, i) => x - reprises[i]!);
    expect(ecarts[0]!).toBeGreaterThanOrEqual(60 * 60_000);
    expect(ecarts[2]!).toBeGreaterThan(ecarts[0]!);
  });
  it('à la reprise, le deuxième modèle est essayé même si le premier est encore surchargé', async () => {
    let libre = false;
    const m = monde((id) => (id === 'second' && libre ? bon() : surcharge()));
    m.e.t = (await echoue(m.client.generer(dem()))).reprise! + 1;
    libre = true;
    expect((await m.client.generer(dem())).modele).toBe('second');
    expect(m.modeles().slice(5)).toEqual(['haut', 'second']);
  });
  it('surcharge passée : le meilleur modèle est repris', async () => {
    let panne = true;
    const m = monde((id) => (id === 'haut' && panne ? surcharge() : bon()));
    await m.client.generer(dem());
    panne = false;
    m.e.t += 11 * 60_000;
    expect((await m.client.generer(dem())).modele).toBe('haut');
    expect(m.e.usage!.pauses ?? {}).toEqual({});
  });
  it('tous surchargés : erreur « surcharge » avec l\'heure de reprise, jamais présentée comme un quota ni comme le réseau', async () => {
    const m = monde(() => surcharge());
    const e = await echoue(m.client.generer(dem()));
    expect(e.code).toBe('surcharge');
    expect(e.reprise).toBeGreaterThan(Date.parse('2027-01-12T12:00:00Z'));
    expect(e.message).toMatch(/surchargé/);
    const avant = m.appels.length;
    expect((await echoue(m.client.generer(dem()))).code).toBe('surcharge'); // relancé aussitôt : aucun appel de plus
    expect(m.appels).toHaveLength(avant);
  });
  it('surcharge : la clé de secours payante n\'est jamais utilisée pour ça', async () => {
    const m = monde((id) => (id === 'haut' ? surcharge() : bon()));
    m.d.cles = async () => ({ normale: CLE, secours: `${CLE}s` });
    const cles: (string | null)[] = [];
    const f = m.d.fetch;
    m.d.fetch = (async (u: string, i?: RequestInit) => { cles.push(new Headers(i?.headers).get('x-goog-api-key')); return f(u, i); }) as typeof fetch;
    await m.client.generer(dem());
    expect(new Set(cles)).toEqual(new Set([CLE]));
  });
  it('quota entamé par des surcharges, sans erreur de quota de Google : la clé payante reste fermée', async () => {
    const m = monde(() => bon());
    m.d.cles = async () => ({ normale: CLE, secours: `${CLE}s` });
    const x = { appels: 20, echecs: 17, nonComptes: 0, entree: 0, sortie: 0, erreursQuota: 0, taches: {} };
    m.e.usage = { jour: '2027-01-12', parModele: { haut: x, second: x }, epuises: [], historique: [], secours: { mois: '2027-01', depense: 0 } };
    const cles: (string | null)[] = [];
    const f = m.d.fetch;
    m.d.fetch = (async (u: string, i?: RequestInit) => { cles.push(new Headers(i?.headers).get('x-goog-api-key')); return f(u, i); }) as typeof fetch;
    expect((await m.client.generer(dem())).modele).toBe('milieu');
    expect(cles).toEqual([CLE]);
  });
  it('nouvel essai en cours après une surcharge : l\'écran le dit encore, tant que Google n\'a pas répondu', async () => {
    const vus: [string, boolean][] = [];
    const m = monde((_id, n) => (n === 1 ? surcharge() : (): Response => { vus.push(dernier); return bon(); }));
    let dernier: [string, boolean] = ['', false];
    await m.client.generer({ ...dem(), surEtat: (t, modele, charge) => { if (modele) dernier = [t, charge]; } });
    expect(vus).toEqual([['Google est surchargé, ton quota n\'est pas épuisé. Modèle utilisé : haut (essai 2 sur 3).', true]]);
  });
  it('surcharge annoncée au milieu de la réponse : traitée comme une surcharge', async () => {
    const m = monde((id) => (id === 'haut' ? flux(morceau('{"a"'), `data: ${JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE', message: 'overloaded' } })}\r\n\r\n`) : bon()));
    expect((await m.client.generer(dem())).modele).toBe('second');
  });
});

describe('délai dépassé', () => {
  it('Google ne répond jamais : la demande est abandonnée, puis le modèle suivant prend le relais', async () => {
    const m = monde((id) => (id === 'haut' ? 'muet' : bon()));
    expect((await m.client.generer(dem(m))).modele).toBe('second');
    expect(m.modeles()).toEqual(['haut', 'haut', 'second']);
    expect(m.etats.join(' | ')).toMatch(/haut : trop long à répondre/);
  });
  it('deux modèles trop lents de suite : la demande est trop grosse, elle est rendue pour être redécoupée sans essayer tous les autres', async () => {
    const m = monde(() => 'muet');
    expect((await echoue(m.client.generer(dem()))).code).toBe('delai');
    expect(m.modeles()).toEqual(['haut', 'haut', 'second']);
  });
  it('app restée longtemps en arrière-plan : une interruption, pas un modèle trop lent', async () => {
    const m = monde(() => { m.e.masquee = m.e.t + 1; return 'muet'; });
    expect((await echoue(m.client.generer(dem()))).code).toBe('interrompue');
    expect(m.appels).toHaveLength(1);
  });
  it('504 de Google, ou coupure du navigateur après une longue attente : un délai dépassé, pas une panne de réseau', async () => {
    const m = monde((id, n) => (id !== 'haut' ? bon() : n === 1 ? erreur(504, { status: 'DEADLINE_EXCEEDED' }) : (): 'reseau' => { m.e.t += 60_000; return 'reseau'; }));
    expect((await m.client.generer(dem())).modele).toBe('second');
    expect(m.journal.filter((x) => /délai/.test(x))).toHaveLength(2);
  });
  it('une longue réflexion n\'est pas un silence : la réponse arrive au fur et à mesure (Safari coupe une demande restée muette)', async () => {
    const m = monde(() => bon());
    await m.client.generer(dem());
    expect(m.appels[0]!.url).toContain(':streamGenerateContent?alt=sse');
    expect(JSON.parse(m.appels[0]!.corps).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'high', includeThoughts: true });
  });
  it('réponse qui avance pendant plusieurs minutes : jamais coupée par la limite de silence', async () => {
    const delais: number[] = [];
    const m = monde(() => bon());
    const f = m.d.minuterie!;
    m.d.minuterie = (ms, x) => { delais.push(ms); return f(ms, x); };
    await m.client.generer(dem());
    expect(Math.min(...delais)).toBeGreaterThanOrEqual(120_000); // silence toléré
    expect(Math.max(...delais)).toBeGreaterThanOrEqual(600_000); // durée totale
    expect(delais.length).toBeGreaterThanOrEqual(3); // le silence est remesuré à chaque morceau reçu
  });
});

describe('réponse trop longue ou coupée', () => {
  it('arrêt sur la limite de longueur : « tronquée », sans nouvel essai à l\'identique', async () => {
    for (const fin of ['MAX_TOKENS', 'CONTINUATION']) {
      const m = monde(() => flux(morceau('{"a"', fin)));
      expect((await echoue(m.client.generer(dem()))).code).toBe('tronquee');
      expect(m.appels).toHaveLength(1);
    }
  });
  it('connexion coupée au milieu de la réponse : nouvel essai, jamais une erreur interne', async () => {
    const m = monde((_id, n) => (n === 1 ? flux(morceau('{"a"')) : bon()));
    expect((await m.client.generer(dem())).resultat).toEqual({ a: 1 });
    const m2 = monde((_id, n) => (n === 1 ? new Response(new ReadableStream({ start: (c) => c.error(new TypeError('Load failed')) }), { status: 200 }) : bon()));
    expect((await m2.client.generer(dem())).resultat).toEqual({ a: 1 });
  });
});

describe('réseau et arrière-plan', () => {
  it('réseau coupé pour tous les modèles : dit comme tel, sans épuiser les modèles un par un', async () => {
    const m = monde(() => 'reseau');
    expect((await echoue(m.client.generer(dem()))).code).toBe('reseau');
    expect(m.appels.length).toBeLessThanOrEqual(4);
    expect(m.e.usage!.pauses ?? {}).toEqual({});
  });
  it('un seul modèle injoignable : le suivant prend le relais', async () => {
    const m = monde((id) => (id === 'haut' ? 'reseau' : bon()));
    expect((await m.client.generer(dem())).modele).toBe('second');
  });
  it('iPad hors ligne : rien n\'est compté, aucun nouvel essai', async () => {
    const m = monde(() => 'reseau');
    m.e.enLigne = false;
    expect((await echoue(m.client.generer(dem()))).code).toBe('hors-ligne');
    expect(m.appels.length).toBeLessThanOrEqual(1);
    expect(m.e.usage?.parModele ?? {}).toEqual({});
  });
  it('app déjà en arrière-plan : rien n\'est envoyé ni compté', async () => {
    const m = monde(() => bon());
    m.e.cachee = true;
    expect((await echoue(m.client.generer(dem()))).code).toBe('interrompue');
    expect((await echoue(m.client.generer({ ...dem(), tache: 'lecture-page', approfondie: false }))).code).toBe('interrompue');
    expect(m.appels).toHaveLength(0);
    expect(m.e.usage?.parModele ?? {}).toEqual({});
  });
  it('coupure par l\'arrière-plan : comptée comme appel envoyé, jamais comme un échec du modèle ; le journal le dit', async () => {
    const m = monde(() => () => { m.e.masquee = m.e.t; m.e.t += 5000; return 'reseau'; });
    expect((await echoue(m.client.generer(dem()))).message).toMatch(/Tu as quitté l'app/);
    expect(m.e.usage!.parModele.haut!.appels).toBe(1);
    expect(m.e.usage!.parModele.haut!.echecs ?? 0).toBe(0);
    expect(m.journal[0]).toMatch(/app passée en arrière-plan, pas une panne du modèle/);
  });
  it('app mise en arrière-plan pendant la demande : le modèle n\'est pas accusé, aucun essai en boucle', async () => {
    const m = monde(() => () => { m.e.masquee = m.e.t; m.e.t += 5000; return 'reseau'; });
    expect((await echoue(m.client.generer(dem()))).code).toBe('interrompue');
    expect(m.appels).toHaveLength(1);
    expect(m.e.usage!.pauses ?? {}).toEqual({});
  });
});

describe('Flash-Lite n\'écrit jamais les cartes', () => {
  const avecLite = (repondre: (id: string, n: number) => Rep, seul = false): ReturnType<typeof monde> => {
    const m = monde(repondre);
    const r = m.d.reglages();
    r.classement = [...(seul ? [] : r.classement), { id: 'gemini-3.5-flash-lite', niveau: seul ? 1 : 3 }];
    return m;
  };
  it('tous les autres surchargés ou épuisés : la demande attend, Flash-Lite n\'est pas appelé', async () => {
    const m = avecLite((id) => (id === 'haut' ? quota(JOUR) : id.includes('lite') ? bon() : surcharge()));
    const e = await echoue(m.client.generer({ ...dem(), sansLeger: true }));
    expect(e.code).toBe('surcharge');
    expect(m.modeles().some((x) => x.includes('lite'))).toBe(false);
    const q = avecLite((id) => (id.includes('lite') ? bon() : quota(JOUR)));
    expect(await echoue(q.client.generer({ ...dem(), sansLeger: true }))).toMatchObject({ code: 'attente', reprise: Date.parse('2027-01-13T08:00:00Z') });
    expect(q.modeles()).toEqual(['haut', 'second', 'milieu']);
  });
  it('lecture d\'une page : Flash-Lite sert toujours ; seul Flash-Lite est choisi : dit comme un modèle manquant', async () => {
    const m = avecLite(() => bon());
    expect((await m.client.generer({ ...dem(), tache: 'lecture-page', priorite: 4 })).modele).toContain('lite');
    expect((await echoue(avecLite(() => bon(), true).client.generer({ ...dem(), sansLeger: true }))).code).toBe('sans-modele');
  });
});

describe('modèles principaux seulement, et appels ratés plafonnés', () => {
  const cartes = { sansLeger: true, principaux: true };
  it('principaux surchargés ou épuisés : la demande attend, le modèle intermédiaire n\'est pas appelé ; avec mon accord, il prend le relais', async () => {
    const m = monde((id) => (id === 'milieu' ? bon() : id === 'haut' ? quota(JOUR) : surcharge()));
    const e = await echoue(m.client.generer({ ...dem(), ...cartes }));
    expect(e.code).toBe('surcharge');
    expect(e.reprise).not.toBeNull();
    expect(m.modeles()).not.toContain('milieu');
    const avant = m.appels.length;
    expect((await m.client.generer({ ...dem(), sansLeger: true })).modele).toBe('milieu');
    expect(m.modeles().slice(avant)).toEqual(['milieu']); // les modèles mis de côté ne sont pas rappelés
    const q = monde((id) => (id === 'milieu' ? bon() : quota(JOUR)));
    expect(await echoue(q.client.generer({ ...dem(), ...cartes }))).toMatchObject({ code: 'attente' });
  });
  it('niveau de départ des flashcards réglé plus bas par moi : respecté ; aucun modèle principal choisi : dit comme tel', async () => {
    const m = monde(() => bon());
    m.d.reglages().depart.flashcards = 2;
    expect((await m.client.generer({ ...dem(), ...cartes })).modele).toBe('milieu');
    const n = monde(() => bon());
    n.d.reglages().classement = [{ id: 'milieu', niveau: 2 }];
    expect((await echoue(n.client.generer({ ...dem(), ...cartes }))).code).toBe('sans-principal');
    expect(n.appels).toHaveLength(0);
  });
  it('jamais plus d\'appels ratés que permis, quelle que soit la panne de Google ; chaque échec est signalé avec son modèle', async () => {
    for (const f of [surcharge, () => quota(MINUTE, '20s'), () => 'muet' as const, () => flux(morceau('pas du json', 'STOP'))]) for (const permis of [1, 2, 3]) {
      const m = monde(f);
      const vus: string[] = [];
      let dernier = '';
      await echoue(m.client.generer({ ...dem(), echecsPermis: permis, surAppel: (_n, id) => { dernier = id; }, surEchec: (compte) => { vus.push(`${dernier} ${compte}`); } }));
      expect(m.appels.length).toBeLessThanOrEqual(permis);
      expect(vus).toEqual(m.modeles().map((id) => `${id} true`));
    }
  });
  describe('essai espacé (trop d\'appels ratés)', () => {
    const essai = (): Demande<unknown> => ({ ...dem(), ...cartes, essaiEspace: true, echecsPermis: 1 });
    const utilises = (haut: number, second: number, plus: object = {}): UsageGemini => ({ jour: '2027-01-12', epuises: [], historique: [], secours: { mois: '2027-01', depense: 0 },
      parModele: Object.fromEntries([['haut', haut], ['second', second]].map(([id, n]) => [id, { appels: n, entree: 0, sortie: 0, erreursQuota: 0, taches: {} }])), ...plus }) as UsageGemini;
    it('un seul envoi même si tout est mis de côté pour des heures, le modèle le moins souvent en panne d\'abord', async () => {
      const m = monde(surcharge);
      const pause = (echecs: number) => ({ jusqua: m.e.t + 4 * 3_600_000, raison: 'surcharge' as const, echecs });
      m.e.usage = utilises(4, 3, { pauses: { haut: pause(3), second: pause(2) } });
      for (const attendu of ['second', 'haut', 'second']) {
        const e = await echoue(m.client.generer(essai()));
        expect(e).toMatchObject({ code: 'surcharge', reprise: null });
        expect(e.message).toBe('Google est surchargé, ton quota n\'est pas épuisé (haut, second).');
        expect(m.modeles().at(-1)).toBe(attendu);
      }
      expect(m.appels).toHaveLength(3);
      expect(m.attentes).toEqual([]);
    });
    it('jamais sur un modèle à qui il ne reste que 5 appels ; quand c\'est le cas de tous, attente jusqu\'à la remise à zéro, sans rien envoyer', async () => {
      const m = monde(surcharge);
      m.e.usage = utilises(15, 14);
      expect(await echoue(m.client.generer(essai()))).toMatchObject({ code: 'attente', reprise: Date.parse('2027-01-13T08:00:00Z') }); // le dernier essai possible : dit tout de suite, pas une heure plus tard
      expect(m.modeles()).toEqual(['second']);
      const e = await echoue(m.client.generer(essai()));
      expect(e.message).toMatch(/5 appels ou moins par modèle/);
      expect(m.appels).toHaveLength(1);
      m.e.usage = utilises(20, 20);
      expect((await echoue(m.client.generer(essai()))).message).toMatch(/^Quota Gemini atteint/); // vraiment épuisé : dit comme tel
      expect((await monde(() => bon()).client.generer(essai())).modele).toBe('haut');
    });
    it('Google dit « quota du jour » pendant un essai : le modèle est épuisé, l\'autre est essayé une heure plus tard ; les deux : attente', async () => {
      const m = monde(() => quota(JOUR));
      expect((await echoue(m.client.generer(essai()))).code).toBe('plafond');
      expect((await echoue(m.client.generer(essai()))).message).toMatch(/^Quota Gemini atteint/);
      expect(m.modeles()).toEqual(['haut', 'second']);
    });
    it('la réserve n\'ouvre jamais la clé de secours payante', async () => {
      const m = monde(surcharge);
      const cles: string[] = [];
      const { fetch } = m.d;
      m.d.fetch = ((u: string, init: RequestInit) => { cles.push((init.headers as Record<string, string>)['x-goog-api-key']!); return fetch(u, init); }) as typeof m.d.fetch;
      m.d.cles = async () => ({ normale: CLE, secours: `${CLE}s` });
      m.e.usage = utilises(16, 16);
      expect((await echoue(m.client.generer(essai()))).code).toBe('attente');
      m.e.usage = utilises(3, 3);
      await echoue(m.client.generer(essai()));
      expect(cles).toEqual([CLE]);
    });
  });
  it('coupure du réseau : signalée, jamais comptée dans les ratés permis ; à part quand la réponse avait commencé (elle a pu entamer le quota)', async () => {
    for (const [f, commencee] of [[() => 'reseau' as const, false], [() => coupee(), true], [() => flux(morceau('{"a"')), true]] as const) {
      const m = monde(f);
      const vus: string[] = [];
      expect((await echoue(m.client.generer({ ...dem(), echecsPermis: 1, surEchec: (...x) => { vus.push(x.join()); } }))).code).toBe('reseau');
      expect(m.appels.length).toBeGreaterThan(1); // la coupure n'a pas usé le seul raté permis
      expect(m.appels.length).toBeLessThanOrEqual(4);
      expect(vus).toEqual(m.appels.map(() => `false,${commencee}`));
    }
    // Une vraie panne de Google juste après une coupure compte, elle.
    const m = monde((_id, n) => (n === 1 ? 'reseau' : surcharge()));
    const vus: boolean[] = [];
    await echoue(m.client.generer({ ...dem(), echecsPermis: 2, surEchec: (compte) => { vus.push(compte); } }));
    expect(vus).toEqual([false, true, true]);
  });
  it('reprise automatique après une coupure : un seul envoi pour voir, au lieu de quatre', async () => {
    const m = monde(() => 'reseau');
    expect((await echoue(m.client.generer({ ...dem(), apresCoupure: true }))).code).toBe('reseau');
    expect(m.appels).toHaveLength(1);
    expect(m.e.usage!.pauses ?? {}).toEqual({}); // le modèle n'y est pour rien
    expect((await monde(() => bon()).client.generer({ ...dem(), apresCoupure: true })).resultat).toEqual({ a: 1 });
  });
  it('Wi-Fi coupé après plusieurs minutes de réponse : une coupure de réseau, pas un modèle trop lent', async () => {
    const m = monde((_id, n) => (n === 1 ? coupee(() => { m.e.t += 120_000; }) : bon()));
    const vus: string[] = [];
    await m.client.generer({ ...dem(), surEchec: (...x) => { vus.push(x.join()); } });
    expect(vus).toEqual(['false,true']);
    expect(m.journal.join()).toMatch(/code 200, reseau/);
    // Coupée après un long silence : toujours un délai dépassé (Safari abandonne une demande restée muette).
    const lent = monde((_id, n) => (n === 1 ? coupee(() => undefined, () => { lent.e.t += 60_000; }) : bon()));
    const vus2: string[] = [];
    await lent.client.generer({ ...dem(), surEchec: (...x) => { vus2.push(x.join()); } });
    expect(vus2[0]).toMatch(/^true/);
  });
  it('plafond atteint sur une première réponse inutilisable : arrêt par le plafond (reprise plus tard), pas « deux fois inutilisable »', async () => {
    const m = monde(() => flux(morceau('pas du json', 'STOP')));
    expect((await echoue(m.client.generer({ ...dem(), echecsPermis: 1 }))).code).toBe('plafond');
    expect((await echoue(monde(() => flux(morceau('pas du json', 'STOP'))).client.generer({ ...dem(), echecsPermis: 2 }))).code).toBe('invalide');
  });
  it('app quittée pendant la demande : signalée, mais pas comptée comme un raté de Google', async () => {
    const m = monde(() => () => { m.e.masquee = m.e.t; m.e.t += 5000; return 'reseau'; });
    const vus: boolean[] = [];
    await echoue(m.client.generer({ ...dem(), surEchec: (compte) => { vus.push(compte); } }));
    expect(vus).toEqual([false]);
  });
});

describe('compteur et journal', () => {
  it('chaque appel envoyé est compté, échecs et nouvelles tentatives compris', async () => {
    const m = monde((id) => (id === 'haut' ? surcharge() : bon()));
    const niveaux: number[] = [];
    await m.client.generer({ ...dem(), surAppel: (n) => { niveaux.push(n); } });
    expect([appelsDe(m, 'haut'), appelsDe(m, 'second')]).toEqual([3, 1]);
    expect(m.e.usage!.parModele.haut!.echecs).toBe(3);
    expect(niveaux).toEqual([1, 1, 1, 1]);
    expect(m.e.usage!.parModele.second).toMatchObject({ entree: 100, sortie: 15 }); // jetons comptés une seule fois
  });
  it('surcharge et délai entament le quota (relevé AI Studio du 22/12 : 4 échecs et 1 réussite = 5) ; un refus de quota ou un réseau coupé, non', async () => {
    const usage = (plus: object) => ({ jour: '2027-01-12', parModele: { haut: { appels: 21, echecs: 6, entree: 0, sortie: 0, erreursQuota: 0, taches: {}, ...plus } }, epuises: [], historique: [], secours: { mois: '2027-01', depense: 0 } });
    const m = monde(() => bon());
    m.e.usage = usage({ nonComptes: 0 });
    expect((await m.client.generer(dem())).modele).toBe('second');
    m.e.usage = usage({ nonComptes: 6 });
    expect((await m.client.generer(dem())).modele).toBe('haut');
    const n = monde((id, k) => (id !== 'haut' ? bon() : k === 1 ? surcharge() : k === 2 ? quota(MINUTE, '20s') : 'reseau'));
    await n.client.generer(dem());
    expect(n.e.usage!.parModele.haut).toMatchObject({ appels: 3, echecs: 3, nonComptes: 2 });
  });
  it('app fermée pendant un appel : il est déjà compté', async () => {
    const m = monde(() => (): Response => { expect(appelsDe(m, 'haut')).toBe(1); return bon(); });
    await m.client.generer(dem());
  });
  it('chaque erreur est au journal : modèle, code, type de limite, attente demandée, taille, morceau ; jamais la clé ni le cours', async () => {
    const m = monde((id, n) => (id === 'second' ? bon() : n === 1 ? quota(MINUTE, '20s') : n === 2 ? surcharge() : quota(JOUR, '31s')));
    await m.client.generer(dem());
    expect(m.journal).toHaveLength(3);
    const [a, b, c] = m.journal as [string, string, string];
    for (const x of m.journal) { expect(x).toMatch(/haut/); expect(x).toMatch(/chapitre bca:3, morceau 2 sur 3/); expect(x).toMatch(/demande de \d+ Ko/); expect(x).toMatch(/essai \d/); }
    expect(a).toMatch(/429.*par minute/); expect(a).toContain(MINUTE); expect(a).toMatch(/attente demandée par Google : 20 s/);
    expect(b).toMatch(/503.*UNAVAILABLE/); expect(b).toMatch(/overloaded/);
    expect(c).toMatch(/429.*par jour/); expect(c).toContain(JOUR);
    for (const x of m.journal) { expect(x).not.toContain(CLE); expect(x).not.toContain('secret'); }
  });
  it('la ligne du journal garde le morceau et la taille même quand Google écrit un long message', async () => {
    const m = monde((id) => (id === 'haut' ? erreur(429, { status: 'RESOURCE_EXHAUSTED', message: 'x'.repeat(900), details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [1, 2, 3, 4].map(() => ({ quotaId: JOUR, quotaValue: '20' })) }] }) : bon()));
    await m.client.generer(dem());
    expect(m.journal[0]!.slice(0, 500)).toMatch(/demande de \d+ Ko.*morceau 2 sur 3/); // le journal coupe à 500 caractères
  });
  it('réponse inutilisable ou coupée : au journal aussi, avec la raison d\'arrêt donnée par Google', async () => {
    const m = monde((_id, n) => (n === 1 ? flux(morceau(SECRET, 'STOP')) : flux(morceau(SECRET, 'MAX_TOKENS'))));
    await echoue(m.client.generer(dem()));
    expect(m.journal).toHaveLength(2);
    expect(m.journal[1]).toContain('MAX_TOKENS');
    expect(m.journal.join()).not.toContain('secret');
  });
});

// Audit du 26/12/2026 : un modèle retiré par Google (404) arrêtait la génération au lieu de laisser le suivant prendre le relais.
describe('modèle retiré par Google (404)', () => {
  const retire = (): Response => erreur(404, { status: 'NOT_FOUND', message: 'models/x is not found for API version v1beta.' });
  const MESSAGE = (nom: string): string => `Le modèle « ${nom} » n'existe plus chez Google : choisis-en un autre dans Réglages > Compte et Gemini.`;
  it('le modèle suivant prend le relais, l\'écran le dit en une ligne, et le retiré n\'est plus rappelé', async () => {
    const m = monde((id) => (id === 'haut' ? retire() : bon()));
    expect((await m.client.generer(dem(m))).modele).toBe('second');
    expect(m.etats.filter((x) => /n'existe plus/.test(x))).toEqual(['haut n\'existe plus chez Google. second prend le relais.']);
    expect((await m.client.generer(dem(m))).modele).toBe('second');
    expect(m.modeles()).toEqual(['haut', 'second', 'second']);
    expect(m.etats.at(-1)).toBe('haut n\'existe plus chez Google. second prend le relais.');
  });
  it('« Réessayer » : il est essayé de nouveau, une seule fois', async () => {
    const m = monde((id) => (id === 'haut' ? retire() : bon()));
    await m.client.generer(dem());
    await m.client.oublierPauses();
    await m.client.generer(dem());
    await m.client.generer(dem());
    expect(m.modeles()).toEqual(['haut', 'second', 'haut', 'second', 'second']);
  });
  it('niveau « principal » exigé : jamais un moins bon à la place, et le message actuel quand il n\'en reste pas', async () => {
    const m = monde((id) => (id === 'milieu' ? bon() : retire()));
    const e = await echoue(m.client.generer({ ...dem(m), principaux: true, sansLeger: true }));
    expect([e.code, e.message]).toEqual(['refus', MESSAGE('second')]);
    expect(m.modeles()).toEqual(['haut', 'second']);
    // Nouvelle demande : rien n'est renvoyé aux retirés. Avec mon accord pour un moins bon, lui sert.
    const f = await echoue(m.client.generer({ ...dem(), principaux: true, sansLeger: true }));
    expect([f.code, f.message]).toEqual(['refus', MESSAGE('second')]);
    expect((await m.client.generer({ ...dem(), sansLeger: true })).modele).toBe('milieu');
    expect(m.modeles()).toEqual(['haut', 'second', 'milieu']);
  });
  it('tous retirés : chacun essayé une fois, puis le message actuel, sans boucle', async () => {
    const m = monde(() => retire());
    const e = await echoue(m.client.generer(dem()));
    expect([e.code, e.message]).toEqual(['refus', MESSAGE('milieu')]);
    expect(m.modeles()).toEqual(['haut', 'second', 'milieu']);
  });
  it('quota des suivants respecté : le quota épuisé fait attendre, il n\'est pas contourné', async () => {
    const m = monde((id) => (id === 'haut' ? retire() : quota(JOUR)));
    expect((await echoue(m.client.generer(dem()))).code).toBe('attente');
    expect(m.modeles()).toEqual(['haut', 'second', 'milieu']);
  });
  it('clé de secours : un 404 avec elle ne retire pas le modèle des appels gratuits', async () => {
    let secours = true;
    const m = monde((id) => (id !== 'haut' ? quota(JOUR) : secours ? retire() : bon()));
    m.d.cles = async () => ({ normale: CLE, secours: `${CLE}s` });
    m.e.usage = { jour: '2027-01-12', parModele: {}, epuises: ['haut', 'second', 'milieu'], historique: [], secours: { mois: '2027-01', depense: 0 } };
    m.d.reglages().secours.plafondMensuel = 1;
    await echoue(m.client.generer(dem()));
    secours = false;
    m.e.usage = null;
    expect((await m.client.generer(dem())).modele).toBe('haut');
  });
});
