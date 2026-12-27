// Génération des flashcards d'un chapitre (section 9.1). Chaque étape (lecture d'une page, génération, notions manquantes, relecture)
// est enregistrée avec ses cartes en UN bloc : une génération interrompue reprend où elle en était, sans refaire un seul appel.
// Les morceaux (20 pages au plus, jamais deux parties ensemble) sont écrits l'un après l'autre, puis TOUTES les cartes sont relues en une fois.
// Les cartes ne deviennent visibles qu'après la relecture. Toutes les dépendances sont passées : testé sans navigateur.
import { fichePrincipale, type Chapitre, type FichierSuivi } from '../domain/chapitres';
import {
  CONSIGNE_CIBLEE, CONSIGNE_FORMULES, CONSIGNE_PAGE_SCANNEE, CONSIGNE_RELECTURE, consigneCartes, SCHEMA_FORMULES, SCHEMA_PAGE_SCANNEE, SCHEMA_RELECTURE, schemaCartes, signalNombre,
} from '../domain/consignes';
import {
  appliquerAvis, associer, cleLecture, compterParNiveau, controler, COUPEES_PAR_JOUR, coupeesDuJour, couperLot, estPanneGoogle, estPassagere, generationVide, lotsAFaire, montrerPasRelue, nbRelectures, noterRate, notionsSansCarte, pageDeLaSource, paquetsDe, RATES_PAR_JOUR, ratesDuJour,
  seRessemblent, verifierAvis, verifierCartes, verifierLecture, versoLong,
  type Avis, type Carte, type Formule, type Generation, type LecturePage, type Lot, type PageFaite, type Profil, type Travail,
  sansModele, sansRates, TAILLE_LOT,
} from '../domain/flashcards';
import type { PagesLigne } from '../domain/methodeJ';
import { jourQuota, prochaineRemiseAZero, type Niveau } from '../domain/gemini';
import { matiere, type IdMatiere } from '../domain/matieres';
import { lireLegende, pageDepuisLecture, preparerPages, type Legende, type NotionEtoilee, type PageElements, type PagePreparee } from '../domain/texteFiche';
import { activer, enReserve } from '../domain/avance';
import { lireNumero } from '../domain/versions';
import type { Op } from './base';
import { enBase64, ErreurGemini, type Demande, type Reponse } from './gemini';

export interface DocumentOuvert { elements: PageElements[]; jpeg: (page: number) => Promise<Uint8Array>; fermer: () => Promise<void> }
export interface DepsGeneration {
  fichiers: () => FichierSuivi[];
  chapitre: (m: IdMatiere, n: number) => Chapitre | undefined;
  ouvrir: (f: FichierSuivi) => Promise<DocumentOuvert>;
  generer: <T>(d: Demande<T>) => Promise<Reponse<T>>;
  cartes: () => Carte[];
  generations: () => Generation[];
  ecrire: (ops: Op[]) => Promise<void>;
  profil: (m: IdMatiere, n: number) => Profil;
  numero?: (m: IdMatiere, chapitre: number) => number; // le numéro sous lequel un chapitre est montré (domain/memeCours.ts)
  dort?: (m: IdMatiere, chapitre: number) => boolean; // version du cours que je n'ai pas choisie (domain/versions.ts) : rien n'est envoyé, tout est gardé
  attend?: (g: Generation) => boolean; // elle attendait mon choix, une fiche 2026-2027 y a répondu : seul « Continuer » la relance
  pagesLignes?: (lignes: string[]) => PagesLigne[]; // les pages actuelles de ces lignes du tableau (étape 12), dans la fiche montrée
  avancePossible?: () => boolean; // cartes préparées d'avance : le soir seulement, fonction active
  duJour?: (lignes: string[]) => boolean; // l'une d'elles est un cours d'aujourd'hui : préparé en premier
  revisee?: (idCarte: string) => boolean; // carte qui a déjà un niveau de maîtrise (étape 10)
  commencee?: (m: IdMatiere, chapitre: number, partie: number) => boolean; // partie dont une carte a déjà été révisée
  relecture: () => boolean; // fonction facultative (section 13.1)
  peutTravailler: () => boolean;
  modelesChoisis: () => boolean;
  principalChoisi?: () => boolean; // un des meilleurs modèles est dans le classement
  oublierPauses?: () => Promise<void>; // « Réessayer » : les modèles mis de côté après une panne sont essayés de nouveau
  horloge: () => number;
  nouvelId: () => string;
  journal: (contexte: string, e: unknown) => void;
  notifier: () => void;
}
const dans = (pages: PagesLigne[], fichier: string, n: number): boolean => pages.some((p) => p.fichier === fichier && n >= p.de && n <= p.a);
// Les morceaux réduits à ces pages. Une ligne à cheval sur deux morceaux de la même partie n'en fait qu'un : un appel de moins.
function seulement(lots: Lot[], pages: PagesLigne[]): Lot[] {
  const r: Lot[] = [];
  for (const l of lots) {
    const x = { ...l, pages: l.pages.filter((n) => dans(pages, l.fichier, n)) };
    const der = r.at(-1);
    if (der && der.partie === x.partie && der.fichier === x.fichier && der.edition === x.edition && der.pages.length + x.pages.length <= TAILLE_LOT) der.pages.push(...x.pages);
    else if (x.pages.length) r.push(x);
  }
  return r;
}
class Endormi extends Error {} // j'ai changé de version pendant la génération : arrêt sans erreur, elle reprendra si je reviens
const CHOISIR = 'Coche d\'abord ta fiche principale, en haut de la page du chapitre.';
const ESSAIS_CIBLES = 2;
// Reprises automatiques après des arrêts de suite sans avancer : tout de suite, puis de plus en plus tard. Ensuite, ou après 6 appels ratés :
// un seul appel par heure (décision du 23/12/2026), tant qu'un modèle a plus que sa réserve ; sinon, attente de la remise à zéro.
// « Réessayer » reste toujours possible.
const REPRISES_MIN = [0, 5, 30];
const ESSAI_ESPACE_MIN = 60;
const PAR_HEURE = 'Pour ménager ton quota, le site fait un seul essai par heure, quand l\'app est ouverte.';
// Réseau coupé ou trop faible (Gemini ou Drive) : ni en boucle, ni bloqué jusqu'au lendemain. Tout de suite, puis de plus en plus tard, jusqu'à
// un essai par demi-heure.
const RESEAU_MIN = [0, 5, 15, 30];
const RETOURS_MIN = [0, 0, 5, 30]; // app quittée pendant une demande : dès le retour, sauf si ça se répète (chaque demande coupée coûte un appel)
const NOMS_ETAPES = { cartes: 'cartes', ciblee: 'notions oubliées', relecture: 'relecture' } as const;
const RELECTURE_A_COUPER = 40; // relecture inutilisable : au-delà, elle est refaite en deux fois avant de renoncer
const MESSAGES: Record<string, string> = {
  invalide: 'Gemini a répondu deux fois de façon inutilisable. Ce qui est déjà fait est gardé : touche « Réessayer ».',
  tronquee: 'La réponse de Gemini a été coupée. Ce qui est déjà fait est gardé : touche « Réessayer ».',
};
interface Prepare { lot: Lot; f: FichierSuivi; pages: PagePreparee[]; formules: Formule[]; notions: Map<number, NotionEtoilee> }
const ligne = (x: Carte | Generation): Record<string, unknown> => x as unknown as Record<string, unknown>;

export class Generateur {
  private actif = false;
  private ouvert: { cle: string; doc: DocumentOuvert; legende: Legende } | null = null;
  enCours: string | null = null; // chapitre en cours de traitement
  detail = ''; // ce qui se fait en ce moment
  relais = ''; // modèle utilisé, et pourquoi pas un meilleur
  surcharge = false; // Google surchargé : la durée ne veut plus rien dire
  private envoyes = 0; // appels partis pour la dernière demande
  private durees: number[] = []; // durée des derniers appels, pour estimer le temps restant
  private manuels = new Map<string, boolean>(); // chapitres relancés par moi ; vrai : les modèles mis de côté sont essayés de nouveau
  private plafond = RATES_PAR_JOUR; // appels ratés permis aujourd'hui pour le chapitre en cours
  private auto = true; // chapitre en cours repris tout seul, pas à ma demande
  private avanceManuelle = false; // préparation d'avance lancée par moi : pas seulement le soir
  private passes = new Set<string>(); // déjà essayés pendant ce passage
  private essai = false; // chapitre en cours : essai espacé, jusqu'à ce que Gemini réponde
  constructor(private d: DepsGeneration) {}

