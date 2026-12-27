// Écriture dans Google Agenda (étape 13, livraison 3) : le seul fichier qui y écrit, et seulement dans l'agenda du site, « Révisions » (« Révisions (TEST) »
// pour la version de test), reconnu par sa marque et vérifié avant le premier envoi. Un J = un événement, à l'identifiant calculé : un envoi répété, coupé ou
// fait par deux appareils ne donne jamais de double. Version stable seulement (étape 13 bis) : une deuxième instance, `personnel`, écrit mes cours et le tutorat dans
// mon agenda principal ; là, avant de changer ou de retirer un événement, elle le relit et vérifie qu'il est bien créé et marqué par le site.
// Le site fait foi : rien de ce qui est lu ici ne change mes données. Dépendances passées : testé sans navigateur.
import type { AgendaBrut } from '../domain/agenda';
import { agendasDuSite, agendaNeuf, comparer, corps, differences, estCalcule, estFixe, garderHeures, idGoogle, lireEnvoye, type Envoi, type Envoye, type EvenementSite, type Voulu } from '../domain/envoiAgenda';
import { ETIQUETTE, PRINCIPAL } from '../domain/agenda';
import type { Edition } from '../domain/espace';
import { attenteAvantEssai, classerErreur, refusDe } from '../domain/google';
import { jourRevision } from '../domain/revision';
import { ErreurGoogle, type DepsDrive } from './drive';

const BASE = 'https://www.googleapis.com/calendar/v3';
const CHAMPS = 'kind,nextPageToken,items(id,status,summary,description,start(date,dateTime),end(date,dateTime),transparency,recurringEventId,recurrence,colorId,reminders,extendedProperties(private))';
export const DELAI_MS = 60_000; // envoi une minute après le dernier changement
export const OUVERTURE_MS = 5_000; // à l'ouverture et au retour dans l'app : ce qui attendait part presque tout de suite
const ATTENTE_MAX_MS = 5 * 60_000; // des changements sans fin ne repoussent pas l'envoi plus loin
const ECART_MS = 350; // 3 demandes par seconde au plus
const ESSAIS = 5;
const PAGES_MAX = 100;
const CREATION_MS = 2 * 60_000; // création sans réponse : l'agenda est cherché avant d'être créé de nouveau
const REPRISES_MIN = [1, 5, 15, 30, 60];
const GARDER_TOUS_LES = 10;

export const ID_ENVOI = 'envoi';
export const ID_ENVOI_PERSO = 'envoi-personnel';
interface Garde { // magasin `placements` : recréable, jamais sauvegardé
  id: typeof ID_ENVOI | typeof ID_ENVOI_PERSO;
  compte: string | null;
  agenda: string | null;
  creation: number | null; // demande de création partie, réponse pas encore reçue
  depuis: number; // jour de création de l'agenda
  controle: number | null; // jour du dernier contrôle complet
  recree: number | null; // jour où il a fallu le recréer : dit à l'écran ce jour-là
  envoyes: Envoye[];
}
export interface DepsEnvoi {
  google: DepsDrive;
  personnel?: true; // mon agenda principal, version stable seulement
  version: Edition;
  compte: () => string | null;
  lire: () => Promise<Record<string, unknown>[]>;
  garder: (l: Record<string, unknown>) => void;
  pret: () => boolean; // données, sauvegarde et agenda lus : avant, une liste incomplète ferait retirer des J
  arret: () => boolean; // pendant un envoi : données en train d'être remplacées, ou lecture seule
  voulus: () => Voulu[];
  attendreSession: (tache: () => Promise<void>) => void;
  sessionExpiree: () => void;
  horloge: () => number;
  minuteur: (f: () => void, ms: number) => () => void; // renvoie de quoi l'annuler
  journal: (quoi: string, e: unknown) => void;
}
export type EtatEnvoi = 'attente' | 'controle' | 'envoi' | 'a-jour' | 'attente-session' | 'echec';
class AgendaParti extends Error {}
class Interrompu extends Error {}

