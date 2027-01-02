import type { Question } from '../domain/questions';
// Tableau de suivi (étape 12) : le seul service qui écrit les lignes et les J. Une action = un seul bloc dans la base (la ligne, ses J et la demande de
// flashcards ensemble), refusé si les données ont changé ailleurs. Rien d'autre que ce qui a eu lieu n'est enregistré : dates, retards, renforts et pages
// retrouvées dans une nouvelle fiche sont recalculés à chaque lecture. Toutes les dépendances sont passées : testé sans navigateur.
import type { Chapitre, FichierSuivi } from '../domain/chapitres';
import type { Carte } from '../domain/flashcards';
import { matiere, MATIERES, type IdMatiere } from '../domain/matieres';
import {
  annulerDernier, attendFiche, avecDepart, departJ, estAnatomie, peutQuandMeme, refusees, comparerEntrees, type Confirmation, estRenfort, CARTES_MAX, dateJ, DERNIER_TOUR, dernierFait, etatLigne, finirJ, finirRenfort, jourSemaine, listeDuJour, minuteDuJour, reponsesPassees, SECONDES_PAR_CARTE,
  contenuPour, CONTENU_RENFORT, dureeJ, idJ, idRenfort, type ReglesJ, type Mesure, type Contenu,
  scoreLigne, type Difficulte, type Entree, type EtatLigne, type Horaire, type JourJ, type Ligne, type Longueur, type Ouvert, type PagesLigne, type Photo, type Rang, type Reponses, type Ressenti,
} from '../domain/methodeJ';
import { equilibrer, SANS_CHOIX, type Choix, type Essai, type JourneePlacee } from '../domain/equilibre';
import { avancerAvantRepos } from '../domain/repos';
import { fraicheur, lireIdJ, prevision, relecturePrevue, scoreChapitre, TEMPS_MAX, type Fraicheur, type JourMesure } from '../domain/faireJ';
import { cartesDesLignes, pagesDe, recaler, situerLignes, suitePages, type Etendue, type PageSuite, type Situation, type VuePages } from '../domain/pagesLigne';
import { avecPlus, dureeAvecQcm } from '../domain/choixJ';
import { attendusDe, choixDeCote, cleDuPlan, creneauDuSoir, enAttente, encoreJuste, entreePrevue, idPlan, joursAvecJ0Reporte, modeDuPlan, planDuJour, reserveJ0, resteDuPlan, retardDesDimanches, seancesApresRepos, seancesPrevues, suiteDuJ0, supposerFait, toutesPrevues, type Attente, type ModeChoix, type OptionsPlan, type Place, type Plan, type PlanGarde, type Relire } from '../domain/placement';
import { rangsVus, type Vu } from '../domain/placeQuestion';
import { repartir, type Ailleurs, type JourSource, type Repartition } from '../domain/repartition';
import { estFerie, jourPlagesLe, occupation, plagesDuJour, tempsUtile, type Bloc, type Journee, type ReglagesPlages } from '../domain/plages';
import { isoDe, jourRevision, vacancesLe, type Entree as Note, type Plage, type Suivi } from '../domain/revision';
import { cartesEndormies, lettresDesTitres, lireEndormies, opsRestaurerLigne, opsSupprimerLigne, REGLAGE_ENDORMIES, type LigneSupprimee, type PagesEndormies } from '../domain/tableau';
import { memeTitre, ressemblance, titreIdentique } from '../domain/versions';
import { sansPartie } from '../domain/prevus';
import { tempsJ, nbTours, type Seance } from '../domain/seance';
import { ErreurBase, type Op } from './base';
import type { Anatomie, DepartJ, EcritureJ, LienTableau } from './revision';

const corrige = ({ sr: _, ...j }: JourJ, minutes: number): JourJ => ({ ...j, ms: minutes * 60_000 });
// Les questions d'un J (étape 7), choisies par services/choixQcm.ts. Absentes (tant que les QCM ne sont pas lus) : les J se font sans questions.
export interface QuestionsJ {
  choisir: (l: Ligne, r: Rang, x: { prev: number; cartes: number; relecture: boolean }) => Question[];
  jeu: (l: Ligne, r: Rang, x: { prev: number; cartes: number; relecture: boolean }) => string[];
  note: (c: Chapitre) => { t: number; n: number } | null; // la dernière séance libre de 5 questions ou plus
  travail: (c: Chapitre) => number[];
  heureDuJ: (j: string, jour: number) => number | null;
}
export interface DepsTableau {
  questions?: () => QuestionsJ | null;
  lire: (magasin: 'lignes' | 'jours' | 'corbeille' | 'placements') => Promise<Record<string, unknown>[]>;
  lireReglage: (id: string) => Promise<unknown>;
  ecrire: (ops: Op[]) => Promise<void>;
  enFile: <T>(f: () => Promise<T>) => Promise<T>; // la file des réglages : `lignes-supprimees` est relu puis écrit sans rien écraser
  fichiers: () => FichierSuivi[];
  chapitres: () => Chapitre[];
  trouver: (m: IdMatiere, numero: number) => Chapitre | undefined; // le chapitre montré pour un numéro gardé dans une ligne
  numeroPour: (m: IdMatiere, montre: number, edition: string | null) => number; // et l'inverse
  aChoisir: (c: Chapitre) => boolean; // biostatistique : aucune fiche principale cochée
  cartes: () => ReadonlyMap<string, Carte>;
  versionCartes: () => number; // change à chaque carte écrite ou relue : la liste garde parfois le même objet
  affichee: (c: Carte) => boolean; // active, au niveau de détail affiché, version du cours choisie
  historique: (carte: string) => Note[];
  dues: (m: IdMatiere, jour: number) => Carte[];
  anatomie?: { minutes: () => number; dues: (jour: number) => Carte[]; seance: () => Anatomie | null }; // les 15 min d'anatomie : durée réglée (0 : désactivée), cartes à revoir des 3 anatomies, séance d'aujourd'hui
  eclair: (jour: number) => boolean; // un J éclair prend encore 20 minutes ce jour-là
  suite?: () => { eclair: boolean; retours: { c: Carte; jour: number }[] }; // les jours à venir : un J éclair chaque soir, et le jour où chaque carte révisée revient
  vacances: () => Plage[];
  pause: () => Plage[]; // pause pédagogique : pas de limite de rattrapage
  plages: () => ReglagesPlages; // mes horaires
  journee: (jour: number) => Journee; // « Occupé », « C'est fini », fin des cours du matin, « Placer ce soir »
  agenda?: (jour: number) => Bloc[]; // ce qui bloque dans Google Agenda, en lecture seule
  garder?: (p: PlanGarde) => void; // le plan du jour, pour le retrouver à la prochaine ouverture (recréable, jamais sauvegardé)
  pret?: () => boolean; // cours et cartes lus : avant, un plan serait faux et remplacerait le bon
  limite: () => number;
  regles?: () => ReglesJ; // durées et seuils réglés
  commence?: (id: string) => { ct: Contenu; prev: number; ouvert?: Ouvert } | null; // séance de J ouverte
  equilibre?: () => boolean; // interrupteur « Équilibrer les fins de journée »
  ouverte?: (id: string) => boolean; // une séance de ce J est ouverte
  questionsOuvertes?: (id: string) => number | undefined; // séance de J ouverte : combien de questions lui ont été données ; absent : aucune séance
  travail?: () => OptionsPlan['travail']; // ce que je viens de finir dans le site, pour la pause du J suivant ; un J fait ailleurs n'a pas d'heure
  prevus?: { version: () => unknown; lignes: (reelles: Ligne[], auj: number) => Ligne[]; couvert: (jour: number) => boolean }; // J prévus des CM importés (domain/prevus.ts)
  preparer: (c: Chapitre, ligne: string, pages: PagesLigne[], depart?: Op | null) => Op | null; // demande de flashcards, à écrire avec la ligne
  oublier: (c: Chapitre, ligne: string, pages: PagesLigne[], gardees?: PagesLigne[]) => Op | null;
  pasEcrites: (c: Chapitre) => (fichier: string, md5: string | null, page: number) => boolean;
  seulGeneration: <T>(f: () => Promise<T>) => Promise<T>; // jamais en même temps qu'une écriture du générateur : l'une effacerait l'autre
  lancer: (c: Chapitre) => void;
  peutEcrire: () => boolean;
  horloge: () => number;
  notifier: () => void;
}
export interface NouvelleLigne { id: string; m: IdMatiere; chapitre: Chapitre | null; titre: string; j0: number; plage: Etendue | null; pagesVues?: PagesLigne[]; dif: Difficulte; long: Longueur; fin?: number | null; reponses?: Reponses; conf?: Confirmation; cree?: number } // `fin` : heure de fin du CM ; `pagesVues` : celles que l'écran montrait
export interface VueLigne { ligne: Ligne; chapitre: Chapitre | undefined; pages: VuePages; etat: EtatLigne; cartes: Photo | null; fraicheur: Fraicheur | null }
export const CHANGE = 'Tes données ont changé entre-temps : rien n\'a été enregistré. Vérifie, puis recommence.';
const SANS_PAGES: VuePages = { etat: 'sans', plage: null, pages: [], proposition: null, exacte: false };
const enregistrement = (x: object): Record<string, unknown> => x as Record<string, unknown>;
const placee = (p: Plan, genre: Place['genre']): boolean => p.places.some((x) => x.genre === genre);
export type EntreePlacee = Entree & { place: Place };
export interface ListeJour {
  aujourdhui: EntreePlacee[]; // dans l'ordre des heures
  prevus: EntreePlacee[]; // J prévus de mes cours importés, pas encore ajoutés : leur temps est réservé, rien à valider
  prevusSansPlace: Entree[];
  sansPlace: Entree[]; // pas de place ce jour-là, dans l'ordre de priorité : il est à un autre jour (`ailleurs`)
  ailleurs: ReadonlyMap<string, Ailleurs>; // où est chaque J du plan entier ; absent : nulle part avant le 19 avril (« Simuler une date » : pas calculé)
  repousses: Entree[]; // repoussés à demain, pour finir moins tard aujourd'hui
  notables: Entree[]; // avancés plus tôt dans la journée, sans heure maintenant : encore à noter si je les ai faits
  facultatif: Entree[]; // vacances ou jour de repos : rien n'est obligatoire
  vacances: boolean;
  repos: boolean; // « Jour de repos » : la journée est vide
  places: Place[]; // tout le plan : J, cartes, anatomie, J éclair, réserve
  utile: number; // minutes de travail possibles d'ici la fin de mes plages
  rattrapage: number; // déjà fait compris
  retires: { cartes: number; anatomie: number; eclair: number };
  limite: number | null;
  anatomie: Anatomie | null;
  ceSoir: Record<string, number>; // J0 sans place : l'heure possible ce soir
  manque: Manque;
  aRevoir: IdMatiere[]; // les matières des « cartes à revoir », sans celles qui sont dans un J ou dans les minutes d'anatomie
}
// Ce qui n'a pas trouvé de place ce jour-là, dit à l'écran : des minutes de cartes à revoir, le J éclair.
export interface Manque { cartes: number; eclair: boolean; relire?: true } // relire : aucun créneau libre pour « Relire le CM d'anatomie »
// Un jour d'après demain : les mêmes heures exactes. `partis` : prévus ce jour-là, passés à un autre (`ailleurs`) ; `reste` : aucune place avant le 19 avril.
export interface JourAVenir { places: { prevue: Entree; debut: number; fin: number }[]; autres: Place[]; manque: Manque; partis: Entree[]; reste: Entree[]; ailleurs: ReadonlyMap<string, Ailleurs> }
interface Preparation { tous: Entree[]; attendent: Entree[]; o: OptionsPlan; repousses: Entree[]; notables: Entree[]; vacances: boolean; repos: boolean; facultatif: Entree[]; rattrape: number; limite: number | null; anatomie: Anatomie | null; revoir: (sansPlace: ReadonlySet<string>) => IdMatiere[] }
interface VueChapitre { suite: PageSuite[]; situation: Situation; ligneDe: Map<string, string>; endormies: Set<string> }

const AUCUNE: Ligne[] = [];
export class Tableau {
  private lignes = new Map<string, Ligne>();
  private jours = new Map<string, JourJ[]>();
  private endormies: PagesEndormies[] = [];
  charge = false;
  version = 0;
  private occupe = false;
  private plan: PlanGarde | null = null; // celui d'aujourd'hui
  private deplaces: Record<string, number> = {}; // le jour donné à chaque J qui a changé de jour : gardé avec le plan, donc stable d'une ouverture à l'autre
  private entier: { cle: string; r: Repartition } | null = null; // le plan de tous les jours, refait seulement si quelque chose a changé
  private essai: { jour: number; choix: Choix } | null = null; // le choix en train d'être essayé pour ce jour-là (équilibrage, veille d'un repos), sinon celui du plan gardé
  private cache: { cles: unknown[]; chapitres: Map<string, VueChapitre>; duChapitre: Map<string, Carte[]> } | null = null;
  constructor(private d: DepsTableau) {}

