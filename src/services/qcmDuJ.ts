// Les QCM d'un J (étape 7, points 13 à 15) : le jeu est fixé au départ du J et gardé dans sa séance de flashcards (`qs`) ; mes cases sont dans une séance de QCM
// à part (magasin « reponses »), dont l'identifiant est tiré de celui du J : l'app peut être fermée n'importe quand. « Terminer » écrit tout d'un coup.
import { avecUneCase, estSeanceDuJ, idQcmDuJ, MIN_NOTE, noteScore, scoreDe, faisable, type Reponse, type SeanceQcm } from '../domain/reponses';
import type { Question } from '../domain/questions';
import { attendQcm, type Seance } from '../domain/seance';
import type { Op } from './base';
import { PAS_LUES, type Reponses } from './reponses';
import type { NoteQcm, Revision } from './revision';
import type { Tableau } from './tableau';

export interface DepsQcmDuJ {
  revision: () => Revision;
  reponses: () => Reponses;
  tableau: () => Tableau;
  question: (id: string) => Question | undefined;
  ecrire: (ops: Op[]) => Promise<void>;
  horloge: () => number;
}
export interface EtatQcmDuJ { jeu: Question[]; qcm: SeanceQcm | undefined; commencees: number }
const APRES_MS = 2 * 3_600_000; // la correction regardée dans les 2 heures fait partie du J

export class QcmDuJ {
  constructor(private d: DepsQcmDuJ) {}
  // Les questions d'un J ouvert, et où j'en suis. Une question disparue du site depuis ne bloque rien.
  etat(s: Seance): EtatQcmDuJ {
    const qcm = this.d.reponses().seance(idQcmDuJ(s.id));
    return { jeu: (qcm?.qs ?? s.qs ?? []).flatMap((id) => { const q = this.d.question(id); return q && faisable(q) ? [q] : []; }), qcm, commencees: qcm ? avecUneCase(qcm) : 0 };
  }
  async commencer(id: string, titre: string): Promise<SeanceQcm | null> {
    const s = this.d.revision().seance(id);
    if (!s || !attendQcm(s)) return null;
    return this.d.reponses().commencer({ m: s.m, titre, doc: null, questions: this.etat(s).jeu, mode: 'fin', j: s.j! }, idQcmDuJ(id));
  }
  // Mes réponses, la séance de QCM, celle du J et le J lui-même : un seul bloc. Les questions sans aucune case ne comptent pas ; aucune question faite : le J
  // est noté sans questions. `null` : ce J n'était plus à faire, mes réponses sont gardées quand même.
  async terminer(id: string): Promise<Seance | null> {
    const r = this.d.reponses(), q = r.seance(idQcmDuJ(id));
    if (!r.charge) throw new Error(PAS_LUES);
    if (!q) return this.d.revision().terminerJ(id);
    const finir = q.fin === null
      ? (faire: (n: NoteQcm | null, ms: number) => Op[]) => r.finir(q.id, false, (_, siennes, ms) => faire(this.note(siennes), ms))
      : async (faire: (n: NoteQcm | null, ms: number) => Op[]) => { await this.d.ecrire(faire(this.note(q.qs.flatMap((x) => r.reponse(q.id, x) ?? [])), q.ms)); return true; }; // QCM déjà finis, J revenu à faire
    const n = await this.d.revision().finirQcm(id, finir);
    if (!n && r.seance(q.id)?.fin === null) await r.finir(q.id, false);
    return n;
  }
  private note(l: readonly Reponse[]): NoteQcm | null {
    if (!l.length) return null;
    return l.length < MIN_NOTE ? {} : { n: noteScore(l.map((x) => scoreDe(this.d.question(x.question), x)))! };
  }
  // « Pas encore vu » : elle sort sans compter, et attend la suite du cours.
  pasEncoreVu(qcm: string, q: string): Promise<boolean> {
    const t = this.d.tableau(), s = this.d.reponses().seance(qcm), l = s?.j ? t.ligneDuJ(s.j) : undefined, c = l && t.chapitreDe(l);
    return this.d.reponses().pasEncoreVu(qcm, q, c ? t.vuDuChapitre(c, new Set([l.id])).commencees : l ? [l.id] : []);
  }
  // Le temps de la correction, tout de suite après « Terminer », s'ajoute à celui du J. Appelé en quittant l'écran ou l'app, et à chaque question corrigée.
  async compterCorrection(qcm: string): Promise<void> {
    const r = this.d.reponses(), s = r.seance(qcm);
    if (!s?.j || s.fin === null) return;
    const ms = r.temps();
    r.oublierTemps();
    if (this.d.horloge() - s.fin < APRES_MS) await this.d.tableau().ajouterTemps(s.j, ms);
  }
  // QCM ouverts d'un J qui n'est plus à faire (noté « Déjà fait », remplacé par le suivant, séance recommencée) : finis seuls, mes réponses gardées.
  private enCours = false;
  async ranger(): Promise<void> {
    // Séances, tableau ou réponses pas encore lus (lecture coupée au démarrage) : un J à faire aurait l'air de ne plus exister.
    if (this.enCours || !this.d.revision().charge || !this.d.tableau().charge || !this.d.reponses().charge) return;
    this.enCours = true;
    try {
      for (const s of this.d.reponses().ouvertes()) {
        if (!estSeanceDuJ(s)) continue;
        const vue = this.d.revision().voir(s.id.slice(idQcmDuJ('').length));
        if (!vue || vue.seance.fin !== null || vue.j === 'passe') await this.d.reponses().finir(s.id, false);
      }
    } finally { this.enCours = false; }
  }
}
