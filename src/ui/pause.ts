// La pause à l'écran (domain/pause.ts). Rien dans la base : les heures sont dans le stockage local (classe « jamais »). Ni son, ni notification.
// Ce qui est dessous n'est pas touché : à « Reprendre », la même carte est là. Le chrono des séances s'arrête (`enPause`, événement `pass-pause`).
import { accepter, aProposer, lireTravail, pasMaintenant, reste, travailler, type Travail } from '../domain/pause';
import { cleLocale } from '../services/espace';
import { h } from './dom';

const cle = (): string => cleLocale('pass.pause');
const lire = (): Travail | null => { try { return lireTravail(localStorage.getItem(cle())); } catch { return null; } };
function garder(t: Travail | null): void {
  try { if (t) localStorage.setItem(cle(), JSON.stringify(t)); else localStorage.removeItem(cle()); } catch { /* stockage refusé : pas de pause */ }
  montrer();
}
export const enPause = (): boolean => reste(lire(), Date.now()) !== null;
// Une carte, une question ou une relecture vient d'être enregistrée. `du` : quand la relecture a commencé ; `occupe` : elle commence.
export function signalerTravail(du: number | null = null, occupe = false): void { const au = Date.now(); garder(travailler(lire(), du ?? au, au, occupe)); }

let boite: HTMLElement | null = null;
let montree = '';
let arretee = false;
function montrer(): void {
  const t = lire(), maintenant = Date.now(), r = reste(t, maintenant);
  if ((r !== null) !== arretee) { arretee = r !== null; document.dispatchEvent(new Event('pass-pause')); }
  const etat = r !== null ? (r > 0 ? `pause ${Math.ceil(r / 60_000)}` : 'finie') : aProposer(t, maintenant) ? 'proposee' : '';
  if (etat === montree) return;
  montree = etat;
  boite?.remove();
  boite = null;
  if (!etat) return;
  const bouton = (texte: string, attr: string, classe: string, f: () => void): HTMLElement => {
    const b = h('button', { type: 'button', class: `bouton ${classe}`, [attr]: '' }, texte);
    b.addEventListener('click', f);
    return b;
  };
  if (etat === 'proposee') {
    boite = h('div', { class: 'pause-proposee', role: 'status', 'data-pause-proposee': '' }, h('p', {}, 'Tu travailles depuis 1 h 30.'),
      bouton('Pause de 15 min', 'data-pause-oui', 'accent', () => garder(accepter(lire() ?? t!, Date.now()))),
      bouton('Pas maintenant', 'data-pause-non', '', () => garder(pasMaintenant(lire() ?? t!, Date.now()))));
  } else {
    const min = etat === 'finie' ? 0 : Number(etat.slice(6));
    boite = h('div', { class: 'fenetre pause-voile', role: 'dialog', 'aria-label': 'Pause', 'data-pause': min ? 'en-cours' : 'finie' },
      h('div', { class: 'pause-carte' }, h('h2', {}, min ? 'Pause' : 'On reprend ?'), min ? h('p', { 'data-pause-reste': '' }, `Encore ${min} min`) : null,
        bouton('Reprendre', 'data-pause-reprendre', 'accent', () => garder(null))));
  }
  document.body.append(boite);
}
export function surveillerPause(): void {
  montrer();
  setInterval(montrer, 1000);
  document.addEventListener('visibilitychange', montrer);
}
