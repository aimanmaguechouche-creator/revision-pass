// Les champs « date » et « heure ». Un champ « heure » (étape 13) : Une heure est un nombre de minutes depuis minuit ; `lue` vaut null tant que l'heure n'est pas complète.
import { MINUIT } from '../domain/plages';
import { h } from './dom';

export const enChamp = (min: number): string => { const m = min % MINUIT; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const lireHeure = (x: string): number | null => { const m = /^(\d\d):(\d\d)/.exec(x); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
// Un champ « date » ; vide, il dit « Choisir une date » (Safari sur iPad n'y montre rien).
export function champDate(attrs: Record<string, string>): HTMLInputElement {
  const x = h('input', { type: 'date', ...attrs });
  const marquer = (): void => { x.toggleAttribute('data-vide', !x.value); };
  x.addEventListener('input', marquer);
  x.addEventListener('change', marquer);
  marquer();
  return x;
}
export function champHeure(nom: string, valeur: number | null, lue: (min: number | null) => void, attrs: Record<string, string> = {}): HTMLInputElement {
  const x = h('input', { class: 'champ petit', type: 'time', value: valeur === null ? '' : enChamp(valeur), 'aria-label': nom, ...attrs });
  x.addEventListener('input', () => lue(lireHeure(x.value)));
  return x;
}