  async recharger(): Promise<void> {
    const [lignes, jours, endormies] = [await this.d.lire('lignes'), await this.d.lire('jours'), await this.d.lireReglage(REGLAGE_ENDORMIES)];
    this.lignes = new Map((lignes as unknown as Ligne[]).filter((l) => typeof l.j0 === 'number' && Array.isArray(l.pages)).map((l) => [l.id, l]));
    this.jours = new Map();
    for (const j of jours as unknown as JourJ[]) this.jours.set(j.ligne, [...(this.jours.get(j.ligne) ?? []), j]);
    this.endormies = lireEndormies(endormies);
    const plans = ((await this.d.lire('placements')) as unknown as PlanGarde[]).filter((p) => typeof p.id === 'string' && p.id.startsWith('plan:') && Array.isArray(p.places) && Array.isArray(p.attendus) && Array.isArray(p.sansPlace));
    this.plan = plans.find((p) => p.id === idPlan(this.aujourdhui())) ?? null;
    this.deplaces = { ...plans.sort((x, y) => x.jour - y.jour).at(-1)?.deplaces }; // celui d'hier compris : un J mis à demain y reste
    this.charge = true;
    this.change();
  }
  private change(): void { this.version++; this.cache = null; }

  // ---- lecture ---------------------------------------------------------------------------------------------------------------------------
  aujourdhui = (): number => jourRevision(this.d.horloge());
  // Le plan les demande des milliers de fois : triées une seule fois par changement. Une copie à chaque appel, l'appelant peut la modifier.
  private triees: { version: number; de: unknown; lignes: Ligne[] } | null = null;
  toutes = (): Ligne[] => {
    if (this.triees?.version !== this.version || this.triees.de !== this.lignes) this.triees = { version: this.version, de: this.lignes, lignes: [...this.lignes.values()].sort((a, b) => a.j0 - b.j0 || a.cree - b.cree || a.id.localeCompare(b.id)) };
    return [...this.triees.lignes];
  };
  // Pour le plan seulement : mes cours, et les cours importés que je n'ai pas encore ajoutés. Partout ailleurs, `toutes` : un J prévu ne se commence pas, ne
  // se note pas, n'est pas compté en retard et n'a pas de carte.
  private sansPrevus = false; // « Simuler une date » : seulement mes vrais cours
  private prevues: { cles: unknown[]; lignes: Ligne[] } | null = null;
  private lignesPrevues(): Ligne[] {
    if (!this.d.prevus || this.sansPrevus) return AUCUNE;
    const cles = [this.version, this.aujourdhui(), this.d.prevus.version(), this.d.chapitres()];
    if (!this.prevues || cles.some((x, i) => x !== this.prevues!.cles[i])) this.prevues = { cles, lignes: this.d.prevus.lignes(this.toutes(), this.aujourdhui()) };
    return this.prevues.lignes;
  }
  private lignesDuPlan = (): Ligne[] => { const l = this.lignesPrevues(); return l.length ? [...this.toutes(), ...l] : this.toutes(); };
  ligne = (id: string): Ligne | undefined => this.lignes.get(id);
  joursDe = (id: string): JourJ[] => this.jours.get(id) ?? [];
  chapitreDe = (l: Pick<Ligne, 'm' | 'c'>): Chapitre | undefined => (l.c === null ? undefined : this.d.trouver(l.m, l.c));
  // Le titre à l'écran et dans Google Agenda ; deux CM au même titre, J prévus compris : leur lettre (domain/tableau.ts). Jamais pour comparer ni enregistrer.
  private lettres: { cles: unknown[]; de: Map<string, string> } | null = null;
  titreDe = (l: Ligne): string => this.chapitreDe(l)?.titre ?? l.titre;
  lettreDe(l: Ligne): string | undefined {
    const cles = [this.version, this.lignesPrevues(), this.d.chapitres()];
    if (!this.lettres || cles.some((x, i) => x !== this.lettres!.cles[i])) this.lettres = { cles, de: lettresDesTitres(this.lignesDuPlan(), this.titreDe) };
    return this.lettres.de.get(l.id);
  }
  nomDe = (l: Ligne): string => { const x = this.lettreDe(l); return `${this.titreDe(l)}${x ? ` · ${x}` : ''}`; };
  lignesDuChapitre = (c: Chapitre): Ligne[] => this.toutes().filter((l) => l.m === c.matiere && this.chapitreDe(l)?.cle === c.cle);
  // Tout ce qui dépend des fiches et des cartes, chapitre par chapitre, recalculé seulement quand quelque chose a changé.
  private memoire(): NonNullable<typeof this.cache> {
    const cles = [this.d.chapitres(), this.d.fichiers(), this.d.cartes(), this.d.versionCartes()];
    if (this.cache && cles.every((x, i) => x === this.cache!.cles[i])) return this.cache;
    const duChapitre = new Map<string, Carte[]>();
    for (const c of this.d.cartes().values()) { const k = `${c.matiere}:${c.chapitre}`; const l = duChapitre.get(k); if (l) l.push(c); else duChapitre.set(k, [c]); }
    return (this.cache = { cles, chapitres: new Map(), duChapitre });
  }
  private cartesDuChapitre = (c: Chapitre): Carte[] => this.memoire().duChapitre.get(c.cle) ?? [];
  vueChapitre(c: Chapitre): VueChapitre {
    const m = this.memoire();
    let v = m.chapitres.get(c.cle);
    if (!v) {
      const fichiers = this.d.fichiers();
      const lignes = this.lignesDuChapitre(c);
      const suite = suitePages(c, fichiers);
      const situation = situerLignes(lignes, suite, fichiers);
      const cartes = this.cartesDuChapitre(c);
      const ligneDe = cartesDesLignes(cartes, lignes, situation.vues, suite, fichiers);
      const siennes = this.endormies.filter((x) => x.m === c.matiere && this.chapitreDe({ m: x.m, c: x.c })?.cle === c.cle);
      v = { suite, situation, ligneDe, endormies: cartesEndormies(cartes, siennes, ligneDe, c, fichiers) };
      m.chapitres.set(c.cle, v);
    }
    return v;
  }
  private vueDe(c: Carte): VueChapitre | null {
    if (!this.lignes.size && !this.endormies.length) return null;
    const x = this.d.chapitres().find((y) => y.matiere === c.matiere && y.numero === c.chapitre);
    return x ? this.vueChapitre(x) : null;
  }
  // Carte dont la ligne a été supprimée : en sommeil, jamais effacée.
  endormie = (c: Carte): boolean => this.endormies.length > 0 && !!this.vueDe(c)?.endormies.has(c.id);
  ligneDe = (c: Carte): string | null => this.vueDe(c)?.ligneDe.get(c.id) ?? null;
  commencees = (): Set<string> => new Set([...this.jours].filter(([, l]) => l.some((j) => j.r === 0 && j.etat === 'fait')).map(([id]) => id));
  pages = (l: Ligne): VuePages => { const c = this.chapitreDe(l); return (c && this.vueChapitre(c).situation.vues.get(l.id)) ?? (l.pages.length ? { ...SANS_PAGES, etat: 'ok', pages: l.pages } : SANS_PAGES); };
  // Ce que j'ai déjà vu d'un chapitre (étape 7, domain/placeQuestion.ts) : les pages des cours dont le J0 est fait, et de ceux de `avec` (le J que je fais).
  vuDuChapitre(c: Chapitre, avec: ReadonlySet<string> = new Set()): Vu & { suite: PageSuite[]; commencees: string[] } {
    const auj = this.aujourdhui(), faites = this.commencees(), lignes = this.lignesDuChapitre(c), { suite, situation } = this.vueChapitre(c);
    const vues = lignes.filter((l) => faites.has(l.id) || avec.has(l.id)), titre = (t: string): string => sansPartie(t);
    // Un CM dont le J0 n'est pas encore fait, ou prévu dans l'emploi du temps importé : la suite du chapitre est à venir.
    const prevu = lignes.some((l) => !vues.includes(l)) || this.lignesPrevues().some((l) => l.m === c.matiere && (memeTitre(titre(l.titre), c.titre) || ressemblance(titre(l.titre), c.titre) >= 0.5));
    return { rangs: rangsVus(vues.map((l) => situation.vues.get(l.id)?.plage ?? null)), nb: suite.length, incomplete: c.incomplete, dernierCm: vues.length ? Math.max(...vues.map((l) => l.j0)) : null, prevu, auj, suite, commencees: vues.map((l) => l.id) };
  }
  // Pour le générateur : les pages de ces lignes dans la fiche montrée.
  pagesDesLignes = (ids: string[]): PagesLigne[] => ids.flatMap((id) => { const l = this.lignes.get(id); if (!l) return []; const v = this.pages(l); return v.etat === 'a-verifier' ? [] : v.pages; }); // à vérifier : aucune, ma réponse d'abord
  duJour = (ids: string[]): boolean => ids.some((id) => { const l = this.lignes.get(id); return !!l && departJ(l) === this.aujourdhui(); });
  cartesDe(l: Ligne): Carte[] {
    const c = this.chapitreDe(l);
    if (!c) return [];
    const { ligneDe } = this.vueChapitre(c);
    return this.cartesDuChapitre(c).filter((x) => ligneDe.get(x.id) === l.id && this.d.affichee(x));
  }
  // La photo des cartes de la ligne, un jour donné : maîtrisées (niveau 3 ou 4) sur affichées. Une carte jamais vue compte comme non maîtrisée. Pour un jour
  // passé, les niveaux de ce jour-là ; aucune carte vue à cette date : elles n'y étaient pas encore, pas de photo.
  private photo(cartes: Carte[], jour: number, reponse?: Suivi): Photo | null {
    if (!cartes.length) return null;
    const niveaux = cartes.map((c) => (c.id === reponse?.id ? reponse.h : this.d.historique(c.id)).filter((e) => e[0] <= jour).at(-1)?.[1] ?? null);
    if (jour < this.aujourdhui() && niveaux.every((n) => n === null)) return null;
    return [niveaux.filter((n) => n !== null && n >= 3).length, cartes.length];
  }
  vue(l: Ligne, jour = this.aujourdhui()): VueLigne {
    const cartes = this.cartesDe(l), jours = this.joursDe(l.id), c = this.chapitreDe(l), travail = (c && this.d.questions?.()?.travail(c)) ?? []; // une séance libre compte pour tous les cours du chapitre déjà vus
    return { ligne: l, chapitre: this.chapitreDe(l), pages: this.pages(l), etat: this.etat(l, jour), cartes: this.photo(cartes, this.aujourdhui()), fraicheur: fraicheur(jours, cartes.map((c) => this.d.historique(c.id)), jour, this.d.vacances(), travail) };
  }
  // Les J d'une ligne, pour calculer son score : sa note est celle de ses QCM les plus récents, dans un J ou dans une séance libre. Rien n'est écrit : le J passé
  // garde la sienne. Sans séance libre plus récente, ce sont les J tels quels.
  private notees = (id: string): JourJ[] => {
    const jours = this.joursDe(id), x = this.d.questions?.(), l = x && jours.length ? this.lignes.get(id) : undefined, c = l && this.chapitreDe(l), libre = c && x!.note(c);
    if (!libre) return jours;
    const avec = jours.filter((j) => j.etat === 'fait' && !estRenfort(j) && typeof j.n === 'number').sort((a, b) => a.r - b.r).at(-1), jourLibre = jourRevision(libre.t);
    if (avec && (avec.d > jourLibre || (avec.d === jourLibre && (x!.heureDuJ(avec.id, avec.d) ?? 0) >= libre.t))) return jours;
    const der = avec ?? dernierFait(jours);
    return der ? jours.map((j) => (j === der ? { ...j, n: libre.n } : j)) : jours;
  };
  joursAvecNote = (): string[] => [...this.jours.values()].flat().filter((j) => typeof j.n === 'number').map((j) => j.id);
  contexte = (): object => this.jours; // les J du moment : les vrais, ou ceux d'une supposition du plan
  etatDe = (l: Ligne): EtatLigne => this.etat(l);
  rangsDe = (l: Ligne): number[] => { const c = this.chapitreDe(l), p = c && this.vueChapitre(c).situation.vues.get(l.id)?.plage; return p ? [...rangsVus([p])] : []; };
  regles = (): ReglesJ | undefined => this.d.regles?.();
  dureeDe = (l: Ligne, r: Rang, ct: Contenu): number => dureeJ(l, r, ct, ct === 'court' ? this.cartes4(l) : 0, this.d.regles?.());
  // La durée prévue d'un J, partout (plan, écrans, agenda, séance) : la durée réglée, ou celle que demandent ses cartes et ses questions (domain/choixJ.ts).
  // `questions` : celles fixées au départ du J ; absent : celles que le site choisirait maintenant.
  private dureeDuJ = (l: Ligne, r: Rang, ct: Contenu, questions?: number): number => {
    const reglee = this.dureeDe(l, r, ct), titre = this.chapitreDe(l)?.titre ?? l.titre;
    if (l.prevu || r === 0 || !avecPlus(l.m, titre)) return reglee;
    const cartes = this.cartesDe(l).length;
    return dureeAvecQcm(l.m, r, { reglee, cartes, relecture: relecturePrevue(r, false, ct, cartes), titre, questions: questions ?? this.questionsDe(l, r, ct, reglee).length });
  };
  private dureeDuMoment = (l: Ligne, r: Rang): number => this.dureeDuJ(l, r, contenuPour(r, this.scoreDe(l.id), this.d.regles?.()));
  ligneDuJ = (j: string): Ligne | undefined => this.lignes.get(lireIdJ(j)?.ligne ?? '');
  // « environ 13 questions » : ce que le site choisirait maintenant ; le nombre exact est fixé au départ du J. Ni renfort, ni cours pas encore ajouté.
  questionsPrevues(e: Pick<Entree, 'ligne' | 'r' | 'renfort' | 'contenu'>): Question[] { return e.renfort ? [] : this.questionsDe(e.ligne, e.r, e.contenu, this.dureeDe(e.ligne, e.r, e.contenu)); }
  private questionsDe(l: Ligne, r: Rang, ct: Contenu, prev: number): Question[] {
    const x = l.prevu ? null : this.d.questions?.(), cartes = x ? this.cartesDe(l).length : 0;
    return x ? x.choisir(l, r, { prev, cartes, relecture: relecturePrevue(r, false, ct, cartes) }) : [];
  }
  // Ce J aura-t-il des questions ? Mes temps réels avec et sans questions ne se mélangent pas. Un J commencé : ce qui a été fixé à son départ.
  private avecQuestions(l: Ligne, renfort: boolean, r: Rang): boolean {
    if (renfort) return false;
    const ouverte = this.d.questionsOuvertes?.(idJ(l.id, r));
    if (ouverte !== undefined) return ouverte > 0;
    const ct = contenuPour(r, this.scoreDe(l.id), this.d.regles?.());
    return this.questionsDe(l, r, ct, this.dureeDe(l, r, ct)).length > 0;
  }
  private scoreDe = (id: string): number | null => scoreLigne(this.notees(id));
  private etat = (l: Ligne, jour = this.aujourdhui()): EtatLigne => etatLigne(l, this.notees(l.id), jour, this.d.vacances(), this.d.regles?.(), this.avancee(l, jour));
  // Anatomie sans sa fiche : aucun J, aucun soir réservé (domain/methodeJ.ts).
  sansFiche = (l: Ligne): boolean => attendFiche(l, this.joursDe(l.id));
  quandMeme = (l: Ligne): boolean => peutQuandMeme(l, this.joursDe(l.id), this.aujourdhui());
  private j0Le = (lignes: Ligne[], jour: number): Ligne[] => lignes.filter((l) => departJ(l) === jour && !this.sansFiche(l));
  private equilibre = (): boolean => this.d.equilibre?.() ?? false;
  // Ce qui avance ou repousse des J aujourd'hui : l'équilibrage ou un repos (`choixPropre`), et les jours suivants trop pleins (`venus`).
  private choix(jour = this.aujourdhui()): Choix {
    const x = this.choixPropre(jour), { venus = [], venusVus = [], jour: garde } = this.essai ? { jour: -1 } : this.plan ?? { jour: -1 };
    if (garde !== jour || jour !== this.aujourdhui() || this.repos(jour) || !venusVus.length) return x;
    return { ...x, avances: [...x.avances, ...venus], montres: [...x.montres ?? [], ...venusVus] };
  }
  private choixPropre(jour = this.aujourdhui()): Choix {
    if (this.essai) return this.essai.jour === jour ? this.essai.choix : SANS_CHOIX;
    const p = this.plan, mode = this.mode(jour);
    if (p?.jour !== jour || jour !== this.aujourdhui()) return SANS_CHOIX;
    if (!mode) return SANS_CHOIX;
    const autres = this.deCote(jour), sien = modeDuPlan(p) === mode ? p : mode === 'equilibre' || mode === 'veille' ? p.autres?.[mode] : undefined;
    // Avancé plus tôt dans la journée, avant qu'un repos soit posé : fait sur papier, je dois encore pouvoir le noter ce soir.
    const montres = [...new Set([...sien?.montres ?? [], ...Object.values(autres ?? {}).flatMap((x) => x.montres ?? [])])];
    return { avances: sien?.avances ?? [], repousses: sien?.repousses ?? [], montres };
  }
  // Ce qui décide des J avancés ou repoussés ce jour-là ; un seul à la fois. « approche » : demain est la veille d'un repos, l'équilibrage s'efface pour lui
  // laisser la place d'avancer ses J.
  private mode(jour: number): ModeChoix | null {
    if (this.repos(jour)) return 'repos';
    if (this.reposApres(jour).length) return 'veille';
    return this.equilibre() ? (this.repos(jour + 2) ? 'approche' : 'equilibre') : null;
  }
  private deCote(jour: number): PlanGarde['autres'] {
    const l = this.plan?.jour === jour ? choixDeCote(this.plan, this.mode(jour)) : undefined;
    if (!l || this.equilibre() || !l.equilibre) return l;
    const { equilibre: _, ...reste } = l; // interrupteur coupé : plus rien de lui
    return Object.keys(reste).length ? reste : undefined;
  }
  // Le J de cette ligne qui tombe demain (ou dans 2 jours, avant un repos) peut se faire ce jour-là : le plan l'a avancé, ou il est déjà commencé
  // (plan perdu, minuit passé, interrupteur coupé, repos annulé). Renvoie de combien de jours ; 0 : non.
  private avancee(l: Ligne, jour: number): number {
    const { avances, montres = [] } = this.choix(jour);
    if (!avances.length && !montres.length && !this.d.ouverte) return 0;
    const { seance, suivant } = etatLigne(l, this.notees(l.id), jour, this.d.vacances(), this.d.regles?.());
    if (seance || !suivant || suivant.r < 3 || suivant.date > jour + 2) return 0;
    const id = idJ(l.id, suivant.r);
    return avances.includes(id) || montres.includes(id) || this.d.ouverte?.(id) ? suivant.date - jour : 0;
  }
  // ---- « Jour de repos » (domain/repos.ts) -----------------------------------------------------------------------------------------------------
  // Pendant les vacances, ce sont les vacances qui comptent.
  repos = (jour: number): boolean => !!this.d.journee(jour).repos && !vacancesLe(jour, this.d.vacances());
  // Les jours de repos qui suivent tout de suite un jour travaillé, 2 au plus : la veille n'avance jamais un J de plus loin. Vide un jour de repos ou de vacances.
  private reposApres(jour: number): number[] {
    if (!this.repos(jour + 1) || this.repos(jour) || vacancesLe(jour, this.d.vacances())) return [];
    return this.repos(jour + 2) ? [jour + 1, jour + 2] : [jour + 1];
  }
  // Les jours de repos dont ce jour travaillé est le premier jour d'après (des vacances peuvent être entre les deux).
  private reposAvant(jour: number): number[] {
    const l: number[] = [];
    if (this.repos(jour) || vacancesLe(jour, this.d.vacances())) return l;
    for (let d = jour - 1; this.repos(d) || vacancesLe(d, this.d.vacances()); d--) if (this.repos(d)) l.unshift(d);
    return l;
  }
  // Le premier jour travaillé après ces jours-là ; `null` : plus aucun J, c'est le dernier tour. `retires` : les jours de repos que je suis en train d'enlever.
  apresRepos(jours: number[], retires: number[] = []): number | null {
    let d = Math.max(...jours) + 1;
    while (d < DERNIER_TOUR && ((this.repos(d) && !retires.includes(d)) || vacancesLe(d, this.d.vacances()))) d++;
    return d < DERNIER_TOUR ? d : null;
  }
  // Un CM est possible ce jour-là : jour de cours dans mes réglages, ou cours déjà ajouté dont le J0 n'est pas fait. Pour le dire avant de valider un repos.
  cmPossible(jour: number): boolean {
    if (this.lignesDuPlan().some((l) => departJ(l) === jour && (l.prevu || this.etat(l).seance?.r === 0))) return true;
    return this.d.plages().cours[jourSemaine(jour)]! && !estFerie(jour) && !vacancesLe(jour, this.d.vacances()) && !vacancesLe(jour, this.d.pause()) && this.d.journee(jour).matin !== 'aucun';
  }
  // Ce qui est prévu ces jours-là, pour le dire avant de valider : tout ce qui attend aujourd'hui, et ce qui tombe les autres jours.
  prevusLe(jours: number[]): { j: number; renforts: number; minutes: number } {
    const auj = this.aujourdhui();
    const l = jours.flatMap((d): { renfort: boolean; duree: number }[] => { if (d !== auj) return seancesPrevues(this.lignesDuPlan(), this.joursDe, auj, d, this.d.vacances(), this.d.regles?.()).map((x) => (x.renfort ? x : { ...x, duree: this.dureeDuMoment(x.ligne, x.r) })); const x = this.liste(); return [...x.aujourdhui, ...x.prevus, ...x.prevusSansPlace, ...x.sansPlace, ...x.repousses, ...x.facultatif].filter((e) => !e.avance); }); // avancé : compté à sa date
    const renforts = l.filter((x) => x.renfort).length;
    return { j: l.length - renforts, renforts, minutes: l.reduce((s, x) => s + x.duree, 0) };
  }
  // Son retard vient seulement d'un jour de repos : chaque jour depuis sa date était en repos (ou en vacances).
  reporte(e: Pick<Entree, 'ligne' | 'renfort' | 'r' | 'regroupes' | 'date'>, jour = this.aujourdhui()): boolean {
    const v = this.d.vacances(), des = e.renfort ? e.date : dateJ(e.ligne, Math.min(e.r, ...e.regroupes) as Rang, v);
    const jours = Array.from({ length: Math.max(0, jour - des) }, (_, k) => des + k).filter((d) => !vacancesLe(d, v));
    // Son J0 lui-même reporté par un repos, puis fait : le J1 ne pouvait venir que le lendemain.
    const j0 = this.joursDe(e.ligne.id).find((j) => j.r === 0 && j.etat === 'fait');
    const apresJ0 = j0 && departJ(e.ligne) < j0.d && !(e.r === 0 && !e.renfort) && this.reporte({ ligne: e.ligne, renfort: false, r: 0, regroupes: [], date: departJ(e.ligne) }, j0.d) ? j0.d : -Infinity;
    return jours.length > 0 && jours.every((d) => this.repos(d) || d <= apresJ0);
  }
  // La veille d'un repos : les J de ces jours-là que ce jour peut prendre. `null` : ce jour n'est pas la veille d'un repos.
  private avantRepos(jour: number, minute: number, sansCartes?: ReadonlySet<string>): Choix | null {
    const jours = this.reposApres(jour);
    if (!jours.length) return null;
    if (!(this.d.pret?.() ?? true) || jour >= DERNIER_TOUR) return SANS_CHOIX;
    const avant = this.choixPropre(jour), travailles = this.travailles(jour);
    const candidats = this.toutes().flatMap((l) => {
      const { seance, renfort, suivant } = etatLigne(l, this.notees(l.id), jour, this.d.vacances(), this.d.regles?.());
      return seance || (renfort && renfort.date <= jour) || travailles.has(l.id) || !suivant || suivant.r < 3 || suivant.date > jours.at(-1)! ? [] : [idJ(l.id, suivant.r)];
    });
    const essayer = (c: Choix): JourneePlacee => this.avec(jour, c, () => { return this.essaye(this.preparerPlan(jour, minute, sansCartes)); });
    return this.garderFaits(jour, avant, avancerAvantRepos({ candidats, avant, essayer }));
  }
  // Un jour qui n'est pas aujourd'hui (demain, « Simuler une date ») : rien n'est gardé.
  private placerJour(jour: number, sansCartes?: ReadonlySet<string>): ListeJour {
    const faire = (): ListeJour => { const x = this.preparerPlan(jour, 0, sansCartes); return this.enListe(x, planDuJour(x.o)); };
    const choix = this.avantRepos(jour, 0, sansCartes);
    return choix ? this.avec(jour, choix, faire) : faire();
  }
  private cartes4 = (l: Ligne): number => this.cartesDe(l).filter((c) => this.d.historique(c.id).at(-1)?.[1] === 4).length;
  scoreDuChapitre = (c: Chapitre): { score: number; cours: number } | null => { const l = this.lignesDuChapitre(c).map((x) => this.scoreDe(x.id)).filter((x) => x !== null); const score = scoreChapitre(l); return score === null ? null : { score, cours: l.length }; };
  // Dernier J de chaque ligne fait dans le site sans ressenti (app fermée juste après la dernière carte) : à donner.
  sansRessenti = (): { ligne: Ligne; jour: JourJ }[] => this.toutes().flatMap((ligne) => { const jour = dernierFait(this.joursDe(ligne.id)); return jour && (jour.s ?? null) === null && jour.ms !== undefined ? [{ ligne, jour }] : []; });
  // Moyenne des scores de mes cours d'une matière ; `null` : aucun score (barres de l'accueil, étape 15).
  scoreDeLaMatiere = (m: Ligne['m']): number | null => { const l = this.toutes().filter((x) => x.m === m).map((x) => this.scoreDe(x.id)).filter((x): x is number => x !== null); return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null; };
  // Lignes dont le J de ce jour contient déjà les cartes (J0 à part : ses cartes n'ont jamais été vues).
  private avecJ = (jour: number): Set<string> => new Set(this.toutes().filter((l) => (this.etat(l, jour).seance?.r ?? 0) > 0).map((l) => l.id));
  // Les 15 min d'anatomie. Pas de ligne : durée à 0, rien à revoir, ou J0 d'anatomie à faire ou fait ce jour-là. Les cartes d'un cours sont laissées à son J
  // si ce J tombe ce jour-là, si c'est un J1, ou si un J a été fait ce jour-là ; celles d'un J en retard (J3 ou plus) y entrent, où que soit ce J dans la liste.
  anatomie(jour = this.aujourdhui()): Anatomie | null {
    const min = this.d.anatomie?.minutes();
    if (!min) return null;
    const faitLe = (l: Ligne, j0: boolean): boolean => this.joursDe(l.id).some((j) => j.etat === 'fait' && !estRenfort(j) && j.d === jour && (j.r === 0) === j0);
    const lignes = this.toutes().filter((l) => matiere(l.m)?.anatomie);
    if (lignes.some((l) => this.etat(l, jour).seance?.r === 0 || faitLe(l, true))) return null;
    const s = jour === this.aujourdhui() ? this.d.anatomie!.seance() : null;
    if (s) return s;
    if (this.cmAnatomie(jour).length) return null; // « Relire le CM d'anatomie » à la place
    const ailleurs = new Set(lignes.filter((l) => { const j = this.etat(l, jour).seance; return j?.r === 1 || (j?.date ?? 0) >= jour || faitLe(l, false); }).map((l) => l.id));
    const cartes = this.d.anatomie!.dues(jour).filter((c) => { const l = this.ligneDe(c); return !l || !ailleurs.has(l); }).map((c) => c.id);
    return cartes.length ? { etat: 'a-faire', min, cartes } : null;
  }
  // Les cours d'anatomie de ce jour-là, importés ou ajoutés, dont le J0 n'est pas ce jour-là (ils attendent leur fiche, ou l'ont eue plus tard).
  private cmAnatomie = (jour: number): Ligne[] => (this.chome(jour) || jour >= DERNIER_TOUR ? [] : this.lignesDuPlan().filter((l) => l.j0 === jour && estAnatomie(l.m) && (this.sansFiche(l) || departJ(l) !== jour)));
  // « Relire le CM d'anatomie » : un seul bloc, même avec deux CM. Coupé avec les 15 min d'anatomie. Son heure passée, il ne revient pas.
  private relire(jour: number, l = this.cmAnatomie(jour)): Relire | null {
    if (!l.length || !this.d.anatomie?.minutes()) return null;
    const p = this.plan?.jour === jour && jour === this.aujourdhui() ? this.plan : null, minute = minuteDuJour(this.d.horloge()), place = p?.places.find((x) => x.genre === 'relire');
    if (p?.relu || (place && place.fin <= minute)) return null;
    return { dispo: Math.max(...l.map((x) => x.fin ?? 0)), soir: jourPlagesLe(this.d.plages().periodes, jour).anatomie?.soir ?? null, debut: place && place.debut <= minute ? place.debut : null };
  }
  // ---- le plan (étape 13) ------------------------------------------------------------------------------------------------------------------
  // Tout ce dont le plan d'un jour a besoin. `sansCartes` : cartes à ne pas compter (demain : celles d'aujourd'hui, supposées faites).
  private preparerPlan(jour: number, minute: number, sansCartes: ReadonlySet<string> = new Set()): Preparation {
    const lignes = this.lignesDuPlan(), v = this.d.vacances(), pause = this.d.pause(), regles = this.d.regles?.();
    const mesures = this.mesures();
    const { ordre: tous, vacances, rattrape } = listeDuJour(lignes, [...this.jours.keys()].flatMap(this.notees), {
      auj: jour, vacances: v, cartes4: this.cartes4, duree: this.dureeDuJ, prevoir: (l, renfort, r, depart) => prevision(mesures, { m: l.m, r, renfort, depart, q: this.avecQuestions(l, renfort, r) }),
      ...(regles ? { regles } : {}), ...(jour === this.aujourdhui() && this.d.commence ? { commence: this.d.commence } : {}), avance: (l) => this.avancee(l, jour),
    });
    const repos = this.repos(jour), choix = this.choix(jour);
    const ailleurs = new Set(choix.repousses);
    const repousses = tous.filter((e) => ailleurs.has(e.id) && !e.commence), notables = tous.filter((e) => e.avance && !e.commence && !choix.avances.includes(e.id));
    // Mis par le site à un jour qui n'est pas encore là : il l'y attend, sauf si je l'ai commencé.
    const attendent = jour === this.aujourdhui() && !vacances && !repos ? tous.filter((e) => !e.commence && !e.avance && e.date < jour && (e.r >= 3 || e.renfort) && this.deplaces[e.id]! > jour) : [];
    const ordre = tous.filter((e) => !repousses.includes(e) && !notables.includes(e) && !attendent.includes(e)).map((e) => (this.deplaces[e.id] === jour && e.date < jour && jour === this.aujourdhui() ? { ...e, deplace: true as const } : e)); // repoussé mais commencé quand même : il revient
    const anatomie = this.anatomie(jour), cm = this.cmAnatomie(jour), relire = this.relire(jour, cm), sansAnatomie = cm.length > 0 && !!this.d.anatomie?.minutes(); // à la place des cartes d'anatomie : elles attendent le lendemain
    const enAnatomie = new Set(anatomie?.cartes);
    const attend = this.avecJ(jour);
    for (const e of [...repousses, ...notables, ...attendent]) attend.delete(e.ligne.id); // son J n'est plus aujourd'hui : ses cartes à revoir, si
    const dues = MATIERES.flatMap((m) => this.d.dues(m.id, jour)).filter((c) => !enAnatomie.has(c.id) && !sansCartes.has(c.id) && !(sansAnatomie && estAnatomie(c.matiere))).map((c) => ({ m: c.matiere, l: this.ligneDe(c) }));
    // Celles d'un J qui a une place, ou des 15 min d'anatomie, sont dans leur durée.
    const duesLibres = (sansPlace: ReadonlySet<string>): typeof dues => (repos ? [] : dues.filter(({ l }) => !l || !attend.has(l) || sansPlace.has(l)));
    const j = this.d.journee(jour), { periodes } = this.d.plages();
    const j0DuJour = this.j0Le(lignes, jour);
    const { plages, soir } = plagesDuJour(jourPlagesLe(periodes, jour), j.matin, j0DuJour.some((l) => estAnatomie(l.m)));
    const limite = vacancesLe(jour, pause) ? null : this.d.limite();
    const reserve = this.reserve(jour, minute, j0DuJour, soir !== null);
    return {
      tous, attendent, repousses, notables: repos ? [] : notables, vacances, repos, rattrape, limite, anatomie, revoir: (sansPlace) => [...new Set(duesLibres(sansPlace).map((x) => x.m))], facultatif: vacances || repos ? [...ordre.filter((e) => !e.ligne.prevu), ...(repos ? notables : [])] : [],
      o: {
        minute, plages, soir, pris: this.pris(jour), ordre: vacances || repos ? [] : ordre, limite: limite === null ? null : Math.max(0, limite - rattrape), eclair: !vacances && !repos && this.d.eclair(jour) ? 20 : 0,
        anatomie: anatomie && anatomie.etat !== 'fait' && !repos ? anatomie.min : 0, ...(relire ? { relire } : {}), reserve, ceSoir: j.soir, ...(jour === this.aujourdhui() ? { travail: this.d.travail?.() ?? null } : {}),
        cartes: (sansPlace) => Math.min(CARTES_MAX, Math.round((duesLibres(sansPlace).length * SECONDES_PAR_CARTE) / 60)),
      },
    };
  }
  // Le temps gardé pour les J0 des cours du jour pas encore ajoutés.
  private reserve(jour: number, minute: number, j0DuJour: Ligne[], soir: boolean): number {
    const reelles = this.toutes(), v = this.d.vacances(), pause = this.d.pause(), regles = this.d.regles?.(), j = this.d.journee(jour), auj = this.aujourdhui();
    const dernierAjout = reelles.length ? Math.max(...reelles.map((l) => jourRevision(l.cree))) : null;
    const enRepos = Array.from({ length: Math.min(60, Math.max(0, auj - (dernierAjout ?? auj))) }, (_, k) => auj - k).filter(this.repos).map((d): Plage => [d, d]);
    // Le J0 d'anatomie du soir ne prend rien sur l'après-midi : il ne fait pas baisser la réserve.
    const duJour = j0DuJour.filter((l) => l.j0 === jour), leSoir = soir ? duJour.find((l) => estAnatomie(l.m)) : undefined; // le J0 d'un CM d'avant ne dit rien des cours d'aujourd'hui
    return reserveJ0({
      minute, sansCours: !this.d.plages().cours[jourSemaine(jour)] || this.chome(jour) || !!vacancesLe(jour, pause) || estFerie(jour) || j.matin === 'aucun' || jour >= DERNIER_TOUR || (!this.sansPrevus && !!this.d.prevus?.couvert(jour)), // CM importés : leurs J0 ont déjà leur place
      ajoutes: duJour.filter((l) => l !== leSoir).reduce((t, l) => t + dureeJ(l, 0, 'normal', 0, regles), 0),
      dernierAjout, auj, creux: [...v, ...pause, ...enRepos], // malade une semaine : je n'ai pas arrêté d'ajouter mes cours
    });
  }
  // Le temps déjà pris ce jour-là : mes blocs « Occupé » et mes événements Google, arrêtés par « C'est fini », pause après une colle comprise.
  private pris(jour: number): Horaire[] {
    const { occupes, finis } = this.d.journee(jour);
    return [...occupes, ...(this.d.agenda?.(jour) ?? [])].map((b) => occupation(b, finis));
  }
  private enListe(x: Preparation, plan: Plan): ListeJour {
    const { o } = x;
    const de = new Map(o.ordre.map((e) => [e.id, e]));
    const places = plan.places.flatMap((place) => { const e = de.get(place.id); return e ? [{ ...e, place }] : []; });
    const aujourdhui = places.filter((e) => !e.ligne.prevu), sans = plan.sansPlace.map((id) => de.get(id)!), sansPlace = sans.filter((e) => !e.ligne.prevu);
    const soirs = sansPlace.filter((e) => e.r === 0 && !e.renfort).map((e) => [e.id, creneauDuSoir(e, o, plan.places.filter((p) => p.genre !== 'relire'))] as const).filter((y): y is readonly [string, number] => y[1] !== null);
    return {
      aujourdhui, prevus: places.filter((e) => e.ligne.prevu), prevusSansPlace: sans.filter((e) => e.ligne.prevu), sansPlace, ailleurs: new Map(), repousses: x.repousses, notables: x.notables, facultatif: x.facultatif, vacances: x.vacances, repos: x.repos, places: plan.places, utile: Math.floor(tempsUtile(o.plages, o.pris, o.minute) + 1e-6),
      rattrapage: x.rattrape + aujourdhui.filter((e) => [3, 5, 6].includes(e.groupe)).reduce((t, e) => t + e.duree, 0),
      // Ce que le site annonce : seulement ce qui a une place dans le plan. Aucun bloc de cartes : aucune minute de cartes.
      retires: { cartes: placee(plan, 'cartes') ? plan.cartes - plan.cartesSansPlace : 0, anatomie: placee(plan, 'anatomie') ? o.anatomie : 0, eclair: placee(plan, 'eclair') ? o.eclair : 0 }, limite: x.limite, anatomie: x.anatomie, ceSoir: Object.fromEntries(soirs),
      manque: { cartes: Math.round(Math.max(0, plan.cartesSansPlace)), eclair: o.eclair > 0 && !placee(plan, 'eclair'), ...(o.relire && !placee(plan, 'relire') ? { relire: true as const } : {}) }, aRevoir: x.revoir(new Set(sans.map((e) => e.ligne.id))),
    };
  }
  // Le plan entier d'un seul coup, pour qui lit plusieurs jours (écran, Google Agenda).
  ensemble(): { liste: ListeJour; demain: ListeJour; aVenir: (jour: number) => JourAVenir } {
    const auj = this.aujourdhui(), { x, plan } = this.planDuMoment(), { r, x1 } = this.repartition(x, plan), { ailleurs } = r;
    const j = r.jours.get(auj + 1);
    const d = this.enListe(j ? { ...x1, o: { ...x1.o, ordre: [...j.ordre, ...j.partis] } } : x1, j?.plan ?? planDuJour(x1.o));
    let eclair: boolean | null = null; // lu une seule fois, seulement si un jour à venir est regardé
    return {
      liste: { ...this.duMoment(x, plan), ailleurs },
      demain: { ...d, ailleurs },
      aVenir: (jour) => {
        const y = r.jours.get(jour), de = new Map(y?.ordre.map((e) => [e.id, e]));
        return { places: y?.plan.places.flatMap((p) => { const prevue = de.get(p.id); return prevue ? [{ prevue, debut: p.debut, fin: p.fin }] : []; }) ?? [], autres: y?.plan.places.filter((p) => p.genre !== 'j') ?? [],
          manque: { cartes: Math.round(Math.max(0, y?.plan.cartesSansPlace ?? 0)), eclair: !!y && !this.chome(jour) && jour < DERNIER_TOUR && !placee(y.plan, 'eclair') && (eclair ??= this.d.suite?.().eclair ?? false), ...(y?.relire && !placee(y.plan, 'relire') ? { relire: true as const } : {}) }, partis: y?.partis ?? [], reste: y?.partis.filter((e) => r.sansJour.some((z) => z.id === e.id)) ?? [], ailleurs };
      },
    };
  }
  private duMoment(x: Preparation, plan: Plan): ListeJour {
    const l = this.enListe(x, plan), sans = new Set([...l.sansPlace, ...l.prevusSansPlace, ...x.attendent].map((e) => e.id)), siens = (prevu: boolean): Entree[] => x.tous.filter((e) => sans.has(e.id) && !!e.ligne.prevu === prevu);
    return { ...l, sansPlace: siens(false), prevusSansPlace: siens(true) };
  }
  // Une autre date qu'aujourd'hui (« Simuler une date ») : cette journée toute seule, prise depuis son début ; rien n'est gardé.
  liste(jour = this.aujourdhui()): ListeJour {
    if (jour === this.aujourdhui()) { // aujourd'hui seulement : les jours suivants ne sont calculés que si on demande où sont passés ses J
      const { x, plan } = this.planDuMoment(), ailleurs = (): ReadonlyMap<string, Ailleurs> => this.repartition(x, plan).r.ailleurs;
      return Object.defineProperty(this.duMoment(x, plan), 'ailleurs', { get: ailleurs, enumerable: true });
    }
    this.sansPrevus = true;
    try { return this.placerJour(jour); } finally { this.sansPrevus = false; }
  }
  // Demain, en supposant le plan d'aujourd'hui fait ; puis chaque jour, avec ses heures.
  demain = (): ListeJour => this.ensemble().demain;
  aVenir = (jour: number): JourAVenir => this.ensemble().aVenir(jour);
  // Le plan d'aujourd'hui, gardé tant qu'il reste juste.
  private planDuMoment(): { x: Preparation; plan: Plan } {
    const jour = this.aujourdhui(), minute = minuteDuJour(this.d.horloge());
    const x = this.preparerPlan(jour, minute);
    const cle = `${cleDuPlan(x.o, x.limite)}${this.equilibre() ? ' équilibré' : ''}${this.mode(jour) === 'approche' ? ' approche' : ''}${x.repos ? ' repos' : ''}${this.reposApres(jour).map((d) => ` avant ${d}`).join('')}`;
    if (this.plan?.jour === jour && encoreJuste(this.plan, x.o, cle)) return { x, plan: resteDuPlan(this.plan, x.o) };
    if (this.d.pret?.() ?? true) { this.provisoire = null; return this.chercherPlan(jour, minute, cle); }
    // Au démarrage, tout n'est pas encore lu : ce plan n'est pas gardé (`poserPlan`). En mémoire, le même tant que rien ne change, sinon chaque dessin le referait.
    const entree = JSON.stringify([cle, minute, this.version, this.deplaces, x.o.pris, x.o.cartes(new Set()), x.o.eclair, x.o.anatomie, x.o.reserve, x.o.ordre.map((e) => [e.id, e.duree, e.groupe])]);
    if (this.provisoire?.entree !== entree) this.provisoire = { entree, r: this.chercherPlan(jour, minute, cle) };
    return this.provisoire.r;
  }
  private provisoire: { entree: string; r: { x: Preparation; plan: Plan } } | null = null;
  private chercherPlan(jour: number, minute: number, cle: string): { x: Preparation; plan: Plan } {
    const choix = this.avantRepos(jour, minute) ?? this.equilibrer(jour);
    const memeMode = this.plan?.jour === jour && modeDuPlan(this.plan) === modeDuPlan({ cle }) ? this.plan : null; // un repos posé puis annulé : ce qu'il a fait avancer ne reste pas
    const venusAvant = memeMode?.venus ?? [], gardes = this.garderFaits(jour, { ...SANS_CHOIX, avances: venusAvant }, SANS_CHOIX).avances;
    const montres = choix ? [...new Set([...this.choixPropre(jour).montres ?? [], ...choix.avances])] : [], vus = [...new Set([...memeMode?.venusVus ?? [], ...venusAvant])];
    const essai = (venus: string[]) => this.avec(jour, { avances: [...choix?.avances ?? [], ...venus], repousses: choix?.repousses ?? [], montres: [...montres, ...vus] }, () => {
      const y = this.preparerPlan(jour, minute);
      return { x: y, plan: planDuJour(y.o) };
    });
    // Un jour suivant trop plein peut avancer un J aujourd'hui, et un J qui attendait un jour lointain y revient, si toute ma journée garde sa place.
    let r = essai(gardes), venus = gardes;
    const siens = new Set(r.x.o.ordre.map((e) => e.id)), plus = (this.repartition(r.x, r.plan, true).r.jours.get(jour)?.ordre ?? []).filter((e) => !siens.has(e.id));
    if (plus.length) {
      const avant = this.deplaces, avances = plus.filter((e) => e.avance).map((e) => e.id);
      this.deplaces = { ...avant, ...Object.fromEntries(plus.filter((e) => !e.avance).map((e) => [e.id, jour])) };
      const y = essai([...gardes, ...avances]);
      if (!y.plan.sansPlace.some((id) => !r.plan.sansPlace.includes(id))) [r, venus] = [y, [...gardes, ...avances]];
      else this.deplaces = avant;
    }
    const ancien = this.plan?.jour === jour ? this.plan : null, relu = !!ancien && (!!ancien.relu || ancien.places.some((p) => p.genre === 'relire' && p.fin <= minute));
    this.poserPlan(this.avecCote({ ...r.plan, ...(relu ? { relu: true as const } : {}), ...choix, ...(choix ? { montres } : {}), ...(venus.length || vus.length ? { venus, venusVus: [...new Set([...vus, ...venus])] } : {}), ...(Object.keys(this.deplaces).length ? { deplaces: this.deplaces } : {}), id: idPlan(jour), jour, cle, attendus: attendusDe(r.x.o) }));
    this.repartition(r.x, r.plan); // le jour donné à ce qui n'a pas de place est noté tout de suite avec le plan
    return r;
  }
  // ---- un seul plan, d'aujourd'hui au 18 avril (domain/repartition.ts) ------------------------------------------------------------------------------
  // Ce qui n'a pas de place un jour en trouve une un autre jour. `libre` : aujourd'hui n'est pas encore fixé, un J peut y être avancé. Le jour donné à chacun est
  // gardé avec le plan d'aujourd'hui, et repris la fois suivante.
  private repartition(x: Preparation, plan: Plan, libre = false): { r: Repartition; x1: Preparation } {
    const auj = this.aujourdhui(), v = this.d.vacances(), travailles = this.travailles(auj), places = new Set(plan.places.map((p) => p.id));
    const { x1, sources: suite } = this.suppose(x.o.ordre.filter((e) => places.has(e.id)), plan.places, plan.cartesSansPlace, (vues) => this.joursSuivants(vues));
    const ferme = x.vacances || x.repos;
    const sources: JourSource[] = [{ jour: auj, o: ferme ? null : x.o, ...(libre ? {} : { plan }), ...(travailles.size > 0 && !plan.places.some((p) => p.genre !== 'relire') ? { complet: true as const } : {}) }, ...suite];
    // Pendant un repos ou des vacances : ce qui attend, et que les jours suivants ne reprennent pas déjà.
    const la = new Set(suite.flatMap((s) => s.o?.ordre.map((e) => e.id) ?? [])), sans = new Set([...x.attendent.map((e) => e.id), ...plan.sansPlace]);
    const attente = x.tous.filter((e) => !e.avance && (ferme ? !la.has(e.id) : sans.has(e.id) && (e.r > 1 || e.renfort)));
    const venus = !libre && this.plan?.jour === auj ? this.plan.venus ?? [] : [];
    const entree = JSON.stringify([auj, libre, plan.places, [...travailles], attente.map((e) => e.id), v, venus, sources.map((s) => s.o && [s.jour, s.complet, s.o.plages, s.o.soir, s.o.pris, s.o.limite, s.o.eclair, s.o.anatomie, s.o.relire, s.o.reserve, s.o.cartes(new Set()), s.o.ordre.map((e) => [e.id, e.duree, e.dispo, e.groupe, e.regroupes, e.date, e.commence, e.ligne.titre, e.ligne.m])])]);
    const cle = (): string => `${entree} ${JSON.stringify(this.deplaces)}`;
    if (this.entier?.cle === cle()) return { r: this.entier.r, x1 };
    const ouvre = (d: number): number | null => { let j = d; while (this.chome(j) && j < DERNIER_TOUR) j++; return j < DERNIER_TOUR ? j : null; };
    const r = repartir({
      sources, attente, travailles, vacances: v, prefere: { ...this.deplaces, ...Object.fromEntries(venus.map((id) => [id, auj])) },
      apresJ0: (l, jour) => suiteDuJ0(l, this.notees(l.id), jour, v, this.d.regles?.(), ouvre, this.scoreDe(l.id)).map((y) => ({ ...y, entree: this.affiner(y.entree) })),
    });
    if (libre) return { r, x1 };
    // Ceux d'aujourd'hui que le site y avait mis le restent jusqu'à ce soir : ce ne sont pas des retards.
    const deplaces = { ...Object.fromEntries(x.tous.filter((e) => this.deplaces[e.id] === auj).map((e) => [e.id, auj])), ...r.deplaces };
    if (ferme) for (const e of x.tous) if (this.deplaces[e.id] === undefined) delete deplaces[e.id]; else deplaces[e.id] = this.deplaces[e.id]!; // repos annulé, vacances raccourcies : tout redevient comme avant
    const trie = (d: Record<string, number>): string => JSON.stringify(Object.entries(d).sort());
    if (trie(deplaces) !== trie(this.deplaces) && (this.d.pret?.() ?? true)) {
      this.deplaces = deplaces;
      if (this.plan?.jour === auj) { const { deplaces: _, ...p } = this.plan; this.poserPlan({ ...p, ...(Object.keys(deplaces).length ? { deplaces } : {}) }); }
    }
    this.entier = { cle: cle(), r };
    return { r, x1 };
  }
  private chome = (d: number): boolean => this.repos(d) || !!vacancesLe(d, this.d.vacances());
  // Le contenu et la durée qu'aura ce J, d'après son score et mon temps réel : les mêmes que le jour où il sera à faire, pour que son heure ne bouge pas en arrivant.
  private affiner(e: Entree): Entree {
    const regles = this.d.regles?.(), contenu = e.renfort ? e.contenu : contenuPour(e.r, e.score, regles), depart = e.renfort ? e.duree : this.dureeDuJ(e.ligne, e.r, contenu);
    const p = !e.renfort || contenu === 'complet' ? prevision(this.mesures(), { m: e.ligne.m, r: e.r, renfort: e.renfort, depart, q: this.avecQuestions(e.ligne, e.renfort, e.r) }) : null;
    return { ...e, contenu, depart, duree: p ?? depart, reel: p !== null };
  }
  // Mes temps réels : les mêmes pour tous les J du plan, relus seulement si mes cours ou mes J changent (`jours` change aussi pour une supposition du plan).
  private mesurees: { cles: unknown[]; l: JourMesure[] } | null = null;
  private mesures = (): JourMesure[] => {
    const cles = [this.version, this.jours, this.lignesPrevues()];
    if (!this.mesurees || cles.some((x, i) => x !== this.mesurees!.cles[i])) this.mesurees = { cles, l: this.lignesDuPlan().flatMap((l) => this.joursDe(l.id).filter((j) => j.ms !== undefined).map((j) => ({ ...j, m: l.m }))) };
    return this.mesurees.l;
  };
  // De demain au 18 avril : ce que chaque jour a de lui-même, avant de déplacer quoi que ce soit.
  private joursSuivants(vues: ReadonlySet<string>): { x1: Preparation; sources: JourSource[] } {
    const auj = this.aujourdhui(), v = this.d.vacances(), regles = this.d.regles?.(), un = auj + 1;
    const preparer = (): Preparation => this.preparerPlan(un, 0, vues), choix = this.avantRepos(un, 0, vues);
    const x1 = choix ? this.avec(un, choix, preparer) : preparer();
    const sources: JourSource[] = [{ jour: un, o: x1.vacances || x1.repos ? null : x1.o }];
    let premier = auj, des = auj;
    while (this.chome(premier) && premier < DERNIER_TOUR) premier++;
    while (this.chome(des - 1)) des--;
    const lignes = this.lignesDuPlan();
    const { j0: enRepos, joursDe: sansReport } = premier > auj && this.reposAvant(premier).length ? joursAvecJ0Reporte(lignes, this.notees, auj, premier, des, v, regles) : { j0: [], joursDe: this.notees };
    // CM importé un jour de repos à venir : son J0 attend le premier jour travaillé, les autres viennent après.
    const reports = new Map(lignes.filter((x) => x.prevu && x.j0 > auj && this.repos(x.j0) && !this.sansFiche(x)).map((x) => { let d = x.j0; while (this.chome(d) && d < DERNIER_TOUR) d++; return [x.id, d]; }));
    const joursDe = (id: string): JourJ[] => (reports.has(id) ? [{ id: idJ(id, 0), ligne: id, r: 0, etat: 'fait', d: reports.get(id)! }] : sansReport(id));
    const reporte = new Set([...enRepos.map((x) => x.id), ...reports.keys()]);
    const toutes = toutesPrevues(lignes, joursDe, auj, v, regles), scores = new Map(lignes.map((l) => [l.id, this.scoreDe(l.id)]));
    const dates = new Map([...toutes].flatMap(([jour, l]) => l.map((x) => [x.id, jour] as const)));
    const { periodes } = this.d.plages(), pause = this.d.pause(), limite = this.d.limite(), suite = this.d.suite?.(), anatomie = this.d.anatomie?.minutes() ?? 0;
    // Les cartes qui reviennent chaque jour, en supposant celles d'avant révisées ; un jour de repos ou de vacances, elles attendent le premier jour travaillé.
    const reviennent = new Map<number, { l: string | null; anatomie: boolean }[]>();
    for (const { c, jour } of suite?.retours ?? []) {
      let d = jour;
      if (d < auj + 2) continue;
      while (this.chome(d) && d < DERNIER_TOUR) d++;
      reviennent.set(d, [...(reviennent.get(d) ?? []), { l: this.ligneDe(c), anatomie: !!matiere(c.matiere)?.anatomie }]);
    }
    for (let jour = auj + 2; jour < DERNIER_TOUR; jour++) {
      if (this.chome(jour)) { sources.push({ jour, o: null }); continue; }
      const j0 = [...(jour === premier ? enRepos : []), ...lignes.filter((x) => reports.get(x.id) === jour)];
      const suivent = seancesApresRepos(lignes, joursDe, auj, jour, this.reposAvant(jour), v, regles, toutes);
      const l = [
        ...j0.map((ligne) => entreePrevue({ id: idJ(ligne.id, 0), ligne, renfort: false, r: 0, duree: 0 }, jour, departJ(ligne), v)),
        ...suivent.filter((x) => !reporte.has(x.ligne.id) || !suivent.some((y) => y.ligne === x.ligne && y.r > x.r)).map((x) => entreePrevue(x, jour, x.renfort ? dates.get(x.id) ?? this.etat(x.ligne).renfort?.date ?? jour : dateJ(x.ligne, x.r, v), v, scores.get(x.ligne.id) ?? null)),
      ].map((e) => this.affiner(e)).sort(comparerEntrees);
      const { plages, soir } = plagesDuJour(jourPlagesLe(periodes, jour), this.d.journee(jour).matin, l.some((e) => e.soir)); // J0 d'anatomie ce jour-là : ses plages et son soir réservé
      const j0DuJour = this.j0Le(lignes, jour), siens = new Set(l.map((e) => e.ligne.id)), cartes = (reviennent.get(jour) ?? []).map((x) => ({ ...x, son: x.l !== null && siens.has(x.l) }));
      const relire = this.relire(jour), enAnatomie = anatomie > 0 && !relire && !j0DuJour.some((x) => estAnatomie(x.m)) && cartes.some((x) => x.anatomie && !x.son);
      const dues = cartes.filter((x) => !((enAnatomie || relire) && x.anatomie && !x.son));
      sources.push({ jour, o: {
        minute: 0, plages, soir, pris: this.pris(jour), ordre: l, limite: vacancesLe(jour, pause) ? null : limite, eclair: suite?.eclair ? 20 : 0, anatomie: enAnatomie ? anatomie : 0, ...(relire ? { relire } : {}), reserve: this.reserve(jour, 0, j0DuJour, soir !== null), ceSoir: [],
        cartes: (sansPlace) => Math.min(CARTES_MAX, Math.round((dues.filter((x) => !x.son || sansPlace.has(x.l!)).length * SECONDES_PAR_CARTE) / 60)),
      } });
    }
    return { x1, sources };
  }
  private avecCote = (p: PlanGarde): PlanGarde => { const autres = this.deCote(p.jour); return autres ? { ...p, autres } : p; };
  // ---- équilibrer deux jours qui se suivent (domain/equilibre.ts) ----------------------------------------------------------------------------
  // Du lundi au jeudi, hors vacances et pause, et jamais autour d'un repos. `null` : rien à équilibrer ce jour-là, le plan se fait comme d'habitude.
  // Un J mis à un autre jour faute de place compte comme sans place : aucun choix n'avance un J tant qu'il attend.
  private essaye({ o, attendent }: Preparation): JourneePlacee { const plan = planDuJour(o); return { o, plan: { ...plan, sansPlace: [...plan.sansPlace, ...attendent.map((e) => e.id)] } }; }
  private equilibrer(jour: number): Choix | null {
    const loin = [jour, jour + 1].some((x) => vacancesLe(x, this.d.vacances()) || vacancesLe(x, this.d.pause()));
    if (!this.equilibre()) return null;
    if (!(this.d.pret?.() ?? true) || jourSemaine(jour) > 3 || loin || this.mode(jour) !== 'equilibre' || jour + 1 >= DERNIER_TOUR) return SANS_CHOIX;
    const avant = this.choixPropre(), minute = minuteDuJour(this.d.horloge());
    const essayer = (c: Choix): Essai => this.avec(jour, c, () => {
      const auj = this.essaye(this.preparerPlan(jour, minute));
      return { auj, demain: this.apres(auj.o, auj.plan) };
    });
    return this.garderFaits(jour, avant, equilibrer({ auj: jour, avant, travailles: this.travailles(jour), essayer }));
  }
  private travailles = (jour: number): Set<string> => new Set([...this.jours].filter(([, l]) => l.some((j) => j.etat === 'fait' && j.d === jour)).map(([id]) => id));
  // Avancé puis fait ou commencé : il reste dans le choix, « Annuler » doit pouvoir le rendre.
  private garderFaits(jour: number, avant: Choix, c: Choix): Choix {
    const fait = (id: string): boolean => { const x = lireIdJ(id); return !!x && this.joursDe(x.ligne).some((j) => j.id === id && j.etat === 'fait' && j.d === jour); };
    return { ...c, avances: [...avant.avances.filter((id) => fait(id) || this.d.ouverte?.(id)), ...c.avances] };
  }
  private avec<T>(jour: number, choix: Choix, f: () => T): T {
    const avant = this.essai;
    this.essai = { jour, choix };
    try { return f(); } finally { this.essai = avant; }
  }
  private poserPlan(p: PlanGarde): void {
    if (!(this.d.pret?.() ?? true)) return;
    this.plan = p;
    this.d.garder?.(p);
  }
  private apres(o: OptionsPlan, plan: Plan): Essai['demain'] {
    const places = new Set(plan.places.map((p) => p.id));
    return this.suppose(o.ordre.filter((e) => places.has(e.id)), plan.places, plan.cartesSansPlace, (vues) => { const y = this.preparerPlan(this.aujourdhui() + 1, 0, vues); return { o: y.o, plan: planDuJour(y.o) }; });
  }
  private suppose<T>(faits: Entree[], places: Place[], cartesSansPlace: number, f: (vues: ReadonlySet<string>) => T): T { // `vues` : les cartes supposées revues aujourd'hui
    const auj = this.aujourdhui();
    const cartes = places.some((p) => p.genre === 'cartes') && cartesSansPlace === 0 ? MATIERES.flatMap((m) => this.d.dues(m.id, auj)).map((c) => c.id) : [];
    const siennes = faits.filter((e) => e.avance).flatMap((e) => this.cartesDe(e.ligne)).map((c) => c.id); // d'un J avancé : revues avec lui
    const avant = this.jours;
    const suppose = supposerFait(this.lignesDuPlan(), [...avant.values()].flat(), new Set(faits.map((e) => e.id)), auj, this.d.vacances(), this.d.regles?.());
    this.jours = new Map();
    try {
      for (const j of suppose) this.jours.set(j.ligne, [...(this.jours.get(j.ligne) ?? []), j]);
      return f(new Set([...cartes, ...siennes]));
    } finally {
      this.jours = avant; // une supposition : jamais gardée, jamais écrite
    }
  }
  enAttente = (): Attente => enAttente(this.toutes(), this.joursDe, this.aujourdhui(), this.d.vacances(), this.d.regles?.(), this.dureeDuMoment);
  retard = (): ReturnType<typeof retardDesDimanches> => retardDesDimanches(this.toutes(), this.joursDe, this.aujourdhui(), this.d.vacances(), this.d.regles?.(), this.repos);
  // Ce que le formulaire propose pour un chapitre : le prochain morceau de la fiche, et les autres.
  proposer(c: Chapitre, sauf?: string | readonly string[]): { suite: PageSuite[]; situation: Situation } {
    const suite = suitePages(c, this.d.fichiers());
    return { suite, situation: situerLignes(this.lignesDuChapitre(c).filter((l) => (typeof sauf === 'string' ? l.id !== sauf : !sauf?.includes(l.id))), suite, this.d.fichiers()) };
  }
  // Ligne sans chapitre (sa fiche n'était pas là) : celui qui porte ce titre, s'il est arrivé et s'il n'y a pas de doute entre deux.
  // Une fiche que j'ai refusée pour ce cours n'est plus proposée ; les autres, si.
  chapitrePropose(l: Ligne): Chapitre | null {
    if (l.c !== null) return null;
    const non = refusees(l), tous = this.d.chapitres().filter((c) => c.matiere === l.m && !non.includes(c.numero));
    const memes = tous.filter((c) => titreIdentique(c.titre, l.titre));
    const proches = memes.length ? memes : tous.filter((c) => ressemblance(c.titre, l.titre) >= 0.5);
    return proches.length === 1 ? proches[0]! : null;
  }
  // Ce que je dois regarder : la fiche a changé et les pages ne sont pas sûres, ou la fiche attendue est arrivée.
  aVerifier(): { ligne: Ligne; chapitre: Chapitre; proposition: Etendue | null; raison: 'changee' | 'arrivee' }[] {
    return this.toutes().flatMap((ligne) => {
      const c = this.chapitreDe(ligne);
      if (c) { const v = this.pages(ligne); return v.etat === 'a-verifier' || v.etat === 'a-proposer' ? [{ ligne, chapitre: c, proposition: v.proposition, raison: v.etat === 'a-verifier' ? 'changee' as const : 'arrivee' as const }] : []; }
      const p = this.chapitrePropose(ligne);
      const m = p && this.proposer(p, ligne.id).situation.libres[0];
      return p ? [{ ligne, chapitre: p, proposition: m ? [m.de, m.a] as const : null, raison: 'arrivee' as const }] : [];
    });
  }
  // Anatomie : la fiche attendue est là et il n'y a aucun doute. Même titre (ou chapitre que j'ai choisi), un seul cours pour cette fiche, CM importés à venir
  // compris, et une fiche complète d'un seul morceau. Le moindre doute : `null`, et le site demande (« Pages à vérifier »).
  ficheSure(l: Ligne): { chapitre: Chapitre; titre: string; plage: Etendue; pagesVues: PagesLigne[] } | null {
    if (!this.sansFiche(l)) return null; // déjà commencé, ou « Faire quand même » : demandé
    const c = this.chapitreDe(l) ?? (l.c === null ? this.d.chapitres().filter((x) => x.matiere === l.m && !refusees(l).includes(x.numero) && titreIdentique(x.titre, l.titre)) : []);
    const x = Array.isArray(c) ? (c.length === 1 ? c[0]! : null) : c;
    if (!x || this.d.aChoisir(x) || x.incomplete || x.aVerifier.length) return null;
    if (this.lignesDuPlan().some((y) => y.id !== l.id && y.m === l.m && (this.chapitreDe(y)?.cle === x.cle || (!y.pages.length && memeTitre(sansPartie(y.titre), x.titre))))) return null;
    const { suite, situation: { libres } } = this.proposer(x, l.id), m = libres[0];
    return libres.length === 1 && m!.de === 0 && m!.a === suite.length - 1 ? { chapitre: x, titre: l.titre, plage: [m!.de, m!.a], pagesVues: pagesDe(suite, m!.de, m!.a) } : null;
  }
  // « Faire quand même », 14 jours après le CM : ses J partent d'aujourd'hui, sans la fiche.
  async faireQuandMeme(id: string): Promise<Ligne | null> { return this.quandMeme(this.exiger(id)) ? this.corriger(id, { dep: { valeur: this.aujourdhui() } }) : null; }
  // « Ce n'est pas sa fiche » : plus rien de cette fiche, le cours attend de nouveau. Jamais une fois un J fait.
  async refuserFiche(id: string, refusee: Chapitre | undefined = this.chapitreDe(this.exiger(id))): Promise<Ligne | null> {
    const l = this.exiger(id);
    if (!estAnatomie(l.m) || this.joursDe(id).some((j) => j.etat === 'fait')) return null;
    return this.corriger(id, { ...(l.pages.length || l.c !== null ? { chapitre: null, plage: null } : {}), dep: { valeur: [...new Set([...refusees(l), ...(refusee ? [refusee.numero] : [])])] } });
  }
  // Cours déjà passé dont j'ai révisé des cartes depuis le CM : son J0 est proposé « fait ».
  dejaRevise(c: Chapitre, plage: Etendue | null, j0: number): boolean {
    return !!plage && this.cartesFutures(c, plage).some((x) => this.d.historique(x.id).some((e) => e[0] >= j0));
  }
  // Même chapitre déjà ajouté ce jour-là : « Même CM » ou « Nouveau CM » ?
  memeJour = (m: IdMatiere, c: Chapitre | null, titre: string, j0: number): Ligne[] => this.toutes().filter((l) => l.m === m && l.j0 === j0 && (c ? this.chapitreDe(l)?.cle === c.cle : l.c === null && l.titre.trim().toLowerCase() === titre.trim().toLowerCase()));

