// Révision des flashcards (étape 10) : une réponse = un seul bloc dans la base (niveau de la carte, place dans la séance, de quoi annuler).
// Fermer l'app à n'importe quel moment ne perd donc rien : ou la réponse est écrite avec la place, ou elle ne l'est pas du tout.
// Toutes les dépendances sont passées : testé sans navigateur.
import type { Carte, Paquet } from '../domain/flashcards';
import type { IdMatiere } from '../domain/matieres';
import { jourRevision, noter, vacancesLe, type Entree, type Intervalles, type Maitrise, type Plage, type Regles, type Suivi } from '../domain/revision';
import {
  apresReponse, aRefaire, clePartie, duChapitre, eclairDuJour, jourDeSeance, memeCible, moderne, paquetMatiere, partiesCommencees, place, restantes, terminee, tourSuivant,
  type Cible, type Derniere, type Etat, type EtatEclair, type PaquetMatiere, type Place, type Seance,
} from '../domain/seance';
import { ErreurBase, type Op } from './base';

export interface DepsRevision {
  lire: (magasin: 'niveaux-cartes' | 'seances') => Promise<Record<string, unknown>[]>;
  ecrire: (ops: Op[]) => Promise<void>;
  cartes: () => ReadonlyMap<string, Carte>;
  visible: (c: Carte) => boolean;
  dort?: (m: IdMatiere, chapitre: number) => boolean; // version du cours que je n'ai pas choisie (domain/versions.ts)
  numero?: (m: IdMatiere, chapitre: number) => number; // chapitre réuni à un autre par « C'est le même cours » : celui qui est montré
  paquets: (m: IdMatiere, c: number) => Paquet[];
  ligneDe?: (c: Carte) => string | null; // tableau de suivi (étape 12)
  lignesCommencees?: () => ReadonlySet<string>;
  intervalles: () => Intervalles;
  vacances: () => Plage[];
  eclair: () => boolean; // fonction facultative (section 13.1)
  peutEcrire: () => boolean;
  horloge: () => number;
  nouvelId: () => string;
  notifier: () => void;
}
const lisible = (l: Record<string, unknown>): boolean => Array.isArray(l.h) && (l.h as unknown[]).every((e) => Array.isArray(e) && e.length >= 3 && e.every((x) => typeof x === 'number'));
// `reste` : cartes encore à voir dans ce tour ; `revoir` : celles du tour suivant. `reste` vide et pas `revoir` : fin d'un tour.
export interface EnCours { seance: Seance; reste: string[]; revoir: string[]; place: Place; jour: number }
export const CHANGE_AILLEURS = 'Tes données ont changé entre-temps : cette action n\'a pas été enregistrée. Vérifie la carte, puis recommence.';

export class Revision {
  private suivis = new Map<string, Suivi>();
  private seances = new Map<string, Seance>(); // telles que dans la base, parfois écrites par une version d'avant : à lire par `seance`
  derniere: Derniere | null = null;
  charge = false;
  version = 0; // augmente à chaque changement : les écrans savent qu'il faut se redessiner
  private occupe = false;
  constructor(private d: DepsRevision) {}

  async recharger(): Promise<void> {
    const [suivis, seances] = [await this.d.lire('niveaux-cartes'), await this.d.lire('seances')];
    this.suivis = new Map((suivis.filter(lisible) as unknown as Suivi[]).map((s) => [s.id, s]));
    this.derniere = (seances.find((s) => s.id === 'derniere') as unknown as Derniere | undefined) ?? null;
    this.seances = new Map((seances.filter((s) => s.id !== 'derniere') as unknown as Seance[]).map((s) => [s.id, s]));
    this.charge = true;
    this.version++;
  }

  // Une séance commencée avant que je réunisse deux fiches garde son numéro dans la base ; elle est celle du chapitre réuni.
  private montree<T extends Cible>(s: T): T {
    if (s.g !== 'chapitre' || s.c === null) return s;
    const c = this.d.numero?.(s.m, s.c) ?? s.c;
    return c === s.c ? s : { ...s, c };
  }
  memeSeance = (a: Cible, b: Cible): boolean => memeCible(this.montree(a), this.montree(b));