export class EnvoiAgenda {
  etat: EtatEnvoi = 'attente';
  erreur: ErreurGoogle | null = null;
  fait = 0;
  total = 0;
  fini: number | null = null; // heure du dernier envoi réussi
  private g: Garde;
  private envoyes = new Map<string, Envoye>();
  private charge = false;
  private lecture = 0; // change quand mes données sont remplacées : l'envoi en cours s'arrête, sa liste est à refaire
  manque = false; // un envoi prévu n'a pas pu partir : tout n'était pas lu
  private demande = false; // contrôle complet demandé, pas encore fait
  private verifie: { id: string; autres: string[]; compte: string | null } | null = null; // l'agenda où écrire, vérifié depuis l'ouverture
  private travaille = false;
  private encore = false; // demandé pendant un envoi : un autre suit
  private auPlusTard = Infinity;
  private annuler: (() => void) | null = null;
  private echecs = 0;
  private derniere = 0; // heure du dernier appel
  private ecouteurs = new Set<() => void>();
  constructor(private d: DepsEnvoi) {
    if (d.personnel && d.version !== 'stable') throw new Error('La version de test n\'écrit jamais dans l\'agenda personnel.');
    this.g = this.neuf();
  }
  private get ident(): Garde['id'] { return this.d.personnel ? ID_ENVOI_PERSO : ID_ENVOI; }
  private neuf = (): Garde => ({ id: this.ident, compte: this.d.compte(), agenda: null, creation: null, depuis: this.aujourdhui(), controle: null, recree: null, envoyes: [] });
  private aujourdhui = (): number => jourRevision(this.d.horloge());
  surChangement = (f: () => void): (() => void) => { this.ecouteurs.add(f); return () => this.ecouteurs.delete(f); };
  private notifier(): void { this.ecouteurs.forEach((f) => f()); }
  get recree(): boolean { return this.g.recree === this.aujourdhui() && this.g.compte === this.d.compte(); }
  get autres(): number { return this.verifie?.autres.length ?? 0; } // agendas du site en trop
  get cree(): boolean { return this.g.agenda !== null && this.g.compte === this.d.compte(); }

  // Au démarrage, et quand mes données ont été remplacées (`remplacees`) : ce que je croyais avoir envoyé ne vaut plus, tout est vérifié avant d'écrire.
  async charger(remplacees = false): Promise<void> {
    const l = (await this.d.lire()).find((x) => x.id === this.ident) as unknown as Garde | undefined;
    const valable = l && Array.isArray(l.envoyes) && l.envoyes.every((e) => typeof e?.id === 'string' && typeof e.v?.objet === 'string') && Number.isInteger(l.depuis);
    this.g = valable ? { ...this.neuf(), ...l } : this.neuf();
    if (remplacees) Object.assign(this.g, { controle: null, envoyes: [] });
    this.envoyes = new Map(this.g.envoyes.map((e) => [e.v.objet, e]));
    this.lecture++;
    this.charge = true;
    if (remplacees && valable) this.garder();
  }
  private garder(): void { const l = this.ligne(); if (l) this.d.garder(l); }
  // La ligne telle qu'elle doit être dans la base ; null : rien n'a jamais été envoyé.
  ligne(): Record<string, unknown> | null {
    if (this.g.agenda === null && this.g.creation === null) return null;
    this.g.envoyes = [...this.envoyes.values()];
    return structuredClone(this.g) as unknown as Record<string, unknown>;
  }

  // ---- quand envoyer ---------------------------------------------------------------------------------------------------------------------------------
  // `ouverture` : ouverture, retour dans l'app, réseau ou session revenus.
  prevoir(ouverture = false): void {
    if (!this.d.compte() || !this.charge) return;
    if (this.etat === 'echec' && !ouverture && !this.manque) return; // la reprise est déjà prévue, ou c'est à moi de régler le refus
    const t = this.d.horloge();
    this.auPlusTard = Math.min(this.auPlusTard, t + (ouverture ? OUVERTURE_MS : ATTENTE_MAX_MS));
    this.programmer(Math.min(DELAI_MS, this.auPlusTard - t));
  }
  private programmer(ms: number): void {
    this.annuler?.();
    this.annuler = this.d.minuteur(() => { this.annuler = null; void this.envoyer(); }, Math.max(0, ms));
  }
  // « Tout vérifier » : l'agenda est relu en entier, comme à la première ouverture du jour.
  toutVerifier = (): Promise<void> => { this.echecs = 0; this.demande = true; return this.envoyer(); };

