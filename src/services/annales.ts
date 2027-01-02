// Lecture des annales SupMédical (étape 6) : quels fichiers, dans quel ordre, et l'écriture des questions. Seul fichier qui écrit le magasin « questions ».
// Un chapitre (sujet et corrigé) est lu en entier puis écrit en un bloc : app fermée avant, rien n'est à moitié fait ; app fermée après, il n'est plus relu.
// Les pages scannées sont gardées une par une dès la réponse de Gemini : elles ne sont jamais redemandées.
import { anneeMin, assembler, cleExamen, estCalcul, lireCorrige, lireCouvertureAnnale, lireSujet, memeSousPartie, preparer, typeCorrige, type CorrectionSeule, type CouvertureAnnale, type PageAnnale, type PageLue } from '../domain/annales';
import { aRanger, choixGemini, LOT, type ChapitreConnu } from '../domain/chapitreQuestion';
import type { FichierSuivi } from '../domain/chapitres';
import { EDITIONS, type IdMatiere } from '../domain/matieres';
import {
  aJour, avecAjouts, chapitreDuGroupe, estChapitreAnnales, estPages, estQuestion, fusionner, grouper, idChapitreAnnales, idPages, memeChapitre, memeSerie, ordonner, paireDuGroupe, ranger, titreDuNom, versionCorrige,
  type ChapitreAnnales, type FichierAnnales, type FichierLu, type Groupe, type PaireLue, type PagesScannees, type Question, type Voulus,
} from '../domain/questions';
import { aChercher, LOT_REPONSES, pagesAEnvoyer } from '../domain/reponseCorrige';
import { appliquerEcarts, attendAssociation, correctionDe, corrigerQuestion, reprendreEcarts, type EcartGarde } from '../domain/numerosAnnales';
import { luParQcm, RAISON_SERIES } from '../domain/rangement';
import { pourCorrige, pourSujet, prochaineAEnvoyer, prochaineDeSerie, type PageGemini } from '../domain/scanAnnales';
import { bandeauSerie, desaccord, idSerie, lireCouvertureSerie, nomSerie, serieDuNom, type CouvertureSerie, type Serie } from '../domain/series';
import { memeTitre, ressemblance } from '../domain/versions';
import type { Op } from './base';
import { ReponsePartielle } from './petitPuisGros';
import type { EcrirePlaces, LotPlace, Placeur } from './placeur';

// À augmenter quand la lecture s'améliore : chaque chapitre est alors relu une fois (sans nouvel appel à Gemini).
export const REGLES_ANNALES = 8; // 2 : explication partagée par les items groupés, détail complet avant la grille ; 3 : titres en haut de page du corrigé, items groupés « A, C. Faux » ; 4 : questions « inexactes », pages de consignes, en-têtes ; 5 : page scannée au milieu d'un sujet, pied de la première page ; 6 : « Q3. », « Q3 », « A- », années mélangées ; 7 : « soit la réponse C », « C. Rep : … », tableau mal numéroté, numéros pris à tort par un autre chapitre ; 8 : « (1,3,5) » et « - » dans le tableau, LAS écartés, numéros différents entre sujet et corrigé, nom de la partie
const ESSAI_MS = 60 * 60_000; // chapitre en échec, ou pages scannées en attente : réessayé au bout d'une heure, ou dès que je l'ouvre

export interface PdfAnnales { nb: number; page: (n: number) => Promise<PageAnnale>; jpeg: (n: number) => Promise<Uint8Array>; fermer: () => Promise<void> }
export interface DepsAnnales {
  lire: () => Promise<Record<string, unknown>[]>;
  ecrire: (ops: Op[]) => Promise<void>;
  fichiers: () => FichierSuivi[];
  ouvrir: (f: FichierSuivi) => Promise<PdfAnnales>;
  // demande : un chapitre que j'ai ouvert ; fort : page que je renvoie moi-même, pour un modèle plus puissant, et avec qui elle a été lue (`habituel` : il n'y avait plus que lui).
  gemini: (jpeg: Uint8Array, contexte: string, demande: boolean, serie: boolean, fort?: (modele: string, habituel: boolean) => void) => Promise<PageGemini>;
  chapitres: (m: IdMatiere) => ChapitreConnu[]; // ceux de mes fiches, pour ranger les questions des Séances, des colles et des EBC
  ranger: (m: IdMatiere, connus: readonly ChapitreConnu[], questions: readonly Question[], demande: boolean) => Promise<(number | null)[]>;
  // Ce que le corrigé dit de ces questions, page par page (domain/reponseCorrige.ts) ; null : Gemini ne sait pas.
  repondre: (pages: readonly Uint8Array[], questions: readonly Question[], demande: boolean) => Promise<(string | null)[]>;
  // Numéros différents : quelle correction va avec quelle question, d'après leurs textes (domain/numerosAnnales.ts) ; null : Gemini ne sait pas.
  associer: (questions: readonly Question[], corrections: readonly CorrectionSeule[], demande: boolean) => Promise<(number | null)[]>;
  repondue: (question: string) => boolean; // j'ai déjà répondu à cette question
  inutile: (e: unknown) => boolean; // Gemini a répondu, mais de façon inutilisable : inutile de redemander
  voulus: () => Omit<Voulus, 'ouverts'>;
  auto: () => boolean; // faux en version de test : seulement les chapitres que j'ouvre
  relire: () => boolean; // un chapitre déjà lu avec d'anciennes règles peut être relu tout seul, même en version de test
  peutLire: () => boolean;
  limite: number | null; // « Tout lire maintenant » : combien de séries au plus, en version de test
  obstacle: () => Obstacle | null; // ce qui empêche de lire pour l'instant ; la lecture repart toute seule après
  attend: (e: unknown) => boolean; // Gemini ne peut pas répondre pour l'instant (quota, surcharge) : rien de cassé, c'est repris plus tard
  arret: (e: unknown) => boolean; // réseau ou session : inutile d'essayer les autres fichiers
  pause: () => Promise<void>; // entre deux chapitres lus sans que je le demande
  horloge: () => number;
  journal: (source: string, e: unknown) => void;
  notifier: () => void;
}
export type Obstacle = 'session' | 'hors-ligne' | 'flashcards' | 'sauvegarde';
// « Tout lire maintenant ». En mémoire : rien de nouveau dans les données ; ce qui est lu est enregistré série par série, jamais relu.
export interface ToutLire { etat: 'lecture' | 'pause' | 'limite' | 'arrete' | 'fini'; lues: number; obstacle: Obstacle | null; gemini: string | null; coupure: boolean }
interface FichierOuvert { f: FichierSuivi; pages: PageLue[]; brutes: PageAnnale[]; couverture: CouvertureAnnale; lues: Record<number, PageGemini>; attente: number; erreur: unknown }
interface ModeSerie { s: Serie; ed: string | null; role: 'sujet' | 'corrige'; max: number } // max : dernier numéro de l'autre document
export class Cede extends Error {} // un chapitre que je viens d'ouvrir passe devant
const version = (f: FichierSuivi): string => f.md5 ?? f.modifie;
const brut = (x: unknown): Record<string, unknown> => JSON.parse(JSON.stringify(x)) as Record<string, unknown>;

