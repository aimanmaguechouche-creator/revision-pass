// Base du navigateur (IndexedDB), sections 2.3 et 2.3 bis : écriture en un seul bloc, perte de connexion récupérée,
// base d'un format plus récent respectée, un seul onglet qui écrit. Aucune attente étrangère à la base à l'intérieur
// d'une transaction : tout est préparé AVANT de l'ouvrir (Safari la refermerait).
import { definition, magasinsRecreables, magasinsSauvegardes, NOMS_MAGASINS } from '../domain/classement';
import { compterCorbeilleSuivi, FORMAT_ACTUEL, type CompteSuivi, type Tables } from '../domain/sauvegarde';
import { suiviParDefaut, type SuiviSoirs } from '../domain/soir';

export const VERSION_BASE = 4; // numéro de la base IndexedDB (schéma des magasins : on n'y ajoute que des magasins)
export type CodeBase = 'lecture-seule' | 'base-trop-recente' | 'format-trop-recent' | 'place' | 'ouverture' | 'modifie' | 'interrompue';
export class ErreurBase extends Error {
  constructor(public code: CodeBase, message: string) {
    super(message);
  }
}

export interface RestaurationEnCours {
  id: string;
  rev: number;
  restants: ('contenu' | 'traits' | 'progression')[]; // dans l'ordre d'envoi
}
export interface IdsDrive {
  dossier?: string;
  copies?: string;
  images?: string;
  contenu?: string;
  traits?: string;
  progression?: string;
  archive?: string; // dossier « Archive des cours » (version stable)
}
export interface Meta {
  revisionLocale: number; // augmente à chaque modification locale
  revisionEnvoyee: number; // dernière révision de la sauvegarde Drive lue ou écrite par ce contexte
  versionContenu: number;
  versionTraits: number;
  contenuEnvoye: number; // version du contenu présente sur Drive
  traitsEnvoyes: number;
  formatDonnees: number;
  ctx: string;
  derniereVersionVue: string | null;
  premiereConfirmee: boolean;
  restaurationEnCours: RestaurationEnCours | null;
  comptesDernierDrive: number | null;
  suiviDernierDrive: CompteSuivi | null; // lignes et J de la dernière sauvegarde : garde-fou propre au tableau de suivi
  idsDrive: IdsDrive;
  derniereSauvegarde: number | null;
  dernierEnvoiTraits: number;
  alertesVues: string[];
  imagesEnvoyees: string[];
  misDeCote: string[];
  dernierOp: string | null;
  copieVersionEnAttente: { libelle: string } | null;
  soirs: SuiviSoirs; // tâches du soir (section 6.4) : propre à l'appareil
  derniereVerification: number | null; // dernière vérification complète du Drive suivi
  serieVue: { signature: string; depuis: number } | null; // envoi incomplet d'un autre appareil, vu sans aucun changement depuis cette heure
}
const nouveauCtx = (): string => crypto.randomUUID().slice(0, 8);
export const metaParDefaut = (): Meta => ({
  revisionLocale: 0, revisionEnvoyee: 0, versionContenu: 0, versionTraits: 0, contenuEnvoye: 0, traitsEnvoyes: 0, formatDonnees: FORMAT_ACTUEL,
  ctx: nouveauCtx(), derniereVersionVue: null, premiereConfirmee: false, restaurationEnCours: null, comptesDernierDrive: null, suiviDernierDrive: null, idsDrive: {},
  derniereSauvegarde: null, dernierEnvoiTraits: 0, alertesVues: [], imagesEnvoyees: [], misDeCote: [], dernierOp: null, copieVersionEnAttente: null,
  soirs: suiviParDefaut(), derniereVerification: null, serieVue: null,
});

export type Op =
  | { store: string; put: Record<string, unknown> }
  | { store: string; supprimer: unknown }
  | { store: string; vider: true }
  | { store: string; copier: unknown; sous: unknown } // copie d'une ligne sous un autre identifiant, lue DANS la transaction ; rien si elle n'existe pas
  | { store: string; id: unknown; attendu: Record<string, unknown> | null } // vérification, avant toute écriture : la ligne est encore celle-ci, sinon rien n'est écrit
  | { vers: 'corbeille'; magasin: string; id: unknown; date: number }; // déplacement, fait DANS la transaction
export type EvenementBase = 'versionchange' | 'bloquee' | 'fermee';