  // Une fiche arrivée pendant la génération a pu faire changer le numéro sous lequel ce chapitre est montré : le même travail est retrouvé.
  private lire(id: string): Generation | undefined {
    const l = this.d.generations();
    const g = l.find((x) => x.id === id);
    if (g || !this.d.numero) return g;
    const [m, n] = id.split(':') as [IdMatiere, string];
    return l.find((x) => x.matiere === m && x.chapitre === this.d.numero!(m, Number(n)));
  }
  // « Continuer » touché depuis l'ouverture de l'app : il n'est plus demandé (ensuite, les pages traitées de la nouvelle fiche le disent).
  private continuees = new Set<string>();
  continuee = (id: string): boolean => this.continuees.has(id);
  async continuer(id: string): Promise<void> {
    this.relancer(id);
  }
  // Une seule modification à la fois des lignes « generations » : chacune part de l'état laissé par la précédente. Sinon une demande faite pendant que le
  // générateur écrit (ou l'inverse) serait écrasée. Jamais `seul` à l'intérieur de `seul`.
  private file: Promise<unknown> = Promise.resolve();
  seul<T>(f: () => Promise<T>): Promise<T> {
    const p = this.file.then(f);
    this.file = p.catch(() => undefined);
    return p;
  }
  lots(c: Chapitre, partie: number | null = null): Lot[] {
    return lotsAFaire(c, this.d.fichiers(), this.lire(c.cle) ?? null, partie);
  }

