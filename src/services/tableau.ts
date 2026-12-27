// Tableau de suivi (étape 12) : le seul service qui écrit les lignes et les J. Une action = un seul bloc dans la base (la ligne, ses J et la demande de
// flashcards ensemble), refusé si les données ont changé ailleurs. Rien d'autre que ce qui a eu lieu n'est enregistré : dates, retards, renforts et pages
// retrouvées dans une nouvelle fiche sont recalculés à chaque lecture. Toutes les dépendances sont passées : testé sans navigateur.
import type { Chapitre, FichierSuivi } from '../domain/chapitres';
import type { Carte } from '../domain/flashcards';
import { matiere, MATIERES, type IdMatiere } from '../domain/matieres';
import {
  annulerDernier, estRenfort, CARTES_MAX, dateJ, DERNIER_TOUR, dernierFait, etatLigne, finirJ, finirRenfort, jourSemaine, listeDuJour, minuteDuJour, reponsesPassees, SECONDES_PAR_CARTE,
  contenuPour, CONTENU_RENFORT, dureeJ, idJ, idRenfort, type ReglesJ, type Mesure, type Contenu,
  scoreLigne, type Difficulte, type Entree, type EtatLigne, type Horaire, type JourJ, type Ligne, type Longueur, type Ouvert, type PagesLigne, type Photo, type Rang, type Reponses, type Ressenti,
} from '../domain/methodeJ';
import { equilibrer, SANS_CHOIX, type Choix, type Essai, type JourneePlacee } from '../domain/equilibre';
import { avancerAvantRepos } from '../domain/repos';
import { fraicheur, lireIdJ, prevision, relecturePrevue, scoreChapitre, TEMPS_MAX, type Fraicheur, type JourMesure } from '../domain/faireJ';
import { cartesDesLignes, pagesDe, situerLignes, suitePages, type Etendue, type PageSuite, type Situation, type VuePages } from '../domain/pagesLigne';
import { attendusDe, choixDeCote, cleDuPlan, creneauDuSoir, enAttente, encoreJuste, idPlan, joursAvecJ0Reporte, modeDuPlan, planDuJour, planIndicatif, reserveJ0, resteDuPlan, retardDesDimanches, seancesApresRepos, seancesPrevues, supposerFait, type Attente, type ModeChoix, type OptionsPlan, type Place, type Plan, type PlanGarde, type Prevue } from '../domain/placement';
import { estFerie, jourPlagesLe, occupation, plagesDuJour, retirer, tempsUtile, type Bloc, type Journee, type ReglagesPlages } from '../domain/plages';
import { isoDe, jourRevision, vacancesLe, type Entree as Note, type Plage, type Suivi } from '../domain/revision';
import { cartesEndormies, lireEndormies, opsRestaurerLigne, opsSupprimerLigne, REGLAGE_ENDORMIES, type LigneSupprimee, type PagesEndormies } from '../domain/tableau';
import { ressemblance, titreIdentique } from '../domain/versions';
import { tempsJ, nbTours, type Seance } from '../domain/seance';
import { ErreurBase, type Op } from './base';
import type { Anatomie, DepartJ, EcritureJ, LienTableau } from './revision';

const corrige = ({ sr: _, ...j }: JourJ, minutes: number): JourJ => ({ ...j, ms: minutes * 60_000 });
export interface DepsTableau {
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
export interface NouvelleLigne { id: string; m: IdMatiere; chapitre: Chapitre | null; titre: string; j0: number; plage: Etendue | null; pagesVues?: PagesLigne[]; dif: Difficulte; long: Longueur; fin?: number | null; reponses?: Reponses } // `fin` : heure de fin du CM ; `pagesVues` : celles que l'écran montrait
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
  sansPlace: Entree[]; // « Pas de place aujourd'hui », dans l'ordre de priorité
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
}
interface Preparation { o: OptionsPlan; repousses: Entree[]; notables: Entree[]; vacances: boolean; repos: boolean; facultatif: Entree[]; rattrape: number; limite: number | null; anatomie: Anatomie | null }
interface VueChapitre { suite: PageSuite[]; situation: Situation; ligneDe: Map<string, string>; endormies: Set<string> }