export class Annales {
  charge = false;
  enCours: { cle: string; nom: string; page: number; total: number } | null = null;
  erreurs = new Map<string, { message: string; quand: number; attend?: true }>(); // attend : seulement Gemini qui ne répond pas pour l'instant
  version = 0; // change avec les questions et les documents : ce qui en est calculé (services/choixQcm.ts) se refait
  private questions = new Map<string, Question>();
  private lesChapitres: ChapitreAnnales[] = [];
  private scans = new Map<string, PagesScannees>();
  private ouverts: string[] = [];
  private boucle: Promise<void> | null = null;
  private tour = 0; // augmente quand les données sont remplacées (restauration) : une lecture commencée avant n'écrit plus rien
  constructor(private d: DepsAnnales) {}

  async recharger(): Promise<void> {
    this.tour++;
    this.charge = false;
    const l: unknown[] = await this.d.lire();
    this.questions = new Map(l.filter(estQuestion).map(typeCorrige).map((q) => [q.id, q]));
    this.lesChapitres = l.filter(estChapitreAnnales);
    this.scans = new Map(l.filter(estPages).map((x) => [x.id, x]));
    this.charge = true;
    this.version++;
    this.d.notifier();
  }
  toutes = (): Question[] => [...this.questions.values()];
  question = (id: string): Question | undefined => this.questions.get(id);
  chapitres = (): ChapitreAnnales[] => this.lesChapitres;
  fichiers(): FichierAnnales[] {
    return this.d.fichiers().filter((f) => f.disparu === null && f.statut === 'autre' && luParQcm(f.raison) && f.matiere)
      .map((f) => ({ id: f.id, nom: f.nom, m: f.matiere!, annee: f.annee, version: version(f), ...(f.raison === RAISON_SERIES ? { serie: true as const } : {}), dossier: `${f.racine}|${f.chemin.replace(/(^|\/\s*)(?:sujets?|corrig[ée]s?|corrections?)\s*$/i, '$1')}` }));
  }
  private memo: { f: FichierSuivi[]; c: ChapitreAnnales[]; l: Groupe[] } | null = null;
  groupes(): Groupe[] { // refaits seulement quand la liste du Drive ou les chapitres lus ont changé : demandés à chaque changement du site
    const f = this.d.fichiers(), c = this.lesChapitres;
    if (this.memo?.f !== f || this.memo.c !== c) this.memo = { f, c, l: this.grouper() };
    return this.memo.l;
  }
  private grouper(): Groupe[] {
    const liens = new Map(this.lesChapitres.flatMap((c) => [c, ...(c.avant ?? [])]).flatMap((x) => (x.corrige ? [[x.sujet.f, x.corrige.f] as const] : [])));
    return grouper(this.fichiers(), liens);
  }
  // Une question refusée parce qu'un autre chapitre avait pris son numéro à tort : sa place est libre depuis, ce chapitre est relu.
  private libere = (g: Groupe): boolean => !!this.chapitreDe(g)?.bloque?.some((id) => this.questions.get(id)?.hors);
  aJour = (g: Groupe): boolean => aJour(g, this.lesChapitres, REGLES_ANNALES) && !this.aChercher(g) && !this.libere(g);
  // QE sans corrigé d'après les noms, alors que des corrigés de QE restent seuls dans la matière : leurs premières pages sont comparées, une fois.
  private cherches = new Set<string>();
  private orphelins = (g: Groupe): Groupe[] => (g.s?.t === 'qe' && g.sujet && !g.corrige ? this.groupes().filter((x) => x.s?.t === 'qe' && !x.sujet && x.m === g.m && x.annee === g.annee) : []);
  private cleCherche = (g: Groupe, l: Groupe[]): string => [g.sujet!, ...l.map((x) => x.corrige!)].map((f) => `${f.id}:${f.version}`).join('|');
  private aChercher = (g: Groupe): boolean => { const l = this.orphelins(g); return l.length > 0 && !this.chapitreDe(g) && !this.cherches.has(this.cleCherche(g, l)); };
  chapitreDe = (g: Groupe): ChapitreAnnales | undefined => chapitreDuGroupe(g, this.lesChapitres);
  ancienneLecture = (g: Groupe): boolean => { const e = paireDuGroupe(g, this.lesChapitres); return !!e && (e.regles !== REGLES_ANNALES || this.libere(g)); };
  // ---- « Tout lire maintenant » : la même lecture, pour toutes les matières, sans ouvrir chaque série
  private tout: { faits: Set<string>; lues: number; fini: boolean; coupure: boolean } | null = null;
  private arrete = false; // arrêté par moi : plus rien ne se lit tout seul, sauf ce que j'ouvre, jusqu'à ce bouton ou à la prochaine ouverture de l'app
  private rates = new Set<string>(); // déjà essayées sans succès : après les autres, sinon les deux mêmes reviendraient à chaque toucher en version de test
  toutLire(): void {
    this.rates = new Set(this.restantes().filter((g) => this.erreurs.has(g.cle)).map((g) => g.cle));
    if (!this.tout || this.tout.fini || this.plein(this.tout)) this.tout = { faits: new Set(), lues: 0, fini: false, coupure: false };
    this.tout.coupure = this.arrete = false;
    for (const g of this.groupes()) if (!this.aJour(g)) this.erreurs.delete(g.cle); // je le demande : un échec d'avant est retenté
    this.d.notifier();
    void this.travailler();
  }
  arreterTout(): void { this.tout = null; this.arrete = true; this.d.notifier(); }
  etatTout(): ToutLire | null {
    const t = this.tout;
    if (!t) return this.arrete ? { etat: 'arrete', lues: 0, obstacle: null, gemini: null, coupure: false } : null;
    const obstacle = this.d.obstacle(), x = { lues: t.lues, obstacle, coupure: t.coupure, gemini: this.restantes().map((g) => this.erreurs.get(g.cle)).find((e) => e?.attend)?.message ?? null };
    return { ...x, etat: t.fini ? (this.plein(t) && this.restantes().some((g) => !t.faits.has(g.cle)) ? 'limite' : 'fini') : this.boucle && !this.placement?.enCours && !obstacle ? 'lecture' : 'pause' };
  }
  get limite(): number | null { return this.d.limite; }
  restantes = (): Groupe[] => this.groupes().filter((g) => !this.aJour(g));
  ratees = (): number => this.restantes().filter((g) => { const e = this.erreurs.get(g.cle); return !!e && !e.attend; }).length;
  private plein = (t: { faits: Set<string> }): boolean => this.d.limite !== null && t.faits.size >= this.d.limite;
  private parTout = (g: Groupe): boolean => !!this.tout && !this.tout.fini && !this.d.obstacle() && (this.tout.faits.has(g.cle) || !this.plein(this.tout));
  private auto = (): boolean => !this.arrete && this.d.auto();
  // Ce qui reste à lire, dans l'ordre.
  aLire(): Groupe[] {
    const t = this.d.horloge(), auto = this.auto(), relire = auto || (!this.arrete && this.d.relire());
    if (!relire && !this.ouverts.length && !this.tout) return [];
    const l = this.groupes().filter((g) => !this.aJour(g) && !((this.erreurs.get(g.cle)?.quand ?? 0) > t) && (auto || this.ouverts.includes(g.cle) || this.parTout(g) || (relire && this.ancienneLecture(g))));
    const apres = (g: Groupe): number => Number(this.rates.has(g.cle) && !this.ouverts.includes(g.cle));
    return l.length ? ordonner(l, { ...this.d.voulus(), ouverts: this.ouverts }, (g) => this.chapitreDe(g)?.titre).sort((a, b) => apres(a) - apres(b)) : [];
  }
  // ---- le chapitre de chaque question d'une Séance, d'une colle ou d'un EBC (domain/chapitreQuestion.ts)
  private aRangerDe = (c: ChapitreAnnales | undefined): Question[] => { if (!c?.s) return []; const connus = this.d.chapitres(c.m); return [...this.questions.values()].filter((q) => q.ch === c.id && aRanger(q, connus)).sort((a, b) => a.n - b.n); };
  private ratesRanger = new Map<string, number>(); // échecs de suite : attente doublée à chaque fois (1 h, 2 h… 32 h), jamais un appel par heure sans fin
  enRangement: string | null = null; // la série dont des questions sont en train d'être rangées
  // Le prochain envoi : les séries que j'ai ouvertes, puis, en version stable, toutes les autres ; plusieurs séries d'une matière dans le même appel.
  private lotARanger(): { m: IdMatiere; questions: Question[]; demande: boolean } | null {
    const t = this.d.horloge(), rang = (c: ChapitreAnnales): number => this.ouverts.indexOf(c.sujet.f);
    const l = this.lesChapitres.filter((c) => c.s && c.s.t !== 'qe' && (rang(c) >= 0 || this.auto() || (!!this.tout?.faits.has(c.sujet.f) && !this.d.obstacle())) && !((this.erreurs.get(`ranger:${c.id}`)?.quand ?? 0) > t))
      .sort((a, b) => Number(rang(a) < 0) - Number(rang(b) < 0) || rang(a) - rang(b)).map((c) => ({ c, q: this.aRangerDe(c) })).filter((x) => x.q.length);
    if (!l.length) return null;
    const m = l[0]!.c.m;
    return { m, questions: l.filter((x) => x.c.m === m).flatMap((x) => x.q).slice(0, LOT), demande: rang(l[0]!.c) >= 0 };
  }
  private async ranger(lot: { m: IdMatiere; questions: Question[]; demande: boolean }): Promise<void> {
    const tour = this.tour, connus = this.d.chapitres(lot.m);
    this.enRangement = lot.questions[0]!.ch;
    this.d.notifier();
    try {
      const r = await this.d.ranger(lot.m, connus, lot.questions, lot.demande);
      await this.changerQuestions(lot.questions.map((q) => q.id), tour, (q) => (aRanger(q, connus) ? { ...q, chap: choixGemini(r[lot.questions.findIndex((x) => x.id === q.id)] ?? null, connus) } : q)); // mon choix, fait entre-temps, l'emporte
      for (const q of lot.questions) { this.erreurs.delete(`ranger:${q.ch}`); this.ratesRanger.delete(q.ch); }
    } catch (e) {
      if (!(e instanceof Cede)) for (const ch of new Set(lot.questions.map((q) => q.ch))) { const n = this.ratesRanger.get(ch) ?? 0; this.ratesRanger.set(ch, n + 1); this.erreurs.set(`ranger:${ch}`, { message: e instanceof Error && e.message ? e.message : 'Gemini n\'a pas répondu.', quand: this.d.horloge() + ESSAI_MS * 2 ** Math.min(n, 5) }); }
      throw e;
    } finally {
      this.enRangement = null;
    }
  }
  // ---- les réponses que la lecture n'a pas trouvées : cherchées une seule fois par Gemini dans le corrigé (domain/reponseCorrige.ts)
  private sansReponse = (c: ChapitreAnnales | undefined): Question[] => (c?.corrige && !c.attente ? [...this.questions.values()].filter((q) => q.ch === c.id && aChercher(q, c.corrige) && !attendAssociation(c, q)).sort((a, b) => b.a - a.a || a.n - b.n) : []);
  private ratesReponses = new Map<string, number>();
  enRecherche: string | null = null; // le document dont des réponses sont en train d'être cherchées
  // Un document à la fois : celui que j'ai ouvert, puis, en version stable, les autres. Jamais une autre version du corrigé que celle qui a été lue.
  private lotReponses(): { c: ChapitreAnnales; f: FichierSuivi; questions: Question[]; demande: boolean } | null {
    const t = this.d.horloge(), rang = (c: ChapitreAnnales): number => this.ouverts.indexOf(c.sujet.f);
    for (const c of this.lesChapitres.filter((x) => (rang(x) >= 0 || this.auto() || (!!this.tout?.faits.has(x.sujet.f) && !this.d.obstacle())) && !((this.erreurs.get(`reponse:${x.id}`)?.quand ?? 0) > t)).sort((a, b) => Number(rang(a) < 0) - Number(rang(b) < 0) || rang(a) - rang(b))) {
      const questions = this.sansReponse(c).slice(0, LOT_REPONSES), f = questions.length ? this.d.fichiers().find((x) => x.id === c.corrige!.f && x.disparu === null && version(x) === c.corrige!.v) : undefined;
      if (f) return { c, f, questions, demande: rang(c) >= 0 };
    }
    return null;
  }
  private async chercherReponses(lot: NonNullable<ReturnType<Annales['lotReponses']>>): Promise<void> {
    const tour = this.tour, cle = `reponse:${lot.c.id}`, v = versionCorrige(lot.c.corrige!);
    this.enRecherche = lot.c.id;
    this.d.notifier();
    try {
      const pdf = await this.d.ouvrir(lot.f), pages: Uint8Array[] = [];
      try { for (const n of pagesAEnvoyer(pdf.nb, lot.questions)) pages.push(await pdf.jpeg(n)); } finally { await pdf.fermer().catch(() => undefined); }
      if (tour !== this.tour || (this.arrete && !lot.demande)) throw new Cede();
      let suite: unknown = null;
      const r: (string | null | undefined)[] = await this.d.repondre(pages, lot.questions, lot.demande).catch((e: unknown) => { if (this.d.inutile(e)) return lot.questions.map(() => null); if (e instanceof ReponsePartielle) { suite = e.suite; return e.resultats as (string | undefined)[]; } throw e; });
      await this.changerQuestions(lot.questions.map((q) => q.id), tour, (q) => { const rep = r[lot.questions.findIndex((x) => x.id === q.id)]; return q.rg?.v === v || rep === undefined ? q : avecAjouts(q, { moi: q.moi, rg: { v, rep } }); });
      if (suite) throw suite; // le petit modèle n'a pas su, le meilleur n'est pas disponible : le reste plus tard
      this.erreurs.delete(cle); this.ratesReponses.delete(cle);
    } catch (e) {
      if (!(e instanceof Cede)) { const n = this.ratesReponses.get(cle) ?? 0; this.ratesReponses.set(cle, n + 1); this.erreurs.set(cle, { message: e instanceof Error && e.message ? e.message : 'Gemini n\'a pas répondu.', quand: this.d.arret(e) ? 0 : this.d.horloge() + ESSAI_MS * 2 ** Math.min(n, 5) }); }
      throw e;
    } finally {
      this.enRecherche = null;
    }
  }
  // ---- numéros différents entre le sujet et le corrigé : Gemini propose, j'accepte ou non (domain/numerosAnnales.ts)
  private questionsEcart = (c: ChapitreAnnales, e: EcartGarde): (Question | undefined)[] => e.questions.map((n) => [...this.questions.values()].find((q) => q.ch === c.id && !q.hors && q.n === n && cleExamen({ annee: q.a, variante: q.v }) === e.k));
  private lotEcart(): { c: ChapitreAnnales; e: EcartGarde; questions: Question[]; demande: boolean } | null {
    const t = this.d.horloge();
    for (const c of this.lesChapitres) {
      const demande = this.ouverts.includes(c.sujet.f);
      if (c.attente || !(demande || this.auto() || (!!this.tout?.faits.has(c.sujet.f) && !this.d.obstacle())) || (this.erreurs.get(`numeros:${c.id}`)?.quand ?? 0) > t) continue;
      for (const e of c.ecarts ?? []) { const l = e.prop ? [] : this.questionsEcart(c, e); if (l.length && l.every((q) => q)) return { c, e, questions: l as Question[], demande }; }
    }
    return null;
  }
  private async associer(lot: NonNullable<ReturnType<Annales['lotEcart']>>): Promise<void> {
    const tour = this.tour, cle = `numeros:${lot.c.id}`;
    this.enRecherche = lot.c.id;
    this.d.notifier();
    try {
      const prop = await this.d.associer(lot.questions, lot.e.corrections, lot.demande).catch((e: unknown) => { if (this.d.inutile(e)) return lot.questions.map(() => null); throw e; });
      await this.changerEcart(lot.c.id, lot.e, tour, (e) => (e.prop ? e : { ...e, prop }));
      this.erreurs.delete(cle); this.ratesReponses.delete(cle);
    } catch (e) {
      if (!(e instanceof Cede)) { const n = this.ratesReponses.get(cle) ?? 0; this.ratesReponses.set(cle, n + 1); this.erreurs.set(cle, { message: e instanceof Error && e.message ? e.message : 'Gemini n\'a pas répondu.', quand: this.d.arret(e) ? 0 : this.d.horloge() + ESSAI_MS * 2 ** Math.min(n, 5) }); }
      throw e;
    } finally {
      this.enRecherche = null;
    }
  }
  // Le document tel qu'il est au moment d'écrire ; relu entre-temps avec d'autres numéros : rien n'est écrit.
  private changerEcart(id: string, e: EcartGarde, tour: number, changer: (e: EcartGarde) => EcartGarde, questions: (c: ChapitreAnnales, e: EcartGarde) => Question[] = () => []): Promise<void> {
    const p = this.boucleCourante().then(async () => {
      if (tour !== this.tour) throw new Cede();
      const c = this.lesChapitres.find((x) => x.id === id), a = c?.ecarts?.find((x) => x.k === e.k && JSON.stringify([x.questions, x.corrections]) === JSON.stringify([e.questions, e.corrections]));
      if (!c || !a) return;
      const n = changer(a), nc = { ...c, ecarts: c.ecarts!.map((x) => (x === a ? n : x)) }, l = questions(c, n);
      await this.d.ecrire([...l, nc].map((x): Op => ({ store: 'questions', put: brut(x) })));
      for (const q of l) this.questions.set(q.id, q);
      this.lesChapitres = this.lesChapitres.map((x) => (x.id === id ? nc : x));
      this.version++;
      this.d.notifier();
    });
    this.ecriture = p;
    return p;
  }
  // Ma réponse à la proposition : oui, les corrections vont à leurs questions, dans la même écriture ; non (ou retour en arrière), ces questions restent sans réponse du corrigé.
  accorder = (id: string, e: EcartGarde, accord: 'oui' | 'non'): Promise<void> => this.changerEcart(id, e, this.tour, (x) => ({ ...x, accord }),
    (c, x) => this.questionsEcart(c, x).flatMap((q) => { const k = q && correctionDe(x, q.n); return q && k ? [corrigerQuestion(q, accord === 'oui' ? k : null)] : []; }));
  // Ma réponse à moi : elle l'emporte sur le corrigé, le tableau et Gemini, et aucune relecture ne la change. `null` : je reprends celle du corrigé.
  repondreMoi = (id: string, rep: string | null): Promise<void> => this.changerQuestions([id], this.tour, (q) => avecAjouts(q, { rg: q.rg, ...(rep ? { moi: { rep: ranger(rep), d: this.d.horloge() } } : {}) }));
  // Mon choix pour une question ; `null` : sans chapitre. Jamais refait par Gemini.
  rangerMoi = (id: string, n: number | null): Promise<void> => this.changerQuestions([id], this.tour, (q) => { const { pl, ...x } = q; return { ...x, ...(pl && q.chap?.n === n ? { pl } : {}), chap: { n, par: 'moi' } }; }); // un autre chapitre : sa page n'a plus de sens
  // La place d'une question dans ma fiche (étape 7) : dite par moi, ou par Gemini (services/placeur.ts). Une restauration entre-temps : rien n'est écrit.
  placer = (id: string, changer: (q: Question) => Question): Promise<void> => this.changerQuestions([id], this.tour, changer);
  placement: Pick<Placeur, 'suivant' | 'traiter' | 'enCours'> | null = null;
  private async placerLot(l: LotPlace): Promise<boolean> { const tour = this.tour, ecrire: EcrirePlaces = (ids, f) => this.changerQuestions(ids, tour, f); return this.placement!.traiter(l, ecrire); }
  // À partir de la question telle qu'elle est au moment d'écrire, jamais d'une copie d'avant l'appel à Gemini.
  private changerQuestions(ids: readonly string[], tour: number, changer: (q: Question) => Question): Promise<void> {
    const p = this.boucleCourante().then(async () => {
      if (tour !== this.tour) throw new Cede();
      const l = ids.flatMap((id) => { const q = this.questions.get(id), n = q && changer(q); return n && n !== q ? [n] : []; });
      if (!l.length) return;
      await this.d.ecrire(l.map((x): Op => ({ store: 'questions', put: brut(x) })));
      for (const q of l) this.questions.set(q.id, q); this.version++;
      this.d.notifier();
    });
    this.ecriture = p;
    return p;
  }
  // Je viens d'ouvrir ce chapitre : il passe devant, et un échec d'avant est retenté.
  ouvrir(g: Groupe): void {
    const c = this.chapitreDe(g), chapitrer = this.aRangerDe(c).length > 0, chercher = this.sansReponse(c).length > 0, associer = !!c?.ecarts?.some((e) => !e.prop);
    if (chapitrer) this.erreurs.delete(`ranger:${c!.id}`);
    if (chercher) this.erreurs.delete(`reponse:${c!.id}`);
    if (associer) this.erreurs.delete(`numeros:${c!.id}`);
    if (this.aJour(g) && !chapitrer && !chercher && !associer) return;
    this.ouverts = [g.cle, ...this.ouverts.filter((x) => x !== g.cle)];
    if (this.enCours?.cle !== g.cle) this.erreurs.delete(g.cle);
    void this.travailler();
  }
  // Mon choix : le chapitre de mes fiches qui va avec ces annales (`null` : aucun).
  async lier(id: string, numero: number | null): Promise<void> {
    await this.boucleCourante();
    const c = this.lesChapitres.find((x) => x.id === id);
    if (c) await this.enregistrer([{ ...c, lien: numero }], [], this.tour);
  }
  // Pages scannées que Gemini n'a pas réussi à lire : combien, et un nouvel essai, seulement quand je le demande.
  private pagesDe = (c: ChapitreAnnales): PagesScannees[] => [c.sujet, c.corrige].flatMap((f) => { const x = f && this.scans.get(idPages(f.f)); return x && x.v === f.v ? [x] : []; });
  illisibles = (c: ChapitreAnnales): number => this.pagesDe(c).reduce((n, x) => n + Object.values(x.pages as Record<number, PageGemini>).filter((p) => p.illisible).length, 0);
  // Pages renvoyées par ce bouton (fichier, pages) : elles seules ont droit au modèle le plus puissant. En mémoire : app fermée avant leur tour, c'est le modèle habituel.
  private renvoyees = new Map<string, Set<number>>();
  relues = new Map<string, { modele: string; habituel: boolean }>(); // par sujet : le modèle qui les a relues, dit à l'écran
  async reessayerPages(id: string): Promise<void> {
    await this.boucleCourante();
    const c = this.lesChapitres.find((x) => x.id === id), n = c ? this.illisibles(c) : 0;
    if (!c || !n) return;
    this.relues.delete(c.sujet.f);
    for (const x of this.pagesDe(c)) this.renvoyees.set(x.id.replace(/^fichier:/, ''), new Set(Object.entries(x.pages as Record<number, PageGemini>).filter(([, p]) => p.illisible).map(([k]) => Number(k))));
    const lignes = this.pagesDe(c).map((x): PagesScannees => ({ ...x, pages: Object.fromEntries(Object.entries(x.pages as Record<number, PageGemini>).filter(([, p]) => !p.illisible)) }));
    await this.d.ecrire(lignes.map((x): Op => ({ store: 'questions', put: brut(x) })));
    for (const x of lignes) this.scans.set(x.id, x);
    await this.enregistrer([{ ...c, attente: n }], [], this.tour);
    for (const g of this.groupes()) if (g.sujet?.id === c.sujet.f) this.ouvrir(g);
  }
  private ecriture: Promise<unknown> = Promise.resolve();
  private boucleCourante = (): Promise<unknown> => this.ecriture.catch(() => undefined); // l'écriture en cours, jamais toute la lecture

