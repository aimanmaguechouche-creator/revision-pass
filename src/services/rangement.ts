// Vérification du Drive suivi et rangement des fiches (sections 6.1 à 6.5 bis). Une liste incomplète n'est jamais comparée,
// rien n'est téléchargé si rien n'a changé, une disparition ne supprime jamais rien, chaque fichier traité est écrit en un
// bloc : un import coupé (app mise en pause par iPadOS) reprend où il s'était arrêté à la vérification suivante.
import { NOUVELLE_PAS_LUE, nouvellePasLue, type FichierSuivi, type VersionAncienne } from '../domain/chapitres';
import { identifier, indicesDuNom, lireCouverture, partieEnDesaccord, sansLegende, type Couverture, type Identification } from '../domain/fiches';
import type { FichierDrive } from '../domain/google';
import { devinerMatiere } from '../domain/matieres';
import { analyserPages, compterMots, lecture, type PageBrute } from '../domain/pages';
import { classer, luParQcm, type Classement, type ReglagesMatieres } from '../domain/rangement';
import { sansAccents } from '../domain/reglages';
import { comparerListes, messageDisparus, messageIllisibles, tropDeDisparus, type DossierIllisible, type Ecart, type FichierListe } from '../domain/verification';
import type { Op } from './base';
import { ErreurGoogle } from './drive';
import { ErreurGemini } from './gemini';

// Version des règles de lecture et de rangement. L'augmenter quand elles sont corrigées : chaque fichier rangé avec une version
// plus ancienne, et que je n'ai pas confirmé ou corrigé moi-même, est relu une fois (sans nouvel appel à Gemini).
// 2 (20/12/2026) : chemin complet des dossiers suivis, CAPEC, « FC actu », titres, première page qui fait foi, doublons.
// 3 (21/12/2026) : empreinte du contenu de chaque page (plages des parties par le contenu, fichiers cumulatifs ou séparés),
// partie et titre lus sur plusieurs lignes de la première page. Les fiches que j'ai confirmées sont relues aussi, pour leurs
// pages seulement : mon rangement est gardé tel quel.
// 4 (21/12/2026) : le numéro et le titre du nom ne sont que des indices ; seuls les fichiers « à confirmer » sont relus
// (les fiches déjà rangées par les règles 3 n'ont rien à y gagner).
// 5 (21/12/2026) : la légende de la première page (« Tombé une fois au concours », carrés vides) sort des titres ; seules les
// fiches dont le titre enregistré contient cette légende sont relues (une fois, sans Gemini).
// 6 (24/12/2026) : parties annoncées sans plage complète (« jusqu'à la page 4 incluse »), noms « FC actualisée - N°12 - Chapitre … », deuxième
// modèle pour une première page illisible. Relus une fois : les fichiers signalés pour leur première page, et ceux à confirmer pour leur partie
// ou parce que seul leur nom avait servi. Les fiches rangées et mes corrections ne sont pas relues.
// 7 (01/01/2027) : annales classées SupMédical (étape 6). Aucune fiche n'est relue : seuls les fichiers des dossiers « ACC » changent de raison, une fois.
// 8 (01/01/2027) : de même pour les QE, Séances, colles et EBC.
export const REGLES = 8;
const aTitreAvecLegende = (s: FichierSuivi): boolean => !!s.identification?.titre && sansLegende(s.identification.titre) !== s.identification.titre;
const profiteDesRegles6 = (s: FichierSuivi): boolean => (s.statut === 'signale' && /^première page (?:illisible|déjà lue) par Gemini/.test(s.raison ?? ''))
  || (s.statut === 'a-confirmer' && /partie différente dans le nom|première page non reconnue/.test(s.raison ?? ''));
const aRelire = (s: FichierSuivi): boolean => (s.regles ?? 1) < (s.statut === 'a-confirmer' ? 4 : 3) || ((s.regles ?? 1) < 5 && aTitreAvecLegende(s)) || ((s.regles ?? 1) < 6 && profiteDesRegles6(s));
// Deuxième passage (31/12/2026) : un PDF laissé dehors à cause de son seul nom (`Classement.ouvrir`) est ouvert une fois. Le jugement vaut pour ce
// contenu et cette matière ; sa réponse (« proposé », mon choix, ou `juge`) évite toute nouvelle lecture.
export const PAS_PAR_SON_NOM = 'son nom ne dit pas que c\'est une fiche de cours, mais sa première page y ressemble';
export const OUVERT_PLUS_TARD = 'première page scannée, pas encore lue';
// La couverture d'un QCM supplémentaire porte aussi « Fiche de cours n°10 » (section 6.3) : ce n'est pas une fiche.
const couvertureQcm = (lignes: readonly string[]): boolean => lignes.some((x) => /\bqcm\b|^\s*(?:enonce|corrige)s?\s*$/.test(sansAccents(x)));
const jugement = (f: { md5: string | null; modifie: string }, m: string | null): string => `${f.md5 ?? f.modifie}:${m}`;
export type Resultat = 'fait' | 'passagere'; // « passagère » : réseau, jeton expiré… la vérification sera refaite
type ResultatFichier = Resultat | 'panne'; // « panne » : ce fichier seulement ; « passagère » : tout le monde, la vérification s'arrête
// Fichiers lus par Gemini avant le 20/12/2026 : sa réponse n'était gardée que sous forme d'identification.
const couvDepuisIdentification = (i: Identification | null): Couverture | null => i && { reconnue: true, matiere: null, numero: i.numero, titre: i.titre, edition: i.edition, partie: { ...i.partie }, plages: [...i.plages], actualisation: false };
export interface PdfOuvert { pages: PageBrute[]; jpeg: (n: number) => Promise<Uint8Array>; fermer: () => Promise<void> }
export interface DepsRangement {
  lister: () => Promise<{ fichiers: FichierDrive[]; noms: Record<string, string>; illisibles?: DossierIllisible[] }>;
  telecharger: (idDrive: string) => Promise<Uint8Array>;
  sonder: (idDrive: string) => Promise<unknown>; // petite demande sur un fichier : Google répond-il ?
  ouvrirPdf: (octets: Uint8Array) => Promise<PdfOuvert>;
  // `rates` : modèles dont la réponse n'a pas servi pour cette page, à ne plus rappeler (`ErreurGemini.inutilisables`).
  lireCouvertureGemini: (jpeg: Uint8Array, nbPages: number, rates: readonly string[]) => Promise<{ couverture: Couverture; modele: string }>;
  lireTout: () => Promise<FichierSuivi[]>;
  ecrire: (ops: Op[]) => Promise<void>;
  reglages: () => ReglagesMatieres;
  archiver: ((f: FichierSuivi, octets: Uint8Array, canCopy: boolean | null) => Promise<string | null>) | null; // null : version de test
  horloge: () => number;
  alerter: (id: string, texte: string) => void;
  retirerAlerte: (id: string) => void;
  sessionExpiree: () => void;
  journal: (source: string, e: unknown) => void;
}
export interface Progres { phase: 'repos' | 'liste' | 'fichiers'; faits: number; total: number; nom: string }

