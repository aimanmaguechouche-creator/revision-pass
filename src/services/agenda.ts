// Lecture de Google Agenda (étape 13, livraison 2) : le seul fichier qui l'appelle, et il ne fait que LIRE. Agendas cochés seulement, du lundi de cette semaine au
// 18 avril, toutes les pages. Un agenda est lu en entier ou pas du tout : une lecture ratée garde la dernière bonne, avec son heure, et ne veut jamais
// dire « agenda vide ». Ce qui est lu va dans le magasin `agenda-lu` (recréable) : ni sauvegardé, ni dans le journal. Dépendances passées : testé sans navigateur.
import { lireAgendas, lireEvenement, parJour, type AgendaBrut, type AgendaGoogle, type Evenement, type EvenementBrut, type Passage, type ReglagesAgenda } from '../domain/agenda';
import { lundiDe } from '../domain/emploiDuTemps';
import { DERNIER_TOUR } from '../domain/methodeJ';
import { isoDe, jourRevision } from '../domain/revision';
import { ErreurGoogle, lireJson, type DepsDrive } from './drive';

const BASE = 'https://www.googleapis.com/calendar/v3';
const CHAMPS = 'kind,nextPageToken,items(id,status,summary,start(date,dateTime),end(date,dateTime),transparency,eventType,recurringEventId,attendees(self,responseStatus),extendedProperties(private))';
const PAGES_MAX = 100; // jamais une boucle sans fin
export const FRAIS_MS = 5 * 60_000; // au retour dans l'app, rien n'est relu avant

type LigneListe = { id: 'liste'; compte: string | null; agendas: AgendaGoogle[]; retires: AgendaGoogle[] };
type LigneAgenda = { id: string; compte: string | null; agenda: string; nom: string; lu: number; evenements: Evenement[] };
export interface DepsAgenda {
  google: DepsDrive;
  compte: () => string | null; // identifiant du compte lié
  reglages: () => ReglagesAgenda;
  lire: () => Promise<Record<string, unknown>[]>; // magasin `agenda-lu`
  garder: (l: Record<string, unknown>[]) => void; // le remplace en entier
  double?: (e: Evenement) => boolean; // cours ou tutorat que le site connaît déjà : il le bloque lui-même, l'événement ne compte pas une deuxième fois
  attendreSession: (tache: () => Promise<void>) => void;
  sessionExpiree: () => void;
  horloge: () => number;
  journal: (quoi: string, e: unknown) => void;
  change: () => void; // ce que l'agenda bloque a changé : le plan est à revoir
}
export type EtatAgenda = 'jamais' | 'lecture' | 'a-jour' | 'attente-session' | 'echec';

export class LecteurAgenda {
  etat: EtatAgenda = 'jamais';
  erreur: ErreurGoogle | null = null;
  agendas: AgendaGoogle[] = []; // tous ceux que Google montre, sauf ceux du site
  retires: AgendaGoogle[] = []; // cochés, mais plus dans le compte Google
  private lus = new Map<string, LigneAgenda>();
  private reussi: { a: number; compte: string | null } | null = null; // dernière lecture entière depuis l'ouverture, et de quel compte
  private encore = false; // mes choix ont changé pendant une lecture
  private memo: { r: ReglagesAgenda; auj: number; compte: string | null; jours: Map<number, Passage[]> } | null = null;
  private ecouteurs = new Set<() => void>();
  constructor(private d: DepsAgenda) {}
  surChangement = (f: () => void): (() => void) => { this.ecouteurs.add(f); return () => this.ecouteurs.delete(f); };
  notifier = (): void => this.ecouteurs.forEach((f) => f());

