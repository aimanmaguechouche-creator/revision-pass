// Une ligne de réglage (docs/style.md) : le nom à gauche, la valeur ou l'interrupteur à droite. L'explication est cachée ; toucher le nom la montre ou la cache.
import { REGLAGES } from '../domain/reglages';
import { h } from './dom';
import { icone } from './icones';

// Ce qui touche à mes données (effacer, remplacer, délai de 30 jours, clé à ressaisir) ou peut coûter de l'argent (clé de secours) est toujours écrit, sans rien avoir à toucher.
const TOUJOURS = new Set(['cle-gemini', 'cle-secours', 'copie-nommee', 'restaurer', 'importer', 'corbeille', 'corbeille-tableau', 'copie-stable', 'effacer-local', 'fichiers-disparus']);
const ouvertes = new Set<string>(); // gardées ouvertes d'un dessin à l'autre, tant que l'app est ouverte
export function ligneReglage(id: string, valeur: Node | string, ...actions: (Node | null)[]): HTMLElement {
  const g = REGLAGES.find((r) => r.id === id)!;
  const explication = h('div', { class: 'reglage-explication', id: `explication-${id}`, hidden: !TOUJOURS.has(id) && !ouvertes.has(id) }, g.explication);
  const droite = h('div', { class: 'reglage-valeur' }, valeur, ...actions);
  if (TOUJOURS.has(id)) return h('div', { class: 'reglage', 'data-reglage': id }, h('div', { class: 'reglage-texte' }, h('div', { class: 'reglage-nom' }, g.nom), explication), droite);
  const b = h('button', { class: 'reglage-nom', type: 'button', 'data-expliquer': id, 'aria-expanded': String(ouvertes.has(id)), 'aria-controls': `explication-${id}` }, h('span', {}, g.nom), h('span', { class: 'sr-seul' }, ' : explication'), icone('ChevronDown', 16));
  b.addEventListener('click', () => {
    const ouvrir = !ouvertes.has(id);
    if (ouvrir) ouvertes.add(id); else ouvertes.delete(id);
    explication.hidden = !ouvrir;
    b.setAttribute('aria-expanded', String(ouvrir));
  });
  return h('div', { class: 'reglage', 'data-reglage': id }, h('div', { class: 'reglage-texte' }, b, explication), droite);
}
