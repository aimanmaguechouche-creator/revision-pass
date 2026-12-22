// Liste des fichiers des dossiers suivis (section 6.1). Lecture seule : le site ne modifie jamais le Drive.
import { idDossierDepuisLien, type FichierDrive } from '../domain/google';
import { ErreurGoogle, listerFichiers } from './drive';
import { depsDrive, getReglagesGoogle, jetonActuel, mettreEnFile, modifierReglagesGoogle, signalerSessionExpiree, surChangementGoogle } from './google';
import { consigner } from './journal';

export type EtatListe = 'jamais' | 'lecture' | 'a-jour' | 'attente-session' | 'echec';
let fichiers: FichierDrive[] = [];
let etat: EtatListe = 'jamais';
let dossiersLus = 0;
let derniere: Date | null = null;
let erreur = '';
const ecouteurs = new Set<() => void>();
const notifier = (): void => ecouteurs.forEach((f) => f());
export const surChangementFichiers = (f: () => void): (() => void) => {
  ecouteurs.add(f);
  return () => ecouteurs.delete(f);
};
export const lireListe = () => ({ fichiers, etat, dossiersLus, derniere, erreur });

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
  notifier();
  return garde;
}

// Lecture complète du Drive suivi pour la vérification (section 6.4) : met aussi à jour la liste affichée. Lève une erreur si la
// lecture est incomplète (jamais une liste partielle).
export async function lireLeDrive(): Promise<{ fichiers: FichierDrive[]; noms: Record<string, string> }> {
  const racines = getReglagesGoogle().dossiers;
  etat = 'lecture';
  dossiersLus = 0;
  notifier();
  try {
    const r = await listerFichiers(racines, depsDrive(), (n) => { dossiersLus = n; notifier(); });
    const suivis = new Set(getReglagesGoogle().dossiers.map((d) => d.id));
    fichiers = r.fichiers.filter((f) => suivis.has(f.racine));
    modifierReglagesGoogle((s) => { for (const d of s.dossiers) d.nom = r.noms[d.id] ?? d.nom; });
    etat = 'a-jour';
    derniere = new Date();
    erreur = '';
    return { fichiers, noms: Object.fromEntries(Object.entries(r.noms).filter(([id]) => suivis.has(id))) }; // dossiers lus et encore suivis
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
    const suivis = new Set(getReglagesGoogle().dossiers.map((d) => d.id)); // un dossier retiré pendant la lecture ne réapparaît pas
    fichiers = r.fichiers.filter((f) => suivis.has(f.racine));
    modifierReglagesGoogle((s) => { for (const d of s.dossiers) d.nom = r.noms[d.id] ?? d.nom; });
    etat = 'a-jour';
    derniere = new Date();
    erreur = '';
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