  // Cartes préparées d'avance encore cachées, dont la page est toujours celle de la fiche.
  reserve(c: Chapitre, partie: number | null = null): Carte[] {
    const g = this.lire(c.cle);
    return this.d.cartes().filter((x) => enReserve(x) && x.matiere === c.matiere && x.chapitre === c.numero && (partie === null || x.partie === partie) && pageDeLaSource(x.source, this.d.fichiers().find((f) => f.id === x.source.fichier), g ?? undefined) !== null);
  }
  // Pages encore sans carte (une partie, ou ces pages-là) ; tout est écrit et il reste la relecture : une.
  resteAFaire(c: Chapitre, partie: number | null, pages: PagesLigne[] | null): number {
    const lots = this.lots(c, partie), n = (pages ? seulement(lots, pages) : lots).reduce((s, l) => s + l.pages.length, 0);
    const relire = this.lire(c.cle)?.travail?.ecrits ?? [];
    return n || (relire.some((l) => (partie === null || l.partie === partie) && (!pages || l.pages.some((p) => dans(pages, l.fichier, p)))) ? 1 : 0);
  }
  // Lance la génération (bouton) : tout ce qui reste à faire dans le chapitre, ou dans une de ses parties.
  async demander(m: IdMatiere, n: number, partie: number | null = null): Promise<void> {
    const c = this.d.chapitre(m, n);
    if (!c) return;
    this.versionChoisie(c);
    const fait = await this.seul(async () => {
      const op = this.ajouter(c, this.lots(c, partie), null);
      // Déjà préparées d'avance pour ce que je demande : montrées tout de suite, sans appel.
      const preparees = this.reserve(c, partie).map((x): Op => ({ store: 'flashcards', put: ligne(activer(x)) }));
      if (op || preparees.length) await this.d.ecrire([...(op ? [op] : []), ...preparees]);
      return !!op;
    });
    if (fait) this.relancer(c.cle);
  }
  // Ajoute des morceaux au travail du chapitre, sans jamais demander deux fois une page. `pour` : la ligne du tableau qui les demande, null pour le bouton
  // du chapitre (le travail n'est alors plus limité aux pages des lignes).
  private ajouter(c: Chapitre, voulus: Lot[], pour: string | null, depart: Generation | null = null): Op | null {
    let g = depart ?? this.lire(c.cle) ?? generationVide(c.matiere, c.numero);
    const reprise = !!g.travail?.avance; // à enregistrer même sans page de plus : la suite ne doit pas attendre le soir
    // Une préparation d'avance devient la demande elle-même : ce qui est commencé est gardé, le reste n'est écrit que si c'est demandé.
    if (g.travail?.avance) {
      const { avance: _, ...t } = g.travail, lots = this.enCours === g.id || t.etape !== 'cartes' ? t.lots.slice(0, 1) : [];
      const vide = !lots.length && !t.ecrits?.length && !t.cartes;
      g = { ...g, travail: vide ? null : { ...t, lots, total: t.total - t.lots.length + lots.length, etape: lots.length ? t.etape : 'relecture', erreur: null, ...(pour ? { lignes: [] } : {}) } };
      if (vide && !voulus.length) return null;
    }
    const deja = g.travail?.lots ?? [];
    const pris = new Set(deja.flatMap((l) => l.pages.map((p) => `${l.fichier}:${p}`)));
    const lots = voulus.map((l) => ({ ...l, pages: l.pages.filter((p) => !pris.has(`${l.fichier}:${p}`)) })).filter((l) => l.pages.length);
    if (!lots.length && (!g.travail || (pour && !reprise))) return null;
    const lignes = pour && (!g.travail || g.travail.lignes) ? { lignes: [...new Set([...(g.travail?.lignes ?? []), pour])] } : { lignes: undefined };
    const t: Travail = g.travail
      ? { ...g.travail, lots: [...deja, ...lots], total: g.travail.total + lots.length, etape: deja.length || !lots.length ? g.travail.etape : 'cartes', erreur: null, ...lignes }
      : { lots, total: lots.length, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: this.d.horloge(), erreur: null, ...lignes };
    return { store: 'generations', put: ligne({ ...(g.travail ? g : sansRates(g)), travail: t }) };
  }
  // Ligne ajoutée au tableau de suivi : ses pages seulement. Rien n'est écrit ici : la demande part dans le même bloc que la ligne, puis `lancer`.
  // null : ses pages ont déjà leurs cartes. `depart` : ce que `sansLigne` vient de préparer pour le même chapitre (pages corrigées), à écrire en une fois.
  preparerLigne(m: IdMatiere, n: number, id: string, pages: PagesLigne[], depart: Op | null = null): Op | null {
    const c = this.d.chapitre(m, n);
    if (!c) return null;
    this.versionChoisie(c);
    return this.ajouter(c, seulement(this.lots(c), pages), id, depart && 'put' in depart ? (depart.put as unknown as Generation) : null);
  }
  // Cartes préparées d'avance pour un cours importé : une partie entière, si rien d'autre n'est en route dans ce chapitre. Faux : rien à préparer.
  async preparerAvance(m: IdMatiere, n: number, partie: number, cours: string): Promise<boolean> {
    return this.seul(async () => {
      const c = this.d.chapitre(m, n);
      if (!c || this.lire(c.cle)?.travail) return false;
      this.versionChoisie(c);
      const lots = this.lots(c, partie), op = lots.length ? this.ajouter(c, lots, null) : null;
      if (!op || !('put' in op)) return false;
      const g = op.put as unknown as Generation;
      await this.d.ecrire([{ store: 'generations', put: ligne({ ...g, travail: { ...g.travail!, avance: cours } }) }]);
      return true;
    });
  }
  // Après chaque changement : les cartes préparées suivent les cours (voir `suiteAvance`). Relu juste avant d'écrire ; rien à changer, rien n'est écrit.
  async accorderAvance(suite: (c: Carte) => Carte | null, attendu: (cours: string) => boolean): Promise<void> {
    const ops = (): Op[] => [
      ...this.d.cartes().flatMap((c) => { const x = suite(c); return x ? [{ store: 'flashcards', put: ligne(x) } as Op] : []; }),
      // Cours retiré avant la fin : ce qui n'est pas commencé n'est plus demandé.
      ...this.d.generations().flatMap((g) => { const t = g.travail; return t?.avance && !attendu(t.avance) && this.enCours !== g.id && t.etape === 'cartes' && !t.ecrits?.length && !t.cartes ? [{ store: 'generations', put: ligne({ ...g, travail: null }) } as Op] : []; }),
    ];
    if (ops().length) await this.seul(async () => { const l = ops(); if (l.length) await this.d.ecrire(l); });
  }
  // Ligne supprimée ou corrigée (`gardees` : ses nouvelles pages) : ce qui n'est pas commencé n'est plus demandé. Le morceau en cours va à son terme (il est
  // déjà payé). null : rien à changer.
  sansLigne(m: IdMatiere, n: number, id: string, pages: PagesLigne[], gardees: PagesLigne[] = []): Op | null {
    const g = this.lire(generationVide(m, n).id);
    const t = g?.travail;
    if (!t?.lignes?.includes(id)) return null;
    const autresLignes = t.lignes.filter((x) => x !== id);
    const lignes = gardees.length ? t.lignes : autresLignes;
    const autres = [...(this.d.pagesLignes?.(autresLignes) ?? []), ...gardees];
    const retirees = (l: Lot): Lot => { const p = l.pages.filter((x) => !dans(pages, l.fichier, x) || dans(autres, l.fichier, x)); return p.length === l.pages.length ? l : { ...l, pages: p }; }; // inchangé : le même objet, son étape reste
    const garde = this.enCours === g!.id ? 1 : 0;
    const lots = t.lots.flatMap((l, i) => { const x = i < garde ? l : retirees(l); return x.pages.length ? [x] : []; });
    const rien = !lots.length && !t.ecrits?.length && !t.cartes;
    return { store: 'generations', put: ligne({ ...g!, travail: rien ? null : { ...t, lignes, lots, total: t.total - t.lots.length + lots.length, etape: !lots.length ? 'relecture' : lots[0] === t.lots[0] ? t.etape : 'cartes' } }) };
  }
  // Les pages de ce chapitre qui n'ont pas encore de cartes, et dont l'écriture n'est pas commencée. « Refaire » en cours : aucune (les anciennes sont là).
  pasEcrites(m: IdMatiere, n: number): (fichier: string, md5: string | null, page: number) => boolean {
    const c = this.d.chapitre(m, n);
    const g = c && this.lire(c.cle);
    if (!c || g?.travail?.anciennes) return () => false;
    const enCours = g && this.enCours === g.id ? g.travail?.lots[0] : undefined;
    const lots = this.lots(c);
    return (fichier, md5, page) => lots.some((l) => l.fichier === fichier && l.md5 === md5 && l.pages.includes(page)) && !(enCours?.fichier === fichier && enCours.pages.includes(page));
  }
  lancer(id: string): void { this.relancer(id); }
  // Plusieurs versions du cours : jamais d'appel avant que j'aie choisi, ni pour celle qui est en sommeil.
  private versionChoisie(c: Chapitre): void {
    if ((c.choix && !fichePrincipale(c)) || this.dort(c)) throw new Error(CHOISIR);
  }
  private dort(x: { matiere: IdMatiere; numero?: number; chapitre?: number }): boolean {
    return this.d.dort?.(x.matiere, (x.numero ?? x.chapitre)!) ?? false;
  }
  private relancer(id: string, oublierPauses = false): void {
    this.manuels.set(id, oublierPauses);
    const g = this.lire(id);
    if (g && this.d.attend?.(g)) this.continuees.add(g.id);
    void this.reprendre();
  }
  // « Réessayer » : toujours possible, même après trop d'appels ratés.
  async reessayer(id: string): Promise<void> {
    this.relancer(id, true);
  }
  // « Continuer avec un modèle moins bon », pour cette génération seulement (jamais Flash-Lite). Les meilleurs restent essayés en premier dès qu'ils sont libres.
  async continuerMoinsBon(id: string): Promise<void> {
    if (!this.lire(id)?.travail || this.enCours === id) return;
    await this.maj(id, (t) => ({ ...t, moinsBon: true, echecs: 0, erreur: null }));
    this.relancer(id);
  }
  // « Voir les cartes sans relecture » : tout est écrit, la génération se termine là.
  async montrerSansRelecture(id: string): Promise<void> {
    const t = this.lire(id)?.travail;
    if (!t || t.lots.length || !t.erreur || this.enCours === id) return;
    await this.terminer(id, true);
  }
  // Appels annoncés par « Refaire », sans panne ni notion oubliée. Le nombre de cartes actuel donne une idée du nombre de relectures.
  appelsPrevus(c: Chapitre): number {
    const g = this.lire(c.cle);
    return this.lotsRefaire(c).length + (this.d.relecture() ? nbRelectures(g ? this.cartesDuChapitre(g).length : 0) : 0);
  }
  // « Refaire les flashcards » : tout le chapitre est réécrit. Les anciennes cartes restent visibles jusqu'à la fin, puis vont dans la
  // corbeille d'un seul bloc (voir `terminer`) ; celles que j'ai créées ou modifiées sont gardées.
  lotsRefaire(c: Chapitre): Lot[] {
    return lotsAFaire(c, this.d.fichiers(), null).filter((l) => this.lisible(c, l.partie));
  }
  // Tous les fichiers d'une partie sont là et lus : sinon ses anciennes cartes partiraient sans être toutes réécrites.
  private lisible(c: Chapitre | undefined, partie: number): boolean {
    const l = c?.parties.filter((p) => p.n === partie) ?? [];
    return l.length > 0 && l.every((p) => !!this.d.fichiers().find((f) => f.id === p.document)?.pages);
  }
  // « Refaire » arrêté par une erreur qui persiste : les nouvelles cartes incomplètes sont écartées, les actuelles restent.
  async abandonner(id: string): Promise<void> {
    const g = this.lire(id);
    if (!g?.travail?.anciennes || this.enCours === id) return;
    await this.maj(id, () => null, this.cartesDuChapitre(g).filter((c) => c.etat !== 'active').map((c) => ({ store: 'flashcards', put: ligne({ ...c, etat: 'archivee', raison: 'refaite puis abandonnée' }) })),
      (x) => ({ ...x, faites: this.faitesAvant(g, () => true), manquantes: g.travail!.manquantesAvant ?? [] }));
  }
  // Pages traitées avant « Refaire », pour les parties dont les nouvelles cartes sont écartées. Une page ajoutée et écrite depuis n'y est
  // pas : elle n'a plus de carte, elle reste donc à générer.
  private faitesAvant(g: Generation, ecartee: (partie: number) => boolean): Generation['faites'] {
    const avant = g.travail?.pagesAvant;
    return g.faites.filter((x) => !ecartee(x.partie) || !avant || avant.includes(clePage(x))).map((x) => (ecartee(x.partie) ? { ...x, ancienne: undefined } : x));
  }
  async refaire(m: IdMatiere, n: number): Promise<void> {
    const c = this.d.chapitre(m, n);
    if (!c) return;
    const id = await this.seul(() => this.preparerRefaire(c));
    if (id) this.relancer(id);
  }
  private async preparerRefaire(c: Chapitre): Promise<string | undefined> {
    const g = this.lire(c.cle) ?? generationVide(c.matiere, c.numero);
    if (g.travail) return;
    this.versionChoisie(c);
    const reserve = this.reserve(c); // préparées d'avance : elles deviennent des cartes comme les autres, donc remplacées, ou gardées si j'abandonne
    const lots = this.lotsRefaire(c);
    if (!lots.length) return;
    const parties = new Set(lots.map((l) => l.partie));
    const anciennes = [...this.cartesDuChapitre(g).filter((x) => x.etat !== 'preparee'), ...reserve].filter((x) => x.modifiee === null && parties.has(x.partie)).map((x) => x.id);
    await this.d.ecrire([...reserve.map((x): Op => ({ store: 'flashcards', put: ligne(activer(x)) })), { store: 'generations', put: ligne({
      ...sansRates(g), faites: g.faites.map((x) => (parties.has(x.partie) ? { ...x, ancienne: true } : x)), manquantes: g.manquantes.filter((x) => !parties.has(x.lot.partie)),
      travail: { lots, total: lots.length, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: this.d.horloge(), anciennes, manquantesAvant: g.manquantes, pagesAvant: g.faites.map(clePage), erreur: null },
    }) }]);
    return g.id;
  }
  // Notions étoilées restées sans carte : une nouvelle génération ciblée, à ma demande.
  async demanderManquantes(id: string): Promise<void> {
    if (await this.seul(() => this.preparerManquantes(id))) this.relancer(id);
  }
  private async preparerManquantes(id: string): Promise<boolean> {
    const g = this.lire(id);
    if (!g || !g.manquantes.length || g.travail) return false;
    // Fiche remplacée depuis : la page de chaque notion est retrouvée dans la nouvelle version par son contenu.
    // Fiche que je ne montre plus (2025-2026 ou 2026-2027) : pareil, dans celle qui est montrée.
    const c = this.d.chapitre(g.matiere, g.chapitre);
    const ailleurs = g.manquantes.filter((x) => this.horsVersion(g, x.lot));
    const manquantes = g.manquantes.flatMap((x) => {
      if (ailleurs.includes(x)) {
        for (const p of c!.parties.filter((y) => y.n === x.lot.partie)) {
          const f = this.d.fichiers().find((y) => y.id === p.document);
          const page = pageDeLaSource({ fichier: x.lot.fichier, md5: x.lot.md5, page: x.page, edition: '', extrait: '' }, f, g);
          if (page !== null) return [{ ...x, page, lot: { ...x.lot, edition: p.edition, fichier: f!.id, md5: f!.md5, pages: [page] } }];
        }
        return [];
      }
      const f = this.d.fichiers().find((y) => y.id === x.lot.fichier);
      if (f && f.md5 === x.lot.md5) return [x];
      const page = pageDeLaSource({ fichier: x.lot.fichier, md5: x.lot.md5, page: x.page, edition: '', extrait: '' }, f, g);
      return page === null ? [] : [{ ...x, page, lot: { ...x.lot, md5: f!.md5, pages: [page] } }];
    });
    if (manquantes.length < g.manquantes.length && ailleurs.length) throw new Error(`Ces notions viennent de la fiche ${[...new Set(ailleurs.map((x) => x.lot.edition))].join(' et ')}, et leur page n'est pas dans celle que tu vois. Reviens à cette version pour les redemander.`);
    if (manquantes.length < g.manquantes.length) throw new Error('La fiche a changé et cette page n\'y est plus : génère d\'abord les nouvelles pages du chapitre.');
    const lots = new Map(manquantes.map((x) => [`${x.lot.fichier}:${x.lot.pages.join()}`, x.lot]));
    await this.d.ecrire([{ store: 'generations', put: ligne({ ...sansRates(g), manquantes, travail: { lots: [...lots.values()], total: lots.size, etape: 'ciblee', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: this.d.horloge(), erreur: null } }) }]);
    return true;
  }

