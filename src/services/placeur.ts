// « Tout placer dans le cours » (étape 7, partie C) : quelles questions demander à Gemini, dans quel ordre, et ce qui l'empêche. Il n'écrit rien lui-même : c'est
// services/annales.ts qui écrit les questions, et qui l'appelle quand il n'y a plus de PDF à lire (les deux lectures ne tournent donc jamais ensemble).
import type { Chapitre, FichierSuivi } from '../domain/chapitres';
import { aPlacer, LOT_PLACES, placeGemini, type PageTexte, type Rangs } from '../domain/placeCours';
import type { Place } from '../domain/placeQuestion';
import type { PageSuite } from '../domain/pagesLigne';
import type { Question } from '../domain/questions';
import type { Obstacle } from './annales';

export type EcrirePlaces = (ids: readonly string[], changer: (q: Question) => Question) => Promise<void>;
export interface DepsPlaceur {
  actif: () => boolean; // réglage « Placer les questions dans le cours »
  cles: () => unknown[]; // change quand une question, une fiche ou une page lue change
  questions: () => Iterable<Question>;
  fiche: (q: Question) => Chapitre | undefined;
  partie: (q: Question, c: Chapitre) => Place; // sa place d'après la partie écrite sur son document, sans Gemini
  suite: (c: Chapitre) => PageSuite[];
  fichiers: () => FichierSuivi[];
  lisible: (x: PageSuite, c: Chapitre) => boolean; // page tapée, ou scannée et déjà lue pour les cartes : aucune page n'est lue pour ça
  textes: (c: Chapitre, pages: PageSuite[]) => Promise<(string | null)[]>;
  demander: (titre: string, pages: PageTexte[], questions: Question[]) => Promise<(Rangs | null)[]>;
  voulus: () => string[]; // chapitres du tableau de suivi (clés), le prochain J d'abord
  auto: () => boolean; // version stable
  limite: number | null; // version de test : chapitres par toucher
  obstacle: () => Obstacle | null;
  attend: (e: unknown) => boolean; // Gemini ne peut pas répondre pour l'instant
  arret: (e: unknown) => boolean; // réseau ou session
  horloge: () => number;
  journal: (source: string, e: unknown) => void;
  notifier: () => void;
}
export interface LotPlace { cle: string; chapitre: Chapitre; pages: PageSuite[]; rangs: number[]; questions: Question[] }
export interface EtatPlacement { etat: 'non' | 'en-cours' | 'pause' | 'limite' | 'arrete' | 'fini'; obstacle: Obstacle | null; gemini: string | null }
export interface RestePlacement { questions: number; chapitres: number; sansFiche: number; sansTexte: number; rates: number } // sansFiche, sansTexte : chapitres ou séries sautés
const ESSAI_MS = 60 * 60_000;

export class Placeur {
  constructor(private d: DepsPlaceur) {}
  enCours: LotPlace | null = null;
  private tout: { faits: Set<string>; fini: boolean } | null = null;
  private arrete = false; // arrêté par moi : plus rien tout seul, jusqu'à ce bouton ou à la prochaine ouverture de l'app
  private rates = new Map<string, { n: number; quand: number }>(); // par lot : attente doublée à chaque échec (1 h, 2 h… 32 h)
  private apres = new Set<string>();
  private attente: { quand: number; message: string } | null = null; // quota ou surcharge : inutile d'essayer un autre chapitre
  private memo: { cles: unknown[]; lots: LotPlace[]; sansFiche: number; sansTexte: number } | null = null;