const versListe = (f: FichierDrive): FichierListe => ({ id: f.id, nom: f.nom, chemin: f.chemin, racine: f.racine, mime: f.mime, modifie: f.modifie, taille: f.taille, md5: f.md5, canCopy: f.canCopy });
// Nouvelle version que le site n'a pas pu lire (panne, PDF abîmé, téléchargement refusé) : l'ancienne reste rangée telle quelle, avec ma
// correction, et cette mention. Son empreinte n'est pas changée : la nouvelle est donc retentée à chaque vérification (audit du 22/12/2026, n° 1).
const mentionNouvelle = (f: FichierDrive, motif: string): string =>
  `${NOUVELLE_PAS_LUE} (déposée le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }).format(new Date(f.modifie))}) : ${motif}`;
// Ce que je décide moi-même pour une fiche : si cela change pendant sa lecture, ma décision passe avant.
const decision = (f: FichierSuivi | null): string => JSON.stringify(f && [f.statut, f.confirme, f.matiere, f.identification]);
const memeContenu = (s: FichierSuivi, f: FichierDrive): boolean => (s.md5 && f.md5 ? s.md5 === f.md5 : s.modifie === f.modifie);
// « (deux essais) » distingue cette mention de celle d'avant les règles 6 : une nouvelle version illisible est ainsi redemandée une fois.
export const PAGE_ILLISIBLE = 'première page illisible par Gemini (deux essais)';
const MOTS_FOND = 80; // un fond de schéma : un dessin, peu de texte

export class Rangement {
  progres: Progres = { phase: 'repos', faits: 0, total: 0, nom: '' };
  // Plus de 10 fichiers disparus d'un coup : la vérification s'arrête et attend ma réponse (section 6.4 ; audit du 22/12/2026, n° 9).
  disparusEnMasse: string[] = [];
  private acceptes = new Set<string>();
  // Un fichier que Google ne donne pas alors qu'il répond pour le reste est laissé de côté, repris à la fin, puis en dernier à la vérification
  // suivante : il ne bloque jamais les autres (audit du 22/12/2026, n° 12). `laisses` : les noms de ceux qui restent, pour l'écran.
  laisses: string[] = [];
  private suivis: string[] = []; // noms complets des dossiers suivis, à la dernière lecture de la liste
  private enPanne = new Set<string>();
  private redemandes = new Set<string>(); // « Réessayer » : fichiers relus à la prochaine vérification, première page redemandée à Gemini comprise
  private enCours: Promise<Resultat> | null = null;
  constructor(private d: DepsRangement, private surProgres: () => void = () => undefined) {}

  // Une seule vérification à la fois : une demande pendant une vérification attend son résultat.
  verifier(): Promise<Resultat> {
    this.enCours ??= this.verifierVraiment().finally(() => {
      this.enCours = null;
      this.progres = { phase: 'repos', faits: 0, total: 0, nom: '' };
      this.surProgres();
    });
    return this.enCours;
  }

  // « C'est normal » : la vérification suivante marque ces fichiers « disparus » (rien n'est supprimé) et continue. D'autres disparitions en
  // masse, elles, redemanderont.
  accepterDisparus(): void {
    this.acceptes = new Set(this.disparusEnMasse);
  }

  redemander(id: string): void {
    this.redemandes.add(id);
  }

