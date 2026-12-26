// Moteur de sauvegarde (sections 2.3 et 2.3 bis) : verrou au démarrage, recherche des sauvegardes sans identifiant local,
// numéros de révision et conflits, garde-fou, envoi en série (images, contenu, traits, progression) vérifié par empreinte,
// copies datées, restauration définitive et reprise après coupure. Toutes ses dépendances sont injectées : les tests le
// font tourner sur une fausse base et un faux Drive.
import { messageMauvaisCompte, type CompteGoogle, type EtatGoogle } from '../domain/google';
import { compresser, decompresser, md5Hex, sha256Hex } from '../domain/empreintes';
import type { Espace } from '../domain/espace';
import type { FichierSauvegarde } from '../domain/classement';
import {
  FICHIERS, FORMAT_ACTUEL, choisirCourants, coherenceVersions, compter, compterSuivi, gardeFouSuivi, compterParMagasin, controleIntegrite, copieDuJourDue, copieHebdomadaireDue, copiesAElaguer,
  dateCourte, dateParis, decider, effacerIdentifiantsEcriture, estVide, etatSerie, gardeFou, heureParis, minuteParis, migrerEnveloppe, nomDossierCopie, referencesOrphelines, repartirTables,
  revisionApresRestauration, tablesPourFichier, validerEnveloppe, type Courants, type Decision, type Enveloppe, type FichierTrouve, type GenreCopie, type InfoCopie, type Proprietes, type Tables,
} from '../domain/sauvegarde';
import { BaseLocale, ErreurBase, formatPlusRecent, type Meta } from './base';

export class ErreurSauvegarde extends Error {
  constructor(public code: 'abime' | 'plus-recent' | 'introuvable' | 'verification' | 'hors-ligne' | 'copie' | 'modifie', message: string) {
    super(message);
  }
}
import { ClientDrive, echapper, ErreurEdition, MIME_DOSSIER, type ATemps, type MetaDrive } from './driveSauvegarde';
import { ErreurGoogle } from './drive';

export type Phase = 'demarrage' | 'attente-connexion' | 'recherche' | 'recherche-echec' | 'question-premiere' | 'proposition' | 'conflit' | 'attente-serie' | 'pret' | 'lecture-seule';
export type CodeBlocage = 'integrite' | 'refus' | 'plein' | 'mauvais-compte' | 'garde-fou' | 'format-recent' | 'base-recente' | 'verification' | 'place' | 'dossier-corbeille' | 'incoherence' | 'interrompue' | 'inattendu' | 'edition';
export interface Blocage { code: CodeBlocage; message: string; action?: 'envoyer-quand-meme' | 'sortir-corbeille' | 'reessayer' }
export interface ApercuSauvegarde { rev: number; date: string; comptes: Record<string, number>; total: number; corbeille?: boolean; complete: boolean }
export interface Alerte { id: string; texte: string }
export type Indicateur = { etat: 'ok' | 'encours' | 'hors-ligne' | 'bloquee' | 'attente'; libelle: string };

export interface DepsSauvegarde {
  base: BaseLocale;
  drive: ClientDrive;
  espace: Espace;
  horloge: () => number;
  enLigne: () => boolean;
  jetonUtilisable: () => boolean;
  etatGoogle: () => EtatGoogle;
  compte: () => CompteGoogle | null;
  sessionExpiree: () => void;
  mettreEnFile: (cle: string, f: () => Promise<void>) => void;
  build: string;
  dateBuild: string;
  journal: (source: string, e: unknown) => void;
  regroupementMs?: number;
  intervalleTraitsMs?: number;
  relancerMs?: number;
  intervalleSeanceMs?: number; // séance de flashcards : au plus un envoi pendant cette durée
  apresRestauration?: () => void; // la page recharge ses données (l'interface relit tout)
}

interface DonneesLues {
  contenu: Enveloppe;
  traits: Enveloppe;
  progression: Enveloppe;
}
interface Trouve {
  courants: Courants;
  serie: ReturnType<typeof etatSerie>;
  dossierId: string | null;
  corbeille: boolean; // toutes les sauvegardes trouvées sont dans la corbeille de Drive
  lu: number; // heure de cette lecture du Drive
}

// Drive plein : minutes avant le nouvel essai automatique, puis toutes les heures (audit du 22/12/2026, n° 15).
const PLEIN_MIN = [5, 15, 30, 60];
// Envoi incomplet d'un autre appareil (audit du 23/12/2026, n° 1). Celui qui envoie ne lance plus aucun essai avec le même numéro 5 min après le
// début du dernier fichier arrivé ; un essai dure moins de 3 min. L'autre attend 10 min sans aucun changement : plus rien ne peut alors arriver
// sous ce numéro, et sa série peut être lue telle quelle.
const ESSAI_MAX_MS = 5 * 60_000;
const SERIE_ABANDONNEE_MS = 10 * 60_000;
const RELIRE_MS = 10_000; // Drive lu depuis plus longtemps : relu avant d'y écrire
const GROS_FICHIER = 100 * 1024; // premier fichier plus gros : son numéro part d'abord, pour que l'autre appareil voie tout de suite que j'envoie
// Pour reconnaître une version du Drive déjà copiée.
const signature = (t: Trouve): string => FICHIERS.map((f) => { const x = t.courants.choisis[f]; return `${x?.id}/${x?.props?.rev}/${x?.props?.ctx}`; }).join(' ');

const BLOCAGE_CORBEILLE: Blocage = { code: 'dossier-corbeille', message: 'Le dossier de sauvegardes est dans la corbeille de Google Drive (Google l\'y garde 30 jours).', action: 'sortir-corbeille' };

export class Sauvegarde {
  phase: Phase = 'demarrage';
  blocage: Blocage | null = null;
  meta: Meta | null = null;
  enEnvoi = false;
  seriesReussies = 0; // nombre de séries envoyées avec succès depuis l'ouverture (l'interface s'en sert pour « C'est fait »)
  erreurReseau = false;
  message = ''; // phrase de la dernière action : une réussite n'y est écrite que si l'action a vraiment abouti
  private echec = false; // le dernier envoi (ou la dernière relecture du Drive) n'a pas pu se faire
  proposition: { apercu: ApercuSauvegarde; donnees: DonneesLues; trouve: Trouve; revLocale: number } | null = null;
  private revDecision = 0; // révision locale vue au moment de la décision en cours
  conflit: { local: ApercuSauvegarde; drive: ApercuSauvegarde; donnees: DonneesLues; trouve: Trouve; revLocale: number } | null = null;
  doublons: FichierTrouve[] = [];
  private ponctuelles = new Map<string, string>();
  private ecouteurs = new Set<() => void>();
  private minuteur: ReturnType<typeof setTimeout> | null = null;
  private relance: ReturnType<typeof setTimeout> | null = null;
  private enCours: Promise<unknown> | null = null;
  get occupee(): boolean { return this.enCours !== null; } // en train de relire le Drive ou d'y envoyer
  private encore = false;
  private encoreEnSeance = false; // modification signalée pendant un envoi, en séance : notée à part, elle n'enchaîne jamais un envoi
  private forcerGarde = false;
  private enOuverture = false;
  // iPadOS interrompt l'accès à la base : nouvel essai chaque minute et à chaque retour dans l'app. Rouge seulement si ça dure (échecs de suite ET minutes).
  private interruption = { echecs: 0, depuis: 0 };
  private demarrageCoupe = false; // la base n'a pas pu être lue au démarrage : `reprendre` le refait
  constructor(private d: DepsSauvegarde) {}

  // ---- état publié à l'interface -------------------------------------------------------------------------------
  // Alerte venue d'une autre partie du site (fichiers disparus du Drive suivi…), dans la liste provisoire (section 12 bis).
  alerterDepuisAilleurs(id: string, texte: string): void {
    this.ponctuelles.set(id, texte);
    this.notifier();
  }
  retirerAlerte(id: string): void {
    if (this.ponctuelles.delete(id)) this.notifier();
  }
  surChangement(f: () => void): () => void {
    this.ecouteurs.add(f);
    return () => this.ecouteurs.delete(f);
  }
  private notifier(): void {
    this.ecouteurs.forEach((f) => f());
  }
  get compteLie(): string | null {
    return this.d.compte()?.email ?? null;
  }
  get messageLectureSeule(): string {
    return this.d.base.lectureSeule ?? '';
  }
  get enAttente(): number {
    return this.meta ? Math.max(0, this.meta.revisionLocale - this.meta.revisionEnvoyee) : 0;
  }
  indicateur(): Indicateur {
    const heure = (ms: number): string => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(ms);
    if (this.blocage) return { etat: 'bloquee', libelle: 'Sauvegarde bloquée — toucher pour voir' };
    if (this.phase === 'lecture-seule') return { etat: 'bloquee', libelle: 'Lecture seule — toucher pour voir' };
    if (this.phase === 'conflit') return { etat: 'bloquee', libelle: 'Sauvegarde bloquée — toucher pour voir' };
    if (this.phase === 'question-premiere' || this.phase === 'proposition') return { etat: 'attente', libelle: 'Sauvegarde en attente de ta réponse — toucher pour voir' };
    if (this.phase === 'attente-connexion') return { etat: 'attente', libelle: 'Sauvegarde en attente : connecte-toi à Google — toucher pour voir' };
    if (this.phase === 'recherche-echec' || this.phase === 'attente-serie') return { etat: 'attente', libelle: 'Sauvegarde en attente — toucher pour voir' };
    if (this.phase === 'recherche' || this.phase === 'demarrage') return { etat: 'encours', libelle: 'Recherche de ta sauvegarde…' };
    if (this.enEnvoi) return { etat: 'encours', libelle: 'Sauvegarde en cours…' };
    if ((!this.d.enLigne() || this.erreurReseau) && this.enAttente > 0) return { etat: 'hors-ligne', libelle: `Hors ligne : ${this.enAttente} modification${this.enAttente > 1 ? 's' : ''} en attente` };
    if (this.enAttente > 0 && this.d.enLigne() && !this.d.jetonUtilisable()) return { etat: 'attente', libelle: 'Sauvegarde en attente : reconnecte-toi à Google — toucher pour voir' };
    if (this.interruption.echecs ) return { etat: 'attente', libelle: 'Sauvegarde interrompue par l\'iPad : nouvel essai dans la minute' };
    if (this.enAttente > 0) return { etat: 'encours', libelle: this.enSeance ? 'Enregistré sur l\'iPad, envoi sur le Drive dans la minute' : 'Sauvegarde en cours…' };
    const t = this.meta?.derniereSauvegarde;
    return { etat: 'ok', libelle: t ? `Tout est sauvegardé (${heure(t)})` : 'Tout est sauvegardé' };
  }
  alertes(): Alerte[] {
    const l: Alerte[] = [...this.ponctuelles].map(([id, texte]) => ({ id, texte }));
    const t = this.meta?.derniereSauvegarde;
    if (t && this.d.jetonUtilisable() && this.d.horloge() - t > 24 * 3_600_000) {
      const j = Math.floor((this.d.horloge() - t) / 86_400_000);
      l.push({ id: 'retard', texte: j >= 2 ? `Dernière sauvegarde il y a ${j} jours` : 'Dernière sauvegarde il y a plus de 24 heures' });
    }
    if (this.blocage) l.push({ id: `blocage-${this.blocage.code}`, texte: this.blocage.message });
    if (this.doublons.length) l.push({ id: 'doublons', texte: `Plusieurs fichiers de sauvegarde portent le même nom (${this.doublons.length} en plus). Le site utilise le plus récent et n'efface rien.` });
    if (this.meta?.misDeCote.length) l.push({ id: 'mis-de-cote', texte: `${this.meta.misDeCote.length} élément(s) de ta progression pointent vers un contenu absent : ils sont mis de côté, rien n'est effacé. Tu peux restaurer la dernière copie cohérente (Réglages > Sauvegardes et données).` });
    return l;
  }
  alertesNonVues(): number {
    const vues = new Set(this.meta?.alertesVues ?? []);
    return this.alertes().filter((a) => !vues.has(a.id)).length;
  }
  async marquerAlertesVues(): Promise<void> {
    if (!this.meta) return;
    const ids = this.alertes().map((a) => a.id);
    this.meta.alertesVues = [...new Set([...this.meta.alertesVues.filter((i) => ids.includes(i)), ...ids])];
    this.notifier();
    try { await this.d.base.ecrireMeta({ alertesVues: this.meta.alertesVues }); } catch (e) { this.d.journal('alertes', e); }
  }