  // Un lot : des questions du même chapitre et de la même partie, avec les seules pages de cette partie. Une page d'ailleurs est donc impossible.
  private lots(): NonNullable<typeof this.memo> {
    const cles = [...this.d.cles(), this.d.fichiers()];
    if (this.memo && cles.length === this.memo.cles.length && cles.every((x, i) => x === this.memo!.cles[i])) return this.memo;
    const par = new Map<string, LotPlace & { tout: PageSuite[]; lisibles: PageSuite[] }>(), sansFiche = new Set<string>(), sansTexte = new Set<string>(), fichiers = this.d.fichiers();
    for (const q of this.d.questions()) {
      if (!q.rep || q.pl?.par === 'moi') continue;
      const c = this.d.fiche(q);
      if (!c) { sansFiche.add(q.ch); continue; }
      const ou = this.d.partie(q, c);
      if (ou === 'absente') continue; // sa partie n'est pas encore dans ma fiche
      const cle = `${c.cle} ${ou ? `${ou.besoin[0]}-${ou.besoin.at(-1)}` : 'tout'}`;
      let l = par.get(cle);
      if (!l) {
        const tout = this.d.suite(c), rangs = ou ? ou.besoin : tout.map((_, i) => i), pages = rangs.map((i) => tout[i]!);
        l = { cle, chapitre: c, pages, rangs, questions: [], tout, lisibles: pages.filter((x) => this.d.lisible(x, c)) };
        par.set(cle, l);
      }
      if (!l.lisibles.length) sansTexte.add(c.cle);
      else if (aPlacer(q, l.tout, l.lisibles, fichiers)) l.questions.push(q);
    }
    const rang = new Map(this.d.voulus().map((x, i) => [x, i])), utile = (q: Question): number => Number(q.s === 'colle' || q.s === 'ebc'); // ils ne viennent jamais dans un J
    const lots = [...par.values()].filter((l) => l.questions.length).sort((a, b) => (rang.get(a.chapitre.cle) ?? 1e6) - (rang.get(b.chapitre.cle) ?? 1e6) || a.cle.localeCompare(b.cle, 'fr', { numeric: true }));
    for (const l of lots) l.questions.sort((a, b) => utile(a) - utile(b) || b.a - a.a || a.n - b.n);
    return (this.memo = { cles, lots, sansFiche: sansFiche.size, sansTexte: sansTexte.size });
  }
  reste(): RestePlacement {
    const { lots, sansFiche, sansTexte } = this.lots(), t = this.d.horloge();
    return { questions: lots.reduce((n, l) => n + l.questions.length, 0), chapitres: new Set(lots.map((l) => l.chapitre.cle)).size, sansFiche, sansTexte, rates: new Set(lots.filter((l) => (this.rates.get(l.cle)?.quand ?? 0) > t).map((l) => l.chapitre.cle)).size };
  }
  get limite(): number | null { return this.d.limite; }
  toutPlacer(): void {
    if (!this.d.actif()) return;
    if (!this.tout || this.tout.fini || this.plein()) this.tout = { faits: new Set(), fini: false };
    this.arrete = false;
    this.attente = null;
    this.apres = new Set(this.rates.keys()); // un échec d'avant est retenté, mais après les autres : sinon les deux mêmes reviendraient à chaque toucher en version de test
    this.rates.clear();
    this.d.notifier();
  }
  arreter(): void { this.tout = null; this.arrete = true; this.d.notifier(); }
  etat(): EtatPlacement {
    const obstacle = this.d.obstacle(), gemini = (this.attente?.quand ?? 0) > this.d.horloge() ? this.attente!.message : null, x = { obstacle, gemini };
    if (this.enCours) return { ...x, etat: 'en-cours' };
    if (!this.tout) return { ...x, etat: this.arrete ? 'arrete' : 'non' };
    if (!this.tout.fini) return { ...x, etat: 'pause' };
    return { ...x, etat: this.plein() && this.lots().lots.some((l) => !this.tout!.faits.has(l.chapitre.cle)) ? 'limite' : 'fini' };
  }
  private plein = (): boolean => this.d.limite !== null && !!this.tout && this.tout.faits.size >= this.d.limite;
  // Le prochain lot : celui que je demande (« Tout placer »), sinon, en version stable, les chapitres du tableau de suivi.
  suivant(): LotPlace | null {
    if (!this.d.actif()) return null;
    const t = this.d.horloge(), demande = !!this.tout && !this.tout.fini;
    if ((this.attente?.quand ?? 0) > t) return null;
    const auto = !this.arrete && this.d.auto();
    if ((!demande && !auto) || this.d.obstacle()) return null;
    const suivis = new Set(this.d.voulus());
    const lots = this.lots().lots, l = [...lots.filter((x) => !this.apres.has(x.cle)), ...lots.filter((x) => this.apres.has(x.cle))].find((x) => !((this.rates.get(x.cle)?.quand ?? 0) > t) && ((auto && suivis.has(x.chapitre.cle)) || (demande && (this.tout!.faits.has(x.chapitre.cle) || !this.plein()))));
    if (!l && demande) this.tout!.fini = true;
    return l ? { ...l, questions: l.questions.slice(0, LOT_PLACES) } : null;
  }
  // Rend vrai s'il faut s'arrêter là pour l'instant. Une réponse déjà payée est toujours gardée, même après « Arrêter ».
  async traiter(l: LotPlace, ecrire: EcrirePlaces): Promise<boolean> {
    this.enCours = l;
    if (this.tout && !this.tout.fini) this.tout.faits.add(l.chapitre.cle);
    this.d.notifier();
    try {
      const textes = await this.d.textes(l.chapitre, l.pages), pages = l.pages.map((_, i): PageTexte => ({ rang: l.rangs[i]!, texte: textes[i] || null }));
      const lisibles = l.pages.filter((x) => this.d.lisible(x, l.chapitre));
      // Des pages dites tapées dont rien ne sort : « pas sûr », sans appel.
      const r = pages.some((p) => p.texte) ? await this.d.demander(l.chapitre.titre, pages, l.questions) : l.questions.map(() => null);
      const suite = new Map(l.rangs.map((rang, i) => [rang, l.pages[i]!])), dans: PageSuite[] = []; for (const [k, v] of suite) dans[k] = v;
      await ecrire(l.questions.map((q) => q.id), (q) => {
        const i = l.questions.findIndex((x) => x.id === q.id);
        return q.pl?.par === 'moi' || JSON.stringify(q.pl) !== JSON.stringify(l.questions[i]!.pl) ? q : { ...q, pl: placeGemini(r[i] ?? null, dans, lisibles) }; // ma correction, faite entre-temps, l'emporte
      });
      this.rates.delete(l.cle);
      return false;
    } catch (e) {
      const t = this.d.horloge();
      if (this.d.attend(e)) { this.attente = { quand: t + ESSAI_MS, message: e instanceof Error && e.message ? e.message : 'Gemini n\'a pas répondu.' }; return true; }
      if (this.d.arret(e)) { this.attente = { quand: t + 60_000, message: 'Google ne répond pas pour l\'instant.' }; return true; }
      const n = this.rates.get(l.cle)?.n ?? 0;
      this.rates.set(l.cle, { n: n + 1, quand: t + ESSAI_MS * 2 ** Math.min(n, 5) });
      this.d.journal('place des questions', e);
      return false;
    } finally {
      this.enCours = null;
      this.d.notifier();
    }
  }
}