  // ---- lecture ------------------------------------------------------------------------------------------------------------------
  etat(): Etat {
    return { cartes: [...this.d.cartes().values()], suivis: new Map([...this.suivis].map(([id, s]) => [id, s.h])), seances: [...this.seances.values()].map((s) => this.montree(s)), visible: this.d.visible, paquets: this.d.paquets, vacances: this.d.vacances(), ...(this.d.ligneDe ? { ligneDe: this.d.ligneDe } : {}), ...(this.d.lignesCommencees ? { lignesCommencees: this.d.lignesCommencees() } : {}) };
  }
  historique = (carte: string): Entree[] => this.suivis.get(carte)?.h ?? [];
  revisee = (carte: string): boolean => this.historique(carte).length > 0;
  commencee = (m: IdMatiere, c: number, p: number): boolean => partiesCommencees(this.etat()).has(clePartie(m, c, p));
  regles = (): Regles => ({ intervalles: this.d.intervalles(), vacances: this.d.vacances() });
  aujourdhui = (): number => jourRevision(this.d.horloge());
  seance = (id: string): Seance | undefined => { const s = this.seances.get(id); return s && (typeof s.tour === 'number' ? s : moderne(s, this.etat())); };
  // Séance d'un chapitre : seulement ses cartes. Commencée quand deux fiches étaient réunies, elle ne garde que les siennes si je l'annule.
  private sienne(s: Seance): (c: Carte) => boolean {
    if (s.g !== 'chapitre') return this.d.visible;
    const n = this.montree(s).c;
    return (c) => c.chapitre === n && this.d.visible(c);
  }
  private reste(s: Seance): string[] {
    return restantes(s, { suivis: { get: (id: string) => this.suivis.get(id)?.h } as Etat['suivis'], visible: this.sienne(s) }, this.d.cartes());
  }
  // Séance commencée, à reprendre à la même carte ou à la fin du même tour. Un paquet par matière ou un J éclair ne se reprend que le même jour : il change chaque jour.
  enCours(cible: Cible): EnCours | null {
    for (const s of this.seances.values()) {
      if (s.fin !== null || !this.memeSeance(s, cible)) continue;
      const vue = this.voir(s.id);
      if (vue && !this.perimee(vue)) return vue;
    }
    return null;
  }
  // Toutes les séances à reprendre, la plus récente d'abord ; le J éclair a son propre bloc.
  aReprendre(): EnCours[] {
    return [...this.seances.values()].filter((s) => s.fin === null && s.g !== 'eclair').map((s) => this.voir(s.id)!).filter((x) => !this.perimee(x)).sort((a, b) => b.seance.dernier - a.seance.dernier);
  }
  voir(id: string): EnCours | null {
    const seance = this.seance(id);
    if (!seance) return null;
    const reste = this.reste(seance);
    const revoir = aRefaire(seance, { visible: this.sienne(seance) }, this.d.cartes());
    return { seance, reste, revoir, place: place(seance, reste, revoir), jour: jourDeSeance(seance, this.d.horloge()) };
  }
  enSommeil(s: Seance): boolean { return s.g === 'chapitre' && s.c !== null && (this.d.dort?.(s.m, s.c) ?? false); }
  private perimee(x: EnCours): boolean { return (!x.reste.length && !x.revoir.length) || (x.seance.g !== 'chapitre' && x.jour !== x.seance.jour); }
  chapitre = (m: IdMatiere, c: number, p: number | null = null): Carte[] => duChapitre(this.etat(), m, c, p);
  matiere = (m: IdMatiere, jour = this.aujourdhui()): PaquetMatiere => paquetMatiere(this.etat(), m, jour);
  eclair(jour = this.aujourdhui()): EtatEclair | { etat: 'desactive' } | { etat: 'encours'; m: IdMatiere; vue: EnCours } {
    if (!this.d.eclair()) return { etat: 'desactive' };
    if (jour === this.aujourdhui()) for (const s of this.seances.values()) if (s.g === 'eclair' && s.fin === null) { const vue = this.voir(s.id)!; if (!this.perimee(vue)) return { etat: 'encours', m: s.m, vue }; }
    return eclairDuJour(this.etat(), jour);
  }
  contenu(cible: Cible, jour = this.aujourdhui()): Carte[] {
    if (cible.g === 'chapitre') { const x = this.montree(cible); return this.chapitre(x.m, x.c!, x.p); }
    if (cible.g === 'matiere') { const p = this.matiere(cible.m, jour); return [...p.dues, ...p.nouvelles]; }
    const e = this.eclair(jour);
    return e.etat === 'pret' && e.m === cible.m ? e.cartes : [];
  }
  enVacances = (jour = this.aujourdhui()): Plage | null => vacancesLe(jour, this.d.vacances());