  // ---- actions ------------------------------------------------------------------------------------------------------------------------------
  // Une seule à la fois : un second appui pendant l'écriture est ignoré (renvoie `null`).
  private async seule<T>(f: () => Promise<T>): Promise<T | null> {
    if (this.occupe || !this.charge || !this.d.peutEcrire()) return null;
    this.occupe = true;
    try {
      return await f();
    } catch (e) {
      if (!(e instanceof ErreurBase && e.code === 'modifie')) throw e;
      await this.recharger();
      this.d.notifier();
      throw new ErreurBase('modifie', e.message.startsWith('La fiche') ? e.message : CHANGE);
    } finally {
      this.occupe = false;
    }
  }
  // Écrit, puis seulement ensuite change la mémoire : une panne d'écriture ne laisse rien à moitié.
  private async ecrire(ops: Op[], apres: () => void): Promise<void> {
    await this.d.ecrire(ops);
    apres();
    this.change();
    this.d.notifier();
  }
  private inchanges = (l: Ligne): Op[] => [{ store: 'lignes', id: l.id, attendu: enregistrement(l) }, ...this.joursDe(l.id).map((j): Op => ({ store: 'jours', id: j.id, attendu: enregistrement(j) }))];
  private poserJours = (id: string, ecrits: JourJ[], supprimes: string[] = []): void => void this.jours.set(id, [...this.joursDe(id).filter((j) => !supprimes.includes(j.id) && !ecrits.some((x) => x.id === j.id)), ...ecrits]);
  private exiger(id: string): Ligne { const l = this.lignes.get(id); if (!l) throw new Error('ce cours n\'est plus dans le tableau.'); return l; }
  private verifierDate(j0: number): void { if (!Number.isInteger(j0)) throw new Error('choisis la date du cours.'); if (j0 > this.aujourdhui()) throw new Error('la date du cours est dans le futur : ajoute-le le jour du CM.'); if (j0 < this.aujourdhui() - 300) throw new Error(`le ${isoDe(j0).split('-').reverse().join('/')} est trop ancien : vérifie l'année.`); }
  private placer(m: IdMatiere, c: Chapitre | null, plage: Etendue | null): Pick<Ligne, 'c' | 'pages' | 'ed' | 'attente'> {
    const pages = c && plage ? pagesDe(suitePages(c, this.d.fichiers()), ...plage) : [];
    const ed = pages[0]?.ed ?? null;
    return { c: c ? this.d.numeroPour(m, c.numero, ed) : null, pages, ed, attente: !pages.length };
  }
  private refuserPages(c: Chapitre | null, plage: Etendue | null, sauf?: string, vues?: PagesLigne[]): void {
    if (!c || !plage) return;
    const { suite, situation } = this.proposer(c, sauf);
    if (vues && JSON.stringify(vues) !== JSON.stringify(pagesDe(suite, ...plage))) throw new ErreurBase('modifie', 'La fiche vient de changer : vérifie les pages, puis recommence.'); // une fiche est arrivée pendant que j'écrivais
    if (plage[0] < 0 || plage[1] >= suite.length || plage[1] < plage[0]) throw new ErreurBase('modifie', CHANGE);
    const siennes = new Set([...situation.vues.values()].flatMap((v) => (v.plage ? Array.from({ length: v.plage[1] - v.plage[0] + 1 }, (_, i) => v.plage![0] + i) : [])));
    for (let i = plage[0]; i <= plage[1]; i++) if (siennes.has(i)) throw new Error('une de ces pages appartient déjà à un autre cours du tableau.');
  }

