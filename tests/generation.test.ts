// Génération des flashcards (étape 9), avec un Gemini simulé : étoiles toutes couvertes, sans doublon, reprise sans rien refaire,
// réponses coupées ou inutilisables, quota atteint, fiche remplacée. Textes fictifs, aucun contenu de cours.
import { describe, expect, it } from 'vitest';
import type { Chapitre, FichierSuivi } from '../src/domain/chapitres';
import { lotsAFaire, sansAncienneAttente, type Carte, type Generation, type Profil } from '../src/domain/flashcards';
import { cartesVues, generationsVues, pourLaBase, type Lien } from '../src/domain/memeCours';
import type { InfoPage } from '../src/domain/pages';
import type { ElementTexte, PageElements } from '../src/domain/texteFiche';
import type { Op } from '../src/services/base';
import { jourQuota, type UsageGemini } from '../src/domain/gemini';
import { reglagesGeminiParDefaut } from '../src/domain/modeles';
import { ClientGemini, ErreurGemini, type Demande } from '../src/services/gemini';
import { Generateur, type DepsGeneration } from '../src/services/generation';
import { ErreurLecture } from '../src/services/lecturePdf';

const el = (t: string, x: number, y: number, police = 'Calibri'): ElementTexte => ({ t, x, y, l: t.length * 5, h: 11, police });
const etoile = (n: number, x: number, y: number): ElementTexte => el('\uf0b5'.repeat(n), x, y, 'AAAAAB+Wingdings-Regular');
const elementsDe = (n: number): PageElements => ({ images: 0, traits: [], bleus: [], elements: [
  el(`Titre ${mot(n).slice(4)}`, 50, 780), el(`structure ${mot(n)} alpha situation haute`, 50, 700), etoile(1, 300, 700),
  el(`organe ${mot(n)} beta fonction basse`, 50, 660), etoile(3, 300, 660), el(`detail ${mot(n)} gamma sans repere`, 50, 620), ...['un', 'deux', 'trois'].map((x, i) => el(`pied ${mot(n)} ${x}`, 50, 90 - i * 20))] });
const mot = (n: number): string => `zeta${'abcdefghijklmnopqrstuvwxyz'[n % 26]}${n > 25 ? 'bis' : ''}`;
const page = (n: number, type: InfoPage['type'] = 'tapee'): InfoPage => ({ type, numero: n, empreinte: null, mots: 80, sig: Array.from({ length: 10 }, (_, i) => `s${n}x${i}`).join(' ') });

type Reponse = unknown | Error;
interface Options { parties?: number[]; pages?: number; matiere?: 'bca' | 'biostat'; profil?: Profil; types?: Record<number, InfoPage['type']>; relecture?: boolean }
function monde(o: Options = {}) {
  const nb = o.parties?.[0] ?? o.pages ?? 3;
  const matiere = o.matiere ?? 'bca';
  const store = { cartes: new Map<string, Carte>(), generations: new Map<string, Generation>() };
  const corbeille = new Map<string, Carte>();
  const autres: FichierSuivi[] = [];
  const f = { id: 'f1', drive: 'f1', md5: 'm1', modifie: 'd', couverture: true, pages: [page(0), ...Array.from({ length: nb }, (_, i) => page(i + 1, o.types?.[i + 2]))], identification: null } as unknown as FichierSuivi;
  const c = { cle: `${matiere}:1`, matiere, numero: 1, titre: 'Chapitre fictif', parties: [{ n: 1, etape: null, edition: '2026-2027', fichier: 'f1', document: 'f1', debut: 2, fin: nb + 1, nouvelles: nb }] } as unknown as Chapitre;
  // Un PDF par partie : les numéros de page recommencent à 2 dans chacun, le contenu est différent.
  const decalages = new Map([['f1', 0]]);
  (o.parties ?? []).slice(1).forEach((k, i) => {
    const id = `f${i + 2}`;
    const d = o.parties!.slice(0, i + 1).reduce((a, b) => a + b, 0);
    decalages.set(id, d);
    autres.push({ ...f, id, drive: id, md5: `m${id}`, pages: [page(0), ...Array.from({ length: k }, (_, j) => page(d + j + 1))] } as unknown as FichierSuivi);
    c.parties.push({ ...c.parties[0]!, n: i + 2, fichier: id, document: id, debut: 2, fin: k + 1, nouvelles: k });
  });
  const e = { t: 1_000_000, ids: 0, relecture: o.relecture ?? true, journal: [] as unknown[], coupe: null as null | number, ecritures: 0, prets: true, modeles: true, enLigne: true, drive: null as Error | null, ouvertures: 0 };
  const appels: { genre: 'cartes' | 'ciblee' | 'relecture' | 'page'; texte: string; dem: Demande<unknown> }[] = [];
  const m = {
    e, f, c, store, appels, corbeille, autres, decalages,
    repondre: null as null | ((genre: string, texte: string, n: number) => Reponse | undefined | Promise<Reponse | undefined>),
    generer: null as null | DepsGeneration['generer'],
    oublierPauses: null as null | (() => Promise<void>),
    cartes: () => [...store.cartes.values()],
    g: () => store.generations.get(c.cle)!,
    neuf: (x: { autour?: (d: DepsGeneration) => DepsGeneration; dort?: DepsGeneration['dort']; revisee?: (id: string) => boolean; commencee?: DepsGeneration['commencee']; espion?: (ops: Op[]) => void } = {}) => new Generateur({ ...(x.autour?.(deps) ?? deps), ...(x.dort ? { dort: x.dort } : {}), ...(x.revisee ? { revisee: x.revisee } : {}), ...(x.commencee ? { commencee: x.commencee } : {}), ecrire: async (ops) => { x.espion?.(ops); await (x.autour?.(deps) ?? deps).ecrire(ops); } }),
  };
  // Réponse par défaut : une carte par notion étoilée du texte (ou demandée), et tout est « bonne » à la relecture.
  const defaut = (genre: string, texte: string): unknown => {
    if (genre === 'page') return { formules: [], lignes: [] };
    if (genre === 'relecture') return { cartes: (JSON.parse(/=== CARTES À RELIRE ===\n(.*)/.exec(texte)![1]!) as { id: string }[]).map((x) => ({ id: x.id, avis: 'bonne' })) };
    const vises = genre === 'ciblee' ? [...texte.split('=== CARTES DÉJÀ')[1]!.matchAll(/N(\d+) \(/g)].map((x) => Number(x[1])) : [...texte.matchAll(/⟦N(\d+) /g)].map((x) => Number(x[1]));
    return { cartes: vises.map((n) => carte(texte, n)), dejaCouvertes: [] };
  };
  const deps: DepsGeneration = {
    fichiers: () => [f, ...autres], chapitre: () => c,
    ouvrir: async (x) => { e.ouvertures++; if (e.drive) throw e.drive; return { elements: Array.from({ length: x.pages!.length }, (_, i) => elementsDe(i && i + (decalages.get(x.id) ?? 0))), jpeg: async (n) => new Uint8Array([n]), fermer: async () => undefined }; },
    generer: async <T,>(dem: Demande<T>) => {
      if (m.generer) return m.generer(dem);
      const texte = dem.parties.map((p) => ('text' in p ? p.text : '')).join('\n');
      const genre = dem.tache === 'lecture-page' ? 'page' : texte.includes('=== CARTES À RELIRE') ? 'relecture' : texte.split('=== CARTES DÉJÀ')[1]?.match(/N\d+ \(/) ? 'ciblee' : 'cartes';
      appels.push({ genre, texte, dem: dem as Demande<unknown> });
      e.t += 1000;
      const r = (await m.repondre?.(genre, texte, appels.length)) ?? defaut(genre, texte);
      if (r instanceof Error) throw r;
      const niveau = dem.depart ?? (dem.tache === 'lecture-page' ? 3 : 1);
      dem.surAppel?.(niveau, `modele-${niveau}`);
      const v = dem.verifier(r);
      if (v === null) { await dem.surEchec?.(true); throw new ErreurGemini('invalide', 'inutilisable'); }
      return { resultat: v, modele: `modele-${niveau}`, niveau };
    },
    cartes: m.cartes, generations: () => [...store.generations.values()],
    ecrire: async (ops: Op[]) => {
      if (e.coupe !== null && e.ecritures >= e.coupe) throw new Error('app fermée');
      e.ecritures++;
      for (const x of structuredClone(ops)) if ('vers' in x) { const v = store.cartes.get(x.id as string); if (v) { corbeille.set(v.id, v); store.cartes.delete(v.id); } } else if ('put' in x) (x.store === 'flashcards' ? store.cartes : store.generations).set(x.put.id as string, x.put as never);
    },
    profil: () => o.profil ?? 'cours', relecture: () => e.relecture, peutTravailler: () => e.prets, oublierPauses: async () => m.oublierPauses?.(), modelesChoisis: () => e.modeles, horloge: () => e.t, nouvelId: () => `k${++e.ids}`,
    journal: (_c, x) => e.journal.push(x), notifier: () => undefined,
  };
  return m;
}
const carte = (texte: string, n: number, plus: object = {}) => {
  const avant = texte.slice(0, texte.indexOf(`⟦N${n} `)).split('\n').at(-1)!.trim();
  const p = Number([...texte.slice(0, texte.indexOf(`⟦N${n} `)).matchAll(/=== PAGE (\d+)/g)].at(-1)![1]);
  return { paquet: 'cours', recto: `Question sur ${avant} ?`, verso: `réponse ${avant}`, detail: 3, notions: [n], page: p, extrait: avant, ...plus };
};
const finir = async (g: Generateur, m: ReturnType<typeof monde>): Promise<void> => { await g.demander(m.c.matiere, 1); await attendre(g); };
const attendre = async (g: Generateur): Promise<void> => { for (let i = 0; i < 200; i++) await new Promise((ok) => setImmediate(ok)); expect(g.enCours).toBeNull(); };
const genres = (m: ReturnType<typeof monde>): string[] => m.appels.map((a) => a.genre);
const pagesEnvoyees = (texte: string): string[] => [...texte.matchAll(/=== ((?:PARTIE \d+(?: \(fichier \d+\))?, )?PAGE \d+) ===/g)].map((x) => x[1]!);
const aRelire = (texte: string): { id: string; recto: string; verso: string; page: string; etoiles: number }[] => JSON.parse(/=== CARTES À RELIRE ===\n(.*)/.exec(texte)![1]!) as never;
// Des appels envoyés et ratés, comme les compte le vrai client : jamais plus que ce qui est permis.
const rater = async (dem: Demande<unknown>, nb: number, modele = 'gemini-helium'): Promise<void> => {
  for (let i = 0; i < Math.min(nb, dem.echecsPermis ?? Infinity); i++) { dem.surAppel?.(1, modele); await dem.surEchec?.(true); }
};
// Le vrai client Gemini, avec un faux réseau : `repondre` rend le JSON de la réponse, null pour une surcharge (503), une erreur pour une coupure, une réponse telle quelle. Rend les modèles appelés.
const vraiClient = (m: ReturnType<typeof monde>, repondre: (texte: string, modele: string) => unknown, parJour: number | null = null): string[] => {
  const r = reglagesGeminiParDefaut();
  r.classement = [{ id: 'gemini-helium', niveau: 1 }, { id: 'gemini-4-hydrogen', niveau: 1 }, { id: 'gemini-3.8-flash', niveau: 2 }, { id: 'gemini-3.5-flash-lite', niveau: 3 }];
  if (parJour !== null) r.limites = Object.fromEntries(r.classement.map((x) => [x.id, { parMinute: null, jetonsMinute: null, parJour }]));
  let usage: UsageGemini | null = null;
  const envoyes: string[] = [];
  const client = new ClientGemini({
    fetch: (async (url: string, init?: RequestInit) => {
      envoyes.push(/models\/([^:]+):/.exec(url)![1]!);
      const j = repondre((JSON.parse(String(init!.body)) as { contents: { parts: { text: string }[] }[] }).contents[0]!.parts[0]!.text, envoyes.at(-1)!);
      if (j instanceof Error) throw j;
      if (j instanceof Response) return j;
      if (j === null) return new Response(JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE' } }), { status: 503 });
      return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(j) }] } }] }), { status: 200 });
    }) as typeof fetch,
    horloge: () => m.e.t, dormir: async (ms) => { m.e.t += ms; }, cles: async () => ({ normale: 'x', secours: null }), reglages: () => r,
    lireUsage: async () => usage, ecrireUsage: async (u) => { usage = u; }, seuil: () => 6, enLigne: () => m.e.enLigne,
  });
  m.generer = (d) => client.generer(d);
  m.oublierPauses = () => client.oublierPauses();
  return envoyes;
};
const sansDoublon = (l: Carte[]): boolean => new Set(l.map((c) => c.recto)).size === l.length;
const couvertes = (l: Carte[]): number => new Set(l.filter((c) => c.etat === 'active').flatMap((c) => c.notions)).size;