  // Toute écriture d'une fiche passe ici, une à la fois, à partir de ce qui est enregistré à cet instant : une vérification longue
  // n'écrase jamais ce que j'ai fait entre-temps (audit du 22/12/2026, n° 2).
  private file: Promise<unknown> = Promise.resolve();
  enFile<T>(f: () => Promise<T>): Promise<T> {
    const p = this.file.then(f, f);
    this.file = p.catch(() => undefined);
    return p;
  }
  private async actuel(f: FichierDrive, vu: FichierSuivi | null): Promise<FichierSuivi | null> {
    return (await this.d.lireTout()).find((x) => (vu ? x.id === vu.id : x.drive === f.id)) ?? null;
  }
  // `vu` : la fiche telle qu'elle était quand sa lecture a commencé. « change » : je l'ai confirmée, corrigée ou ignorée depuis, rien n'est écrit.
  private poser(r: FichierSuivi, f: FichierDrive, vu: FichierSuivi | null): Promise<'fait' | 'change'> {
    return this.enFile(async () => {
      const a = await this.actuel(f, vu);
      if (a && decision(a) !== decision(vu)) return 'change';
      // Un nom lisible, un rattachement ou « la dernière partie » saisi pendant la lecture n'empêche rien : il est repris.
      const saisi = a && { ...(a.dernierePartie !== undefined ? { dernierePartie: a.dernierePartie } : {}), ...(a.nomAffiche !== undefined ? { nomAffiche: a.nomAffiche } : {}), ...(a.rattache !== undefined ? { rattache: a.rattache } : {}), ...(a.verifie !== undefined ? { verifie: a.verifie } : {}) };
      await this.d.ecrire([{ store: 'fichiers-drive', put: { ...r, ...saisi } as unknown as Record<string, unknown> }]);
      return 'fait';
    });
  }

  private etape(p: Partial<Progres>): void {
    this.progres = { ...this.progres, ...p };
    this.surProgres();
  }

  // La panne touche-t-elle tout le monde (réseau, session, limite de demandes) ? Dans le doute, une petite demande à Google le dit.
  private async panneGenerale(e: unknown, id: string): Promise<boolean> {
    if (e instanceof ErreurGoogle) {
      if (e.classe !== 'passagere') return e.classe === 'session';
      if (e.statut === 429 || (e.statut === 403 && !(e as { fichierSeul?: boolean }).fichierSeul)) return true;
    }
    try {
      await this.d.sonder(id);
      return false;
    } catch (e2) {
      if (e2 instanceof ErreurGoogle && e2.classe === 'session') this.d.sessionExpiree();
      return !(e2 instanceof ErreurGoogle && e2.classe === 'definitive'); // un refus est une réponse : Google est là
    }
  }

