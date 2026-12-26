// Explication longue, repliée derrière « En savoir plus ». `etat` la garde ouverte quand le bloc se redessine.
import { h } from './dom';

export function enSavoirPlus(etat: { ouvert: boolean }, ...phrases: string[]): HTMLElement {
  const d = h('details', { class: 'savoir-plus', 'data-savoir-plus': '', open: etat.ouvert }, h('summary', {}, 'En savoir plus'), ...phrases.map((p) => h('p', { class: 'detail' }, p)));
  d.addEventListener('toggle', () => { etat.ouvert = d.open; });
  return d;
}
