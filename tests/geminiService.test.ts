// Client Gemini (réponses simulées) : file par priorité, descente du classement sur un 429 « par jour », attente sur un 429
// « par minute », réponse vérifiée, réponse coupée, clé dans l'en-tête jamais dans l'adresse.
import { describe, expect, it } from 'vitest';
import type { UsageGemini } from '../src/domain/gemini';
import { avecPlafondTest, reglagesGeminiParDefaut } from '../src/domain/modeles';
import { ClientGemini, ErreurGemini, type DepsGemini } from '../src/services/gemini';

const CLE = 'AIza' + 'x'.repeat(35);
type Rep = { status: number; corps: unknown };
function monde(reponses: (modele: string) => Rep) {
  const appels: { url: string; cle: string | null; modele: string }[] = [];
  const attentes: number[] = [];
  let usage: UsageGemini | null = null;
  const r = reglagesGeminiParDefaut();
  r.classement = [{ id: 'haut', niveau: 1 }, { id: 'milieu', niveau: 2 }, { id: 'bas', niveau: 3 }, { id: 'bas2', niveau: 3 }];
  for (const m of ['haut', 'milieu', 'bas', 'bas2']) r.limites[m] = { parMinute: 5, jetonsMinute: null, parJour: 20 };
  let t = Date.parse('2027-01-12T12:00:00Z');
  const d: DepsGemini = {
    fetch: (async (u: string, init?: RequestInit) => {
      const modele = /models\/([^:]+):/.exec(u)?.[1] ?? '';
      appels.push({ url: u, cle: new Headers(init?.headers).get('x-goog-api-key'), modele });
      const x = reponses(modele);
      return new Response(typeof x.corps === 'string' ? x.corps : JSON.stringify(x.corps), { status: x.status });
    }) as typeof fetch,
    horloge: () => t,
    dormir: async (ms) => { attentes.push(ms); t += ms; },
    cles: async () => ({ normale: CLE, secours: null }),
    reglages: () => r,
    lireUsage: async () => usage,
    ecrireUsage: async (u) => { usage = u; },
    seuil: () => 6,
  };
  return { client: new ClientGemini(d), appels, attentes, usage: () => usage, d };
}
const ok = (json: unknown, finishReason = 'STOP'): Rep => ({ status: 200, corps: { candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(json) }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10 } } });
const quota = (id: string, retry?: string): Rep => ({ status: 429, corps: { error: { details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: id }] }, ...(retry ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: retry }] : [])] } } });
const demande = { tache: 'lecture-page' as const, priorite: 4 as const, consigne: 'c', parties: [{ text: 'x' }], schema: {}, extraction: true, verifier: (j: unknown) => ((j as { a?: number }).a === 1 ? j : null) };