  async envoyer(): Promise<void> {
    if (this.travaille) { this.encore = true; return; }
    if (!this.d.compte() || !this.charge) return;
    this.manque = !this.d.pret();
    if (this.manque && this.demande) { this.etat = 'attente'; this.notifier(); } // « Tout vérifier » : l'écran dit ce qu'il attend
    if (this.manque) return; // le prochain `prevoir`, quand tout est lu, le fait partir (`auPlusTard` reste)
    if (!this.d.google.jeton()) return this.attendre();
    this.annuler?.();
    this.annuler = null;
    this.auPlusTard = Infinity;
    this.travaille = true;
    this.encore = false;
    let suite = false;
    try {
      const rien = await this.unEnvoi();
      this.erreur = null;
      this.echecs = 0;
      this.etat = 'a-jour';
      if (!rien) this.fini = this.d.horloge();
      suite = this.encore;
    } catch (e) {
      if (e instanceof Interrompu) { this.etat = 'attente'; this.prevoir(true); } else this.echouer(e);
    }
    this.travaille = false;
    this.notifier();
    if (suite) await this.envoyer();
  }
  private echouer(e: unknown): void {
    this.erreur = e instanceof ErreurGoogle ? e : new ErreurGoogle('definitive', 0, 'L\'envoi dans Google Agenda a échoué.');
    this.etat = 'echec';
    if (this.erreur.classe === 'session') { this.d.sessionExpiree(); this.attendre(); return; }
    // Jamais l'erreur d'origine : elle pourrait citer un cours. Le réseau coupé n'est pas un défaut du site : rien au journal.
    if (!(this.erreur.classe === 'passagere' && this.erreur.statut === 0)) this.d.journal('envoi agenda', new Error(`${this.erreur.message}${this.erreur.refus ? ` (${this.erreur.refus})` : ''}`));
    // Un refus que je dois régler moi-même n'est pas réessayé en boucle : « Tout vérifier », ou la prochaine ouverture.
    if (!this.erreur.refus) this.programmer(REPRISES_MIN[Math.min(this.echecs++, REPRISES_MIN.length - 1)]! * 60_000);
  }
  private attendre(): void {
    if (this.etat === 'attente-session') return; // déjà en file
    this.etat = 'attente-session';
    this.d.attendreSession(() => { this.etat = 'attente'; return this.envoyer(); });
    this.notifier();
  }

  // ---- un envoi --------------------------------------------------------------------------------------------------------------------------------------------
  private async unEnvoi(encore = true): Promise<boolean> {
    const compte = this.d.compte(), auj = this.aujourdhui(), { lecture } = this;
    if (this.g.compte !== compte) { this.g = this.neuf(); this.envoyes.clear(); this.verifie = null; }
    const voulus = this.d.voulus(), reste = (): Envoi[] => differences(garderHeures(voulus, this.envoyes, auj), this.envoyes, this.g.depuis, auj)
      .filter((x) => !this.d.personnel || (x.quoi === 'poser' ? x.v.jour : this.envoyes.get(x.objet)?.v.jour ?? auj) >= auj); // agenda personnel : le passé n'est plus touché
    if (this.d.personnel && !voulus.length && this.g.agenda === null) return true; // rien d'importé : mon agenda n'est même pas lu
    const complet = this.demande || this.g.controle !== auj || !this.g.agenda;
    if (!complet && !reste().length) return true;
    try {
      this.passer(complet ? 'controle' : 'envoi');
      if (complet) this.verifie = null;
      const change = await this.trouver(voulus.some((v) => v.jour >= auj));
      if (change === null) return true; // rien à y mettre : pas d'agenda vide créé d'avance
      if (complet || change) await this.controler(voulus, auj);
      if (this.lecture !== lecture) throw new Interrompu();
      const l = reste();
      this.passer('envoi', l.length);
      if (l.length) { this.g.controle = null; this.garder(); } // envoi coupé, réponse perdue, app fermée : l'agenda est relu avant d'écrire de nouveau
      await this.appliquer(l, compte, lecture);
      this.g.controle = auj;
      if (complet) this.demande = false;
      return false;
    } catch (e) {
      if (!(e instanceof AgendaParti)) throw e;
      if (!encore) throw new ErreurGoogle('passagere', 404, 'Google ne retrouve pas ton agenda pour l\'instant.');
      this.verifie = null; // supprimé pendant que l'app était ouverte : `trouver` le cherche dans la liste, et ne le recrée que s'il n'y est plus
      this.demande = true;
      return await this.unEnvoi(false);
    } finally {
      if (this.g.compte === this.d.compte()) this.garder();
    }
  }
  private passer(etat: EtatEnvoi, total = 0): void { this.etat = etat; this.fait = 0; this.total = total; this.notifier(); }
  private async appliquer(l: Envoi[], compte: string | null, lecture: number): Promise<void> {
    let refus: ErreurGoogle | null = null, suite = 0;
    for (const x of l) {
      try {
        this.continuer(compte, lecture);
        const id = x.quoi === 'poser' ? await this.poser(x.v, x.id) : null;
        if (x.quoi === 'retirer') await this.retirer(x.id);
        this.continuer(compte, lecture);
        if (x.quoi === 'poser') this.envoyes.set(x.v.objet, { id: id!, v: x.v }); else this.envoyes.delete(x.objet);
        suite = 0;
      } catch (e) {
        if (!(e instanceof ErreurGoogle) || e.classe !== 'definitive' || e.refus || ++suite >= 3) throw e;
        refus = e; // un événement refusé n'empêche pas les autres
      }
      if (++this.fait % GARDER_TOUS_LES === 0) this.garder();
      this.notifier();
    }
    if (refus) throw refus;
  }