  // ---- démarrage et verrou ------------------------------------------------------------------------------------
  // `lireLocal` : ce que le site relit dans la base avant tout échange avec le Drive.
  async demarrer(lireLocal: () => Promise<void> = async () => undefined): Promise<void> {
    this.demarrageCoupe = false;
    try {
      await this.d.base.ouvrir();
      this.meta = await this.d.base.lireMeta();
    } catch (e) {
      if (e instanceof ErreurBase && e.code === 'interrompue') { // pas une base illisible : le démarrage reprend tout seul
        this.demarrageCoupe = true;
        this.gererErreur(e, 'démarrage');
        return lireLocal();
      }
      if (e instanceof ErreurBase && e.code === 'base-trop-recente') this.fixerBlocage({ code: 'base-recente', message: e.message });
      else { this.d.journal('base du navigateur', e); this.fixerBlocage({ code: 'inattendu', message: e instanceof Error ? e.message : 'La base du navigateur ne s\'ouvre pas.' }); }
      this.phase = 'lecture-seule';
      this.notifier();
      return lireLocal();
    }
    if (formatPlusRecent(this.meta)) {
      this.d.base.lectureSeule = 'Les données de ce navigateur sont dans un format plus récent que cette version du site. Mets à jour le site.';
      this.phase = 'lecture-seule';
      this.fixerBlocage({ code: 'format-recent', message: this.d.base.lectureSeule });
      return lireLocal();
    }
    this.phase = 'attente-connexion';
    this.notifier();
    await lireLocal();
    await this.ouverture();
  }
  private fixerBlocage(b: Blocage | null): void {
    this.blocage = b;
    this.notifier();
  }
  async rafraichirMeta(): Promise<Meta> {
    this.meta = await this.d.base.lireMeta();
    return this.meta;
  }

  // Appelé au retour au premier plan, au retour du réseau, à la reconnexion : reprend là où le site s'était arrêté.
  async reprendre(): Promise<void> {
    if (this.demarrageCoupe) return this.demarrer(); // cours, flashcards et réglages se relisent de leur côté (`relireBientot`)
    if (this.phase === 'lecture-seule' || this.phase === 'demarrage') return;
    if (this.attentePlein()) return this.planifierRelance();
    if (this.phase === 'pret') return void (await this.envoyer({ relireSeulement: true, forcer: this.blocage?.code === 'plein' }));
    if (this.phase === 'attente-connexion' || this.phase === 'recherche-echec' || this.phase === 'attente-serie') await this.ouverture();
  }

  // Verrou au démarrage : AUCUN envoi tant que les sauvegardes existantes n'ont pas été retrouvées et lues.
  async ouverture(): Promise<void> {
    if (this.enOuverture || !this.meta) return;
    this.enOuverture = true;
    try {
      if (this.d.etatGoogle() === 'mauvais-compte') {
        const c = this.d.compte();
        this.phase = 'attente-connexion';
        return this.fixerBlocage({ code: 'mauvais-compte', message: c ? messageMauvaisCompte(c) : 'Mauvais compte Google.' });
      }
      if (this.blocage?.code === 'mauvais-compte') this.fixerBlocage(null);
      if (!this.d.jetonUtilisable() || !this.d.enLigne()) {
        // Ce navigateur a déjà lu ou écrit la sauvegarde Drive : il peut travailler hors ligne, l'envoi (précédé d'une relecture
        // de Drive) partira au retour de la connexion. Sans cela (premier lancement), on attend la connexion : rien n'est envoyé.
        const m = this.meta!;
        if (m.revisionEnvoyee > 0 || m.comptesDernierDrive !== null) {
          await this.apresVerrou();
          this.phase = 'pret';
          this.erreurReseau = !this.d.enLigne();
          this.finInterruption(); // la base répond ; l'envoi attend maintenant le réseau ou la connexion
          if (this.d.enLigne() && !this.d.jetonUtilisable()) this.d.mettreEnFile('sauvegarde', () => this.reprendre());
          return this.notifier();
        }
        this.phase = 'attente-connexion';
        this.finInterruption();
        return this.notifier();
      }
      this.phase = 'recherche';
      this.message = '';
      this.notifier();
      let trouve: Trouve;
      try {
        trouve = await this.chercher(true);
      } catch (e) {
        // Une recherche en échec ne permet JAMAIS de conclure qu'il n'y a pas de sauvegarde : on n'écrit rien et on attend.
        this.phase = this.gererErreur(e, 'recherche') ? 'recherche-echec' : 'attente-connexion';
        this.planifierRelance();
        return this.notifier();
      }
      await this.rafraichirMeta();
      const snap = await this.d.base.instantane();
      this.revDecision = snap.meta.revisionLocale;
      const decision = await this.decision(trouve, snap.tables, snap.meta);
      await this.appliquerDecision(decision, trouve);
      this.finInterruption();
    } catch (e) {
      this.gererErreur(e, 'ouverture');
      this.phase = 'recherche-echec';
      this.planifierRelance();
    } finally {
      this.enOuverture = false;
      this.notifier();
    }
  }

  private async decision(t: Trouve, tables: Tables, m: Meta): Promise<Decision> {
    // Un envoi coupé d'un contexte disparu (Safari a tout effacé) ne bloque pas pour toujours : sans aucun changement pendant dix minutes, la
    // série coupée est lue telle quelle (contenu ou traits plus récents que la progression : sans danger, section 2.3), sauf si une
    // restauration a été coupée (marque `rst`), où seuls les fichiers de la même restauration sont cohérents. L'heure est gardée dans la
    // base : fermer l'app ne fait pas repartir l'attente de zéro.
    let abandonnee = false;
    if (t.serie.presents && !t.serie.complete && t.serie.contexteDeLaRevMax !== m.ctx) {
      const maintenant = this.d.horloge();
      const vue = m.serieVue;
      if (vue?.signature !== signature(t) || vue.depuis > maintenant) await this.d.base.ecrireMeta({ serieVue: { signature: signature(t), depuis: maintenant } });
      else abandonnee = maintenant - vue.depuis >= SERIE_ABANDONNEE_MS && FICHIERS.every((f) => !t.courants.choisis[f]?.props?.rst);
    }
    return this.decisionBrute(t, tables, m, abandonnee);
  }
  private decisionBrute(t: Trouve, tables: Tables, m: Meta, abandonnee: boolean): Decision {
    return decider({
      vide: estVide(tables),
      jamaisSynchronise: m.revisionEnvoyee === 0 && m.comptesDernierDrive === null,
      enAttente: m.revisionLocale > m.revisionEnvoyee,
      revDrive: t.serie.presents ? t.serie.revMax : null,
      revEnvoyee: m.revisionEnvoyee,
      driveEstNotre: t.serie.contexteDeLaRevMax === m.ctx,
      serieIncomplete: t.serie.presents > 0 && !t.serie.complete && !abandonnee,
      premiereConfirmee: m.premiereConfirmee,
    });
  }

  private async appliquerDecision(decision: Decision, trouve: Trouve): Promise<void> {
    switch (decision) {
      case 'question-premiere':
        this.phase = 'question-premiere';
        return;
      case 'creer':
        await this.apresVerrou();
        this.phase = 'pret';
        this.notifier();
        await this.envoyer({ forcer: true });
        return;
      case 'proposer-restauration': {
        const donnees = await this.lireSauvegardeDrive(trouve);
        this.proposition = { apercu: this.apercu(donnees, trouve), donnees, trouve, revLocale: this.revDecision };
        this.phase = 'proposition';
        return;
      }
      case 'conflit':
        return this.signalerConflit(trouve);
      case 'attendre-serie':
        this.message = 'Une autre copie du site est en train de mettre la sauvegarde à jour. Réessai automatique dans un instant.';
        this.phase = 'attente-serie';
        this.planifierRelance();
        return;
      case 'mettre-a-jour': {
        await this.apresVerrou();
        const donnees = await this.lireSauvegardeDrive(trouve);
        if (!(await this.appliquerDepuisDrive(donnees, trouve, this.revDecision))) return;
        this.phase = 'pret';
        this.notifier();
        await this.envoyer({});
        return;
      }
      case 'rien':
        await this.apresVerrou();
        this.phase = 'pret';
        this.notifier();
        await this.envoyer({});
    }
  }

