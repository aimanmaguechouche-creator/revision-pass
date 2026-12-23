// Bouton simple : une action qui échoue s'explique juste à côté, jamais un appui sans effet.
import { consigner } from '../services/journal';
import { h } from './dom';

export const bouton = (texte: string, f: () => void | Promise<unknown>, classe = '', attrs: Record<string, string | boolean | undefined> = {}): HTMLButtonElement => {
  const b = h('button', { class: `bouton ${classe}`.trim(), type: 'button', ...attrs }, texte);
  b.addEventListener('click', () => { void Promise.resolve(f()).catch((e) => { consigner('flashcards', e); b.after(h('span', { class: 'message alerte-texte', role: 'alert' }, ` ${e instanceof Error ? e.message : 'Enregistrement impossible.'}`)); }); });
  return b;
};