  // Compte changé ou données remplacées en route : la liste est à refaire.
  private continuer(compte: string | null, lecture: number): void { if (this.d.compte() !== compte || this.lecture !== lecture || this.d.arret()) throw new Interrompu(); }

  // ---- l'agenda du site ---------------------------------------------------------------------------------------------------------------------------------------
  // Cherché dans la liste de mes agendas, par sa marque. Une panne n'est jamais prise pour une absence : `pages` lève alors une erreur.
  // Vrai : ce n'est plus celui que je connaissais, son contenu est à lire. Null : il n'y en a pas, et rien à y mettre.
  private async trouver(creer: boolean): Promise<boolean | null> {
    const compte = this.d.compte(), avant = this.g.agenda;
    if (this.verifie?.compte === compte) return false;
    if (this.d.personnel) { this.g.agenda = PRINCIPAL; this.verifie = { id: PRINCIPAL, autres: [], compte }; return avant !== PRINCIPAL; }
    const l = await this.pages<AgendaBrut & { accessRole?: string }>('users/me/calendarList', { maxResults: '250', showHidden: 'true', fields: 'kind,nextPageToken,items(id,description,primary,deleted,accessRole)' }, 'calendar#calendarList');
    let [id, ...autres] = agendasDuSite(l, this.d.version);
    if (!id) {
      if (this.g.creation !== null && Math.abs(this.d.horloge() - this.g.creation) < CREATION_MS) throw new ErreurGoogle('passagere', 0, 'Google n\'a pas encore confirmé la création de l\'agenda.');
      if (!creer) { Object.assign(this.g, { agenda: null, creation: null }); this.perdre(); return null; }
      id = await this.creer(compte);
    } else if (id !== avant) this.perdre();
    if (this.d.compte() !== compte) throw new Interrompu();
    Object.assign(this.g, { agenda: id, creation: null });
    this.verifie = { id, autres, compte };
    return id !== avant;
  }
  // Plus rien de connu dans l'agenda : seules les heures des J faits servent encore (`garderHeures`).
  private perdre(): void { for (const [objet, e] of this.envoyes) this.envoyes.set(objet, { ...e, perdu: true }); }
  private async creer(compte: string | null): Promise<string> {
    const avant = this.g.agenda !== null, auj = this.aujourdhui();
    this.g.creation = this.d.horloge();
    this.garder(); // noté avant : réponse perdue ou app fermée, il est cherché avant d'être créé de nouveau
    let r: { id?: unknown };
    try { r = await this.demander<{ id?: unknown }>('POST', 'calendars', agendaNeuf(this.d.version), compte, 1); } catch (e) {
      if (e instanceof ErreurGoogle && e.classe !== 'passagere') this.g.creation = null; // refusée pour de bon : rien n'a été créé
      throw e;
    }
    if (typeof r?.id !== 'string' || !r.id) throw new ErreurGoogle('passagere', 200, 'Réponse inattendue de Google Agenda.');
    this.perdre();
    Object.assign(this.g, { depuis: auj, recree: avant ? auj : null });
    return r.id;
  }
  // Tout ce que l'agenda contient, comparé à ce qu'il doit montrer : ce qui a été effacé ou déplacé à la main est remis, les doubles partent.
  private async controler(voulus: Voulu[], auj: number): Promise<void> {
    const neuf = this.g.depuis === auj && ![...this.envoyes.values()].some((e) => !e.perdu);
    const { id: agenda, autres } = this.verifie!;
    let lus: Envoye[];
    try { lus = await this.contenu(agenda); } catch (e) { throw estParti(e) ? new AgendaParti() : e; }
    const { envoyes, doubles, premier } = comparer(lus, voulus, this.envoyes, this.d.version, auj);
    this.envoyes = envoyes;
    this.g.depuis = neuf ? premier : Math.min(this.g.depuis, premier);
    for (const id of doubles) await this.retirer(id);
    for (const a of autres) for (const e of await this.contenu(a)) await this.retirer(e.id, a);
  }
  // Pas `singleEvents` : un J que j'aurais répété à la main redevient un seul événement.
  private contenu = async (agenda: string): Promise<Envoye[]> => (await this.pages<EvenementSite>(`calendars/${encodeURIComponent(agenda)}/events`, { maxResults: '2500', privateExtendedProperty: `${ETIQUETTE.version}=${this.d.version}`, fields: CHAMPS }, 'calendar#events'))
    .map((e) => (this.d.personnel && !this.aMoi(e) ? null : lireEnvoye(e, this.d.version))).filter((e) => e !== null);
  // Agenda personnel : créé par le site (identifiant calculé) ET marqué par lui (étiquette de cette version, type de cours ou de tutorat). Tout le reste est à moi.
  private aMoi(e: EvenementSite): boolean {
    const p = e.extendedProperties?.private, objet = p?.[ETIQUETTE.objet];
    return !!e.id && !!objet && p?.[ETIQUETTE.version] === this.d.version && estFixe(p[ETIQUETTE.type]) && estCalcule(e.id, this.d.version, objet);
  }