  // Ce qui se fait strictement APRÈS le verrou (sauvegarde Drive lue : jamais une base vide copiée) et AVANT toute migration.
  private async apresVerrou(): Promise<void> {
    const m = await this.rafraichirMeta();
    if (m.derniereVersionVue !== this.d.build) {
      if (m.derniereVersionVue !== null) await this.copieAvantVersion();
      await this.migrerDonnees();
      await this.d.base.ecrireMeta({ derniereVersionVue: this.d.build });
    }
    await this.d.base.purgerCorbeille(this.d.horloge());
    await this.rafraichirMeta();
  }
  private async migrerDonnees(): Promise<void> {
    // Format 1 : rien à migrer. Quand une étape change la forme des données, la migration (ancien format → nouveau) vient ici
    // et dans MIGRATIONS (domain/sauvegarde.ts), avec son test sur un exemple de l'ancien format.
    const m = await this.rafraichirMeta();
    if (m.formatDonnees < FORMAT_ACTUEL) await this.d.base.ecrireMeta({ formatDonnees: FORMAT_ACTUEL });
  }
  private async copieAvantVersion(): Promise<void> {
    const libelle = `Avant la version du ${dateCourte(this.d.dateBuild)}`;
    try {
      // Pas de session ou pas de réseau : ce n'est pas une erreur, la copie attend simplement dans le navigateur.
      if (!this.d.jetonUtilisable() || !this.d.enLigne()) throw new ErreurGoogle('session', 0, 'Pas de session Google utilisable.');
      const snap = await this.d.base.instantane();
      const trouve = await this.chercher(false);
      const pasDeNouveau = snap.meta.revisionLocale <= snap.meta.revisionEnvoyee;
      if (pasDeNouveau && trouve.serie.complete && !trouve.corbeille) await this.copieCoteDrive('version', trouve, libelle);
      else if (!estVide(snap.tables)) await this.copieDepuisLocal('version', snap, libelle);
    } catch (e) {
      // Drive injoignable : ces données d'avant la migration sont gardées DANS LE NAVIGATEUR, puis envoyées avant tout autre envoi.
      if (!(e instanceof ErreurGoogle && (e.classe === 'session' || e.classe === 'passagere'))) this.d.journal('copie avant la version', e);
      // Une copie par version, jamais écrasée : ni par la version suivante (hors ligne aussi), ni par une reprise après une migration coupée.
      const id = `copie-${this.d.build}`;
      const snap = await this.d.base.instantane();
      if (!(await this.d.base.lire('avant-migration', id))) await this.d.base.ecrire([{ store: 'avant-migration', put: { id, libelle, date: this.d.horloge(), tables: snap.tables, meta: { rev: snap.meta.revisionLocale, vc: snap.meta.versionContenu, vt: snap.meta.versionTraits } } }]).catch((x) => {
        if (x instanceof ErreurBase && x.code === 'interrompue') throw x; // la copie n'est pas faite : l'ouverture recommence dans la minute
        this.d.journal('copie avant la version', x);
      });
      await this.d.base.ecrireMeta({ copieVersionEnAttente: { libelle } });
    }
  }

  // ---- recherche des sauvegardes (sans identifiant local) --------------------------------------------------------
  private requete(...clauses: string[]): string {
    return [`appProperties has { key='app' and value='pass' }`, `appProperties has { key='ed' and value='${this.d.espace.edition}' }`, ...clauses].join(' and ');
  }
  // complet : par propriétés, puis par nom, corbeille comprise. Rapide : seulement les fichiers courants (relecture des révisions).
  private async chercher(complet: boolean): Promise<Trouve> {
    const { drive, espace } = this.d;
    const lu = this.d.horloge();
    let trouves = (await drive.chercher(this.requete(`appProperties has { key='ty' and value='courant' }`))).filter((f) => f.props?.type === 'courant' && f.props.fichier && f.props.ed === espace.edition);
    let dossier: MetaDrive | undefined;
    let modeNom = false;
    if (complet) {
      dossier = (await drive.chercher(this.requete(`appProperties has { key='ty' and value='dossier' }`))).find((f) => f.props?.type === 'dossier');
      if (!trouves.length) {
        // Rien par les propriétés (projet Google changé ?) : on cherche par le nom, dans tout le Drive lisible.
        modeNom = true;
        for (const f of FICHIERS) {
          for (const x of await drive.chercher(`name = '${echapper(espace.nomFichier(f))}'`)) {
            trouves.push(await this.completerProprietes(x, f));
          }
        }
        dossier ??= (await drive.chercher(`name = '${echapper(espace.dossier)}' and mimeType = '${MIME_DOSSIER}'`))[0];
      }
    }
    if (!complet && !trouves.length && this.meta?.idsDrive.progression) return this.chercher(true); // identifiants périmés : recherche complète
    const courants = choisirCourants(trouves.map((t) => ({ f: t.props!.fichier!, t })));
    if (modeNom && trouves.length) {
      // Trouvés par leur nom : leurs propriétés ne sont pas lisibles, la révision vient de leur contenu. Les fichiers inchangés
      // d'une série gardent l'ancienne révision dans leur contenu : la série est jugée complète si les trois sont là.
      const lus = Object.values(courants.choisis);
      const rev = Math.max(...lus.map((c) => c.props?.rev ?? 0));
      for (const c of lus) c.props = { ...c.props!, rev };
    }
    this.doublons = courants.doublons;
    const choisis = Object.values(courants.choisis);
    if (complet && !dossier && !trouves.length && this.meta && Object.keys(this.meta.idsDrive).length) {
      // Le dossier et tous les fichiers ont disparu du Drive (supprimés pour de bon) : les anciens identifiants ne servent plus à rien.
      // Tout est recréé depuis les données de cet appareil ; les images (dont les octets sont gardés ici) repartent aussi.
      await this.d.base.ecrireMeta({ idsDrive: {}, imagesEnvoyees: [] });
      await this.rafraichirMeta();
    }
    const dossierId = dossier?.id ?? (complet ? null : this.meta?.idsDrive.dossier) ?? choisis[0]?.parents?.[0] ?? null;
    const t: Trouve = { courants, serie: etatSerie(courants.choisis), dossierId, corbeille: choisis.length > 0 && choisis.every((c) => c.corbeille), lu };
    return t;
  }
  // Un fichier trouvé par son nom n'a plus ses propriétés (autre projet Google) : on lit son en-tête pour connaître sa révision.
  private async completerProprietes(x: MetaDrive, f: FichierSauvegarde): Promise<MetaDrive> {
    if (x.props?.type === 'courant') return x;
    let rev = 0;
    let ctx = '';
    try {
      const v = validerEnveloppe(JSON.parse(new TextDecoder().decode(await decompresser(await this.d.drive.telecharger(x.id)))), f);
      if (v.ok) { rev = v.enveloppe.rev; ctx = v.enveloppe.ctx; }
    } catch (e) {
      this.d.journal('recherche par nom', e);
    }
    return { ...x, props: { ed: this.d.espace.edition, type: 'courant', fichier: f, rev, ctx } };
  }

  private async lireSauvegardeDrive(t: Trouve): Promise<DonneesLues> {
    const r: Partial<DonneesLues> = {};
    for (const f of FICHIERS) {
      const fichier = t.courants.choisis[f];
      if (!fichier) throw new ErreurSauvegarde('introuvable', `Le fichier « ${f} » de la sauvegarde est introuvable sur le Drive.`);
      r[f] = await this.lireEtVerifier(fichier.id, f);
    }
    const d = r as DonneesLues;
    // Un fichier plus récent que la liste : l'autre appareil envoie en ce moment. Ce mélange porterait déjà son dernier numéro sans avoir sa fin,
    // et l'envoi suivant l'écraserait sans question ni copie : rien n'est gardé, la lecture est refaite.
    if (FICHIERS.some((f) => d[f].rev > (t.serie.revMax ?? 0)) && signature(await this.chercher(false)) !== signature(t)) {
      throw new ErreurGoogle('passagere', 0, 'L\'autre appareil envoie sa sauvegarde en ce moment : la lecture sera refaite.');
    }
    const incoherent = coherenceVersions(d.contenu, d.traits, d.progression);
    if (incoherent) throw new ErreurSauvegarde('abime', incoherent);
    return d;
  }
  // Téléchargé, décompressé, vérifié, migré AVANT de remplacer quoi que ce soit : un fichier coupé ou abîmé ne touche à rien.
  async lireEtVerifier(id: string, f: FichierSauvegarde): Promise<Enveloppe> {
    const octets = await this.d.drive.telecharger(id);
    let brut: unknown;
    try {
      brut = JSON.parse(new TextDecoder().decode(await decompresser(octets)));
    } catch {
      throw new ErreurSauvegarde('abime', `Le fichier « ${f} » de la sauvegarde est abîmé ou incomplet : rien n'a été changé sur cet appareil.`);
    }
    const v = validerEnveloppe(brut, f);
    if (!v.ok) throw new ErreurSauvegarde(v.plusRecent ? 'plus-recent' : 'abime', `${v.raison} Rien n'a été changé sur cet appareil.`);
    this.refuserDonneesDeTest(v.enveloppe, 'sur cet appareil');
    return migrerEnveloppe(v.enveloppe);
  }
  private apercu(d: DonneesLues, t: Trouve): ApercuSauvegarde {
    const tables: Tables = { ...d.contenu.tables, ...d.traits.tables, ...d.progression.tables };
    const dates = [d.contenu.date, d.traits.date, d.progression.date].sort();
    return { rev: Math.max(d.contenu.rev, d.traits.rev, d.progression.rev), date: dates[dates.length - 1] ?? '', comptes: compterParMagasin(tables), total: compter(tables), corbeille: t.corbeille, complete: t.serie.complete };
  }
  async apercuLocal(): Promise<ApercuSauvegarde> {
    const { tables, meta } = await this.d.base.instantane();
    return { rev: meta.revisionLocale, date: meta.derniereSauvegarde ? new Date(meta.derniereSauvegarde).toISOString() : '', comptes: compterParMagasin(tables), total: compter(tables), complete: true };
  }

  // ---- mise à jour depuis Drive, restauration, conflits ------------------------------------------------------
  // Remplace les données locales par celles de Drive (rien n'est en attente, ou l'utilisateur a choisi Drive).
  // Renvoie false (rien n'est remplacé) si une modification locale est arrivée depuis la décision : on la reprend alors depuis le début.
  private async appliquerDepuisDrive(d: DonneesLues, t: Trouve, revAttendue: number, patch: Partial<Meta> = {}): Promise<boolean> {
    const repartition = FICHIERS.map((f) => repartirTables(d[f]));
    const tables: Tables = Object.assign({}, ...repartition.map((r) => r.connues));
    const inconnues = repartition.flatMap((r) => r.inconnues);
    const rev = Math.max(d.contenu.rev, d.traits.rev, d.progression.rev, t.serie.revMax ?? 0); // série coupée : le plus haut numéro peut n'être que sur l'étiquette
    const orphelines = referencesOrphelines(tables).map((o) => String(o.id)); // jamais nettoyées : mises de côté
    const ids = { ...(this.meta?.idsDrive ?? {}), ...(t.dossierId ? { dossier: t.dossierId } : {}), ...Object.fromEntries(FICHIERS.flatMap((f) => (t.courants.choisis[f] ? [[f, t.courants.choisis[f]!.id]] : []))) };
    try {
      await this.d.base.remplacerSauvegarde(tables, inconnues, {
        revisionLocale: rev, revisionEnvoyee: rev, versionContenu: d.contenu.version, versionTraits: d.traits.version, contenuEnvoye: d.contenu.version, traitsEnvoyes: d.traits.version,
        comptesDernierDrive: compter(tables), suiviDernierDrive: compterSuivi(tables), idsDrive: ids, premiereConfirmee: true, derniereSauvegarde: this.d.horloge(), misDeCote: orphelines,
        restaurationEnCours: null, // une restauration coupée est remplacée par ces données : elle ne repart plus avec son ancien numéro
        ...patch,
      }, revAttendue);
    } catch (e) {
      if (!(e instanceof ErreurBase) || e.code !== 'modifie') throw e;
      this.proposition = null;
      this.phase = 'attente-connexion';
      this.notifier();
      void this.ouverture(); // la modification faite entre-temps est maintenant vue : elle donnera un choix (conflit), jamais un effacement
      return false;
    }
    await this.recupererImages(tables['images-ajoutees'] ?? []);
    await this.rafraichirMeta();
    this.d.apresRestauration?.();
    return true;
  }

