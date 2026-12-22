// Génération des flashcards d'un chapitre (section 9.1). Chaque étape (lecture d'une page, génération, notions manquantes, relecture)
// est enregistrée avec ses cartes en UN bloc : une génération interrompue reprend où elle en était, sans refaire un seul appel.
// Les cartes ne deviennent visibles qu'après la relecture. Toutes les dépendances sont passées : testé sans navigateur.
import type { Chapitre, FichierSuivi } from '../domain/chapitres';
import {
  CONSIGNE_CIBLEE, CONSIGNE_FORMULES, CONSIGNE_PAGE_SCANNEE, CONSIGNE_RELECTURE, consigneCartes, SCHEMA_FORMULES, SCHEMA_PAGE_SCANNEE, SCHEMA_RELECTURE, schemaCartes,
} from '../domain/consignes';
import {
  appliquerAvis, cleLecture, controler, couperLot, estPassagere, generationVide, lotsAFaire, notionsSansCarte, pageDeLaSource, paquetsDe, seRessemblent, verifierAvis, verifierCartes, verifierLecture,
  type Appels, type Avis, type Carte, type Formule, type Generation, type LecturePage, type Lot, type Profil, type Travail,
  sansModele,
} from '../domain/flashcards';
import { prochaineRemiseAZero, type Niveau } from '../domain/gemini';
import { matiere, type IdMatiere } from '../domain/matieres';
import { lireLegende, pageDepuisLecture, preparerPages, type Legende, type NotionEtoilee, type PageElements, type PagePreparee } from '../domain/texteFiche';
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
  relecture: () => boolean; // fonction facultative (section 13.1)
  peutTravailler: () => boolean;
  modelesChoisis: () => boolean;
  oublierPauses?: () => Promise<void>; // « Réessayer » : les modèles mis de côté après une panne sont essayés de nouveau
  horloge: () => number;
  nouvelId: () => string;
  journal: (contexte: string, e: unknown) => void;
  notifier: () => void;
}
const ESSAIS_CIBLES = 2;
// Reprises automatiques après des arrêts de suite sans avancer : tout de suite, puis de plus en plus tard, puis plus rien avant la
// remise à zéro du quota (chaque reprise coûte des appels). « Réessayer » reste toujours possible.
const REPRISES_MIN = [0, 5, 30];
const RETOURS_MIN = [0, 0, 5, 30]; // app quittée pendant une demande : dès le retour, sauf si ça se répète (chaque demande coupée coûte un appel)
const NOMS_ETAPES = { cartes: 'cartes', ciblee: 'notions oubliées', relecture: 'relecture' } as const;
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
  constructor(private d: DepsGeneration) {}

  private lire(id: string): Generation | undefined {
    return this.d.generations().find((g) => g.id === id);
  }
  lots(c: Chapitre, partie: number | null = null): Lot[] {
    return lotsAFaire(c, this.d.fichiers(), this.lire(c.cle) ?? null, partie);
  }

  // Lance la génération (bouton) : tout ce qui reste à faire dans le chapitre, ou dans une de ses parties.
  async demander(m: IdMatiere, n: number, partie: number | null = null): Promise<void> {
    const c = this.d.chapitre(m, n);
    if (!c) return;
    const g = this.lire(c.cle) ?? generationVide(m, n);
    const deja = g.travail?.lots ?? [];
    const pris = new Set(deja.flatMap((l) => l.pages.map((p) => `${l.fichier}:${p}`)));
    const lots = this.lots(c, partie).map((l) => ({ ...l, pages: l.pages.filter((p) => !pris.has(`${l.fichier}:${p}`)) })).filter((l) => l.pages.length);
    if (!lots.length && !g.travail) return;
    const t: Travail = g.travail
      ? { ...g.travail, lots: [...deja, ...lots], total: g.travail.total + lots.length, erreur: null }
      : { lots, total: lots.length, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: this.d.horloge(), erreur: null };
    await this.d.ecrire([{ store: 'generations', put: ligne({ ...g, travail: t }) }]);
    void this.reprendre();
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
      (x) => ({ ...x, faites: x.faites.map((y) => ({ ...y, ancienne: undefined })), manquantes: g.travail!.manquantesAvant ?? [] }));
  }
  async refaire(m: IdMatiere, n: number): Promise<void> {
    const c = this.d.chapitre(m, n);
    const g = c && (this.lire(c.cle) ?? generationVide(m, n));
    if (!g || g.travail) return;
    const lots = this.lotsRefaire(c);
    if (!lots.length) return;
    const parties = new Set(lots.map((l) => l.partie));
    const anciennes = this.cartesDuChapitre(g).filter((x) => x.modifiee === null && parties.has(x.partie)).map((x) => x.id);
    await this.d.ecrire([{ store: 'generations', put: ligne({
      ...g, faites: g.faites.map((x) => (parties.has(x.partie) ? { ...x, ancienne: true } : x)), manquantes: g.manquantes.filter((x) => !parties.has(x.lot.partie)),
      travail: { lots, total: lots.length, etape: 'cartes', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: this.d.horloge(), anciennes, manquantesAvant: g.manquantes, erreur: null },
    }) }]);
    void this.reprendre();
  }
  // Notions étoilées restées sans carte : une nouvelle génération ciblée, à ma demande.
  async demanderManquantes(id: string): Promise<void> {
    const g = this.lire(id);
    if (!g || !g.manquantes.length || g.travail) return;
    // Fiche remplacée depuis : la page de chaque notion est retrouvée dans la nouvelle version par son contenu.
    const manquantes = g.manquantes.flatMap((x) => {
      const f = this.d.fichiers().find((y) => y.id === x.lot.fichier);
      if (f && f.md5 === x.lot.md5) return [x];
      const page = pageDeLaSource({ fichier: x.lot.fichier, md5: x.lot.md5, page: x.page, edition: '', extrait: '' }, f, g);
      return page === null ? [] : [{ ...x, page, lot: { ...x.lot, md5: f!.md5, pages: [page] } }];
    });
    if (manquantes.length < g.manquantes.length) throw new Error('La fiche a changé et cette page n\'y est plus : génère d\'abord les nouvelles pages du chapitre.');
    const lots = new Map(manquantes.map((x) => [`${x.lot.fichier}:${x.lot.pages.join()}`, x.lot]));
    await this.d.ecrire([{ store: 'generations', put: ligne({ ...g, manquantes, travail: { lots: [...lots.values()], total: lots.size, etape: 'ciblee', essais: 0, appels: { 1: 0, 2: 0, 3: 0 }, cartes: 0, pages: 0, parties: [], debut: this.d.horloge(), erreur: null } }) }]);
    void this.reprendre();
  }

  // Traite tout ce qui attend, un chapitre à la fois. `forcer` : reprendre aussi un travail arrêté par une erreur (bouton « Réessayer »).
  async reprendre(forcer = false): Promise<void> {
    if (this.actif || !this.d.peutTravailler()) return;
    this.actif = true;
    try {
      if (forcer) await this.d.oublierPauses?.();
      const passes = new Set<string>();
      for (;;) {
        const pret = (g: Generation): boolean => {
          const e = g.travail?.erreur;
          return !!g.travail && !passes.has(g.id) && (!e || forcer || (estPassagere(e.code) && (e.reprise ?? 0) <= this.d.horloge()) || (sansModele(e) && this.d.modelesChoisis()) || (e.code === 'attente' && (e.reprise ?? 0) <= this.d.horloge()));
        };
        const g = this.d.generations().filter(pret).sort((a, b) => a.travail!.debut - b.travail!.debut)[0];
        if (!g) break;
        passes.add(g.id);
        this.enCours = g.id;
        this.relais = '';
        this.surcharge = false;
        this.d.notifier();
        try {
          await this.traiter(g.id);
          passes.delete(g.id); // fini : d'autres parties ont pu être demandées entre-temps
        } catch (e) {
          await this.noterErreur(g.id, e);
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
  private async noterErreur(id: string, e: unknown): Promise<void> {
    const g = this.lire(id);
    if (!g?.travail) return;
    const code = e instanceof ErreurGemini ? e.code : (e as { code?: string } | null)?.code ?? 'interne';
    const passagere = estPassagere(code);
    let reprise = e instanceof ErreurGemini ? e.reprise : null;
    let { echecs = 0, coupures = 0 } = g.travail;
    let suite = '';
    if (code === 'interrompue') {
      if (this.envoyes) coupures++; // sinon rien n'est parti
      reprise = this.d.horloge() + RETOURS_MIN[Math.min(Math.max(coupures - 1, 0), RETOURS_MIN.length - 1)]! * 60_000;
    } else if (e instanceof ErreurGemini && passagere && code !== 'hors-ligne') {
      const maintenant = this.d.horloge();
      if (reprise !== null && !this.envoyes) echecs = Math.max(0, echecs - 1); // modèles déjà en pause : rien n'a été envoyé
      const min = REPRISES_MIN[echecs];
      echecs++;
      if (min === undefined) suite = ' Plusieurs essais de suite ont échoué : pour ne pas vider ton quota, le site attend la remise à zéro.';
      reprise = min === undefined ? prochaineRemiseAZero(maintenant) : reprise ?? maintenant + min * 60_000;
    }
    if (!passagere && code !== 'attente' && code !== 'sans-modele') this.d.journal('génération des flashcards', e);
    const message = (e instanceof ErreurGemini ? MESSAGES[code] : undefined) ?? (code !== 'interne' && e instanceof Error ? e.message : 'La génération s\'est arrêtée sur une erreur. Ce qui est déjà fait est gardé : touche « Réessayer ».');
    const travail: Travail = { ...g.travail, echecs, coupures, erreur: { code, message: message + suite, reprise } };
    await this.d.ecrire([{ store: 'generations', put: ligne({ ...g, travail }) }]).catch((x) => this.d.journal('génération des flashcards', x));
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
      if (!g || !t) return;
      if (t.erreur) { await this.maj(id, (x) => ({ ...x, erreur: null })); continue; }
      const lot = t.lots[0];
      if (!lot) return this.terminer(id);
      // La fiche a été remplacée sur le Drive depuis la demande : les pages à traiter sont recalculées sur la nouvelle version.
      // Les cartes déjà écrites, pas encore relues, le seront avec les suivantes.
      if (this.d.fichiers().find((x) => x.id === lot.fichier)?.md5 !== lot.md5) {
        const c = this.d.chapitre(g.matiere, g.chapitre);
        const parties = new Set(t.lots.map((l) => l.partie));
        const lots = c ? this.lots(c).filter((l) => parties.has(l.partie) && (!t.anciennes || this.lisible(c, l.partie))) : [];
        // « Refaire » : la fiche d'une partie a disparu entre-temps. Ses anciennes cartes restent, ses nouvelles (incomplètes) sont écartées.
        const perdues = new Set(t.anciennes ? [...parties].filter((n) => !this.lisible(c, n)) : []);
        await this.maj(id, (x) => ({ ...x, lots, etape: 'cartes', essais: 0 }),
          this.cartesDuChapitre(g).filter((x) => perdues.has(x.partie) && x.etat !== 'active').map((x) => ({ store: 'flashcards', put: ligne({ ...x, etat: 'archivee', raison: 'fiche disparue' }) })),
          (x) => ({ ...x, faites: x.faites.map((y) => (perdues.has(y.partie) ? { ...y, ancienne: undefined } : y)) }));
        continue;
      }
      const p = await this.preparer(id, lot);
      try {
        if (t.etape === 'cartes') await this.etapeCartes(id, p);
        else if (t.etape === 'ciblee') await this.etapeCiblee(id, p);
        else await this.etapeRelecture(id, p);
      } catch (e) {
        // Réponse coupée : la demande est redécoupée, jamais refaite à l'identique (section 2.4).
        // Trop long à répondre : redécoupée aussi, mais pour la reprise seulement.
        const deux = e instanceof ErreurGemini && (e.code === 'tronquee' || e.code === 'delai') && t.etape === 'cartes' ? couperLot(lot) : null;
        if (deux) await this.maj(id, (x) => ({ ...x, lots: [...deux, ...x.lots.slice(1)], total: x.total + 1 }));
        if (!deux || (e as ErreurGemini).code === 'delai') throw e;
      }
    }
  }
  // Modifie le travail en cours, à partir de son état le plus récent (jamais une copie ancienne).
  private async maj(id: string, f: (t: Travail) => Travail | null, plus: Op[] = [], g2: (g: Generation) => Generation = (g) => g): Promise<void> {
    const g = this.lire(id)!;
    await this.d.ecrire([...plus, { store: 'generations', put: ligne(g2({ ...g, travail: f(g.travail!) })) }]);
  }
  private async appeler<T>(id: string, dem: Omit<Demande<T>, 'priorite' | 'surAppel' | 'surEtat' | 'contexte' | 'sansLeger'>): Promise<Reponse<T>> {
    const appels: Appels = { 1: 0, 2: 0, 3: 0 };
    this.envoyes = 0;
    const debut = this.d.horloge();
    const { travail } = this.lire(id)!;
    const lot = travail!.lots[0]!;
    const detail = this.detail;
    const contexte = `chapitre ${id}, morceau ${travail!.total - travail!.lots.length + 1} sur ${travail!.total} (${lot.pages.length} page${lot.pages.length > 1 ? 's' : ''}), ${dem.tache === 'lecture-page' ? 'lecture d\'une page' : NOMS_ETAPES[travail!.etape]}`;
    const surEtat = (texte: string, modele: boolean, surcharge: boolean): void => {
      if (modele) this.relais = texte;
      this.surcharge = surcharge;
      this.dire(modele ? detail : texte || detail);
    };
    try {
      const r = await this.d.generer({ ...dem, priorite: 2, contexte, surEtat, sansLeger: dem.tache === 'flashcards', surAppel: (n: Niveau) => { appels[n]++; this.envoyes++; } });
      if (travail!.echecs || travail!.coupures) await this.maj(id, (t) => ({ ...t, echecs: 0, coupures: 0 }));
      return r;
    } finally {
      this.durees = [...this.durees, this.d.horloge() - debut].slice(-6);
      if (appels[1] + appels[2] + appels[3]) await this.maj(id, (t) => ({ ...t, appels: { 1: t.appels[1] + appels[1], 2: t.appels[2] + appels[2], 3: t.appels[3] + appels[3] } }));
    }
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
    const aRemplacer = this.aRemplacer(g);
    return this.d.cartes().filter((c) => c.matiere === g.matiere && c.chapitre === g.chapitre && c.etat !== 'archivee' && !aRemplacer(c));
  }
  private texteDuCours(p: Prepare): string {
    const f = p.formules.map((x) => `- ${x.nom || 'formule'} : $${x.latex}$${x.etoiles ? ` ${'✪'.repeat(x.etoiles)}` : ''}${x.formulaire ? ' [FORMULAIRE]' : ''}`);
    return [...p.pages.map((x) => `=== PAGE ${x.page} ===\n${x.lignes.join('\n')}`), ...(f.length ? [`=== FORMULES LUES ===\n${f.join('\n')}`] : [])].join('\n\n');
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
      tache: 'flashcards', approfondie: true, consigne: consigneCartes(profil), schema: schemaCartes(paquets),
      parties: [{ text: [
        `Matière : ${matiere(g.matiere)!.nom}. Chapitre ${g.chapitre} : ${c?.titre ?? ''}.`,
        this.texteDuCours(p),
        `=== CARTES DÉJÀ CRÉÉES ===\n${existantes.length ? existantes.map((x, i) => `c${i + 1} : ${x.recto}`).join('\n') : 'aucune'}`,
        ...(cible ? [CONSIGNE_CIBLEE + cible.map((n) => `N${n} (« ${p.notions.get(n)!.texte} », page ${p.notions.get(n)!.page})`).join(' ; ')] : []),
      ].join('\n\n') }],
      verifier: (j) => verifierCartes(j, p.lot.pages, paquets, notions, new Set(court.keys())),
    });
    const recues = { ...r.resultat, dejaCouvertes: r.resultat.dejaCouvertes.map((x) => ({ ...x, carte: court.get(x.carte)! })) };
    if (cible) recues.cartes = recues.cartes.filter((x) => x.notions.length); // « rien d'autre » que les notions demandées
    const k = controler(recues, this.cartesDuChapitre(g), { // l'état le plus récent : une carte modifiée ou supprimée pendant l'appel n'est jamais écrasée
      matiere: g.matiere, chapitre: g.chapitre, lot: p.lot, md5: p.f.md5, pages: p.pages, formules: p.formules, notions: p.notions, modele: r.modele, niveau: r.niveau, maintenant: this.d.horloge(), nouvelId: this.d.nouvelId });
    return { cartes: [...k.nouvelles, ...k.modifiees].map((x) => ({ store: 'flashcards', put: ligne(x) })), nb: k.nouvelles.length };
  }
  private sansCarte(id: string, p: Prepare): number[] {
    const manque = new Set(notionsSansCarte([...p.notions.values()], this.cartesDuChapitre(this.lire(id)!)));
    return [...p.notions].filter(([, n]) => manque.has(n)).map(([k]) => k);
  }
  private async etapeCartes(id: string, p: Prepare): Promise<void> {
    if (!p.pages.some((x) => x.lignes.length)) return this.maj(id, (t) => ({ ...t, etape: 'relecture' })); // schémas seuls : rien à demander
    this.dire(`Écriture des cartes (${texteDesPages(p.lot.pages)})…`);
    const r = await this.demanderCartes(id, p, null);
    await this.maj(id, (t) => ({ ...t, etape: 'ciblee', essais: 0, cartes: t.cartes + r.nb }), r.cartes);
  }
  // Une notion étoilée sans carte relance une génération ciblée sur elle seulement (deux fois au plus, puis elle est signalée).
  private async etapeCiblee(id: string, p: Prepare): Promise<void> {
    const cible = this.sansCarte(id, p);
    const essais = this.lire(id)!.travail!.essais;
    if (!cible.length || essais >= ESSAIS_CIBLES) return this.maj(id, (t) => ({ ...t, etape: 'relecture' }));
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
  private async etapeRelecture(id: string, p: Prepare): Promise<void> {
    const g = this.lire(id)!;
    const toutes = this.cartesDuChapitre(g);
    const attente = toutes.filter((c) => c.etat === 'en-relecture');
    const aRelire = attente.slice(0, this.lire(id)!.travail!.parRelecture ?? attente.length);
    const estAutre = (c: Carte): boolean => !aRelire.some((x) => x.id === c.id);
    let resultat: Carte[];
    if (!aRelire.length) resultat = [];
    else if (!this.d.relecture()) resultat = aRelire.map((c) => ({ ...c, etat: 'active' as const }));
    else {
      this.dire(`Relecture de ${aRelire.length} carte${aRelire.length > 1 ? 's' : ''}…`);
      let r: { avis: Avis[]; niveau: Niveau };
      try {
        r = await this.relire(id, p, aRelire, toutes.filter(estAutre));
      } catch (e) {
        if (e instanceof ErreurGemini && e.code === 'delai' && aRelire.length > 1) await this.maj(id, (t) => ({ ...t, parRelecture: Math.ceil(aRelire.length / 2) })); // moins de cartes à la reprise
        if (!(e instanceof ErreurGemini) || (e.code !== 'invalide' && e.code !== 'tronquee')) throw e;
        // Réponse coupée : relecture par moitiés, chacune enregistrée aussitôt (une interruption ne refait pas la première).
        if (e.code === 'tronquee' && aRelire.length > 1) return this.maj(id, (t) => ({ ...t, parRelecture: Math.ceil(aRelire.length / 2) }));
        r = { avis: [], niveau: 1 }; // relecture inutilisable : les cartes sont montrées comme douteuses, jamais perdues ni bloquées
      }
      resultat = appliquerAvis(aRelire, this.cartesDuChapitre(g).filter(estAutre), r.avis, r.niveau);
    }
    if (g.travail!.anciennes) resultat = resultat.map((c) => (c.etat === 'active' && !estAutre(c) ? { ...c, etat: 'prete' } : c)); // visibles seulement à la fin
    const retirees = resultat.filter((c) => c.etat === 'archivee').length;
    if (aRelire.length < attente.length) return this.maj(id, (t) => ({ ...t, cartes: t.cartes - retirees }), resultat.map((c) => ({ store: 'flashcards', put: ligne(c) })));
    // Le lot est fini : cartes visibles, pages notées comme traitées, notions encore sans carte signalées, tout dans le même bloc.
    const parId = new Map(resultat.map((c) => [c.id, c]));
    const manque = notionsSansCarte([...p.notions.values()], this.cartesDuChapitre(g).map((c) => parId.get(c.id) ?? c));
    const faites = p.lot.pages.map((n) => ({ partie: p.lot.partie, fichier: p.f.id, md5: p.f.md5, page: n, sig: p.f.pages?.[n - 1]?.sig ?? null }));
    const dejaFaite = (l: Lot | undefined, n: number): boolean => !!l && g.faites.some((x) => !x.ancienne && x.fichier === l.fichier && x.md5 === l.md5 && x.page === n);
    await this.maj(id, (t) => ({ ...t, lots: t.lots.slice(1), etape: t.lots[1]?.pages.every((n) => dejaFaite(t.lots[1], n)) ? 'ciblee' : 'cartes', essais: 0, parRelecture: undefined, cartes: t.cartes - retirees, pages: t.pages + p.lot.pages.filter((n) => !dejaFaite(p.lot, n)).length, parties: [...new Set([...t.parties, p.lot.partie])] }),
      resultat.map((c) => ({ store: 'flashcards', put: ligne(c) })),
      (x) => ({
        ...x, faites: [...x.faites.filter((y) => !faites.some((z) => z.fichier === y.fichier && z.md5 === y.md5 && z.page === y.page)), ...faites],
        manquantes: [...x.manquantes.filter((y) => !(y.lot.fichier === p.f.id && y.lot.md5 === p.f.md5 && p.lot.pages.includes(y.page))), ...manque.map((n) => ({ ...n, lot: p.lot }))],
      }));
  }
  private async relire(id: string, p: Prepare, cartes: Carte[], autres: Carte[]): Promise<{ avis: Avis[]; niveau: Niveau }> {
    const courts = new Map([...cartes, ...autres].map((c, i) => [c.id, `c${i + 1}`]));
    const longs = new Map([...courts].map(([a, b]) => [b, a]));
    const paires = cartes.flatMap((a, i) => [...cartes.slice(i + 1), ...autres].filter((b) => seRessemblent(a, b)).map((b) => `${courts.get(a.id)} et ${courts.get(b.id)}`));
    const r = await this.appeler(id, {
      tache: 'flashcards', approfondie: true, consigne: CONSIGNE_RELECTURE, schema: SCHEMA_RELECTURE,
      parties: [{ text: [
        this.texteDuCours(p),
        `=== CARTES À RELIRE ===\n${JSON.stringify(cartes.map((c) => ({ id: courts.get(c.id), recto: c.recto, verso: c.verso, page: c.source.page, etoiles: c.etoiles, detail: c.detail })))}`,
        `=== CARTES DÉJÀ CRÉÉES ===\n${autres.length ? autres.map((c) => `${courts.get(c.id)} : ${c.recto}`).join('\n') : 'aucune'}`,
        ...(paires.length ? [`Paires qui se ressemblent, à comparer : ${paires.join(' ; ')}.`] : []),
      ].join('\n\n') }],
      verifier: (j) => verifierAvis(j, cartes.map((c) => courts.get(c.id)!)),
    });
    return { avis: r.resultat.map((a) => ({ ...a, id: longs.get(a.id)!, doublonDe: a.doublonDe ? longs.get(a.doublonDe) ?? null : null })), niveau: r.niveau };
  }
  private async terminer(id: string): Promise<void> {
    // Cartes restées sans relecture (leurs pages ont disparu de la fiche entre-temps) : montrées comme douteuses, jamais cachées.
    const g = this.lire(id)!;
    const t = g.travail!;
    const duChapitre = this.cartesDuChapitre(g);
    const nouvelles = [...appliquerAvis(duChapitre.filter((c) => c.etat === 'en-relecture'), [], [], 1), ...duChapitre.filter((c) => c.etat === 'prete').map((c) => ({ ...c, etat: 'active' as const }))];
    const ops: Op[] = nouvelles.map((c) => ({ store: 'flashcards', put: ligne(c) }));
    // « Refaire » : les nouvelles cartes deviennent visibles et les anciennes partent dans la corbeille, dans le même bloc. Une ancienne
    // carte reste si sa partie n'a reçu aucune nouvelle carte, ou si elle est la seule à couvrir une notion à étoiles.
    const manque = new Set(g.manquantes.map((x) => x.cle));
    if (t.anciennes) {
      // Notion portée seulement par une nouvelle carte écartée (fiche disparue en route) : plus couverte non plus.
      const couvertes = new Set([...nouvelles, ...duChapitre].flatMap((c) => c.notions));
      for (const c of this.d.cartes()) if (c.etat === 'archivee' && c.matiere === g.matiere && c.chapitre === g.chapitre && c.creee >= t.debut) c.notions.filter((n) => !couvertes.has(n)).forEach((n) => manque.add(n));
    }
    const refaites = new Set(nouvelles.map((c) => c.partie));
    let remplacees = 0;
    for (const c of this.d.cartes().filter(this.aRemplacer(g))) {
      if (!refaites.has(c.partie) || c.notions.some((n) => manque.has(n))) c.notions.forEach((n) => manque.delete(n));
      else { ops.push({ vers: 'corbeille', magasin: 'flashcards', id: c.id, date: this.d.horloge() }); remplacees++; }
    }
    await this.maj(id, () => null, ops, (x) => ({
      ...x, manquantes: x.manquantes.filter((y) => manque.has(y.cle)),
      bilans: [...x.bilans, { date: this.d.horloge(), pages: t.pages, cartes: t.cartes, appels: t.appels, parties: t.parties, ...(t.anciennes ? { remplacees } : {}) }],
    }));
  }

  // Temps restant estimé, d'après la durée des derniers appels (40 s au départ).
  resteMs(g: Generation): number {
    const t = g.travail;
    if (!t) return 0;
    const moyenne = this.durees.length ? this.durees.reduce((a, b) => a + b, 0) / this.durees.length : 40_000;
    const parLot = this.d.relecture() ? 2 : 1;
    const f = (x: Lot): FichierSuivi | undefined => this.d.fichiers().find((y) => y.id === x.fichier);
    const methode = this.d.profil(g.matiere, g.chapitre) === 'methode';
    const lectures = t.lots.reduce((s, l) => s + l.pages.filter((n) => { const y = f(l); return y && !g.lectures[cleLecture(y, n)] && (methode || y.pages?.[n - 1]?.type === 'scannee'); }).length, 0);
    const appels = Math.max(1, t.lots.length * parLot - (t.etape === 'cartes' ? 0 : 1)) + lectures * 0.25;
    return appels * moyenne;
  }
}
export const texteDesPages = (l: number[]): string => {
  const s = [...l].sort((a, b) => a - b);
  const suite = s.every((n, i) => i === 0 || n === s[i - 1]! + 1);
  return s.length === 1 ? `page ${s[0]}` : suite ? `pages ${s[0]} à ${s.at(-1)}` : `${s.length} pages`;
};