  travailler(): Promise<void> {
    this.boucle ??= this.tourner().catch((e) => this.d.journal('annales', e)).finally(() => { this.boucle = null; this.enCours = null; this.d.notifier(); });
    return this.boucle;
  }
  private async tourner(): Promise<void> {
    if (this.tout && this.d.peutLire()) this.tout.coupure = false; // un nouvel essai commence
    for (;;) {
      if (!this.charge || !this.d.peutLire()) return;
      const g = this.aLire()[0], lot = this.lotARanger();
      if (lot && (!g || (lot.demande && !this.ouverts.includes(g.cle)))) {
        try { await this.ranger(lot); } catch (e) { if (!(e instanceof Cede)) { this.d.notifier(); if (this.d.arret(e)) return; } }
        continue;
      }
      const reponses = this.lotReponses();
      if (reponses && (!g || (reponses.demande && !this.ouverts.includes(g.cle)))) {
        try { await this.chercherReponses(reponses); } catch (e) { if (!(e instanceof Cede)) { this.d.notifier(); if (this.d.arret(e)) return; } }
        continue;
      }
      const ecart = this.lotEcart();
      if (ecart && (!g || (ecart.demande && !this.ouverts.includes(g.cle)))) {
        try { await this.associer(ecart); } catch (e) { if (!(e instanceof Cede)) { this.d.notifier(); if (this.d.arret(e)) return; } }
        continue;
      }
      if (!g) { // plus rien à lire : fini, sauf ce que Gemini ne peut pas lire pour l'instant
        if (this.tout && !this.d.obstacle() && !this.restantes().some((x) => this.erreurs.get(x.cle)?.attend && this.tout!.faits.has(x.cle))) this.tout.fini = true;
        const p = this.placement?.suivant(); // plus de PDF à lire : les questions à placer dans le cours
        if (!p || (await this.placerLot(p))) return;
        continue;
      }
      const demande = this.ouverts.includes(g.cle), compte = !demande && !(this.d.limite !== null && this.ancienneLecture(g)); // version de test : une ancienne lecture est refaite de toute façon, elle ne compte pas
      const noter = (): void => { if (this.tout && !this.tout.fini && compte) { this.tout.faits.add(g.cle); if (this.aJour(g)) this.tout.lues++; } };
      try {
        await (g.s ? this.lireSerie(g, g.s, demande) : this.lireGroupe(g, demande));
        noter();
      } catch (e) {
        if (e instanceof Cede) continue;
        this.erreurs.set(g.cle, { message: e instanceof Error && e.message ? e.message : 'Lecture impossible.', quand: this.d.horloge() + ESSAI_MS, ...(this.d.attend(e) ? { attend: true as const } : {}) });
        this.d.notifier();
        if (this.d.arret(e)) { if (!demande) this.erreurs.delete(g.cle); if (this.tout) this.tout.coupure = true; return; }
        noter();
        this.d.journal('lecture d\'annales', e);
      }
      if (!this.ouverts.includes(this.aLire()[0]?.cle ?? '') && (!this.tout || this.tout.fini)) await this.d.pause(); // « Tout lire maintenant » : d'affilée
    }
  }