  private async verifierVraiment(): Promise<Resultat> {
    this.laisses = [];
    this.etape({ phase: 'liste', faits: 0, total: 0, nom: '' });
    let lu: Awaited<ReturnType<DepsRangement['lister']>>;
    try {
      lu = await this.d.lister();
    } catch (e) {
      // Liste incomplète : jamais comparée. Rien n'est modifié.
      if (e instanceof ErreurGoogle && e.classe === 'definitive' && (e.statut === 404 || e.statut === 403)) {
        this.d.alerter('dossier-inaccessible', 'Un dossier suivi du Drive est devenu inaccessible (déplacé, supprimé ou partage retiré ?). Rien n\'a été modifié dans le site.');
        return 'fait';
      }
      if (e instanceof ErreurGoogle && e.classe === 'session') this.d.sessionExpiree();
      else this.d.journal('vérification du Drive', e);
      return 'passagere';
    }
    const illisibles = lu.illisibles ?? [];
    if (illisibles.length) this.d.alerter('dossier-inaccessible', messageIllisibles(illisibles));
    else this.d.retirerAlerte('dossier-inaccessible');
    const nomRacine = (id: string): string => lu.noms[id] ?? '';
    this.suivis = Object.values(lu.noms);
    const estAncienne = (f: FichierListe): boolean => this.classer(f, nomRacine(f.racine)).annee === 'ancienne';
    const compare = await this.enFile(() => this.comparer(lu.fichiers, new Set(Object.keys(lu.noms)), illisibles, estAncienne));
    if (!compare) return 'fait';
    const { stockes, ecart, nouveauxDisparus } = compare;
    if (nouveauxDisparus.length) {
      const noms = nouveauxDisparus.map((s) => `« ${s.nom} »`).join(', ');
      this.d.alerter(`disparus-${nouveauxDisparus.map((s) => s.id).join('-').slice(0, 60)}`, `${nouveauxDisparus.length > 1 ? `${nouveauxDisparus.length} fichiers ont disparu` : 'Un fichier a disparu'} du Drive suivi : ${noms}. Rien n'est supprimé dans le site ; sa copie d'archive sert à sa place.`);
    }

    // À lire : nouveaux fichiers, nouvelles versions, et ceux restés en attente ou à revoir (réglages changés depuis).
    const vus = new Map(lu.fichiers.map((f) => [f.id, f]));
    const parDrive = new Map(stockes.map((s) => [s.drive, s]));
    // Doublons : même contenu (même empreinte md5 et même taille) sous deux noms ou deux identifiants. Un seul est lu et rangé ;
    // les autres sont enregistrés comme doublons (rien n'est supprimé). Le fichier gardé reste le même d'une vérification à l'autre.
    const doublons = new Map<string, FichierDrive>();
    // Le même PDF en biostatistique 2024-2025 et dans une autre année n'est pas un doublon : chaque version du cours garde le sien.
    const parContenu = new Map<string, FichierDrive[]>();
    for (const f of lu.fichiers) {
      if (!f.md5) continue;
      const k = `${f.md5}:${f.taille ?? ''}${estAncienne(versListe(f)) ? ':ancienne' : ''}`;
      parContenu.set(k, [...(parContenu.get(k) ?? []), f]);
    }
    for (const groupe of parContenu.values()) {
      if (groupe.length < 2) continue;
      const rang = (f: FichierDrive): number => {
        const cls = this.classer(f, nomRacine(f.racine));
        const s = parDrive.get(f.id);
        // Reconnu par son contenu seulement : celui que j'ai accepté, puis celui déjà proposé ou refusé par moi, après tout exemplaire bien nommé.
        if (cls.ouvrir) return s?.confirme && s.statut === 'range' ? 0 : s?.confirme || s?.statut === 'a-confirmer' ? 2 : 3;
        if (cls.annale) return luParQcm(s?.raison ?? null) ? 0 : 1; // le même PDF dans deux années : un seul est lu
        if (!cls.aLire) return 4; // jamais garder l'exemplaire d'un dossier ignoré
        return s && !s.raison?.startsWith('doublon') && s.statut !== 'autre' ? 0 : 1;
      };
      const [principal, ...autres] = [...groupe].sort((a, b) => rang(a) - rang(b) || a.nom.length - b.nom.length || a.nom.localeCompare(b.nom) || a.id.localeCompare(b.id));
      for (const f of autres) if (!parDrive.get(f.id)?.confirme) doublons.set(f.id, principal!);
    }
    const ouvrir = (f: FichierDrive): boolean => !!this.classer(f, nomRacine(f.racine)).ouvrir;
    // Classé « autre » par une ancienne lecture de son nom ou de son dossier, et maintenant à lire ou à ouvrir.
    const aReclasser = (s: FichierSuivi, f: FichierDrive): boolean => { const c = this.classer(f, nomRacine(f.racine)); return c.aLire || (c.annale ? c.raison !== s.raison : luParQcm(s.raison)) || (!!c.ouvrir && s.juge !== jugement(f, c.matiere)); };
    const aRevoir = stockes.filter((s) => s.disparu === null && vus.has(s.drive) && (this.redemandes.has(s.id) || s.statut === 'attente-gemini' || s.statut === 'a-lire' || (s.statut === 'autre' && !s.confirme && (s.genre === 'fiche' || s.genre === 'fond' || aReclasser(s, vus.get(s.drive)!)))
      || (s.statut === 'autre' && s.raison === 'pas un PDF' && (s.regles ?? 1) < 5) // fichiers non-PDF vus avant les vidéos : reclassés une fois
      || (aRelire(s) && (!s.confirme || (s.genre === 'fiche' && s.statut === 'range')))));
    const candidats: { f: FichierDrive; ancien: FichierSuivi | null }[] = [
      ...ecart.nouveaux.map((l) => ({ f: vus.get(l.id)!, ancien: null })),
      ...ecart.modifies.map((l) => ({ f: vus.get(l.id)!, ancien: stockes.find((s) => s.drive === l.id)! })),
      ...aRevoir.filter((s) => !ecart.modifies.some((l) => l.id === s.drive)).map((s) => ({ f: vus.get(s.drive)!, ancien: s })),
    ].filter((c) => !doublons.has(c.f.id)).sort((a, b) => Number(ouvrir(a.f)) - Number(ouvrir(b.f))); // les fiches bien nommées d'abord
    for (const [id, principal] of doublons) {
      const f = vus.get(id)!;
      const ancien = parDrive.get(id) ?? null;
      const raison = `doublon de « ${principal.nom} » (même contenu) : seul l'autre est lu`;
      if (ancien && ancien.statut === 'autre' && ancien.raison === raison && ancien.regles === REGLES && ancien.nom === f.nom) continue;
      const cls = this.classer(f, nomRacine(f.racine));
      await this.poser({ ...this.base(f, ancien), genre: cls.genre, matiere: cls.matiere, annee: cls.annee, statut: 'autre', raison }, f, ancien);
    }
    // Copies d'archive qui ont échoué (hors ligne, pas encore de dossier de sauvegardes) : refaites, sans relire la fiche.
    const sansArchive = this.d.archiver ? stockes.filter((s) => s.disparu === null && vus.has(s.drive) && !s.archive && (s.statut === 'range' || s.statut === 'a-confirmer')
      && !candidats.some((c) => c.ancien?.id === s.id)) : [];
    this.etape({ phase: 'fichiers', faits: 0, total: candidats.length + sansArchive.length });
    const lire = async (c: (typeof candidats)[number]): Promise<ResultatFichier> => {
      this.etape({ nom: c.f.nom });
      const r = await this.unFichier(c.f, c.ancien, nomRacine(c.f.racine));
      if (r === 'fait') this.enPanne.delete(c.f.id);
      if (r === 'fait' && c.ancien) this.redemandes.delete(c.ancien.id);
      if (r === 'panne') this.enPanne.add(c.f.id);
      return r;
    };
    const ordre = [...candidats.filter((c) => !this.enPanne.has(c.f.id)), ...candidats.filter((c) => this.enPanne.has(c.f.id))];
    let rates: typeof candidats = [];
    let deSuite = 0;
    for (const [i, c] of ordre.entries()) {
      this.etape({ faits: i });
      const r = await lire(c);
      if (r === 'passagere') return 'passagere';
      if (r === 'fait') { deSuite = 0; continue; }
      rates.push(c);
      if (++deSuite >= 3 && i < ordre.length - 1) return 'passagere'; // plus rien ne se télécharge, même si Google répond : inutile d'essayer chaque fichier
    }
    if (rates.length < ordre.length) {
      const restent: typeof candidats = [];
      for (const c of rates) {
        const r = await lire(c);
        if (r === 'passagere') return 'passagere';
        if (r === 'panne') restent.push(c);
      }
      rates = restent;
    }
    for (const [i, s] of sansArchive.entries()) {
      this.etape({ faits: candidats.length + i, nom: s.nom });
      const f = vus.get(s.drive)!;
      try {
        const archive = await this.d.archiver!(s, await this.d.telecharger(f.id), f.canCopy);
        if (archive) await this.enFile(async () => {
          const a = await this.actuel(f, s);
          if (a && !a.archive && memeContenu(a, f)) await this.d.ecrire([{ store: 'fichiers-drive', put: { ...a, archive } as unknown as Record<string, unknown> }]);
        });
      } catch (e) {
        if (e instanceof ErreurGoogle && e.classe === 'session') { this.d.sessionExpiree(); return 'passagere'; }
        this.d.journal('archive des cours', e);
        if (await this.panneGenerale(e, f.id)) return 'passagere';
      }
    }
    this.laisses = rates.map((c) => c.f.nom);
    return rates.length ? 'passagere' : 'fait';
  }

