// Combien de fichiers dans un dossier suivi : « 0 fichier » seulement s'il a été lu et qu'il est vraiment vide.
import type { EtatListe } from '../services/fichiers';

// `lu` : ce dossier a déjà été lu en entier depuis l'ouverture de l'app.
export const texteDossier = (n: number, etat: EtatListe, lu: boolean): string =>
  n ? `${n} fichier${n > 1 ? 's' : ''}` : etat === 'lecture' ? 'lecture…' : lu ? '0 fichier' : 'pas encore lu';
