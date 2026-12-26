// Obtenir les octets d'une fiche à lire (section 2.3 bis, point 1 : le cache des PDF est « recréable », jamais sauvegardé).
// Ordre : le cache de l'iPad s'il correspond à la version du fichier ; sinon le Drive ; sinon la copie d'archive ; en dernier
// recours une ancienne version gardée dans le cache plutôt que rien. Un téléchargement incomplet n'est jamais gardé.
import { nouvellePasLue, type FichierSuivi } from '../domain/chapitres';
import { ErreurGoogle } from './drive';

export interface EntreeCachePdf {
  id: string; // identifiant du fichier dans le site (FichierSuivi.id)
  md5: string | null;
  modifie: string;
  taille: number | null;
  octets: Uint8Array;
  date: number;
}
export interface DepsLecture {
  lireCache: (id: string) => Promise<EntreeCachePdf | undefined>;
  ecrireCache: (e: EntreeCachePdf) => Promise<void>;
  telecharger: (idDrive: string) => Promise<Uint8Array>;
  enLigne: () => boolean;
  horloge: () => number;
  journal: (contexte: string, e: unknown) => void;
}
export type SourcePdf = 'cache' | 'drive' | 'archive';
export interface PdfObtenu { octets: Uint8Array; source: SourcePdf; ancienne: boolean }
export type CodeLecture = 'session' | 'hors-ligne' | 'introuvable' | 'incomplet' | 'reseau';
export class ErreurLecture extends Error {
  constructor(public code: CodeLecture, message: string) {
    super(message);
  }
}
const MESSAGES: Record<CodeLecture, string> = {
  session: 'Ta session Google a expiré : reconnecte-toi (bandeau en haut de l\'écran), puis touche « Réessayer ».',
  'hors-ligne': 'Pas de réseau, et cette fiche n\'est pas encore gardée sur l\'iPad. Réessaie quand le Wi-Fi est revenu.',
  introuvable: 'Cette fiche n\'est plus sur le Drive et elle n\'a pas de copie d\'archive.',
  incomplet: 'Le téléchargement de la fiche est incomplet. Touche « Réessayer ».',
  reseau: 'Google ne répond pas pour l\'instant. Touche « Réessayer » dans un moment.',
};
// Encore la mauvaise taille au deuxième essai : ce n'est sans doute pas une coupure, la taille connue est celle de l'ancien fichier.
const CHANGEE = 'La fiche reçue n\'a toujours pas la bonne taille : elle a sans doute été remplacée sur le Drive. Touche « Actualiser » dans Réglages > Mes cours et le Drive.';
const REMPLACEE = 'Une nouvelle version de cette fiche est sur le Drive, mais le site n\'a pas encore pu la lire, et l\'ancienne n\'est plus gardée sur l\'iPad. Ouvre-la dans le Drive, ou touche « Actualiser » dans Réglages > Mes cours et le Drive.';

// Le cache vaut pour la version actuelle du fichier : même empreinte, sinon même date de modification.
export function cacheValable(e: EntreeCachePdf | undefined, f: Pick<FichierSuivi, 'md5' | 'modifie' | 'taille'>): boolean {
  if (!e || !(e.octets instanceof Uint8Array) || e.octets.length === 0) return false;
  if (f.taille !== null && e.octets.length !== f.taille) return false;
  return e.md5 && f.md5 ? e.md5 === f.md5 : e.modifie === f.modifie;
}

export class LecturePdf {
  private enCours = new Map<string, Promise<PdfObtenu>>();
  private mauvaiseTaille = new Set<string>(); // « fichier taille » : déjà reçu une fois avec une autre taille
  constructor(private d: DepsLecture) {}

  // Plusieurs écrans qui demandent la même fiche en même temps ne la téléchargent qu'une fois.
  obtenir(f: FichierSuivi): Promise<PdfObtenu> {
    let p = this.enCours.get(f.id);
    if (!p) {
      p = this.lire(f).finally(() => this.enCours.delete(f.id));
      this.enCours.set(f.id, p);
    }
    return p;
  }

  async enCache(f: FichierSuivi): Promise<boolean> {
    return cacheValable(await this.d.lireCache(f.id).catch(() => undefined), f);
  }

  private async lire(f: FichierSuivi): Promise<PdfObtenu> {
    const cache = await this.d.lireCache(f.id).catch((e) => { this.d.journal('cache des PDF (lecture)', e); return undefined; });
    if (cache && cacheValable(cache, f)) return { octets: cache.octets, source: 'cache', ancienne: false };
    const ancienne = cache && cache.octets instanceof Uint8Array && cache.octets.length > 0 ? cache : undefined;
    const depuisCache = (): PdfObtenu | null => (ancienne ? { octets: ancienne.octets, source: 'cache', ancienne: true } : null);

    // Le fichier du Drive d'abord (sauf s'il a disparu, ou s'il contient déjà une autre version, pas encore lue), puis sa copie d'archive.
    const remplacee = nouvellePasLue(f);
    const sources: { id: string; source: SourcePdf }[] = [
      ...(f.disparu === null && !remplacee ? [{ id: f.drive, source: 'drive' as const }] : []),
      ...(f.archive ? [{ id: f.archive, source: 'archive' as const }] : []),
    ];
    if (!sources.length) {
      const c = depuisCache();
      if (c) return c;
      throw remplacee ? new ErreurLecture('incomplet', REMPLACEE) : new ErreurLecture('introuvable', MESSAGES.introuvable);
    }
    if (!this.d.enLigne()) {
      const c = depuisCache();
      if (c) return c;
      throw new ErreurLecture('hors-ligne', MESSAGES['hors-ligne']);
    }
    let derniere: ErreurLecture | null = null;
    for (const s of sources) {
      try {
        const octets = await this.d.telecharger(s.id);
        // Un fichier plus petit ou plus grand que celui annoncé par le Drive : coupure en route, jamais gardé.
        if (octets.length === 0 || (f.taille !== null && s.source === 'drive' && octets.length !== f.taille)) {
          const cle = `${f.id} ${f.taille}`;
          derniere = new ErreurLecture('incomplet', this.mauvaiseTaille.has(cle) ? CHANGEE : MESSAGES.incomplet);
          this.mauvaiseTaille.add(cle);
          continue;
        }
        this.mauvaiseTaille.delete(`${f.id} ${f.taille}`);
        try {
          await this.d.ecrireCache({ id: f.id, md5: f.md5, modifie: f.modifie, taille: octets.length, octets, date: this.d.horloge() });
        } catch (e) {
          this.d.journal('cache des PDF (écriture)', e); // la fiche s'ouvre quand même
        }
        return { octets, source: s.source, ancienne: false };
      } catch (e) {
        if (e instanceof ErreurGoogle && e.classe === 'session') { derniere = new ErreurLecture('session', MESSAGES.session); break; }
        if (e instanceof ErreurGoogle && e.classe === 'definitive') { derniere = new ErreurLecture('introuvable', MESSAGES.introuvable); continue; }
        this.d.journal('téléchargement d\'une fiche à lire', e);
        derniere = new ErreurLecture('reseau', MESSAGES.reseau);
      }
    }
    return depuisCache() ?? Promise.reject(derniere ?? new ErreurLecture('reseau', MESSAGES.reseau));
  }
}
