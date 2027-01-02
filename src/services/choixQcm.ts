// Le lien entre les questions lues (services/annales.ts), mes réponses (services/reponses.ts), mes fiches et le tableau de suivi (étape 7). Rien n'est écrit ici.
// « Où est une question » et « est-elle possible » : ici seulement, pour l'onglet QCM comme pour les J. Toutes les dépendances sont passées : testé sans écran.
import { seRange } from '../domain/chapitreQuestion';
import type { Chapitre, FichierSuivi } from '../domain/chapitres';
import { choisirPourJ, combienDe, estRecente, joursRestants, ordreJ, type Candidate } from '../domain/choixJ';
import { relecturePrevue } from '../domain/faireJ';
import type { IdMatiere } from '../domain/matieres';
import { contenuPour, type Ligne, type Rang } from '../domain/methodeJ';
import { placeTrouvee, type Rangs } from '../domain/placeCours';
import { estPossible, placeDe, plusDeCm, type Place } from '../domain/placeQuestion';
import { lienFiche, qeRemplaces, type ChapitreAnnales, type Question } from '../domain/questions';
import { faisable, MIN_NOTE, noteScore, scoreDe } from '../domain/reponses';
import { jourRevision } from '../domain/revision';
import type { Reponses } from './reponses';
import type { QuestionsJ, Tableau } from './tableau';

export interface DepsChoix {
  tableau: () => Tableau;
  reponses: () => Reponses;
  version: () => unknown; // change quand une question est lue, rangée ou placée
  questions: () => Iterable<Question>;
  documents: () => ChapitreAnnales[];
  chapitres: () => Chapitre[];
  montre: (m: IdMatiere, n: number) => number;
  fichiers: () => FichierSuivi[];
  placer?: () => boolean; // réglage « Placer les questions dans le cours » ; éteint : les places enregistrées ne servent pas
}
interface Vue { question: Question; ici: boolean; possible: boolean }

export class ChoixQcm implements QuestionsJ {
  constructor(private d: DepsChoix) {}
  private memo: { cles: unknown[]; parChapitre: Map<string, Question[]>; docs: Map<string, ChapitreAnnales>; cache: Map<string, unknown> } | null = null;
  // Tout se recalcule quand une question, une réponse, un cours ou une fiche change ; sinon, rien n'est refait (le plan du jour le demande pour chaque J).
  private memoire(): NonNullable<typeof this.memo> {
    const t = this.d.tableau(), cles = [this.d.version(), this.d.reponses().version, t.version, this.d.chapitres(), t.aujourdhui(), this.d.placer?.() ?? true];
    if (this.memo && cles.every((x, i) => x === this.memo!.cles[i])) return this.memo;
    const docs = new Map(this.d.documents().map((c) => [c.id, c]));
    this.memo = { cles, parChapitre: new Map(), docs, cache: new Map() };
    const fiches = new Map<string, Chapitre | undefined>();
    const remplaces = new Set([...qeRemplaces([...docs.values()].map((c) => ({ id: c.id, s: c.s, ed: c.ed ?? null, lu: true })))].map((x) => x.id));
    // Une question peut être dans plusieurs documents (`aussi`) : elle est de chacun de leurs chapitres.
    for (const q of this.d.questions()) {
      const cles = new Set<string>();
      for (const ch of seRange(q) ? [`${q.m} ${q.chap?.n}`] : [q.ch, ...(q.aussi ?? []).map((x) => x.ch)].filter((x) => !remplaces.has(x))) {
        if (!fiches.has(ch)) fiches.set(ch, seRange(q) ? this.ficheDeQuestion(q) : ((d) => d && this.ficheDuDocument(d))(docs.get(ch)));
        const c = fiches.get(ch);
        if (c) cles.add(c.cle);
      }
      for (const cle of cles) { const l = this.memo.parChapitre.get(cle); if (l) l.push(q); else this.memo.parChapitre.set(cle, [q]); }
    }
    return this.memo;
  }
  private garde<T>(cle: string, f: () => T): T { const { cache } = this.memoire(); if (!cache.has(cle)) cache.set(cle, f()); return cache.get(cle) as T; }
  // Ce qui dépend des J faits : à part pour chaque supposition du plan (« demain, si aujourd'hui est fait »), qui ne doit jamais servir à un vrai J.
  private supposes = new WeakMap<object, { memo: unknown; cache: Map<string, unknown> }>();
  private selon<T>(cle: string, f: () => T): T {
    const memo = this.memoire(), ou = this.d.tableau().contexte();
    let x = this.supposes.get(ou);
    if (x?.memo !== memo) { x = { memo, cache: new Map() }; this.supposes.set(ou, x); }
    if (!x.cache.has(cle)) x.cache.set(cle, f());
    return x.cache.get(cle) as T;
  }