  // Traite tout ce qui attend, un chapitre à la fois. `forcer` : reprendre aussi un travail arrêté par une erreur (bouton « Réessayer »).
  async reprendre(forcer = false): Promise<void> {
    if (forcer) for (const g of this.d.generations()) if (g.travail?.erreur) this.manuels.set(g.id, true);
    if (this.actif || !this.d.peutTravailler()) return; // déjà au travail : un chapitre relancé par moi passera ensuite
    this.actif = true;
    try {
      const passes = this.passes = new Set<string>();
      for (;;) {
        const pret = (g: Generation): boolean => {
          const e = g.travail?.erreur;
          if (this.dort(g) || (this.d.attend?.(g) && !this.continuees.has(g.id))) return false;
          if (g.travail && this.manuels.has(g.id)) return true;
          if (g.travail?.avance && !this.d.avancePossible?.()) return false;
          return !!g.travail && !passes.has(g.id) && (!e || (estPassagere(e.code) && (this.heureReprise(g) ?? 0) <= this.d.horloge()) || (sansModele(e) && this.d.modelesChoisis()) || (e.code === 'sans-principal' && !!this.d.principalChoisi?.()) || (e.code === 'attente' && (e.reprise ?? 0) <= this.d.horloge()));
        };
        const rang = (g: Generation): number => (this.parHeure(g) ? g.travail!.erreur!.reprise ?? 0 : 0); // essais espacés en dernier, chacun son tour
        const urgence = (g: Generation): number => (g.travail!.avance ? 2 : this.d.duJour?.(g.travail!.lignes ?? []) ? 0 : 1); // la préparation d'avance en dernier ; le cours du jour avant ceux des jours passés
        const g = this.d.generations().filter(pret).sort((a, b) => rang(a) - rang(b) || urgence(a) - urgence(b) || a.travail!.debut - b.travail!.debut)[0];
        if (!g) break;
        passes.add(g.id);
        const manuel = this.manuels.get(g.id);
        this.manuels.delete(g.id);
        if (manuel) { // une seule fois pour tous les chapitres relancés ensemble
          for (const k of this.manuels.keys()) this.manuels.set(k, false);
          await this.d.oublierPauses?.();
        }
        this.auto = manuel === undefined;
        this.avanceManuelle = !this.auto;
        this.essai = this.auto && this.aEspacer(g);
        // Tout seul : 6 appels ratés au plus par jour de quota, puis un seul à chaque essai espacé. Relancé par moi : 6 de plus au plus.
        this.plafond = this.essai ? this.rates(g.id) + 1 : RATES_PAR_JOUR + (this.auto ? 0 : this.rates(g.id));
        this.enCours = g.id;
        this.relais = '';
        this.surcharge = false;
        this.envoyes = 0;
        this.d.notifier();
        try {
          await this.traiter(g.id);
          passes.delete(g.id); // fini : d'autres parties ont pu être demandées entre-temps
        } catch (e) {
          if (e instanceof Endormi) passes.delete(g.id); // si je reviens à cette version tout de suite, elle repart
          else await this.noterErreur(g.id, e);
        }
      }
    } finally {
      this.actif = false;
      this.enCours = null;
      this.detail = '';
      this.relais = '';
      await this.fermer();
      this.d.notifier();
    }
  }
  private rates(id: string): number {
    const g = this.lire(id);
    return g ? ratesDuJour(g, jourQuota(this.d.horloge())) : 0;
  }
  // Déjà trop de ratés aujourd'hui, ou trop d'arrêts de suite : un seul essai par heure.
  private aEspacer(g: Generation): boolean {
    return ratesDuJour(g, jourQuota(this.d.horloge())) >= RATES_PAR_JOUR || (g.travail?.echecs ?? 0) > REPRISES_MIN.length;
  }
  // Chapitre arrêté qui attend son essai espacé.
  parHeure(g: Generation): boolean {
    return !!g.travail?.erreur && estPanneGoogle(g.travail.erreur.code) && this.aEspacer(g);
  }
  // Heure de la reprise automatique. Essais espacés : un seul par heure pour tous les chapitres dans ce cas, pas un chacun.
  heureReprise(g: Generation): number | null {
    const heure = (x: Generation): number => x.travail!.erreur!.reprise ?? 0;
    return !g.travail?.erreur ? null : this.parHeure(g) ? Math.max(...this.d.generations().filter((x) => this.parHeure(x)).map(heure)) || null : g.travail.erreur.reprise;
  }
  private async noterErreur(id: string, e: unknown): Promise<void> {
    const g = this.lire(id);
    if (!g?.travail) return;
    if (this.essai && this.envoyes && g.travail.erreur && e instanceof ErreurGemini && e.code === 'interrompue') return; // app quittée pendant un essai : l'heure du prochain est déjà notée
    const code = e instanceof ErreurGemini ? e.code : (e as { code?: string } | null)?.code ?? 'interne';
    const passagere = estPassagere(code);
    let reprise = e instanceof ErreurGemini ? e.reprise : null;
    let { echecs = 0, coupures = 0, reseau = 0 } = g.travail;
    let suite = '';
    if (code === 'interrompue') {
      if (this.envoyes) coupures++; // sinon rien n'est parti
      reprise = this.d.horloge() + RETOURS_MIN[Math.min(Math.max(coupures - 1, 0), RETOURS_MIN.length - 1)]! * 60_000;
    } else if (code === 'reseau' || code === 'incomplet' || (code === 'hors-ligne' && this.envoyes)) { // hors ligne sans rien envoyer : repart dès le retour du réseau
      // Heure déjà donnée sans rien envoyer : les modèles étaient déjà en pause, ce n'est pas un essai de plus.
      if (this.envoyes || reprise === null) reprise = this.d.horloge() + RESEAU_MIN[Math.min(reseau++, RESEAU_MIN.length - 1)]! * 60_000;
      const coupees = coupeesDuJour(g, jourQuota(this.d.horloge()));
      if (coupees >= COUPEES_PAR_JOUR) {
        reprise = Math.max(reprise, prochaineRemiseAZero(this.d.horloge()));
        suite = ` Déjà ${coupees} réponses coupées par le réseau aujourd'hui pour ce chapitre, et elles ont pu entamer ton quota : le site attend la remise à zéro.`;
      }
    } else if (e instanceof ErreurGemini && passagere && code !== 'hors-ligne') {
      const maintenant = this.d.horloge();
      if ((reprise !== null || code === 'plafond') && !this.envoyes) echecs = Math.max(0, echecs - 1); // modèles déjà en pause : rien n'a été envoyé
      const min = REPRISES_MIN[echecs];
      echecs++;
      reprise ??= maintenant + (min ?? ESSAI_ESPACE_MIN) * 60_000;
      if (this.aEspacer({ ...g, travail: { ...g.travail, echecs } })) {
        reprise = maintenant + ESSAI_ESPACE_MIN * 60_000;
        suite = ` ${PAR_HEURE}`;
      }
    }
    if (!passagere && code !== 'attente' && code !== 'sans-modele') this.d.journal('génération des flashcards', e);
    const message = (e instanceof ErreurGemini ? MESSAGES[code] : undefined) ?? (code !== 'interne' && e instanceof Error ? e.message : 'La génération s\'est arrêtée sur une erreur. Ce qui est déjà fait est gardé : touche « Réessayer ».');
    await this.seul(async () => {
      const n = this.lire(g.id); // relu ici : une demande a pu s'ajouter depuis
      if (n?.travail) await this.d.ecrire([{ store: 'generations', put: ligne({ ...n, travail: { ...n.travail, echecs, coupures, ...(reseau ? { reseau } : {}), erreur: { code, message: message + suite, reprise } } }) }]);
    }).catch((x) => this.d.journal('génération des flashcards', x));
  }
  private async fermer(): Promise<void> {
    const o = this.ouvert;
    this.ouvert = null;
    await o?.doc.fermer().catch(() => undefined);
  }