  // Ajoute un cours. `id` est choisi à l'ouverture du formulaire : un double appui, ou l'app fermée puis rouverte, ne donne jamais deux lignes.
  ajouter(x: NouvelleLigne): Promise<Ligne | null> {
    return this.seule(() => this.d.seulGeneration(async () => {
      const deja = this.lignes.get(x.id);
      if (deja) return deja;
      this.verifierDate(x.j0);
      this.refuserPages(x.chapitre, x.plage, undefined, x.pagesVues);
      const titre = x.titre.trim() || x.chapitre?.titre;
      if (!titre) throw new Error('choisis un chapitre, ou écris son titre.');
      const neuve: Ligne = { id: x.id, m: x.m, titre, j0: x.j0, ...this.placer(x.m, x.chapitre, x.plage), dif: x.dif, long: x.long, cree: x.cree ?? this.d.horloge(), ...(x.conf ? { conf: x.conf } : {}), ...(typeof x.fin === 'number' ? { fin: x.fin } : {}) };
      const cartes = x.reponses && x.chapitre && x.plage ? this.cartesFutures(x.chapitre, x.plage) : [];
      const jours = x.reponses ? reponsesPassees(neuve, x.reponses, this.aujourdhui(), this.d.vacances(), (jour) => this.photo(cartes, jour), this.d.regles?.()) : [];
      const l = avecDepart(neuve, null, jours, this.aujourdhui()); // anatomie, sa fiche déjà là : ses J partent d'aujourd'hui, sauf si son J0 est déjà fait
      const demande = x.chapitre && l.pages.length && (!l.conf || l.conf === 'soir') && !this.d.aChoisir(x.chapitre) ? this.d.preparer(x.chapitre, l.id, l.pages) : null;
      await this.ecrire([{ store: 'lignes', id: l.id, attendu: null }, { store: 'lignes', put: enregistrement(l) }, ...jours.map((j): Op => ({ store: 'jours', put: enregistrement(j) })), ...(demande ? [demande] : [])], () => { this.lignes.set(l.id, l); this.poserJours(l.id, jours); });
      if (demande) this.d.lancer(x.chapitre!);
      return l;
    }));
  }
  // Les cartes déjà là sur ces pages, avant que la ligne existe.
  private cartesFutures(c: Chapitre, plage: Etendue): Carte[] {
    const suite = suitePages(c, this.d.fichiers());
    const l = { id: 'nouvelle', pages: pagesDe(suite, ...plage) } as Ligne;
    const de = cartesDesLignes(this.cartesDuChapitre(c), [l], new Map([[l.id, { ...SANS_PAGES, etat: 'ok', plage, pages: l.pages } as VuePages]]), suite, this.d.fichiers());
    return this.cartesDuChapitre(c).filter((x) => de.has(x.id) && this.d.affichee(x));
  }
  // Corrige une ligne : les J faits restent, les dates suivent la date du CM. `chapitre` absent : inchangé.
  corriger(id: string, x: { fin?: number | null; j0?: number; dif?: Difficulte; long?: Longueur; titre?: string; m?: IdMatiere; chapitre?: Chapitre | null; plage?: Etendue | null; pagesVues?: PagesLigne[]; conf?: Confirmation | null; dep?: { valeur: Ligne['dep'] } }): Promise<Ligne | null> {
    return this.seule(() => this.d.seulGeneration(async () => {
      const avant = this.exiger(id);
      if (x.j0 !== undefined && x.j0 !== avant.j0) this.verifierDate(x.j0);
      const deplace = x.chapitre !== undefined || x.plage !== undefined;
      const c = x.chapitre !== undefined ? x.chapitre : this.chapitreDe(avant) ?? null;
      if (deplace) this.refuserPages(c, x.plage ?? null, id, x.pagesVues);
      const m = x.m ?? avant.m;
      let l: Ligne = { ...avant, m, titre: x.titre?.trim() || (x.chapitre ? x.chapitre.titre : avant.titre), j0: x.j0 ?? avant.j0, dif: x.dif ?? avant.dif, long: x.long ?? avant.long, ...(deplace ? this.placer(m, c, x.plage ?? null) : {}) };
      if (x.fin === null) delete l.fin; else if (x.fin !== undefined) l.fin = x.fin;
      // Je dis moi-même le chapitre ou les pages : la question est réglée.
      if (x.conf) l.conf = x.conf; else if (deplace || x.conf === null) delete l.conf;
      l = avecDepart(l, avant, this.joursDe(id), this.aujourdhui());
      if (x.dep) { const { dep: _, ...sans } = l; l = x.dep.valeur === undefined ? sans : { ...sans, dep: x.dep.valeur }; } // « Annuler » : exactement comme avant
      if (JSON.stringify(l) === JSON.stringify(avant)) return avant;
      // Ses anciennes pages ne sont plus demandées ; dans le même chapitre, les deux changements ne font qu'une écriture.
      const ancien = this.chapitreDe(avant);
      const meme = !!c && ancien?.cle === c.cle;
      const arret = deplace && ancien ? this.d.oublier(ancien, id, this.pages(avant).pages, meme ? l.pages : []) : null;
      const demande = deplace && c && l.pages.length && (!l.conf || l.conf === 'soir') && !this.d.aChoisir(c) ? this.d.preparer(c, l.id, l.pages, meme ? arret : null) : null;
      const suite = meme ? [demande ?? arret] : [arret, demande];
      await this.ecrire([...this.inchanges(avant).slice(0, 1), { store: 'lignes', put: enregistrement(l) }, ...suite.filter((o): o is Op => !!o)], () => void this.lignes.set(id, l));
      if (demande) this.d.lancer(c!);
      return l;
    }));
  }
  // Ajoutés tout seuls : ce que j'ai encore à dire, dans l'ordre des CM.
  aConfirmer = (): Ligne[] => this.toutes().filter((l) => !!l.conf && !(l.conf === 'chapitre' && this.sansFiche(l))).sort((a, b) => a.j0 - b.j0 || a.cree - b.cree);
  // Les CM suivants du même chapitre, pas confirmés et sans J fait : leurs pages dépendent de celles de ce cours.
  suivants(id: string): Ligne[] {
    const l = this.ligne(id), c = l && this.chapitreDe(l);
    return !l || !c ? [] : this.aConfirmer().filter((x) => x.id !== id && x.conf !== 'chapitre' && (x.j0 - l.j0 || x.cree - l.cree) > 0 && this.chapitreDe(x)?.cle === c.cle && this.pages(x).plage !== null && !this.joursDe(x.id).some((j) => j.etat === 'fait'));
  }
  // « Jusqu'à quelle page ? » : ces pages sont les vraies, et les CM suivants repartent de la page d'après. Chaque écriture laisse un tableau juste : coupé au
  // milieu, il ne manque que la suite du recalage.
  async confirmerPages(id: string, plage: Etendue, pagesVues: PagesLigne[]): Promise<Ligne | null> {
    const l = this.exiger(id), c = this.chapitreDe(l);
    if (!c) throw new Error('choisis d\'abord le chapitre.');
    const suivants = this.suivants(id), avant = this.pages(l).plage, { suite, situation } = this.proposer(c, [id, ...suivants.map((x) => x.id)]);
    if (JSON.stringify(pagesVues) !== JSON.stringify(pagesDe(suite, ...plage))) throw new ErreurBase('modifie', 'La fiche vient de changer : vérifie les pages, puis recommence.');
    const vieilles = suivants.map((x) => this.pages(x).plage!), neuves = recaler(suite, situation.pris, avant, plage, vieilles);
    const bouger = suivants.flatMap((x, i) => (JSON.stringify(neuves[i]) === JSON.stringify(vieilles[i]) ? [] : [async () => (await this.corriger(x.id, neuves[i] ? { plage: neuves[i]!, conf: x.conf! } : { plage: null, conf: null })) !== null]));
    let r: Ligne | null = null;
    const lui = async (): Promise<boolean> => (r = await this.corriger(id, { plage, pagesVues })) !== null;
    // Il s'agrandit : les suivants se poussent d'abord, le dernier en premier.
    for (const f of !avant || plage[1] > avant[1] ? [...bouger.reverse(), lui] : [lui, ...bouger]) if (!(await f())) return null;
    return r;
  }
  // La roue des heures de l'iPad envoie une valeur à chaque cran : elles attendent leur tour (au lieu d'être ignorées par `seule`), et la dernière gagne.
  private finVoulue = new Map<string, number | null>();
  private fileFin: Promise<unknown> = Promise.resolve();
  fixerFin(id: string, fin: number | null): Promise<void> {
    this.finVoulue.set(id, fin);
    const p = this.fileFin.then(async () => {
      while (this.occupe) await new Promise((r) => setTimeout(r, 20));
      const derniere = this.finVoulue.get(id);
      if (derniere === undefined) return; // déjà écrite par la précédente
      this.finVoulue.delete(id);
      if (!(await this.corriger(id, { fin: derniere }))) throw new ErreurBase('lecture-seule', 'ce cours ne peut pas être modifié pour l\'instant.');
    });
    this.fileFin = p.catch(() => undefined);
    return p;
  }
  // Flashcards d'une ligne dont les pages n'en ont pas encore. Faux : rien à générer.
  generer(id: string): Promise<boolean | null> {
    return this.seule(() => this.d.seulGeneration(async () => {
      const l = this.exiger(id);
      const c = this.chapitreDe(l);
      const demande = c && !this.d.aChoisir(c) && this.pages(l).etat !== 'a-verifier' ? this.d.preparer(c, l.id, this.pages(l).pages) : null;
      const n: Ligne = l.conf === 'page' && c && !this.d.aChoisir(c) ? { ...l, conf: 'soir' } : l; // demandées : la question sur la page reste
      if (demande || n !== l) await this.ecrire([...(n === l ? [] : [...this.inchanges(l).slice(0, 1), { store: 'lignes' as const, put: enregistrement(n) }]), ...(demande ? [demande] : [])], () => void this.lignes.set(id, n));
      if (demande) this.d.lancer(c!);
      return !!demande;
    }));
  }
  aGenerer = (l: Ligne): boolean => { const c = this.chapitreDe(l); const p = this.pages(l); return !!c && p.etat === 'ok' && p.pages.length > 0 && !this.d.aChoisir(c) && !!this.d.preparer(c, l.id, p.pages); };

