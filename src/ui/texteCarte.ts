// Texte d'une carte : texte simple (textContent) et formules LaTeX ($…$) dessinées par KaTeX, chargé seulement s'il y a une formule.
// KaTeX crée des éléments MathML (« trust: false » : ni lien, ni image, ni HTML venus de la formule).
import { morceauxLatex } from '../domain/flashcards';
import { consigner } from '../services/journal';
import { h } from './dom';

// `debut` : un texte simple devant, sur la même ligne.
export function texteCarte(t: string, classe: string, debut = ''): HTMLElement {
  const el = h('div', { class: classe }, debut);
  for (const m of morceauxLatex(t)) {
    if (!m.formule) { el.append(document.createTextNode(m.t)); continue; }
    const f = h('span', { class: 'formule', 'data-formule': '' }, m.t); // le LaTeX brut reste lisible si KaTeX ne se charge pas
    el.append(f);
    void import('katex').then((k) => {
      const essai = h('span');
      k.default.render(m.t, essai, { output: 'mathml', trust: false, throwOnError: true, strict: false });
      // Épaisseur de la barre donnée : sans police mathématique, le navigateur ne la dessine pas.
      for (const x of essai.querySelectorAll('mfrac:not([linethickness])')) x.setAttribute('linethickness', '0.06em');
      f.replaceChildren(...essai.childNodes);
      f.setAttribute('data-formule', 'dessinee');
    }).catch((e) => { if ((e as Error)?.name !== 'ParseError') consigner('formule', e); });
  }
  return el;
}