  // Restauration proposée au démarrage (base locale vide, sauvegarde trouvée) : sort de la corbeille si besoin, puis restaure.
  async restaurerProposition(): Promise<void> {
    const p = this.proposition;
    if (!p) return;
    await this.proteger('restauration', async () => {
      if (p.trouve.corbeille) await this.sortirDeLaCorbeille(p.trouve);
      if (!(await this.appliquerDepuisDrive(p.donnees, p.trouve, p.revLocale))) return;
      this.proposition = null;
      await this.apresVerrou();
      this.phase = 'pret';
      this.notifier();
      await this.envoyer({});
    });
  }
  async confirmerPremiereUtilisation(): Promise<void> {
    if (this.phase !== 'question-premiere') return;
    await this.d.base.ecrireMeta({ premiereConfirmee: true });
    await this.rafraichirMeta();
    await this.apresVerrou();
    this.phase = 'pret';
    this.notifier();
    await this.envoyer({ forcer: true });
  }
  async sortirDeLaCorbeille(t?: Trouve): Promise<void> {
    await this.proteger('corbeille', async () => {
      const trouve = t ?? (await this.chercher(true));
      const dossier = trouve.dossierId;
      if (dossier) await this.d.drive.mettreALaCorbeille(dossier, false);
      for (const f of Object.values(trouve.courants.choisis)) if (f.corbeille) await this.d.drive.mettreALaCorbeille(f.id, false); // un échec n'est pas ignoré : le blocage reste
      if (this.blocage?.code === 'dossier-corbeille') this.fixerBlocage(null);
    });
    if (!t) await this.envoyer({ forcer: true });
  }

  private async signalerConflit(t: Trouve): Promise<void> {
    // Jamais de fusion silencieuse : d'abord une copie de sécurité des DEUX versions sur Drive, puis le choix.
    // Même si l'envoi de l'autre appareil a été coupé en route : les fichiers présents sont copiés tels quels (audit du 22/12/2026, n° 6).
    const snap = await this.d.base.instantane();
    let donnees: DonneesLues;
    try {
      donnees = await this.lireSauvegardeDrive(t);
      await this.copieCoteDrive('securite', t, 'Version Drive avant résolution du conflit');
      await this.copieDepuisLocal('securite', snap, 'Version de cet appareil avant résolution du conflit');
    } catch (e) {
      this.message = 'Deux versions de tes données existent (cet appareil et le Drive), mais leur copie de sécurité n\'a pas encore pu être faite : tant qu\'elle n\'est pas faite, rien n\'est écrasé, ni ici ni sur le Drive.';
      this.planifierRelance();
      throw e;
    }
    this.message = '';
    this.finPlein(); // les deux copies ont trouvé leur place
    this.conflit = { local: await this.apercuLocal(), drive: this.apercu(donnees, t), donnees, trouve: t, revLocale: snap.meta.revisionLocale };
    this.phase = 'conflit';
  }
  async resoudreConflit(choix: 'drive' | 'local'): Promise<void> {
    const c = this.conflit;
    if (!c) return;
    await this.proteger('conflit', async () => {
      if (choix === 'drive') {
        if (!(await this.appliquerDepuisDrive(c.donnees, c.trouve, c.revLocale))) { this.conflit = null; return; }
      } else {
        const rev = revisionApresRestauration(c.drive.rev, this.meta?.revisionLocale);
        // Contenu et traits repartent en entier : la série du Drive doit être celle de cet appareil, jamais un mélange avec l'autre contexte.
        await this.d.base.ecrireMeta({ restaurationEnCours: null, contenuEnvoye: -1, traitsEnvoyes: -1, revisionEnvoyee: c.drive.rev, revisionLocale: rev, idsDrive: { ...(this.meta?.idsDrive ?? {}), ...Object.fromEntries(FICHIERS.flatMap((f) => (c.trouve.courants.choisis[f] ? [[f, c.trouve.courants.choisis[f]!.id]] : []))), ...(c.trouve.dossierId ? { dossier: c.trouve.dossierId } : {}) } });
        await this.rafraichirMeta();
        this.forcerGarde = true;
      }
      this.conflit = null;
      await this.apresVerrou();
      this.phase = 'pret';
      this.notifier();
      await this.envoyer({ forcer: true });
    });
  }

