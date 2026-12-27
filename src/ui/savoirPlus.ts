// Explication longue ou détail technique, repliés derrière « En savoir plus » ou « Détails techniques ». `etat` les garde ouverts quand le bloc se redessine.
import { h } from './dom';

export function replierTexte(titre: string, etat: { ouvert: boolean }, ...x: (string | HTMLElement)[]): HTMLElement {
  const d = h('details', { class: 'savoir-plus', 'data-savoir-plus': '', open: etat.ouvert }, h('summary', {}, titre), ...x.map((p) => (typeof p === 'string' ? h('p', { class: 'detail' }, p) : p)));
  d.addEventListener('toggle', () => { etat.ouvert = d.open; });
  return d;
}
export const enSavoirPlus = (etat: { ouvert: boolean }, ...x: (string | HTMLElement)[]): HTMLElement => replierTexte('En savoir plus', etat, ...x);