describe('génération des flashcards', () => {
  it('une fiche : toutes les notions à étoiles ont une carte, sans doublon, en 2 appels (génération et relecture)', async () => {
    const m = monde();
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'relecture']);
    expect(couvertes(m.cartes())).toBe(6);
    expect(sansDoublon(m.cartes())).toBe(true);
    expect(m.cartes().every((c) => c.etat === 'active' && c.source.page >= 2 && c.signe === null)).toBe(true);
    expect(m.cartes().filter((c) => c.etoiles === 3)).toHaveLength(3);
    expect(m.g()).toMatchObject({ travail: null, manquantes: [], bilans: [{ pages: 3, cartes: 6, appels: { 1: 2, 2: 0, 3: 0 } }] });
  });
  it('ordre de grandeur : calculé à chaque envoi sur les pages qui ont du texte ; le site ne coupe jamais', async () => {
    const m = monde({ parties: [3, 2], types: { 3: 'image' } }); // une page de schéma dans la première partie : lue par Gemini, sans texte
    m.repondre = (genre, texte) => (genre !== 'cartes' ? undefined : { cartes: [...texte.matchAll(/⟦N(\d+) /g)].map((x) => carte(texte, Number(x[1]))).concat(Array.from({ length: 40 }, (_, i) => ({ ...carte(texte, 1), recto: `Autre ${m.appels.length}-${i} ?`, notions: [] }) as never)) });
    await finir(m.neuf(), m);
    const ecritures = m.appels.filter((a) => a.genre === 'cartes');
    expect(ecritures.map((a) => /Ordre de grandeur pour ces (\d+) pages.* (\d+) en tout\./.exec(a.dem.consigne)?.slice(1))).toEqual([['2', '10'], ['2', '10']]);
    expect(m.cartes().filter((c) => c.etat === 'active')).toHaveLength(88); // 8 à étoiles et 80 autres : toutes gardées
  });
  it('notion à étoiles oubliée : une génération ciblée sur elle seulement', async () => {
    const m = monde();
    m.repondre = (genre, texte) => (genre === 'cartes' ? { cartes: [1, 3, 4, 5, 6].map((n) => carte(texte, n)), dejaCouvertes: [] } : undefined);
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'ciblee', 'relecture']);
    expect(m.appels[1]!.texte).toMatch(/N2 \(/);
    expect(m.appels[1]!.texte.split('=== CARTES DÉJÀ')[1]).not.toMatch(/N1 \(/);
    expect(m.appels[1]!.dem.consigne).not.toContain('Ordre de grandeur');
    expect(couvertes(m.cartes())).toBe(6);
    expect(sansDoublon(m.cartes())).toBe(true);
  });
  it('notion jamais couverte : deux essais, puis signalée ; « Réessayer » relance sur elle seulement', async () => {
    const m = monde();
    m.repondre = (genre, texte) => (genre === 'cartes' ? { cartes: [1, 3, 4, 5, 6].map((n) => carte(texte, n)) } : genre === 'ciblee' ? { cartes: [carte(texte, 2, { notions: [] })] } : undefined);
    const g = m.neuf();
    await finir(g, m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'ciblee', 'ciblee', 'relecture']);
    expect(m.g().manquantes).toHaveLength(1);
    expect(m.g().manquantes[0]).toMatchObject({ etoiles: 3, page: 2 });
    m.repondre = null;
    await g.demanderManquantes(m.g().id);
    await attendre(g);
    expect(m.appels.slice(4).map((a) => a.genre)).toEqual(['ciblee', 'relecture']);
    expect(m.g()).toMatchObject({ manquantes: [], travail: null });
    expect(couvertes(m.cartes())).toBe(6);
    expect(m.g().bilans.at(-1)!.pages).toBe(0); // aucune page comptée deux fois
  });
  it('recto en double dans la réponse : une seule carte, qui prend les deux notions', async () => {
    const m = monde();
    m.repondre = (genre, texte) => (genre === 'cartes' ? { cartes: [1, 2, 3, 4, 5, 6].map((n) => carte(texte, n, n < 3 ? { recto: n === 1 ? 'Même question ?' : 'même  QUESTION ?' } : {})) } : undefined);
    await finir(m.neuf(), m);
    expect(m.cartes()).toHaveLength(5);
    expect(couvertes(m.cartes())).toBe(6);
    expect(m.cartes().find((c) => c.recto === 'Même question ?')).toMatchObject({ etoiles: 3 });
  });
  it('doublon de sens vu à la relecture : archivé, jamais effacé, et la carte gardée prend sa notion', async () => {
    const m = monde();
    m.repondre = (genre, texte) => {
      if (genre !== 'relecture') return undefined;
      const l = JSON.parse(/=== CARTES À RELIRE ===\n(.*)/.exec(texte)![1]!) as { id: string }[];
      return { cartes: l.map((x, i) => ({ id: x.id, avis: i === 2 ? 'douteuse' : i === 3 ? 'a-corriger' : 'bonne', raison: i === 2 ? 'trop vague' : '', verso: i === 3 ? 'réponse corrigée' : '', doublonDe: i === 1 ? l[0]!.id : '' })) };
    };
    await finir(m.neuf(), m);
    expect(m.cartes().map((c) => c.etat)).toEqual(['active', 'archivee', 'active', 'active', 'active', 'active']);
    expect(m.cartes()[0]).toMatchObject({ etoiles: 3 });
    expect(m.cartes()[2]).toMatchObject({ signe: 'douteuse', raison: 'trop vague' });
    expect(m.cartes()[3]).toMatchObject({ verso: 'réponse corrigée', signe: null });
    expect(couvertes(m.cartes())).toBe(6);
    expect(m.g().manquantes).toEqual([]);
  });
  it('app fermée à n\'importe quel moment : la suite reprend, sans carte en double ni appel déjà enregistré refait', async () => {
    const temoin = monde();
    await finir(temoin.neuf(), temoin);
    for (let coupe = 1; coupe < temoin.e.ecritures; coupe++) {
      const m = monde();
      m.e.coupe = coupe;
      const g = m.neuf();
      await g.demander('bca', 1);
      for (let i = 0; i < 100; i++) await new Promise((ok) => setImmediate(ok));
      const avant = m.appels.length;
      m.e.coupe = null; // réouverture de l'app
      const g2 = m.neuf();
      await g2.reprendre(true);
      expect(m.g().travail).toBeNull();
      expect(couvertes(m.cartes())).toBe(6);
      expect(sansDoublon(m.cartes())).toBe(true);
      expect(m.appels.length - 2).toBeLessThanOrEqual(1); // au plus l'appel dont la réponse n'avait pas encore été écrite
      expect(avant).toBeGreaterThan(0);
    }
  });
  it('réponse coupée : le lot est redécoupé, jamais redemandé à l\'identique', async () => {
    const m = monde({ pages: 4 });
    m.repondre = (genre, _t, n) => (genre === 'cartes' && n === 1 ? new ErreurGemini('tronquee', 'coupée') : undefined);
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'cartes', 'cartes', 'relecture']);
    expect(m.appels[1]!.texte.match(/=== PAGE/g)).toHaveLength(2);
    expect(couvertes(m.cartes())).toBe(8);
    expect(m.appels[2]!.texte).toMatch(/c1 : Question sur/); // les cartes du premier morceau sont données au second
  });
  it('relecture coupée : refaite en deux moitiés ; relecture inutilisable : cartes montrées comme douteuses', async () => {
    const m = monde();
    m.repondre = (genre, _t, n) => (genre === 'relecture' && n === 2 ? new ErreurGemini('tronquee', 'coupée') : undefined);
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'relecture', 'relecture', 'relecture']);
    expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
    const n = monde();
    n.repondre = (genre) => (genre === 'relecture' ? { cartes: [] } : undefined);
    await finir(n.neuf(), n);
    expect(n.cartes().every((c) => c.etat === 'active' && c.signe === 'douteuse')).toBe(true);
    expect(n.g().travail).toBeNull();
  });
  it('aucun modèle choisi : dit comme tel (pas une attente de quota), et repart dès qu\'un modèle est choisi', async () => {
    const m = monde();
    m.repondre = () => (m.e.modeles ? undefined : new ErreurGemini('sans-modele', 'Aucun modèle Gemini choisi.'));
    m.e.modeles = false;
    const g = m.neuf();
    await finir(g, m);
    expect(m.g().travail).toMatchObject({ erreur: { code: 'sans-modele', reprise: null } });
    expect(m.e.journal).toEqual([]);
    await g.reprendre();
    expect(m.appels).toHaveLength(1); // toujours aucun modèle : aucun appel
    // Travail arrêté par l'ancienne version, qui l'avait noté comme une attente jusqu'au lendemain.
    m.g().travail!.erreur = { code: 'attente', message: 'Aucun modèle Gemini choisi : ouvre Réglages > Compte et Gemini.', reprise: 9_000_000 };
    m.e.modeles = true;
    await g.reprendre();
    expect(m.g().travail).toBeNull();
    expect(m.cartes().some((c) => c.etat === 'active')).toBe(true);
  });
  it('quota du jour atteint : attend la remise à zéro sans perdre ce qui est fait, puis reprend seule', async () => {
    const m = monde();
    m.repondre = (genre, _t, n) => (genre === 'relecture' && n === 2 ? new ErreurGemini('attente', 'Quota Gemini atteint', 9_000_000) : undefined);
    const g = m.neuf();
    await finir(g, m);
    expect(m.g().travail).toMatchObject({ etape: 'relecture', erreur: { code: 'attente', reprise: 9_000_000 } });
    expect(m.cartes().every((c) => c.etat === 'en-relecture')).toBe(true); // jamais montrées avant la relecture
    expect(m.e.journal).toEqual([]); // une attente n'est pas une erreur
    await g.reprendre();
    expect(m.appels).toHaveLength(2); // trop tôt : aucun appel
    m.e.t = 9_000_001;
    await g.reprendre();
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'relecture', 'relecture']);
    expect(m.g().travail).toBeNull();
  });
  describe('Gemini en panne', () => {
    const MIN = 60_000;
    it('la vraie raison et l\'heure de reprise sont gardées ; pas d\'appel avant l\'heure ; les morceaux finis ne sont pas refaits', async () => {
      const m = monde({ parties: [13, 9, 15] }); // comme « Le cycle cellulaire » : 3 PDF, 37 pages
      let panne = true;
      m.repondre = (_g, _t, n) => (panne && n > 2 ? new ErreurGemini('surcharge', 'Aucun modèle Gemini n\'est libre pour l\'instant (Helium : surchargé chez Google).', m.e.t + 10 * MIN) : undefined);
      const g = m.neuf();
      await finir(g, m);
      expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'cartes', 'cartes']);
      expect(m.g().travail).toMatchObject({ total: 3, etape: 'cartes', erreur: { code: 'surcharge' } });
      expect(m.g().travail!.lots).toHaveLength(1);
      expect(m.g().travail!.erreur!.message).toMatch(/Helium : surchargé/);
      const ecrites = m.cartes().map((c) => c.id);
      expect(ecrites).toHaveLength(44);
      for (let i = 0; i < 5; i++) await g.reprendre(); // app rouverte plusieurs fois
      expect(m.appels).toHaveLength(3);
      panne = false;
      m.e.t += 11 * MIN;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'cartes', 'cartes', 'cartes', 'relecture']);
      expect(ecrites.every((id) => m.cartes().some((c) => c.id === id && c.etat === 'active'))).toBe(true);
      expect(couvertes(m.cartes())).toBe(74);
    });
    it('panne qui dure : reprises automatiques de plus en plus espacées, puis une par heure ; « Réessayer » marche toujours', async () => {
      const m = monde();
      let panne = true;
      const heures: number[] = [];
      m.repondre = () => { heures.push(m.e.t); return panne ? new ErreurGemini('surcharge', 'surchargé') : undefined; };
      const g = m.neuf();
      await finir(g, m);
      const debut = m.e.t;
      for (let i = 0; i < 6 * 60; i++) { m.e.t = debut + i * MIN; await g.reprendre(); } // 6 heures, l'app rouverte chaque minute
      expect(m.appels.length).toBeLessThanOrEqual(4 + 6);
      heures.slice(4).forEach((t, i) => expect(t - heures[i + 3]!).toBeGreaterThanOrEqual(60 * MIN));
      const avant = m.appels.length;
      panne = false;
      await g.reprendre(true);
      expect(m.appels.length).toBeGreaterThan(avant);
      expect(m.g().travail).toBeNull();
    });
    it('modèles déjà en pause : aucun appel envoyé, donc pas compté comme un essai raté', async () => {
      const m = monde();
      m.repondre = (_g, _t, n) => (n <= 6 ? new ErreurGemini('surcharge', 'surchargé', m.e.t + MIN) : undefined);
      const g = m.neuf();
      await finir(g, m);
      for (let i = 0; i < 6; i++) { m.e.t += 2 * MIN; await g.reprendre(); }
      expect(m.g().travail).toBeNull();
    });
    it('app quittée pendant la demande : reprise dès le retour, sans rapprocher les reprises d\'une vraie panne', async () => {
      const m = monde();
      m.repondre = (_g, _t, n) => { if (n > 2) return undefined; m.appels.at(-1)!.dem.surAppel?.(1, 'modele-1'); return new ErreurGemini('interrompue', 'arrière-plan'); };
      const g = m.neuf();
      await finir(g, m);
      expect(m.g().travail!.erreur!.reprise).toBeLessThanOrEqual(m.e.t);
      expect(m.g().travail!.echecs ?? 0).toBe(0);
      await g.reprendre();
      await g.reprendre();
      expect(m.g().travail).toBeNull();
    });
    it('écriture, notions oubliées et relecture refusent Flash-Lite ; la lecture d\'une page scannée l\'accepte', async () => {
      const m = monde({ types: { 2: 'scannee' } });
      m.repondre = (genre, texte, n) => (genre === 'cartes' && n === 2 ? { cartes: [carte(texte, 1)] } : undefined);
      await finir(m.neuf(), m);
      expect(m.appels.map((a) => a.genre)).toEqual(expect.arrayContaining(['page', 'cartes', 'ciblee', 'relecture']));
      for (const a of m.appels) expect([a.genre, !!a.dem.sansLeger]).toEqual([a.genre, a.genre !== 'page']);
    });
    it('app quittée sans cesse pendant la demande : au plus un essai par demi-heure, jamais bloqué jusqu\'au lendemain', async () => {
      const m = monde();
      m.repondre = () => { m.appels.at(-1)!.dem.surAppel?.(1, 'modele-1'); return new ErreurGemini('interrompue', 'arrière-plan'); }; // partie, puis coupée
      const g = m.neuf();
      await finir(g, m);
      const debut = m.e.t;
      for (let i = 0; i < 4 * 60; i++) { m.e.t = debut + i * MIN; await g.reprendre(); }
      expect(m.appels.length).toBeLessThanOrEqual(11);
      expect(m.g().travail!.erreur!.reprise! - m.e.t).toBeLessThanOrEqual(30 * MIN);
    });
    it('arrêt passager : une heure de reprise est toujours notée, pour repartir sans que je touche à rien', async () => {
      const m = monde();
      m.repondre = () => new ErreurGemini('reseau', 'injoignable');
      await finir(m.neuf(), m);
      expect(m.g().travail!.erreur!.reprise).not.toBeNull();
    });
    it('hors ligne : repart dès que le réseau revient, sans délai', async () => {
      const m = monde();
      m.repondre = (_g, _t, n) => (n <= 8 ? new ErreurGemini('hors-ligne', 'Pas de réseau sur l\'iPad.') : undefined);
      const g = m.neuf();
      await finir(g, m);
      for (let i = 0; i < 8; i++) await g.reprendre();
      expect(m.g().travail).toBeNull();
    });
    it('délai dépassé sur un gros morceau : il est coupé en deux pour la reprise', async () => {
      const m = monde({ pages: 14 });
      m.repondre = (_g, _t, n) => (n === 1 ? new ErreurGemini('delai', 'trop long', m.e.t + 10 * MIN) : undefined);
      const g = m.neuf();
      await finir(g, m);
      expect(m.g().travail!.lots.map((l) => l.pages.length)).toEqual([7, 7]);
      m.e.t += 11 * MIN;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(couvertes(m.cartes())).toBe(28);
    });
    it('délai dépassé sur la relecture : les cartes sont relues par moitiés à la reprise, sans être réécrites', async () => {
      const m = monde();
      m.repondre = (_g, _t, n) => (n === 2 ? new ErreurGemini('delai', 'trop long') : undefined);
      const g = m.neuf();
      await finir(g, m);
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'relecture', 'relecture', 'relecture']);
    });
    it('chaque demande dit au journal de quel morceau il s\'agit, sans texte du cours ; le relais est montré à l\'écran', async () => {
      const m = monde({ pages: 40 });
      const vus: string[] = [];
      const g = m.neuf();
      m.repondre = () => { m.appels.at(-1)!.dem.surEtat?.('Helium : quota du jour atteint. Hydrogen prend le relais.', true, false); vus.push(g.detail, g.relais); return undefined; };
      await finir(g, m);
      expect(m.appels.map((a) => a.dem.contexte)).toEqual(['chapitre bca:1, morceau 1 sur 2 (20 pages), cartes', 'chapitre bca:1, morceau 2 sur 2 (20 pages), cartes', 'chapitre bca:1, relecture de 80 cartes (40 pages)']);
      expect(vus.filter((x) => /Hydrogen prend le relais/.test(x)).length).toBeGreaterThan(0);
    });
  });
  it('erreur définitive (clé refusée) : pas de boucle, message gardé, « Réessayer » repart', async () => {
    const m = monde();
    m.repondre = (_g, _t, n) => (n === 1 ? new ErreurGemini('refus', 'Clé Gemini refusée par Google') : undefined);
    const g = m.neuf();
    await finir(g, m);
    await g.reprendre();
    expect(m.appels).toHaveLength(1);
    expect(m.g().travail!.erreur).toMatchObject({ code: 'refus', message: 'Clé Gemini refusée par Google' });
    await g.reprendre(true);
    expect(m.g().travail).toBeNull();
  });
  describe('moins d\'appels : morceaux de 20 pages, une seule relecture à la fin', () => {
    it('trois PDF de 13, 9 et 15 pages : 4 appels ; une partie de 20 pages : 2', async () => {
      const m = monde({ parties: [13, 9, 15] });
      const g = m.neuf();
      await finir(g, m);
      expect(genres(m)).toEqual(['cartes', 'cartes', 'cartes', 'relecture']);
      expect(m.appels.slice(0, 3).map((a) => pagesEnvoyees(a.texte).length)).toEqual([13, 9, 15]); // jamais deux parties dans une même demande d'écriture
      expect(couvertes(m.cartes())).toBe(74);
      expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
      expect(m.g()).toMatchObject({ travail: null, manquantes: [], bilans: [{ pages: 37, cartes: 74, parties: [1, 2, 3], appels: { 1: 4, 2: 0, 3: 0 }, modeles: { 'modele-1': { reussis: 4, rates: 0 } } }] });
      const n = monde({ pages: 20 });
      await finir(n.neuf(), n);
      expect(genres(n)).toEqual(['cartes', 'relecture']);
    });
    it('relecture : chaque page et chaque carte disent leur partie, car les numéros se répètent d\'un PDF à l\'autre', async () => {
      const m = monde({ parties: [3, 4] });
      await finir(m.neuf(), m);
      const { texte } = m.appels.at(-1)!;
      expect(pagesEnvoyees(texte)).toEqual(['PARTIE 1, PAGE 2', 'PARTIE 1, PAGE 3', 'PARTIE 1, PAGE 4', 'PARTIE 2, PAGE 2', 'PARTIE 2, PAGE 3', 'PARTIE 2, PAGE 4', 'PARTIE 2, PAGE 5']);
      expect(aRelire(texte).map((c) => c.page)).toEqual(['PARTIE 1, PAGE 2', 'PARTIE 1, PAGE 2', 'PARTIE 1, PAGE 3', 'PARTIE 1, PAGE 3', 'PARTIE 1, PAGE 4', 'PARTIE 1, PAGE 4', ...[2, 3, 4, 5].flatMap((p) => [`PARTIE 2, PAGE ${p}`, `PARTIE 2, PAGE ${p}`])]);
      for (const c of aRelire(texte)) expect(texte.split(`=== ${c.page} ===`)[1]!.split('\n===')[0]).toContain(c.verso.replace('réponse ', '')); // la bonne page de la bonne partie
      expect(texte).not.toMatch(/⟦N\d/); // les numéros de notions recommencent à chaque morceau : ils tromperaient la relecture
    });
    it('deux PDF pour une même partie, avec les mêmes numéros de page : jamais confondus', async () => {
      const m = monde({ parties: [2, 2] });
      m.c.parties[1]!.n = 1;
      await finir(m.neuf(), m);
      const pages = pagesEnvoyees(m.appels.at(-1)!.texte);
      expect(new Set(pages).size).toBe(4);
      expect(new Set(aRelire(m.appels.at(-1)!.texte).map((c) => c.page))).toEqual(new Set(pages));
      expect(couvertes(m.cartes())).toBe(8);
    });
    it('plus de 100 cartes : relecture en deux fois, sans rien relire deux fois ; les autres cartes sont données pour les doublons', async () => {
      const m = monde({ parties: [3, 3] });
      m.repondre = (genre, texte, n) => (genre === 'cartes' ? { cartes: Array.from({ length: 65 }, (_, i) => carte(texte, (i % 6) + 1, { recto: `Question ${n} numéro ${i} ?`, verso: `réponse ${n} ${i}`, notions: i < 6 ? [i + 1] : [] })) } : undefined);
      await finir(m.neuf(), m);
      expect(genres(m)).toEqual(['cartes', 'cartes', 'relecture', 'relecture']);
      const [a, b] = m.appels.slice(2).map((x) => aRelire(x.texte).map((c) => c.recto)) as [string[], string[]];
      expect([a.length, b.length]).toEqual([65, 65]);
      expect(new Set([...a, ...b]).size).toBe(130);
      expect(pagesEnvoyees(m.appels[2]!.texte).every((p) => p.startsWith('PARTIE 1,'))).toBe(true); // seulement les pages utiles
      expect(m.appels[3]!.texte.split('=== CARTES DÉJÀ CRÉÉES ===')[1]!.match(/Question 1 numéro/g)).toHaveLength(65);
      expect(m.cartes().every((c) => c.etat === 'active')).toBe(true);
    });
    it('relecture trop lente ou coupée : en deux fois, sans rien réécrire', async () => {
      for (const code of ['delai', 'tronquee'] as const) {
        const m = monde({ parties: [13, 9, 15] });
        m.repondre = (_g, _t, n) => (n === 4 ? new ErreurGemini(code, 'x') : undefined);
        const g = m.neuf();
        await finir(g, m);
        await g.reprendre();
        expect(genres(m)).toEqual(['cartes', 'cartes', 'cartes', 'relecture', 'relecture', 'relecture']);
        expect(m.appels.slice(4).map((a) => aRelire(a.texte).length)).toEqual([37, 37]);
        expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
      }
    });
    it('grosse relecture inutilisable : refaite en deux fois avant de renoncer, pour ne pas marquer tout le chapitre', async () => {
      const m = monde({ parties: [13, 9, 15] });
      m.repondre = (_g, _t, n) => (n === 4 ? { cartes: [] } : undefined);
      await finir(m.neuf(), m);
      expect(genres(m).slice(3)).toEqual(['relecture', 'relecture', 'relecture']);
      expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
    });
    it('app fermée ou erreur à n\'importe quel moment, avec trois PDF : jamais une page réécrite, aucun appel enregistré refait', async () => {
      const temoin = monde({ parties: [3, 2, 3] });
      await finir(temoin.neuf(), temoin);
      for (let coupe = 1; coupe < temoin.e.ecritures; coupe++) {
        const m = monde({ parties: [3, 2, 3] });
        m.e.coupe = coupe;
        const g = m.neuf();
        await g.demander('bca', 1);
        for (let i = 0; i < 100; i++) await new Promise((ok) => setImmediate(ok));
        const ecrites = m.cartes().map((c) => c.id);
        m.e.coupe = null;
        await m.neuf().reprendre(true);
        expect(m.g().travail).toBeNull();
        expect(m.appels.length - 4).toBeLessThanOrEqual(1);
        expect(ecrites.every((id) => m.store.cartes.has(id))).toBe(true);
        expect(couvertes(m.cartes())).toBe(16);
        expect(m.cartes()).toHaveLength(16);
        expect(m.g().bilans[0]).toMatchObject({ pages: 8, cartes: 16 });
      }
    });
    it('partie demandée pendant la relecture : elle est écrite, puis tout ce qui reste est relu', async () => {
      const m = monde({ parties: [2, 2] });
      const g = m.neuf();
      m.repondre = (genre, _t, n) => (genre === 'relecture' && n === 2 ? new ErreurGemini('surcharge', 'x', m.e.t + 600_000) : undefined);
      await g.demander('bca', 1, 1);
      await attendre(g);
      expect(m.g().travail).toMatchObject({ lots: [], etape: 'relecture' });
      await g.demander('bca', 1, 2);
      await attendre(g);
      expect(genres(m)).toEqual(['cartes', 'relecture', 'cartes', 'relecture']);
      expect(m.g().travail).toBeNull();
      expect(couvertes(m.cartes())).toBe(8);
    });
    it('fiche remplacée avant la relecture : seule la page ajoutée est écrite, les cartes sont relues sur les nouveaux numéros', async () => {
      const m = monde({ parties: [3, 2] });
      const g = m.neuf();
      m.repondre = (genre, _t, n) => (genre === 'relecture' && n === 3 ? new ErreurGemini('surcharge', 'x', m.e.t) : undefined);
      await finir(g, m);
      m.f.md5 = 'm2';
      m.f.pages!.splice(1, 0, page(45)); // une page insérée avant les autres
      m.c.parties[0]!.fin = 5;
      m.repondre = null;
      m.e.t += 1000;
      await g.reprendre();
      expect(genres(m).slice(3)).toEqual(['cartes', 'relecture']);
      expect(pagesEnvoyees(m.appels[3]!.texte)).toEqual(['PAGE 2']);
      const k = m.cartes().find((c) => c.partie === 1 && c.source.md5 === 'm1' && c.source.page === 2)!;
      expect(aRelire(m.appels[4]!.texte).find((c) => c.recto === k.recto)!.page).toBe('PARTIE 1, PAGE 3');
      expect(m.g().travail).toBeNull();
      expect(m.cartes().every((c) => c.etat === 'active')).toBe(true);
    });
    it('temps restant : une écriture par morceau et une seule relecture', async () => {
      const m = monde({ parties: [13, 9, 15] });
      m.e.prets = false;
      const g = m.neuf();
      await g.demander('bca', 1);
      expect(g.resteMs(m.g())).toBe(4 * 40_000);
      expect(g.appelsPrevus(m.c)).toBe(4);
    });
    // `parPage` cartes par page, dont 2 à étoiles.
    const beaucoup = (m: ReturnType<typeof monde>, parPage: number) => (genre: string, texte: string): unknown => (genre !== 'cartes' ? undefined : {
      cartes: pagesEnvoyees(texte).flatMap((p, i) => Array.from({ length: parPage }, (_, k) => (k < 2 ? carte(texte, 2 * i + k + 1, { detail: 3 }) : { ...carte(texte, 2 * i + 1), recto: `Autre ${m.appels.length}-${i}-${k} ?`, verso: `reponse ${m.appels.length}-${i}-${k}`, notions: [], detail: k === 2 ? 1 : k < 5 ? 2 : 3 })) ),
    });
    const signal = (texte: string): string[] | undefined => /Nombre de cartes : ces (\d+) pages en ont (\d+) \((\d+) en essentiel, (\d+) en intermédiaire/.exec(texte)?.slice(1);
    it('beaucoup trop de cartes : signalé dans la demande de relecture, sans appel en plus ; rien n\'est coupé par le site', async () => {
      const m = monde({ parties: [4, 3] });
      m.repondre = beaucoup(m, 9);
      await finir(m.neuf(), m);
      expect(genres(m)).toEqual(['cartes', 'cartes', 'relecture']);
      expect(signal(m.appels[2]!.texte)).toEqual(['7', '63', '21', '35']); // essentiel : 2 à étoiles et 1 de niveau 1 par page
      expect(m.cartes().filter((c) => c.etat === 'active')).toHaveLength(63);
      const n = monde({ parties: [4, 3] });
      n.repondre = beaucoup(n, 6); // un peu au-dessus de 5 par page : rien à signaler
      await finir(n.neuf(), n);
      expect(n.appels[2]!.texte).not.toContain('Nombre de cartes');
    });
    it('relecture en plusieurs fois : le nombre compte toutes les cartes des pages envoyées, et les cartes d\'une même page sont relues ensemble', async () => {
      const m = monde({ parties: [13, 9] });
      m.repondre = (genre, texte) => {
        const r = beaucoup(m, 8)(genre, texte) as { cartes: unknown[] } | undefined;
        if (r) r.cartes = [...r.cartes.filter((_, i) => i % 2), ...r.cartes.filter((_, i) => i % 2 === 0)]; // ordre de Gemini : pas celui des pages
        return r;
      };
      await finir(m.neuf(), m);
      expect(genres(m)).toEqual(['cartes', 'cartes', 'relecture', 'relecture']);
      expect(m.appels.slice(2).map((a) => signal(a.texte)?.slice(0, 2))).toEqual([['13', '104'], ['22', '176']]);
      const pages = m.appels.slice(2).map((a) => new Set(aRelire(a.texte).map((c) => c.page)));
      expect([...pages[0]!].filter((p) => pages[1]!.has(p)).length).toBeLessThanOrEqual(1); // au plus la page où la liste est coupée
    });
    it('trois cartes trop découpées réunies en une : elle prend les notions et les étoiles, les autres sont archivées', async () => {
      const m = monde();
      m.repondre = (genre, texte) => (genre !== 'relecture' ? undefined : { cartes: aRelire(texte).map((x, i) => (i === 0 ? { id: x.id, avis: 'a-corriger', detail: 2, recto: 'Les trois ?', verso: 'un\ndeux\ntrois' } : i < 3 ? { id: x.id, avis: 'bonne', detail: 3, doublonDe: 'c1' } : { id: x.id, avis: 'bonne', detail: 3 })) });
      await finir(m.neuf(), m);
      const [c] = m.cartes().filter((x) => x.recto === 'Les trois ?');
      expect(c).toMatchObject({ etat: 'active', verso: 'un\ndeux\ntrois', etoiles: 3, signe: null });
      expect(c!.notions).toHaveLength(3);
      expect(m.cartes().filter((x) => x.etat === 'archivee')).toHaveLength(2);
      expect(couvertes(m.cartes())).toBe(6);
      expect(genres(m)).toEqual(['cartes', 'relecture']);
    });
    it('cartes trop longues signalées dans la même demande de relecture ; découpées, elles gardent page, notions et étoiles', async () => {
      const m = monde();
      const long = 'mot '.repeat(50).trim();
      m.repondre = (genre, texte) => {
        if (genre === 'cartes') return { cartes: [1, 2, 3, 4, 5, 6].map((n) => carte(texte, n, n === 2 ? { verso: long } : {})) };
        expect(texte).toMatch(/Réponses trop longues[^:]*: c2\./);
        return { cartes: aRelire(texte).map((x) => (x.id === 'c2' ? { id: x.id, avis: 'a-decouper', detail: 2, morceaux: [{ recto: 'Un ?', verso: '1' }, { recto: 'Deux ?', verso: '2' }] } : { id: x.id, avis: 'bonne', detail: 3 })) };
      };
      await finir(m.neuf(), m);
      expect(genres(m)).toEqual(['cartes', 'relecture']);
      const [a, b] = m.cartes().filter((c) => /^(Un|Deux) \?$/.test(c.recto));
      expect(a).toMatchObject({ etat: 'active', etoiles: 3, signe: null });
      expect(b).toMatchObject({ etat: 'active', etoiles: 3, notions: a!.notions, source: a!.source, paquet: a!.paquet });
      expect(m.g().bilans[0]!.cartes).toBe(7);
    });
    it('« Refaire » : les morceaux d\'une carte découpée ne se montrent pas avant la fin', async () => {
      const m = monde();
      const g = m.neuf();
      await finir(g, m);
      const avant = m.cartes().map((c) => c.id);
      let vus: string[] = [];
      m.repondre = (genre, texte) => (genre === 'relecture' ? { cartes: aRelire(texte).map((x, i) => (i ? { id: x.id, avis: 'bonne' } : { id: x.id, avis: 'a-decouper', morceaux: [{ recto: 'Un ?', verso: '1' }, { recto: 'Deux ?', verso: '2' }] })) } : undefined);
      m.e.coupe = null;
      const ecrire = m.store.cartes.set.bind(m.store.cartes);
      m.store.cartes.set = (id, c) => { if (c.etat === 'active' && !avant.includes(id) && m.corbeille.size === 0) vus = [...vus, c.recto]; return ecrire(id, c); };
      await g.refaire('bca', 1);
      await attendre(g);
      expect(vus.length === 0 || m.g().travail === null).toBe(true);
      expect(m.cartes().filter((c) => c.etat === 'active')).toHaveLength(7);
      expect([...m.corbeille.keys()].sort()).toEqual([...avant].sort());
    });
  });

  describe('génération commencée avec l\'ancienne version (une relecture par morceau)', () => {
    // Cartes et notions d'un vrai passage, remises dans l'état où l'ancienne version les laissait.
    const ancienEtat = async (etape: 'cartes' | 'ciblee' | 'relecture', refaire = false) => {
      const temoin = monde({ pages: 6 });
      await finir(temoin.neuf(), temoin);
      const m = monde({ pages: 6 });
      const lot = (pages: number[]) => ({ partie: 1, etape: null, edition: '2026-2027', fichier: 'f1', md5: 'm1', pages });
      const faite = (n: number, plus = {}) => ({ partie: 1, fichier: 'f1', md5: 'm1', page: n, sig: m.f.pages![n - 1]!.sig ?? null, ...plus });
      const anciennes: string[] = [];
      if (refaire) for (const c of temoin.cartes()) { m.store.cartes.set(`v${c.id}`, { ...c, id: `v${c.id}` }); anciennes.push(`v${c.id}`); }
      for (const c of temoin.cartes()) {
        if (c.source.page <= 3) m.store.cartes.set(c.id, { ...c, etat: refaire ? 'prete' : 'active' }); // premier morceau : fini
        else if (c.source.page <= 5 && etape !== 'cartes') m.store.cartes.set(c.id, { ...c, etat: etape === 'relecture' && c.source.page === 4 ? (refaire ? 'prete' : 'active') : 'en-relecture' }); // relu à moitié
      }
      m.e.ids = 100;
      m.store.generations.set('bca:1', {
        id: 'bca:1', matiere: 'bca', chapitre: 1, lectures: {}, bilans: [], manquantes: [], faites: [2, 3, 4, 5, 6, 7].filter((n) => n <= 3 || refaire).map((n) => faite(n, refaire && n > 3 ? { ancienne: true } : {})),
        travail: { lots: [lot([4, 5]), lot([6, 7])], total: 3, etape, essais: 0, ...(etape === 'relecture' ? { parRelecture: 2 } : {}), appels: { 1: 3, 2: 0, 3: 0 }, cartes: 8, pages: 2, parties: [1], debut: 1, ...(refaire ? { anciennes, manquantesAvant: [] } : {}), erreur: { code: 'surcharge', message: 'x', reprise: 0 } },
      });
      return { m, anciennes };
    };
    for (const refaire of [false, true]) for (const etape of ['cartes', 'ciblee', 'relecture'] as const) {
      it(`arrêtée à l'étape « ${etape} »${refaire ? ' de « Refaire »' : ''} : finie sans rien réécrire ni perdre`, async () => {
        const { m, anciennes } = await ancienEtat(etape, refaire);
        const g = m.neuf();
        await g.reprendre();
        expect(m.g().travail).toBeNull();
        expect(genres(m)).toEqual(etape === 'cartes' ? ['cartes', 'cartes', 'relecture'] : ['cartes', 'relecture']);
        expect(pagesEnvoyees(m.appels[etape === 'cartes' ? 1 : 0]!.texte)).toEqual(['PAGE 6', 'PAGE 7']);
        expect(m.cartes()).toHaveLength(12);
        expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
        expect(couvertes(m.cartes())).toBe(12);
        expect([...m.corbeille.keys()].sort()).toEqual([...anciennes].sort());
        expect(m.g().manquantes).toEqual([]);
        expect(g.lots(m.c)).toEqual([]);
        expect(m.g().bilans[0]!.pages).toBe(6);
      });
    }
  });

  describe('Google surchargé : modèles principaux seulement, choix, et 6 appels ratés au plus, puis un essai par heure', () => {
    const MIN = 60_000;
    const JOUR = 24 * 60 * MIN;
    it('par défaut les modèles principaux seulement ; « Continuer avec un modèle moins bon » vaut pour cette génération seulement', async () => {
      const m = monde({ parties: [2, 2] });
      const g = m.neuf();
      m.repondre = (_g, _t, n) => (n === 2 ? new ErreurGemini('surcharge', 'x', m.e.t + JOUR) : undefined);
      await finir(g, m);
      expect(m.g().travail!.erreur!.code).toBe('surcharge');
      await g.reprendre();
      expect(m.appels).toHaveLength(2); // « Attendre » est le choix par défaut
      await g.continuerMoinsBon(m.g().id);
      await attendre(g);
      expect(m.g().travail).toBeNull();
      expect(m.appels.map((a) => !!a.dem.principaux)).toEqual([true, true, false, false]);
      expect(m.appels.every((a) => a.dem.sansLeger)).toBe(true); // jamais Flash-Lite
      await g.refaire('bca', 1);
      await attendre(g);
      expect(m.appels.slice(4).every((a) => a.dem.principaux)).toBe(true);
    });
    it('« Voir les cartes sans relecture » : visibles, « à vérifier : pas relue », la génération est finie et rien n\'est redemandé', async () => {
      const m = monde({ parties: [2, 2] });
      const g = m.neuf();
      const long = 'mot '.repeat(60).trim(); // au-delà du repère de l'écran (200)
      m.repondre = (genre, texte, n) => (genre === 'relecture' ? new ErreurGemini('attente', 'Quota', m.e.t + JOUR) : { cartes: [1, 2, 3, 4].map((k) => carte(texte, k, n === 1 && k === 1 ? { verso: long } : n === 1 && k === 2 ? { extrait: 'introuvable dans la page' } : {})) });
      await finir(g, m);
      await g.montrerSansRelecture(m.g().id);
      expect(m.g()).toMatchObject({ travail: null, bilans: [{ cartes: 8, pages: 4 }] });
      expect(m.cartes().every((c) => c.etat === 'active')).toBe(true);
      expect(m.cartes().slice(0, 3).map((c) => [c.signe, c.raison])).toEqual([['a-verifier', 'pas relue ; réponse longue'], ['douteuse', 'passage du cours pas retrouvé dans la fiche ; pas relue'], ['a-verifier', 'pas relue']]);
      await g.reprendre();
      expect(m.appels).toHaveLength(3);
      expect(g.lots(m.c)).toEqual([]);
    });
    it('« Voir les cartes sans relecture » : sans effet tant que des pages restent à écrire ; avec « Refaire », les anciennes vont dans la corbeille', async () => {
      const m = monde({ parties: [2, 2] });
      const g = m.neuf();
      await finir(g, m);
      const avant = m.cartes().map((c) => c.id).sort();
      let bloque = 5;
      m.repondre = (_g, _t, n) => (n === bloque ? new ErreurGemini('surcharge', 'x', m.e.t) : undefined);
      await g.refaire('bca', 1);
      await attendre(g);
      await g.montrerSansRelecture(m.g().id);
      expect(m.g().travail).not.toBeNull();
      expect(m.cartes().filter((c) => c.etat === 'active').map((c) => c.id).sort()).toEqual(avant);
      bloque = 7;
      await g.reprendre();
      expect(m.g().travail).toMatchObject({ lots: [], etape: 'relecture' });
      await g.montrerSansRelecture(m.g().id);
      expect([...m.corbeille.keys()].sort()).toEqual(avant);
      expect(m.cartes().filter((c) => c.etat === 'active' && /pas relue$/.test(c.raison ?? ''))).toHaveLength(8);
    });
    it('au plus 6 appels ratés par génération et par jour de quota, puis un seul par heure ; le lendemain aussi tant que rien ne passe', async () => {
      const m = monde();
      const essais: { t: number; n: number }[] = [];
      m.repondre = async () => { const { dem } = m.appels.at(-1)!; essais.push({ t: m.e.t, n: Math.min(4, dem.echecsPermis!) }); await rater(dem, 4); return new ErreurGemini('surcharge', 'Google est surchargé.', m.e.t + 10 * MIN); };
      const g = m.neuf();
      await finir(g, m);
      const zero = Date.parse('1970-01-01T08:00:00Z'); // minuit à Los Angeles, le jour du monde de test
      const rates = (): number => m.g().travail!.modeles!['gemini-helium']!.rates;
      while (m.e.t < zero + JOUR - MIN) { m.e.t += MIN; await g.reprendre(); }
      const i = essais.findIndex((_, k) => essais.slice(0, k + 1).reduce((s, x) => s + x.n, 0) === 6);
      const espaces = essais.slice(i + 1);
      expect(espaces.length).toBeGreaterThan(20);
      expect(espaces.every((x, k) => x.n === 1 && x.t - (espaces[k - 1] ?? essais[i]!).t >= 60 * MIN)).toBe(true);
      expect(rates()).toBe(6 + espaces.length);
      m.repondre = null;
      m.e.t = m.g().travail!.erreur!.reprise!;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.g().bilans[0]!.modeles).toMatchObject({ 'modele-1': { reussis: 2, rates: 0 } });
    });
    it('6 ratés atteints : « Réessayer » et le modèle moins bon marchent toujours, sans attendre l\'heure ; l\'app rouverte avant n\'en refait aucun toute seule', async () => {
      for (const action of ['reessayer', 'continuerMoinsBon'] as const) {
        const m = monde();
        let panne = true;
        m.repondre = async () => { if (!panne) return undefined; await rater(m.appels.at(-1)!.dem, 9); return new ErreurGemini('surcharge', 'x', m.e.t); };
        await finir(m.neuf(), m);
        expect(m.g().rates).toMatchObject({ n: 6 });
        await m.neuf().reprendre();
        m.e.t += 59 * MIN;
        await m.neuf().reprendre();
        expect(m.appels).toHaveLength(1);
        panne = false;
        const g = m.neuf();
        await g[action](m.g().id);
        await attendre(g);
        expect(m.g().travail).toBeNull();
      }
    });
    it('nouvelle génération (« Refaire », notion oubliée, partie suivante) : la limite des ratés repart de zéro ; les coupures du réseau et l\'usage du quota restent comptés', async () => {
      for (const nouvelle of ['refaire', 'manquantes', 'partie'] as const) {
        const m = monde();
        let panne = 0;
        // La notion 2 reste sans carte tant qu'elle n'est pas redemandée par moi.
        m.repondre = async (genre, texte) => {
          if (panne) { await rater(m.appels.at(-1)!.dem, panne); return new ErreurGemini('surcharge', 'x', m.e.t + 10 * MIN); }
          return nouvelle !== 'manquantes' ? undefined : genre === 'cartes' ? { cartes: [1, 3, 4, 5, 6].map((n) => carte(texte, n)) } : genre === 'ciblee' ? { cartes: [] } : undefined;
        };
        const g = m.neuf();
        await finir(g, m);
        expect(m.g().travail).toBeNull();
        m.store.generations.set('bca:1', { ...m.g(), rates: { jour: jourQuota(m.e.t), n: 3, coupees: 2 } }); // 3 ratés pendant cette génération, pourtant terminée
        panne = 4;
        if (nouvelle === 'refaire') await g.refaire('bca', 1);
        else if (nouvelle === 'manquantes') await g.demanderManquantes('bca:1');
        else { m.f.pages!.push(page(4)); m.c.parties[0]!.fin = 5; m.f.md5 = 'm2'; await g.demander('bca', 1); }
        await attendre(g);
        expect([nouvelle, m.g().rates]).toEqual([nouvelle, { jour: jourQuota(m.e.t), n: 4, coupees: 2 }]);
        expect(m.g().travail!.erreur!.message).not.toMatch(/ratés/); // la limite de 6 n'est pas atteinte
      }
    });
    it('app quittée : pas un appel raté de Google, donc jamais bloqué jusqu\'au lendemain', async () => {
      const m = monde();
      m.repondre = async (_g, _t, n) => { if (n > 8) return undefined; const { dem } = m.appels.at(-1)!; dem.surAppel?.(1, 'gemini-helium'); await dem.surEchec?.(false); return new ErreurGemini('interrompue', 'arrière-plan'); };
      const g = m.neuf();
      await finir(g, m);
      for (let i = 0; i < 9; i++) { m.e.t += 31 * MIN; await g.reprendre(); }
      expect(m.g().travail).toBeNull();
      expect(m.g().rates).toBeUndefined();
      expect(m.g().bilans[0]!.modeles!['gemini-helium']).toEqual({ reussis: 0, rates: 8 }); // montrés quand même
    });
    describe('mauvais Wi-Fi', () => {
      const zero = Date.parse('1970-01-01T08:00:00Z'); // minuit à Los Angeles : remise à zéro du quota
      const bonne = (texte: string): unknown => (texte.includes('=== CARTES À RELIRE') ? { cartes: aRelire(texte).map((x) => ({ id: x.id, avis: 'bonne' })) } : { cartes: [1, 2, 3, 4, 5, 6].map((n) => carte(texte, n)) });
      const injoignable = (): Error => new TypeError('Load failed');
      const coupee = (): Response => new Response(new ReadableStream({ pull: (c) => c.error(new TypeError('Load failed')) }, { highWaterMark: 0 }), { status: 200 });
      // L'app est rouverte (ou le réseau revient) chaque minute : le pire cas pour les reprises automatiques.
      const chaqueMinute = async (m: ReturnType<typeof monde>, g: Generateur, minutes: number): Promise<void> => { for (let i = 0; i < minutes; i++) { m.e.t += MIN; await g.reprendre(); } };
      it('Gemini injoignable pendant des heures : aucun raté compté, reprises espacées, jamais bloqué jusqu\'au lendemain ; tout repart au retour du réseau', async () => {
        const m = monde();
        let coupe = true;
        const envoyes = vraiClient(m, (texte) => (coupe ? injoignable() : bonne(texte)));
        const g = m.neuf();
        await finir(g, m);
        expect(m.g().travail!.erreur!.code).toBe('reseau');
        const premiers = envoyes.length;
        expect(premiers).toBeLessThanOrEqual(4);
        await chaqueMinute(m, g, 6 * 60);
        expect(envoyes.length - premiers).toBeLessThanOrEqual(15); // en 6 heures : un seul envoi à la fois, puis un par demi-heure au plus
        expect(envoyes.length - premiers).toBeGreaterThanOrEqual(10); // il continue pourtant d'essayer
        expect(m.g().rates?.n ?? 0).toBe(0);
        expect(m.g().travail!.erreur!.reprise! - m.e.t).toBeLessThanOrEqual(30 * MIN);
        expect(m.g().travail!.erreur!.message).not.toMatch(/remise à zéro/);
        coupe = false;
        await chaqueMinute(m, g, 31);
        expect(m.g().travail).toBeNull();
        expect(m.g().bilans[0]!.modeles!['gemini-helium']!.reussis).toBe(2);
      });
      it('réponses coupées en route : elles ont pu entamer le quota, 6 au plus par jour toutes seules, puis attente ; « Réessayer » marche toujours', async () => {
        const m = monde();
        let coupe = true;
        const envoyes = vraiClient(m, (texte) => (coupe ? coupee() : bonne(texte)));
        const g = m.neuf();
        await finir(g, m);
        while (m.e.t < zero - MIN) await chaqueMinute(m, g, 1);
        expect(envoyes).toHaveLength(6);
        expect(m.g().rates).toMatchObject({ n: 0, coupees: 6 });
        expect(m.g().travail!.erreur).toMatchObject({ code: 'reseau', reprise: zero });
        expect(m.g().travail!.erreur!.message).toMatch(/6 réponses coupées par le réseau.*remise à zéro/);
        coupe = false;
        await m.neuf().reprendre(); // app rouverte : rien ne part tout seul
        expect(envoyes).toHaveLength(6);
        await g.reessayer(m.g().id);
        await attendre(g);
        expect(m.g().travail).toBeNull();
      });
      it('réseau qui va et vient pendant les demandes : pas un envoi à chaque retour ; hors ligne sans rien envoyer : reprise immédiate', async () => {
        const m = monde();
        const envoyes = vraiClient(m, () => { m.e.enLigne = false; return injoignable(); }); // l'iPad perd le Wi-Fi à chaque demande
        const g = m.neuf();
        await finir(g, m);
        expect(m.g().travail!.erreur!.code).toBe('hors-ligne');
        for (let i = 0; i < 120; i++) { m.e.enLigne = true; await chaqueMinute(m, g, 1); }
        expect(envoyes.length).toBeLessThanOrEqual(9);
        expect(m.g().rates?.n ?? 0).toBe(0);
        const n = monde();
        n.e.enLigne = false;
        const envoyes2 = vraiClient(n, (texte) => (n.e.enLigne ? bonne(texte) : injoignable()));
        const g2 = n.neuf();
        await finir(g2, n);
        n.e.enLigne = true;
        await g2.reprendre();
        expect(n.g().travail).toBeNull();
        expect(envoyes2.length).toBe(3); // celle tentée hors ligne n'est jamais partie
      });
      it('fiche impossible à télécharger du Drive, ou tronquée : essais espacés aussi, puis tout repart sans que je touche à rien', async () => {
        for (const code of ['reseau', 'incomplet'] as const) {
          const m = monde();
          m.e.drive = new ErreurLecture(code, 'Téléchargement impossible.');
          const g = m.neuf();
          await finir(g, m);
          expect(m.g().travail!.erreur!.reprise).not.toBeNull();
          await chaqueMinute(m, g, 6 * 60);
          expect(m.e.ouvertures).toBeLessThanOrEqual(16);
          expect(m.g().travail!.erreur!.reprise! - m.e.t).toBeLessThanOrEqual(30 * MIN);
          m.e.drive = null;
          await chaqueMinute(m, g, 31);
          expect(m.g().travail).toBeNull();
          expect(m.appels).toHaveLength(2);
        }
      });
      it('coupures puis surcharge : les 6 ratés de Google restent entiers, et un appel réussi remet les reprises à zéro', async () => {
        const m = monde({ parties: [2, 2] });
        let mode: 'coupe' | 'ok' | 'surcharge' = 'coupe';
        const envoyes = vraiClient(m, (texte) => {
          if (mode === 'coupe') return injoignable();
          if (mode === 'surcharge') return null;
          mode = 'surcharge';
          return { cartes: [1, 2, 3, 4].map((n) => carte(texte, n)) };
        });
        const g = m.neuf();
        await finir(g, m);
        await chaqueMinute(m, g, 100);
        expect(m.g().travail!.reseau).toBeGreaterThan(3);
        mode = 'ok'; // une demande passe, puis Google est surchargé
        const avant = envoyes.length;
        while (m.e.t < zero - MIN && (m.g().rates?.n ?? 0) < 6) await chaqueMinute(m, g, 1);
        expect(m.g().travail!.reseau ?? 0).toBe(0);
        expect(envoyes.length - avant).toBe(1 + 6);
        expect(m.g().rates).toMatchObject({ n: 6 });
      });
    });
    describe('6 ratés atteints : un essai par heure, dans la journée', () => {
      const zero = Date.parse('1970-01-01T08:00:00Z'); // minuit à Los Angeles : remise à zéro du quota
      const bonne = (texte: string): unknown => (texte.includes('=== CARTES À RELIRE') ? { cartes: aRelire(texte).map((x) => ({ id: x.id, avis: 'bonne' })) } : { cartes: [1, 2, 3, 4, 5, 6].map((n) => carte(texte, n)) });
      const chaqueMinute = async (m: ReturnType<typeof monde>, g: Generateur, minutes: number): Promise<void> => { for (let i = 0; i < minutes; i++) { m.e.t += MIN; await g.reprendre(); } };
      it('Google surchargé, quota restant : un seul appel à la fois, au moins 1 heure entre deux, les deux modèles à tour de rôle ; dès que Google répond, tout se termine le jour même', async () => {
        const m = monde();
        let panne = true;
        const heures: number[] = [];
        const envoyes = vraiClient(m, (texte) => { heures.push(m.e.t); return panne ? null : bonne(texte); }, 20);
        const g = m.neuf();
        await finir(g, m);
        await chaqueMinute(m, g, 5 * 60);
        expect(envoyes.length).toBeGreaterThanOrEqual(6 + 3);
        const ecarts = heures.slice(6).map((t, i) => t - heures[i + 5]!);
        expect(Math.min(...ecarts)).toBeGreaterThanOrEqual(60 * MIN);
        expect(Math.max(...ecarts)).toBeLessThanOrEqual(62 * MIN); // il n'attend pas non plus des heures
        expect(new Set(envoyes.slice(6, 8))).toEqual(new Set(['gemini-helium', 'gemini-4-hydrogen'])); // jamais un modèle moins bon sans mon accord
        expect(m.g().travail!.erreur!.message).toMatch(/Google est surchargé, ton quota n'est pas épuisé.*un seul essai par heure/);
        expect(m.g().travail!.erreur!.message).not.toMatch(/remise à zéro/);
        const avant = envoyes.length;
        panne = false;
        await chaqueMinute(m, g, 61);
        expect(m.g().travail).toBeNull();
        expect(envoyes.length - avant).toBe(2); // l'écriture puis la relecture, à la suite
        expect(m.e.t).toBeLessThan(zero);
        expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
      });
      it('il ne reste plus que 5 appels sur chaque modèle : plus aucun essai tout seul avant la remise à zéro, et c\'est dit ; « Réessayer » marche toujours', async () => {
        for (const suite of ['lendemain', 'reessayer'] as const) {
          const m = monde();
          let panne = true;
          const envoyes = vraiClient(m, (texte) => (panne ? null : bonne(texte)), 10);
          const g = m.neuf();
          await finir(g, m);
          while (m.e.t < zero - 61 * MIN) await chaqueMinute(m, g, 1);
          expect(envoyes.filter((x) => x === 'gemini-helium')).toHaveLength(5);
          expect(envoyes.filter((x) => x === 'gemini-4-hydrogen')).toHaveLength(5);
          expect(m.g().travail!.erreur).toMatchObject({ code: 'attente', reprise: zero });
          expect(m.g().travail!.erreur!.message).toMatch(/5 appels ou moins par modèle/);
          panne = false;
          await m.neuf().reprendre(); // app rouverte
          expect(envoyes).toHaveLength(10);
          if (suite === 'lendemain') { m.e.t = zero + 1; await g.reprendre(); } else { await g.reessayer('bca:1'); await attendre(g); }
          expect(m.g().travail).toBeNull();
        }
      });
      it('un essai réussi avec le 6e appel restant : la génération continue avec les 5 autres', async () => {
        const m = monde({ parties: [2, 2] });
        let panne = true;
        const envoyes = vraiClient(m, (texte) => (panne ? null : texte.includes('=== CARTES À RELIRE') ? bonne(texte) : { cartes: [1, 2, 3, 4].map((n) => carte(texte, n)) }), 9);
        const g = m.neuf();
        await finir(g, m);
        while (envoyes.length < 7) await chaqueMinute(m, g, 1);
        panne = false;
        await chaqueMinute(m, g, 61);
        expect(m.g().travail).toBeNull();
        expect(envoyes).toHaveLength(7 + 3);
      });
      it('un essai réussit, puis Google est de nouveau surchargé : un seul raté, puis de nouveau un essai par heure ; rien de ce qui est écrit n\'est refait', async () => {
        const m = monde({ parties: [2, 2] });
        let mode: 'panne' | 'une' | 'ok' = 'panne';
        const envoyes = vraiClient(m, (texte) => {
          if (mode === 'panne') return null;
          if (mode === 'une') mode = 'panne';
          return texte.includes('=== CARTES À RELIRE') ? bonne(texte) : { cartes: [1, 2, 3, 4].map((n) => carte(texte, n)) };
        }, 20);
        const g = m.neuf();
        await finir(g, m);
        while (envoyes.length < 6) await chaqueMinute(m, g, 1);
        mode = 'une';
        await chaqueMinute(m, g, 61);
        expect(envoyes).toHaveLength(6 + 2);
        expect(m.g().travail).toMatchObject({ lots: [{ partie: 2 }], cartes: 4 });
        await chaqueMinute(m, g, 58);
        expect(envoyes).toHaveLength(6 + 2);
        mode = 'ok';
        await chaqueMinute(m, g, 3);
        expect(m.g().travail).toBeNull();
        expect(envoyes).toHaveLength(6 + 2 + 2);
      });
      it('deux chapitres bloqués : un seul essai par heure pour les deux ensemble', async () => {
        const m = monde();
        let panne = true;
        const heures: number[] = [];
        vraiClient(m, (texte) => { heures.push(m.e.t); return panne ? null : bonne(texte); }, 40);
        const g = m.neuf();
        await finir(g, m);
        while (heures.length < 6) await chaqueMinute(m, g, 1);
        m.store.generations.set('bca:2', { ...structuredClone(m.g()), id: 'bca:2', chapitre: 2, travail: { ...structuredClone(m.g().travail!), debut: 0, erreur: { ...m.g().travail!.erreur!, reprise: m.e.t + 30 * MIN } } });
        await chaqueMinute(m, g, 5 * 60);
        const apres = heures.slice(6);
        expect(apres.length).toBeGreaterThanOrEqual(4);
        apres.slice(1).forEach((t, i) => expect(t - apres[i]!).toBeGreaterThanOrEqual(60 * MIN));
        panne = false;
        await chaqueMinute(m, g, 61);
        expect([...m.store.generations.values()].map((x) => x.travail)).toEqual([null, null]); // le premier réussi laisse passer l'autre
      });
      it('app quittée, ou fermée par l\'iPad, pendant un essai : le suivant attend l\'heure, même en rouvrant l\'app chaque minute, et même pour un autre chapitre bloqué', async () => {
        for (const fin of ['quittee', 'fermee'] as const) for (const deux of [false, true]) {
          const m = monde();
          let panne = true;
          const heures: number[] = [];
          vraiClient(m, (texte) => { heures.push(m.e.t); return panne ? null : bonne(texte); }, 40);
          const client = m.generer!;
          await finir(m.neuf(), m);
          while (heures.length < 6) await chaqueMinute(m, m.neuf(), 1);
          if (deux) m.store.generations.set('bca:2', { ...structuredClone(m.g()), id: 'bca:2', chapitre: 2, travail: { ...structuredClone(m.g().travail!), debut: 0 } });
          // La demande part, puis l'app est quittée (iPadOS coupe la demande) ou fermée (plus rien ne s'exécute).
          m.generer = (dem) => {
            heures.push(m.e.t);
            dem.surAppel?.(1, 'gemini-helium');
            return fin === 'fermee' ? new Promise(() => undefined) : Promise.resolve(dem.surEchec?.(false)).then(() => { throw new ErreurGemini('interrompue', 'Tu as quitté l\'app.'); });
          };
          const rouvrir = async (minutes: number): Promise<void> => { for (let i = 0; i < minutes; i++) { m.e.t += MIN; void m.neuf().reprendre(); for (let k = 0; k < 40; k++) await new Promise((ok) => setImmediate(ok)); } };
          await rouvrir(3 * 60 + 10);
          const apres = heures.slice(5);
          expect([fin, deux, apres.length]).toEqual([fin, deux, 1 + 3]);
          apres.slice(1).forEach((t, i) => expect(t - apres[i]!).toBeGreaterThanOrEqual(60 * MIN));
          const attend = [...m.store.generations.values()].map((x) => x.travail!.erreur!);
          expect(attend.some((e) => /un seul essai par heure/.test(e.message) && e.reprise === heures.at(-1)! + 60 * MIN)).toBe(true);
          expect(m.g().rates).toMatchObject({ n: 6 }); // pas un raté de Google
          m.generer = client;
          panne = false;
          await chaqueMinute(m, m.neuf(), 61);
          expect([...m.store.generations.values()].map((x) => x.travail)).toEqual(deux ? [null, null] : [null]);
        }
      });
      it('app en arrière-plan à l\'heure de l\'essai : rien n\'est parti, il part au retour', async () => {
        const m = monde();
        let panne = true;
        const envoyes = vraiClient(m, (texte) => (panne ? null : bonne(texte)), 40);
        const client = m.generer!;
        const g = m.neuf();
        await finir(g, m);
        while (envoyes.length < 6) await chaqueMinute(m, g, 1);
        m.generer = () => Promise.reject(new ErreurGemini('interrompue', 'Tu as quitté l\'app.'));
        await chaqueMinute(m, g, 61);
        m.generer = client;
        panne = false;
        await chaqueMinute(m, g, 1);
        expect(m.g().travail).toBeNull();
      });
      it('coupure du Wi-Fi pendant un essai : sa propre règle, un seul envoi, aucun raté de plus', async () => {
        const m = monde();
        let mode: 'panne' | 'coupe' | 'ok' = 'panne';
        const envoyes = vraiClient(m, (texte) => (mode === 'panne' ? null : mode === 'coupe' ? new TypeError('Load failed') : bonne(texte)), 20);
        const g = m.neuf();
        await finir(g, m);
        while (envoyes.length < 6) await chaqueMinute(m, g, 1);
        mode = 'coupe';
        m.e.t = m.g().travail!.erreur!.reprise!;
        await g.reprendre();
        expect(envoyes).toHaveLength(7);
        expect(m.g()).toMatchObject({ rates: { n: 6 }, travail: { erreur: { code: 'reseau' } } });
        mode = 'ok';
        await chaqueMinute(m, g, 31);
        expect(m.g().travail).toBeNull();
      });
      it('arrêt noté par la version f6b18d8 (170 cartes écrites, 7 ratés, attente jusqu\'au lendemain) : la relecture reprend après la mise à jour, toutes les cartes sont gardées', async () => {
        for (const debut of ['aussitot', 'encoreSurcharge'] as const) {
          const m = monde();
          let panne = false;
          const envoyes = vraiClient(m, (texte) => (panne ? null : texte.includes('=== CARTES À RELIRE') ? bonne(texte)
            : { cartes: Array.from({ length: 170 }, (_, i) => carte(texte, (i % 6) + 1, { recto: `Question numéro ${i} ?`, verso: `réponse numéro ${i}`, notions: i < 6 ? [i + 1] : [] })) }), 20);
          m.e.relecture = true;
          const g = m.neuf();
          // Écriture faite, puis l'arrêt tel que l'ancienne version l'a enregistré.
          const deps = (g as unknown as { d: DepsGeneration }).d;
          const { generer } = deps;
          deps.generer = (d) => (m.cartes().length ? Promise.reject(new ErreurGemini('surcharge', 'x', zero)) : generer(d));
          await finir(g, m);
          deps.generer = generer;
          const cartes = m.cartes().map((c) => c.id).sort();
          expect(cartes).toHaveLength(170);
          const ancienne: Generation = { ...m.g(), rates: { jour: jourQuota(m.e.t), n: 7, coupees: 0 }, travail: { ...m.g().travail!, echecs: 2, erreur: { code: 'surcharge', reprise: zero,
            message: 'Google est surchargé, ton quota n\'est pas épuisé (Gemini Helium, Gemini 4 Hydrogen). Déjà 7 appels ratés aujourd\'hui pour ce chapitre : pour ne pas vider ton quota, le site attend la remise à zéro.' } } };
          m.store.generations.set('bca:1', sansAncienneAttente(ancienne)); // comme à la lecture de la base
          const avant = envoyes.length;
          panne = debut === 'encoreSurcharge';
          const apres = m.neuf();
          await apres.reprendre();
          if (panne) {
            expect(envoyes.length - avant).toBe(1); // un seul essai, puis une heure
            expect(m.g().travail).toMatchObject({ lots: [], erreur: { reprise: m.e.t + 60 * MIN } });
            expect(m.cartes().map((c) => c.id).sort()).toEqual(cartes);
            expect(m.cartes().every((c) => c.etat === 'en-relecture')).toBe(true);
            panne = false;
            await chaqueMinute(m, apres, 60);
          }
          expect(m.g().travail).toBeNull();
          expect(m.cartes().map((c) => c.id).sort()).toEqual(cartes);
          expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
          expect(envoyes.length - avant).toBe(debut === 'aussitot' ? 2 : 3); // deux relectures, rien n'est réécrit
        }
      });
    });
    it('« Réessayer » pendant qu\'un autre chapitre est en cours : pris en compte ensuite', async () => {
      const m = monde();
      m.repondre = () => new ErreurGemini('refus', 'x');
      const g = m.neuf();
      await finir(g, m);
      m.store.generations.set('bca:2', { ...structuredClone(m.g()), id: 'bca:2', chapitre: 2, travail: { ...structuredClone(m.g().travail!), erreur: null } });
      m.repondre = (_g, _t, n) => { if (n === 2) void g.reessayer('bca:1'); return undefined; };
      await g.reprendre();
      expect([...m.store.generations.values()].map((x) => x.travail)).toEqual([null, null]);
    });
    it('avec le vrai client, tous les modèles surchargés pendant une journée : 6 appels ratés, puis un par heure au plus ; puis tout se termine', async () => {
      const m = monde();
      let panne = true;
      const envoyes = vraiClient(m, (texte) => (panne ? null : texte.includes('=== CARTES À RELIRE') ? { cartes: aRelire(texte).map((x) => ({ id: x.id, avis: 'bonne' })) } : { cartes: [1, 2, 3, 4, 5, 6].map((n) => carte(texte, n)) }));
      const g = m.neuf();
      await finir(g, m);
      const zero = Date.parse('1970-01-01T08:00:00Z');
      while (m.e.t < zero - MIN) { m.e.t += MIN; await g.reprendre(); }
      expect(envoyes.length).toBeGreaterThan(6);
      expect(envoyes.length).toBeLessThanOrEqual(6 + 7); // il restait moins de 8 heures
      expect(new Set(envoyes)).toEqual(new Set(['gemini-helium', 'gemini-4-hydrogen'])); // jamais un modèle moins bon sans mon accord
      panne = false;
      m.e.t = m.g().travail!.erreur!.reprise!;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(Object.values(m.g().bilans[0]!.modeles!).map((x) => x.reussis).sort()).toEqual([0, 2]); // un seul des deux meilleurs modèles a tout écrit
      expect(m.cartes().every((c) => ['gemini-helium', 'gemini-4-hydrogen'].includes(c.modele!) && c.etat === 'active' && !c.signe)).toBe(true);
    });
    it('plafond atteint sur une première relecture inutilisable : la relecture attend, elle n\'est jamais abandonnée toute seule', async () => {
      const m = monde();
      let inutilisable = true;
      const envoyes = vraiClient(m, (texte) => (!texte.includes('=== CARTES À RELIRE') ? { cartes: [1, 2, 3, 4, 5, 6].map((n) => carte(texte, n)) } : inutilisable ? { rien: true } : { cartes: aRelire(texte).map((x) => ({ id: x.id, avis: 'bonne' })) }));
      m.e.prets = false;
      const g = m.neuf();
      (g as unknown as { relancer: (id: string) => void }).relancer = () => { void g.reprendre(); }; // comme une reprise automatique : 6 appels ratés en tout
      await g.demander('bca', 1);
      m.store.generations.set('bca:1', { ...m.g(), rates: { jour: jourQuota(m.e.t), n: 5 } }); // 5 ratés pendant cette génération
      m.e.prets = true;
      await g.reprendre();
      expect(envoyes).toHaveLength(2); // écriture, puis une relecture ratée
      expect(m.g().travail).toMatchObject({ lots: [], erreur: { code: 'plafond', reprise: expect.any(Number) } });
      expect(m.cartes().filter((c) => c.etat === 'en-relecture')).toHaveLength(6);
      inutilisable = false;
      m.e.t = m.g().travail!.erreur!.reprise! + 1;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true);
    });
  });
  it('relecture désactivée : un seul appel, cartes visibles aussitôt', async () => {
    const m = monde({ relecture: false });
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes']);
    expect(m.cartes().every((c) => c.etat === 'active')).toBe(true);
  });
  it('partie suivante : seules les pages nouvelles partent, avec les cartes déjà créées', async () => {
    const m = monde({ pages: 2 });
    const g = m.neuf();
    await finir(g, m);
    await g.demander('bca', 1);
    expect(m.appels).toHaveLength(2); // rien de nouveau : aucun appel
    m.f.pages!.push(page(3));
    m.c.parties[0]!.fin = 4;
    m.f.md5 = 'm2'; // fichier cumulatif : même fiche, une page de plus
    await finir(g, m);
    expect([...m.appels[2]!.texte.matchAll(/=== PAGE (\d+)/g)].map((x) => x[1])).toEqual(['4']);
    expect(m.appels[2]!.texte).toMatch(/c4 : Question sur/);
    expect(couvertes(m.cartes())).toBe(6);
  });
  it('fiche remplacée pendant l\'attente : les pages sont recalculées sur la nouvelle version', async () => {
    const m = monde();
    m.e.prets = false;
    const g = m.neuf();
    await g.demander('bca', 1);
    m.f.md5 = 'm2';
    m.f.pages!.pop();
    m.c.parties[0]!.fin = 3;
    m.e.prets = true;
    await g.reprendre();
    expect([...m.appels[0]!.texte.matchAll(/=== PAGE (\d+)/g)].map((x) => x[1])).toEqual(['2', '3']);
    expect(m.g().travail).toBeNull();
  });
  it('fiche remplacée en plein travail (notion ciblée ou relecture) : les pages jamais traitées sont générées, aucune carte ne reste cachée', async () => {
    for (const moment of ['ciblee', 'relecture']) {
      const m = monde();
      m.repondre = (genre, texte, n) => {
        if (genre === 'cartes' && n === 1) return { cartes: [1, 3, 4, 5, 6].map((k) => carte(texte, k)) };
        return genre === moment && n < 4 ? new ErreurGemini('reseau', 'coupure') : undefined;
      };
      const g = m.neuf();
      await finir(g, m);
      expect(m.g().travail!.etape).toBe(moment);
      m.f.md5 = 'm2'; // nouvelle version : une page de plus, insérée au début
      m.f.pages!.splice(1, 0, page(9));
      m.c.parties[0]!.fin = 5;
      m.repondre = null;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.g().faites.filter((x) => x.md5 === 'm2').map((x) => x.page)).toEqual(moment === 'ciblee' ? [2, 3, 4, 5] : [2]); // relecture : le morceau écrit n'est pas réécrit, seule la page ajoutée est générée
      expect(g.lots(m.c)).toEqual([]); // plus aucune page à traiter dans la nouvelle version
      expect(m.cartes().filter((c) => c.etat === 'active' && c.signe)).toEqual([]); // toutes relues
      expect(m.cartes().every((c) => c.etat !== 'en-relecture')).toBe(true);
      expect(sansDoublon(m.cartes().filter((c) => c.etat === 'active'))).toBe(true);
    }
  });
  it('« Réessayer » une notion sans carte après une nouvelle version : la page est retrouvée par son contenu, sinon la notion reste signalée', async () => {
    const m = monde();
    m.repondre = (genre, texte) => (genre === 'cartes' ? { cartes: [1, 3, 4, 5, 6].map((n) => carte(texte, n)) } : genre === 'ciblee' ? { cartes: [carte(texte, 2, { notions: [] })] } : undefined);
    const g = m.neuf();
    await finir(g, m);
    m.repondre = null;
    m.f.md5 = 'm2';
    const anciennes = m.f.pages!;
    m.f.pages = [page(0), page(9), page(8), page(7)];
    await expect(g.demanderManquantes(m.g().id)).rejects.toThrow(/fiche a changé/);
    expect(m.g()).toMatchObject({ travail: null, manquantes: [{ page: 2 }] });
    m.f.pages = [anciennes[0]!, page(9), ...anciennes.slice(1)];
    await g.demanderManquantes(m.g().id);
    await attendre(g);
    expect(m.appels.filter((a) => a.genre === 'ciblee').at(-1)!.texte).toContain('=== PAGE 3');
    expect(m.g().faites.some((x) => x.md5 === 'm2' && x.page === 2)).toBe(false); // la page ajoutée reste à générer
  });
  it('relecture coupée puis quota atteint : la moitié déjà relue n\'est pas redemandée', async () => {
    const m = monde();
    m.repondre = (genre, _t, n) => (genre !== 'relecture' ? undefined : n === 2 ? new ErreurGemini('tronquee', 'coupée') : n === 4 ? new ErreurGemini('attente', 'Quota', 9_000_000) : undefined);
    const g = m.neuf();
    await finir(g, m);
    expect(m.cartes().filter((c) => c.etat === 'active')).toHaveLength(3);
    m.e.t = 9_000_001;
    await g.reprendre();
    expect(m.appels).toHaveLength(5);
    expect(m.appels[4]!.texte.split('=== CARTES À RELIRE')[1]!.match(/"id"/g)).toHaveLength(3);
    expect(m.g().travail).toBeNull();
  });
  it('génération ciblée coupée : les notions sont redemandées par moitiés', async () => {
    const m = monde();
    m.repondre = (genre, texte, n) => (genre === 'cartes' ? { cartes: [carte(texte, 1)] } : genre === 'ciblee' && n === 2 ? new ErreurGemini('tronquee', 'coupée') : undefined);
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'ciblee', 'ciblee', 'ciblee', 'relecture']);
    expect(m.g().manquantes).toEqual([]);
  });
  it('page scannée d\'un chapitre de méthode : la formule du formulaire (F) y est lue aussi, sans carte ni appel de plus', async () => {
    const m = monde({ matiere: 'biostat', profil: 'methode', pages: 1, types: { 2: 'scannee' } });
    m.repondre = (genre) => (genre === 'page' ? { lignes: [{ texte: 'Titre lu', etoiles: 0, retire: false }], formules: [{ nom: 'Loi fictive', latex: 'a=b', formulaire: true, etoiles: 0 }] }
      : genre === 'cartes' ? { cartes: [{ paquet: 'formules', recto: 'Loi fictive', verso: '$a=b$', detail: 1, notions: [], page: 2, extrait: '' }] } : undefined);
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['page', 'cartes']);
    expect(m.cartes()).toEqual([]);
  });
  it('aucune coupe sur un nombre : 120 cartes utiles pour 3 pages restent 120 cartes', async () => {
    const m = monde();
    m.repondre = (genre, texte) => (genre === 'cartes' ? { cartes: Array.from({ length: 120 }, (_, i) => carte(texte, (i % 6) + 1, { recto: `Question numéro ${i} ?`, verso: `réponse numéro ${i}`, notions: i < 6 ? [i + 1] : [] })) } : undefined);
    await finir(m.neuf(), m);
    expect(m.cartes().filter((c) => c.etat === 'active')).toHaveLength(120);
    expect(m.g().bilans[0]!.cartes).toBe(120);
  });
  it('relecture : carte inutile retirée et pas comptée, niveau de détail corrigé, sans appel de plus', async () => {
    const m = monde();
    m.repondre = (genre, texte) => {
      if (genre === 'cartes') return { cartes: [1, 2, 3, 4, 5, 6].map((n) => carte(texte, n)).concat(carte(texte, 1, { recto: 'Question évidente ?', verso: 'oui', notions: [] })) };
      const l = JSON.parse(/=== CARTES À RELIRE ===\n(.*)/.exec(texte)![1]!) as { id: string; recto: string; detail: number }[];
      expect(l.every((x) => x.detail === 3)).toBe(true);
      return { cartes: l.map((x, i) => ({ id: x.id, avis: i === 0 || /évidente/.test(x.recto) ? 'inutile' : 'bonne', detail: i === 1 ? 1 : 3 })) };
    };
    await finir(m.neuf(), m);
    expect(m.appels).toHaveLength(2);
    expect(m.cartes().find((c) => /évidente/.test(c.recto))).toMatchObject({ etat: 'archivee', raison: 'peu utile', signe: null });
    expect(m.cartes()[0]).toMatchObject({ etat: 'active', signe: null }); // la seule à couvrir sa notion à étoiles
    expect(m.cartes()[1]!.detail).toBe(1);
    expect(m.g()).toMatchObject({ manquantes: [], bilans: [{ cartes: 6 }] });
  });

  describe('« Refaire les flashcards »', () => {
    const visibles = (m: ReturnType<typeof monde>): string[] => m.cartes().filter((c) => c.etat === 'active').map((c) => c.id).sort();
    const refaire = async (g: Generateur): Promise<void> => { await g.refaire('bca', 1); await attendre(g); };
    it('deux lots : les anciennes cartes restent seules visibles jusqu\'à la fin, puis partent toutes d\'un coup dans la corbeille', async () => {
      const m = monde({ pages: 40 });
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      expect(avant).toHaveLength(80);
      expect(g.appelsPrevus(m.c)).toBe(3);
      const debut = m.appels.length;
      const vus: string[][] = [];
      m.repondre = (genre, texte) => { vus.push(visibles(m)); if (genre === 'cartes' && vus.length === 1) expect(texte).toContain('=== CARTES DÉJÀ CRÉÉES ===\naucune'); return undefined; };
      await refaire(g);
      expect(m.appels.slice(debut).map((a) => a.genre)).toEqual(['cartes', 'cartes', 'relecture']); // comme la première fois, et comme annoncé
      expect(vus.every((v) => v.join() === avant.join())).toBe(true);
      expect([...m.corbeille.keys()].sort()).toEqual(avant);
      expect(m.cartes()).toHaveLength(80);
      expect(m.cartes().every((c) => c.etat === 'active' && !avant.includes(c.id))).toBe(true);
      expect(couvertes(m.cartes())).toBe(80);
      expect(m.g()).toMatchObject({ travail: null, manquantes: [] });
      expect(m.g().bilans.at(-1)).toMatchObject({ cartes: 80, pages: 40, remplacees: 80 });
      expect(g.lots(m.c)).toEqual([]);
    });
    it('progression : le niveau suit les cartes presque identiques, dans le bloc qui les montre ; les autres repartent de zéro (étape 10)', async () => {
      const m = monde();
      const blocs: Op[][] = [];
      const g = m.neuf({ revisee: (id) => id !== 'k2', espion: (ops) => blocs.push(ops) });
      await finir(g, m);
      expect(visibles(m)).toEqual(['k1', 'k2', 'k3', 'k4', 'k5', 'k6']);
      const anciennes = new Map(m.cartes().map((c) => [c.id, c.recto]));
      m.repondre = (genre, texte) => (genre === 'relecture' ? { cartes: aRelire(texte).map((x) => (x.recto === anciennes.get('k3') ? { id: x.id, avis: 'a-corriger', verso: 'tout autre chose désormais' } : { id: x.id, avis: 'bonne' })) } : undefined);
      await refaire(g);
      const fin = blocs.at(-1)!;
      const copies = fin.flatMap((o) => ('copier' in o ? [o] : []));
      expect(copies.map((o) => o.copier).sort()).toEqual(['k1', 'k4', 'k5', 'k6']); // k2 jamais révisée, k3 changée
      for (const o of copies) { expect(o.store).toBe('niveaux-cartes'); expect(m.store.cartes.get(o.sous as string)!.recto).toBe(anciennes.get(o.copier as string)); }
      expect(fin.filter((o) => 'vers' in o)).toHaveLength(6); // même bloc que le départ des anciennes vers la corbeille
      expect(blocs.slice(0, -1).flat().some((o) => 'copier' in o)).toBe(false);
      expect(m.g().bilans.at(-1)).toMatchObject({ remplacees: 6, progression: [4, 5] });
    });
    it('chapitre refait : la partie déjà commencée le reste (ligne vide sur ses cartes qui repartent de zéro), la partie 2 ne le devient pas', async () => {
      const m = monde({ parties: [3, 3] });
      const blocs: Op[][] = [];
      const g = m.neuf({ revisee: (id) => id === 'k1', commencee: (_m, _c, p) => p === 1, espion: (ops) => blocs.push(ops) });
      await finir(g, m);
      const de = (id: string): number => m.store.cartes.get(id)!.partie;
      expect(blocs.flat().some((o) => 'store' in o && o.store === 'niveaux-cartes')).toBe(false); // première génération : rien
      await refaire(g);
      const vides = blocs.at(-1)!.flatMap((o) => ('put' in o && o.store === 'niveaux-cartes' ? [o.put as { id: string; h: unknown[] }] : []));
      const copies = blocs.at(-1)!.flatMap((o) => ('copier' in o ? [o.sous as string] : []));
      expect(copies).toHaveLength(1);
      expect(vides.every((x) => x.h.length === 0 && de(x.id) === 1 && !copies.includes(x.id))).toBe(true); // jamais par-dessus un historique
      expect(vides).toHaveLength(m.cartes().filter((c) => c.etat === 'active' && c.partie === 1).length - 1);
      expect(m.cartes().some((c) => c.etat === 'active' && c.partie === 2)).toBe(true);
    });
    it('carte modifiée avant ou pendant : gardée, jamais refaite en double', async () => {
      const m = monde();
      const g = m.neuf();
      await finir(g, m);
      const modifier = (id: string): void => { m.store.cartes.set(id, { ...m.store.cartes.get(id)!, modifiee: 5, verso: 'revue par moi' }); };
      modifier('k1');
      m.repondre = (genre) => { if (genre === 'relecture') modifier('k4'); return undefined; };
      await refaire(g);
      expect(m.cartes().filter((c) => c.verso === 'revue par moi').map((c) => [c.id, c.etat])).toEqual([['k1', 'active'], ['k4', 'active']]);
      expect([...m.corbeille.keys()].sort()).toEqual(['k2', 'k3', 'k5', 'k6']);
      expect(m.cartes().filter((c) => c.recto === m.store.cartes.get('k1')!.recto)).toHaveLength(1);
      expect(couvertes(m.cartes())).toBe(6);
    });
    it('erreur ou app fermée à n\'importe quel moment : les anciennes cartes restent, puis la suite reprend sans mélange', async () => {
      const ref = monde();
      const gr = ref.neuf();
      await finir(gr, ref);
      const avant = ref.e.ecritures;
      await refaire(gr);
      for (let coupe = 1; coupe < ref.e.ecritures - avant; coupe++) {
        const m = monde();
        await finir(m.neuf(), m);
        const anciennes = visibles(m);
        m.e.coupe = m.e.ecritures + coupe;
        const g = m.neuf();
        await g.refaire('bca', 1).catch(() => undefined);
        await attendre(g).catch(() => undefined);
        expect(visibles(m)).toEqual(anciennes);
        expect(m.corbeille.size).toBe(0);
        m.e.coupe = null;
        await m.neuf().reprendre(true);
        expect(m.g().travail).toBeNull();
        expect([...m.corbeille.keys()].sort()).toEqual(anciennes);
        expect(m.cartes().filter((c) => c.etat === 'active')).toHaveLength(6);
        expect(couvertes(m.cartes())).toBe(6);
      }
    });
    it('notion à étoiles que Gemini ne couvre plus : son ancienne carte est gardée', async () => {
      const m = monde();
      const g = m.neuf();
      await finir(g, m);
      m.repondre = (genre, texte) => (genre === 'cartes' ? { cartes: [1, 3, 4, 5, 6].map((n) => carte(texte, n)) } : genre === 'ciblee' ? { cartes: [carte(texte, 2, { notions: [] })] } : undefined);
      await refaire(g);
      expect(m.corbeille.has('k2')).toBe(false);
      expect(m.corbeille.size).toBe(5);
      expect(couvertes(m.cartes())).toBe(6);
      expect(m.g().manquantes).toEqual([]);
    });
    it('fiche disparue en cours de route, ou aucune nouvelle carte : rien ne part dans la corbeille', async () => {
      const m = monde({ pages: 40 });
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      m.repondre = (_genre, _t, n) => (n === 5 ? new ErreurGemini('reseau', 'coupure') : undefined); // le premier lot est refait, pas le second
      await refaire(g);
      expect(m.cartes().filter((c) => c.etat === 'en-relecture')).toHaveLength(40);
      m.c.parties = [];
      m.f.md5 = 'm2';
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(visibles(m)).toEqual(avant);
      expect(m.corbeille.size).toBe(0);
      expect(m.g().faites.some((x) => x.ancienne)).toBe(false);
    });
    it('partie dont un des fichiers n\'est pas lisible : pas refaite, ses cartes restent', async () => {
      const m = monde();
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      m.c.parties = [m.c.parties[0]!, { ...m.c.parties[0]!, document: 'absent', debut: 1, fin: 2 }];
      expect(g.lotsRefaire(m.c)).toEqual([]);
      await refaire(g);
      expect(visibles(m)).toEqual(avant);
      expect(m.g().travail).toBeNull();
    });
    it('fiche remplacée en route : le reste est refait sur la nouvelle version, sans ancienne carte oubliée', async () => {
      const m = monde({ pages: 40 });
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      m.repondre = (_genre, _t, n) => (n === 5 ? new ErreurGemini('reseau', 'coupure') : undefined);
      await refaire(g);
      m.repondre = null;
      m.f.md5 = 'm2';
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.appels).toHaveLength(7); // le premier lot n'est pas refait
      expect([...m.corbeille.keys()].sort()).toEqual(avant);
      expect(couvertes(m.cartes())).toBe(80);
      expect(m.cartes().every((c) => c.etat === 'active' && !c.signe)).toBe(true); // le premier lot est relu sur la nouvelle version
      expect(sansDoublon(m.cartes())).toBe(true);
    });
    it('notion portée par une nouvelle carte écartée (fiche disparue) : l\'ancienne carte qui la couvre reste', async () => {
      const m = monde({ pages: 20 });
      m.c.parties = [{ ...m.c.parties[0]!, fin: 11 }, { ...m.c.parties[0]!, n: 2, debut: 12, document: 'f2' }];
      const f2 = { ...m.f, id: 'f2', drive: 'f2' };
      m.autres.push(f2);
      const g = m.neuf();
      await finir(g, m);
      const cible = m.cartes().find((c) => c.partie === 1)!;
      m.repondre = (_genre, _t, n) => (n === 5 ? new ErreurGemini('reseau', 'coupure') : undefined);
      await refaire(g);
      // La nouvelle carte de la partie 2 a pris la notion d'une nouvelle carte de la partie 1, archivée comme doublon.
      const neuve = m.cartes().find((c) => c.etat === 'en-relecture' && c.notions.includes(cible.notions[0]!))!;
      m.store.cartes.set(neuve.id, { ...neuve, etat: 'archivee', raison: 'doublon' });
      m.store.cartes.set('x2', { ...neuve, id: 'x2', partie: 2, recto: 'Autre ?' });
      m.c.parties = m.c.parties.slice(0, 1);
      m.autres.length = 0;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.store.cartes.get(cible.id)).toMatchObject({ etat: 'active' });
      expect(m.corbeille.size).toBeGreaterThan(0);
    });
    it('erreur qui persiste : « Garder les cartes actuelles » abandonne, et tout redevient comme avant', async () => {
      const m = monde({ pages: 20 });
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      const manquante = { cle: 'z', texte: 'notion fictive', etoiles: 1, page: 2, lot: g.lotsRefaire(m.c)[0]! };
      m.store.generations.set(m.g().id, { ...m.g(), manquantes: [manquante] });
      m.repondre = (_genre, _t, n) => (n >= 4 ? new ErreurGemini('refus', 'clé refusée') : undefined);
      await refaire(g);
      expect(m.g().travail!.erreur!.code).toBe('refus');
      await g.abandonner(m.g().id);
      expect(m.g().manquantes).toEqual([manquante]);
      expect(m.g().travail).toBeNull();
      expect(visibles(m)).toEqual(avant);
      expect(m.corbeille.size).toBe(0);
      expect(m.cartes().every((c) => c.etat === 'active' || c.etat === 'archivee')).toBe(true);
      expect(g.lots(m.c)).toEqual([]); // rien à générer de nouveau
      m.repondre = null;
      await refaire(g);
      expect(visibles(m)).toHaveLength(40);
      expect([...m.corbeille.keys()].sort()).toEqual(avant);
    });
    it('page nouvelle écrite pendant « Refaire », puis abandon ou fiche disparue : elle reste à générer, jamais notée comme traitée sans carte', async () => {
      for (const fin of ['abandon', 'disparue'] as const) {
        const m = monde({ pages: 2 });
        const g = m.neuf();
        await finir(g, m);
        const avant = visibles(m);
        m.f.pages!.push(page(3));
        m.c.parties[0]!.fin = 4;
        m.f.md5 = 'm2';
        m.repondre = (_g, _t, n) => (n >= 4 ? new ErreurGemini('refus', 'clé refusée') : undefined); // écrites, pas relues
        await refaire(g);
        expect(m.g().travail).toMatchObject({ lots: [], etape: 'relecture' });
        if (fin === 'abandon') await g.abandonner(m.g().id);
        else {
          const { parties } = m.c;
          m.c.parties = [];
          m.f.md5 = 'm3';
          await g.reprendre(true);
          m.c.parties = parties;
          m.f.md5 = 'm2';
        }
        expect(m.g().travail).toBeNull();
        expect(visibles(m)).toEqual(avant);
        expect(g.lots(m.c).map((l) => l.pages)).toEqual([[4]]);
      }
    });
    it('sans carte, ou pendant une génération : ne casse rien', async () => {
      const m = monde();
      const g = m.neuf();
      await refaire(g);
      expect(visibles(m)).toHaveLength(6);
      m.e.prets = false;
      await g.refaire('bca', 1);
      const t = m.g().travail;
      await g.refaire('bca', 1);
      expect(m.g().travail).toEqual(t);
    });
  });
  it('carte supprimée pendant la génération suivante : elle ne revient pas', async () => {
    const m = monde({ pages: 2 });
    const g = m.neuf();
    await finir(g, m);
    m.f.pages!.push(page(3));
    m.c.parties[0]!.fin = 4;
    const visee = m.cartes()[0]!;
    m.repondre = (genre, texte) => {
      if (genre === 'cartes') { m.store.cartes.delete(visee.id); return { cartes: [1, 2].map((n) => carte(texte, n)), dejaCouvertes: [{ notion: 1, carte: 'c1' }] }; }
      return undefined;
    };
    await finir(g, m);
    expect(m.store.cartes.has(visee.id)).toBe(false);
  });
  it('profil Méthode : une image de page par appel (modèle rapide), gardée ; formule F sans carte ; seconde tentative au meilleur modèle', async () => {
    const m = monde({ matiere: 'biostat', profil: 'methode', pages: 2 });
    m.repondre = (genre, texte, n) => {
      if (genre === 'page') return n === 1 ? { formules: 'illisible' } : { formules: [{ nom: 'Loi fictive', latex: 'a = b', formulaire: true, etoiles: 0 }, { nom: 'Autre', latex: 'c = \\frac{d}{e}', formulaire: false, etoiles: 0 }] };
      if (genre === 'cartes') return { cartes: [...[1, 2, 3, 4].map((k) => carte(texte, k)), { paquet: 'formules', recto: 'Loi fictive', verso: '$a=b$', detail: 1, notions: [], page: 2, extrait: '' }, { paquet: 'formules', recto: 'Autre', verso: '$c=\\frac{d}{e}$', detail: 1, notions: [], page: 2, extrait: '' }] };
      return undefined;
    };
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['page', 'page', 'page', 'cartes', 'relecture']);
    expect(m.appels[1]!.dem.depart).toBe(1);
    expect(m.appels[3]!.texte).toContain('[FORMULAIRE]');
    expect(m.cartes().map((c) => c.recto)).toContain('Autre');
    expect(m.cartes().map((c) => c.recto)).not.toContain('Loi fictive');
    expect(m.g().bilans[0]!.appels).toEqual({ 1: 3, 2: 0, 3: 2 });
  });
  it('page scannée : lue par Gemini, étoiles et passages barrés compris', async () => {
    const m = monde({ pages: 1, types: { 2: 'scannee' } });
    m.repondre = (genre) => (genre === 'page' ? { lignes: [{ texte: 'Titre lu', etoiles: 0, retire: false }, { texte: 'notion lue sur image', etoiles: 2, retire: false }, { texte: 'passage barré', etoiles: 0, retire: true }] } : undefined);
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['page', 'cartes', 'relecture']);
    expect(m.appels[1]!.texte).toContain('notion lue sur image ⟦N1 ✪✪⟧');
    expect(m.appels[1]!.texte).not.toContain('passage barré');
    expect(m.cartes()).toHaveLength(1);
  });
});