  private classer(f: { nom: string; chemin: string; mime: string }, nomRacine: string): Classement {
    return classer(f, nomRacine, this.d.reglages(), this.suivis);
  }
  // Compare la liste du Drive à celle du site, et enregistre les disparitions, les retours et les déplacements. `null` : rien n'est modifié.
  private async comparer(fichiers: FichierDrive[], suivis: Set<string>, illisibles: DossierIllisible[], estAncienne: (f: FichierListe) => boolean): Promise<{ stockes: FichierSuivi[]; ecart: Ecart; nouveauxDisparus: FichierSuivi[] } | null> {
    const stockes = await this.d.lireTout();
    const ecart = comparerListes(stockes, fichiers.map(versListe), suivis, illisibles, estAncienne);
    const inattendus = ecart.disparus.filter((id) => !this.acceptes.has(id));
    if (tropDeDisparus({ ...ecart, disparus: inattendus })) {
      this.disparusEnMasse = ecart.disparus;
      this.d.alerter('disparus-masse', messageDisparus(ecart.disparus.length));
      return null;
    }
    this.disparusEnMasse = [];
    this.d.retirerAlerte('disparus-masse');
    const parId = new Map(stockes.map((s) => [s.id, s]));
    const maintenant = this.d.horloge();
    const ops: Op[] = [];
    const nouveauxDisparus = ecart.disparus.map((id) => parId.get(id)!);
    for (const s of nouveauxDisparus) ops.push({ store: 'fichiers-drive', put: { ...s, disparu: maintenant } as unknown as Record<string, unknown> });
    for (const id of ecart.reapparus) ops.push({ store: 'fichiers-drive', put: { ...parId.get(id)!, disparu: null } as unknown as Record<string, unknown> });
    for (const { ancien, nouveau } of ecart.rattaches) {
      const s = parId.get(ancien)!;
      ops.push({ store: 'fichiers-drive', put: { ...s, drive: nouveau.id, nom: nouveau.nom, chemin: nouveau.chemin, racine: nouveau.racine, canCopy: nouveau.canCopy, disparu: null } as unknown as Record<string, unknown> });
    }
    for (const l of ecart.deplaces) {
      const s = stockes.find((x) => x.drive === l.id)!;
      ops.push({ store: 'fichiers-drive', put: { ...s, nom: l.nom, chemin: l.chemin, racine: l.racine, canCopy: l.canCopy, ...(nouvellePasLue(s) ? { raison: null } : {}), ...(ecart.reapparus.includes(s.id) ? { disparu: null } : {}) } as unknown as Record<string, unknown> });
    }
    // L'ancien fichier est revenu à la place de la nouvelle version : plus rien n'attend d'être lu.
    const changes = new Set([...ecart.modifies, ...ecart.deplaces].map((l) => l.id));
    const listes = new Set(fichiers.map((f) => f.id));
    for (const s of stockes) if (nouvellePasLue(s) && listes.has(s.drive) && !changes.has(s.drive)) ops.push({ store: 'fichiers-drive', put: { ...s, raison: null, disparu: null } as unknown as Record<string, unknown> });
    if (ops.length) await this.d.ecrire(ops);
    const signales = nouveauxDisparus.filter((s) => !this.acceptes.has(s.id)); // ceux que j'ai déjà acceptés ne sont pas signalés une deuxième fois
    this.acceptes.clear();
    return { stockes, ecart, nouveauxDisparus: signales };
  }

  private base(f: FichierDrive, ancien: FichierSuivi | null): FichierSuivi {
    return {
      id: ancien?.id ?? f.id, drive: f.id, canCopy: f.canCopy, nom: f.nom, chemin: f.chemin, racine: f.racine, md5: f.md5, modifie: f.modifie, taille: f.taille,
      genre: 'autre', matiere: null, annee: null, statut: 'autre', raison: null, identification: null, confirme: false, lecture: null, modele: null, pages: null,
      couverture: false, disparu: null, archive: ancien?.archive ?? null, anciennes: ancien?.anciennes ?? [], ajoute: ancien?.ajoute ?? this.d.horloge(),
      regles: REGLES,
      // Ce que j'ai saisi moi-même (nom lisible, rattachement d'une vidéo, dernière partie, fiche vérifiée) survit à toute relecture du Drive.
      ...(ancien?.nomAffiche !== undefined ? { nomAffiche: ancien.nomAffiche } : {}),
      ...(ancien?.rattache !== undefined ? { rattache: ancien.rattache } : {}),
      ...(ancien?.dernierePartie !== undefined ? { dernierePartie: ancien.dernierePartie } : {}),
      ...(ancien?.verifie !== undefined ? { verifie: ancien.verifie } : {}),
    };
  }

