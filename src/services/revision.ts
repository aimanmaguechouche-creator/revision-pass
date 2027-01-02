// Révision des flashcards (étape 10) : une réponse = un seul bloc dans la base (niveau de la carte, place dans la séance, de quoi annuler).
// Fermer l'app à n'importe quel moment ne perd donc rien : ou la réponse est écrite avec la place, ou elle ne l'est pas du tout.
// Toutes les dépendances sont passées : testé sans navigateur.
import type { Carte, Paquet } from '../domain/flashcards';
import { idEclair } from '../domain/envoiAgenda';
import type { IdMatiere } from '../domain/matieres';
import { jourRevision, noter, vacancesLe, type Entree, type Intervalles, type Maitrise, type Plage, type Regles, type Suivi } from '../domain/revision';
import {
  apresReponse, aRefaire, clePartie, duChapitre, eclairDuJour, heuresDe, jourDeSeance, memeCible, moderne, paquetMatiere, partiesCommencees, place, restantes, terminee, tourSuivant, travailFini,
  aRelire, attendQcm, cartesDues, cartesFinies, duesAnatomie, duJ, entamee, PAUSE_MAX_MS, relectureCommencee, retours, relectureFinie, toutVu, type DonneesJ, type Cible, type Colle, type Derniere, type Etat, type EtatEclair, type Heures, type PaquetMatiere, type Place, type Seance,
} from '../domain/seance';
import { ErreurBase, type Op } from './base';