  // Le J de la ligne est fait. `r` : celui que je vois à l'écran ; si la ligne en est déjà à un autre (double appui, autre appareil), rien n'est écrit.
  fait(id: string, r: Rang, s: Ressenti | null): Promise<JourJ[] | null> {
    return this.seule(async () => {
      const l = this.exiger(id);
      const auj = this.aujourdhui();
      return this.etat(l).seance?.r !== r ? null : this.noter(l, this.resultat(l, r, false, auj, { s, f: this.photo(this.cartesDe(l), auj) }));
    });
  }
  renfortFait(id: string, r: Rang): Promise<JourJ[] | null> {
    return this.seule(async () => {
      const l = this.exiger(id);
      const auj = this.aujourdhui();
      return this.etat(l).renfort?.r !== r ? null : this.noter(l, this.resultat(l, r, true, auj, { s: null, f: this.photo(this.cartesDe(l), auj) }));
    });
  }
  // J commencé dans le site puis dit « fait » : le contenu fixé à son départ reste le sien.
  private resultat(l: Ligne, r: Rang, renfort: boolean, jour: number, x: { s: Ressenti | null; f: Photo | null } & Mesure): JourJ[] | null {
    const jours = this.notees(l.id), v = this.d.vacances(), regles = this.d.regles?.(); // seuls des J et des renforts neufs en sortent : la note d'une séance libre n'est jamais écrite
    const depart = this.d.commence?.(renfort ? idRenfort(l.id, r) : idJ(l.id, r));
    const y = { ...(depart ? { ct: depart.ct, prev: depart.prev } : renfort ? {} : { prev: this.dureeDuMoment(l, r) }), ...x };
    return renfort ? finirRenfort(l, jours, jour, v, y, regles) : finirJ(l, jours, jour, v, { ...y, cartes4: this.cartes4(l) }, regles, this.avancee(l, jour));
  }
  // Saisie du soir : les J faits hors du site, en un seul bloc. Un J qui n'est plus à faire (fait entre-temps) est laissé de côté. Renvoie combien sont notés.
  saisir(l: { id: string; r: Rang; renfort: boolean; s: Ressenti | null }[]): Promise<number | null> {
    return this.seule(async () => {
      const auj = this.aujourdhui();
      const faits = l.flatMap((x) => {
        const ligne = this.lignes.get(x.id);
        const e = ligne && this.etat(ligne);
        if (!ligne || (x.renfort ? e!.renfort?.r : e!.seance?.r) !== x.r || (!x.renfort && x.s === null)) return [];
        const ecrits = this.resultat(ligne, x.r, x.renfort, auj, { s: x.s, f: this.photo(this.cartesDe(ligne), auj) });
        return ecrits ? [this.notation(ligne, ecrits)] : [];
      });
      if (faits.length) await this.ecrire(faits.flatMap((x) => x.ops), () => faits.forEach((x) => x.apres()));
      return faits.length;
    });
  }