  // Un fichier de la liste, à partir de ce qui est enregistré maintenant (`vu` : au début de la vérification). Si je décide quelque chose
  // pendant sa lecture, il est repris une fois avec ma décision.
  private async unFichier(f: FichierDrive, vu: FichierSuivi | null, nomRacine: string): Promise<ResultatFichier> {
    let depart = vu;
    for (let essai = 0; essai < 3; essai++) {
      const a = await this.actuel(f, vu);
      if (a?.confirme && decision(a) !== decision(depart)) {
        if (memeContenu(a, f)) return 'fait'; // décidé à l'instant pour ce fichier-là : rien à relire
        if (a.statut === 'autre') return this.ignorer(f, a); // ignoré pendant qu'une nouvelle version arrivait : elle l'est aussi
      }
      depart = a;
      const r = await this.traiter(f, a, nomRacine);
      if (r !== 'change') return r;
    }
    return 'fait'; // la vérification suivante le reprendra
  }
  private ignorer(f: FichierDrive, a: FichierSuivi): Promise<Resultat> {
    return this.enFile<Resultat>(async () => {
      const anciennes = a.pages ? [...a.anciennes, { md5: a.md5, modifie: a.modifie, pages: a.pages, archive: a.archive, remplaceeLe: this.d.horloge() }] : a.anciennes;
      const r: FichierSuivi = { ...a, md5: f.md5, modifie: f.modifie, taille: f.taille, nom: f.nom, chemin: f.chemin, racine: f.racine, canCopy: f.canCopy, pages: null, archive: null, anciennes };
      await this.d.ecrire([{ store: 'fichiers-drive', put: r as unknown as Record<string, unknown> }]);
      return 'fait';
    });
  }