  // Restaurer une ancienne copie ou importer un fichier : DÉFINITIF (section 2.3). Copie de sécurité d'abord ; la version
  // restaurée reçoit une révision au-dessus de TOUS les numéros existants ; envoi immédiat, avec un marqueur de restauration.
  private async restaurerDonnees(d: DonneesLues, images?: Map<string, Uint8Array>, edImages?: 'stable' | 'test', libelleSecurite = 'Avant restauration'): Promise<void> {
    if (!this.d.jetonUtilisable() || !this.d.enLigne()) throw new ErreurSauvegarde('hors-ligne', 'Il faut être connecté à Google et en ligne pour restaurer : la copie de sécurité de l\'état actuel passe par le Drive. Rien n\'a été changé.');
    await this.enCours?.catch(() => undefined);
    const snap = await this.d.base.instantane();
    const trouve = await this.chercher(true);
    if (trouve.corbeille) {
      if (this.phase === 'pret') this.fixerBlocage(BLOCAGE_CORBEILLE);
      throw new ErreurSauvegarde('copie', 'Le dossier de sauvegardes est dans la corbeille de Google Drive : la copie de sécurité y serait aussi. Touche le nuage pour le sortir de la corbeille, puis recommence. Rien n\'a été changé.');
    }
    await this.copierCeQuiSeraEcrase(snap, trouve, libelleSecurite);
    this.dejaCopie = signature(trouve);
    const rev = revisionApresRestauration(trouve.serie.revMax, snap.meta.revisionLocale, snap.meta.revisionEnvoyee);
    const vc = Math.max(snap.meta.versionContenu, d.contenu.version) + 1;
    const vt = Math.max(snap.meta.versionTraits, d.traits.version) + 1;
    const repartition = FICHIERS.map((f) => repartirTables(d[f]));
    const tables: Tables = Object.assign({}, ...repartition.map((r) => r.connues));
    await this.d.base.remplacerSauvegarde(tables, repartition.flatMap((r) => r.inconnues), {
      revisionLocale: rev, versionContenu: vc, versionTraits: vt, premiereConfirmee: true, misDeCote: referencesOrphelines(tables).map((o) => String(o.id)),
      restaurationEnCours: { id: crypto.randomUUID().slice(0, 8), rev, restants: [...FICHIERS] }, imagesEnvoyees: [],
    }, snap.meta.revisionLocale).catch((e) => {
      if (e instanceof ErreurBase && e.code === 'modifie') throw new ErreurSauvegarde('modifie', 'Des modifications ont été faites pendant la préparation de la restauration : rien n\'a été remplacé. Réessaie.');
      throw e;
    });
    this.remplace = true;
    await this.recupererImages(tables['images-ajoutees'] ?? [], images, edImages);
    await this.rafraichirMeta();
    this.forcerGarde = true; // « j'ai déjà confirmé » : le garde-fou des 20 % ne s'applique pas à cet envoi
    if (this.phase !== 'pret') { this.phase = 'pret'; this.notifier(); }
    this.d.apresRestauration?.();
    await this.envoyer({ forcer: true });
  }
  // La restauration écrase cet appareil ET le Drive : chacun est copié d'abord, sauf s'il est déjà tout entier dans l'autre copie. Une copie
  // impossible lève une erreur : rien n'est alors écrasé (audit du 22/12/2026, n° 5).
  private async copierCeQuiSeraEcrase(snap: { tables: Tables; meta: Meta }, t: Trouve, libelle: string): Promise<void> {
    const { revisionLocale, revisionEnvoyee, ctx } = snap.meta;
    const localEnAttente = !estVide(snap.tables) && (revisionLocale > revisionEnvoyee || !t.serie.complete); // pas (ou plus) entier sur le Drive
    const driveDejaVu = t.serie.complete && t.serie.revMax === revisionEnvoyee; // le Drive n'a rien que cet appareil n'ait déjà
    const debutDeCetAppareil = t.serie.contexteDeLaRevMax === ctx && FICHIERS.some((f) => !t.courants.choisis[f]); // son tout premier envoi, coupé
    if (localEnAttente) await this.copieDepuisLocal('securite', snap, libelle);
    if (t.serie.presents && !debutDeCetAppareil && !(localEnAttente && driveDejaVu)) await this.copieCoteDrive('securite', t, localEnAttente ? `${libelle} (version du Drive)` : libelle, true);
  }
  // Restauration, import ou copie des données stables : vrai, et la phrase `reussite`, seulement si les données ont été remplacées.
  private remplace = false;
  private async remplacer(source: string, reussite: string, f: () => Promise<void>): Promise<boolean> {
    this.remplace = false;
    const fini = await this.proteger(source, f);
    if (!this.remplace) {
      if (!/rien n'a été/i.test(this.message)) this.message = `${this.message} Rien n'a été changé.`;
    } else if (!fini || this.meta?.restaurationEnCours) this.message = `${reussite} Attention : elles ne sont pas encore sur ton Drive. Touche le nuage pour voir ce qui est attendu.`;
    else this.message = reussite;
    this.notifier();
    return this.remplace;
  }
  async restaurerCopie(idCopie: string): Promise<boolean> {
    return this.remplacer('restauration', 'Copie restaurée : tes données ont été remplacées.', async () => {
      const fichiers = await this.d.drive.chercher(`'${echapper(idCopie)}' in parents and trashed = false`);
      const donnees = await this.lireCopie(fichiers);
      await this.restaurerDonnees(donnees);
    });
  }
  private async lireCopie(fichiers: MetaDrive[]): Promise<DonneesLues> {
    const r: Partial<DonneesLues> = {};
    for (const f of FICHIERS) {
      const x = fichiers.find((y) => y.props?.fichier === f);
      if (!x) throw new ErreurSauvegarde('abime', `Cette copie est incomplète : le fichier « ${f} » manque. Rien n'a été changé.`);
      r[f] = await this.lireEtVerifier(x.id, f);
    }
    const d = r as DonneesLues;
    const incoherent = coherenceVersions(d.contenu, d.traits, d.progression);
    if (incoherent) throw new ErreurSauvegarde('abime', incoherent);
    return d;
  }
  // `null` : la copie n'a pas pu être lue, `message` dit pourquoi.
  async apercuCopie(idCopie: string): Promise<ApercuSauvegarde | null> {
    let r: ApercuSauvegarde | null = null;
    await this.proteger('aperçu', async () => {
      const donnees = await this.lireCopie(await this.d.drive.chercher(`'${echapper(idCopie)}' in parents and trashed = false`));
      r = this.apercu(donnees, { courants: { choisis: {}, doublons: [] }, serie: { presents: 3, revMax: 0, complete: true, contexteDeLaRevMax: null }, dossierId: null, corbeille: false, lu: 0 });
    });
    return r;
  }

  // ---- envoi ---------------------------------------------------------------------------------------------------
  // Modification enregistrée : l'envoi part quelques secondes après la dernière action (regroupement), un trait d'annotation
  // au plus une fois par minute.
  apresModification(opts: { seulementTraits?: boolean } = {}): void {
    if (this.phase !== 'pret') return void this.notifier();
    if (this.enSeance) { // jamais repoussé par la réponse suivante, jamais enchaîné sur l'envoi en cours
      this.rafraichirMeta().then(() => this.notifier(), () => undefined);
      if (this.enCours) this.encoreEnSeance = true;
      return this.planifierSeance();
    }
    if (this.enCours) this.encore = true; // modification pendant un envoi : un nouvel envoi part juste après
    this.rafraichirMeta().then(() => this.notifier(), () => undefined);
    const attente = opts.seulementTraits ? Math.max(this.d.regroupementMs ?? 3000, (this.meta?.dernierEnvoiTraits ?? 0) + (this.d.intervalleTraitsMs ?? 60_000) - this.d.horloge()) : (this.d.regroupementMs ?? 3000);
    this.annulerMinuteur();
    if (!this.enCours) this.minuteur = setTimeout(() => { this.minuteur = null; void this.envoyer({}); }, attente);
  }
  private annulerMinuteur(): void {
    if (this.minuteur) clearTimeout(this.minuteur);
    this.minuteur = null;
  }
  // Séance de flashcards (étape 10) : chaque réponse est déjà dans la base de l'iPad ; le Drive la reçoit une fois par minute au plus, et tout de
  // suite à la fin de la séance ou en quittant l'app (`envoyerSiEnAttente`).
  private enSeance = false;
  private dernierEssai = 0;
  seance(oui: boolean): void {
    if (this.enSeance === oui) return;
    this.enSeance = oui;
    if (!oui) void this.envoyerSiEnAttente().catch((e) => this.d.journal('sauvegarde (fin de séance)', e));
  }
  private planifierSeance(): void {
    if (this.minuteur || this.enCours) return; // pendant un envoi : planifié à sa fin
    this.minuteur = setTimeout(() => { this.minuteur = null; void this.envoyer({}); }, Math.max(this.d.regroupementMs ?? 3000, this.dernierEssai + (this.d.intervalleSeanceMs ?? 60_000) - this.d.horloge()));
  }
  // Drive plein : temps restant avant le prochain essai automatique (0 : maintenant). Le message, lui, reste jusqu'à un envoi réussi.
  private plein = { essais: 0, reprise: 0 };
  private attentePlein(): number {
    return this.blocage?.code === 'plein' ? Math.max(0, this.plein.reprise - this.d.horloge()) : 0;
  }
  private finPlein(): void {
    this.plein = { essais: 0, reprise: 0 };
    if (this.blocage?.code === 'plein') this.fixerBlocage(null);
  }
  private finInterruption(): void {
    this.interruption = { echecs: 0, depuis: 0 };
    if (this.blocage?.code === 'interrompue') this.fixerBlocage(null);
  }
  private planifierRelance(): void {
    if (this.relance) clearTimeout(this.relance);
    this.relance = setTimeout(() => { this.relance = null; void this.reprendre(); }, this.attentePlein() || (this.d.relancerMs ?? 60_000));
  }
  // « Sauvegarder maintenant », passage en arrière-plan, fin d'un trait : envoi immédiat.
  // Passage en arrière-plan : tout ce qui est en attente part sans attendre ; sans modification, rien n'est renvoyé.
  async envoyerSiEnAttente(): Promise<void> {
    this.annulerMinuteur();
    await this.envoyer({});
  }
  // Vrai seulement si le Drive a répondu et que tout y est.
  async envoyerMaintenant(): Promise<boolean> {
    this.annulerMinuteur();
    await this.envoyer({ forcer: true });
    return !this.echec && this.indicateur().etat === 'ok';
  }

  // Un seul envoi à la fois : une demande qui arrive pendant un envoi en provoque un nouveau juste après.
  async envoyer(o: { forcer?: boolean; relireSeulement?: boolean }): Promise<void> {
    if (this.phase !== 'pret' || this.d.base.lectureSeule) return;
    if (this.enCours) {
      this.encore = true;
      await this.enCours.catch(() => undefined);
      return;
    }
    this.annulerMinuteur();
    this.dernierEssai = this.d.horloge();
    let bienFini = false; // ni panne, ni attente : la dernière passe a envoyé, ou n'avait rien à envoyer
    this.encoreEnSeance = false;
    this.enCours = (async () => {
      let forcer = o.forcer ?? false;
      do {
        this.encore = false;
        const r = await this.serie(forcer, !!o.relireSeulement);
        forcer = false;
        bienFini = r !== false;
        if (r !== true) break;
      } while (this.encore);
    })();
    try {
      await this.enCours;
    } finally {
      this.enCours = null;
      this.enEnvoi = false;
      if (this.enSeance && this.enAttente > 0) this.planifierSeance(); // réponses données pendant l'envoi
      if (this.blocage?.code === 'plein' && !this.relance && this.d.enLigne() && this.d.jetonUtilisable()) this.planifierRelance(); // toujours un essai prévu tant que le message est là
      // Modification arrivée pendant une passe qui n'avait rien à envoyer (elle ne faisait que relire le Drive) : le minuteur habituel repart.
      // Après une panne, hors ligne, sans session, avec un blocage ou un autre appareil en train d'envoyer, leurs règles s'appliquent.
      if ((this.encore || this.encoreEnSeance) && bienFini && !this.blocage) this.apresModification();
      this.notifier();
    }
  }

  // `true` : envoyé. `'rien'` : tout s'est bien passé, il n'y avait rien à envoyer. `false` : arrêté (panne, attente, blocage, conflit).
  private async serie(forcer: boolean, relireSeulement: boolean): Promise<boolean | 'rien'> {
    if (this.d.etatGoogle() === 'mauvais-compte') {
      const c = this.d.compte();
      this.fixerBlocage({ code: 'mauvais-compte', message: c ? messageMauvaisCompte(c) : 'Mauvais compte Google.' });
      return false;
    }
    if (this.blocage && this.blocage.code !== 'garde-fou' && this.blocage.code !== 'mauvais-compte' && this.blocage.code !== 'dossier-corbeille' && this.blocage.code !== 'plein' && this.blocage.code !== 'interrompue') return false;
    if (!forcer && this.attentePlein()) { this.planifierRelance(); return false; } // une modification ou un retour dans l'app n'avance pas l'essai
    let m: Meta;
    try {
      m = await this.rafraichirMeta();
    } catch (e) { // avant tout échange avec le Drive : même règle que pendant l'envoi
      this.echec = true;
      this.gererErreur(e, 'envoi');
      return false;
    }
    const enAttente = m.revisionLocale > m.revisionEnvoyee;
    if (!enAttente && this.interruption.echecs) this.finInterruption(); // la base répond de nouveau et rien n'attend
    if (!enAttente && !forcer && !m.restaurationEnCours && !m.copieVersionEnAttente && !relireSeulement) return 'rien';
    this.echec = true;
    if (!this.d.enLigne() || !this.d.jetonUtilisable()) {
      this.erreurReseau = !this.d.enLigne();
      this.finInterruption(); // même raison qu'à l'ouverture
      if (!this.d.jetonUtilisable() && this.d.enLigne()) this.d.mettreEnFile('sauvegarde', () => this.reprendre());
      this.notifier();
      return false;
    }
    this.enEnvoi = enAttente || forcer || !!m.restaurationEnCours || !!m.copieVersionEnAttente;
    this.notifier();
    let reussi = false;
    let rien = false;
    this.echec = !(await this.proteger('envoi', async () => {
      // 1. avant tout autre envoi : la copie « Avant la version » gardée dans le navigateur, puis la restauration coupée
      if (m.copieVersionEnAttente) await this.envoyerCopieEnAttente();
      if (m.restaurationEnCours) { await this.finirRestauration(); m = await this.rafraichirMeta(); reussi = true; } // puis seulement le reste
      // 2. relire Drive : numéro de révision de chaque fichier (un envoi coupé après « contenu » se voit aussi)
      const trouve = await this.chercher(false);
      m = await this.rafraichirMeta();
      const snap0 = await this.d.base.instantane();
      const dec = await this.decision(trouve, snap0.tables, m);
      if (dec === 'conflit') { await this.signalerConflit(trouve); return; }
      if (dec === 'mettre-a-jour') { rien = await this.appliquerDepuisDrive(await this.lireSauvegardeDrive(trouve), trouve, snap0.meta.revisionLocale); reussi = false; return; }
      if (dec === 'attendre-serie') { this.message = 'Une autre copie du site est en train de mettre la sauvegarde à jour.'; this.erreurReseau = true; this.planifierRelance(); return; }
      if (dec === 'question-premiere' || dec === 'proposer-restauration') {
        // La sauvegarde Drive a disparu ou n'est plus lisible alors que ce navigateur est vide : jamais d'envoi, on repasse par le verrou.
        this.phase = 'attente-connexion'; this.notifier(); void this.ouverture(); return;
      }
      if (trouve.corbeille) { this.fixerBlocage(BLOCAGE_CORBEILLE); return; }
      if (m.revisionLocale <= m.revisionEnvoyee && !forcer) { rien = true; return; } // rien en attente : on a seulement relu Drive
      // 3. instantané, contrôles, envoi
      // Envoi précédent de cet appareil coupé en route : l'autre a pu lire ce qui était arrivé. La suite prend un nouveau numéro, sinon il la
      // croirait déjà lue et l'écraserait sans copie ni question.
      const coupe = !trouve.serie.complete && trouve.serie.contexteDeLaRevMax === m.ctx && trouve.serie.revMax === m.revisionLocale;
      if (coupe) await this.d.base.ecrireMeta({ revisionLocale: m.revisionLocale + 1 });
      const { tables, meta } = coupe ? await this.d.base.instantane() : snap0;
      const problemes = controleIntegrite(tables, { locale: meta.revisionLocale, envoyee: meta.revisionEnvoyee }, new Set(meta.misDeCote));
      if (problemes.length) {
        for (const p of problemes) this.d.journal('contrôle d\'intégrité', new Error(p.message));
        this.fixerBlocage({ code: 'integrite', message: `Sauvegarde non envoyée : ${problemes[0]!.message}${problemes.length > 1 ? ` (et ${problemes.length - 1} autre${problemes.length > 2 ? 's' : ''})` : ''} Tes données restent en sécurité sur cet appareil.`, action: 'reessayer' });
        return;
      }
      const global = gardeFou(compter(tables), meta.comptesDernierDrive);
      const garde = global.bloque ? global : gardeFouSuivi(compterSuivi(tables), meta.suiviDernierDrive);
      if (garde.bloque && !this.forcerGarde) {
        this.fixerBlocage({ code: 'garde-fou', message: `${garde.raison} Envoi bloqué par prudence.`, action: 'envoyer-quand-meme' });
        return;
      }
      if (this.blocage?.code === 'garde-fou') this.fixerBlocage(null);
      this.forcerGarde = false;
      await this.envoyerSerie(tables, meta, trouve, { rev: meta.revisionLocale });
      this.erreurReseau = false;
      this.message = '';
      reussi = true;
      // Les données sont sur le Drive : l'indicateur repasse à « Tout est sauvegardé » tout de suite. Les copies datées qui suivent
      // (plusieurs appels Drive) se font en arrière-plan de l'affichage et ne comptent pas comme une sauvegarde en cours.
      this.enEnvoi = false;
      this.seriesReussies++;
      await this.rafraichirMeta();
      this.notifier();
      await this.copiesApresEnvoi(meta.revisionLocale);
    }));
    if (!this.echec) this.finInterruption();
    return reussi || (rien && 'rien');
  }
  async envoyerQuandMeme(): Promise<void> {
    if (this.blocage?.code !== 'garde-fou') return;
    this.forcerGarde = true;
    this.fixerBlocage(null);
    await this.envoyer({ forcer: true });
  }
  async reessayer(): Promise<void> {
    if (this.blocage?.code === 'interrompue') { this.finInterruption(); return this.reprendre(); }
    if (this.blocage?.code === 'plein') { this.plein.reprise = 0; return this.reprendre(); }
    this.fixerBlocage(null);
    await this.envoyer({ forcer: true });
  }

  private proprietes(f: FichierSauvegarde, rev: number, extra: Partial<Proprietes> = {}): Proprietes {
    return { ed: this.d.espace.edition, type: 'courant', fichier: f, rev, fmt: FORMAT_ACTUEL, ctx: this.meta!.ctx, ...extra };
  }
  private async enveloppe(f: FichierSauvegarde, tables: Tables, meta: Meta, rev: number, rst?: string): Promise<Enveloppe> {
    return {
      app: 'revision-pass', fichier: f, format: FORMAT_ACTUEL, ed: this.d.espace.edition, rev, ctx: meta.ctx, date: new Date(this.d.horloge()).toISOString(),
      version: f === 'contenu' ? meta.versionContenu : f === 'traits' ? meta.versionTraits : meta.revisionLocale,
      ...(f === 'progression' ? { cv: meta.versionContenu, tv: meta.versionTraits } : {}), ...(rst ? { rst } : {}), tables: tablesPourFichier(tables, f),
    };
  }
  private async octets(e: Enveloppe): Promise<Uint8Array> {
    return compresser(new TextEncoder().encode(JSON.stringify(e)));
  }

  // Après chaque envoi : le fichier reçu par Drive doit être celui qui est parti (empreinte comparée à celle calculée avant).
  private async verifier(octets: Uint8Array, recu: MetaDrive): Promise<boolean> {
    if (recu.sha256) return recu.sha256.toLowerCase() === (await sha256Hex(octets));
    if (recu.md5) return recu.md5.toLowerCase() === md5Hex(octets);
    return recu.taille === octets.length;
  }
  private async envoyerUnFichier(f: FichierSauvegarde, octets: Uint8Array, props: Proprietes, parent: string, ids: Meta['idsDrive'], aTemps: ATemps): Promise<MetaDrive> {
    for (let essai = 0; essai < 3; essai++) {
      let id: string | null = ids[f] ?? null;
      let recu: MetaDrive;
      try {
        recu = await this.d.drive.envoyer({ id, nom: this.d.espace.nomFichier(f), parent, octets, props, aTemps });
      } catch (e) {
        // Fichier créé par un ancien projet Google (modification refusée) ou disparu : on en crée un nouveau à côté, sans effacer l'ancien.
        if (id && e instanceof ErreurGoogle && e.classe === 'definitive' && (e.statut === 403 || e.statut === 404) && !(e as { plein?: boolean }).plein) {
          this.ponctuelles.set(`ecriture-${f}`, `Le fichier de sauvegarde « ${f} » n'a pas pu être modifié (créé par une ancienne connexion ?) : un nouveau fichier a été créé à côté, l'ancien reste intact.`);
          id = null;
          recu = await this.d.drive.envoyer({ id: null, nom: this.d.espace.nomFichier(f), parent, octets, props, aTemps });
        } else throw e;
      }
      ids[f] = recu.id;
      if (await this.verifier(octets, recu)) return recu;
      this.d.journal('vérification après envoi', new Error(`Le fichier « ${f} » reçu par Drive n'est pas celui qui a été envoyé (essai ${essai + 1}).`));
    }
    throw new ErreurSauvegarde('verification', `Drive n'a pas gardé le fichier « ${f} » tel qu'il a été envoyé (vérification en échec trois fois). Tes données restent en sécurité sur cet appareil.`);
  }

  private async assurerDossier(t: Trouve, ids: Meta['idsDrive']): Promise<string> {
    if (t.dossierId) { ids.dossier = t.dossierId; return t.dossierId; }
    const d = await this.d.drive.creerDossier(this.d.espace.dossier, null, { ed: this.d.espace.edition, type: 'dossier' });
    ids.dossier = d.id;
    return d.id;
  }

  // Un fichier courant porte-t-il autre chose que ce que j'ai lu, ou que ce que je viens d'envoyer ?
  private async changesParUnAutre(ids: Meta['idsDrive'], t: Trouve, rev: number): Promise<boolean> {
    const connus = [...Object.values(t.courants.choisis), ...t.courants.doublons];
    const changes = await Promise.all(FICHIERS.map(async (f) => {
      const vu = connus.find((x) => x.id === ids[f])?.props;
      if (!vu) return false;
      const p = await this.d.drive.lireMeta(ids[f]!).then((x) => x.props, (e) => { if (e instanceof ErreurGoogle && e.classe === 'definitive') return null; throw e; });
      return !!p && !(p.ctx === this.meta!.ctx && p.rev === rev) && (p.rev !== vu.rev || p.ctx !== vu.ctx);
    }));
    return changes.includes(true);
  }
  private async envoyerSerie(tables: Tables, meta: Meta, t: Trouve, o: { rev: number; rst?: string; seulement?: FichierSauvegarde[] }): Promise<void> {
    const ids: Meta['idsDrive'] = { ...meta.idsDrive };
    const parent = await this.assurerDossier(t, ids);
    const imagesEnvoyees = new Set(meta.imagesEnvoyees);
    await this.envoyerImages(tables['images-ajoutees'] ?? [], imagesEnvoyees, ids, parent);
    const choisis = t.courants.choisis;
    // iPad endormi en plein envoi : au réveil, l'autre appareil a pu lire le début de la série, ou envoyer la sienne. Un essai trop tardif ne part
    // donc pas, ni un essai qui recouvrirait un fichier changé par l'autre depuis ma lecture : l'envoi suivant relit d'abord le Drive.
    let repere = this.d.horloge();
    let essai = repere;
    let lu = t.lu;
    const aTemps: ATemps = async () => {
      if (this.d.horloge() - repere > ESSAI_MAX_MS) return false;
      if (this.d.horloge() - lu > RELIRE_MS) {
        const h = this.d.horloge();
        if (await this.changesParUnAutre(ids, t, o.rev)) return false;
        lu = h;
      }
      essai = this.d.horloge();
      return true;
    };
    for (const f of o.seulement ?? FICHIERS) {
      const version = f === 'contenu' ? meta.versionContenu : f === 'traits' ? meta.versionTraits : 0;
      const envoyee = f === 'contenu' ? meta.contenuEnvoye : f === 'traits' ? meta.traitsEnvoyes : 0;
      const manque = !ids[f] && !choisis[f];
      if (!ids[f] && choisis[f]) ids[f] = choisis[f]!.id;
      const props = this.proprietes(f, o.rev, { ...(o.rst ? { rst: o.rst } : {}), ...(f === 'progression' ? { cv: meta.versionContenu, tv: meta.versionTraits } : {}) });
      const complet = async (): Promise<void> => {
        const octets = await this.octets(await this.enveloppe(f, tables, meta, o.rev, o.rst));
        if (f === 'contenu' && !o.rst && ids[f] && octets.length > GROS_FICHIER) {
          await this.d.drive.majProprietes(ids[f]!, props, aTemps).catch((e) => { if (!(e instanceof ErreurGoogle && e.classe === 'definitive')) throw e; });
        }
        await this.envoyerUnFichier(f, octets, props, parent, ids, aTemps);
      };
      if (f === 'progression' || version > envoyee || manque || o.rst || (choisis[f]?.props?.fmt ?? FORMAT_ACTUEL) < FORMAT_ACTUEL) {
        await complet();
      } else {
        try {
          await this.d.drive.majProprietes(ids[f]!, props, aTemps); // contenu ou traits inchangé : seul son numéro de révision avance
        } catch (e) {
          if (!(e instanceof ErreurGoogle && e.classe === 'definitive' && (e.statut === 403 || e.statut === 404)) || (e as { plein?: boolean }).plein) throw e;
          delete ids[f]; // fichier d'un ancien projet Google (modification refusée) ou disparu : on en crée un nouveau à côté
          this.ponctuelles.set(`ecriture-${f}`, `Le fichier de sauvegarde « ${f} » n'a pas pu être modifié (créé par une ancienne connexion ?) : un nouveau fichier a été créé à côté, l'ancien reste intact.`);
          await complet();
        }
      }
      repere = essai;
      if (f === 'traits') await this.d.base.ecrireMeta({ dernierEnvoiTraits: this.d.horloge() });
    }
    const traites = o.seulement ?? FICHIERS;
    await this.d.base.ecrireMeta({
      ...(traites.length === 3 ? { revisionEnvoyee: o.rev } : {}), ...(traites.includes('contenu') ? { contenuEnvoye: meta.versionContenu } : {}), ...(traites.includes('traits') ? { traitsEnvoyes: meta.versionTraits } : {}),
      comptesDernierDrive: compter(tables), suiviDernierDrive: compterSuivi(tables), derniereSauvegarde: this.d.horloge(), idsDrive: ids, imagesEnvoyees: [...imagesEnvoyees],
    });
    await this.rafraichirMeta();
    this.finPlein();
  }

  // ---- images ajoutées : un fichier chacune, nommé d'après son empreinte, envoyé une seule fois ---------------------
  private async dossierSousDossier(cle: 'images' | 'copies', nom: string, type: 'dossier-copies' | 'dossier', ids: Meta['idsDrive'], parent: string): Promise<string> {
    if (ids[cle]) return ids[cle]!;
    const existants = await this.d.drive.chercher(this.requete(`appProperties has { key='ty' and value='${type}' }`, `'${echapper(parent)}' in parents`, `name = '${echapper(nom)}'`));
    const id = existants[0]?.id ?? (await this.d.drive.creerDossier(nom, parent, { ed: this.d.espace.edition, type })).id;
    ids[cle] = id;
    return id;
  }
  private async envoyerImages(lignes: Record<string, unknown>[], envoyees: Set<string>, ids: Meta['idsDrive'], parent: string): Promise<void> {
    for (const l of lignes) {
      const sha = String(l.id);
      if (envoyees.has(sha) || !l.octets) continue;
      const octets = l.octets instanceof Blob ? new Uint8Array(await l.octets.arrayBuffer()) : new Uint8Array(l.octets as ArrayBuffer);
      const dossier = await this.dossierSousDossier('images', 'Images', 'dossier', ids, parent);
      const props: Proprietes = { ed: this.d.espace.edition, type: 'image', empreinte: sha };
      const nom = `Révision PASS — image ${sha}.jpg`;
      // Déjà arrivée lors d'un envoi coupé ensuite : jamais une seconde fois.
      const recu = (await this.d.drive.retrouver(nom, dossier, props)) ?? (await this.d.drive.envoyer({ id: null, nom, parent: dossier, octets, mime: 'image/jpeg', props }));
      if (!(await this.verifier(octets, recu))) throw new ErreurSauvegarde('verification', 'Une image ajoutée n\'a pas été gardée telle quelle par Drive.');
      envoyees.add(sha);
    }
  }
  private async recupererImages(lignes: Record<string, unknown>[], fournies?: Map<string, Uint8Array>, ed: 'stable' | 'test' = this.d.espace.edition): Promise<void> {
    const manquantes = lignes.filter((l) => !l.octets);
    const trouvees: string[] = [];
    for (const l of manquantes) {
      try {
        const sha = String(l.id);
        let octets = fournies?.get(sha);
        if (!octets) {
          const q = [`appProperties has { key='app' and value='pass' }`, `appProperties has { key='ed' and value='${ed}' }`, `appProperties has { key='ty' and value='image' }`, `appProperties has { key='h' and value='${echapper(sha)}' }`].join(' and ');
          const f = (await this.d.drive.chercher(q)).find((x) => !x.corbeille) ?? null;
          if (!f) throw new Error('image introuvable');
          octets = await this.d.drive.telecharger(f.id);
        }
        if ((await sha256Hex(octets)) !== sha) throw new Error('image abîmée');
        await this.d.base.ecrire([{ store: 'images-ajoutees', put: { ...l, octets: octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength) } }], crypto.randomUUID());
        trouvees.push(sha);
      } catch (e) {
        this.d.journal('image ajoutée', e);
        this.ponctuelles.set(`image-${String(l.id).slice(0, 8)}`, 'Une image que tu avais ajoutée est introuvable sur le Drive : elle est signalée, le reste est restauré.');
      }
    }
    const m = await this.rafraichirMeta();
    await this.d.base.ecrireMeta({ imagesEnvoyees: [...new Set([...m.imagesEnvoyees, ...lignes.filter((l) => l.octets).map((l) => String(l.id)), ...trouvees])] });
  }