  // ---- actions --------------------------------------------------------------------------------------------------------------------
  // Une seule action à la fois : un second appui pendant l'écriture est ignoré (renvoie `null`).
  private async seule<T>(f: () => Promise<T>): Promise<T | null> {
    if (this.occupe || !this.d.peutEcrire()) return null;
    this.occupe = true;
    try {
      return await f();
    } catch (e) {
      // Données remplacées entre-temps (restauration, mise à jour depuis le Drive) : rien n'a été écrit, l'écran repart de la base.
      if (!(e instanceof ErreurBase && e.code === 'modifie')) throw e;
      await this.recharger();
      this.d.notifier();
      throw new ErreurBase('modifie', CHANGE_AILLEURS);
    } finally {
      this.occupe = false;
    }
  }
  private async ecrire(ops: Op[], apres: () => void): Promise<void> {
    await this.d.ecrire(ops);
    apres(); // en mémoire seulement une fois dans la base
    this.version++;
    this.d.notifier();
  }
  private inchangee = (s: Seance): Op => ({ store: 'seances', id: s.id, attendu: this.seances.get(s.id) as unknown as Record<string, unknown> ?? null });
  private poser = (s: Seance): Op => ({ store: 'seances', put: s as unknown as Record<string, unknown> });
  private cloturer(s: Seance, ops: Op[], ab = false): () => void {
    ops.push(this.inchangee(s));
    if (!s.faits) { ops.push({ store: 'seances', supprimer: s.id }); return () => void this.seances.delete(s.id); }
    const n: Seance = { ...terminee(s, ab ? [] : this.reste(s), s.dernier), ...(ab ? { ab: true as const } : {}) };
    ops.push(this.poser(n));
    return () => void this.seances.set(n.id, n);
  }

  commencer(cible: Cible): Promise<Seance | null> {
    return this.seule(async () => {
      const cartes = this.contenu(cible);
      if (!cartes.length) return null;
      const t = this.d.horloge();
      const s: Seance = { id: this.d.nouvelId(), g: cible.g, m: cible.m, c: this.montree(cible).c, p: cible.p, jour: jourRevision(t), debut: t, dernier: t, file: cartes.map((c) => c.id), revoir: [], faits: 0, tour: 1, vus: 0, niv: [0, 0, 0, 0], ms: 0, fin: null };
      const ops: Op[] = [];
      const apres: (() => void)[] = [];
      // La même séance encore ouverte, et celles qu'on ne peut plus reprendre, se ferment. Un J éclair d'un autre soir n'est pas « terminé ».
      for (const x of this.seances.values()) {
        if (x.fin !== null || this.enSommeil(x)) continue; // gardée ouverte : elle se reprendra si je reviens à cette version
        const vue = this.voir(x.id)!;
        if (this.memeSeance(x, cible) || this.perimee(vue)) apres.push(this.cloturer(vue.seance, ops, x.g === 'eclair'));
      }
      ops.push(this.poser(s), ...(this.derniere ? [{ store: 'seances', supprimer: 'derniere' }] : []));
      await this.ecrire(ops, () => { apres.forEach((f) => f()); this.seances.set(s.id, s); this.derniere = null; });
      return s;
    });
  }