describe('biostatistique : choisir la version du cours', () => {
  const DEUX = [{ version: '2025-2026', numero: 1 }, { version: '2024-2025', numero: 202401 }];
  // `dort` : ce chapitre est la version que je n'ai pas choisie.
  function versions(o: Options = {}) {
    const m = monde({ matiere: 'biostat', ...o });
    const v = { dort: false };
    m.c.choix = { versions: DEUX, principale: '2025-2026', remplace: null, choisie: '2025-2026', numeroChoisi: 1, absente: null, nouveaux: [], aussi: [] };
    return { m, v, g: m.neuf({ dort: () => v.dort }) };
  }
  it('fiche principale disparue du site : pas d\'appel non plus avant ma réponse', async () => {
    const { m, g } = versions();
    m.c.choix = { ...m.c.choix!, choisie: '2026-2027', principale: null, absente: '2026-2027' };
    await expect(g.demander('biostat', 1)).rejects.toThrow(/fiche principale/);
    await expect(g.refaire('biostat', 1)).rejects.toThrow(/fiche principale/);
  });
  it('sans version choisie : ni « Générer » ni « Refaire » ne part, aucun appel, rien d\'écrit', async () => {
    const { m, g } = versions();
    m.c.choix!.choisie = m.c.choix!.principale = null;
    await expect(g.demander('biostat', 1)).rejects.toThrow(/fiche principale/);
    await expect(g.refaire('biostat', 1)).rejects.toThrow(/fiche principale/);
    expect([m.appels.length, m.e.ecritures, m.store.generations.size]).toEqual([0, 0, 0]);
    m.c.choix!.choisie = m.c.choix!.principale = '2025-2026';
    await finir(g, m);
    expect(m.cartes().filter((c) => c.etat === 'active').length).toBeGreaterThan(0);
  });
  it('version en sommeil : rien ne part, même « Réessayer » ; de retour, elle reprend où elle en était', async () => {
    const { m, v, g } = versions({ parties: [3, 3] });
    // Je change de version pendant que Gemini écrit la partie 1 : la réponse déjà payée est gardée, plus rien n'est envoyé ensuite.
    m.repondre = async (genre) => { if (genre === 'cartes') v.dort = true; return undefined; };
    await finir(g, m);
    expect(genres(m)).toEqual(['cartes']);
    expect(m.cartes().map((c) => c.partie)).toEqual(m.cartes().map(() => 1));
    expect(m.cartes().length).toBeGreaterThan(0);
    expect(m.g().travail).toMatchObject({ erreur: null, etape: 'ciblee', lots: [{ partie: 1 }, { partie: 2 }] }); // la partie 1 est écrite, elle n'est pas encore close
    const ecritures = m.e.ecritures;
    await g.reprendre();
    await g.reessayer('biostat:1');
    await attendre(g);
    expect([m.appels.length, m.e.ecritures]).toEqual([1, ecritures]);
    m.repondre = null;
    v.dort = false;
    await g.reprendre();
    await attendre(g);
    expect(genres(m)).toEqual(['cartes', 'cartes', 'relecture']); // la partie 1 n'est pas réécrite
    expect(m.g().travail).toBeNull();
    expect(new Set(m.cartes().filter((c) => c.etat === 'active').map((c) => c.partie))).toEqual(new Set([1, 2]));
  });
  it('changement pendant la lecture des pages : arrêt avant la page suivante, sans erreur notée', async () => {
    const { m, v, g } = versions({ profil: 'methode', pages: 4 });
    m.repondre = async (genre) => { if (genre === 'page' && m.appels.length === 2) v.dort = true; return undefined; };
    await finir(g, m);
    expect(genres(m)).toEqual(['page', 'page']);
    expect(m.g().travail).toMatchObject({ erreur: null });
    expect(m.e.journal).toEqual([]);
    v.dort = false;
    await g.reprendre();
    await attendre(g);
    expect(genres(m).filter((x) => x === 'page')).toHaveLength(4); // les deux premières ne sont pas relues
    expect(m.g().travail).toBeNull();
  });
  it('une génération d\'un autre chapitre passe quand même', async () => {
    const { m, v, g } = versions();
    v.dort = true;
    await expect(g.demander('biostat', 1)).rejects.toThrow(/fiche principale/);
    expect(m.appels).toHaveLength(0);
    const autre = monde();
    const g2 = autre.neuf({ dort: (x) => x === 'biostat' });
    await finir(g2, autre);
    expect(autre.g().travail).toBeNull();
    expect(autre.appels.length).toBeGreaterThan(0);
  });
  it('2026-2027 acceptée ou refusée pendant une génération (même chapitre) : la suite est écrite d\'après la fiche choisie, sans boucler', async () => {
    const { m, g } = versions({ parties: [3, 3] });
    const actuelle = structuredClone(m.c.parties[1]!);
    m.autres.push({ ...m.autres[0]!, id: 'f9', drive: 'f9', md5: 'm9' });
    m.decalages.set('f9', 3);
    m.repondre = async (genre) => { if (genre === 'cartes' && m.appels.length === 1) m.c.parties[1] = { ...actuelle, fichier: 'f9', document: 'f9' }; return undefined; };
    await finir(g, m);
    expect(m.g().travail).toBeNull();
    expect(new Set(m.cartes().map((c) => `${c.partie}:${c.source.fichier}`))).toEqual(new Set(['1:f1', '2:f9']));
  });
  // Relecture du 24/12/2026 : « Réessayer » après un passage à 2026-2027 réécrivait toute la partie, au lieu de la notion demandée.
  const avecManquante = async () => {
    const x = versions();
    x.m.c.choix!.versions = [{ version: '2026-2027', numero: 1 }, ...DEUX];
    await finir(x.g, x.m);
    const g = x.m.g();
    x.m.store.generations.set('biostat:1', { ...g, manquantes: [{ cle: 'k', texte: 'notion', etoiles: 1, page: 2, lot: { partie: 1, etape: null, edition: '2025-2026', fichier: 'f1', md5: x.m.f.md5, pages: [2] } }] });
    x.m.appels.length = 0;
    return x;
  };
  const passerA = (m: ReturnType<typeof monde>, meme: boolean): void => {
    m.autres.push({ ...m.f, id: 'f9', drive: 'f9', md5: 'm9', pages: m.f.pages!.map((p) => ({ ...p, sig: meme || !p.sig ? p.sig : p.sig.split(' ').map((y) => `autre${y}`).join(' ') })) });
    m.decalages.set('f9', meme ? 0 : 50);
    m.c.parties[0] = { ...m.c.parties[0]!, fichier: 'f9', document: 'f9', edition: '2026-2027' };
  };
  it('notion à étoiles redemandée après un changement de fiche : seule sa page est demandée, dans la fiche montrée', async () => {
    const { m, g } = await avecManquante();
    passerA(m, true);
    await g.demanderManquantes('biostat:1');
    expect(m.g().travail?.lots).toEqual([expect.objectContaining({ fichier: 'f9', md5: 'm9', pages: [2] })]);
    await attendre(g);
    expect(m.g().travail).toBeNull();
    expect(genres(m)).not.toContain('cartes');
  });
  it('sa page n\'est pas dans la fiche montrée : c\'est dit, aucun appel', async () => {
    const { m, g } = await avecManquante();
    passerA(m, false);
    await expect(g.demanderManquantes('biostat:1')).rejects.toThrow(/2025-2026/);
    expect([m.appels.length, m.g().travail, m.g().manquantes.length]).toEqual([0, null, 1]);
  });
  it('redemandée, puis je change de fiche avant qu\'elle parte : aucun appel, elle reste signalée', async () => {
    const { m, v, g } = await avecManquante();
    v.dort = true; // en pause
    await g.demanderManquantes('biostat:1');
    await attendre(g);
    passerA(m, false);
    v.dort = false;
    await g.reprendre();
    await attendre(g);
    expect([m.appels.length, m.g().travail, m.g().manquantes.length, m.g().bilans.length]).toEqual([0, null, 1, 1]);
  });
  it('journal : le numéro de la fiche et son année, jamais le numéro interne', async () => {
    const m = monde({ matiere: 'biostat' });
    Object.assign(m.c, { numero: 202401, cle: 'biostat:202401' });
    const g = m.neuf();
    await g.demander('biostat', 202401);
    await attendre(g);
    expect(m.appels.length).toBeGreaterThan(0);
    for (const a of m.appels) expect(a.dem.contexte).toContain('biostat:1 (2024-2025)');
  });
  it('Gemini reçoit le numéro de la fiche, jamais celui de l\'année', async () => {
    const { m, g } = versions();
    Object.assign(m.c, { numero: 202401, cle: 'biostat:202401' });
    await g.demander('biostat', 202401);
    await attendre(g);
    expect(m.appels.map((a) => a.texte + a.dem.consigne).join()).not.toMatch(/202401/); // le journal : test précédent
    expect(m.appels[0]!.texte).toMatch(/hapitre 1 /);
    expect(m.cartes().every((c) => c.chapitre === 202401)).toBe(true);
  });
});