  // ---- le chapitre, la place, et si elle est possible ------------------------------------------------------------------------------------------------
  documentDe = (q: Question): ChapitreAnnales | undefined => this.memo?.docs.get(q.ch) ?? this.d.documents().find((c) => c.id === q.ch);
  ficheNumero = (m: IdMatiere, n: number | null): Chapitre | undefined => (n === null ? undefined : this.d.chapitres().find((c) => c.matiere === m && (c.commun ?? c.numero) === n) ?? this.d.chapitres().find((c) => c.matiere === m && c.numero === n));
  ficheDuDocument = (x: ChapitreAnnales): Chapitre | undefined => this.ficheNumero(x.m, lienFiche(x, this.d.chapitres(), (n) => this.d.montre(x.m, n)).numero);
  // Annales et QE : le chapitre du document. Séance, colle, EBC : celui de la question, ou aucun.
  ficheDeQuestion(q: Question): Chapitre | undefined {
    if (seRange(q)) return q.chap && q.chap.n !== null ? this.ficheNumero(q.m, this.d.montre(q.m, q.chap.n)) : undefined;
    const x = this.documentDe(q);
    return x && this.ficheDuDocument(x);
  }
  // Le nombre de parties annoncé par la fiche, s'il est connu.
  private totalDeLaFiche(c: Chapitre): number | null {
    const ids = new Set(c.parties.flatMap((p) => [p.fichier, p.document]));
    const l = this.d.fichiers().flatMap((f) => (ids.has(f.id) && f.identification?.partie.total ? [f.identification.partie.total] : []));
    return l.length ? Math.max(...l) : null;
  }
  // Son document dans ce chapitre : sa partie est écrite dessus.
  private documentDans(q: Question, c: Chapitre): ChapitreAnnales | undefined {
    const l = [q.ch, ...(q.aussi ?? []).map((x) => x.ch)].flatMap((id) => this.memoire().docs.get(id) ?? []);
    return l.length > 1 ? l.find((x) => this.ficheDuDocument(x)?.cle === c.cle) ?? l[0] : l[0];
  }
  // « Où est cette question. »
  place = (q: Question, c: Chapitre): Place => this.placeAvec(q, c, this.d.placer?.() ?? true ? this.trouvee(q, c) : null);
  // Sa page, dite par Gemini ou par moi, dans la fiche du moment.
  trouvee = (q: Question, c: Chapitre): Rangs | null => placeTrouvee(q.pl, this.d.tableau().vueChapitre(c).suite, this.d.fichiers());
  partie = (q: Question, c: Chapitre): Place => this.placeAvec(q, c, null);
  private placeAvec = (q: Question, c: Chapitre, trouvee: Rangs | null): Place => placeDe(this.documentDans(q, c)?.partie, c, this.d.tableau().vueChapitre(c).suite, this.garde(`total ${c.cle}`, () => this.totalDeLaFiche(c)), trouvee);
  // « Est-elle possible » : d'après ce que j'ai vu de son chapitre ; `avec` : la ligne dont je fais le J. « Pas encore vu » : elle attend un nouveau CM du
  // chapitre, ou qu'il n'y en ait plus.
  private vues(c: Chapitre, avec: Ligne | null): Vue[] {
    return this.selon(`vues ${c.cle} ${avec?.id ?? ''}`, () => {
      const t = this.d.tableau(), v = t.vuDuChapitre(c, new Set(avec ? [avec.id] : [])), siennes = new Set(avec ? t.rangsDe(avec) : []);
      return (this.memoire().parChapitre.get(c.cle) ?? []).filter(faisable).map((question) => {
        const p = this.place(question, c), pv = this.d.reponses().pasVue(question.id);
        const attend = !!pv && !plusDeCm(v) && !v.commencees.some((id) => !pv.l.includes(id));
        return { question, possible: !attend && estPossible(p, v), ici: !!p && p !== 'absente' && p.ou.length > 0 && p.ou.every((r) => siennes.has(r)) };
      });
    });
  }
  // Pour l'onglet. `null` : chapitre inconnu, ou pas commencé dans mon tableau de suivi.
  possible(q: Question, document?: ChapitreAnnales): boolean | null {
    const c = document && !seRange(q) ? this.ficheDuDocument(document) : this.ficheDeQuestion(q);
    if (!c) return null;
    const l = this.selon(`possibles ${c.cle}`, () => (this.d.tableau().vuDuChapitre(c).commencees.length ? new Map(this.vues(c, null).map((x) => [x.question.id, x.possible])) : null));
    return l && (l.get(q.id) ?? null);
  }