const requete = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error ?? new Error('Erreur de la base du navigateur.')); });
const perdue = (e: unknown): boolean => {
  const x = e as { name?: string; message?: string } | null;
  return x?.name === 'InvalidStateError' || /connection to indexed database server lost|database connection is closing|connection is closing/i.test(x?.message ?? '');
};
// Annulée par le navigateur, sans raison donnée (iPadOS) : ni par le site, ni parce que la place manque.
class Annulee extends Error {}
const passagere = (e: DOMException): boolean => e.name === 'AbortError' || e.name === 'UnknownError' || perdue(e);
const ESSAIS_MS = [0, 100, 500];
const attendre = (ms: number): Promise<void> => new Promise((ok) => { setTimeout(ok, ms); });
const pleine = (e: unknown): boolean => (e as { name?: string } | null)?.name === 'QuotaExceededError';
const touche = (ops: Op[], fichier: string): boolean => ops.some((o) => 'store' in o && !('attendu' in o) && (definition(o.store) as { fichier?: string } | undefined)?.fichier === fichier);

export class BaseLocale {
  private db: IDBDatabase | null = null;
  private ouverture: Promise<void> | null = null;
  private ecouteurs = new Set<(e: EvenementBase) => void>();
  lectureSeule: string | null = null; // raison, ou null
  constructor(private nom: string, private idb: IDBFactory = indexedDB) {}

  surEvenement(f: (e: EvenementBase) => void): () => void {
    this.ecouteurs.add(f);
    return () => this.ecouteurs.delete(f);
  }
  private emettre(e: EvenementBase): void {
    this.ecouteurs.forEach((f) => f(e));
  }