describe('client Gemini', () => {
  it('lecture de page : commence en bas, clé dans l\'en-tête (jamais dans l\'adresse), usage compté', async () => {
    const m = monde(() => ok({ a: 1 }));
    const r = await m.client.generer(demande);
    expect(r).toMatchObject({ modele: 'bas', niveau: 3 });
    expect(m.appels[0]!.cle).toBe(CLE);
    expect(m.appels[0]!.url).not.toContain(CLE);
    expect(m.usage()!.parModele.bas).toMatchObject({ appels: 1, entree: 100, sortie: 10, taches: { 'lecture-page': 1 } });
  });
  it('429 « par jour » : le modèle est marqué épuisé et la tâche descend le classement', async () => {
    const m = monde((mod) => (mod === 'bas' ? quota('GenerateRequestsPerDayPerProjectPerModel-FreeTier') : ok({ a: 1 })));
    expect((await m.client.generer(demande)).modele).toBe('bas2');
    expect(m.usage()!.epuises).toEqual(['bas']);
    expect(m.usage()!.parModele.bas!.erreursQuota).toBe(1);
  });
  it('429 « par minute » : nouvelle tentative après l\'attente indiquée par Google', async () => {
    let n = 0;
    const m = monde(() => (n++ === 0 ? quota('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '12s') : ok({ a: 1 })));
    expect((await m.client.generer(demande)).modele).toBe('bas');
    expect(m.attentes).toContain(12_000);
  });
  it('tout est épuisé : la tâche attend la remise à zéro, sans erreur de quota inventée', async () => {
    const m = monde(() => quota('GenerateRequestsPerDayPerProjectPerModel-FreeTier'));
    const e = await m.client.generer(demande).catch((x) => x as ErreurGemini);
    expect(e).toBeInstanceOf(ErreurGemini);
    expect((e as ErreurGemini).code).toBe('attente');
    expect((e as ErreurGemini).reprise).toBe(Date.parse('2027-01-13T08:00:00Z'));
  });
  it('réponse hors schéma : une nouvelle tentative, puis erreur « invalide »', async () => {
    let n = 0;
    expect((await monde(() => (n++ === 0 ? ok({ a: 2 }) : ok({ a: 1 }))).client.generer(demande)).resultat).toEqual({ a: 1 });
    const e = await monde(() => ok({ a: 2 })).client.generer(demande).catch((x) => x as ErreurGemini);
    expect((e as ErreurGemini).code).toBe('invalide');
  });
  it('réponse coupée sur la limite de longueur : erreur « tronquée » (à redécouper), jamais une lecture de travers', async () => {
    const e = await monde(() => ok({ a: 1 }, 'MAX_TOKENS')).client.generer(demande).catch((x) => x as ErreurGemini);
    expect((e as ErreurGemini).code).toBe('tronquee');
  });
  it('modèle sans réglage de réflexion : la demande repart sans ce réglage', async () => {
    const corps: string[] = [];
    let n = 0;
    const m = monde(() => (n++ === 0 ? { status: 400, corps: 'thinking_level is not supported' } : ok({ a: 1 })));
    const f = m.d.fetch;
    m.d.fetch = (async (u: string, i?: RequestInit) => { corps.push(String(i?.body)); return f(u, i); }) as typeof fetch;
    await m.client.generer(demande);
    expect(corps[0]).toContain('thinkingConfig');
    expect(corps[1]).not.toContain('thinkingConfig');
  });
  it('flashcards : réflexion élevée et plafond de sortie haut ; chaque réponse est comptée, tentatives comprises', async () => {
    const corps: string[] = [];
    let n = 0;
    const m = monde(() => (n++ === 0 ? ok({ a: 2 }) : ok({ a: 1 })));
    const f = m.d.fetch;
    m.d.fetch = (async (u: string, i?: RequestInit) => { corps.push(String(i?.body)); return f(u, i); }) as typeof fetch;
    const niveaux: number[] = [];
    await m.client.generer({ ...demande, tache: 'flashcards', priorite: 2, extraction: false, approfondie: true, surAppel: (x) => { niveaux.push(x); } });
    expect(JSON.parse(corps[0]!).generationConfig).toMatchObject({ maxOutputTokens: 65_536, thinkingConfig: { thinkingLevel: 'high' } });
    expect(niveaux).toEqual([1, 1]);
  });
  it('niveau de départ imposé : seconde lecture d\'une page par le meilleur modèle', async () => {
    expect((await monde(() => ok({ a: 1 })).client.generer({ ...demande, priorite: 2, depart: 1 })).modele).toBe('haut');
  });
  it('version de test : plafond d\'appels par jour et par modèle (ici 4), puis la tâche descend', async () => {
    const m = monde(() => ok({ a: 1 }));
    const r = m.d.reglages();
    m.d.reglages = () => avecPlafondTest({ ...r, plafondTest: 4, limites: { haut: r.limites.haut! } }); // les autres : aucune limite saisie
    const l: string[] = [];
    for (let i = 0; i < 9; i++) l.push((await m.client.generer({ ...demande, tache: 'flashcards', priorite: 2 })).modele);
    expect(l).toEqual([...Array(4).fill('haut'), ...Array(4).fill('milieu'), 'bas']);
    expect(avecPlafondTest({ ...r, limites: { haut: { parMinute: 1, jetonsMinute: null, parJour: 2 } } }).limites.haut).toEqual({ parMinute: 1, jetonsMinute: null, parJour: 2 });
  });
  it('aucun modèle choisi : erreur à part, sans fausse date de reprise', async () => {
    const m = monde(() => ok({ a: 1 }));
    const r = m.d.reglages();
    m.d.reglages = () => ({ ...r, classement: [] });
    const e = (await m.client.generer(demande).catch((x) => x)) as ErreurGemini;
    expect([e.code, e.reprise]).toEqual(['sans-modele', null]);
  });
  it('clé refusée, ou aucune clé : message clair', async () => {
    expect(((await monde(() => ({ status: 400, corps: 'API key not valid' })).client.generer(demande).catch((x) => x)) as ErreurGemini).code).toBe('refus');
    const m = monde(() => ok({ a: 1 }));
    m.d.cles = async () => ({ normale: null, secours: null });
    expect(((await m.client.generer(demande).catch((x) => x)) as ErreurGemini).message).toMatch(/Aucune clé Gemini/);
  });
  // Audit du 26/12/2026 : avec certains VPN, Google refuse le lieu (400 FAILED_PRECONDITION) et le site accusait la clé.
  const VPN = { status: 400, corps: { error: { code: 400, status: 'FAILED_PRECONDITION', message: 'User location is not supported for the API use.' } } };
  const MESSAGE_VPN = 'Gemini refuse ta connexion. Si un VPN est allumé, coupe-le et réessaie. Ta clé n\'est pas en cause.';
  it('VPN, pendant une génération : la connexion est en cause, pas la clé', async () => {
    for (const approfondie of [false, true]) {
      const m = monde(() => VPN);
      const e = (await m.client.generer({ ...demande, approfondie }).catch((x) => x)) as ErreurGemini;
      expect([e.code, e.message, m.appels.length]).toEqual(['refus', MESSAGE_VPN, 1]);
    }
  });
  it('VPN, à la vérification de la clé (liste des modèles) : le même message', async () => {
    const m = monde(() => VPN);
    const e = (await m.client.listerModeles(CLE).catch((x) => x)) as ErreurGemini;
    expect([e.code, e.message]).toEqual(['refus', MESSAGE_VPN]);
  });
  it('vraie mauvaise clé (400 aussi) : le message ne change pas', async () => {
    const mauvaise = { status: 400, corps: { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } } };
    const g = (await monde(() => mauvaise).client.generer(demande).catch((x) => x)) as ErreurGemini;
    expect(g.message).toBe('Clé Gemini refusée par Google : vérifie-la dans Réglages > Compte et Gemini.');
    const l = (await monde(() => mauvaise).client.listerModeles(CLE).catch((x) => x)) as ErreurGemini;
    expect([l.code, l.message]).toEqual(['refus', 'Clé Gemini refusée par Google : vérifie-la (elle commence par « AIza »).']);
  });
  it('une seule file : la demande la plus prioritaire passe d\'abord', async () => {
    const ordre: string[] = [];
    const m = monde(() => ok({ a: 1 }));
    const p = [
      m.client.generer({ ...demande, priorite: 4, parties: [{ text: 'fond' }] }).then(() => ordre.push('fond')),
      m.client.generer({ ...demande, priorite: 4, parties: [{ text: 'fond2' }] }).then(() => ordre.push('fond2')),
      m.client.generer({ ...demande, priorite: 1, parties: [{ text: 'ecran' }] }).then(() => ordre.push('ecran')),
    ];
    await Promise.all(p);
    expect(ordre).toEqual(['fond', 'ecran', 'fond2']); // la première était déjà partie
  });
  it('débit : jamais plus d\'appels par minute que la limite du modèle', async () => {
    const m = monde(() => ok({ a: 1 }));
    for (let i = 0; i < 6; i++) await m.client.generer(demande);
    expect(m.attentes.some((a) => a > 50_000)).toBe(true); // le 6e attend la minute suivante (limite 5)
  });
  it('liste des modèles : toutes les pages, clé dans l\'en-tête', async () => {
    let n = 0;
    const m = monde(() => ok({}));
    m.d.fetch = (async (u: string, i?: RequestInit) => {
      expect(new Headers(i?.headers).get('x-goog-api-key')).toBe(CLE);
      return new Response(JSON.stringify(n++ === 0 ? { models: [{ name: 'models/a', displayName: 'A', supportedGenerationMethods: ['generateContent'] }], nextPageToken: 'p2' } : { models: [{ name: 'models/b', displayName: 'B' }] }));
    }) as typeof fetch;
    const c = new ClientGemini(m.d);
    expect(await c.listerModeles(CLE)).toEqual([{ id: 'a', nom: 'A', methodes: ['generateContent'] }, { id: 'b', nom: 'B', methodes: [] }]);
  });
});

// Test iPad du 24/12/2026 : première page très lisible, mais réponse inutilisable deux fois de suite… avec le même modèle.
describe('première page : deuxième essai avec un autre modèle, sans boucle', () => {
  const lecture = { ...demande, autreModele: [] as string[] };
  const modeles = (m: ReturnType<typeof monde>) => m.appels.map((a) => a.modele);
  const code = async (m: ReturnType<typeof monde>) => ((await m.client.generer(lecture).catch((x) => x as ErreurGemini)) as ErreurGemini).code;
  it('réponse inutilisable ou coupée : un autre modèle répond', async () => {
    for (const rate of [ok({ a: 2 }), ok({ a: 1 }, 'MAX_TOKENS')]) {
      const m = monde((mod) => (mod === 'bas' ? rate : ok({ a: 1 })));
      expect((await m.client.generer(lecture)).modele).toBe('bas2');
      expect(modeles(m)).toEqual(['bas', 'bas2']);
    }
  });
  it('encore inutilisable : deux appels en tout, jamais un troisième', async () => {
    const m = monde(() => ok({ a: 2 }));
    expect(await code(m)).toBe('invalide');
    expect(modeles(m)).toEqual(['bas', 'bas2']);
  });
  it('deuxième modèle en panne ou coupé : la vraie raison, et le premier n\'est plus jamais rappelé pour cette page', async () => {
    let libre = false;
    const m = monde((mod) => (mod === 'bas' ? ok({ a: 2 }) : libre ? ok({ a: 1 }) : quota('GenerateRequestsPerDayPerProjectPerModel-FreeTier')));
    let e = (await m.client.generer(lecture).catch((x) => x as ErreurGemini)) as ErreurGemini;
    expect([e.code, e.inutilisables]).toEqual(['attente', ['bas']]);
    for (let k = 0; k < 3; k++) e = (await m.client.generer({ ...lecture, autreModele: e.inutilisables }).catch((x) => x as ErreurGemini)) as ErreurGemini;
    expect([e.code, e.inutilisables]).toEqual(['attente', ['bas']]);
    expect(modeles(m).filter((x) => x === 'bas')).toHaveLength(1);
    libre = true;
    (await m.d.lireUsage())!.epuises.length = 0;
    expect((await m.client.generer({ ...lecture, autreModele: e.inutilisables })).modele).toBe('bas2');
    // Le deuxième répond mal lui aussi : deux réponses en tout, c'est fini.
    expect(((await monde(() => ok({ a: 2 })).client.generer({ ...lecture, autreModele: ['bas'] }).catch((x) => x as ErreurGemini)) as ErreurGemini).code).toBe('invalide');
  });
  it('un seul modèle choisi : il est essayé une deuxième fois, pas plus', async () => {
    const m = monde(() => ok({ a: 2 }));
    m.d.reglages().classement.splice(0, 3);
    expect(await code(m)).toBe('invalide');
    expect(modeles(m)).toEqual(['bas2', 'bas2']);
  });
  it('panne avant toute réponse : l\'erreur habituelle, le fichier attend', async () => {
    expect(await code(monde(() => quota('GenerateRequestsPerDayPerProjectPerModel-FreeTier')))).toBe('attente');
  });
});
