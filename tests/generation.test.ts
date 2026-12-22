// Génération des flashcards (étape 9), avec un Gemini simulé : étoiles toutes couvertes, sans doublon, reprise sans rien refaire,
// réponses coupées ou inutilisables, quota atteint, fiche remplacée. Textes fictifs, aucun contenu de cours.
import { describe, expect, it } from 'vitest';
import type { Chapitre, FichierSuivi } from '../src/domain/chapitres';
import type { Carte, Generation, Profil } from '../src/domain/flashcards';
import type { InfoPage } from '../src/domain/pages';
import type { ElementTexte, PageElements } from '../src/domain/texteFiche';
import type { Op } from '../src/services/base';
import { ErreurGemini, type Demande } from '../src/services/gemini';
import { Generateur, type DepsGeneration } from '../src/services/generation';

const el = (t: string, x: number, y: number, police = 'Calibri'): ElementTexte => ({ t, x, y, l: t.length * 5, h: 11, police });
const etoile = (n: number, x: number, y: number): ElementTexte => el('\uf0b5'.repeat(n), x, y, 'AAAAAB+Wingdings-Regular');
const elementsDe = (n: number): PageElements => ({ images: 0, traits: [], bleus: [], elements: [
  el(`Titre ${mot(n).slice(4)}`, 50, 780), el(`structure ${mot(n)} alpha situation haute`, 50, 700), etoile(1, 300, 700),
  el(`organe ${mot(n)} beta fonction basse`, 50, 660), etoile(3, 300, 660), el(`detail ${mot(n)} gamma sans repere`, 50, 620), ...['un', 'deux', 'trois'].map((x, i) => el(`pied ${mot(n)} ${x}`, 50, 90 - i * 20))] });
const mot = (n: number): string => `zeta${'abcdefghijklmnopqrstuvwxyz'[n % 26]}${n > 25 ? 'bis' : ''}`;
const page = (n: number, type: InfoPage['type'] = 'tapee'): InfoPage => ({ type, numero: n, empreinte: null, mots: 80, sig: Array.from({ length: 10 }, (_, i) => `s${n}x${i}`).join(' ') });