  ouvrir(): Promise<void> {
    if (this.db) return Promise.resolve();
    this.ouverture ??= new Promise<void>((ok, ko) => {
      const r = this.idb.open(this.nom, VERSION_BASE);
      r.onupgradeneeded = () => {
        const db = r.result;
        for (const n of NOMS_MAGASINS) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id' });
        // Une version plus ancienne a pu lire une sauvegarde plus récente et garder ses lignes dans « inconnus » : le magasin existe
        // maintenant, elles y reviennent (sinon ces vieilles lignes remplaceraient les vraies à l'envoi suivant).
        const inconnus = r.transaction!.objectStore('inconnus');
        const lus = inconnus.getAll() as IDBRequest<{ id: string; fichier?: string; nom?: string; lignes?: unknown[] }[]>;
        lus.onsuccess = () => {
          for (const l of lus.result) {
            const d = l.nom ? definition(l.nom) : undefined;
            if (!d || d.classe !== 'sauvegarde' || d.fichier !== l.fichier || !Array.isArray(l.lignes)) continue;
            for (const x of l.lignes) r.transaction!.objectStore(l.nom!).put(x);
            inconnus.delete(l.id);
          }
        };
      };
      r.onblocked = () => this.emettre('bloquee'); // une ancienne version est encore ouverte : on attend, sans rien écrire
      r.onerror = () => {
        this.ouverture = null;
        const e = r.error;
        if (e?.name === 'VersionError') {
          this.lectureSeule = 'Cette base du navigateur vient d\'une version plus récente du site : cette version plus ancienne n\'y écrit rien. Mets à jour le site.';
          ko(new ErreurBase('base-trop-recente', this.lectureSeule));
        } else ko(new ErreurBase('ouverture', 'La base du navigateur ne s\'ouvre pas. Ferme puis rouvre l\'app ; tes données sur le Drive ne sont pas touchées.'));
      };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { db.close(); this.db = null; this.ouverture = null; this.emettre('versionchange'); };
        db.onclose = () => { this.db = null; this.ouverture = null; this.emettre('fermee'); };
        this.db = db;
        this.ouverture = null;
        ok();
      };
    });
    return this.ouverture;
  }
  fermer(): void {
    this.db?.close();
    this.db = null;
  }

  // Exécute `fn` dans une transaction. Si la connexion a été perdue (bug connu de Safari après un passage en arrière-plan), ou si iPadOS a annulé la
  // transaction de lui-même, TOUTE la fonction est refaite, 3 fois au plus : une écriture en un bloc ne se perd ni ne s'applique deux fois.
  // Jamais refaite : annulée par le site (données changées entre-temps), ou iPad plein.
  private async tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => Promise<T>): Promise<T> {
    for (let essai = 0; ; essai++) {
      let db: IDBDatabase | null = null;
      try {
        while (!this.db) await this.ouvrir();
        db = this.db;
        const t = db.transaction(stores, mode);
        const fin = new Promise<void>((ok, ko) => {
          t.oncomplete = () => ok();
          t.onabort = () => ko(t.error && !passagere(t.error) ? t.error : new Annulee());
        });
        fin.catch(() => undefined);
        let r: T;
        try {
          r = await fn(t);
        } catch (e) {
          let finie = false;
          try { t.abort(); } catch { finie = true; } // pas annulée par le site : déjà finie
          if (finie && !(e instanceof ErreurBase) && !perdue(e)) await Promise.race([fin, attendre(1000)]); // annulée par le navigateur : c'est `fin` qui dit pourquoi
          throw e;
        }
        await fin;
        return r;
      } catch (e) {
        if (!perdue(e) && !(e instanceof Annulee)) throw e;
        if (this.db === db) { // sinon, une autre transaction l'a déjà rouverte
          db?.close();
          this.db = null;
        }
        if (essai >= 3) throw new ErreurBase('interrompue', `L'iPad a interrompu l'accès aux données (${mode === 'readonly' ? 'lecture' : 'écriture'}) : réessaie dans un instant.`);
        await attendre(ESSAIS_MS[essai]!);
      }
    }
  }
  // Une écriture à la fois, dans l'ordre des demandes : une écriture refaite ne passe jamais après une plus récente, qu'elle effacerait.
  private ecritures: Promise<unknown> | null = null;
  private enFile<T>(f: () => Promise<T>): Promise<T> {
    const p = this.ecritures ? this.ecritures.then(f) : f();
    const fin: Promise<unknown> = p.then(() => undefined, () => undefined).then(() => { if (this.ecritures === fin) this.ecritures = null; });
    this.ecritures = fin;
    return p;
  }
  // Une lecture demandée après des écritures les attend : elle ne voit jamais un état d'avant elles (sinon l'envoi croyait n'avoir rien à envoyer).
  private lecture<T>(stores: string[], fn: (t: IDBTransaction) => Promise<T>): Promise<T> {
    const f = (): Promise<T> => this.tx(stores, 'readonly', fn);
    return this.ecritures ? this.ecritures.then(f) : f();
  }

  async lireMeta(): Promise<Meta> {
    const lignes = await this.lecture(['meta'], (t) => requete(t.objectStore('meta').getAll()));
    const m = metaParDefaut();
    const brut = Object.fromEntries((lignes as { id: string; valeur: unknown }[]).map((l) => [l.id, l.valeur]));
    Object.assign(m, brut);
    if (!brut.ctx) await this.ecrireMeta({ ctx: m.ctx }); // le contexte se fixe une fois pour toutes
    return m;
  }
  async ecrireMeta(patch: Partial<Meta>): Promise<void> {
    await this.enFile(() => this.tx(['meta'], 'readwrite', async (t) => {
      const s = t.objectStore('meta');
      for (const [id, valeur] of Object.entries(patch)) s.put({ id, valeur });
    }));
  }
  async lireTout(magasin: string): Promise<Record<string, unknown>[]> {
    return this.lecture([magasin], (t) => requete(t.objectStore(magasin).getAll()));
  }
  async lire(magasin: string, id: unknown): Promise<Record<string, unknown> | undefined> {
    return this.lecture([magasin], (t) => requete(t.objectStore(magasin).get(id as IDBValidKey)));
  }
  // Lecture cohérente de toutes les données sauvegardées, dans une seule transaction.
  async instantane(): Promise<{ tables: Tables; meta: Meta }> {
    const noms = [...magasinsSauvegardes(), 'meta'];
    const lus = await this.lecture(noms, async (t) => Object.fromEntries(await Promise.all(noms.map(async (n) => [n, await requete(t.objectStore(n).getAll())] as const))));
    const tables: Tables = {};
    for (const n of magasinsSauvegardes()) tables[n] = lus[n] as Record<string, unknown>[];
    const m = metaParDefaut();
    Object.assign(m, Object.fromEntries((lus.meta as { id: string; valeur: unknown }[]).map((l) => [l.id, l.valeur])));
    return { tables, meta: m };
  }

  private refuserSiLectureSeule(): void {
    if (this.lectureSeule) throw new ErreurBase('lecture-seule', this.lectureSeule);
  }

  // Une action de l'utilisateur : tout ce qu'elle modifie part en UNE transaction, avec l'augmentation du compteur de
  // révision. `opId` rend l'opération idempotente : refaite après une perte de connexion, elle ne s'applique pas deux fois.
  async ecrire(ops: Op[], opId: string = crypto.randomUUID()): Promise<{ revision: number }> {
    this.refuserSiLectureSeule();
    return this.enFile(() => this.ecrireBloc(ops, opId));
  }
  private async ecrireBloc(ops: Op[], opId: string): Promise<{ revision: number }> {
    const stores = [...new Set([...ops.flatMap((o) => ('store' in o ? [o.store] : [o.magasin, 'corbeille'])), 'meta'])];
    const lancer = (): Promise<{ revision: number }> => this.tx(stores, 'readwrite', async (t) => {
      const meta = t.objectStore('meta');
      const lire = async (cle: string, defaut: number): Promise<number> => ((await requete(meta.get(cle))) as { valeur: number } | undefined)?.valeur ?? defaut;
      const deja = (await requete(meta.get('dernierOp'))) as { valeur: string } | undefined;
      const rev = await lire('revisionLocale', 0);
      if (deja?.valeur === opId) return { revision: rev }; // déjà appliquée avant la coupure
      for (const o of ops) {
        if (!('attendu' in o)) continue;
        const ligne = await requete(t.objectStore(o.store).get(o.id as IDBValidKey));
        if (JSON.stringify(ligne ?? null) !== JSON.stringify(o.attendu)) throw new ErreurBase('modifie', 'Les données ont changé entre-temps : rien n\'a été écrit.');
      }
      for (const o of ops) {
        if ('attendu' in o) continue;
        if ('vers' in o) {
          const ligne = (await requete(t.objectStore(o.magasin).get(o.id as IDBValidKey))) as Record<string, unknown> | undefined;
          if (!ligne) continue;
          t.objectStore('corbeille').put({ id: `${o.magasin}:${String(o.id)}`, magasin: o.magasin, idOrigine: o.id, enregistrement: ligne, date: o.date });
          t.objectStore(o.magasin).delete(o.id as IDBValidKey);
        } else if ('put' in o) t.objectStore(o.store).put(o.put);
        else if ('copier' in o) {
          const ligne = (await requete(t.objectStore(o.store).get(o.copier as IDBValidKey))) as Record<string, unknown> | undefined;
          if (ligne) t.objectStore(o.store).put({ ...ligne, id: o.sous });
        } else if ('supprimer' in o) t.objectStore(o.store).delete(o.supprimer as IDBValidKey);
        else t.objectStore(o.store).clear();
      }
      const vers: Record<string, number> = {};
      if (ops.some((o) => 'vers' in o || (!('attendu' in o) && definition(o.store)?.classe === 'sauvegarde'))) vers.revisionLocale = rev + 1; // « jamais » et « recréable » ne comptent pas
      const aussi = (fichier: string, cle: string): Promise<void> => touche(ops, fichier) || ops.some((o) => 'vers' in o && (definition(o.magasin) as { fichier?: string } | undefined)?.fichier === fichier)
        ? lire(cle, 0).then((v) => void (vers[cle] = v + 1)) : Promise.resolve();
      await aussi('contenu', 'versionContenu');
      await aussi('traits', 'versionTraits');
      for (const [id, valeur] of Object.entries(vers)) meta.put({ id, valeur });
      meta.put({ id: 'dernierOp', valeur: opId });
      return { revision: vers.revisionLocale ?? rev };
    });
    try {
      return await lancer();
    } catch (e) {
      if (!pleine(e)) throw e;
      // Place insuffisante : on vide d'abord ce qui est « recréable », jamais les données sauvegardées (section 2.3 bis, point 5).
      await this.vider();
      try {
        return await lancer();
      } catch (e2) {
        if (pleine(e2)) throw new ErreurBase('place', 'Il n\'y a plus assez de place dans le navigateur. Libère de la place sur l\'iPad (Réglages > Général > Stockage) ; tes données sont sur le Drive.');
        throw e2;
      }
    }
  }

  viderRecreable = (): Promise<void> => this.enFile(() => this.vider());
  private async vider(): Promise<void> {
    const noms = magasinsRecreables();
    await this.tx(noms, 'readwrite', async (t) => { for (const n of noms) t.objectStore(n).clear(); });
  }

  // Remplace toutes les données sauvegardées en un seul bloc (restauration, mise à jour depuis Drive, import).
  // Les octets des images déjà présentes localement sont conservés.
  // `revisionAttendue` : la révision locale au moment où la décision a été prise. Si une modification est arrivée depuis (pendant le
  // téléchargement, ou pendant que l'écran de choix était ouvert), rien n'est remplacé : la décision doit être reprise.
  async remplacerSauvegarde(tables: Tables, inconnues: Record<string, unknown>[], metaPatch: Partial<Meta>, revisionAttendue: number | null = null): Promise<void> {
    this.refuserSiLectureSeule();
    const noms = [...magasinsSauvegardes(), 'meta'];
    await this.enFile(() => this.tx(noms, 'readwrite', async (t) => {
      if (revisionAttendue !== null) {
        const r = (await requete(t.objectStore('meta').get('revisionLocale'))) as { valeur?: number } | undefined;
        if ((r?.valeur ?? 0) !== revisionAttendue) throw new ErreurBase('modifie', 'Des modifications ont été faites pendant la lecture de la sauvegarde : rien n\'a été remplacé.');
      }
      const anciennes = (await requete(t.objectStore('images-ajoutees').getAll())) as Record<string, unknown>[];
      const octets = new Map(anciennes.filter((a) => a.octets).map((a) => [a.id, a.octets]));
      for (const n of magasinsSauvegardes()) t.objectStore(n).clear();
      for (const n of magasinsSauvegardes()) {
        if (n === 'inconnus') continue;
        for (const l of tables[n] ?? []) t.objectStore(n).put(n === 'images-ajoutees' && !l.octets && octets.has(l.id) ? { ...l, octets: octets.get(l.id) } : l);
      }
      for (const l of inconnues) t.objectStore('inconnus').put(l);
      for (const [id, valeur] of Object.entries(metaPatch)) t.objectStore('meta').put({ id, valeur });
    }));
  }

  // Vider la corbeille n'est pas une perte : le nombre d'éléments attendus par le garde-fou des 20 % baisse d'autant, dans la même
  // transaction. Pour que ce nombre reste exact, elle attend que tout soit envoyé (ce qui n'est pas parti n'y est pas compté).
  // Le niveau de maîtrise d'une carte effacée pour de bon part avec elle : resté seul, il pointait vers une carte absente et le contrôle
  // d'intégrité bloquait toute la sauvegarde.
  async purgerCorbeille(maintenant: number, jours = 30): Promise<number> {
    const lignes = (await this.lireTout('corbeille')).filter((c) => typeof c.date === 'number' && maintenant - (c.date as number) > jours * 86_400_000);
    if (!lignes.length) return 0;
    return this.enFile(() => this.tx(['corbeille', 'meta', 'flashcards', 'niveaux-cartes'], 'readwrite', async (t) => {
      const lire = async (cle: string): Promise<number | null> => ((await requete(t.objectStore('meta').get(cle))) as { valeur: number | null } | undefined)?.valeur ?? null;
      const comptes = await lire('comptesDernierDrive');
      if (comptes !== null && (await lire('revisionLocale') ?? 0) > (await lire('revisionEnvoyee') ?? 0)) return 0;
      for (const l of lignes) {
        t.objectStore('corbeille').delete(l.id as IDBValidKey);
        if (l.magasin === 'flashcards' && !(await requete(t.objectStore('flashcards').getKey(l.idOrigine as IDBValidKey)))) t.objectStore('niveaux-cartes').delete(l.idOrigine as IDBValidKey);
      }
      if (comptes !== null) t.objectStore('meta').put({ id: 'comptesDernierDrive', valeur: Math.max(0, comptes - lignes.length) });
      const suivi = ((await requete(t.objectStore('meta').get('suiviDernierDrive'))) as { valeur: CompteSuivi | null } | undefined)?.valeur;
      const vides = compterCorbeilleSuivi(lignes);
      if (suivi) t.objectStore('meta').put({ id: 'suiviDernierDrive', valeur: { lignes: Math.max(0, suivi.lignes - vides.lignes), jours: Math.max(0, suivi.jours - vides.jours) } });
      return lignes.length;
    }));
  }
  // Restaure un élément de la corbeille dans son magasin d'origine (une seule transaction, comptée comme une modification).
  async restaurerDeCorbeille(cle: string): Promise<boolean> {
    const c = await this.lire('corbeille', cle);
    if (!c || typeof c.magasin !== 'string' || !c.enregistrement) return false;
    await this.ecrire([{ store: c.magasin, put: c.enregistrement as Record<string, unknown> }, { store: 'corbeille', supprimer: cle }]);
    return true;
  }
}

export const formatPlusRecent = (m: Meta): boolean => m.formatDonnees > FORMAT_ACTUEL;
