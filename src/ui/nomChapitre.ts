import { ficheDe, type Chapitre } from '../domain/chapitres';
// « 3. Titre », avec l'année quand deux chapitres montrent le même numéro de fiche.
export const nomChap = (c: Chapitre): string => `${ficheDe(c)}. ${c.titre}${c.jumeau ? ` (${c.document.edition})` : ''}`;