  // ---- un chapitre ---------------------------------------------------------------------------------------------------------
  private async traiter(id: string): Promise<void> {
    for (;;) {
      const g = this.lire(id);
      const t = g?.travail;
      if (!g || !t || this.dort(g)) return;
      this.enCours = g.id;
      if (t.erreur) { await this.maj(id, (x) => ({ ...x, erreur: null })); continue; }
      if (t.avance && !this.continuerAvance(id)) return;
      if (await this.laisserRedemandees(g)) continue;
      const lot = t.lots[0];
      // La fiche a été remplacée sur le Drive depuis la demande (ou depuis l'écriture, quand il ne reste que la relecture).
      if (lot ? this.perime(lot) || t.lots.some((l) => this.horsVersion(g, l)) : (t.ecrits ?? []).some((l) => this.perime(l))) { await this.recalculer(id); continue; }
      if (!lot) {
        if (await this.etapeRelecture(id)) continue;
        return this.terminer(id);
      }
      const p = await this.preparer(id, lot);
      try {
        if (t.etape === 'cartes') await this.etapeCartes(id, p);
        else if (t.etape === 'ciblee') await this.etapeCiblee(id, p);
        else await this.finirLot(id, p); // « relecture » avec un morceau en cours : génération commencée avec l'ancienne version
      } catch (e) {
        // Réponse coupée : la demande est redécoupée, jamais refaite à l'identique (section 2.4).
        // Trop long à répondre : redécoupée aussi, mais pour la reprise seulement.
        const deux = e instanceof ErreurGemini && (e.code === 'tronquee' || e.code === 'delai') && t.etape === 'cartes' ? couperLot(lot) : null;
        if (deux) await this.maj(id, (x) => ({ ...x, lots: [...deux, ...x.lots.slice(1)], total: x.total + 1 }));
        if (!deux || (e as ErreurGemini).code === 'delai') throw e;
      }
    }
  }
  // Préparation d'avance, entre deux appels : elle laisse passer ce que je viens de demander, et s'arrête la journée.
  private continuerAvance(id: string): boolean {
    if (!this.avanceManuelle && !this.d.avancePossible?.()) return false;
    return !this.d.generations().some((x) => x.id !== id && x.travail && !x.travail.avance && !x.travail.erreur && !this.passes.has(x.id) && !this.dort(x) && !(this.d.attend?.(x) && !this.continuees.has(x.id)));
  }
  private perime(l: Lot): boolean {
    return this.d.fichiers().find((x) => x.id === l.fichier)?.md5 !== l.md5;
  }
  // Même chapitre, mais ces pages ne sont plus montrées (autre fiche principale, partie remplacée par 2026-2027) : la suite est écrite d'après l'autre.
  private horsVersion(g: Generation, l: Lot): boolean {
    const c = this.d.chapitre(g.matiere, g.chapitre);
    const montree = (n: number): boolean => c!.parties.some((p) => p.document === l.fichier && [{ debut: p.debut, fin: p.fin }, ...(p.suite ?? [])].some((s) => n >= s.debut && n <= s.fin));
    return !!c?.choix && !l.pages.every(montree);
  }
  // Notions redemandées (« Réessayer ») dans une fiche que je ne montre plus : elles restent signalées, sans aucun appel. Les recalculer ferait
  // réécrire toute la partie d'après l'autre fiche, ce que je n'ai pas demandé.
  private async laisserRedemandees(g: Generation): Promise<boolean> {
    const t = g.travail!;
    const faite = (l: Lot): boolean => l.pages.every((n) => g.faites.some((x) => !x.ancienne && x.fichier === l.fichier && x.md5 === l.md5 && x.page === n));
    const lots = t.lots.filter((l) => !(this.horsVersion(g, l) && faite(l)));
    if (lots.length === t.lots.length) return false;
    const rien = !lots.length && !t.ecrits?.length && !t.cartes && !(t.appels[1] + t.appels[2] + t.appels[3]);
    await this.maj(g.id, (x) => (rien ? null : { ...x, lots, total: x.total - x.lots.length + lots.length, etape: !lots.length ? 'relecture' : faite(lots[0]!) ? 'ciblee' : 'cartes', essais: 0 }));
    return true;
  }
  // Les pages à traiter sont recalculées sur la nouvelle version de la fiche. Un morceau déjà écrit n'est pas réécrit : ses pages y sont
  // retrouvées par leur contenu, pour la relecture. Celles qui ont disparu laissent des cartes sans relecture (voir `terminer`).
  private async recalculer(id: string): Promise<void> {
    const g = this.lire(id)!;
    const t = g.travail!;
    const c = this.d.chapitre(g.matiere, g.chapitre);
    const ecrits = t.ecrits ?? [];
    const parties = new Set((t.lots.length ? t.lots : ecrits.filter((l) => this.perime(l))).map((l) => l.partie));
    // Demandé par des lignes du tableau : leurs pages dans la nouvelle fiche, jamais le reste de la partie. Ligne « à vérifier » : aucune, elle attend ma réponse.
    const lots = !c ? [] : t.lignes ? seulement(this.lots(c), this.d.pagesLignes?.(t.lignes) ?? []) : this.lots(c).filter((l) => parties.has(l.partie) && (!t.anciennes || this.lisible(c, l.partie)));
    // « Refaire » : la fiche d'une partie a disparu entre-temps. Ses anciennes cartes restent, ses nouvelles (incomplètes) sont écartées.
    const perdues = new Set(t.anciennes ? [...parties].filter((n) => !this.lisible(c, n)) : []);
    const suivis = ecrits.filter((l) => !perdues.has(l.partie)).flatMap((l) => {
      if (!this.perime(l)) return [l];
      const f = this.d.fichiers().find((x) => x.id === l.fichier);
      const pages = l.pages.map((page) => pageDeLaSource({ fichier: l.fichier, md5: l.md5, page, edition: '', extrait: '' }, f, g)).filter((n) => n !== null);
      return f && pages.length ? [{ ...l, md5: f.md5, pages: [...new Set(pages)].sort((a, b) => a - b) }] : [];
    });
    await this.maj(id, (x) => ({ ...x, lots, ecrits: suivis, total: x.total - x.lots.length + lots.length, etape: lots.length ? 'cartes' : 'relecture', essais: 0 }),
      this.cartesDuChapitre(g).filter((x) => perdues.has(x.partie) && x.etat !== 'active').map((x) => ({ store: 'flashcards', put: ligne({ ...x, etat: 'archivee', raison: 'fiche disparue' }) })),
      (x) => ({ ...x, faites: this.faitesAvant(g, (n) => perdues.has(n)) }));
  }
  // Modifie le travail en cours, à partir de son état le plus récent (jamais une copie ancienne).
  private async maj(id: string, f: (t: Travail) => Travail | null, plus: Op[] = [], g2: (g: Generation) => Generation = (g) => g): Promise<void> {
    await this.seul(async () => {
      const g = this.lire(id)!;
      await this.d.ecrire([...plus, { store: 'generations', put: ligne(g2({ ...g, travail: f(g.travail!) })) }]);
    });
  }
  private async appeler<T>(id: string, dem: Omit<Demande<T>, 'priorite' | 'surAppel' | 'surEchec' | 'surEtat' | 'contexte' | 'sansLeger' | 'principaux' | 'echecsPermis' | 'apresCoupure' | 'essaiEspace' | 'avance'>, quoi = ''): Promise<Reponse<T>> {
    this.envoyes = 0;
    if (this.dort(this.lire(id)!)) throw new Endormi();
    const echecsPermis = this.plafond - this.rates(id);
    if (echecsPermis <= 0) throw new ErreurGemini('plafond', 'Gemini n\'a pas répondu.');
    const debut = this.d.horloge();
    // Essai espacé : l'heure du prochain est notée avant l'envoi. App quittée ou fermée entre-temps : la rouvrir n'en envoie pas un autre.
    if (this.essai) await this.maj(id, (t) => ({ ...t, erreur: { code: 'plafond', message: `Le dernier essai a été coupé, parce que tu as quitté l'app. ${PAR_HEURE}`, reprise: debut + ESSAI_ESPACE_MIN * 60_000 } }));
    const travail = this.lire(id)!.travail!;
    const lot = travail.lots[0];
    const detail = this.detail;
    const { fiche, annee } = this.ficheDe(this.lire(id)!);
    const contexte = `chapitre ${this.lire(id)!.matiere}:${fiche}${annee ? ` (${annee})` : ''}, ${[...(lot ? [`morceau ${travail.total - travail.lots.length + 1} sur ${travail.total} (${lot.pages.length} page${lot.pages.length > 1 ? 's' : ''})`] : []), quoi || (dem.tache === 'lecture-page' ? 'lecture d\'une page' : NOMS_ETAPES[travail.etape])].join(', ')}`;
    const surEtat = (texte: string, modele: boolean, surcharge: boolean): void => {
      if (modele) this.relais = texte;
      this.surcharge = surcharge;
      this.dire(modele ? detail : texte || detail);
    };
    const cartes = dem.tache === 'flashcards';
    let parti = null as { niveau: Niveau; modele: string } | null; // envoyé, sans résultat connu pour l'instant
    // Chaque appel raté est noté aussitôt : fermer l'app ne remet pas le compte à zéro.
    const noter = async (reussi: boolean, compte: boolean, coupee = false): Promise<void> => {
      if (!parti) return;
      const { niveau, modele } = parti;
      parti = null;
      const jour = jourQuota(this.d.horloge());
      await this.maj(id, (t) => {
        const m = t.modeles?.[modele] ?? { reussis: 0, rates: 0 };
        return { ...t, appels: { ...t.appels, [niveau]: t.appels[niveau] + 1 }, modeles: { ...t.modeles, [modele]: reussi ? { ...m, reussis: m.reussis + 1 } : { ...m, rates: m.rates + 1 } }, ...(reussi ? { echecs: 0, coupures: 0, reseau: undefined, erreur: null } : {}) };
      }, [], (g) => (reussi ? g : noterRate(g, jour, compte, coupee)));
    };
    let fini = false;
    try {
      const r = await this.d.generer({
        ...dem, priorite: travail.avance ? 5 : 2, ...(travail.avance && cartes ? { avance: true } : {}), contexte, surEtat, sansLeger: cartes, principaux: cartes && !travail.moinsBon, echecsPermis,
        surAppel: (niveau, modele) => { parti = { niveau, modele }; this.envoyes++; }, surEchec: (compte, commencee) => noter(false, compte, !compte && commencee),
        apresCoupure: this.essai || (this.auto && !!travail.reseau), essaiEspace: this.essai,
      });
      fini = true;
      if (cartes) this.essai = false; // Gemini répond de nouveau : la suite part normalement
      this.envoyes = 0; // une panne suivante (téléchargement de la fiche) n'est pas celle de cet appel
      return r;
    } finally {
      this.durees = [...this.durees, this.d.horloge() - debut].slice(-6);
      await noter(fini, false);
    }
  }
  // Le numéro de fiche que je connais, pour le journal et la consigne ; l'année seulement pour une fiche à part.
  private ficheDe(g: Generation): { fiche: number; annee: string | null } {
    const c = this.d.chapitre(g.matiere, g.chapitre);
    return c?.fiche === undefined ? lireNumero(g.chapitre) : { fiche: c.fiche, annee: null };
  }
  private dire(texte: string): void {
    this.detail = texte;
    this.d.notifier();
  }

