// Le jeton d'accès Google (valable environ une heure) gardé sur l'appareil entre deux ouvertures de l'app : sans cela, une fenêtre
// accounts.google.com s'ouvrirait à chaque réouverture. Décision de l'utilisateur, notée dans CLAUDE.md. Classé « jamais » (section 2.3 bis) :
// il n'entre dans aucune sauvegarde. Seul ce fichier l'écrit ; il est effacé dès que la session expire ou que le compte ou l'identifiant client change.
import { lireJetonStocke, type JetonStocke } from '../domain/google';
import { cleLocale } from './espace';

const CLE = cleLocale('pass.google.jeton');
export const lireJeton = (): JetonStocke | null => {
  try { return lireJetonStocke(localStorage.getItem(CLE)); } catch { return null; }
};
export function enregistrerJeton(j: JetonStocke): void {
  try { localStorage.setItem(CLE, JSON.stringify(j)); } catch { /* stockage plein ou refusé : le jeton reste en mémoire seulement */ }
}
export function effacerJeton(): void {
  try { localStorage.removeItem(CLE); } catch { /* rien à faire */ }
}