  // ---- ce qui est lu ---------------------------------------------------------------------------------------------------------------------------------
  // Relu de la base au démarrage, avant le premier plan : sinon un J serait placé sur un événement, puis déplacé. Un autre compte lié : rien n'est repris.
  async charger(): Promise<void> {
    const l = (await this.d.lire()).filter((x) => x.compte === this.d.compte());
    const liste = l.find((x) => x.id === 'liste') as unknown as LigneListe | undefined;
    this.agendas = Array.isArray(liste?.agendas) ? liste.agendas : [];
    this.retires = Array.isArray(liste?.retires) ? liste.retires : [];
    this.lus = new Map((l as unknown as LigneAgenda[]).filter((x) => typeof x.agenda === 'string' && Number.isFinite(x.lu) && Array.isArray(x.evenements)).map((x) => [x.agenda, x]));
    this.memo = null;
    this.reussi = null;
    if (this.etat !== 'lecture') this.etat = 'jamais'; // données remplacées (restauration) : à relire tout de suite
  }
  private coches = (): string[] => this.d.reglages().coches.filter((id) => !this.retires.some((a) => a.id === id));
  // Ce qui a été lu avec un autre compte Google ne compte plus.
  private ligne = (id: string): LigneAgenda | null => { const l = this.lus.get(id); return l && l.compte === this.d.compte() ? l : null; };
  evenements = (): Evenement[] => this.coches().flatMap((id) => this.ligne(id)?.evenements ?? []);
  jour(jour: number): Passage[] {
    const r = this.d.reglages(), auj = jourRevision(this.d.horloge()), compte = this.d.compte();
    if (this.memo?.r !== r || this.memo.auj !== auj || this.memo.compte !== compte) this.memo = { r, auj, compte, jours: parJour(this.evenements(), new Set(r.ignores), lundiDe(auj)) };
    const { double } = this.d;
    return (this.memo.jours.get(jour) ?? []).filter((x) => !double?.(x.evenement));
  }
  // Ce qui bloque ce jour-là : le seul point d'entrée du placement. Jamais un jour passé : le plan commence aujourd'hui.
  bloque = (jour: number): Passage[] => (jour < jourRevision(this.d.horloge()) ? [] : this.jour(jour).filter((x) => x.etat === 'bloque'));
  // L'heure de la plus ancienne lecture utilisée ; `null` : rien n'a encore été lu.
  get lu(): number | null {
    const l = this.coches().flatMap((id) => this.ligne(id)?.lu ?? []);
    return l.length ? Math.min(...l) : null;
  }
  // Agendas cochés jamais lus : leurs événements ne sont pas connus, l'écran le dit.
  get manquants(): string[] { return this.coches().filter((id) => !this.ligne(id)).map((id) => this.agendas.find((a) => a.id === id)?.nom ?? 'Agenda principal'); }

