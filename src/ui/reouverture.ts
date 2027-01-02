// Réouverture après 10 minutes ou plus sans avoir vu le site : l'accueil (étape 15). Les règles sont dans domain/accueil.ts. Seule donnée : l'heure
// à laquelle j'ai vu le site pour la dernière fois, et s'il faut alors garder la page (`pass.depart`, propre à l'appareil, jamais sauvegardée).
import { ABSENCE_MS, pageGardee, revenirALAccueil } from '../domain/accueil';
import { brouillons } from '../services/brouillons';
import { cleLocale } from '../services/espace';

const CLE = cleLocale('pass.depart');
const BATTEMENT_MS = 30_000;

// La page reste : séance ou fiche ouverte (adresse), fenêtre ouverte, texte pas enregistré.
function garder(): boolean {
  if (pageGardee(location.hash)) return true;
  if ([...document.querySelectorAll<HTMLElement>('.fenetre:not(.pause-voile)')].some((f) => f.getClientRects().length > 0)) return true;
  if (location.hash.startsWith('#/flashcards') && Object.keys(brouillons()).length) return true;
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input[type="text"], input:not([type])')].some((x) => x.getClientRects().length > 0 && x.value !== x.defaultValue);
}
let vu = 0; // la dernière fois que le site était sous mes yeux
const noter = (quand: number): void => { try { localStorage.setItem(CLE, JSON.stringify({ t: quand, garder: garder() })); } catch { /* sans stockage : la même page */ } };

// Au démarrage : faut-il ouvrir sur l'accueil ?
export function aLOuverture(): boolean {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) ?? 'null') as { t?: unknown; garder?: unknown } | null;
    // L'app a été fermée : une fenêtre ouverte n'est plus là, mais la page où j'étais reste.
    return revenirALAccueil(typeof d?.t === 'number' ? d.t : null, Date.now(), d?.garder === true);
  } catch { return false; }
}

// App encore en mémoire : la même règle au retour, que l'iPad ait dit qu'elle partait ou non.
export function surveillerAbsence(): void {
  vu = Date.now();
  noter(vu);
  const revoir = (): void => {
    if (document.visibilityState !== 'visible') return;
    const t = Date.now();
    if (revenirALAccueil(vu, t, garder()) && location.hash !== '#/accueil') location.hash = '#/accueil';
    vu = t;
    noter(t);
  };
  const partir = (): void => { if (Date.now() - vu < ABSENCE_MS) { vu = Date.now(); noter(vu); } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') partir(); else revoir(); });
  window.addEventListener('pagehide', partir);
  window.addEventListener('pageshow', revoir);
  // Le battement ne renvoie jamais ailleurs : sous mes yeux, rien ne bouge. Seul un retour (les événements ci-dessus, ou une réouverture) le fait.
  setInterval(() => { if (document.visibilityState === 'visible') partir(); }, BATTEMENT_MS);
}