  // ---- un événement ----------------------------------------------------------------------------------------------------------------------------------------------
  private async retirer(id: string, agenda?: string): Promise<void> {
    try { await this.evenement('DELETE', id, undefined, agenda); } catch (e) { if (!estParti(e)) throw e; }
  }
  // Renvoie l'identifiant de l'événement. Effacé à la main : il est remis en service ; si Google refuse, un nouveau prend le numéro suivant.
  private async poser(v: Voulu, connu: string | null): Promise<string> {
    if (connu && (await this.remplacer(connu, v))) return connu;
    // Le dernier numéro est toujours libre ; s'il servait deux fois (réponse perdue), le contrôle du jour retire le double.
    for (const n of [0, 1, 2, this.aujourdhui(), this.d.horloge()]) {
      const id = idGoogle(this.d.version, v.objet, n);
      if (id === connu) continue;
      try {
        await this.evenement('POST', null, { id, ...corps(v, this.d.version) });
        return id;
      } catch (e) {
        if (estParti(e)) throw new AgendaParti(); // un ajout « introuvable » : c'est l'agenda qui manque
        if (!(e instanceof ErreurGoogle) || e.statut !== 409) throw e;
      }
      if (await this.remplacer(id, v)) return id; // existe déjà : la réponse s'était perdue, ou il avait été effacé
    }
    throw new ErreurGoogle('definitive', 409, 'Google refuse cet événement.');
  }
  private async remplacer(id: string, v: Voulu): Promise<boolean> {
    try {
      const r = await this.evenement<{ status?: string }>('PUT', id, corps(v, this.d.version));
      return r?.status !== 'cancelled';
    } catch (e) {
      if (estParti(e) || (e instanceof ErreurGoogle && e.statut === 403 && e.classe === 'definitive' && !e.refus)) return false;
      throw e;
    }
  }
  // La seule porte vers un événement : toujours dans l'agenda vérifié depuis l'ouverture, du compte lié.
  private async evenement<T>(methode: 'POST' | 'PUT' | 'DELETE', id: string | null, envoi?: Record<string, unknown>, agenda = this.verifie?.id): Promise<T> {
    const a = this.verifie;
    if (!a || !agenda || a.compte !== this.d.compte() || (agenda !== a.id && !(methode === 'DELETE' && a.autres.includes(agenda)))) throw new Interrompu();
    const adresse = `calendars/${encodeURIComponent(agenda)}/events${id === null ? '' : `/${encodeURIComponent(id)}`}`;
    if (this.d.personnel && id !== null) { // relu juste avant : pas à nous, il est traité comme introuvable, donc jamais touché
      const lu = await this.demander<EvenementSite>('GET', adresse, undefined, a.compte);
      if (lu?.id !== id || !this.aMoi(lu)) throw new ErreurGoogle('definitive', 404, 'Cet événement n\'a pas été créé par le site.');
    }
    return this.demander<T>(methode, adresse, envoi, a.compte);
  }