// Ce que le tableau de suivi (étape 12, services/tableau.ts) dit et écrit d'une séance de J. Le résultat du J part dans le même bloc que la fin de sa séance.
export interface DepartJ { m: IdMatiere; c: number | null; l: string; renfort: boolean; cartes: Carte[]; donnees: DonneesJ; gardes: Op[] } // gardes : la ligne et ses J n'ont pas changé
export interface EcritureJ { ops: Op[]; apres: () => void }
// Ce que les QCM disent au J : des questions ont été faites, et la note de 0 à 100 (absente : moins de 5 questions).
export interface NoteQcm { n?: number }
export interface LienTableau {
  depart: (j: string) => DepartJ | null; // null : ce J n'est pas à faire aujourd'hui
  etat: (s: Seance, jour: number) => 'a-faire' | 'passe' | 'supprime'; // passé : fait autrement, ou remplacé par le J suivant ; supprimé : le cours l'est
  finir: (s: Seance, jour: number, reponse?: Suivi, qcm?: NoteQcm) => EcritureJ | null; // `reponse` : celle qui s'écrit dans le même bloc
  annuler: (s: Seance) => EcritureJ | null; // null : plus possible
  anatomie: (jour: number) => Anatomie | null;
  recharger: () => Promise<void>;
}
// Les 15 min d'anatomie d'un jour ; `null` : pas de ligne. `cartes` : celles qui restent à faire.
export interface Anatomie { etat: 'a-faire' | 'encours' | 'fait'; min: number; cartes: string[] }
export interface DepsRevision {
  j?: () => LienTableau;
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
  colles?: (jour: number) => Colle[]; // les colles d'un jour (étape 13 bis)
  eclair: () => boolean; // fonction facultative (section 13.1)
  repos?: (jour: number) => boolean; // « Jour de repos » : pas de J éclair à commencer
  activite?: (seance: string) => { dernier: number; ms: number } | null; // les QCM ouverts de ce J : ma dernière action, et leur temps (étape 7)
  peutEcrire: () => boolean;
  horloge: () => number;
  nouvelId: () => string;
  notifier: () => void;
}
const lisible = (l: Record<string, unknown>): boolean => Array.isArray(l.h) && (l.h as unknown[]).every((e) => Array.isArray(e) && e.length >= 3 && e.every((x) => typeof x === 'number'));
const HEURE_MIN = 5; // minutes : un J très court reste visible dans Google Agenda
// `reste` : cartes encore à voir dans ce tour ; `revoir` : celles du tour suivant. `reste` vide et pas `revoir` : fin d'un tour.
export interface EnCours { seance: Seance; reste: string[]; revoir: string[]; place: Place; jour: number; j?: 'a-faire' | 'passe' | 'supprime' } // j : séance d'un J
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
    return { cartes: [...this.d.cartes().values()], suivis: new Map([...this.suivis].map(([id, s]) => [id, s.h])), seances: [...this.seances.values()].map((s) => this.montree(s)), visible: this.d.visible, ...(this.d.colles ? { colles: this.d.colles } : {}), paquets: this.d.paquets, vacances: this.d.vacances(), ...(this.d.ligneDe ? { ligneDe: this.d.ligneDe } : {}), ...(this.d.lignesCommencees ? { lignesCommencees: this.d.lignesCommencees() } : {}) };
  }
  historique = (carte: string): Entree[] => this.suivis.get(carte)?.h ?? [];
  revisee = (carte: string): boolean => this.historique(carte).length > 0;
  commencee = (m: IdMatiere, c: number, p: number): boolean => partiesCommencees(this.etat()).has(clePartie(m, c, p));
  regles = (): Regles => ({ intervalles: this.d.intervalles(), vacances: this.d.vacances() });
  aujourdhui = (): number => jourRevision(this.d.horloge());
  seance = (id: string): Seance | undefined => { const s = this.seances.get(id); return s && (typeof s.tour === 'number' ? s : moderne(s, this.etat())); };
  // Séance d'un chapitre : seulement ses cartes. Commencée quand deux fiches étaient réunies, elle ne garde que les siennes si je l'annule.
  private sienne(s: Seance): (c: Carte) => boolean {
    if (s.g === 'j') return (c) => c.etat === 'active'; // le contenu d'un J commencé ne change plus : ni avec la fiche, ni avec le niveau de détail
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
  // Toutes les séances à reprendre, la plus récente d'abord ; le J éclair a son propre bloc, un J et l'anatomie se reprennent dans l'onglet Planning.
  aReprendre(): EnCours[] {
    return [...this.seances.values()].filter((s) => s.fin === null && s.g !== 'eclair' && s.g !== 'j' && s.g !== 'anatomie').map((s) => this.voir(s.id)!).filter((x) => !this.perimee(x)).sort((a, b) => b.seance.dernier - a.seance.dernier);
  }
  voir(id: string): EnCours | null {
    const seance = this.seance(id);
    if (!seance) return null;
    const reste = this.reste(seance);
    const revoir = aRefaire(seance, { visible: this.sienne(seance) }, this.d.cartes());
    const jour = jourDeSeance({ ...seance, dernier: this.derniereAction(seance) }, this.d.horloge());
    return { seance, reste, revoir, place: place(seance, reste, revoir), jour, ...(seance.g === 'j' ? { j: this.d.j?.().etat(seance, jour) ?? 'supprime' as const } : {}) };
  }
  // Pendant les QCM d'un J, mes actions sont dans la séance de QCM.
  private derniereAction = (s: Seance): number => (attendQcm(s) ? Math.max(s.dernier, this.d.activite?.(s.id)?.dernier ?? 0) : s.dernier);
  // Le temps déjà passé sur un J ouvert, QCM compris.
  avecQcm = (s: Seance): Seance => (attendQcm(s) ? { ...s, ms: s.ms + (this.d.activite?.(s.id)?.ms ?? 0) } : s);
  // Séance ouverte d'un J, encore à faire.
  seanceJ(j: string): EnCours | null { return this.enCours({ g: 'j', m: 'bca', c: null, p: null, j }); }
  // Celles qui ne sont pas dans la liste du jour : J commencé avant 4 h, alors que le J suivant vient d'arriver.
  // Dans l'ordre où je les ai commencées : le même avant et après une réouverture (les identifiants des séances sont au hasard).
  seancesJ(): EnCours[] { return [...this.seances.values()].filter((s) => s.g === 'j' && s.fin === null).map((s) => this.voir(s.id)!).filter((x) => x.j === 'a-faire').sort((a, b) => a.seance.debut - b.seance.debut || a.seance.j!.localeCompare(b.seance.j!)); }
  enSommeil(s: Seance): boolean { return s.g === 'chapitre' && s.c !== null && (this.d.dort?.(s.m, s.c) ?? false); }
  // Un J dont le cours est supprimé attend sa restauration, tant que la corbeille le garde (30 jours).
  // L'anatomie de la veille ne se reprend jamais, même juste après 4 h : seul l'écran resté ouvert la finit.
  private perimee(x: EnCours): boolean { return x.seance.g === 'anatomie' && x.seance.jour !== this.aujourdhui() ? true : x.seance.g === 'j' ? x.j === 'passe' || (x.j === 'supprime' && this.d.horloge() - x.seance.dernier > 31 * 86_400_000) : (!x.reste.length && !x.revoir.length) || (x.seance.g !== 'chapitre' && x.jour !== x.seance.jour); }
  ouverteJ = (j: string): boolean => [...this.seances.values()].some((s) => s.g === 'j' && s.fin === null && s.j === j); // sans demander au tableau, qui s'en sert
  travailFini = (): ReturnType<typeof travailFini> => travailFini([...this.seances.values()], this.aujourdhui());
  // Pour Google Agenda : quand ce J a été fait dans le site, et les J éclair finis.
  heuresDuJ = (j: string, jour: number): Heures | null => { const l = [...this.seances.values()].filter((s) => s.g === 'j' && s.j === j).map((s) => this.heures(s, jour)).filter((x) => x !== null); return l.sort((a, b) => b.fin - a.fin)[0] ?? null; };
  // Séance en cours pour de vrai : ouverte, et ma dernière réponse a moins de 2 h. Quittée depuis plus longtemps, l'événement suit de nouveau le plan.
  enSeance = (objet: string): boolean => [...this.seances.values()].some((s) => s.fin === null && this.d.horloge() - this.derniereAction(s) < PAUSE_MAX_MS && (s.g === 'j' ? s.j === objet : s.g === 'eclair' && idEclair(s.jour) === objet));
  // Les cartes auxquelles j'ai répondu ce jour-là (accueil, étape 15).
  revuesLe = (jour: number): number => [...this.suivis.values()].filter((s) => s.h.some((x) => x[0] === jour)).length;
  eclairsFaits = (): { jour: number; m: IdMatiere; heures: Heures | null }[] => [...this.seances.values()].filter((s) => s.g === 'eclair' && s.fin !== null && !s.ab).map((s) => ({ jour: s.jour, m: s.m, heures: this.heures(s, s.jour) }));
  private heures = (s: Seance, jour: number): Heures | null => { const x = heuresDe(s, jour); return x && { debut: Math.min(x.debut, x.fin - HEURE_MIN), fin: x.fin }; };
  duesAnatomie = (jour = this.aujourdhui()): Carte[] => duesAnatomie(this.etat(), jour);
  // Les 15 min d'anatomie d'aujourd'hui : finies, ou à reprendre. Plus aucune carte à y faire (vues ailleurs entre-temps) : finies aussi.
  seanceAnatomie(): Anatomie | null {
    const l = [...this.seances.values()].filter((s) => s.g === 'anatomie' && s.jour === this.aujourdhui()).map((s): Anatomie => {
      const { reste, revoir } = this.voir(s.id)!;
      const cartes = s.fin === null ? [...reste, ...revoir] : [];
      return { etat: cartes.length ? 'encours' : s.faits ? 'fait' : 'a-faire', min: s.max!, cartes };
    });
    return l.find((x) => x.etat === 'fait') ?? l.find((x) => x.etat === 'encours') ?? null;
  }
  chapitre = (m: IdMatiere, c: number, p: number | null = null): Carte[] => duChapitre(this.etat(), m, c, p);
  // Combien de cartes à revoir aujourd'hui dans un chapitre, ou une partie (page du chapitre) : au niveau affiché, celles jamais vues à part. Lecture seule.
  duesChapitre = (m: IdMatiere, c: number, p: number | null = null, jour = this.aujourdhui()): number => cartesDues(this.etat(), this.chapitre(m, c, p), jour).length;
  // Et combien de cartes jamais vues, au même endroit. Lecture seule.
  nouvellesChapitre = (m: IdMatiere, c: number, p: number | null = null): number => this.chapitre(m, c, p).filter((x) => !this.revisee(x.id)).length;
  matiere = (m: IdMatiere, jour = this.aujourdhui()): PaquetMatiere => paquetMatiere(this.etat(), m, jour);
  eclair(jour = this.aujourdhui()): EtatEclair | { etat: 'desactive' | 'repos' } | { etat: 'encours'; m: IdMatiere; vue: EnCours } {
    if (!this.d.eclair()) return { etat: 'desactive' };
    if (jour === this.aujourdhui()) for (const s of this.seances.values()) if (s.g === 'eclair' && s.fin === null) { const vue = this.voir(s.id)!; if (!this.perimee(vue)) return { etat: 'encours', m: s.m, vue }; }
    const e = eclairDuJour(this.etat(), jour);
    return e.etat === 'pret' && this.d.repos?.(jour) ? { etat: 'repos' } : e;
  }
  // Pour les jours à venir du Planning : un J éclair chaque soir travaillé si demain en a un, et le jour où chaque carte revient. Lecture seule.
  suite(): { eclair: boolean; retours: { c: Carte; jour: number }[] } {
    const e = this.etat();
    return { eclair: this.d.eclair() && eclairDuJour({ ...e, vacances: [] }, this.aujourdhui() + 1).etat === 'pret', retours: retours(e) };
  }
  contenu(cible: Cible, jour = this.aujourdhui()): Carte[] {
    if (cible.g === 'chapitre') { const x = this.montree(cible); return this.chapitre(x.m, x.c!, x.p); }
    if (cible.g === 'j') return [];
    if (cible.g === 'anatomie') { const x = this.d.j?.().anatomie(jour); return x?.etat === 'a-faire' ? x.cartes.map((id) => this.d.cartes().get(id)!) : []; }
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
      await this.d.j?.().recharger();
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
    if (!entamee(s)) { ops.push({ store: 'seances', supprimer: s.id }); return () => void this.seances.delete(s.id); }
    const n: Seance = { ...terminee(s, ab ? [] : this.reste(s), s.dernier), ...(ab ? { ab: true as const } : {}) };
    ops.push(this.poser(n));
    return () => void this.seances.set(n.id, n);
  }

  commencer(cible: Cible): Promise<Seance | null> {
    return this.seule(async () => {
      const depart = cible.g === 'j' ? this.d.j?.().depart(cible.j!) ?? null : null;
      const cartes = depart ? duJ(this.etat(), depart.cartes, depart.renfort, depart.donnees.ct) : this.contenu(cible);
      const anatomie = cible.g === 'anatomie' ? this.d.j?.().anatomie(this.aujourdhui()) ?? null : null;
      if (cible.g === 'j' ? !depart : !cartes.length) return null;
      const e = cible.g === 'eclair' ? this.eclair() : null, veille = e?.etat === 'pret' && !!e.veille;
      const t = this.d.horloge();
      const s: Seance = { id: this.d.nouvelId(), g: cible.g, m: cible.m, c: this.montree(cible).c, p: cible.p, jour: jourRevision(t), debut: t, dernier: t, file: cartes.map((c) => c.id), revoir: [], faits: 0, tour: 1, vus: 0, niv: [0, 0, 0, 0], ms: 0, fin: null, ...(veille ? { vc: true as const } : {}), ...(depart ? { m: depart.m, c: depart.c, l: depart.l, j: cible.j!, ...depart.donnees, tous: cartes.map((c) => c.id) } : {}), ...(anatomie ? { max: anatomie.min } : {}) };
      const ops: Op[] = depart ? [...depart.gardes] : [];
      const apres: (() => void)[] = [];
      // La même séance encore ouverte, et celles qu'on ne peut plus reprendre, se ferment. Un J éclair d'un autre soir n'est pas « terminé ».
      for (const x of this.seances.values()) {
        if (x.fin !== null || this.enSommeil(x)) continue; // gardée ouverte : elle se reprendra si je reviens à cette version
        const vue = this.voir(x.id)!;
        if (this.memeSeance(x, cible) || this.perimee(vue) || (depart && x.l === depart.l)) apres.push(this.cloturer(vue.seance, ops, x.g === 'eclair'));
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
      if (!vue || vue.seance.fin !== null || vue.reste[0] !== carte || !this.jouable(vue)) return null;
      const s = vue.seance;
      const suivi = this.suivis.get(carte) ?? null;
      const n = this.apresCartes(s, apresReponse(s, vue, niveau, { maintenant: this.d.horloge(), jour: vue.jour, ms: s.ms + ms }));
      const h = noter(suivi?.h ?? [], vue.jour, niveau, this.regles());
      const nouveau: Suivi = { id: carte, h };
      const j = this.finJ(n, vue, nouveau);
      const derniere: Derniere = { id: 'derniere', seance: id, carte, niveau, h: suivi?.h ?? null, avant: s };
      await this.ecrire([
        this.inchangee(s), { store: 'niveaux-cartes', id: carte, attendu: suivi as unknown as Record<string, unknown> | null },
        { store: 'niveaux-cartes', put: nouveau as unknown as Record<string, unknown> }, this.poser(n), { store: 'seances', put: derniere as unknown as Record<string, unknown> }, ...j.ops,
      ], () => { j.apres(); this.suivis.set(carte, nouveau); this.seances.set(id, n); this.derniere = derniere; });
      return n;
    });
  }
  private jouable = (x: EnCours): boolean => (x.seance.g === 'anatomie' ? x.jour === x.seance.jour : x.seance.g !== 'j' || (x.j === 'a-faire' && !aRelire(x.seance)));
  private apresCartes = (s: Seance, n: Seance): Seance => (n.fin !== null && s.qs?.length ? cartesFinies(s, n, n.fin) : n);
  // Séance de J qui vient de finir : le J est fait dans le même bloc. Refusé plutôt que fini sans son J.
  private finJ(n: Seance, { seance: { tous, qs }, jour }: EnCours, reponse?: Suivi, qcm?: NoteQcm): EcritureJ {
    if (n.g !== 'j' || n.fin === null) return { ops: [], apres: () => undefined };
    const j = this.d.j?.().finir({ ...n, ...(tous ? { tous } : {}), ...(qs ? { qs } : {}) }, jour, reponse, qcm);
    if (!j) throw new ErreurBase('modifie', CHANGE_AILLEURS);
    return j;
  }
  // Relecture de la fiche : « Relire la fiche », puis « Fait ». Sans carte, elle finit le J.
  relire(id: string, ms = 0): Promise<Seance | null> { return this.relecture(id, (s, t) => (s.rl!.d === null ? { ...relectureCommencee(s, t), ms: s.ms + ms } : null)); }
  relu(id: string): Promise<Seance | null> { return this.relecture(id, relectureFinie); }
  private relecture(id: string, f: (s: Seance, t: number) => Seance | null): Promise<Seance | null> {
    return this.seule(async () => {
      const vue = this.voir(id);
      if (!vue || vue.j !== 'a-faire' || !aRelire(vue.seance)) return null;
      const t = this.d.horloge();
      const s = f({ ...vue.seance, jour: vue.jour }, t);
      if (!s) return null;
      const n = s.rl!.f && !s.tous?.length ? this.apresCartes(s, terminee(s, [], t)) : s;
      const j = this.finJ(n, vue);
      await this.ecrire([this.inchangee(vue.seance), this.poser(n), ...j.ops], () => { j.apres(); this.seances.set(id, n); });
      return n;
    });
  }
  // « Terminer », puis « Oui » à « Compter ce J comme fait ? » : seulement quand toutes ses cartes ont été vues au moins une fois.
  terminerJ(id: string, ms = 0): Promise<Seance | null> {
    return this.seule(async () => {
      const vue = this.voir(id);
      if (!vue || vue.seance.fin !== null || !this.jouable(vue) || !toutVu(vue.seance, vue.reste)) return null;
      const n: Seance = { ...terminee(vue.seance, [], this.d.horloge()), ms: vue.seance.ms + ms };
      const j = this.finJ(n, vue);
      await this.ecrire([this.inchangee(vue.seance), this.poser(n), ...j.ops], () => { j.apres(); this.seances.set(id, n); });
      return n;
    });
  }
  // Passer aux QCM sans refaire les cartes ratées : toutes ont été vues au moins une fois.
  passerAuxQcm(id: string, ms = 0): Promise<Seance | null> {
    return this.seule(async () => {
      const vue = this.voir(id), s = vue?.seance;
      if (!vue || !s || s.fin !== null || attendQcm(s) || !s.qs?.length || !this.jouable(vue) || !toutVu(s, vue.reste)) return null;
      const n: Seance = { ...cartesFinies(s, { ...s, file: [], revoir: [] }, this.d.horloge()), ms: s.ms + ms };
      await this.ecrire([this.inchangee(s), this.poser(n)], () => void this.seances.set(id, n));
      return n;
    });
  }
  // « Terminer » les QCM d'un J : ses réponses, sa séance et le J s'écrivent dans le même bloc (`ecrire`, services/qcmDuJ.ts). `null` : ce J n'est plus à
  // faire (noté autrement, ou remplacé par le suivant).
  finirQcm(id: string, ecrire: (faire: (qcm: NoteQcm | null, ms: number) => Op[]) => Promise<boolean>): Promise<Seance | null> {
    return this.seule(async () => {
      const vue = this.voir(id);
      if (!vue || !attendQcm(vue.seance) || vue.j !== 'a-faire') return null;
      let n: Seance | null = null, j: EcritureJ | null = null;
      const fait = await ecrire((qcm, ms) => {
        const t = this.d.horloge();
        n = terminee({ ...vue.seance, jour: vue.jour, dernier: t, ms: vue.seance.ms + ms }, [], t);
        j = this.finJ(n, { ...vue, seance: vue.seance }, undefined, qcm ?? undefined);
        return [this.inchangee(vue.seance), this.poser(n), ...j.ops];
      });
      if (!fait || !n) return null;
      (j as EcritureJ | null)?.apres();
      this.seances.set(id, n);
      this.version++;
      this.d.notifier();
      return n;
    });
  }
  // « Refaire les … cartes », à la fin d'un tour. `tour` : celui affiché ; un second appui, ou un écran dépassé, ne change rien. La dernière
  // réponse reste annulable : elle ramène à la fin du tour d'avant.
  refaire(id: string, tour: number, ms = 0): Promise<Seance | null> {
    return this.seule(async () => {
      const vue = this.voir(id);
      if (!vue || vue.seance.fin !== null || vue.seance.tour !== tour || vue.reste.length || !vue.revoir.length || !this.jouable(vue)) return null;
      const n = this.apresCartes(vue.seance, tourSuivant(vue.seance, vue.revoir, { maintenant: this.d.horloge(), ms: vue.seance.ms + ms }));
      const j = this.finJ(n, vue);
      await this.ecrire([this.inchangee(vue.seance), this.poser(n), ...j.ops], () => { j.apres(); this.seances.set(id, n); });
      return n;
    });
  }
  // La dernière réponse peut être annulée tant que sa carte existe, même après la fin de la séance ou une réouverture de l'app.
  annulable(): Derniere | null {
    const c = this.derniere && this.d.cartes().get(this.derniere.carte);
    const s = this.derniere && this.seances.get(this.derniere.seance);
    if (!c || c.etat !== 'active' || !s || (s.cf !== undefined && s.fin !== null)) return null; // J fini par ses QCM : il s'annule depuis le Planning, mes réponses restent
    return (s.g === 'j' ? this.d.j?.().annuler(s) : !this.d.dort?.(c.matiere, c.chapitre)) ? this.derniere : null;
  }
  // Remet ensemble le niveau, la date (tous deux dans l'historique) et la place dans la séance. Le temps passé, lui, reste compté.
  annuler(ms = 0): Promise<Seance | null> {
    return this.seule(async () => {
      const x = this.annulable();
      if (!x) return null;
      const actuelle = this.seances.get(x.seance)!;
      const avant: Seance = { ...x.avant, ms: actuelle.ms + ms };
      const suivi = this.suivis.get(x.carte) ?? null;
      const j = actuelle.g === 'j' ? this.d.j!().annuler(actuelle)! : null; // le J fait par cette séance redevient à faire, dans le même bloc
      await this.ecrire([
        ...(j?.ops ?? []), this.inchangee(actuelle), { store: 'niveaux-cartes', id: x.carte, attendu: suivi as unknown as Record<string, unknown> | null },
        x.h ? { store: 'niveaux-cartes', put: { id: x.carte, h: x.h } } : { store: 'niveaux-cartes', supprimer: x.carte }, this.poser(avant), { store: 'seances', supprimer: 'derniere' },
      ], () => {
        j?.apres();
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
      if (!s || s.fin !== null || (s.g === 'j' && entamee(s))) return null; // un J commencé reste commencé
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