// « C'est le même cours » (toutes les matières sauf la biostatistique) : le générateur lit le chapitre réuni, la base garde chaque ligne à sa fiche.
describe('deux fiches réunies par « C\'est le même cours »', () => {
  const lien: Lien = { m: 'bca', n: 1, neufs: 202601, avant: 1 };
  // f1 : partie 1, 2025-2026 ; f2 : partie 2, 2026-2027 et la même partie 1 déjà en cartes sous son propre numéro.
  function reunis() {
    const m = monde({ parties: [3, 3] });
    const edition = (f: FichierSuivi, e: string): void => { f.identification = { numero: 1, titre: 'x', edition: e, partie: { n: null, total: null, fin: false }, plages: [] }; };
    edition(m.f, '2025-2026');
    edition(m.autres[0]!, '2026-2027');
    m.c.parties[0]!.edition = '2025-2026';
    const etat = { liens: [lien] };
    const vues = () => ({ cartes: cartesVues(etat.liens, m.store.cartes), generations: generationsVues(etat.liens, m.store.generations) });
    const g = m.neuf({ autour: (d) => ({ ...d, cartes: () => [...vues().cartes.values()], generations: () => [...vues().generations.values()],
      ecrire: (ops) => d.ecrire(pourLaBase(ops, { liens: etat.liens, cartes: m.store.cartes, generations: m.store.generations, fichiers: [m.f, ...m.autres] })) }) });
    return { m, g, etat, vues };
  }
  const chapitres = (m: ReturnType<typeof monde>): string[] => m.cartes().filter((c) => c.etat === 'active').map((c) => `${c.source.fichier} ${c.chapitre}`);
  it('chaque carte et chaque page traitée va à la ligne de sa fiche ; rien n\'est redemandé ensuite, ni réunis, ni après « Annuler »', async () => {
    const { m, g, etat, vues } = reunis();
    await finir(g, m);
    expect(genres(m)).toEqual(['cartes', 'cartes', 'relecture']);
    expect(new Set(chapitres(m))).toEqual(new Set(['f1 1', 'f2 202601']));
    expect([...m.store.generations.values()].map((x) => [x.id, [...new Set(x.faites.map((p) => p.fichier))], x.travail])).toEqual([['bca:1', ['f1'], null], ['bca:202601', ['f2'], null]]);
    expect(lotsAFaire(m.c, [m.f, ...m.autres], vues().generations.get('bca:1')!)).toEqual([]);
    etat.liens = [];
    for (const [id, n] of [['f1', 1], ['f2', 202601]] as const) {
      const seul = { ...m.c, numero: n, parties: m.c.parties.filter((p) => p.fichier === id) };
      expect(lotsAFaire(seul, [m.f, ...m.autres], m.store.generations.get(`bca:${n}`)!), id).toEqual([]);
    }
  });
  it('« Refaire » réunis : les anciennes cartes des deux fiches sont remplacées, chacune sous son numéro ; app fermée au milieu : rien de perdu', async () => {
    const { m, g } = reunis();
    await finir(g, m);
    const avant = m.cartes().map((c) => c.id);
    m.e.coupe = m.e.ecritures + 3;
    await g.refaire('bca', 1).catch(() => undefined);
    await attendre(g).catch(() => undefined);
    expect(avant.every((id) => m.store.cartes.has(id))).toBe(true); // les anciennes restent jusqu'à la fin
    m.e.coupe = null;
    await g.reprendre();
    await attendre(g);
    expect(new Set(chapitres(m))).toEqual(new Set(['f1 1', 'f2 202601']));
    expect(couvertes(m.cartes())).toBe(12);
    expect(sansDoublon(m.cartes().filter((c) => c.etat === 'active'))).toBe(true);
    expect([...m.store.generations.values()].map((x) => x.travail)).toEqual([null, null]);
  });
  it('« Refaire » réunis, puis « Annuler » : les cartes remplacées sont dans la corbeille sous leur numéro, et la fiche qui n\'en a plus se génère à nouveau', async () => {
    const { m, g, etat } = reunis();
    // Les deux fiches portent la même partie : réunies, seule celle de 2026-2027 est montrée.
    const [vieille, neuve] = m.c.parties as [Chapitre['parties'][number], Chapitre['parties'][number]];
    m.c.parties = [vieille];
    etat.liens = [];
    await finir(g, m);
    const cartes2025 = m.cartes().map((c) => c.id);
    etat.liens = [lien];
    m.c.parties = [{ ...neuve, n: 1 }];
    await g.refaire('bca', 1);
    await attendre(g);
    expect(new Set(chapitres(m))).toEqual(new Set(['f2 202601']));
    expect(cartes2025.map((id) => m.corbeille.get(id)?.chapitre)).toEqual(cartes2025.map(() => 1));
    etat.liens = [];
    m.c.parties = [vieille];
    expect(lotsAFaire(m.c, [m.f, ...m.autres], m.store.generations.get('bca:1')!).flatMap((l) => l.pages)).toEqual([2, 3, 4]); // pas d'impasse
    await finir(g, m);
    expect(new Set(chapitres(m))).toEqual(new Set(['f1 1', 'f2 202601']));
  });
});
