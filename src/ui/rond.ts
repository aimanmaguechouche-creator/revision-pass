// Rond du score (docs/style.md) en petit : le trait fait le tour à 100. Sans score, il reste vide.
import { h } from './dom';

const NS = 'http://www.w3.org/2000/svg';
export const classeScore = (score: number): string => `score-${score < 40 ? 1 : score < 60 ? 2 : score < 80 ? 3 : 4}`;
export function rondMini(score: number | null, taille = 58, attrs: Record<string, string> = {}): HTMLElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 116 116');
  svg.setAttribute('aria-hidden', 'true');
  const TOUR = 2 * Math.PI * 53;
  for (const classe of ['rond-fond', ...(score !== null && score > 0 ? ['rond-trait'] : [])]) {
    const r = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ class: classe, cx: '58', cy: '58', r: '53', ...(classe === 'rond-trait' ? { 'stroke-dasharray': `${(TOUR * Math.min(100, score!)) / 100} ${TOUR}` } : {}) })) r.setAttribute(k, v);
    svg.append(r);
  }
  const el = h('span', { class: `rond-mini${score !== null ? ` ${classeScore(score)}` : ''}`, role: 'img', 'aria-label': score !== null ? `Score : ${score} sur 100` : 'Pas encore de score', ...attrs }, svg, score !== null ? h('strong', {}, String(score)) : null);
  el.style.setProperty('--t', `${taille}px`);
  return el;
}