  // Texte, étoiles et formules des pages du lot. Les pages lues par Gemini sont enregistrées aussitôt.
  private async preparer(id: string, lot: Lot): Promise<Prepare> {
    const f = this.d.fichiers().find((x) => x.id === lot.fichier);
    if (!f) throw new Error('Fiche absente du site.');
    const cle = `${f.id}:${f.md5 ?? f.modifie}`;
    if (this.ouvert?.cle !== cle) {
      await this.fermer();
      this.dire('Lecture de la fiche…');
      const doc = await this.d.ouvrir(f);
      this.ouvert = { cle, doc, legende: lireLegende(f.couverture ? doc.elements[0]?.elements ?? null : null) };
    }
    const { doc, legende } = this.ouvert;
    const g = this.lire(id)!;
    const profil = this.d.profil(g.matiere, g.chapitre);
    const pages: PagePreparee[] = [];
    const formules: Formule[] = [];
    const notions = new Map<number, NotionEtoilee>();
    for (const n of lot.pages) {
      const type = f.pages?.[n - 1]?.type;
      const parImage = type === 'scannee' || legende.illisible || (type === 'image' && !matiere(g.matiere)?.anatomie); // schémas d'anatomie : étape 10 bis
      let lecture: LecturePage | null = this.lire(id)!.lectures[cleLecture(f, n)] ?? null;
      const mode = parImage ? 'texte' : profil === 'methode' && type !== 'image' ? 'formules' : null;
      if (mode && !(mode === 'texte' ? lecture?.lignes : lecture?.formules)) {
        this.dire(`Lecture de la page ${n}…`);
        lecture = await this.lirePage(id, await doc.jpeg(n), mode);
        await this.maj(id, (t) => t, [], (x) => ({ ...x, lectures: { ...x.lectures, [cleLecture(f, n)]: lecture! } }));
      }
      const premier = notions.size + 1;
      const p = parImage ? pageDepuisLecture(n, lecture?.lignes ?? [], premier) : preparerPages(doc.elements, [n], legende, premier)[0]!;
      p.notions.forEach((x, i) => notions.set(premier + i, x));
      pages.push(p);
      if (lecture?.formules) formules.push(...lecture.formules);
    }
    return { lot, f, pages, formules, notions };
  }
  private async lirePage(id: string, jpeg: Uint8Array, mode: 'texte' | 'formules'): Promise<LecturePage> {
    const dem = {
      tache: 'lecture-page' as const, extraction: true, consigne: mode === 'texte' ? CONSIGNE_PAGE_SCANNEE : CONSIGNE_FORMULES, schema: mode === 'texte' ? SCHEMA_PAGE_SCANNEE : SCHEMA_FORMULES,
      parties: [{ inlineData: { mimeType: 'image/jpeg', data: enBase64(jpeg) } }], verifier: (j: unknown) => verifierLecture(j, mode),
    };
    try {
      return (await this.appeler(id, dem)).resultat;
    } catch (e) {
      // Seconde tentative avec le meilleur modèle (tableau « Répartition des appels »).
      if (!(e instanceof ErreurGemini) || (e.code !== 'invalide' && e.code !== 'tronquee')) throw e;
      return (await this.appeler(id, { ...dem, depart: 1 })).resultat;
    }
  }

