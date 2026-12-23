// Signe visible après chaque réglage modifié, le même partout : « Enregistré », seulement une fois la donnée dans la base.
// Hors de la page des réglages elle-même : les rubriques se redessinent après un changement et l'effaceraient.
import { ErreurBase } from '../services/base';
import { consigner } from '../services/journal';
import { h } from './dom';

let signe: HTMLElement | null = null;
let minuteur: ReturnType<typeof setTimeout> | null = null;
function montrer(texte: string, erreur: boolean): void {
  if (!signe) document.body.append(signe = h('div', { class: 'signe-enregistre', role: 'status', 'data-enregistre': '' }));
  signe.textContent = texte;
  signe.classList.toggle('erreur', erreur);
  signe.dataset.enregistre = erreur ? 'non' : 'oui';
  signe.style.setProperty('--haut-visible', `${Math.round(window.visualViewport?.offsetTop ?? 0)}px`); // en haut, pas en bas : le clavier de l'iPad le cacherait
  signe.hidden = false;
  if (minuteur) clearTimeout(minuteur);
  minuteur = setTimeout(() => { signe!.hidden = true; }, erreur ? 8000 : 2500);
}
// Renvoie true si c'est enregistré (l'erreur est montrée et consignée ici).
export async function enregistrement(p: Promise<unknown>, source = 'réglages'): Promise<boolean> {
  try {
    await p;
    montrer('Enregistré', false);
    return true;
  } catch (e) {
    consigner(source, e);
    montrer(`Réglage non enregistré : ${e instanceof ErreurBase ? e.message : 'réessaie.'}`, true);
    return false;
  }
}
