// Faire des QCM (étape 7) : le seul fichier qui écrit le magasin « reponses ». Chaque appui est écrit dans la base AVANT de changer l'écran : un échec laisse la
// case comme elle était, et l'écran le dit. La séance ouverte est dans ce magasin, jamais dans « seances » (relu en entier par les flashcards).
import { MAX_ACTION_MS, cocher, dernieres, enReponse, estPasVue, estReponse, estSeanceQcm, hesiter, idReponse, restantes, saisieDe, sansCase, type Mode, type PasVue, type Reponse, type Saisie, type SeanceQcm, type TypeErreur } from '../domain/reponses';
import type { Question } from '../domain/questions';
import type { Op } from './base';

export interface DepsReponses {
  lire: () => Promise<Record<string, unknown>[]>;
  ecrire: (ops: Op[]) => Promise<void>;
  question: (id: string) => Question | undefined;
  horloge: () => number;
  notifier: () => void;
}
export interface Depart { m: Question['m']; titre: string; doc: string | null; questions: readonly Question[]; mode: Mode; j?: string }
const put = (x: object): Op => ({ store: 'reponses', put: x as Record<string, unknown> });

export const PAS_LUES = 'tes réponses aux QCM ne sont pas encore lues. Réessaie dans quelques secondes.';
export class Reponses {
  private reponses = new Map<string, Reponse>();
  private seances = new Map<string, SeanceQcm>();
  private attendent = new Map<string, PasVue>();
  charge = false;
  version = 0;
  private repere: number | null = null; // depuis quand la question est sous mes yeux
  private cumul = 0;
  private cache: { v: number; der: Map<string, Reponse>; par: Map<string, Reponse[]> } | null = null;
  constructor(private d: DepsReponses) {}

  async recharger(): Promise<void> {
    await (this.file = this.file.catch(() => undefined).then(async () => {
      const l = await this.d.lire();
      this.reponses = new Map((l as unknown[]).filter(estReponse).map((x) => [x.id, x]));
      this.seances = new Map((l as unknown[]).filter(estSeanceQcm).map((x) => [x.id, x]));
      this.attendent = new Map((l as unknown[]).filter(estPasVue).map((x) => [x.question, x]));
      this.charge = true;
      this.change();
    }));
  }
  private change(): void { this.version++; this.cache = null; this.d.notifier(); }

  // ---- lecture ---------------------------------------------------------------------------------------------------------------------------------
  private memoire(): NonNullable<typeof this.cache> {
    if (this.cache?.v === this.version) return this.cache;
    const par = new Map<string, Reponse[]>();
    for (const r of this.reponses.values()) { const l = par.get(r.question); if (l) l.push(r); else par.set(r.question, [r]); }
    return (this.cache = { v: this.version, der: dernieres(this.reponses.values()), par });
  }
  toutes = (): Reponse[] => [...this.reponses.values()];
  dernieres = (): ReadonlyMap<string, Reponse> => this.memoire().der;
  parQuestion = (): ReadonlyMap<string, readonly Reponse[]> => this.memoire().par;
  reponse = (seance: string, question: string): Reponse | undefined => this.reponses.get(idReponse(seance, question));
  seance = (id: string): SeanceQcm | undefined => this.seances.get(id);
  finies = (): SeanceQcm[] => [...this.seances.values()].filter((s) => s.fin !== null);
  ouvertes = (): SeanceQcm[] => [...this.seances.values()].filter((s) => s.fin === null).sort((a, b) => b.dernier - a.dernier); // celles d'un J comprises
  pasVue = (question: string): PasVue | undefined => this.attendent.get(question);

  // ---- le temps : seulement app ouverte, 5 minutes au plus par action ------------------------------------------------------------------------------
  // Le temps en réserve n'appartient qu'à une séance : en ouvrir une autre l'oublie.
  private aQui: string | null = null;
  entrer(id: string): void { if (this.aQui !== id) { this.cumul = 0; this.repere = null; } this.aQui = id; }
  reperer(): void { this.repere ??= this.d.horloge(); }
  suspendre(): void { this.cumul += this.passe(); this.repere = null; }
  private passe = (): number => (this.repere === null ? 0 : Math.max(0, Math.min(MAX_ACTION_MS, this.d.horloge() - this.repere)));
  temps = (): number => this.cumul + this.passe(); // pas encore compté dans la séance
  oublierTemps(): void { this.cumul = 0; if (this.repere !== null) this.repere = this.d.horloge(); }

  // ---- une action à la fois, écrite puis montrée -----------------------------------------------------------------------------------------------------
  private file: Promise<unknown> = Promise.resolve();
  private seul<T>(f: () => Promise<T>): Promise<T> {
    const p = this.file.catch(() => undefined).then(f);
    this.file = p.catch(() => undefined);
    return p;
  }
  // `f` rend la séance suivante (et des réponses à ajouter), `null` : rien à faire.
  private agir(id: string, f: (s: SeanceQcm) => { s: SeanceQcm; r?: Reponse[]; v?: PasVue; ops?: Op[] } | null): Promise<boolean> {
    return this.seul(async () => {
      const s = this.seances.get(id);
      const x = s && s.fin === null ? f(s) : null;
      if (!s || !x) return false;
      const ms = this.temps(), n: SeanceQcm = { ...x.s, dernier: this.d.horloge(), ms: s.ms + ms };
      await this.d.ecrire([{ store: 'reponses', id, attendu: s as unknown as Record<string, unknown> }, put(n), ...(x.r ?? []).map(put), ...(x.v ? [put(x.v)] : []), ...(x.ops ?? [])]);
      this.oublierTemps();
      this.seances.set(id, n);
      for (const r of x.r ?? []) this.reponses.set(r.id, r);
      if (x.v) this.attendent.set(x.v.question, x.v);
      this.change();
      return true;
    });
  }