  // ---- les questions d'un J --------------------------------------------------------------------------------------------------------------------------
  choisir(l: Ligne, r: Rang, x: { prev: number; cartes: number; relecture: boolean }): Question[] {
    const c = this.d.tableau().chapitreDe(l), combien = combienDe(l.m, r, { ...x, titre: c?.titre ?? l.titre });
    if (!c || !combien) return [];
    return this.selon(`choix ${l.id} ${r} ${combien}`, () => {
      const t = this.d.tableau(), lignes = t.lignesDuChapitre(c);
      const questions: Candidate[] = this.vues(c, l).filter((y) => y.possible && y.question.s !== 'colle' && y.question.s !== 'ebc').map((y) => ({ q: y.question, ici: y.ici }));
      const restants = (y: Ligne): number => joursRestants(t.etatDe(y)).filter((z) => y.id !== l.id || z >= r).length;
      return choisirPourJ({ m: l.m, r, combien, auj: t.aujourdhui(), questions, dernieres: this.d.reponses().dernieres(), jLigne: restants(l), jChapitre: lignes.reduce((n, y) => n + restants(y), 0) });
    });
  }
  jeu = (l: Ligne, r: Rang, x: { prev: number; cartes: number; relecture: boolean }): string[] => ordreJ(this.choisir(l, r, x), Math.random).map((q) => q.id);
  // « 4 annales sans J pour les faire » : les annales récentes jamais faites, moins les places des J qui restent. Chapitre pas encore vu : rien.
  sansJ(c: Chapitre): number {
    const t = this.d.tableau();
    return this.selon(`sansJ ${c.cle}`, () => {
      if (!t.vuDuChapitre(c).commencees.length) return 0;
      const der = this.d.reponses().dernieres(), annales = (this.memoire().parChapitre.get(c.cle) ?? []).filter((q) => faisable(q) && !q.s && estRecente(q) && !der.has(q.id)).length;
      const places = t.lignesDuChapitre(c).reduce((n, l) => n + joursRestants(t.etatDe(l)).reduce<number>((k, r) => {
        const ct = contenuPour(r, t.etatDe(l).score, t.regles()), cartes = t.cartesDe(l).length;
        return k + combienDe(l.m, r, { prev: t.dureeDe(l, r, ct), cartes, relecture: relecturePrevue(r, false, ct, cartes), titre: c.titre });
      }, 0), 0);
      return Math.max(0, annales - places);
    });
  }

  // ---- ce que mes QCM disent d'un chapitre ---------------------------------------------------------------------------------------------------------------
  // Une séance libre de 5 questions ou plus du chapitre : sa note, et un jour de travail. Celle d'un J : c'est le J qui la porte.
  private libres(c: Chapitre): { t: number; n: number }[] {
    const tout = this.garde('libres', () => {
      const r = new Map<string, { t: number; n: number }[]>();
      const portees = new Set(this.d.tableau().joursAvecNote());
      for (const s of this.d.reponses().finies()) {
        if (s.j && portees.has(s.j)) continue;
        const par = new Map<string, number[]>();
        for (const id of s.qs) {
          const x = this.d.reponses().reponse(s.id, id), q = this.questionDe(id), f = q && this.ficheDeQuestion(q);
          if (x && f) par.set(f.cle, [...(par.get(f.cle) ?? []), scoreDe(q, x)]);
        }
        for (const [cle, l] of par) if (l.length >= MIN_NOTE) r.set(cle, [...(r.get(cle) ?? []), { t: s.fin!, n: noteScore(l)! }]);
      }
      return r;
    });
    return tout.get(c.cle) ?? [];
  }
  private questionDe = (id: string): Question | undefined => this.garde('parId', () => new Map([...this.d.questions()].map((q) => [q.id, q]))).get(id);
  note(c: Chapitre): { t: number; n: number } | null { const l = this.libres(c); return l.length ? l.reduce((a, b) => (b.t > a.t ? b : a)) : null; }
  travail = (c: Chapitre): number[] => this.libres(c).map((x) => jourRevision(x.t));
  // L'heure où la note de ce J a été donnée ; `null` : inconnue (le début de son jour, alors).
  heureDuJ(j: string, jour: number): number | null { const l = this.d.reponses().finies().filter((s) => s.j === j && jourRevision(s.fin!) >= jour).map((s) => s.fin!); return l.length ? Math.min(...l) : null; }
}