  // ---- restauration coupée : les fichiers manquants repartent AVANT tout autre envoi, dans l'ordre habituel ----------
  private dejaCopie = ''; // dernière version du Drive copiée avant une restauration : pas de copie en double à chaque essai
  private async finirRestauration(): Promise<void> {
    let m = await this.rafraichirMeta();
    let r = m.restaurationEnCours;
    if (!r) return;
    const t = await this.chercher(true);
    if (t.serie.presents && t.serie.contexteDeLaRevMax !== m.ctx) {
      // La version du Drive vient d'un autre appareil : copiée avant d'être écrasée, sauf si elle l'a déjà été (audit du 22/12/2026, n° 7).
      if (signature(t) !== this.dejaCopie) {
        try {
          await this.copieCoteDrive('securite', t, 'Avant la restauration en attente (version du Drive)', true);
          this.dejaCopie = signature(t);
        } catch (e) {
          this.message = 'Ta restauration n\'est pas encore sur ton Drive : une autre version y est arrivée entre-temps, et sa copie de sécurité n\'a pas encore pu être faite. Tant qu\'elle n\'est pas faite, rien n\'est écrasé.';
          this.planifierRelance();
          throw e;
        }
      }
      // Toujours au-dessus de son numéro, sinon l'autre appareil ne verrait jamais la restauration.
      if ((t.serie.revMax ?? 0) >= r.rev) {
        const rev = revisionApresRestauration(t.serie.revMax, m.revisionLocale);
        r = { ...r, rev, restants: [...FICHIERS] };
        await this.d.base.ecrireMeta({ restaurationEnCours: r, revisionLocale: rev });
      }
    }
    // Versions lues avec les données : une carte modifiée ensuite, ou depuis le début de la restauration, n'est pas notée « déjà envoyée ».
    const { tables, meta: { versionContenu, versionTraits } } = await this.d.base.instantane();
    for (const f of [...r.restants]) {
      m = await this.rafraichirMeta();
      await this.envoyerSerie(tables, { ...m, versionContenu, versionTraits, revisionLocale: r.rev }, t, { rev: r.rev, rst: r.id, seulement: [f] });
      await this.d.base.ecrireMeta({ restaurationEnCours: { ...r, restants: (await this.rafraichirMeta()).restaurationEnCours?.restants.filter((x) => x !== f) ?? [] } });
      await this.rafraichirMeta();
    }
    // Tous les fichiers sont partis : la restauration est terminée.
    await this.d.base.ecrireMeta({ restaurationEnCours: null, revisionEnvoyee: r.rev });
    await this.rafraichirMeta();
    this.message = '';
    this.erreurReseau = false;
  }