  // ---- appels ---------------------------------------------------------------------------------------------------------------------------------------------------------
  private async pages<T>(chemin: string, parametres: Record<string, string>, genre: string): Promise<T[]> {
    const tout: T[] = [];
    let page: string | undefined;
    for (let n = 0; n < PAGES_MAX; n++) {
      const r = await this.demander<{ kind?: string; items?: T[]; nextPageToken?: string }>('GET', `${chemin}?${new URLSearchParams({ ...parametres, ...(page ? { pageToken: page } : {}) })}`, undefined, this.d.compte());
      if (r?.kind !== genre || (r.items !== undefined && !Array.isArray(r.items))) break;
      tout.push(...(r.items ?? []));
      page = r.nextPageToken;
      if (!page) return tout;
    }
    throw new ErreurGoogle('definitive', 200, 'Réponse inattendue de Google Agenda.');
  }
  // Une demande à la fois, espacées ; une panne passagère est réessayée de plus en plus tard. Refaire la même demande ne crée jamais de double.
  private async demander<T>(methode: 'GET' | 'POST' | 'PUT' | 'DELETE', chemin: string, envoi: Record<string, unknown> | undefined, compte: string | null, essais = ESSAIS): Promise<T> {
    for (let essai = 0; ; essai++) {
      const reste = this.derniere + ECART_MS - this.d.horloge();
      if (reste > 0) await this.d.google.dormir(Math.min(reste, ECART_MS));
      if (this.d.compte() !== compte) throw new Interrompu();
      const jeton = this.d.google.jeton();
      if (!jeton) throw new ErreurGoogle('session', 401, 'Pas de session Google utilisable.');
      this.derniere = this.d.horloge();
      let statut = 0, texte = '';
      try {
        const r = await this.d.google.fetch(`${BASE}/${chemin}`, { method: methode, headers: { Authorization: `Bearer ${jeton}`, ...(envoi ? { 'Content-Type': 'application/json' } : {}) }, ...(envoi ? { body: JSON.stringify(envoi) } : {}) });
        texte = await r.text(); // coupée au milieu : comme si elle n'était jamais arrivée
        statut = r.status;
        if (r.ok) return (texte ? JSON.parse(texte) : null) as T;
      } catch { statut = 0; }
      const classe = classerErreur(statut, texte);
      if (classe === 'session') throw new ErreurGoogle('session', statut, 'Session Google expirée.');
      if (classe === 'definitive') throw new ErreurGoogle('definitive', statut, `Google a refusé la demande (code ${statut}).`, refusDe(statut, texte));
      if (essai + 1 >= essais) throw new ErreurGoogle('passagere', statut, 'Google ne répond pas pour l\'instant.');
      await this.d.google.dormir(attenteAvantEssai(essai));
    }
  }
}
const estParti = (e: unknown): boolean => e instanceof ErreurGoogle && (e.statut === 404 || e.statut === 410);
