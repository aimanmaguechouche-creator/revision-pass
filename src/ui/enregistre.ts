// Signe visible après chaque réglage modifié, le même partout : « Enregistré », seulement une fois la donnée dans la base.
// Hors de la page des réglages elle-même : les rubriques se redessinent après un changement et l'effaceraient.
import { ErreurChoix } from '../domain/versions';
import { ErreurBase } from '../services/base';
import { consigner } from '../services/journal';
import { h } from './dom';
import type { ErreursFenetre } from './erreurFenetre';

let signe: HTMLElement | null = null;
let minuteur: ReturnType<typeof setTimeout> | null = null;
function montrer(texte: string, erreur: boolean): void {
  if (!signe) document.body.append(signe = h('div', { class: 'signe-enregistre', role: 'status', 'data-enregistre': '' }));
  signe.textContent = texte;
  signe.classList.toggle('erreur', erreur);
  signe.classList.remove('annulable');
  delete signe.dataset.messageAnnulable;
  delete signe.dataset.messageDiscret;
  signe.dataset.enregistre = erreur ? 'non' : 'oui';
  signe.style.setProperty('--haut-visible', `${Math.round(window.visualViewport?.offsetTop ?? 0)}px`); // en haut, pas en bas : le clavier de l'iPad le cacherait
  signe.hidden = false;
  if (minuteur) clearTimeout(minuteur);
  minuteur = setTimeout(() => { signe!.hidden = true; }, erreur ? 8000 : 2500);
}
// Une écriture refusée, dite à l'écran.
export const messageRefus = (texte: string): void => montrer(texte, true);
// Un choix enregistré que je peux reprendre tout de suite : le même signe, avec « Annuler » pendant quelques secondes.
const ANNULABLE_MS = 8000;
export function messageAnnulable(texte: string, annuler: () => Promise<unknown>): void {
  montrer(texte, false);
  const b = h('button', { class: 'bouton petit', type: 'button' }, 'Annuler');
  b.addEventListener('click', () => { signe!.hidden = true; void annuler(); });
  signe!.append(b);
  signe!.classList.add('annulable');
  signe!.dataset.messageAnnulable = '';
  clearTimeout(minuteur!);
  minuteur = setTimeout(() => { signe!.hidden = true; }, ANNULABLE_MS);
}
// Une nouvelle à savoir, sans rien à faire : même signe, un peu plus longtemps, jamais par-dessus « Annuler » ou une erreur (elle attend son tour).
const DISCRET_MS = 6000;
export function messageDiscret(texte: string): void {
  if (signe && !signe.hidden && ('messageAnnulable' in signe.dataset || signe.dataset.enregistre === 'non')) { setTimeout(() => messageDiscret(texte), 1000); return; }
  montrer(texte, false);
  signe!.dataset.enregistre = 'info';
  signe!.dataset.messageDiscret = '';
  clearTimeout(minuteur!);
  minuteur = setTimeout(() => { signe!.hidden = true; }, DISCRET_MS);
}
// Un écran qui a sa petite fenêtre (le Planning) y montre lui-même l'erreur, à côté de ce que j'ai touché (ui/erreurFenetre.ts).
let fenetreErreurs: Pick<ErreursFenetre, 'reperer' | 'montrer'> | null = null;
export function erreursDans(x: ErreursFenetre): () => void { fenetreErreurs = x; return () => { if (fenetreErreurs === x) fenetreErreurs = null; }; }
// Renvoie true si c'est enregistré (l'erreur est montrée et consignée ici).
export async function enregistrement(p: Promise<unknown>, source = 'réglages'): Promise<boolean> {
  const ou = fenetreErreurs?.reperer() ?? null;
  try {
    await p;
    montrer('Enregistré', false);
    return true;
  } catch (e) {
    consigner(source, e);
    const texte = e instanceof ErreurBase || e instanceof ErreurChoix ? e.message : 'réessaie.';
    if (!fenetreErreurs?.montrer(ou, texte)) montrer(`Réglage non enregistré : ${texte}`, true);
    return false;
  }
}