type Reponse = unknown | Error;
interface Options { pages?: number; matiere?: 'bca' | 'biostat'; profil?: Profil; types?: Record<number, InfoPage['type']>; relecture?: boolean }
function monde(o: Options = {}) {
  const nb = o.pages ?? 3;
  const matiere = o.matiere ?? 'bca';
  const store = { cartes: new Map<string, Carte>(), generations: new Map<string, Generation>() };
  const corbeille = new Map<string, Carte>();
  const autres: FichierSuivi[] = [];
  const f = { id: 'f1', drive: 'f1', md5: 'm1', modifie: 'd', couverture: true, pages: [page(0), ...Array.from({ length: nb }, (_, i) => page(i + 1, o.types?.[i + 2]))], identification: null } as unknown as FichierSuivi;
  const c = { cle: `${matiere}:1`, matiere, numero: 1, titre: 'Chapitre fictif', parties: [{ n: 1, etape: null, edition: '2026-2027', fichier: 'f1', document: 'f1', debut: 2, fin: nb + 1, nouvelles: nb }] } as unknown as Chapitre;
  const e = { t: 1_000_000, ids: 0, relecture: o.relecture ?? true, journal: [] as unknown[], coupe: null as null | number, ecritures: 0, prets: true, modeles: true };
  const appels: { genre: 'cartes' | 'ciblee' | 'relecture' | 'page'; texte: string; dem: Demande<unknown> }[] = [];
  const m = {
    e, f, c, store, appels, corbeille, autres,
    repondre: null as null | ((genre: string, texte: string, n: number) => Reponse | undefined),
    cartes: () => [...store.cartes.values()],
    g: () => store.generations.get(c.cle)!,
    neuf: () => new Generateur(deps),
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
    ouvrir: async () => ({ elements: Array.from({ length: f.pages!.length }, (_, i) => elementsDe(i)), jpeg: async (n) => new Uint8Array([n]), fermer: async () => undefined }),
    generer: async <T,>(dem: Demande<T>) => {
      const texte = dem.parties.map((p) => ('text' in p ? p.text : '')).join('\n');
      const genre = dem.tache === 'lecture-page' ? 'page' : texte.includes('=== CARTES À RELIRE') ? 'relecture' : texte.split('=== CARTES DÉJÀ')[1]?.match(/N\d+ \(/) ? 'ciblee' : 'cartes';
      appels.push({ genre, texte, dem: dem as Demande<unknown> });
      e.t += 1000;
      const r = m.repondre?.(genre, texte, appels.length) ?? defaut(genre, texte);
      if (r instanceof Error) throw r;
      const niveau = dem.depart ?? (dem.tache === 'lecture-page' ? 3 : 1);
      dem.surAppel?.(niveau);
      const v = dem.verifier(r);
      if (v === null) throw new ErreurGemini('invalide', 'inutilisable');
      return { resultat: v, modele: `modele-${niveau}`, niveau };
    },
    cartes: m.cartes, generations: () => [...store.generations.values()],
    ecrire: async (ops: Op[]) => {
      if (e.coupe !== null && e.ecritures >= e.coupe) throw new Error('app fermée');
      e.ecritures++;
      for (const x of structuredClone(ops)) if ('vers' in x) { const v = store.cartes.get(x.id as string); if (v) { corbeille.set(v.id, v); store.cartes.delete(v.id); } } else if ('put' in x) (x.store === 'flashcards' ? store.cartes : store.generations).set(x.put.id as string, x.put as never);
    },
    profil: () => o.profil ?? 'cours', relecture: () => e.relecture, peutTravailler: () => e.prets, modelesChoisis: () => e.modeles, horloge: () => e.t, nouvelId: () => `k${++e.ids}`,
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
  it('notion à étoiles oubliée : une génération ciblée sur elle seulement', async () => {
    const m = monde();
    m.repondre = (genre, texte) => (genre === 'cartes' ? { cartes: [1, 3, 4, 5, 6].map((n) => carte(texte, n)), dejaCouvertes: [] } : undefined);
    await finir(m.neuf(), m);
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'ciblee', 'relecture']);
    expect(m.appels[1]!.texte).toMatch(/N2 \(/);
    expect(m.appels[1]!.texte.split('=== CARTES DÉJÀ')[1]).not.toMatch(/N1 \(/);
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
    expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'cartes', 'relecture', 'cartes', 'relecture']);
    expect(m.appels[1]!.texte.match(/=== PAGE/g)).toHaveLength(2);
    expect(couvertes(m.cartes())).toBe(8);
    expect(m.appels[3]!.texte).toMatch(/c1 : Question sur/); // les cartes du premier morceau sont données au second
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
      const m = monde({ pages: 37 }); // comme « Le cycle cellulaire » : 3 morceaux
      let panne = true;
      m.repondre = (_g, _t, n) => (panne && n > 3 ? new ErreurGemini('surcharge', 'Aucun modèle Gemini n\'est libre pour l\'instant (Helium : surchargé chez Google).', m.e.t + 10 * MIN) : undefined);
      const g = m.neuf();
      await finir(g, m);
      expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'relecture', 'cartes', 'relecture']);
      expect(m.g().travail).toMatchObject({ total: 3, etape: 'relecture', erreur: { code: 'surcharge' } });
      expect(m.g().travail!.lots).toHaveLength(2);
      expect(m.g().travail!.erreur!.message).toMatch(/Helium : surchargé/);
      const actives = m.cartes().filter((c) => c.etat === 'active').map((c) => c.id);
      for (let i = 0; i < 5; i++) await g.reprendre(); // app rouverte plusieurs fois
      expect(m.appels).toHaveLength(4);
      panne = false;
      m.e.t += 11 * MIN;
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.appels.map((a) => a.genre)).toEqual(['cartes', 'relecture', 'cartes', 'relecture', 'relecture', 'cartes', 'relecture']);
      expect(actives.every((id) => m.cartes().some((c) => c.id === id))).toBe(true);
      expect(couvertes(m.cartes())).toBe(74);
    });
    it('panne qui dure : reprises automatiques de plus en plus espacées, puis plus rien avant la remise à zéro ; « Réessayer » marche toujours', async () => {
      const m = monde();
      let panne = true;
      m.repondre = () => (panne ? new ErreurGemini('reseau', 'injoignable') : undefined);
      const g = m.neuf();
      await finir(g, m);
      const debut = m.e.t;
      for (let i = 0; i < 6 * 60; i++) { m.e.t = debut + i * MIN; await g.reprendre(); } // 6 heures, l'app rouverte chaque minute
      expect(m.appels.length).toBeLessThanOrEqual(6);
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
      m.repondre = (_g, _t, n) => { if (n > 2) return undefined; m.appels.at(-1)!.dem.surAppel?.(1); return new ErreurGemini('interrompue', 'arrière-plan'); };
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
      m.repondre = () => { m.appels.at(-1)!.dem.surAppel?.(1); return new ErreurGemini('interrompue', 'arrière-plan'); }; // partie, puis coupée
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
      const m = monde({ pages: 20 });
      const vus: string[] = [];
      const g = m.neuf();
      m.repondre = () => { m.appels.at(-1)!.dem.surEtat?.('Helium : quota du jour atteint. Hydrogen prend le relais.', true, false); vus.push(g.detail, g.relais); return undefined; };
      await finir(g, m);
      expect(m.appels.map((a) => a.dem.contexte)).toEqual(['chapitre bca:1, morceau 1 sur 2 (10 pages), cartes', 'chapitre bca:1, morceau 1 sur 2 (10 pages), relecture', 'chapitre bca:1, morceau 2 sur 2 (10 pages), cartes', 'chapitre bca:1, morceau 2 sur 2 (10 pages), relecture']);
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
      expect(m.g().faites.filter((x) => x.md5 === 'm2').map((x) => x.page)).toEqual([2, 3, 4, 5]);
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
      const m = monde({ pages: 20 });
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      expect(avant).toHaveLength(40);
      const debut = m.appels.length;
      const vus: string[][] = [];
      m.repondre = (genre, texte) => { vus.push(visibles(m)); if (genre === 'cartes' && vus.length === 1) expect(texte).toContain('=== CARTES DÉJÀ CRÉÉES ===\naucune'); return undefined; };
      await refaire(g);
      expect(m.appels.slice(debut).map((a) => a.genre)).toEqual(['cartes', 'relecture', 'cartes', 'relecture']); // comme la première fois
      expect(vus.every((v) => v.join() === avant.join())).toBe(true);
      expect([...m.corbeille.keys()].sort()).toEqual(avant);
      expect(m.cartes()).toHaveLength(40);
      expect(m.cartes().every((c) => c.etat === 'active' && !avant.includes(c.id))).toBe(true);
      expect(couvertes(m.cartes())).toBe(40);
      expect(m.g()).toMatchObject({ travail: null, manquantes: [] });
      expect(m.g().bilans.at(-1)).toMatchObject({ cartes: 40, pages: 20, remplacees: 40 });
      expect(g.lots(m.c)).toEqual([]);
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
      const m = monde({ pages: 20 });
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      m.repondre = (_genre, _t, n) => (n === 7 ? new ErreurGemini('reseau', 'coupure') : undefined); // le premier lot est refait, pas le second
      await refaire(g);
      expect(m.cartes().some((c) => c.etat === 'prete')).toBe(true);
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
      const m = monde({ pages: 20 });
      const g = m.neuf();
      await finir(g, m);
      const avant = visibles(m);
      m.repondre = (_genre, _t, n) => (n === 7 ? new ErreurGemini('reseau', 'coupure') : undefined);
      await refaire(g);
      m.repondre = null;
      m.f.md5 = 'm2';
      await g.reprendre();
      expect(m.g().travail).toBeNull();
      expect(m.appels).toHaveLength(9); // le premier lot n'est pas refait
      expect([...m.corbeille.keys()].sort()).toEqual(avant);
      expect(couvertes(m.cartes())).toBe(40);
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
      m.repondre = (_genre, _t, n) => (n === 7 ? new ErreurGemini('reseau', 'coupure') : undefined);
      await refaire(g);
      // La nouvelle carte de la partie 2 a pris la notion d'une nouvelle carte de la partie 1, archivée comme doublon.
      const neuve = m.cartes().find((c) => c.etat === 'prete' && c.notions.includes(cible.notions[0]!))!;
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
      m.repondre = (_genre, _t, n) => (n >= 7 ? new ErreurGemini('refus', 'clé refusée') : undefined);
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
