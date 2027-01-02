// Les alertes du pense-bête (étape 15). Calculs purs : rien n'est enregistré, une alerte disparaît dès que sa cause disparaît.
// Une ligne par genre ; à plusieurs, la ligne donne le nombre.
import { matiere, type IdMatiere } from './matieres';
import { texteHeure } from './plages';

export type GenreAlerte = 'sauvegarde' | 'colle' | 'ressenti' | 'completer' | 'sans-place' | 'commence';
export interface Alerte { genre: GenreAlerte; nombre: number; texte: string; rouge: boolean }
export interface SourcesAlertes {
  minute: number; // minutes dans le jour de révision
  repos: boolean; // jour de repos : seulement la sauvegarde et la colle
  // `bloquee` : le libellé du nuage quand la sauvegarde est bloquée ; `question` : quand elle attend ma réponse ; `liste` : sauvegarde.alertes().
  sauvegarde: { bloquee: string | null; question: string | null; liste: readonly { id: string; texte: string }[] };
  colles: readonly { m: IdMatiere; debut: number }[]; // demain
  niveaux: readonly string[]; // « J7 Cytosquelette » : J faits dans le site sans ressenti
  aCompleter: number; // cours à compléter, chacun compté une fois
  sansPlace: number; // J qui n'ont de place aucun jour
  commences: readonly string[]; // J commencés aujourd'hui et pas finis
}
export const HEURE_COMMENCE = 20 * 60 + 30;
export const ALERTES_SUR_ACCUEIL = 3;

const ligne = (genre: GenreAlerte, nombre: number, texte: string, rouge = false): Alerte => ({ genre, nombre, texte, rouge });

function alerteSauvegarde(s: SourcesAlertes['sauvegarde']): Alerte | null {
  // Le blocage est déjà dans la liste de la sauvegarde (`blocage-…`) : il n'est pas compté deux fois.
  const bloque = s.bloquee !== null && !s.liste.some((a) => a.id.startsWith('blocage-'));
  const textes = [...(bloque ? [s.bloquee!] : []), ...(s.question !== null ? [s.question] : []), ...s.liste.map((a) => a.texte)];
  if (!textes.length) return null;
  return ligne('sauvegarde', textes.length, textes.length === 1 ? textes[0]! : `Sauvegarde : ${textes.length} alertes`, s.bloquee !== null);
}

export function alertes(s: SourcesAlertes): Alerte[] {
  const l: (Alerte | null)[] = [alerteSauvegarde(s.sauvegarde)];
  if (s.colles.length) {
    const debut = Math.min(...s.colles.map((c) => c.debut));
    l.push(ligne('colle', s.colles.length, s.colles.length === 1 ? `Colle de ${matiere(s.colles[0]!.m)!.court} demain, à ${texteHeure(debut)}` : `${s.colles.length} colles demain, dès ${texteHeure(debut)}`));
  }
  if (!s.repos) {
    if (s.niveaux.length) l.push(ligne('ressenti', s.niveaux.length, s.niveaux.length === 1 ? `Ton niveau manque : ${s.niveaux[0]}` : `Ton niveau manque sur ${s.niveaux.length} J`));
    if (s.aCompleter) l.push(ligne('completer', s.aCompleter, s.aCompleter === 1 ? '1 cours à compléter' : `${s.aCompleter} cours à compléter`));
    if (s.sansPlace) l.push(ligne('sans-place', s.sansPlace, s.sansPlace === 1 ? '1 J sans place' : `${s.sansPlace} J sans place`));
    if (s.minute >= HEURE_COMMENCE && s.commences.length) l.push(ligne('commence', s.commences.length, s.commences.length === 1 ? `${s.commences[0]} : commencé, pas fini` : `${s.commences.length} J commencés, pas finis`));
  }
  return l.filter((x): x is Alerte => x !== null);
}
export const surAccueil = (l: readonly Alerte[]): { montrees: Alerte[]; autres: number } => ({ montrees: l.slice(0, ALERTES_SUR_ACCUEIL), autres: Math.max(0, l.length - ALERTES_SUR_ACCUEIL) });

// Cours à compléter : la page d'arrêt ou le chapitre (lignes), la matière (cours sans ligne), les pages à vérifier (lignes).
// Le même cours n'est compté qu'une fois, même demandé de deux façons.
export function nombreACompleter(lignes: readonly string[], cours: readonly string[], coursDe: (ligne: string) => string | undefined): number {
  return new Set([...cours, ...lignes.map((l) => coursDe(l) ?? `ligne:${l}`)]).size;
}