  // Un fichier : classé, lu si besoin, identifié, archivé, puis écrit en un bloc.
  private async traiter(f: FichierDrive, ancien: FichierSuivi | null, nomRacine: string): Promise<ResultatFichier | 'change'> {
    const cls = this.classer(f, nomRacine);
    const nouvelleVersion = !!ancien && !memeContenu(ancien, f);
    // Pas nommé comme une fiche : ouvert pour voir, sauf s'il est déjà rangé ou proposé (sa nouvelle version suit alors le chemin habituel).
    const suivie = !!cls.ouvrir && ancien?.genre === 'fiche' && (ancien.statut === 'range' || ancien.statut === 'a-confirmer');
    const essai = !!cls.ouvrir && !suivie;
    if (suivie) cls.genre = 'fiche';
    const r = this.base(f, ancien);
    Object.assign(r, { genre: cls.genre, matiere: cls.matiere, annee: cls.annee });
    // Nouvelle version d'un fichier déjà lu : l'ancienne est gardée (ses flashcards resteront rattachées, étape 16), rien n'est effacé.
    if (nouvelleVersion && ancien?.pages) {
      const v: VersionAncienne = { md5: ancien.md5, modifie: ancien.modifie, pages: ancien.pages, archive: ancien.archive, remplaceeLe: this.d.horloge() };
      r.anciennes = [...ancien.anciennes, v];
      r.archive = null;
    }
    // Fiche que j'ai confirmée ou corrigée, relue seulement parce que les règles de lecture ont changé : quoi qu'il arrive
    // (fichier plus à lire, téléchargement refusé, PDF illisible), mon rangement n'est jamais remplacé.
    const relectureSeule = !!ancien && ancien.confirme && ancien.statut === 'range' && ancien.genre === 'fiche' && !nouvelleVersion;
    const garderAncien = (pages?: FichierSuivi['pages']): Promise<'fait' | 'change'> =>
      this.poser({ ...ancien!, nom: f.nom, chemin: f.chemin, racine: f.racine, canCopy: f.canCopy, ...(pages ? { pages } : {}), regles: REGLES }, f, ancien);
    if (relectureSeule && !cls.aLire) return garderAncien();
    const juge = jugement(f, cls.matiere);
    const dejaJuge = essai && ancien?.statut === 'autre' && ancien.juge === juge;
    const pasUneFiche = (raison: string): Promise<'fait' | 'change'> => this.poser({ ...r, genre: cls.genre, statut: 'autre', raison, identification: null, pages: null, juge }, f, ancien);
    if ((!cls.aLire && !cls.ouvrir) || dejaJuge) {
      r.raison = dejaJuge ? ancien.raison : cls.raison;
      if (dejaJuge) Object.assign(r, { juge, modele: ancien.modele, couvGemini: ancien.couvGemini });
      // Rien de changé pour un fichier non lu : rien n'est réécrit (pas de sauvegarde inutile à chaque vérification).
      if (ancien && !nouvelleVersion && ancien.regles === REGLES && ancien.statut === 'autre' && ancien.raison === r.raison && ancien.matiere === r.matiere && ancien.nom === r.nom && ancien.chemin === r.chemin) return 'fait';
      return this.poser(r, f, ancien);
    }
    // Nouvelle version pas lue : l'ancienne reste en place jusqu'à ce qu'elle le soit.
    const remplace = nouvelleVersion && ancien?.statut === 'range' && !!ancien.pages;
    // Modèles qui ont déjà mal répondu pour cette version du fichier, quand le deuxième essai n'a pas pu avoir lieu.
    const version = f.md5 ?? f.modifie;
    const dejaRates = ancien?.modelesRates?.version === version ? ancien.modelesRates.modeles : [];
    const garderVersion = async (motif: string, rates?: readonly string[]): Promise<'fait' | 'change'> => {
      const garde: FichierSuivi = { ...ancien!, ...(rates ? { modelesRates: rates.length ? { version, modeles: [...rates] } : undefined } : {}), nom: f.nom, chemin: f.chemin, racine: f.racine, canCopy: f.canCopy, raison: mentionNouvelle(f, motif) };
      return JSON.stringify(garde) === JSON.stringify(ancien) ? 'fait' : this.poser(garde, f, ancien);
    };
    const redemandee = !!ancien && this.redemandes.has(ancien.id);
    if (remplace && !redemandee && ancien.raison === mentionNouvelle(f, PAGE_ILLISIBLE)) return garderVersion(PAGE_ILLISIBLE); // cette version-là a déjà été lue par Gemini, sans résultat : pas de nouvel appel
    let octets: Uint8Array;
    try {
      octets = await this.d.telecharger(f.id);
    } catch (e) {
      if (e instanceof ErreurGoogle && e.classe === 'definitive') {
        const motif = `téléchargement refusé par Google (code ${e.statut})`;
        return relectureSeule ? garderAncien() : remplace ? garderVersion(motif) : essai ? pasUneFiche(motif) : this.ecrireSignale(r, f, ancien, motif);
      }
      if (e instanceof ErreurGoogle && e.classe === 'session') this.d.sessionExpiree();
      else this.d.journal('téléchargement d\'une fiche', e);
      if (remplace) await garderVersion('téléchargement interrompu');
      return (await this.panneGenerale(e, f.id)) ? 'passagere' : 'panne';
    }
    let pdf: PdfOuvert;
    try {
      pdf = await this.d.ouvrirPdf(octets);
    } catch (e) {
      this.d.journal('lecture d\'un PDF', e);
      return relectureSeule ? garderAncien() : remplace ? garderVersion('PDF illisible') : essai ? pasUneFiche('PDF illisible') : this.ecrireSignale(r, f, ancien, 'PDF illisible');
    }
    try {
      const info = analyserPages(pdf.pages);
      // Fiche que j'ai confirmée ou corrigée, relue seulement pour les règles de lecture : ses pages sont mises à jour, mon
      // rangement (partie, numéro, matière, statut) est gardé tel quel.
      if (relectureSeule) return await garderAncien(info);
      r.pages = info;
      r.lecture = lecture(info);
      if (cls.genre === 'fond') {
        // Fond de schéma : un dessin, peu de texte. Sinon, le fichier m'est montré et je confirme (section 7.4).
        r.couverture = false;
        const mots = compterMots(pdf.pages[0]?.lignes.join(' ') ?? '');
        r.statut = mots < MOTS_FOND ? 'range' : 'a-confirmer';
        r.raison = r.statut === 'range' ? null : 'beaucoup de texte pour un fond de schéma : à confirmer';
      } else {
        let couv: Couverture | null = lireCouverture(pdf.pages[0]?.lignes ?? []);
        if (couv.reconnue && info[0]) {
          info[0] = { ...info[0], type: 'tapee' }; // couverture lue par son texte : tapée, même avec peu de mots
          r.lecture = lecture(info);
        }
        // Même fichier déjà lu par Gemini (relecture après une correction des règles) : sa réponse est reprise, jamais redemandée.
        const reponse = ancien && !nouvelleVersion && ancien.modele ? ancien.couvGemini ?? couvDepuisIdentification(ancien.identification) : null;
        const nom = indicesDuNom(f.nom);
        const duNom = identifier(nom, null, cls.annee, cls.matiere).identification; // première page illisible : une proposition, jamais rangée toute seule
        // Sauf si je touche « Réessayer », ou, une seule fois, si sa réponse ne listait pas les parties de la page (règles 6).
        const nouvelAvis = redemandee || (!!reponse && !!ancien && (ancien.regles ?? 1) < 6 && ancien.statut === 'a-confirmer' && partieEnDesaccord(nom, reponse));
        const dejaLue = nouvelAvis ? null : reponse;
        const signalee = !!ancien && !nouvelleVersion && ancien.statut === 'signale' && !!ancien.pages; // redemandée maintenant : signalée avant les règles 6, ou « Réessayer »
        if (!couv.reconnue && !reponse && ancien && !nouvelleVersion && ancien.modele && !redemandee && !signalee) {
          return this.ecrireSignale(r, f, ancien, 'première page déjà lue par Gemini sans résultat utilisable : à vérifier (Gemini n\'est pas rappelé)', duNom);
        }
        if (!couv.reconnue && dejaLue) {
          couv = dejaLue;
          r.modele = ancien!.modele;
          r.couvGemini = dejaLue;
          r.lecture = r.lecture === 'texte' ? 'mixte' : r.lecture;
        } else if (!couv.reconnue && info[0] && info[0].type !== 'tapee') {
          // Première page scannée : lue par Gemini (tâche « lecture de page », niveau 3), résultat gardé pour ne jamais refaire l'appel.
          try {
            const g = await this.d.lireCouvertureGemini(await pdf.jpeg(1), info.length, dejaRates);
            couv = g.couverture;
            r.modele = g.modele;
            r.couvGemini = g.couverture;
            r.lecture = r.lecture === 'texte' ? 'mixte' : r.lecture;
          } catch (e) {
            const illisible = e instanceof ErreurGemini && (e.code === 'invalide' || e.code === 'tronquee');
            if (!(e instanceof ErreurGemini)) this.d.journal('lecture de la première page', e);
            const motif = illisible ? PAGE_ILLISIBLE : e instanceof ErreurGemini ? e.message : 'lecture par Gemini impossible pour l\'instant';
            const rates = illisible ? [] : (e instanceof ErreurGemini && e.inutilisables) || dejaRates;
            const aRetenir = rates.length ? { modelesRates: { version, modeles: [...rates] } } : {};
            if (remplace) return await garderVersion(motif, rates);
            if (essai && illisible) return await pasUneFiche(PAGE_ILLISIBLE);
            if (essai) { // Gemini pas disponible : rien à me demander, l'essai sera refait à la prochaine vérification
              Object.assign(r, aRetenir, { raison: `${OUVERT_PLUS_TARD} : ${motif}`, pages: null, lecture: null });
              return ancien && !nouvelleVersion && ancien.raison === r.raison && ancien.nom === r.nom && ancien.chemin === r.chemin && JSON.stringify(ancien.modelesRates) === JSON.stringify(r.modelesRates) ? 'fait' : await this.poser(r, f, ancien);
            }
            if (!illisible && (signalee || reponse)) {
              // Gemini en panne pendant une nouvelle demande : la proposition et ses boutons restent, et je sais pourquoi.
              const debut = ancien!.raison?.startsWith(PAGE_ILLISIBLE) ? PAGE_ILLISIBLE : 'première page illisible par Gemini'; // signalée avant les règles 6 : un seul modèle essayé
              const garde: FichierSuivi = { ...ancien!, ...aRetenir, ...(signalee ? { raison: `${debut} ; dernier essai : ${motif}`, identification: ancien!.identification ?? duNom } : {}) };
              return JSON.stringify(garde) === JSON.stringify(ancien) ? 'fait' : await this.poser(garde, f, ancien);
            }
            if (illisible && !reponse) return await this.ecrireSignale(r, f, ancien, `${PAGE_ILLISIBLE}${duNom ? ' : proposition tirée du nom du fichier' : ''}`, duNom);
            if (!illisible) {
              r.statut = 'attente-gemini';
              r.raison = motif;
              if (rates.length) Object.assign(r, aRetenir, { identification: duNom }); // un modèle a déjà mal répondu : je peux aussi décider sans attendre
              return await this.poser(r, f, ancien);
            }
            couv = reponse; // pas mieux que sa première réponse : elle est gardée
            r.modele = ancien!.modele;
            r.couvGemini = reponse;
            r.lecture = r.lecture === 'texte' ? 'mixte' : r.lecture;
          }
        }
        r.couverture = !!couv?.reconnue;
        if (essai) {
          const autre = couv?.matiere ? devinerMatiere(couv.matiere) : undefined;
          if (!couv?.reconnue || couvertureQcm(pdf.pages[0]?.lignes ?? [])) return await pasUneFiche('sa première page n\'est pas celle d\'une fiche de cours');
          if (autre && autre !== cls.matiere) return await pasUneFiche(`sa première page est celle d'une autre matière (« ${couv.matiere} »)`);
          r.genre = 'fiche';
        }
        const id = identifier(nom, couv, cls.annee, cls.matiere, info);
        r.identification = id.identification;
        // Anatomie : jamais la fiche de l'année précédente, même si le dossier ne donnait pas l'année.
        if (id.identification && cls.matiere?.startsWith('anat-') && cls.annee === null && id.identification.edition !== '2026-2027') {
          r.statut = 'autre';
          r.raison = 'anatomie : jamais la fiche de l\'année précédente';
        } else {
          r.statut = id.identification && !id.doutes.length ? 'range' : 'a-confirmer';
          r.raison = id.doutes.length ? id.doutes.join(' ; ') : null;
          if (cls.ouvrir) { // jamais rangé tout seul : c'est moi qui accepte ou refuse
            r.statut = 'a-confirmer';
            r.raison = [PAS_PAR_SON_NOM, ...id.doutes].join(' ; ');
          }
        }
        if (essai && r.statut === 'autre') return await pasUneFiche(r.raison!);
        // Nouvelle version d'une fiche que j'avais confirmée ou corrigée : ma décision passe avant la lecture automatique.
        // Même identification : reste rangée et confirmée ; sinon, ma correction est gardée et proposée, à confirmer.
        if (ancien?.confirme && ancien.statut === 'range' && ancien.identification) {
          const a = ancien.identification;
          const n = r.identification;
          const pareil = !!n && n.numero === a.numero && n.edition === a.edition && n.partie.n === a.partie.n && r.matiere === ancien.matiere;
          Object.assign(r, { identification: a, matiere: ancien.matiere, confirme: pareil, statut: pareil ? 'range' : 'a-confirmer',
            raison: pareil ? null : 'nouvelle version : ta correction précédente est gardée, à confirmer' });
        }
      }
    } finally {
      await pdf.fermer().catch(() => undefined);
    }
    // Archive des cours (version stable seulement) : une copie de chaque PDF importé et de chaque nouvelle version.
    if (this.d.archiver && (r.statut === 'range' || r.statut === 'a-confirmer') && !r.archive) {
      try {
        r.archive = await this.d.archiver(r, octets, f.canCopy);
      } catch (e) {
        if (e instanceof ErreurGoogle && e.classe === 'session') this.d.sessionExpiree();
        else this.d.journal('archive des cours', e); // refaite à la vérification suivante
      }
    }
    return this.poser(r, f, ancien);
  }

  private ecrireSignale(r: FichierSuivi, f: FichierDrive, ancien: FichierSuivi | null, raison: string, proposition: Identification | null = null): Promise<'fait' | 'change'> {
    r.statut = 'signale';
    r.raison = raison;
    r.identification = proposition;
    return this.poser(r, f, ancien);
  }
}
