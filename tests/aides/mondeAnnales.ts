// Le service des annales et des séries (src/services/annales.ts) avec une vraie base, des PDF inventés et un Gemini simulé. `e` : ce que le test règle et observe.
import { IDBFactory } from 'fake-indexeddb';
import type { CorrectionSeule, PageAnnale } from '../../src/domain/annales';
import type { ChapitreConnu } from '../../src/domain/chapitreQuestion';
import type { FichierSuivi } from '../../src/domain/chapitres';
import type { Question, Voulus } from '../../src/domain/questions';
import { RAISON_ANNALES } from '../../src/domain/rangement';
import type { PageGemini } from '../../src/domain/scanAnnales';
import { Annales, type Obstacle } from '../../src/services/annales';
import { BaseLocale } from '../../src/services/base';
import { ErreurGemini } from '../../src/services/gemini';

export const fichier = (id: string, nom: string, x: Partial<FichierSuivi> = {}): FichierSuivi => ({
  id, drive: id, canCopy: true, nom, chemin: 'ACC', racine: 'r', md5: 'v1', modifie: '2027-01-01', taille: 1, genre: 'annale', matiere: 'bca', annee: 'precedente', statut: 'autre', raison: RAISON_ANNALES,
  identification: null, confirme: false, lecture: null, modele: null, pages: null, couverture: false, disparu: null, archive: null, anciennes: [], ajoute: 0, ...x });
export async function monde(o: { fichiers: FichierSuivi[]; pdf: Record<string, PageAnnale[]>; auto?: boolean; limite?: number; connus?: ChapitreConnu[]; idb?: IDBFactory; voulus?: Omit<Voulus, 'ouverts'> }) {
  const idb = o.idb ?? new IDBFactory();
  const base = new BaseLocale('b', idb);
  const e = { limite: o.limite ?? null, obstacle: null as Obstacle | null, coupe: false, fichiers: o.fichiers, pdf: o.pdf, ouverts: [] as string[], jpeg: [] as string[], forts: [] as string[], fortEpuise: false, t: 1_000_000, auto: o.auto ?? true, relire: true, ecritures: 0, voulus: o.voulus ?? { suivi: [], aVenir: [] }, peut: true, connus: o.connus ?? [], lots: [] as string[][], ranger: null as null | ((q: Question, connus: readonly ChapitreConnu[]) => number | null), gemini: null as null | ((id: string) => PageGemini), demandes: [] as { pages: number; questions: string[] }[], repondre: null as null | 'inutilisable' | ((q: Question) => string | null), associations: [] as [string[], number[]][], associer: null as null | ((l: readonly Question[], c: readonly CorrectionSeule[]) => (number | null)[]), repondues: new Set<string>(), avantPage: null as null | ((id: string, n: number) => void) };
  let courant = '';
  const neuf = (): Annales => new Annales({
    lire: () => base.lireTout('questions'), ecrire: async (ops) => { await base.ecrire(ops); e.ecritures++; }, fichiers: () => e.fichiers,
    ouvrir: async (f) => { e.ouverts.push(f.id); const p = e.pdf[f.id]; if (!p) throw new Error('PDF illisible'); return { nb: p.length, page: async (n) => { e.avantPage?.(f.id, n); return p[n - 1]!; }, jpeg: async (n) => { courant = `${f.id}:${n}`; return new Uint8Array(1); }, fermer: async () => undefined }; },
    chapitres: () => e.connus,
    ranger: async (_m, connus, l) => { e.lots.push(l.map((q) => q.id)); if (!e.ranger) throw new ErreurGemini('attente', 'Quota épuisé'); return l.map((q) => e.ranger!(q, connus)); },
    gemini: async (_j, _c, _d, _s, fort) => { const id = courant; e.jpeg.push(id); if (fort) { e.forts.push(id); fort(e.fortEpuise ? 'Modèle rapide' : 'Modèle puissant', e.fortEpuise); } if (!e.gemini) throw new ErreurGemini('attente', 'Quota épuisé'); return e.gemini(id); },
    repondre: async (pages, l) => { e.demandes.push({ pages: pages.length, questions: l.map((q) => q.id) }); if (e.repondre === 'inutilisable') throw new ErreurGemini('invalide', 'Réponse inutilisable'); if (!e.repondre) throw new ErreurGemini('attente', 'Quota épuisé'); return l.map(e.repondre); },
    associer: async (l, c) => { e.associations.push([l.map((q) => q.id), c.map((x) => x.n)]); if (!e.associer) throw new ErreurGemini('attente', 'Quota épuisé'); return e.associer(l, c); },
    repondue: (id) => e.repondues.has(id), inutile: (x) => x instanceof ErreurGemini && x.code === 'invalide',
    voulus: () => e.voulus, auto: () => e.auto, relire: () => e.relire, peutLire: () => e.peut, limite: e.limite, obstacle: () => e.obstacle, attend: (x) => x instanceof ErreurGemini, arret: () => !!e.coupe, pause: async () => undefined, horloge: () => e.t, journal: () => undefined, notifier: () => undefined });
  let annales = neuf();
  await annales.recharger();
  return { base, e, idb, get annales() { return annales; }, rouvrir: async () => { annales = neuf(); await annales.recharger(); return annales; } };
}