  // `ms` : temps actif passé depuis la dernière écriture. La carte doit être celle affichée : sinon (second appui, écran dépassé), rien ne change.
  repondre(id: string, carte: string, niveau: Maitrise, ms: number): Promise<Seance | null> {
    return this.seule(async () => {
      const vue = this.voir(id);
      if (!vue || vue.seance.fin !== null || vue.reste[0] !== carte) return null;
      const s = vue.seance;
      const suivi = this.suivis.get(carte) ?? null;
      const n = apresReponse(s, vue, niveau, { maintenant: this.d.horloge(), jour: vue.jour, ms: s.ms + ms });
      const h = noter(suivi?.h ?? [], vue.jour, niveau, this.regles());
      const nouveau: Suivi = { id: carte, h };
      const derniere: Derniere = { id: 'derniere', seance: id, carte, niveau, h: suivi?.h ?? null, avant: s };
      await this.ecrire([
        this.inchangee(s), { store: 'niveaux-cartes', id: carte, attendu: suivi as unknown as Record<string, unknown> | null },
        { store: 'niveaux-cartes', put: nouveau as unknown as Record<string, unknown> }, this.poser(n), { store: 'seances', put: derniere as unknown as Record<string, unknown> },
      ], () => { this.suivis.set(carte, nouveau); this.seances.set(id, n); this.derniere = derniere; });
      return n;
    });
  }
  // « Refaire les … cartes », à la fin d'un tour. `tour` : celui affiché ; un second appui, ou un écran dépassé, ne change rien. La dernière
  // réponse reste annulable : elle ramène à la fin du tour d'avant.
  refaire(id: string, tour: number, ms = 0): Promise<Seance | null> {
    return this.seule(async () => {
      const vue = this.voir(id);
      if (!vue || vue.seance.fin !== null || vue.seance.tour !== tour || vue.reste.length || !vue.revoir.length) return null;
      const n = tourSuivant(vue.seance, vue.revoir, { maintenant: this.d.horloge(), ms: vue.seance.ms + ms });
      await this.ecrire([this.inchangee(vue.seance), this.poser(n)], () => void this.seances.set(id, n));
      return n;
    });
  }
  // La dernière réponse peut être annulée tant que sa carte existe, même après la fin de la séance ou une réouverture de l'app.
  annulable(): Derniere | null {
    const c = this.derniere && this.d.cartes().get(this.derniere.carte);
    return c && c.etat === 'active' && !this.d.dort?.(c.matiere, c.chapitre) && this.seances.has(this.derniere!.seance) ? this.derniere : null;
  }
  // Remet ensemble le niveau, la date (tous deux dans l'historique) et la place dans la séance. Le temps passé, lui, reste compté.
  annuler(ms = 0): Promise<Seance | null> {
    return this.seule(async () => {
      const x = this.annulable();
      if (!x) return null;
      const actuelle = this.seances.get(x.seance)!;
      const avant: Seance = { ...x.avant, ms: actuelle.ms + ms };
      const suivi = this.suivis.get(x.carte) ?? null;
      await this.ecrire([
        this.inchangee(actuelle), { store: 'niveaux-cartes', id: x.carte, attendu: suivi as unknown as Record<string, unknown> | null },
        x.h ? { store: 'niveaux-cartes', put: { id: x.carte, h: x.h } } : { store: 'niveaux-cartes', supprimer: x.carte }, this.poser(avant), { store: 'seances', supprimer: 'derniere' },
      ], () => {
        if (x.h) this.suivis.set(x.carte, { id: x.carte, h: x.h }); else this.suivis.delete(x.carte);
        this.seances.set(avant.id, avant);
        this.derniere = null;
      });
      return avant;
    });
  }
  // « Terminer » : la séance ne se reprend plus. Sans aucune réponse, elle ne laisse aucune trace.
  terminer(id: string, ms = 0): Promise<Seance | null> {
    return this.seule(async () => {
      const s = this.seance(id);
      if (!s || s.fin !== null) return null;
      const ops: Op[] = [this.inchangee(s)];
      const n: Seance | null = s.faits ? { ...terminee(s, this.reste(s), this.d.horloge()), ms: s.ms + ms } : null;
      ops.push(n ? this.poser(n) : { store: 'seances', supprimer: id });
      await this.ecrire(ops, () => { if (n) this.seances.set(id, n); else this.seances.delete(id); });
      return n;
    });
  }
  // « Refaire les flashcards » a copié un historique dans la base, ou posé une ligne sans réponse (services/flashcards) : la mémoire suit.
  copier(ancienne: string, nouvelle: string): void {
    const s = this.suivis.get(ancienne);
    if (s) this.recevoir({ ...s, id: nouvelle });
  }
  recevoir(s: Suivi): void { this.suivis.set(s.id, s); }
}