  private async ouvrirFichier(id: string, g: Groupe, demande: boolean, min: number, serie: ModeSerie | null = null): Promise<FichierOuvert> {
    const f = this.d.fichiers().find((x) => x.id === id);
    if (!f) throw new Error('Ce fichier n\'est plus dans la liste.');
    const pdf = await this.d.ouvrir(f);
    try {
      const brutes: PageAnnale[] = [];
      for (let n = 1; n <= pdf.nb; n++) {
        this.enCours = { cle: g.cle, nom: g.nom, page: n, total: pdf.nb };
        if (this.arrete && !demande) throw new Cede(); // « Arrêter » : tout de suite ; les pages déjà lues par Gemini sont gardées
        brutes.push(await pdf.page(n));
      }
      const pages = preparer(brutes);
      const lues = this.pagesLues(f);
      let erreur: unknown = null;
      const tour = this.tour;
      const fixe = serie && bandeauSerie(serie.s, serie.ed);
      const tapees = !fixe || !pages.some((x) => x.type === 'scan') ? [] : (serie!.role === 'sujet' ? lireSujet(pages, { calcul: false, fixe }).questions : lireCorrige(pages, null, new Map(), 0, fixe).details).map((q) => ({ p: q.zones[0]?.p ?? 1, n: q.n }));
      const prochaine = (ratees?: ReadonlySet<number>): number | null => (serie ? prochaineDeSerie(pages, lues, tapees, ratees, serie.max) : prochaineAEnvoyer(pages, lues, min, ratees));
      for (;;) {
        const n = prochaine();
        if (n === null) break;
        if (this.arrete && !demande) throw new Cede();
        if (this.aLire()[0] && this.aLire()[0]!.cle !== g.cle && this.ouverts[0] !== g.cle) throw new Cede();
        this.enCours = { cle: g.cle, nom: g.nom, page: n, total: pdf.nb };
        this.d.notifier();
        try {
          const renvoyee = this.renvoyees.get(f.id)?.has(n), cleRelue = g.sujet?.id ?? g.cle;
          lues[n] = await this.d.gemini(await pdf.jpeg(n), `${serie ? 'série' : 'annales'}, page ${n}`, demande, !!serie, renvoyee ? (modele, habituel) => this.relues.set(cleRelue, { modele, habituel: habituel || !!this.relues.get(cleRelue)?.habituel }) : undefined);
          this.renvoyees.get(f.id)?.delete(n);
        } catch (e) {
          // Deux réponses inutilisables : la renvoyer chaque heure userait le quota pour rien. Elle est laissée, dite à l'écran, et la suite est lue.
          if (!['invalide', 'tronquee'].includes((e as { code?: string }).code ?? '')) { erreur = e; break; }
          lues[n] = { couverture: null, grille: [], questions: [], illisible: true };
        }
        if (tour !== this.tour) throw new Cede();
        const ligne: PagesScannees = { id: idPages(f.id), k: 'f', v: version(f), pages: brut(lues) };
        await this.d.ecrire([{ store: 'questions', put: brut(ligne) }]);
        this.scans.set(ligne.id, ligne);
      }
      const couverture = lireCouvertureAnnale(pages[0]!, brutes[0]!);
      const c = lues[1]?.couverture;
      if (c) Object.assign(couverture, { titre: c.titre, partie: c.partie, role: c.role, edition: c.edition ?? couverture.edition, sous: undefined, theme: undefined });
      let attente = 0; // combien de pages scannées restent à lire, au plus
      if (erreur) { const ratees = new Set<number>(); for (let n = prochaine(ratees); n !== null; n = prochaine(ratees)) { ratees.add(n); attente++; } }
      return { f, pages, brutes, couverture, lues, attente, erreur };
    } finally {
      await pdf.fermer().catch(() => undefined);
    }
  }
  private pagesLues(f: FichierSuivi): Record<number, PageGemini> {
    const x = this.scans.get(idPages(f.id));
    return x && x.v === version(f) ? { ...(x.pages as Record<number, PageGemini>) } : {};
  }
  // Un corrigé dont le nom ne ressemble pas à celui du sujet : reconnu par sa première page.
  private async chercherCorrige(g: Groupe, s: CouvertureAnnale, demande: boolean, min: number): Promise<FichierOuvert | null> {
    if (!s.titre) return null;
    for (const o of this.groupes().filter((x) => !x.s && !x.sujet && x.corrige && x.m === g.m && x.annee === g.annee)) {
      const c = await this.ouvrirFichier(o.corrige!.id, g, demande, min);
      if (c.couverture.titre && memeTitre(c.couverture.titre, s.titre) && c.couverture.partie === s.partie && memeSousPartie(c.couverture.sous, s.sous)) return c;
    }
    return null;
  }