  // ---- étapes d'un lot ------------------------------------------------------------------------------------------------------
  // Une carte sur le point d'être remplacée ne compte plus, sauf si je l'ai modifiée entre-temps : elle est alors gardée.
  private aRemplacer(g: Generation): (c: Carte) => boolean {
    const ids = new Set(g.travail?.anciennes);
    return (c) => ids.has(c.id) && c.modifiee === null;
  }
  private cartesDuChapitre(g: Generation): Carte[] {
    const aRemplacer = this.aRemplacer(g), t = this.lire(g.id)?.travail, normale = !!t && !t.avance; // une carte encore invisible ne couvre rien pour une vraie demande
    return this.d.cartes().filter((c) => c.matiere === g.matiere && c.chapitre === g.chapitre && c.etat !== 'archivee' && !aRemplacer(c) && (c.etat !== 'preparee' || !normale));
  }
  // `nomPage` : pour la relecture, qui mélange plusieurs PDF aux numéros de page identiques.
  private texteDuCours(l: Prepare[], nomPage = (_l: Lot, n: number): string => `PAGE ${n}`): string {
    const f = l.flatMap((p) => p.formules).map((x) => `- ${x.nom || 'formule'} : $${x.latex}$${x.etoiles ? ` ${'✪'.repeat(x.etoiles)}` : ''}${x.formulaire ? ' [FORMULAIRE]' : ''}`);
    return [...l.flatMap((p) => p.pages.map((x) => `=== ${nomPage(p.lot, x.page)} ===\n${x.lignes.join('\n')}`)), ...(f.length ? [`=== FORMULES LUES ===\n${f.join('\n')}`] : [])].join('\n\n');
  }
  private async demanderCartes(id: string, p: Prepare, cible: number[] | null): Promise<{ cartes: Op[]; nb: number }> {
    const g = this.lire(id)!;
    const c = this.d.chapitre(g.matiere, g.chapitre);
    const profil = this.d.profil(g.matiere, g.chapitre);
    const paquets = paquetsDe(profil);
    const existantes = this.cartesDuChapitre(g);
    const court = new Map(existantes.map((x, i) => [`c${i + 1}`, x.id])); // identifiants courts, le temps d'un appel
    const notions = new Set(cible ?? p.notions.keys());
    const r = await this.appeler(id, {
      tache: 'flashcards', approfondie: true, consigne: consigneCartes(profil, cible ? null : p.pages.filter((x) => x.lignes.length).length), schema: schemaCartes(paquets),
      parties: [{ text: [
        `Matière : ${matiere(g.matiere)!.nom}. Chapitre ${this.ficheDe(g).fiche} : ${c?.titre ?? ''}.`,
        this.texteDuCours([p]),
        `=== CARTES DÉJÀ CRÉÉES ===\n${existantes.length ? existantes.map((x, i) => `c${i + 1} : ${x.recto}`).join('\n') : 'aucune'}`,
        ...(cible ? [CONSIGNE_CIBLEE + cible.map((n) => `N${n} (« ${p.notions.get(n)!.texte} », page ${p.notions.get(n)!.page})`).join(' ; ')] : []),
      ].join('\n\n') }],
      verifier: (j) => verifierCartes(j, p.lot.pages, paquets, notions, new Set(court.keys())),
    });
    const recues = { ...r.resultat, dejaCouvertes: r.resultat.dejaCouvertes.map((x) => ({ ...x, carte: court.get(x.carte)! })) };
    if (cible) recues.cartes = recues.cartes.filter((x) => x.notions.length); // « rien d'autre » que les notions demandées
    const apres = this.lire(id) ?? g; // le numéro du chapitre a pu changer pendant l'appel
    const k = controler(recues, this.cartesDuChapitre(apres), { // l'état le plus récent : une carte modifiée ou supprimée pendant l'appel n'est jamais écrasée
      matiere: g.matiere, chapitre: apres.chapitre, lot: p.lot, md5: p.f.md5, pages: p.pages, formules: p.formules, notions: p.notions, modele: r.modele, niveau: r.niveau, maintenant: this.d.horloge(), nouvelId: this.d.nouvelId });
    const pour = apres.travail?.avance;
    if (pour) k.nouvelles = k.nouvelles.map((x) => ({ ...x, avance: pour }));
    return { cartes: [...k.nouvelles, ...k.modifiees].map((x) => ({ store: 'flashcards', put: ligne(x) })), nb: k.nouvelles.length };
  }
  private sansCarte(id: string, p: Prepare): number[] {
    const manque = new Set(notionsSansCarte([...p.notions.values()], this.cartesDuChapitre(this.lire(id)!)));
    return [...p.notions].filter(([, n]) => manque.has(n)).map(([k]) => k);
  }
  private async etapeCartes(id: string, p: Prepare): Promise<void> {
    if (!p.pages.some((x) => x.lignes.length)) return this.finirLot(id, p); // schémas seuls : rien à demander
    this.dire(`Écriture des cartes (${texteDesPages(p.lot.pages)})…`);
    const r = await this.demanderCartes(id, p, null);
    await this.maj(id, (t) => ({ ...t, etape: 'ciblee', essais: 0, cartes: t.cartes + r.nb }), r.cartes);
  }
  // Une notion étoilée sans carte relance une génération ciblée sur elle seulement (deux fois au plus, puis elle est signalée).
  private async etapeCiblee(id: string, p: Prepare): Promise<void> {
    const cible = this.sansCarte(id, p);
    const essais = this.lire(id)!.travail!.essais;
    if (!cible.length || essais >= ESSAIS_CIBLES) return this.finirLot(id, p);
    this.dire(cible.length > 1 ? `Cartes de ${cible.length} notions à étoiles oubliées…` : 'Carte d\'une notion à étoiles oubliée…');
    try {
      await this.cibler(id, p, cible);
    } catch (e) {
      if (!(e instanceof ErreurGemini) || (e.code !== 'invalide' && e.code !== 'tronquee')) throw e;
      // réponse inutilisable : l'essai compte, les autres cartes ne sont pas perdues pour autant
    }
    await this.maj(id, (t) => ({ ...t, essais: t.essais + 1 }));
  }
  // Réponse coupée : les notions sont redemandées en deux moitiés, chacune enregistrée aussitôt.
  private async cibler(id: string, p: Prepare, cible: number[]): Promise<void> {
    try {
      const r = await this.demanderCartes(id, p, cible);
      await this.maj(id, (t) => ({ ...t, cartes: t.cartes + r.nb }), r.cartes);
    } catch (e) {
      if (!(e instanceof ErreurGemini && e.code === 'tronquee') || cible.length < 2) throw e;
      const m = Math.ceil(cible.length / 2);
      await this.cibler(id, p, cible.slice(0, m));
      await this.cibler(id, p, cible.slice(m));
    }
  }
  // Le morceau est écrit : ses pages sont notées comme traitées et ne seront plus jamais réécrites, les notions encore sans carte sont
  // signalées, tout dans le même bloc. Ses cartes attendent la relecture (désactivée : elles sont montrées tout de suite).
  private async finirLot(id: string, p: Prepare): Promise<void> {
    const g = this.lire(id)!;
    const cartes = this.cartesDuChapitre(g);
    const relecture = this.d.relecture();
    const manque = notionsSansCarte([...p.notions.values()], cartes);
    const faites = p.lot.pages.map((n) => ({ partie: p.lot.partie, fichier: p.f.id, md5: p.f.md5, page: n, sig: p.f.pages?.[n - 1]?.sig ?? null }));
    const dejaFaite = (l: Lot | undefined, n: number): boolean => !!l && g.faites.some((x) => !x.ancienne && x.fichier === l.fichier && x.md5 === l.md5 && x.page === n);
    await this.maj(id, (t) => ({
      ...t, lots: t.lots.slice(1), ecrits: relecture ? [...(t.ecrits ?? []), p.lot] : [], etape: t.lots.length < 2 ? 'relecture' : t.lots[1]!.pages.every((n) => dejaFaite(t.lots[1], n)) ? 'ciblee' : 'cartes',
      essais: 0, parRelecture: undefined, pages: t.pages + p.lot.pages.filter((n) => !dejaFaite(p.lot, n)).length, parties: [...new Set([...t.parties, p.lot.partie])],
    }), relecture ? [] : this.montrer(g, cartes.filter((c) => c.etat === 'en-relecture')), (x) => ({
      ...x, faites: [...x.faites.filter((y) => !faites.some((z) => z.fichier === y.fichier && z.md5 === y.md5 && z.page === y.page)), ...faites],
      manquantes: [...x.manquantes.filter((y) => !(y.lot.fichier === p.f.id && y.lot.md5 === p.f.md5 && p.lot.pages.includes(y.page))), ...manque.map((n) => ({ ...n, lot: p.lot }))],
    }));
  }
  // Cartes relues : visibles tout de suite, sauf pendant « Refaire » (seulement à la fin, toutes ensemble).
  private montrer(g: Generation, l: Carte[]): Op[] {
    const cachee = this.resteCachee(this.lire(g.id)?.travail);
    return l.map((c) => ({ store: 'flashcards', put: ligne(cachee(c) ? { ...c, etat: 'preparee' } : { ...activer(c), etat: g.travail!.anciennes ? 'prete' : 'active' }) }));
  }
  // Carte écrite d'avance : elle reste cachée tant que la préparation est d'avance, et, une fois le cours ajouté, si sa page n'est pas dans mes cours.
  private resteCachee(t: Travail | null | undefined): (c: Carte) => boolean {
    const pages = t?.lignes ? this.d.pagesLignes?.(t.lignes) ?? [] : null;
    return (c) => !!c.avance && (!!t?.avance || (!!pages && !dans(pages, c.source.fichier, c.source.page)));
  }
  // Tout est écrit : une seule relecture pour toutes les cartes, avec les pages de tous leurs morceaux (en plusieurs fois au-delà d'environ
  // 100 cartes, ou après une réponse coupée ou trop lente). Faux : il n'y a plus rien à relire.
  private async etapeRelecture(id: string): Promise<boolean> {
    const g = this.lire(id)!;
    const t = g.travail!;
    const toutes = this.cartesDuChapitre(g);
    const enAttente = toutes.filter((c) => c.etat === 'en-relecture');
    if (enAttente.length && !this.d.relecture()) { await this.maj(id, (x) => ({ ...x, ecrits: [] }), this.montrer(g, enAttente)); return true; }
    // Page de chaque carte dans la version actuelle de sa fiche, et son morceau (reconstitué s'il n'est pas noté).
    const lots = [...(t.ecrits ?? [])];
    const placees = enAttente.flatMap((c) => {
      const f = this.d.fichiers().find((x) => x.id === c.source.fichier);
      const page = pageDeLaSource(c.source, f, g);
      if (!f) return [];
      if (page === null) { // fiche remplacée avant la fin de son morceau : relue avec les pages réécrites depuis dans la même partie
        const l = (t.ecrits ?? []).find((x) => x.partie === c.partie && x.fichier === f.id && x.md5 === f.md5);
        return l ? [{ c, page: Infinity, lot: l }] : [];
      }
      let lot = lots.find((l) => l.fichier === f.id && l.md5 === f.md5 && l.pages.includes(page));
      if (!lot) lots.push(lot = { partie: c.partie, etape: c.etape, edition: c.source.edition, fichier: f.id, md5: f.md5, pages: [page] });
      return [{ c, page, lot }];
    }).sort((a, b) => a.lot.partie - b.lot.partie || lots.indexOf(a.lot) - lots.indexOf(b.lot) || a.page - b.page || a.c.creee - b.c.creee); // par page : les cartes à réunir sont relues ensemble
    if (!placees.length) return false;
    const taille = Math.min(t.parRelecture ?? Infinity, Math.ceil(placees.length / nbRelectures(placees.length)));
    const ici = placees.slice(0, taille);
    const aRelire = ici.map((x) => x.c);
    const estAutre = (c: Carte): boolean => !aRelire.some((x) => x.id === c.id);
    const autres = toutes.filter(estAutre);
    // Un seul envoi de chaque page, même si plusieurs morceaux viennent du même PDF.
    const envois = new Map<string, Lot>();
    for (const l of new Set(ici.map((x) => x.lot))) {
      const k = `${l.partie}|${l.fichier}`;
      envois.set(k, { ...l, pages: [...new Set([...(envois.get(k)?.pages ?? []), ...l.pages])].sort((a, b) => a - b) });
    }
    const liste = [...envois.values()];
    const nomPage = (l: Lot, n: number): string => {
      const memes = liste.filter((x) => x.partie === l.partie).map((x) => x.fichier);
      return `PARTIE ${l.partie}${memes.length > 1 ? ` (fichier ${memes.indexOf(l.fichier) + 1})` : ''}, ${n === Infinity ? 'page à retrouver' : `PAGE ${n}`}`;
    };
    const prepares: Prepare[] = [];
    for (const l of liste) prepares.push(await this.preparer(id, l));
    // Toutes les cartes des pages envoyées, même celles d'une autre demande : le nombre n'aurait pas de sens sur une partie d'entre elles.
    const pageDe = new Map(placees.map((x) => [x.c.id, x.page]));
    const surCesPages = toutes.filter((c) => {
      const page = pageDe.get(c.id) ?? pageDeLaSource(c.source, this.d.fichiers().find((x) => x.id === c.source.fichier), g);
      return page !== null && liste.some((l) => l.partie === c.partie && l.fichier === c.source.fichier && (page === Infinity || l.pages.includes(page)));
    });
    const trop = signalNombre(prepares.reduce((s, p) => s + p.pages.filter((x) => x.lignes.length).length, 0), compterParNiveau(surCesPages));
    const nb = `${aRelire.length} carte${aRelire.length > 1 ? 's' : ''}`;
    this.dire(aRelire.length < placees.length ? `Relecture de ${nb} sur ${placees.length}…` : `Relecture de ${nb}…`);
    const moitie = (): Promise<void> => this.maj(id, (x) => ({ ...x, parRelecture: Math.ceil(aRelire.length / 2) }));
    let r: { avis: Avis[]; niveau: Niveau };
    try {
      r = await this.relire(id, this.texteDuCours(prepares, nomPage).replace(/⟦N\d+ (✪+)⟧/g, '$1'), ici.map((x) => ({ c: x.c, page: nomPage(x.lot, x.page) })), autres, trop,
        `relecture de ${nb} (${liste.reduce((s, l) => s + l.pages.length, 0)} pages)`);
    } catch (e) {
      if (e instanceof ErreurGemini && e.code === 'delai' && aRelire.length > 1) await moitie(); // moins de cartes à la reprise
      if (!(e instanceof ErreurGemini) || (e.code !== 'invalide' && e.code !== 'tronquee')) throw e;
      // Réponse coupée : relecture par moitiés, chacune enregistrée aussitôt (une interruption ne refait pas la première).
      if (aRelire.length > (e.code === 'tronquee' ? 1 : RELECTURE_A_COUPER)) { await moitie(); return true; }
      r = { avis: [], niveau: 1 }; // relecture inutilisable : les cartes sont montrées comme douteuses, jamais perdues ni bloquées
    }
    const actuelles = this.cartesDuChapitre(g).filter(estAutre); // dans leur état le plus récent
    const connues = new Set(actuelles.map((c) => c.id));
    const resultat = appliquerAvis(aRelire, actuelles, r.avis, r.niveau, this.d.nouvelId);
    const relues = resultat.filter((c) => !connues.has(c.id) && c.etat === 'active'); // morceaux d'une carte découpée compris
    const restantes = new Set(placees.slice(taille).map((x) => x.lot));
    await this.maj(id, (x) => ({ ...x, cartes: x.cartes + relues.length - aRelire.length, ecrits: (x.ecrits ?? []).filter((l) => [...restantes].some((y) => y.fichier === l.fichier && y.md5 === l.md5 && y.pages.some((n) => l.pages.includes(n)))) }),
      [...resultat.filter((c) => !relues.includes(c)).map((c): Op => ({ store: 'flashcards', put: ligne(c) })), ...this.montrer(g, relues)]);
    return true;
  }
  private async relire(id: string, cours: string, l: { c: Carte; page: string }[], autres: Carte[], trop: string | null, quoi: string): Promise<{ avis: Avis[]; niveau: Niveau }> {
    const cartes = l.map((x) => x.c);
    const courts = new Map([...cartes, ...autres].map((c, i) => [c.id, `c${i + 1}`]));
    const longs = new Map([...courts].map(([a, b]) => [b, a]));
    const paires = cartes.flatMap((a, i) => [...cartes.slice(i + 1), ...autres].filter((b) => seRessemblent(a, b)).map((b) => `${courts.get(a.id)} et ${courts.get(b.id)}`));
    const longues = cartes.filter((c) => versoLong(c.verso)).map((c) => courts.get(c.id));
    const r = await this.appeler(id, {
      tache: 'flashcards', approfondie: true, consigne: CONSIGNE_RELECTURE, schema: SCHEMA_RELECTURE,
      parties: [{ text: [
        cours,
        `=== CARTES À RELIRE ===\n${JSON.stringify(l.map(({ c, page }) => ({ id: courts.get(c.id), recto: c.recto, verso: c.verso, page, etoiles: c.etoiles, detail: c.detail })))}`,
        `=== CARTES DÉJÀ CRÉÉES ===\n${autres.length ? autres.map((c) => `${courts.get(c.id)} : ${c.recto}`).join('\n') : 'aucune'}`,
        ...(trop ? [trop] : []),
        ...(paires.length ? [`Paires qui se ressemblent, à comparer : ${paires.join(' ; ')}.`] : []),
        ...(longues.length ? [`Réponses trop longues, à raccourcir (« a-corriger ») ou à découper (« a-decouper ») : ${longues.join(' ; ')}.`] : []),
      ].join('\n\n') }],
      verifier: (j) => verifierAvis(j, cartes.map((c) => courts.get(c.id)!)),
    }, quoi);
    return { avis: r.resultat.map((a) => ({ ...a, id: longs.get(a.id)!, doublonDe: a.doublonDe ? longs.get(a.doublonDe) ?? null : null })), niveau: r.niveau };
  }
  private async terminer(id: string, sansRelecture = false): Promise<void> {
    // Cartes restées sans relecture (leurs pages ont disparu de la fiche entre-temps) : montrées comme douteuses, jamais cachées. À ma
    // demande (« Voir les cartes sans relecture ») : « à vérifier : pas relue ».
    const g = this.lire(id)!;
    const t = g.travail!;
    const duChapitre = this.cartesDuChapitre(g);
    const pasRelues = duChapitre.filter((c) => c.etat === 'en-relecture');
    const nouvelles = [...(sansRelecture ? pasRelues.map(montrerPasRelue) : appliquerAvis(pasRelues, [], [], 1)), ...duChapitre.filter((c) => c.etat === 'prete').map((c) => ({ ...c, etat: 'active' as const }))];
    const cachee = this.resteCachee(t);
    const ops: Op[] = nouvelles.map((c) => ({ store: 'flashcards', put: ligne(c.etat !== 'active' ? c : cachee(c) ? { ...c, etat: 'preparee' } : activer(c)) }));
    // « Refaire » : les nouvelles cartes deviennent visibles et les anciennes partent dans la corbeille, dans le même bloc. Une ancienne
    // carte reste si sa partie n'a reçu aucune nouvelle carte, ou si elle est la seule à couvrir une notion à étoiles.
    const manque = new Set(g.manquantes.map((x) => x.cle));
    if (t.anciennes) {
      // Notion portée seulement par une nouvelle carte écartée (fiche disparue en route) : plus couverte non plus.
      const couvertes = new Set([...nouvelles, ...duChapitre].flatMap((c) => c.notions));
      for (const c of this.d.cartes()) if (c.etat === 'archivee' && c.matiere === g.matiere && c.chapitre === g.chapitre && c.creee >= t.debut) c.notions.filter((n) => !couvertes.has(n)).forEach((n) => manque.add(n));
    }
    const refaites = new Set(nouvelles.map((c) => c.partie));
    const parties: Carte[] = [];
    for (const c of this.d.cartes().filter(this.aRemplacer(g))) {
      if (!refaites.has(c.partie) || c.notions.some((n) => manque.has(n))) c.notions.forEach((n) => manque.delete(n));
      else { ops.push({ vers: 'corbeille', magasin: 'flashcards', id: c.id, date: this.d.horloge() }); parties.push(c); }
    }
    // Presque la même question et la même réponse : la nouvelle carte reprend le niveau de l'ancienne, copié dans le même bloc. L'ancienne garde
    // le sien dans la corbeille : restaurée, elle le retrouve.
    const remplacees = parties.length;
    const revisees = parties.filter((c) => this.d.revisee?.(c.id));
    const suites = associer(revisees, nouvelles);
    for (const [nouvelle, ancienne] of suites) ops.push({ store: 'niveaux-cartes', copier: ancienne, sous: nouvelle });
    // Partie déjà commencée : elle le reste, même si toutes ses cartes repartent de zéro. Une ligne sans aucune réponse le retient sur chacune.
    const commencees = new Set(parties.map((c) => c.partie).filter((p) => this.d.commencee?.(g.matiere, g.chapitre, p)));
    for (const c of nouvelles) if (commencees.has(c.partie) && !suites.has(c.id)) ops.push({ store: 'niveaux-cartes', put: { id: c.id, h: [] } });
    await this.maj(id, () => null, ops, (x) => ({
      ...x, manquantes: x.manquantes.filter((y) => manque.has(y.cle)),
      bilans: [...x.bilans, { date: this.d.horloge(), pages: t.pages, cartes: t.cartes, appels: t.appels, ...(t.modeles ? { modeles: t.modeles } : {}), parties: t.parties, ...(t.anciennes ? { remplacees, ...(revisees.length ? { progression: [suites.size, revisees.length] as [number, number] } : {}) } : {}) }],
    }));
  }