export class Tableau {
  private lignes = new Map<string, Ligne>();
  private jours = new Map<string, JourJ[]>();
  private endormies: PagesEndormies[] = [];
  charge = false;
  version = 0;
  private occupe = false;
  private plan: PlanGarde | null = null; // celui d'aujourd'hui
  private essai: { jour: number; choix: Choix } | null = null; // le choix en train d'être essayé pour ce jour-là (équilibrage, veille d'un repos), sinon celui du plan gardé
  private cache: { cles: unknown[]; chapitres: Map<string, VueChapitre>; duChapitre: Map<string, Carte[]> } | null = null;
  constructor(private d: DepsTableau) {}

  async recharger(): Promise<void> {
    const [lignes, jours, endormies] = [await this.d.lire('lignes'), await this.d.lire('jours'), await this.d.lireReglage(REGLAGE_ENDORMIES)];
    this.lignes = new Map((lignes as unknown as Ligne[]).filter((l) => typeof l.j0 === 'number' && Array.isArray(l.pages)).map((l) => [l.id, l]));
    this.jours = new Map();
    for (const j of jours as unknown as JourJ[]) this.jours.set(j.ligne, [...(this.jours.get(j.ligne) ?? []), j]);
    this.endormies = lireEndormies(endormies);
    this.plan = ((await this.d.lire('placements')) as unknown as PlanGarde[]).find((p) => p.id === idPlan(this.aujourdhui()) && Array.isArray(p.places) && Array.isArray(p.attendus) && Array.isArray(p.sansPlace)) ?? null;
    this.charge = true;
    this.change();
  }
  private change(): void { this.version++; this.cache = null; }

