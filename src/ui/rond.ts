// Rond du score (docs/style.md) : le trait fait le tour à 100. Sans score, il reste vide. En petit (`rondMini`) dans les listes, en grand (`rondScore`) sur la
// page d'un chapitre.
import { h } from './dom';

const NS = 'http://www.w3.org/2000/svg';
export const classeScore = (score: number): string => `score-${score < 40 ? 1 : score < 60 ? 2 : score < 80 ? 3 : 4}`;
function dessin(score: number | null): SVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 116 116');
  svg.setAttribute('aria-hidden', 'true');
  const TOUR = 2 * Math.PI * 53;
  for (const classe of ['rond-fond', ...(score !== null && score > 0 ? ['rond-trait'] : [])]) {
    const r = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ class: classe, cx: '58', cy: '58', r: '53', ...(classe === 'rond-trait' ? { 'stroke-dasharray': `${(TOUR * Math.min(100, score!)) / 100} ${TOUR}` } : {}) })) r.setAttribute(k, v);
    svg.append(r);
  }
  return svg;
}
export function rondMini(score: number | null, taille = 58, attrs: Record<string, string> = {}): HTMLElement {
  const el = h('span', { class: `rond-mini${score !== null ? ` ${classeScore(score)}` : ''}`, role: 'img', 'aria-label': score !== null ? `Score : ${score} sur 100` : 'Pas encore de score', ...attrs }, dessin(score), score !== null ? h('strong', {}, String(score)) : null);
  el.style.setProperty('--t', `${taille}px`);
  return el;
}
// `cours` : le nombre de cours du tableau de suivi dont ce score est la moyenne.
export function rondScore(x: { score: number; cours: number } | null): HTMLElement {
  const moyenne = x && x.cours > 1 ? `moyenne de ${x.cours} cours` : '';
  return h('div', { class: `rond${x ? ` ${classeScore(x.score)}` : ''}`, role: 'img', 'data-resultats': x ? String(x.score) : '', 'aria-label': x ? `Score du chapitre : ${x.score} sur 100${moyenne ? `, ${moyenne}` : ''}` : 'Pas encore de score pour ce chapitre' },
    h('div', { class: 'rond-dessin' }, dessin(x?.score ?? null), x ? h('strong', {}, String(x.score)) : null), h('span', {}, x ? 'Score sur 100' : 'Pas encore de score'), moyenne ? h('span', {}, moyenne) : null);
}
