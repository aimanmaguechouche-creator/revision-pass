// Vérification du Drive suivi (section 6.4) : comparaison de la liste lue avec la liste enregistrée. Une liste incomplète
// n'arrive jamais ici (la lecture lève une erreur) ; une disparition ne supprime jamais rien.
import type { FichierSuivi } from './chapitres';

export interface FichierListe { id: string; nom: string; chemin: string; racine: string; mime: string; modifie: string; taille: number | null; md5: string | null; canCopy: boolean | null }
export interface Ecart {
  nouveaux: FichierListe[]; // jamais vus
  modifies: FichierListe[]; // même identifiant, contenu changé (nouvelle version)
  deplaces: FichierListe[]; // même identifiant, même contenu, autre nom ou autre dossier : rien à relire
  rattaches: { ancien: string; nouveau: FichierListe }[]; // (ancien : identifiant stable dans le site) redéposé ailleurs (nouvel identifiant) avec la même empreinte
  disparus: string[]; // identifiants stables dans le site
  reapparus: string[];
}
export const SEUIL_DISPARUS = 10;
// Dossier que Google refuse d'ouvrir (supprimé, à la corbeille ou plus partagé) : laissé de côté, le reste du Drive est lu.
export interface DossierIllisible { racine: string; chemin: string; nom: string } // `chemin` vide : le dossier suivi lui-même ; `nom` : nom complet, pour l'alerte
export const dansDossier = (f: { racine: string; chemin: string }, d: DossierIllisible): boolean =>
  f.racine === d.racine && (!d.chemin || f.chemin === d.chemin || f.chemin.startsWith(`${d.chemin} / `));
export const messageIllisibles = (l: DossierIllisible[]): string =>
  `${l.length > 1 ? 'Dossiers du Drive inaccessibles, laissés' : 'Dossier du Drive inaccessible, laissé'} de côté (supprimé, déplacé ou partage retiré ?) : ${l.map((d) => `« ${d.nom} »`).join(', ')}. Rien n'a été modifié pour les fiches de ${l.length > 1 ? 'ces dossiers' : 'ce dossier'} ; les autres dossiers sont lus normalement.`;

// Un fichier sans empreinte (raccourci, Google Docs) se compare par sa date de modification.
const change = (s: FichierSuivi, l: FichierListe): boolean => (s.md5 && l.md5 ? s.md5 !== l.md5 : s.modifie !== l.modifie);

// `suivis` : les dossiers suivis lus à l'instant. Un fichier d'un dossier que je ne suis plus, ou d'un dossier laissé de côté, n'a pas disparu :
// il reste tel quel.
// `ancienne` : fichier du dossier de biostatistique 2024-2025. Le même PDF peut servir deux années : l'un n'est jamais pris pour l'autre déplacé.
export function comparerListes(stockes: FichierSuivi[], liste: FichierListe[], suivis?: Set<string>, illisibles: DossierIllisible[] = [], ancienne: (l: FichierListe) => boolean = () => false): Ecart {
  const parId = new Map(stockes.map((s) => [s.drive, s]));
  const vus = new Set(liste.map((l) => l.id));
  const e: Ecart = { nouveaux: [], modifies: [], deplaces: [], rattaches: [], disparus: [], reapparus: [] };
  const absents = stockes.filter((s) => !vus.has(s.drive));
  const cle = (md5: string, a: boolean): string => (a ? `${md5}:ancienne` : md5);
  const parMd5 = new Map(absents.filter((s) => s.md5).map((s) => [cle(s.md5!, s.annee === 'ancienne'), s]));
  for (const l of liste) {
    const s = parId.get(l.id);
    if (s) {
      if (s.disparu !== null) e.reapparus.push(s.id);
      if (change(s, l)) e.modifies.push(l);
      else if (s.nom !== l.nom || s.chemin !== l.chemin || s.racine !== l.racine) e.deplaces.push(l);
      continue;
    }
    const k = l.md5 ? cle(l.md5, ancienne(l)) : '';
    const meme = parMd5.get(k);
    if (meme) {
      e.rattaches.push({ ancien: meme.id, nouveau: l });
      parMd5.delete(k);
    } else e.nouveaux.push(l);
  }
  const rattachesIds = new Set(e.rattaches.map((r) => r.ancien));
  e.disparus = absents.filter((s) => s.disparu === null && !rattachesIds.has(s.id) && (!suivis || suivis.has(s.racine)) && !illisibles.some((d) => dansDossier(s, d))).map((s) => s.id);
  return e;
}

// Trop de disparitions d'un coup (dossier déplacé, partage retiré) : rien n'est modifié, une alerte le dit.
export const tropDeDisparus = (e: Ecart): boolean => e.disparus.length > SEUIL_DISPARUS;
export const messageDisparus = (n: number): string => `${n} fichiers du Drive suivi ont disparu : dossier déplacé ou partage retiré ? Rien n'a été modifié dans le site. Les nouvelles fiches attendent ta réponse : Réglages > Mes cours et le Drive, « Fichiers disparus du Drive suivi ».`;