  // ---- copies datées, copie nommée, copie de sécurité ---------------------------------------------------------
  private async dossierCopies(t: Trouve, ids: Meta['idsDrive']): Promise<string> {
    const parent = await this.assurerDossier(t, ids);
    return this.dossierSousDossier('copies', 'Copies', 'dossier-copies', ids, parent);
  }
  private heureCourte(ms: number): string {
    return `${String(heureParis(ms)).padStart(2, '0')}h${String(minuteParis(ms)).padStart(2, '0')}`;
  }
  // Copie faite côté Drive : les fichiers de sauvegarde déjà envoyés sont dupliqués (rien à renvoyer depuis l'iPad).
  // `partielle` : tout premier envoi d'un autre navigateur, coupé : ce qui est arrivé est copié, sans révision (jamais proposé à la restauration).
  private async copieCoteDrive(genre: GenreCopie, t: Trouve, libelle?: string, partielle = false): Promise<string> {
    const { drive, espace } = this.d;
    const ids = { ...(this.meta?.idsDrive ?? {}) };
    const parent = await this.dossierCopies(t, ids);
    const rev = t.serie.revMax ?? 0;
    const ms = this.d.horloge();
    const date = dateParis(ms);
    const dossier = await drive.creerDossier(nomDossierCopie(genre, date, this.heureCourte(ms), libelle), parent, { ed: espace.edition, type: 'copie', genre, date }); // sans révision tant que la copie est incomplète
    for (const f of FICHIERS) {
      const source = t.courants.choisis[f];
      if (!source && partielle) continue;
      if (!source) throw new ErreurSauvegarde('copie', `La copie n'a pas pu être faite : le fichier « ${f} » manque sur le Drive.`);
      await drive.copier(source.id, espace.nomCopie(f), dossier.id, { ed: espace.edition, type: 'copie-fichier', fichier: f, rev, fmt: FORMAT_ACTUEL });
    }
    if (t.serie.presents === FICHIERS.length) await drive.majProprietes(dossier.id, { ed: espace.edition, type: 'copie', genre, date, rev });
    await this.d.base.ecrireMeta({ idsDrive: ids });
    await this.rafraichirMeta();
    return dossier.id;
  }
  // Copie de ce qu'il y a dans le navigateur (quand des modifications n'ont pas encore été envoyées, ou sans sauvegarde Drive).
  private async copieDepuisLocal(genre: GenreCopie, snap: { tables: Tables; meta: Meta }, libelle?: string): Promise<string> {
    const { drive, espace } = this.d;
    const t = await this.chercher(false);
    const ids = { ...snap.meta.idsDrive, ...(await this.rafraichirMeta()).idsDrive };
    const parentCopies = await this.dossierCopies(t, ids);
    await this.envoyerImages(snap.tables['images-ajoutees'] ?? [], new Set(snap.meta.imagesEnvoyees), ids, await this.assurerDossier(t, ids));
    const ms = this.d.horloge();
    const date = dateParis(ms);
    const rev = snap.meta.revisionLocale;
    const dossier = await drive.creerDossier(nomDossierCopie(genre, date, this.heureCourte(ms), libelle), parentCopies, { ed: espace.edition, type: 'copie', genre, date });
    for (const f of FICHIERS) {
      const octets = await this.octets(await this.enveloppe(f, snap.tables, snap.meta, rev));
      const recu = await drive.envoyer({ id: null, nom: espace.nomCopie(f), parent: dossier.id, octets, props: { ed: espace.edition, type: 'copie-fichier', fichier: f, rev, fmt: FORMAT_ACTUEL, ctx: snap.meta.ctx } });
      if (!(await this.verifier(octets, recu))) throw new ErreurSauvegarde('verification', 'La copie de sécurité n\'a pas été gardée telle quelle par Drive.');
    }
    await drive.majProprietes(dossier.id, { ed: espace.edition, type: 'copie', genre, date, rev });
    await this.d.base.ecrireMeta({ idsDrive: ids });
    await this.rafraichirMeta();
    return dossier.id;
  }
  private async envoyerCopieEnAttente(): Promise<void> {
    const m = await this.rafraichirMeta();
    for (const l of (await this.d.base.lireTout('avant-migration')).sort((a, b) => Number(a.date) - Number(b.date))) {
      const r = l.meta as { rev: number; vc: number; vt: number };
      await this.copieDepuisLocal('version', { tables: l.tables as Tables, meta: { ...m, revisionLocale: r.rev, versionContenu: r.vc, versionTraits: r.vt } }, String(l.libelle));
      await this.d.base.ecrire([{ store: 'avant-migration', supprimer: String(l.id) }]);
    }
    await this.d.base.ecrireMeta({ copieVersionEnAttente: null });
    await this.rafraichirMeta();
  }
  async listerCopies(): Promise<InfoCopie[]> {
    const l = await this.d.drive.chercher(this.requete(`appProperties has { key='ty' and value='copie' }`));
    return l.filter((f) => f.props?.type === 'copie' && f.props.rev !== undefined && f.props.genre && f.props.date && !f.corbeille)
      .map((f) => ({ id: f.id, nom: f.nom, genre: f.props!.genre!, date: f.props!.date!, rev: f.props!.rev!, corbeille: f.corbeille }))
      .sort((a, b) => (a.nom < b.nom ? 1 : -1));
  }
  // Cherche un réglage perdu dans les copies datées, de la plus récente à la plus ancienne (lecture seule : rien n'est restauré ici).
  async chercherReglage(id: string, convient: (valeur: unknown) => boolean): Promise<{ valeur: unknown; date: string } | null> {
    const dans = (tables: Tables | undefined): unknown => (tables?.reglages?.find((l) => l.id === id) as { valeur?: unknown } | undefined)?.valeur;
    for (const c of (await this.listerCopies()).sort((a, b) => b.rev - a.rev)) {
      const x = (await this.d.drive.chercher(`'${echapper(c.id)}' in parents and trashed = false`)).find((f) => f.props?.fichier === 'progression');
      if (!x) continue;
      try {
        const v = dans((await this.lireEtVerifier(x.id, 'progression')).tables);
        if (convient(v)) return { valeur: v, date: c.date };
      } catch (e) {
        if (!(e instanceof ErreurSauvegarde)) throw e; // copie abîmée : on regarde la précédente ; réseau ou session : réessayé plus tard
      }
    }
    return null;
  }
  private async copiesApresEnvoi(rev: number): Promise<void> {
    if ((await this.rafraichirMeta()).revisionLocale !== rev) return; // des modifications attendent : la copie se fera après le prochain envoi réussi
    try {
      const copies = await this.listerCopies();
      let t = await this.chercher(false);
      if (!t.serie.complete) return;
      const ms = this.d.horloge();
      if (copieDuJourDue(copies, ms, rev)) await this.copieCoteDrive('jour', t);
      if (copieHebdomadaireDue(copies, ms)) { t = await this.chercher(false); await this.copieCoteDrive('semaine', t); }
      for (const c of copiesAElaguer(await this.listerCopies(), ms)) await this.d.drive.mettreALaCorbeille(c.id, true);
    } catch (e) {
      this.d.journal('copies datées', e); // sans gravité : la copie sera retentée au prochain envoi
    }
  }
  async creerCopieNommee(nom: string): Promise<boolean> {
    const libelle = nom.trim();
    if (!libelle) { this.message = 'Donne un nom à la copie (par exemple « Avant import du semestre »).'; this.notifier(); return false; }
    return this.proteger('copie nommée', async () => {
      if (this.phase !== 'pret') throw new ErreurSauvegarde('hors-ligne', 'La sauvegarde n\'est pas prête : connecte-toi à Google et attends la fin de la recherche de ta sauvegarde.');
      const { revisionLocale } = await this.rafraichirMeta();
      await this.envoyer({ forcer: true });
      // La copie est faite à partir du Drive : si mes derniers changements n'y sont pas, elle serait ancienne.
      if (this.phase !== 'pret' || this.blocage || this.meta!.revisionEnvoyee < revisionLocale || this.meta!.restaurationEnCours) {
        throw new ErreurSauvegarde('copie', `La copie n'a pas été faite : tes derniers changements n'ont pas pu être envoyés sur ton Drive. ${this.blocage?.message ?? 'Réessaie quand l\'indicateur dit « Tout est sauvegardé ».'}`);
      }
      const t = await this.chercher(false);
      if (!t.serie.complete) throw new ErreurSauvegarde('copie', 'La sauvegarde Drive n\'est pas à jour : la copie n\'a pas été faite. Réessaie quand l\'indicateur dit « Tout est sauvegardé ».');
      await this.copieCoteDrive('nommee', t, libelle);
      this.message = `Copie « ${libelle} » créée sur ton Drive.`;
    });
  }