  // ---- faire un J dans le site (livraison 2) : services/revision.ts tient la séance, et écrit ceci dans le même bloc que sa fin ----------------------
  private exactement(l: Ligne, jid: { r: Rang; renfort: boolean }, jour: number): boolean {
    const e = this.etat(l, jour);
    return jid.renfort ? e.renfort?.r === jid.r && e.renfort.date <= jour : e.seance?.r === jid.r;
  }
  readonly lien: LienTableau = {
    anatomie: (jour) => this.anatomie(jour),
    depart: (j): DepartJ | null => {
      const x = lireIdJ(j), l = x && this.lignes.get(x.ligne), auj = this.aujourdhui();
      if (!x || !l || !this.exactement(l, x, auj)) return null;
      const e = this.etat(l), cartes = this.cartesDe(l), regles = this.d.regles?.();
      const ct = x.renfort ? CONTENU_RENFORT[e.renfort!.taille] : contenuPour(x.r, e.score, regles);
      const reglee = x.renfort ? e.renfort!.duree : this.dureeDe(l, x.r, ct);
      const relecture = relecturePrevue(x.r, x.renfort, ct, cartes.length), qs = x.renfort ? [] : this.d.questions?.()?.jeu(l, x.r, { prev: reglee, cartes: cartes.length, relecture }) ?? [], prev = x.renfort ? reglee : this.dureeDuJ(l, x.r, ct, qs.length);
      return { m: l.m, c: l.c, l: l.id, renfort: x.renfort, cartes, gardes: this.inchanges(l), donnees: { ...(qs.length ? { qs } : {}), ct, prev, ...(x.renfort && ct !== 'complet' && cartes.length ? { max: prev } : {}), ...(relecture ? { rl: { d: null, ms: 0, f: false } } : {}) } };
    },
    etat: (s, jour) => { const x = lireIdJ(s.j ?? ''), l = x && this.lignes.get(x.ligne); return !l ? 'supprime' : this.exactement(l, x, jour) ? 'a-faire' : 'passe'; },
    finir: (s, jour, reponse, qcm): EcritureJ | null => {
      const x = lireIdJ(s.j ?? ''), l = x && this.lignes.get(x.ligne);
      if (!l || !this.exactement(l, x, jour)) return null;
      // Aucune de ses questions faite : mon temps se compare à un J sans questions, sinon il ferait prévoir des J trop courts.
      const prev = s.qs?.length && !qcm ? Math.min(s.prev!, this.dureeDuJ(l, x.r, s.ct!, 0)) : s.prev!;
      const ecrits = this.resultat(l, x.r, x.renfort, jour, { s: null, f: this.photo(this.cartesDuJ(l, s), jour, reponse), ct: s.ct!, prev, ms: tempsJ(s), t: nbTours(s), q: !!qcm, ...(qcm?.n === undefined ? {} : { n: qcm.n }), ...(s.rl && !s.rl.ms ? { sr: true as const } : {}) });
      return ecrits && this.notation(l, ecrits);
    },
    annuler: (s): EcritureJ | null => {
      const x = lireIdJ(s.j ?? ''), l = x && this.lignes.get(x.ligne);
      if (!l) return null;
      const jours = this.joursDe(l.id);
      if (s.fin === null || jours.find((j) => j.id === s.j)?.etat !== 'fait') return { ops: [], apres: () => undefined };
      const der = this.dernierTravail(l.id);
      if (der?.id !== s.j || der!.ms === undefined) return null; // un autre travail depuis, ou ce J noté à la main
      const a = annulerDernier(jours)!;
      return this.notation(l, a.poser, a.supprimer);
    },
    recharger: () => this.recharger(),
  };
  // Les cartes de la ligne ; fiche changée pendant le J au point qu'aucune n'en vienne : celles du J, que je viens de réviser.
  private cartesDuJ(l: Ligne, s: Seance): Carte[] {
    const cartes = this.cartesDe(l), tous = new Set(s.tous ?? []);
    return !tous.size || cartes.some((c) => tous.has(c.id)) ? cartes : [...this.d.cartes().values()].filter((c) => tous.has(c.id) && c.etat === 'active');
  }
  private async noter(l: Ligne, ecrits: JourJ[] | null, supprimes: string[] = []): Promise<JourJ[] | null> {
    if (!ecrits) return null;
    const x = this.notation(l, ecrits, supprimes);
    await this.ecrire(x.ops, x.apres);
    return ecrits;
  }
  private notation(l: Ligne, ecrits: JourJ[], supprimes: string[] = []): EcritureJ {
    const deja = new Set(this.joursDe(l.id).map((j) => j.id));
    return { ops: [
      ...this.inchanges(l), ...ecrits.filter((j) => !deja.has(j.id)).map((j): Op => ({ store: 'jours', id: j.id, attendu: null })),
      ...ecrits.map((j): Op => ({ store: 'jours', put: enregistrement(j) })), ...supprimes.map((x): Op => ({ store: 'jours', supprimer: x })),
    ], apres: () => { this.poserJours(l.id, ecrits, supprimes); this.change(); } };
  }
  // Annule le dernier travail de la ligne (J ou renfort). `dernier` : ce que je vois à l'écran.
  annuler(id: string, dernier: string): Promise<boolean | null> {
    return this.seule(async () => {
      const l = this.exiger(id);
      if (this.dernierTravail(id)?.id !== dernier) return null;
      const a = annulerDernier(this.joursDe(id))!;
      await this.noter(l, a.poser, a.supprimer);
      return true;
    });
  }
  dernierTravail(id: string): JourJ | null {
    const der = dernierFait(this.joursDe(id));
    return this.joursDe(id).find((j) => j.etat === 'fait' && der && j.r === der.r && j.id !== der.id) ?? der;
  }
  // Ressenti du dernier J, corrigé : le score, le contenu du J suivant et la taille du renfort suivent.
  corrigerRessenti(id: string, r: Rang, s: Ressenti): Promise<JourJ[] | null> {
    return this.seule(async () => {
      const l = this.exiger(id);
      const der = dernierFait(this.joursDe(id));
      return !der || der.r !== r ? null : this.noter(l, [{ ...der, s }]);
    });
  }

