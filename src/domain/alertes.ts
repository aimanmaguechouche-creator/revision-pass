// Les alertes du pense-bête (étape 15). Calculs purs : rien n'est enregistré, une alerte disparaît dès que sa cause disparaît.
// Une ligne par genre ; à plusieurs, la ligne donne le nombre.
import { matiere, type IdMatiere } from './matieres';
import { texteHeure } from './plages';
import { dateLisible } from './revision';

export type GenreAlerte = 'sauvegarde' | 'colle' | 'demain' | 'ressenti' | 'completer' | 'sans-place' | 'commence';
// Un titre et, dessous, une ligne de détail.
export interface Alerte { genre: GenreAlerte; nombre: number; titre: string; detail: string; rouge: boolean }
export interface Cours { cle: string; question: string; titre: string; jour: number } // une question à laquelle répondre
export interface SourcesAlertes {
  auj: number; // jour de révision
  minute: number; // minutes dans le jour de révision
  repos: boolean; // jour de repos : seulement la sauvegarde et la colle
  demain: number; // CM de demain (ni annulé, ni mineure)
  // `bloquee` : le libellé du nuage quand la sauvegarde est bloquée ; `question` : quand elle attend ma réponse ; `liste` : sauvegarde.alertes().
  sauvegarde: { bloquee: string | null; question: string | null; liste: readonly { id: string; texte: string }[] };
  colles: readonly { m: IdMatiere; debut: number }[]; // demain
  niveaux: readonly { nom: string; jour: number }[]; // J faits dans le site sans ressenti : « J7 Cytosquelette »
  aCompleter: readonly Cours[]; // les lignes d'abord : un même cours n'est compté qu'une fois
  sansPlace: number; // J qui n'ont de place aucun jour
  commences: readonly string[]; // J commencés aujourd'hui et pas finis
}
export const HEURE_COMMENCE = 20 * 60 + 30;
export const HEURE_DEMAIN = 18 * 60;
export const ALERTES_SUR_ACCUEIL = 3;

const ligne = (genre: GenreAlerte, nombre: number, titre: string, detail: string, rouge = false): Alerte => ({ genre, nombre, titre, detail, rouge });
const quand = (jour: number, auj: number): string => (jour === auj ? 'aujourd\'hui' : jour === auj - 1 ? 'hier' : `le ${dateLisible(jour, { day: 'numeric', month: 'long' })}`);

function alerteSauvegarde(s: SourcesAlertes['sauvegarde']): Alerte | null {
  // Le blocage est déjà dans la liste de la sauvegarde (`blocage-…`) : il n'est pas compté deux fois.
  const bloque = s.bloquee !== null && !s.liste.some((a) => a.id.startsWith('blocage-'));
  const textes = [...(bloque ? [s.bloquee!] : []), ...(s.question !== null ? [s.question] : []), ...s.liste.map((a) => a.texte)];
  if (!textes.length) return null;
  const titre = textes.length > 1 ? `Sauvegarde : ${textes.length} alertes` : s.bloquee !== null ? 'Sauvegarde bloquée' : s.question !== null ? 'La sauvegarde attend ta réponse' : 'Sauvegarde';
  return ligne('sauvegarde', textes.length, titre, textes[0]!, s.bloquee !== null);
}

export function alertes(s: SourcesAlertes): Alerte[] {
  const l: (Alerte | null)[] = [alerteSauvegarde(s.sauvegarde)];
  if (s.colles.length) {
    const colles = [...s.colles].sort((a, b) => a.debut - b.debut);
    l.push(colles.length === 1 ? ligne('colle', 1, `Colle de ${matiere(colles[0]!.m)!.court} demain`, texteHeure(colles[0]!.debut))
      : ligne('colle', colles.length, `${colles.length} colles demain`, colles.map((c) => `${matiere(c.m)!.court} à ${texteHeure(c.debut)}`).join(', ')));
  }
  if (!s.repos) {
    if (s.demain && s.minute >= HEURE_DEMAIN) l.push(ligne('demain', s.demain, 'Cours de demain', `${s.demain} CM`));
    const n = s.niveaux;
    if (n.length) l.push(ligne('ressenti', n.length, n.length === 1 ? 'Ton niveau manque' : `Ton niveau manque sur ${n.length} J`, n.length === 1 ? `${n[0]!.nom}, fait ${quand(n[0]!.jour, s.auj)}` : n.map((x) => x.nom).join(', ')));
    const c = s.aCompleter.filter((x, i, tous) => tous.findIndex((y) => y.cle === x.cle) === i);
    if (c.length) l.push(ligne('completer', c.length, c.length === 1 ? c[0]!.question : `${c.length} cours à compléter`, c.length === 1 ? `${c[0]!.titre}, ${quand(c[0]!.jour, s.auj)}` : c.map((x) => x.titre).join(', ')));
    if (s.sansPlace) l.push(ligne('sans-place', s.sansPlace, `${s.sansPlace} J à reprendre`, 'Aucune place avant le 19 avril'));
    const e = s.commences;
    if (s.minute >= HEURE_COMMENCE && e.length) l.push(ligne('commence', e.length, e.length === 1 ? 'J commencé, pas fini' : `${e.length} J commencés, pas finis`, e.join(', ')));
  }
  return l.filter((x): x is Alerte => x !== null);
}
export const surAccueil = (l: readonly Alerte[]): { montrees: Alerte[]; autres: number } => ({ montrees: l.slice(0, ALERTES_SUR_ACCUEIL), autres: Math.max(0, l.length - ALERTES_SUR_ACCUEIL) });

