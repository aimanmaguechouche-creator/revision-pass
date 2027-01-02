// La réponse d'une question : d'où elle vient, et la corriger soi-même (retouches du 02/01/2027). Partagé par « Options » (ui/qcm.ts) et la correction d'une séance
// (ui/seanceQcm.ts). Il n'écrit que par `annales.repondreMoi` : ma réponse l'emporte sur tout, et aucune relecture ne la change.
import { listeJustes, reponseDuCorrige, sourceReponse, type Question } from '../domain/questions';
import { aUneSeule, cocher, texteLettre, VIDE, type Saisie } from '../domain/reponses';
import { annales } from '../services/qcm';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';

const liste = (t: string): string => [...t].join(', ');
export function origineReponse(q: Question): HTMLElement | null {
  const s = sourceReponse(q), corrige = reponseDuCorrige(q);
  const texte = s === 'moi' ? `Mise par toi. ${corrige ? `Le corrigé lu par le site disait\u00a0: ${liste(corrige)}.` : 'Le site ne l\'avait pas trouvée dans le corrigé.'}` : s === 'tableau' ? (q.s ? null : 'Réponse lue dans le tableau.') : s === 'gemini' ? 'Réponse lue par Gemini dans le corrigé.' : null;
  return !texte ? null : h('p', { class: 'detail', 'data-origine-reponse': s! }, texte);
}
// « E (1,3,5) » : les propositions justes d'un patron de réponses, quand le corrigé ne les détaille pas.
export function propositionsJustes(q: Question): HTMLElement | null { const l = listeJustes(q); return l ? h('p', { class: 'detail', 'data-propositions-justes': '' }, `Propositions justes\u00a0: ${l}`) : null; }
// Cinq lettres à cocher, puis « Enregistrer ». Rien n'est écrit avant ; un redessin de l'écran ne fait pas perdre ce qui est coché.
let coche: { id: string; rep: string | null; s: Saisie } | null = null;
export const oublierChoix = (): void => { coche = null; };
export function choixReponse(q: Question, fini: () => void): HTMLElement {
  let s: Saisie = coche?.id === q.id && coche.rep === q.rep ? coche.s : { ...VIDE, c: q.rep ?? '' };
  const lettres = [...'ABCDE'].map((l) => {
    const b = h('button', { type: 'button', class: 'bouton qcm-lettre-choix', 'data-lettre': l, 'aria-label': `Réponse ${l}${q.image || !texteLettre(q, l) ? '' : ` : ${texteLettre(q, l)}`}` }, l);
    b.addEventListener('click', () => { s = cocher(q, s, l); coche = { id: q.id, rep: q.rep, s }; montrer(); });
    return b;
  });
  const garder = bouton('Enregistrer', async () => { if (await enregistrement(annales.repondreMoi(q.id, s.c))) { oublierChoix(); fini(); } }, 'principal', { 'data-enregistrer-reponse': '' });
  const montrer = (): void => { lettres.forEach((b) => b.setAttribute('aria-pressed', String(s.c.includes(b.dataset.lettre!)))); garder.disabled = !s.c; };
  montrer();
  return h('div', { class: 'qcm-choix-reponse', 'data-choix-reponse': '' },
    h('p', { class: 'detail' }, `${aUneSeule(q) ? 'Touche la bonne réponse' : 'Touche toutes les réponses à cocher'}, puis «\u00a0Enregistrer\u00a0». Tes notes sur cette question seront recalculées.`),
    h('div', { class: 'qcm-lettres-choix' }, ...lettres),
    h('div', { class: 'actions' }, garder, q.moi ? bouton('Reprendre la réponse du corrigé', async () => { if (await enregistrement(annales.repondreMoi(q.id, null))) { oublierChoix(); fini(); } }, '', { 'data-reprendre-corrige': '' }) : null));
}