  // ---- export et import (section 2.4, « Fiabilité ») -----------------------------------------------------------
  async exporterDonnees(): Promise<string> {
    const { tables, meta } = await this.d.base.instantane();
    const fichiers: Record<string, Enveloppe> = {};
    for (const f of FICHIERS) fichiers[f] = await this.enveloppe(f, tables, meta, meta.revisionLocale);
    const images: Record<string, string> = {};
    for (const l of tables['images-ajoutees'] ?? []) {
      if (!l.octets) continue;
      const o = l.octets instanceof Blob ? new Uint8Array(await l.octets.arrayBuffer()) : new Uint8Array(l.octets as ArrayBuffer);
      let bin = '';
      for (let i = 0; i < o.length; i += 0x8000) bin += String.fromCharCode(...o.subarray(i, i + 0x8000));
      images[String(l.id)] = btoa(bin);
    }
    return JSON.stringify({ app: 'revision-pass', export: true, format: FORMAT_ACTUEL, date: new Date(this.d.horloge()).toISOString(), fichiers, images });
  }
  // Section 2.3 bis, point 9 : la version stable refuse toute donnée venue de la version de test ; la version de test peut
  // accepter celles de la stable (avec la confirmation et la copie de sécurité de toute restauration).
  private refuserDonneesDeTest(e: Enveloppe, lieu: string): void {
    if (this.d.espace.edition === 'stable' && e.ed === 'test') throw new ErreurSauvegarde('abime', `Ces données viennent de la version de test : la version stable les refuse. Rien n'a été changé${lieu ? ' ' + lieu : ''}.`);
  }
  // Un import suit exactement les règles d'une restauration : vérifié d'abord, copie de sécurité, révision au-dessus de tout.
  async importerDonnees(texte: string): Promise<boolean> {
    return this.remplacer('import', 'Import terminé : tes données ont été remplacées.', async () => {
      let brut: { app?: unknown; export?: unknown; fichiers?: Record<string, unknown>; images?: Record<string, string> };
      try { brut = JSON.parse(texte); } catch { throw new ErreurSauvegarde('abime', 'Ce fichier n\'est pas un export de Révision PASS (il est illisible). Rien n\'a été changé.'); }
      if (brut.app !== 'revision-pass' || brut.export !== true || !brut.fichiers) throw new ErreurSauvegarde('abime', 'Ce fichier n\'est pas un export de Révision PASS. Rien n\'a été changé.');
      const d: Partial<DonneesLues> = {};
      for (const f of FICHIERS) {
        const v = validerEnveloppe(brut.fichiers[f], f);
        if (!v.ok) throw new ErreurSauvegarde(v.plusRecent ? 'plus-recent' : 'abime', `${v.raison} Rien n'a été changé.`);
        this.refuserDonneesDeTest(v.enveloppe, '');
        d[f] = migrerEnveloppe(v.enveloppe);
      }
      let images: Map<string, Uint8Array>;
      try { images = new Map(Object.entries(brut.images ?? {}).map(([k, b64]) => [k, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))])); } catch { throw new ErreurSauvegarde('abime', 'Les images de ce fichier sont abîmées. Rien n\'a été changé.'); }
      await this.restaurerDonnees(d as DonneesLues, images, undefined, 'Avant import');
    });
  }

  // Version de test : copie de mes vraies données (lecture seule de la sauvegarde stable, jamais d'écriture dedans).
  async copierDonneesStables(): Promise<boolean> {
    if (this.d.espace.edition !== 'test') return false;
    return this.remplacer('copie des données stables', 'Copie terminée : la version de test contient maintenant tes vraies données.', async () => {
      const q = [`appProperties has { key='app' and value='pass' }`, `appProperties has { key='ed' and value='stable' }`, `appProperties has { key='ty' and value='courant' }`].join(' and ');
      const trouves = (await this.d.drive.chercher(q)).filter((f) => f.props?.type === 'courant' && f.props.fichier && !f.corbeille);
      const courants = choisirCourants(trouves.map((t) => ({ f: t.props!.fichier!, t })));
      const d: Partial<DonneesLues> = {};
      for (const f of FICHIERS) {
        const x = courants.choisis[f];
        if (!x) throw new ErreurSauvegarde('introuvable', 'Aucune sauvegarde de la version stable n\'a été trouvée sur ce compte : rien n\'a été copié.');
        const e = await this.lireEtVerifier(x.id, f);
        d[f] = { ...e, tables: effacerIdentifiantsEcriture(e.tables) }; // plus aucun identifiant de ce que la version de test pourrait écrire ou supprimer
      }
      await this.restaurerDonnees(d as DonneesLues, undefined, 'stable');
    });
  }

  // ---- erreurs -----------------------------------------------------------------------------------------------
  // Vrai si l'action a abouti. Sinon `message` dit toujours pourquoi : jamais une ancienne phrase de réussite.
  private async proteger(source: string, f: () => Promise<void>): Promise<boolean> {
    try {
      await f();
      return true;
    } catch (e) {
      this.gererErreur(e, source);
      if (source !== 'envoi') { this.message = this.raisonEchec(e); this.notifier(); } // un envoi en arrière-plan se voit déjà sur le nuage
      return false;
    }
  }
  private raisonEchec(e: unknown): string {
    if (e instanceof ErreurGoogle && e.classe === 'session') return 'La session Google a expiré : reconnecte-toi (Réglages > Compte et Gemini), puis recommence.';
    if (e instanceof ErreurGoogle && e.classe === 'passagere' && !(e as { plein?: boolean }).plein) return 'Google n\'a pas répondu (connexion coupée ou trop lente) : réessaie dans un instant.';
    if (e instanceof ErreurSauvegarde || e instanceof ErreurBase) return e.message;
    return this.blocage?.message ?? this.message;
  }
  // true : panne passagère (réessai automatique) ; false : rien à réessayer tout de suite.
  private gererErreur(e: unknown, source: string): boolean {
    this.d.journal(`sauvegarde (${source})`, e);
    if (e instanceof ErreurGoogle) {
      if (e.classe === 'session') {
        this.d.sessionExpiree();
        this.d.mettreEnFile('sauvegarde', () => this.reprendre());
        this.notifier();
        return false;
      }
      if ((e as { plein?: boolean }).plein) {
        this.plein.reprise = this.d.horloge() + PLEIN_MIN[Math.min(this.plein.essais++, PLEIN_MIN.length - 1)]! * 60_000;
        this.fixerBlocage({ code: 'plein', message: 'Ton Google Drive est plein : libère de la place (drive.google.com, « Stockage »). Tes données restent en sécurité sur cet appareil. Le site réessaie tout seul, au moins une fois par heure tant qu\'il est ouvert ; pour ne pas attendre, touche « Réessayer ».', action: 'reessayer' });
        this.planifierRelance();
        return true;
      }
      if (e.classe === 'passagere') {
        this.erreurReseau = true;
        this.planifierRelance();
        this.notifier();
        return true;
      }
      this.fixerBlocage({ code: 'refus', message: `Google a refusé la sauvegarde (code ${e.statut}). Reconnecte-toi dans Réglages > Compte et Gemini, puis réessaie. Tes données restent en sécurité sur cet appareil.`, action: 'reessayer' });
      return false;
    }
    if (e instanceof ErreurSauvegarde) {
      this.message = e.message;
      if (e.code === 'plus-recent') this.fixerBlocage({ code: 'format-recent', message: e.message });
      else if (e.code === 'verification') this.fixerBlocage({ code: 'verification', message: e.message, action: 'reessayer' });
      this.notifier();
      return e.code === 'abime' || e.code === 'introuvable';
    }
    if (e instanceof ErreurEdition) {
      this.d.journal('sauvegarde : fichier d\'une autre version', e);
      this.fixerBlocage({ code: 'edition', message: e.message, action: 'reessayer' });
      return false;
    }
    if (e instanceof ErreurBase) {
      this.message = e.message;
      if (e.code === 'interrompue') {
        const maintenant = this.d.horloge();
        if (!this.interruption.echecs++) this.interruption.depuis = maintenant;
        if (this.interruption.echecs >= 5 && maintenant - this.interruption.depuis >= 5 * 60_000) this.fixerBlocage({ code: 'interrompue', message: 'L\'iPad interrompt sans arrêt l\'accès aux données du site : la sauvegarde ne part plus. Tes données restent sur cet appareil, et le site réessaie chaque minute. Si ça continue, ferme complètement l\'app puis rouvre-la.', action: 'reessayer' });
        this.planifierRelance();
        this.notifier();
        return true;
      }
      if (e.code === 'place') this.fixerBlocage({ code: 'place', message: e.message, action: 'reessayer' });
      this.notifier();
      return false;
    }
    this.message = 'Une erreur inattendue a interrompu la sauvegarde. Tes données restent sur cet appareil. Le détail est dans le journal d\'erreurs (Réglages > Diagnostic et aide).';
    this.fixerBlocage({ code: 'inattendu', message: this.message, action: 'reessayer' });
    return false;
  }
}