  // Temps restant estimé, d'après la durée des derniers appels (40 s au départ).
  resteMs(g: Generation): number {
    const t = g.travail;
    if (!t) return 0;
    const moyenne = this.durees.length ? this.durees.reduce((a, b) => a + b, 0) / this.durees.length : 40_000;
    const f = (x: Lot): FichierSuivi | undefined => this.d.fichiers().find((y) => y.id === x.fichier);
    const methode = this.d.profil(g.matiere, g.chapitre) === 'methode';
    const lectures = t.lots.reduce((s, l) => s + l.pages.filter((n) => { const y = f(l); return y && !g.lectures[cleLecture(y, n)] && (methode || y.pages?.[n - 1]?.type === 'scannee'); }).length, 0);
    const ecritures = t.lots.length - (t.lots.length && t.etape !== 'cartes' ? 1 : 0);
    const aRelire = this.d.cartes().filter((c) => c.matiere === g.matiere && c.chapitre === g.chapitre && c.etat === 'en-relecture').length;
    const relectures = this.d.relecture() ? Math.max(nbRelectures(aRelire), Math.ceil(aRelire / (t.parRelecture ?? Infinity))) : 0;
    const appels = Math.max(1, ecritures + relectures) + lectures * 0.25;
    return appels * moyenne;
  }
}
const clePage = (x: Pick<PageFaite, 'fichier' | 'md5' | 'page'>): string => `${x.fichier}|${x.md5}|${x.page}`;
export const texteDesPages = (l: number[]): string => {
  const s = [...l].sort((a, b) => a - b);
  const suite = s.every((n, i) => i === 0 || n === s[i - 1]! + 1);
  return s.length === 1 ? `page ${s[0]}` : suite ? `pages ${s[0]} à ${s.at(-1)}` : `${s.length} pages`;
};
