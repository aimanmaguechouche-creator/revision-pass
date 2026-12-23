// Liste des fichiers des dossiers suivis (section 6.1). Lecture seule : le site ne modifie jamais le Drive.
import { idDossierDepuisLien, type FichierDrive } from '../domain/google';
import { dansDossier, type DossierIllisible } from '../domain/verification';
import { ErreurGoogle, listerFichiers, type ResultatLecture } from './drive';
import { depsDrive, getReglagesGoogle, jetonActuel, mettreEnFile, modifierReglagesGoogle, signalerSessionExpiree, surChangementGoogle } from './google';
import { consigner } from './journal';

export type EtatListe = 'jamais' | 'lecture' | 'a-jour' | 'attente-session' | 'echec';
let fichiers: FichierDrive[] = [];
let etat: EtatListe = 'jamais';
let dossiersLus = 0;
let derniere: Date | null = null;
let erreur = '';
let illisibles: DossierIllisible[] = []; // laissés de côté à la dernière lecture
const ecouteurs = new Set<() => void>();
const notifier = (): void => ecouteurs.forEach((f) => f());
export const surChangementFichiers = (f: () => void): (() => void) => {
  ecouteurs.add(f);
  return () => ecouteurs.delete(f);
};
export const lireListe = () => ({ fichiers, etat, dossiersLus, derniere, erreur, illisibles });

export function ajouterDossier(lien: string): { ok: boolean; garde?: boolean; message: string } {
  const id = idDossierDepuisLien(lien);
  if (!id) return { ok: false, message: 'Ce lien n\'est pas celui d\'un dossier Google Drive. Ouvre le dossier dans Drive, touche « Partager » puis « Copier le lien », et colle-le ici.' };
  if (getReglagesGoogle().dossiers.some((d) => d.id === id)) return { ok: false, message: 'Ce dossier est déjà suivi.' };
  const garde = modifierReglagesGoogle((r) => r.dossiers.push({ id, nom: null }));
  void actualiserListe();
  return { ok: true, garde, message: 'Dossier ajouté. La liste de ses fichiers se charge.' };
}
export function retirerDossier(id: string): boolean {
  // Ne touche ni au Drive ni à rien d'enregistré : le dossier n'est simplement plus suivi.
  const garde = modifierReglagesGoogle((r) => { r.dossiers = r.dossiers.filter((d) => d.id !== id); });
  fichiers = fichiers.filter((f) => f.racine !== id);
  illisibles = illisibles.filter((d) => d.racine !== id);
  notifier();
  return garde;
}

// Une lecture réussie devient la liste affichée. Les fichiers déjà connus d'un dossier laissé de côté restent affichés : il n'est pas vide pour autant.
function retenir(r: ResultatLecture): { suivis: Set<string>; lus: FichierDrive[] } {
  const suivis = new Set(getReglagesGoogle().dossiers.map((d) => d.id)); // un dossier retiré pendant la lecture ne réapparaît pas
  const lus = r.fichiers.filter((f) => suivis.has(f.racine));
  const ids = new Set(lus.map((f) => f.id));
  illisibles = r.illisibles.filter((d) => suivis.has(d.racine));
  fichiers = [...lus, ...fichiers.filter((f) => !ids.has(f.id) && illisibles.some((d) => dansDossier(f, d)))];
  modifierReglagesGoogle((s) => { for (const d of s.dossiers) d.nom = r.noms[d.id] ?? d.nom; });
  etat = 'a-jour';
  derniere = new Date();
  erreur = '';
  return { suivis, lus };
}

// Lecture complète du Drive suivi pour la vérification (section 6.4) : met aussi à jour la liste affichée. Lève une erreur si la
// lecture est incomplète (jamais une liste partielle).
export async function lireLeDrive(): Promise<{ fichiers: FichierDrive[]; noms: Record<string, string>; illisibles: DossierIllisible[] }> {
  const racines = getReglagesGoogle().dossiers;
  etat = 'lecture';
  dossiersLus = 0;
  notifier();
  try {
    const r = await listerFichiers(racines, depsDrive(), (n) => { dossiersLus = n; notifier(); });
    const { suivis, lus } = retenir(r);
    return { fichiers: lus, noms: Object.fromEntries(Object.entries(r.noms).filter(([id]) => suivis.has(id))), illisibles }; // dossiers lus et encore suivis
  } catch (e) {
    etat = e instanceof ErreurGoogle && e.classe === 'session' ? 'attente-session' : 'echec';
    erreur = e instanceof ErreurGoogle ? e.message : 'La lecture a échoué.';
    throw e;
  } finally {
    notifier();
  }
}

let enLecture = false;
let relire = false; // un dossier a été ajouté pendant une lecture : on relit juste après
export async function actualiserListe(): Promise<void> {
  const racines = getReglagesGoogle().dossiers;
  if (!racines.length) {
    fichiers = [];
    illisibles = [];
    etat = 'jamais';
    return notifier();
  }
  if (!jetonActuel()) {
    // Pas de session utilisable : la lecture attend la reconnexion, rien n'est perdu et rien n'est affiché comme « vide ».
    etat = 'attente-session';
    mettreEnFile('liste-fichiers', actualiserListe);
    return notifier();
  }
  if (enLecture) {
    relire = true;
    return;
  }
  enLecture = true;
  etat = 'lecture';
  dossiersLus = 0;
  notifier();
  try {
    const r = await listerFichiers(racines, depsDrive(), (n) => { dossiersLus = n; notifier(); });
    retenir(r);
  } catch (e) {
    if (e instanceof ErreurGoogle && e.classe === 'session') {
      signalerSessionExpiree();
      etat = 'attente-session';
      mettreEnFile('liste-fichiers', actualiserListe);
    } else {
      consigner('liste des fichiers', e);
      etat = 'echec'; // on garde la dernière liste connue, sans la vider
      erreur = e instanceof ErreurGoogle ? e.message : 'La lecture a échoué.';
    }
  } finally {
    enLecture = false;
    notifier();
    if (relire) {
      relire = false;
      void actualiserListe();
    }
  }
}

// Au démarrage, la liste se charge dès qu'une session utilisable existe.
export function demarrerListe(): void {
  surChangementGoogle(() => { if (etat === 'jamais' && jetonActuel() && getReglagesGoogle().dossiers.length) void actualiserListe(); });
}