  private async lireGroupe(g: Groupe, demande: boolean): Promise<void> {
    const tour = this.tour;
    const min = anneeMin(g.m), calcul = estCalcul(g.m);
    this.enCours = { cle: g.cle, nom: g.nom, page: 0, total: 0 };
    this.d.notifier();
    const s = await this.ouvrirFichier(g.sujet!.id, g, demande, min);
    if (s.erreur && !s.couverture.titre) throw s.erreur;
    if (s.couverture.role === 'corrige') throw new Error('La première page de ce fichier dit « corrigé » : il n\'est pas lu comme un sujet.');
    let c = g.corrige ? await this.ouvrirFichier(g.corrige.id, g, demande, min) : await this.chercherCorrige(g, s.couverture, demande, min);
    const avis: string[] = [];
    let refuse: FichierLu | undefined;
    const fl = (x: FichierOuvert): FichierLu => ({ f: x.f.id, v: version(x.f), sans: x.pages[0]!.cadre.recurrentes.map(({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 })) });
    const [ts, tc] = [s.couverture.titre, c?.couverture.titre];
    if (c && ((ts && tc && !memeTitre(ts, tc) && ressemblance(ts, tc) < 0.5) || (s.couverture.partie && c.couverture.partie && s.couverture.partie !== c.couverture.partie) || !memeSousPartie(s.couverture.sous, c.couverture.sous))) {
      avis.push(`le corrigé trouvé (« ${c.f.nom} ») porte un autre titre que le sujet : il n'est pas utilisé`);
      refuse = fl(c);
      c = null;
    }
    if (!c && !avis.length) avis.push('aucun corrigé trouvé pour ce sujet');
    const scans = <T>(x: FichierOuvert, conv: (p: PageGemini, g: PageLue, titre: string | null) => T): Map<number, T> => new Map(Object.entries(x.lues).map(([n, p]) => [Number(n), conv(p, x.pages[Number(n) - 1]!, x.lues[1]?.couverture?.titre ?? null)]));
    const sujet = lireSujet(s.pages, { calcul, min, scans: scans(s, pourSujet) });
    const lu = assembler(sujet, c && lireCorrige(c.pages, sujet.questions, scans(c, pourCorrige), min), min);
    avis.push(...lu.avis);
    for (const [x, nom] of [[s, 'sujet'], [c, 'corrigé']] as const) for (const [n, p] of Object.entries(x?.lues ?? {})) if (p.illisible) avis.push(`${nom}, page ${n} : Gemini n'a pas réussi à la lire`);
    if (!lu.questions.length) avis.push(sujet.questions.length ? `aucune question à partir de ${min} dans ce sujet` : 'aucune question trouvée dans ce fichier');
    const titre = s.couverture.titre ?? titreDuNom(s.f.nom), ed = s.couverture.edition ?? (g.annee ? EDITIONS[g.annee] : null);
    const entete = { m: g.m as IdMatiere, titre, partie: s.couverture.partie, ed, ...(s.couverture.sous ? { sous: s.couverture.sous } : {}), ...(s.couverture.theme ? { theme: s.couverture.theme } : {}) };
    const present = new Set(this.fichiers().map((f) => f.id));
    if (tour !== this.tour) throw new Cede(); // les données ont été remplacées pendant la lecture
    const deja = this.chapitreDe(g) ?? memeChapitre(this.lesChapitres, this.questions, entete, lu.questions, (f) => present.has(f));
    const paire: PaireLue = { sujet: fl(s), corrige: c && fl(c), ...(refuse ? { refuse } : {}) };
    const autres = deja ? [{ sujet: deja.sujet, corrige: deja.corrige, regles: deja.regles, ...(deja.refuse ? { refuse: deja.refuse } : {}), ...(deja.attente ? { attente: deja.attente } : {}) }, ...(deja.avant ?? [])].filter((x) => x.sujet.f !== paire.sujet.f) : [];
    // Ceux de ces fichiers dont une autre version avait été lue : les places relevées dedans ne valent plus.
    const lusAvant = deja ? [deja, ...(deja.avant ?? [])].flatMap((x) => [x.sujet, ...(x.corrige ? [x.corrige] : [])]) : [];
    const remplaces = [paire.sujet, ...(paire.corrige ? [paire.corrige] : [])].filter((f) => lusAvant.some((x) => x.f === f.f && x.v !== f.v)).map((f) => f.f);
    const enAttente = s.attente + (c?.attente ?? 0);
    const recente = !deja || deja.sujet.f === paire.sujet.f || (ed ?? '') >= (deja.ed ?? '');
    const libre = (id: string): string => (this.lesChapitres.some((x) => x.id === id) ? idChapitreAnnales(g.m, `${titre} ${s.couverture.sous ?? ''}`, s.couverture.partie) : id); // deux documents « Partie 1/6 »
    const chapitre: ChapitreAnnales = recente
      ? { id: deja?.id ?? libre(idChapitreAnnales(g.m, titre, s.couverture.partie)), k: 'c', ...entete, regles: REGLES_ANNALES, ...paire, avis, attente: enAttente, consignes: sujet.consignes, formulaire: sujet.formulaire,
        ...(deja && deja.lien !== undefined ? { lien: deja.lien } : {}), ...(autres.length ? { avant: autres } : {}) }
      : { ...deja, avant: [{ ...paire, regles: REGLES_ANNALES, ...(enAttente ? { attente: enAttente } : {}) }, ...(deja.avant ?? []).filter((x) => x.sujet.f !== paire.sujet.f)] };
    // Des pages scannées attendent encore Gemini : les numéros ne sont pas tous connus, mais ce que j'ai déjà décidé reste.
    const ecarts = enAttente ? (deja?.ecarts ?? []).filter((e) => e.accord) : reprendreEcarts(lu.ecarts, deja?.ecarts), lues = appliquerEcarts(lu.questions, ecarts, (q) => cleExamen(q.b));
    if (recente && ecarts.length) chapitre.ecarts = ecarts;
    const f = fusionner(this.questions, { chapitre: { ...chapitre, ed }, questions: lues, fichiers: { sujet: paire.sujet.f, corrige: paire.corrige?.f ?? null }, remplaces, ecartees: lu.ecartees, las: lu.las, repondue: this.d.repondue });
    if (recente) { chapitre.avis.push(...f.avis); if (f.bloque.length) chapitre.bloque = f.bloque; }
    await this.enregistrer([chapitre], f.ecrire, tour);
    this.erreurs.delete(g.cle);
    if (!this.aJour(g) && !enAttente) this.erreurs.set(g.cle, { message: 'Ce chapitre sera relu plus tard.', quand: this.d.horloge() + ESSAI_MS }); // jamais relu en boucle
    const e = s.erreur ?? c?.erreur;
    if (e) throw e; // des pages scannées attendent Gemini : ce qui est lu est gardé, le reste est repris plus tard
  }
  // QE, Séance, colle, EBC : un sujet et le corrigé de SA série. Rien n'est lu sans les deux.
  private async lireSerie(g: Groupe, gs: Serie, demande: boolean): Promise<void> {
    const tour = this.tour, calcul = estCalcul(g.m), dossier = g.annee ? EDITIONS[g.annee] : null;
    this.enCours = { cle: g.cle, nom: g.nom, page: 0, total: 0 };
    this.d.notifier();
    const ouvrir = (id: string, role: ModeSerie['role'], max = 0): Promise<FichierOuvert> => this.ouvrirFichier(id, g, demande, 0, { s: gs, ed: dossier, role, max });
    const couv = (x: FichierOuvert): CouvertureSerie => { const c = x.lues[1]?.couverture; return c ? { serie: serieDuNom(c.titre), role: c.role, edition: c.edition } : lireCouvertureSerie(x.pages[0]!, x.brutes[0]!); };
    const scans = <T>(x: FichierOuvert, conv: (p: PageGemini, g: PageLue, titre: string | null) => T): Map<number, T> => new Map(Object.entries(x.lues).map(([n, p]) => [Number(n), conv(p, x.pages[Number(n) - 1]!, x.lues[1]?.couverture?.titre ?? null)]));
    const brouillon = bandeauSerie(gs, dossier), dernier = (l: readonly { n: number }[]): number => Math.max(0, ...l.map((x) => x.n));
    let s = await ouvrir(g.sujet!.id, 'sujet');
    const cs = couv(s), maxSujet = dernier(lireSujet(s.pages, { calcul, fixe: brouillon, scans: scans(s, pourSujet) }).questions);
    if (cs.role === 'corrige') throw new Error('La première page de ce fichier dit « corrigé » : il n\'est pas lu comme un sujet.');
    const sien = cs.serie ?? gs;
    const nonPour = (x: FichierOuvert): string | null => { const c = couv(x); return c.role === 'sujet' ? 'sa première page dit « sujet »' : desaccord(sien, c.serie ?? serieDuNom(x.f.nom) ?? gs); };
    let c: FichierOuvert | null = null;
    if (g.corrige) {
      c = await ouvrir(g.corrige.id, 'corrige', maxSujet);
      const non = nonPour(c);
      if (non) throw new Error(`« ${c.f.nom} » n'est pas le corrigé de ce sujet (${non}) : rien n'est lu.`);
    } else {
      const l = this.orphelins(g);
      let panne: unknown = null;
      for (const o of l) { const x = await ouvrir(o.corrige!.id, 'corrige', maxSujet), t = couv(x).serie; if (!t) panne ??= x.erreur; if (!c && t && sien.titre && t.titre && !nonPour(x)) c = x; }
      if (!c && (panne ?? s.erreur)) throw panne ?? s.erreur; // une première page attend Gemini : cherché de nouveau plus tard
      if (!c) { this.cherches.add(this.cleCherche(g, l)); return; }
    }
    // Le corrigé va plus loin que le sujet : ses dernières pages, en image, sont lues à leur tour.
    const duCorrige = ((k) => [...k.details, ...k.grille.filter((x) => x.rep)])(lireCorrige(c.pages, null, scans(c, pourCorrige), 0, brouillon)), max = dernier(duCorrige);
    if (max > maxSujet && s.pages.some((p) => p.type === 'scan' && !s.lues[p.p])) s = await ouvrir(g.sujet!.id, 'sujet', max);
    const serie: Serie = { ...gs, n: gs.n ?? sien.n, titre: sien.titre ?? gs.titre, partie: gs.partie ?? sien.partie }, ed = dossier ?? cs.edition, fixe = bandeauSerie(serie, ed);
    const sujet = lireSujet(s.pages, { calcul, fixe, max, scans: scans(s, pourSujet) });
    const lu = assembler(sujet, lireCorrige(c.pages, sujet.questions, scans(c, pourCorrige), 0, fixe), 0);
    const avis = [...lu.avis];
    for (const [x, nom] of [[s, 'sujet'], [c, 'corrigé']] as const) for (const [n, p] of Object.entries(x.lues)) if (p.illisible) avis.push(`${nom}, page ${n} : Gemini n'a pas réussi à la lire`);
    if (!lu.questions.length && !s.attente) avis.push('aucune question trouvée dans ce fichier');
    const enTrop = [...new Set(duCorrige.map((x) => x.n))].filter((n) => !lu.questions.some((q) => q.n === n) && !lu.ecarts.some((e) => e.corrections.some((x) => x.n === n))).sort((a, b) => a - b);
    if (lu.questions.length && enTrop.length && !s.attente) avis.push(`questions du corrigé pas trouvées dans le sujet : ${enTrop.join(', ')}`);
    if (!!gs.video !== !!serieDuNom(c.f.nom)?.video) avis.push('« Video » est dans le nom d\'un seul des deux fichiers : compare une réponse au corrigé');
    if (tour !== this.tour) throw new Cede();
    const fl = (x: FichierOuvert): FichierLu => ({ f: x.f.id, v: version(x.f), sans: x.pages[0]!.cadre.recurrentes.map(({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 })) });
    const present = new Set(this.fichiers().map((f) => f.id)), base = idSerie(g.m, gs, dossier);
    const deja = this.chapitreDe(g) ?? memeSerie(this.lesChapitres, this.questions, base, { m: g.m, ed, s: gs }, lu.questions, (f) => present.has(f));
    // Deux documents du même nom dans la même année : le second prend le début de son identifiant Drive, le même sur tous mes appareils.
    const id = deja?.id ?? (this.lesChapitres.some((x) => x.id === base) ? `${base}-${g.sujet!.id.slice(0, 8)}` : base);
    const paire: PaireLue = { sujet: fl(s), corrige: fl(c) }, attente = s.attente + c.attente;
    const lusAvant = deja ? [deja.sujet, ...(deja.corrige ? [deja.corrige] : [])] : [], lus = [paire.sujet, paire.corrige!];
    const remplaces = lusAvant.filter((a) => !lus.some((x) => x.f === a.f && x.v === a.v)).map((a) => a.f);
    const chapitre: ChapitreAnnales = { id, k: 'c', s: serie, m: g.m, titre: nomSerie(serie), partie: null, ed, regles: REGLES_ANNALES, ...paire, avis, attente, consignes: sujet.consignes, formulaire: sujet.formulaire, ...(deja && deja.lien !== undefined ? { lien: deja.lien } : {}) };
    const ecarts = attente ? (deja?.ecarts ?? []).filter((e) => e.accord) : reprendreEcarts(lu.ecarts, deja?.ecarts), lues = appliquerEcarts(lu.questions, ecarts, (q) => cleExamen(q.b), true);
    if (ecarts.length) chapitre.ecarts = ecarts;
    const f = fusionner(this.questions, { chapitre, questions: lues, fichiers: { sujet: paire.sujet.f, corrige: paire.corrige!.f }, remplaces, repondue: this.d.repondue });
    chapitre.avis.push(...f.avis);
    await this.enregistrer([chapitre], f.ecrire, tour);
    this.erreurs.delete(g.cle);
    if (!this.aJour(g) && !attente) this.erreurs.set(g.cle, { message: 'Ce document sera relu plus tard.', quand: this.d.horloge() + ESSAI_MS });
    const e = s.erreur ?? c.erreur;
    if (e) throw e;
  }
  private enregistrer(chapitres: ChapitreAnnales[], questions: Question[], tour: number): Promise<void> {
    const p = this.boucleCourante().then(async () => {
      if (tour !== this.tour) throw new Cede();
      // Mon choix de chapitre, fait pendant la lecture, n'est jamais perdu.
      const l = chapitres.map((c) => { const a = this.lesChapitres.find((x) => x.id === c.id); return a && c.lien === undefined && a.lien !== undefined ? { ...c, lien: a.lien } : c; })
        .filter((c) => JSON.stringify(this.lesChapitres.find((x) => x.id === c.id)) !== JSON.stringify(c));
      // De même pour le chapitre ou la page que j'ai choisis pour une question.
      const qs = questions.map((x) => { const a = this.questions.get(x.id), q = a && (a.moi || x.moi) ? avecAjouts(x, { rg: x.rg, moi: a.moi }) : x; return { ...q, ...(a?.chap?.par === 'moi' ? { chap: a.chap } : {}), ...(a?.pl?.par === 'moi' ? { pl: a.pl } : {}) }; });
      if (!l.length && !qs.length) return;
      await this.d.ecrire([...qs, ...l].map((x): Op => ({ store: 'questions', put: brut(x) })));
      for (const q of qs) this.questions.set(q.id, q); this.version++;
      this.lesChapitres = [...this.lesChapitres.filter((x) => !l.some((c) => c.id === x.id)), ...l];
      this.d.notifier();
    });
    this.ecriture = p;
    return p;
  }
}