  // Temps réel corrigé avec « − » et « + », sur un J ou un renfort fait dans le site.
  corrigerTemps(id: string, minutes: number): Promise<JourJ[] | null> {
    return this.seule(async () => {
      const x = lireIdJ(id), l = x && this.lignes.get(x.ligne), j = l && this.joursDe(l.id).find((y) => y.id === id);
      return !j || j.etat !== 'fait' || j.ms === undefined || !Number.isInteger(minutes) || minutes < 1 || minutes > TEMPS_MAX ? null : this.noter(l, [corrige(j, minutes)]);
    });
  }

  // Le temps passé sur la correction, juste après « Terminer », s'ajoute au temps réel du J. Le lendemain, ou J fait hors du site : rien.
  ajouterTemps(id: string, ms: number): Promise<boolean | null> {
    return this.seule(async () => {
      const x = lireIdJ(id), l = x && this.lignes.get(x.ligne), j = l && this.joursDe(l.id).find((y) => y.id === id);
      if (!j || j.etat !== 'fait' || j.ms === undefined || j.d !== this.aujourdhui() || ms < 1000) return null;
      await this.noter(l, [{ ...j, ms: Math.min(TEMPS_MAX * 60_000, j.ms + ms) }]);
      return true;
    });
  }

  // ---- corbeille -----------------------------------------------------------------------------------------------------------------------------------
  supprimer(id: string): Promise<boolean | null> {
    return this.seule(() => this.d.enFile(() => this.d.seulGeneration(async () => {
      const l = this.exiger(id);
      const jours = this.joursDe(id);
      const c = this.chapitreDe(l);
      const arret = c && this.d.oublier(c, id, this.pages(l).pages);
      const avant = await this.d.lireReglage(REGLAGE_ENDORMIES);
      const ops = opsSupprimerLigne(l, jours, avant, this.d.horloge(), c ? this.aEndormir(l, c) : l.pages);
      await this.ecrire([...ops, ...(arret ? [arret] : [])], () => { this.lignes.delete(id); this.jours.delete(id); this.relireEndormies(ops); });
      return true;
    })));
  }
  // Ses pages, sauf celles qui n'ont pas encore de cartes (le générateur ne les a pas commencées).
  private aEndormir(l: Ligne, c: Chapitre): PagesLigne[] {
    const sans = this.d.pasEcrites(c);
    const avec = new Set(this.cartesDuChapitre(c).map((x) => `${x.source.fichier}:${x.source.md5}:${x.source.page}`));
    return l.pages.flatMap((p) => {
      const r: PagesLigne[] = [];
      for (let n = p.de; n <= p.a; n++) {
        if (!avec.has(`${p.fichier}:${p.md5}:${n}`) && sans(p.fichier, p.md5, n)) continue;
        const der = r.at(-1);
        if (der && der.a === n - 1) der.a = n; else r.push({ ...p, de: n, a: n });
      }
      return r;
    });
  }
  // Le même cours a été rajouté entre-temps, ou ses pages données à un autre : le restaurer ferait deux suites de J.
  private refuserDoublon(l: Ligne): void {
    const c = this.chapitreDe(l);
    const plage = c ? situerLignes([l], suitePages(c, this.d.fichiers()), this.d.fichiers()).vues.get(l.id)?.plage : null;
    const autre = c && plage ? this.lignesDuChapitre(c).find((y) => { const v = this.pages(y).plage; return !!v && v[0] <= plage[1] && v[1] >= plage[0]; })
      : this.toutes().find((y) => y.m === l.m && (l.pages.length ? JSON.stringify(y.pages) === JSON.stringify(l.pages) : !y.pages.length && y.j0 === l.j0 && y.titre.trim().toLowerCase() === l.titre.trim().toLowerCase()));
    if (autre) throw new Error(`ce cours (ou une partie de ses pages) est déjà dans le tableau : « ${autre.titre} », cours du ${isoDe(autre.j0).split('-').reverse().join('/')}. Pour retrouver celui-ci avec ses J, supprime d'abord l'autre.`);
  }
  async supprimees(): Promise<LigneSupprimee[]> {
    return ((await this.d.lire('corbeille')) as unknown as LigneSupprimee[]).filter((x) => x.magasin === 'lignes' && Array.isArray(x.jours)).sort((a, b) => b.date - a.date);
  }
  restaurer(cle: string): Promise<Ligne | null> {
    return this.seule(() => this.d.enFile(async () => {
      const x = (await this.supprimees()).find((y) => y.id === cle);
      if (!x) return null;
      this.refuserDoublon(x.enregistrement);
      const ops = opsRestaurerLigne(x, await this.d.lireReglage(REGLAGE_ENDORMIES));
      await this.ecrire(ops, () => { this.lignes.set(x.idOrigine, x.enregistrement); this.jours.set(x.idOrigine, x.jours); this.relireEndormies(ops); });
      return x.enregistrement;
    }));
  }
  private relireEndormies(ops: Op[]): void {
    const o = ops.find((x) => 'put' in x && x.store === 'reglages');
    if (o && 'put' in o) this.endormies = lireEndormies(o.put.valeur);
  }
  lesVacances = (): Plage[] => this.d.vacances();
  dateDuJ = (j0: number, r: Rang): number => dateJ({ j0 }, r, this.d.vacances());
  dernierTourLe = (jour = this.aujourdhui()): boolean => jour >= DERNIER_TOUR;
}