  // ---- lecture ---------------------------------------------------------------------------------------------------------------------------
  aujourdhui = (): number => jourRevision(this.d.horloge());
  toutes = (): Ligne[] => [...this.lignes.values()].sort((a, b) => a.j0 - b.j0 || a.cree - b.cree || a.id.localeCompare(b.id));
  // Pour le plan seulement : mes cours, et les cours importés que je n'ai pas encore ajoutés. Partout ailleurs, `toutes` : un J prévu ne se commence pas, ne
  // se note pas, n'est pas compté en retard et n'a pas de carte.
  private sansPrevus = false; // « Simuler une date » : seulement mes vrais cours
  private prevues: { cles: unknown[]; lignes: Ligne[] } | null = null;
  private lignesPrevues(): Ligne[] {
    if (!this.d.prevus || this.sansPrevus) return [];
    const cles = [this.version, this.aujourdhui(), this.d.prevus.version(), this.d.chapitres()];
    if (!this.prevues || cles.some((x, i) => x !== this.prevues!.cles[i])) this.prevues = { cles, lignes: this.d.prevus.lignes(this.toutes(), this.aujourdhui()) };
    return this.prevues.lignes;
  }
  private lignesDuPlan = (): Ligne[] => { const l = this.lignesPrevues(); return l.length ? [...this.toutes(), ...l] : this.toutes(); };
  ligne = (id: string): Ligne | undefined => this.lignes.get(id);
  joursDe = (id: string): JourJ[] => this.jours.get(id) ?? [];
  chapitreDe = (l: Pick<Ligne, 'm' | 'c'>): Chapitre | undefined => (l.c === null ? undefined : this.d.trouver(l.m, l.c));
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
  // Pour le générateur : les pages de ces lignes dans la fiche montrée.
  pagesDesLignes = (ids: string[]): PagesLigne[] => ids.flatMap((id) => { const l = this.lignes.get(id); if (!l) return []; const v = this.pages(l); return v.etat === 'a-verifier' ? [] : v.pages; }); // à vérifier : aucune, ma réponse d'abord
  duJour = (ids: string[]): boolean => ids.some((id) => this.lignes.get(id)?.j0 === this.aujourdhui());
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
    const cartes = this.cartesDe(l), jours = this.joursDe(l.id);
    return { ligne: l, chapitre: this.chapitreDe(l), pages: this.pages(l), etat: this.etat(l, jour), cartes: this.photo(cartes, this.aujourdhui()), fraicheur: fraicheur(jours, cartes.map((c) => this.d.historique(c.id)), jour, this.d.vacances()) };
  }
  private etat = (l: Ligne, jour = this.aujourdhui()): EtatLigne => etatLigne(l, this.joursDe(l.id), jour, this.d.vacances(), this.d.regles?.(), this.avancee(l, jour));
  private equilibre = (): boolean => this.d.equilibre?.() ?? false;
  private choix(jour = this.aujourdhui()): Choix {
    if (this.essai) return this.essai.jour === jour ? this.essai.choix : SANS_CHOIX;
    const p = this.plan, mode = this.mode(jour);
    if (!mode || p?.jour !== jour || jour !== this.aujourdhui()) return SANS_CHOIX;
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
    const { seance, suivant } = etatLigne(l, this.joursDe(l.id), jour, this.d.vacances(), this.d.regles?.());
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
    if (this.lignesDuPlan().some((l) => l.j0 === jour && (l.prevu || this.etat(l).seance?.r === 0))) return true;
    return this.d.plages().cours[jourSemaine(jour)]! && !estFerie(jour) && !vacancesLe(jour, this.d.vacances()) && !vacancesLe(jour, this.d.pause()) && this.d.journee(jour).matin !== 'aucun';
  }
  // Ce qui est prévu ces jours-là, pour le dire avant de valider : tout ce qui attend aujourd'hui, et ce qui tombe les autres jours.
  prevusLe(jours: number[]): { j: number; renforts: number; minutes: number } {
    const auj = this.aujourdhui();
    const l = jours.flatMap((d): { renfort: boolean; duree: number }[] => { if (d !== auj) return seancesPrevues(this.lignesDuPlan(), this.joursDe, auj, d, this.d.vacances(), this.d.regles?.()); const x = this.liste(); return [...x.aujourdhui, ...x.prevus, ...x.prevusSansPlace, ...x.sansPlace, ...x.repousses, ...x.facultatif].filter((e) => !e.avance); }); // avancé : compté à sa date
    const renforts = l.filter((x) => x.renfort).length;
    return { j: l.length - renforts, renforts, minutes: l.reduce((s, x) => s + x.duree, 0) };
  }
  // Son retard vient seulement d'un jour de repos : chaque jour depuis sa date était en repos (ou en vacances).
  reporte(e: Pick<Entree, 'ligne' | 'renfort' | 'r' | 'regroupes' | 'date'>, jour = this.aujourdhui()): boolean {
    const v = this.d.vacances(), des = e.renfort ? e.date : dateJ(e.ligne, Math.min(e.r, ...e.regroupes) as Rang, v);
    const jours = Array.from({ length: Math.max(0, jour - des) }, (_, k) => des + k).filter((d) => !vacancesLe(d, v));
    // Son J0 lui-même reporté par un repos, puis fait : le J1 ne pouvait venir que le lendemain.
    const j0 = this.joursDe(e.ligne.id).find((j) => j.r === 0 && j.etat === 'fait');
    const apresJ0 = j0 && e.ligne.j0 < j0.d && !(e.r === 0 && !e.renfort) && this.reporte({ ligne: e.ligne, renfort: false, r: 0, regroupes: [], date: e.ligne.j0 }, j0.d) ? j0.d : -Infinity;
    return jours.length > 0 && jours.every((d) => this.repos(d) || d <= apresJ0);
  }
  // La veille d'un repos : les J de ces jours-là que ce jour peut prendre. `null` : ce jour n'est pas la veille d'un repos.
  private avantRepos(jour: number, minute: number, sansCartes?: ReadonlySet<string>): Choix | null {
    const jours = this.reposApres(jour);
    if (!jours.length) return null;
    if (!(this.d.pret?.() ?? true) || jour >= DERNIER_TOUR) return SANS_CHOIX;
    const avant = this.choix(jour), travailles = this.travailles(jour);
    const candidats = this.toutes().flatMap((l) => {
      const { seance, renfort, suivant } = etatLigne(l, this.joursDe(l.id), jour, this.d.vacances(), this.d.regles?.());
      return seance || (renfort && renfort.date <= jour) || travailles.has(l.id) || !suivant || suivant.r < 3 || suivant.date > jours.at(-1)! ? [] : [idJ(l.id, suivant.r)];
    });
    const essayer = (c: Choix): JourneePlacee => this.avec(jour, c, () => { const { o } = this.preparerPlan(jour, minute, sansCartes); return { o, plan: planDuJour(o) }; });
    return this.garderFaits(jour, avant, avancerAvantRepos({ candidats, avant, essayer }));
  }
  // Un jour qui n'est pas aujourd'hui (demain, « Simuler une date ») : rien n'est gardé.
  private placerJour(jour: number, sansCartes?: ReadonlySet<string>): ListeJour {
    const faire = (): ListeJour => { const x = this.preparerPlan(jour, 0, sansCartes); return this.enListe(x, planDuJour(x.o)); };
    const choix = this.avantRepos(jour, 0, sansCartes);
    return choix ? this.avec(jour, choix, faire) : faire();
  }
  private cartes4 = (l: Ligne): number => this.cartesDe(l).filter((c) => this.d.historique(c.id).at(-1)?.[1] === 4).length;
  scoreDuChapitre = (c: Chapitre): { score: number; cours: number } | null => { const l = this.lignesDuChapitre(c).map((x) => scoreLigne(this.joursDe(x.id))).filter((x) => x !== null); const score = scoreChapitre(l); return score === null ? null : { score, cours: l.length }; };
  // Dernier J de chaque ligne fait dans le site sans ressenti (app fermée juste après la dernière carte) : à donner.
  sansRessenti = (): { ligne: Ligne; jour: JourJ }[] => this.toutes().flatMap((ligne) => { const jour = dernierFait(this.joursDe(ligne.id)); return jour && (jour.s ?? null) === null && jour.ms !== undefined ? [{ ligne, jour }] : []; });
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
    if (this.lignesPrevues().some((l) => matiere(l.m)?.anatomie && this.etat(l, jour).seance?.r === 0)) return null; // J0 d'anatomie prévu ce jour-là
    const ailleurs = new Set(lignes.filter((l) => { const j = this.etat(l, jour).seance; return j?.r === 1 || (j?.date ?? 0) >= jour || faitLe(l, false); }).map((l) => l.id));
    const cartes = this.d.anatomie!.dues(jour).filter((c) => { const l = this.ligneDe(c); return !l || !ailleurs.has(l); }).map((c) => c.id);
    return cartes.length ? { etat: 'a-faire', min, cartes } : null;
  }
  // ---- le plan (étape 13) ------------------------------------------------------------------------------------------------------------------
  // Tout ce dont le plan d'un jour a besoin. `sansCartes` : cartes à ne pas compter (demain : celles d'aujourd'hui, supposées faites).
  private preparerPlan(jour: number, minute: number, sansCartes: ReadonlySet<string> = new Set()): Preparation {
    const lignes = this.lignesDuPlan(), reelles = this.toutes(), v = this.d.vacances(), pause = this.d.pause(), regles = this.d.regles?.();
    const mesures: JourMesure[] = lignes.flatMap((l) => this.joursDe(l.id).filter((j) => j.ms !== undefined).map((j) => ({ ...j, m: l.m })));
    const { ordre: tous, vacances, rattrape } = listeDuJour(lignes, [...this.jours.values()].flat(), {
      auj: jour, vacances: v, cartes4: this.cartes4, prevoir: (l, renfort, r, depart) => prevision(mesures, { m: l.m, r, renfort, depart, q: false }), // questions : quand elles seront dans le site
      ...(regles ? { regles } : {}), ...(jour === this.aujourdhui() && this.d.commence ? { commence: this.d.commence } : {}), avance: (l) => this.avancee(l, jour),
    });
    const repos = this.repos(jour), choix = this.choix(jour);
    const ailleurs = new Set(choix.repousses);
    const repousses = tous.filter((e) => ailleurs.has(e.id) && !e.commence), notables = tous.filter((e) => e.avance && !e.commence && !choix.avances.includes(e.id));
    const ordre = tous.filter((e) => !repousses.includes(e) && !notables.includes(e)); // repoussé mais commencé quand même : il revient
    const anatomie = this.anatomie(jour);
    const enAnatomie = new Set(anatomie?.cartes);
    const attend = this.avecJ(jour);
    for (const e of [...repousses, ...notables]) attend.delete(e.ligne.id); // son J n'est plus aujourd'hui : ses cartes à revoir, si
    const dues = MATIERES.flatMap((m) => this.d.dues(m.id, jour)).filter((c) => !enAnatomie.has(c.id) && !sansCartes.has(c.id)).map((c) => this.ligneDe(c));
    const j = this.d.journee(jour), { periodes, cours } = this.d.plages();
    const j0DuJour = lignes.filter((l) => l.j0 === jour);
    const { plages, soir } = plagesDuJour(jourPlagesLe(periodes, jour), j.matin, j0DuJour.some((l) => matiere(l.m)?.anatomie));
    const limite = vacancesLe(jour, pause) ? null : this.d.limite();
    const dernierAjout = reelles.length ? Math.max(...reelles.map((l) => jourRevision(l.cree))) : null, auj = this.aujourdhui();
    const enRepos = Array.from({ length: Math.min(60, Math.max(0, auj - (dernierAjout ?? auj))) }, (_, k) => auj - k).filter(this.repos).map((d): Plage => [d, d]);
    // Le J0 d'anatomie du soir ne prend rien sur l'après-midi : il ne fait pas baisser la réserve.
    const leSoir = soir ? j0DuJour.find((l) => matiere(l.m)?.anatomie) : undefined;
    const reserve = reserveJ0({
      minute, sansCours: !cours[jourSemaine(jour)] || vacances || repos || limite === null || estFerie(jour) || j.matin === 'aucun' || jour >= DERNIER_TOUR || (!this.sansPrevus && !!this.d.prevus?.couvert(jour)), // CM importés : leurs J0 ont déjà leur place
      ajoutes: j0DuJour.filter((l) => l !== leSoir).reduce((t, l) => t + dureeJ(l, 0, 'normal', 0, regles), 0),
      dernierAjout, auj, creux: [...v, ...pause, ...enRepos], // malade une semaine : je n'ai pas arrêté d'ajouter mes cours
    });
    return {
      repousses, notables: repos ? [] : notables, vacances, repos, rattrape, limite, anatomie, facultatif: vacances || repos ? [...ordre.filter((e) => !e.ligne.prevu), ...(repos ? notables : [])] : [],
      o: {
        minute, plages, soir, pris: this.pris(jour), ordre: vacances || repos ? [] : ordre, limite: limite === null ? null : Math.max(0, limite - rattrape), eclair: !vacances && !repos && this.d.eclair(jour) ? 20 : 0,
        anatomie: anatomie && anatomie.etat !== 'fait' && !repos ? anatomie.min : 0, reserve, ceSoir: j.soir, ...(jour === this.aujourdhui() ? { travail: this.d.travail?.() ?? null } : {}),
        // Celles d'un J qui a une place, ou des 15 min d'anatomie, sont dans leur durée.
        cartes: (sansPlace) => repos ? 0 : Math.min(CARTES_MAX, Math.round((dues.filter((l) => !l || !attend.has(l) || sansPlace.has(l)).length * SECONDES_PAR_CARTE) / 60)),
      },
    };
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
    const soirs = sansPlace.filter((e) => e.r === 0 && !e.renfort).map((e) => [e.id, creneauDuSoir(e, o, plan.places)] as const).filter((y): y is readonly [string, number] => y[1] !== null);
    return {
      aujourdhui, prevus: places.filter((e) => e.ligne.prevu), prevusSansPlace: sans.filter((e) => e.ligne.prevu), sansPlace, repousses: x.repousses, notables: x.notables, facultatif: x.facultatif, vacances: x.vacances, repos: x.repos, places: plan.places, utile: Math.floor(tempsUtile(o.plages, o.pris, o.minute) + 1e-6),
      rattrapage: x.rattrape + aujourdhui.filter((e) => [3, 5, 6].includes(e.groupe)).reduce((t, e) => t + e.duree, 0),
      // Ce que le site annonce : seulement ce qui a une place dans le plan. Aucun bloc de cartes : aucune minute de cartes.
      retires: { cartes: placee(plan, 'cartes') ? plan.cartes - plan.cartesSansPlace : 0, anatomie: placee(plan, 'anatomie') ? o.anatomie : 0, eclair: placee(plan, 'eclair') ? o.eclair : 0 }, limite: x.limite, anatomie: x.anatomie, ceSoir: Object.fromEntries(soirs),
    };
  }
  // Le plan d'aujourd'hui, gardé tant qu'il reste juste. Une autre date (« Simuler une date ») : la journée prise depuis son début, rien n'est gardé.
  liste(jour = this.aujourdhui()): ListeJour {
    if (jour !== this.aujourdhui()) { this.sansPrevus = true; try { return this.placerJour(jour); } finally { this.sansPrevus = false; } }
    const x = this.preparerPlan(jour, minuteDuJour(this.d.horloge()));
    const cle = `${cleDuPlan(x.o, x.limite)}${this.equilibre() ? ' équilibré' : ''}${this.mode(jour) === 'approche' ? ' approche' : ''}${x.repos ? ' repos' : ''}${this.reposApres(jour).map((d) => ` avant ${d}`).join('')}`;
    if (this.plan?.jour === jour && encoreJuste(this.plan, x.o, cle)) return this.enListe(x, resteDuPlan(this.plan, x.o));
    const choix = this.avantRepos(jour, x.o.minute) ?? this.equilibrer(jour);
    if (choix) return this.refaire(jour, cle, { ...choix, montres: [...new Set([...this.choix().montres ?? [], ...choix.avances])] });
    const plan = planDuJour(x.o);
    this.poserPlan(this.avecCote({ ...plan, id: idPlan(jour), jour, cle, attendus: attendusDe(x.o) }));
    return this.enListe(x, plan);
  }
  private avecCote = (p: PlanGarde): PlanGarde => { const autres = this.deCote(p.jour); return autres ? { ...p, autres } : p; };
  // ---- équilibrer deux jours qui se suivent (domain/equilibre.ts) ----------------------------------------------------------------------------
  // Du lundi au jeudi, hors vacances et pause, et jamais autour d'un repos. `null` : rien à équilibrer ce jour-là, le plan se fait comme d'habitude.
  private equilibrer(jour: number): Choix | null {
    const loin = [jour, jour + 1].some((x) => vacancesLe(x, this.d.vacances()) || vacancesLe(x, this.d.pause()));
    if (!this.equilibre()) return null;
    if (!(this.d.pret?.() ?? true) || jourSemaine(jour) > 3 || loin || this.mode(jour) !== 'equilibre' || jour + 1 >= DERNIER_TOUR) return SANS_CHOIX;
    const avant = this.choix(), minute = minuteDuJour(this.d.horloge());
    const essayer = (c: Choix): Essai => this.avec(jour, c, () => {
      const { o } = this.preparerPlan(jour, minute), plan = planDuJour(o);
      return { auj: { o, plan }, demain: this.apres(o, plan) };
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
  private refaire(jour: number, cle: string, choix: Choix): ListeJour {
    return this.avec(jour, choix, () => {
      const x = this.preparerPlan(jour, minuteDuJour(this.d.horloge())), plan = planDuJour(x.o);
      this.poserPlan(this.avecCote({ ...plan, ...choix, id: idPlan(jour), jour, cle, attendus: attendusDe(x.o) }));
      return this.enListe(x, plan);
    });
  }
  private poserPlan(p: PlanGarde): void {
    if (!(this.d.pret?.() ?? true)) return;
    this.plan = p;
    this.d.garder?.(p);
  }
  // Demain, en supposant le plan d'aujourd'hui fait : ce qui n'y a pas eu de place attend donc demain, jamais plus loin.
  demain(): ListeJour {
    const x = this.liste(), { cartesSansPlace = 1 } = this.plan ?? {};
    return this.suppose([...x.aujourdhui, ...x.prevus], x.places, cartesSansPlace, (vues) => this.placerJour(this.aujourdhui() + 1, vues));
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
  // Un jour d'après : heures indicatives, « vers 14 h ». `journee` : ce qui ne rentre pas, à sa date.
  aVenir(jour: number): { places: { prevue: Prevue; debut: number }[]; journee: Prevue[] } {
    if (this.repos(jour)) return { places: [], journee: [] };
    // Après un repos : les J de ces jours-là, sauf ceux que la veille prend déjà.
    const avant = this.reposAvant(jour), veille = avant[0]! - 1, auj = this.aujourdhui();
    const pris = new Set((veille === auj ? this.liste() : veille === auj + 1 ? this.demain() : null)?.aujourdhui.filter((e) => e.avance).map((e) => e.id));
    const chome = (d: number): boolean => this.repos(d) || !!vacancesLe(d, this.d.vacances());
    let premier = auj, des = auj;
    while (chome(premier) && premier < DERNIER_TOUR) premier++;
    while (chome(des - 1)) des--;
    const lignes = this.lignesDuPlan();
    const { j0: enRepos, joursDe: sansReport } = premier > auj && this.reposAvant(premier).length ? joursAvecJ0Reporte(lignes, this.joursDe, auj, premier, des, this.d.vacances(), this.d.regles?.()) : { j0: [], joursDe: this.joursDe };
    // CM importé un jour de repos à venir : son J0 attend le premier jour travaillé, les autres viennent après.
    const reports = new Map(lignes.filter((x) => x.prevu && x.j0 > auj && this.repos(x.j0)).map((x) => { let d = x.j0; while (chome(d) && d < DERNIER_TOUR) d++; return [x.id, d]; }));
    const joursDe = (id: string): JourJ[] => (reports.has(id) ? [{ id: idJ(id, 0), ligne: id, r: 0, etat: 'fait', d: reports.get(id)! }] : sansReport(id));
    const j0 = [...(jour === premier && !chome(jour) ? enRepos : []), ...lignes.filter((x) => reports.get(x.id) === jour)], reporte = new Set([...enRepos, ...lignes.filter((x) => reports.has(x.id))].map((x) => x.id));
    const suivent = seancesApresRepos(lignes, joursDe, auj, jour, avant, this.d.vacances(), this.d.regles?.()).filter((x) => !pris.has(x.id));
    const l: Prevue[] = [
      ...j0.map((ligne): Prevue => ({ id: idJ(ligne.id, 0), ligne, renfort: false, r: 0, duree: dureeJ(ligne, 0, 'normal', 0, this.d.regles?.()) })),
      ...suivent.filter((x) => !reporte.has(x.ligne.id) || !suivent.some((y) => y.ligne === x.ligne && y.r > x.r)),
    ];
    const plagesJour = jourPlagesLe(this.d.plages().periodes, jour), pris2 = this.pris(jour);
    // J0 d'anatomie d'un cours importé ce jour-là : les plages et le soir réservé d'un vrai J0 d'anatomie, s'il y tient.
    const anat = l.find((x) => x.r === 0 && !x.renfort && x.ligne.j0 === jour && matiere(x.ligne.m)?.anatomie), { plages, soir } = anat ? plagesDuJour(plagesJour, undefined, true) : { plages: plagesJour.plages, soir: null };
    const t = soir && retirer([soir], pris2).map((h) => ({ ...h, debut: Math.max(h.debut, anat!.dispo ?? 0) })).find((h) => h.fin - h.debut >= anat!.duree);
    const p = planIndicatif(plages, t ? [...pris2, { debut: t.debut, fin: t.debut + anat!.duree }] : pris2, t ? l.filter((x) => x !== anat) : l);
    const de = new Map(l.map((x) => [x.id, x]));
    return { places: [...p.places.map((x) => ({ prevue: de.get(x.id)!, debut: x.debut })), ...(t ? [{ prevue: anat!, debut: t.debut }] : [])].sort((x, y) => x.debut - y.debut), journee: p.journee.map((id) => de.get(id)!) };
  }
  enAttente = (): Attente => enAttente(this.toutes(), this.joursDe, this.aujourdhui(), this.d.vacances(), this.d.regles?.());
  retard = (): ReturnType<typeof retardDesDimanches> => retardDesDimanches(this.toutes(), this.joursDe, this.aujourdhui(), this.d.vacances(), this.d.regles?.(), this.repos);
  // Ce que le formulaire propose pour un chapitre : le prochain morceau de la fiche, et les autres.
  proposer(c: Chapitre, sauf?: string): { suite: PageSuite[]; situation: Situation } {
    const suite = suitePages(c, this.d.fichiers());
    return { suite, situation: situerLignes(this.lignesDuChapitre(c).filter((l) => l.id !== sauf), suite, this.d.fichiers()) };
  }
  // Ligne sans chapitre (sa fiche n'était pas là) : celui qui porte ce titre, s'il est arrivé et s'il n'y a pas de doute entre deux.
  chapitrePropose(l: Ligne): Chapitre | null {
    if (l.c !== null) return null;
    const tous = this.d.chapitres().filter((c) => c.matiere === l.m);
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
      const l: Ligne = { id: x.id, m: x.m, titre, j0: x.j0, ...this.placer(x.m, x.chapitre, x.plage), dif: x.dif, long: x.long, cree: this.d.horloge(), ...(typeof x.fin === 'number' ? { fin: x.fin } : {}) };
      const cartes = x.reponses && x.chapitre && x.plage ? this.cartesFutures(x.chapitre, x.plage) : [];
      const jours = x.reponses ? reponsesPassees(l, x.reponses, this.aujourdhui(), this.d.vacances(), (jour) => this.photo(cartes, jour), this.d.regles?.()) : [];
      const demande = x.chapitre && l.pages.length && !this.d.aChoisir(x.chapitre) ? this.d.preparer(x.chapitre, l.id, l.pages) : null;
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
  corriger(id: string, x: { fin?: number | null; j0?: number; dif?: Difficulte; long?: Longueur; titre?: string; m?: IdMatiere; chapitre?: Chapitre | null; plage?: Etendue | null; pagesVues?: PagesLigne[] }): Promise<Ligne | null> {
    return this.seule(() => this.d.seulGeneration(async () => {
      const avant = this.exiger(id);
      if (x.j0 !== undefined && x.j0 !== avant.j0) this.verifierDate(x.j0);
      const deplace = x.chapitre !== undefined || x.plage !== undefined;
      const c = x.chapitre !== undefined ? x.chapitre : this.chapitreDe(avant) ?? null;
      if (deplace) this.refuserPages(c, x.plage ?? null, id, x.pagesVues);
      const m = x.m ?? avant.m;
      const l: Ligne = { ...avant, m, titre: x.titre?.trim() || (x.chapitre ? x.chapitre.titre : avant.titre), j0: x.j0 ?? avant.j0, dif: x.dif ?? avant.dif, long: x.long ?? avant.long, ...(deplace ? this.placer(m, c, x.plage ?? null) : {}) };
      if (x.fin === null) delete l.fin; else if (x.fin !== undefined) l.fin = x.fin;
      if (JSON.stringify(l) === JSON.stringify(avant)) return avant;
      // Ses anciennes pages ne sont plus demandées ; dans le même chapitre, les deux changements ne font qu'une écriture.
      const ancien = this.chapitreDe(avant);
      const meme = !!c && ancien?.cle === c.cle;
      const arret = deplace && ancien ? this.d.oublier(ancien, id, this.pages(avant).pages, meme ? l.pages : []) : null;
      const demande = deplace && c && l.pages.length && !this.d.aChoisir(c) ? this.d.preparer(c, l.id, l.pages, meme ? arret : null) : null;
      const suite = meme ? [demande ?? arret] : [arret, demande];
      await this.ecrire([...this.inchanges(avant).slice(0, 1), { store: 'lignes', put: enregistrement(l) }, ...suite.filter((o): o is Op => !!o)], () => void this.lignes.set(id, l));
      if (demande) this.d.lancer(c!);
      return l;
    }));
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
      if (!demande) return false;
      await this.ecrire([demande], () => undefined);
      this.d.lancer(c!);
      return true;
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
    const jours = this.joursDe(l.id), v = this.d.vacances(), regles = this.d.regles?.();
    const depart = this.d.commence?.(renfort ? idRenfort(l.id, r) : idJ(l.id, r));
    const y = { ...(depart ? { ct: depart.ct, prev: depart.prev } : {}), ...x };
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
      const prev = x.renfort ? e.renfort!.duree : dureeJ(l, x.r, ct, this.cartes4(l), regles);
      return { m: l.m, c: l.c, l: l.id, renfort: x.renfort, cartes, gardes: this.inchanges(l), donnees: { ct, prev, ...(x.renfort && ct !== 'complet' && cartes.length ? { max: prev } : {}), ...(relecturePrevue(x.r, x.renfort, ct, cartes.length) ? { rl: { d: null, ms: 0, f: false } } : {}) } };
    },
    etat: (s, jour) => { const x = lireIdJ(s.j ?? ''), l = x && this.lignes.get(x.ligne); return !l ? 'supprime' : this.exactement(l, x, jour) ? 'a-faire' : 'passe'; },
    finir: (s, jour, reponse): EcritureJ | null => {
      const x = lireIdJ(s.j ?? ''), l = x && this.lignes.get(x.ligne);
      if (!l || !this.exactement(l, x, jour)) return null;
      const ecrits = this.resultat(l, x.r, x.renfort, jour, { s: null, f: this.photo(this.cartesDuJ(l, s), jour, reponse), ct: s.ct!, prev: s.prev!, ms: tempsJ(s), t: nbTours(s), q: false, ...(s.rl && !s.rl.ms ? { sr: true as const } : {}) });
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
