// Monde de test : un faux Drive partagé, et plusieurs « contextes » (onglet Safari, app installée, version de test),
// chacun avec sa propre base du navigateur (fake-indexeddb) et son propre moteur de sauvegarde.
import { IDBFactory } from 'fake-indexeddb';
import { espaceDe, type Edition } from '../../src/domain/espace';
import type { EtatGoogle } from '../../src/domain/google';
import { BaseLocale, type Op } from '../../src/services/base';
import { ClientDrive } from '../../src/services/driveSauvegarde';
import { Sauvegarde, type DepsSauvegarde } from '../../src/services/sauvegarde';
import { FauxDrive } from './fauxDrive';

export interface Contexte {
  nom: string;
  idb: IDBFactory;
  base: BaseLocale;
  sauv: Sauvegarde;
  edition: Edition;
  build: string;
  etat: { enLigne: boolean; jeton: boolean; google: EtatGoogle; sessionsExpirees: number; enFile: string[] };
  erreurs: { source: string; message: string }[];
  fetchHook: ((url: string, init: RequestInit | undefined, suite: () => Promise<Response>) => Promise<Response>) | null;
}
export const HORLOGE_DEPART = Date.parse('2026-12-19T10:00:00Z');

export class Monde {
  drive = new FauxDrive();
  ms = HORLOGE_DEPART;
  contextes: Contexte[] = [];
  constructor() {
    this.drive.horloge = () => new Date(this.ms).toISOString();
  }
  avancer(jours: number, heures = 0): void {
    this.ms += jours * 86_400_000 + heures * 3_600_000;
  }
  // Un contexte neuf (base vide) ou rouvert (même base du navigateur : `idb`).
  contexte(nom: string, o: { edition?: Edition; build?: string; idb?: IDBFactory; deps?: Partial<DepsSauvegarde> } = {}): Contexte {
    const edition = o.edition ?? 'stable';
    const idb = o.idb ?? new IDBFactory();
    const espace = espaceDe(edition);
    const base = new BaseLocale(espace.nomBase, idb);
    const c: Contexte = { nom, idb, base, edition, build: o.build ?? 'b1', sauv: null as unknown as Sauvegarde, etat: { enLigne: true, jeton: true, google: 'connecte', sessionsExpirees: 0, enFile: [] }, erreurs: [], fetchHook: null };
    const drive = new ClientDrive({
      jeton: () => (c.etat.jeton ? 'jeton' : null),
      fetch: (u, i) => {
        const url = typeof u === 'string' ? u : u instanceof URL ? u.href : u.url;
        const suite = (): Promise<Response> => (c.etat.enLigne ? this.drive.fetch(u, i) : Promise.reject(new TypeError('hors ligne')));
        return c.fetchHook ? c.fetchHook(url, i, suite) : suite();
      },
      dormir: async () => undefined,
    }, edition);
    c.sauv = new Sauvegarde({
      base, drive, espace, horloge: () => this.ms, enLigne: () => c.etat.enLigne, jetonUtilisable: () => c.etat.jeton && c.etat.google === 'connecte', etatGoogle: () => c.etat.google,
      compte: () => ({ email: 'moi@gmail.com', permissionId: 'P1' }), sessionExpiree: () => { c.etat.sessionsExpirees++; c.etat.jeton = false; },
      mettreEnFile: (cle) => { c.etat.enFile.push(cle); }, build: c.build, dateBuild: '2027-01-12T08:00:00Z',
      journal: (source, e) => c.erreurs.push({ source, message: e instanceof Error ? e.message : String(e) }),
      regroupementMs: 1_000_000_000, intervalleTraitsMs: 60_000, relancerMs: 1_000_000_000, ...o.deps,
    });
    this.contextes.push(c);
    return c;
  }
  // Rechargement de la page : même base du navigateur, nouveau moteur.
  recharger(c: Contexte, build?: string): Contexte {
    return this.contexte(c.nom + '+', { edition: c.edition, idb: c.idb, build: build ?? c.build });
  }
}

export const jeu = (n = 3, prefixe = ''): Op[] => [
  ...Array.from({ length: n }, (_, i) => ({ store: 'lignes', put: { id: `${prefixe}l${i}`, t: `Ligne fictive ${i}` } })),
  ...Array.from({ length: n }, (_, i) => ({ store: 'jours', put: { id: `${prefixe}j${i}`, ligne: `${prefixe}l${i}` } })),
  ...Array.from({ length: n * 2 }, (_, i) => ({ store: 'flashcards', put: { id: `${prefixe}f${i}`, r: `Recto ${i}`, v: `Verso ${i}` } })),
  ...Array.from({ length: n }, (_, i) => ({ store: 'questions', put: { id: `${prefixe}q${i}`, t: `Question ${i}` } })),
  ...Array.from({ length: n * 3 }, (_, i) => ({ store: 'reponses', put: { id: `${prefixe}r${i}`, question: `${prefixe}q${i % n}`, x: i } })),
];
// Une action de l'utilisateur dans ce contexte : écrite en un bloc, comme le fera le reste du site.
export async function agir(c: Contexte, ops: Op[]): Promise<void> {
  await c.base.ecrire(ops);
  await c.sauv.rafraichirMeta();
}
export async function ids(c: Contexte, magasin: string): Promise<string[]> {
  return (await c.base.lireTout(magasin)).map((x) => String(x.id)).sort();
}
export const nonGet = (d: FauxDrive, depuis = 0): { methode: string; chemin: string }[] => d.journal.slice(depuis).filter((j) => j.methode !== 'GET');
// Réponse dont la lecture s'arrête en route : coupée (`'coupe'`), ou figée sans jamais finir (`'fige'`, seul le délai du site peut la couper).
export function reponseCoupee(genre: 'coupe' | 'fige' = 'coupe', init?: RequestInit): Response {
  return new Response(new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('{"files":['));
      if (genre === 'fige') init?.signal?.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')));
    },
    pull(c) { if (genre === 'coupe') c.error(new TypeError('Load failed')); },
  }, { highWaterMark: 0 }), { status: 200 });
}