  // ---- une séance -------------------------------------------------------------------------------------------------------------------------------------
  // `id` : donné par un J (toujours le même pour lui) ; une séance déjà là est rendue telle quelle.
  commencer(x: Depart, id = `qcm-${this.d.horloge().toString(36)}-${Math.random().toString(36).slice(2, 8)}`): Promise<SeanceQcm | null> {
    return this.seul(async () => {
      if (!this.charge) throw new Error(PAS_LUES); // une séance déjà ouverte serait écrasée
      const deja = this.seances.get(id);
      if (deja) return deja;
      if (!x.questions.length) return null;
      const t = this.d.horloge();
      const s: SeanceQcm = { id, k: 's', m: x.m, titre: x.titre, doc: x.doc, qs: x.questions.map((q) => q.id), i: 0, mode: x.mode, cas: {}, vues: [], debut: t, dernier: t, ms: 0, fin: null, ...(x.j ? { j: x.j } : {}) };
      await this.d.ecrire([put(s)]);
      this.cumul = 0; this.repere = null; this.aQui = id;
      this.seances.set(id, s);
      this.change();
      return s;
    });
  }
  aller = (id: string, i: number): Promise<boolean> => this.agir(id, (s) => (i < 0 || i >= s.qs.length || i === s.i ? null : { s: { ...s, i } }));
  private saisir(id: string, q: string, f: (x: Saisie, q: Question) => Saisie): Promise<boolean> {
    return this.agir(id, (s) => { const x = this.d.question(q); return !x || !s.qs.includes(q) || s.vues.includes(q) ? null : { s: { ...s, cas: { ...s.cas, [q]: f(saisieDe(s, q), x) } } }; });
  }
  cocher = (id: string, q: string, l: string): Promise<boolean> => this.saisir(id, q, (x, y) => cocher(y, x, l));
  hesiter = (id: string, q: string, l: string): Promise<boolean> => this.saisir(id, q, (x) => hesiter(x, l));
  // « Voir la réponse », ou correction après chaque question : la question est verrouillée, sa réponse enregistrée pour de bon.
  valider = (id: string, q: string): Promise<boolean> => this.agir(id, (s) => { const x = this.d.question(q); return !x || !s.qs.includes(q) || s.vues.includes(q) ? null : { s: { ...s, vues: [...s.vues, q] }, r: [enReponse(s, x, this.d.horloge())] }; });
  // `vides` : les questions sans aucune case cochée comptent 0 ; sinon elles ne comptent pas et sortent de la séance. `avec` : à écrire dans le même bloc (un J).
  finir(id: string, vides: boolean, avec: (s: SeanceQcm, reponses: Reponse[], ms: number) => Op[] = () => []): Promise<boolean> {
    return this.agir(id, (s) => {
      const t = this.d.horloge(), oter = new Set(vides ? [] : sansCase(s));
      const r = restantes(s).filter((q) => !oter.has(q)).flatMap((q) => { const x = this.d.question(q); return x ? [enReponse(s, x, t)] : []; });
      const siennes = [...s.vues.flatMap((q) => this.reponse(s.id, q) ?? []), ...r], faites = new Set(siennes.map((y) => y.question));
      const n: SeanceQcm = { ...s, qs: s.qs.filter((q) => faites.has(q)), i: 0, cas: {}, vues: [], fin: t };
      return { s: n, r, ops: avec(n, siennes, s.ms + this.temps()) };
    });
  }
  // « Pas encore vu » (pendant un J) : la question sort sans compter, et attend la suite du cours.
  pasEncoreVu = (id: string, q: string, lignes: string[]): Promise<boolean> => this.agir(id, (s) => {
    if (!s.qs.includes(q) || s.vues.includes(q)) return null;
    const { [q]: _, ...cas } = s.cas, qs = s.qs.filter((x) => x !== q);
    return { s: { ...s, qs, cas, i: Math.max(0, Math.min(s.i, qs.length - 1)), pv: [...(s.pv ?? []), q] }, v: { id: `pasvue:${q}`, k: 'v', question: q, d: this.d.horloge(), l: lignes } };
  });
  // Type d'erreur d'une proposition ratée ; `null` : plus rien. Aussi bien pendant la séance qu'après.
  typer(id: string, lettre: string, e: TypeErreur | null): Promise<boolean> {
    return this.seul(async () => {
      const r = this.reponses.get(id);
      if (!r || (r.e?.[lettre] ?? null) === e) return false;
      const { [lettre]: _, ...reste } = r.e ?? {}, types = { ...reste, ...(e ? { [lettre]: e } : {}) };
      const { e: _e, ...sans } = r, n: Reponse = { ...sans, ...(Object.keys(types).length ? { e: types } : {}) };
      await this.d.ecrire([{ store: 'reponses', id, attendu: r as unknown as Record<string, unknown> }, put(n)]);
      this.reponses.set(id, n);
      this.change();
      return true;
    });
  }
}