  // ---- lire -------------------------------------------------------------------------------------------------------------------------------------------------
  // À l'ouverture, au retour dans l'app et à la reconnexion : seulement si la dernière lecture a plus de 5 minutes, n'est pas allée au bout, ou vient d'un autre compte.
  async siBesoin(): Promise<void> {
    if (this.etat === 'lecture') return; // déjà en cours : une seule suffit
    if (this.etat === 'a-jour' && this.reussi?.compte === this.d.compte() && Math.abs(this.d.horloge() - this.reussi.a) < FRAIS_MS) return;
    await this.actualiser();
  }
  async actualiser(): Promise<void> {
    if (this.etat === 'lecture') { this.encore = true; return; }
    if (!this.d.google.jeton()) return this.attendre();
    const avant = JSON.stringify([...this.lus.values()].map((x) => [x.agenda, x.evenements]));
    this.etat = 'lecture';
    this.notifier();
    try {
      this.erreur = await this.lireTout();
      this.etat = this.erreur ? 'echec' : 'a-jour';
      if (!this.erreur) this.reussi = { a: this.d.horloge(), compte: this.d.compte() };
      else this.noter();
    } catch (e) {
      this.erreur = e instanceof ErreurGoogle ? e : new ErreurGoogle('definitive', 0, 'La lecture de l\'agenda a échoué.');
      this.etat = 'echec';
      if (this.erreur.classe === 'session') { this.d.sessionExpiree(); this.attendre(); } else this.noter();
    }
    this.memo = null;
    if (JSON.stringify([...this.lus.values()].map((x) => [x.agenda, x.evenements])) !== avant) this.d.change();
    this.notifier();
    if (this.encore) { this.encore = false; await this.actualiser(); }
  }
  // Jamais l'erreur d'origine : elle pourrait citer un événement. Le réseau coupé n'est pas un défaut du site : rien au journal.
  private noter(): void { if (this.erreur && !(this.erreur.classe === 'passagere' && this.erreur.statut === 0)) this.d.journal('agenda', new Error(`${this.erreur.message}${this.erreur.refus ? ` (${this.erreur.refus})` : ''}`)); }
  private attendre(): void {
    this.etat = 'attente-session';
    if (this.d.compte()) this.d.attendreSession(() => this.siBesoin());
    this.notifier();
  }
  // Renvoie l'erreur d'un agenda que Google refuse : les autres sont lus quand même. Une panne (réseau, session) arrête tout.
  private async lireTout(): Promise<ErreurGoogle | null> {
    const compte = this.d.compte();
    const agendas = lireAgendas(await this.pages<AgendaBrut>('users/me/calendarList', { maxResults: '250', showHidden: 'true', fields: 'kind,nextPageToken,items(id,summary,summaryOverride,description,primary,deleted)' }, 'calendar#calendarList'));
    const coches = this.d.reglages().coches, presents = new Map(agendas.map((a) => [a.id, a]));
    const connus = new Map([...this.retires, ...this.agendas].map((a) => [a.id, a]));
    const neufs = new Map<string, LigneAgenda>();
    let refus: ErreurGoogle | null = null, panne: unknown = null;
    for (const a of agendas) {
      if (!coches.includes(a.id)) continue;
      try {
        neufs.set(a.id, { id: `agenda:${a.id}`, compte, agenda: a.id, nom: a.nom, evenements: await this.lireAgenda(a.id), lu: this.d.horloge() });
      } catch (e) {
        if (!(e instanceof ErreurGoogle) || e.classe !== 'definitive') { panne = e; break; }
        refus = e;
      }
    }
    if (this.d.compte() !== compte) { this.encore = true; return null; } // le compte lié a changé pendant la lecture : rien n'en est gardé, tout est relu
    this.agendas = agendas;
    this.retires = coches.filter((id) => !presents.has(id)).map((id) => connus.get(id) ?? { id, nom: 'Agenda' });
    // Un agenda qui n'a pas pu être lu garde sa dernière bonne lecture ; un agenda parti, ou décoché, s'en va.
    this.lus = new Map(agendas.filter((a) => coches.includes(a.id)).flatMap((a) => { const l = neufs.get(a.id) ?? this.ligne(a.id); return l ? [[a.id, l] as const] : []; }));
    this.d.garder([{ id: 'liste', compte, agendas, retires: this.retires } satisfies LigneListe, ...this.lus.values()] as unknown as Record<string, unknown>[]);
    if (panne) throw panne;
    return refus;
  }
  private async lireAgenda(id: string): Promise<Evenement[]> {
    const auj = jourRevision(this.d.horloge());
    if (auj >= DERNIER_TOUR) return []; // plus aucun J : rien à lire
    // En temps universel, un peu plus large que mes jours de révision (4 h, heure de Paris) : le tri se fait ensuite, sans décalage horaire écrit en dur.
    const l = await this.pages<EvenementBrut>(`calendars/${encodeURIComponent(id)}/events`, { singleEvents: 'true', maxResults: '2500', maxAttendees: '1', timeMin: `${isoDe(lundiDe(auj))}T00:00:00Z`, timeMax: `${isoDe(DERNIER_TOUR)}T04:00:00Z`, fields: CHAMPS }, 'calendar#events');
    return l.map(lireEvenement).filter((e): e is Evenement => e !== null);
  }
  // Toutes les pages, ou une erreur. Une réponse qui n'a pas la forme attendue n'est jamais prise pour une liste vide.
  private async pages<T>(chemin: string, parametres: Record<string, string>, genre: string): Promise<T[]> {
    const tout: T[] = [];
    let page: string | undefined;
    for (let n = 0; n < PAGES_MAX; n++) {
      const r = await lireJson<{ kind?: string; items?: T[]; nextPageToken?: string }>(`${BASE}/${chemin}?${new URLSearchParams({ ...parametres, ...(page ? { pageToken: page } : {}) })}`, this.d.google);
      if (r?.kind !== genre || (r.items !== undefined && !Array.isArray(r.items))) break;
      tout.push(...(r.items ?? []));
      page = r.nextPageToken;
      if (!page) return tout;
    }
    throw new ErreurGoogle('definitive', 200, 'Réponse inattendue de Google Agenda.');
  }
}
