// Plein écran d'une activité (séance de flashcards ; plus tard les QCM). Rien n'est enregistré : chaque activité commence en plein écran.
//   const plein = pleinEcran();             une fois, à la création de l'écran
//   plein.bouton                            à mettre dans l'en-tête, à côté de la flèche de retour (le même élément à chaque dessin)
//   plein.acces, ligneProgression(…)        tout en haut de l'écran, avant l'en-tête : bouton pour VoiceOver, et la fine ligne « 12 / 45 »
//   plein.ouvrir(id, { total, alertes })    l'activité `id` est à l'écran. `total` : l'en-tête aussi s'en va (une carte, une question) ; sinon seulement la
//                                           barre du bas, car les boutons de l'en-tête servent. `alertes` : ce que je dois voir (erreur, lecture seule…),
//                                           une clé chacune : une nouvelle fait tout revenir, jusqu'à ce qu'elle parte ou que je la cache moi-même.
//   plein.fermer()                          plus d'activité à l'écran (bilan, rien à faire) : tout revient, le bouton s'en va
//   plein.nettoyer()                        écran quitté, quel que soit le chemin : tout revient toujours
// L'en-tête et ce qui l'accompagne portent la classe `hors-plein-ecran`. Mise en page : classes `sans-barre` et `plein-total` de la coque (src/styles.css).
// Un double appui dans le vide (ni carte `data-sans-double-appui`, ni bouton), ou Échap, montre puis cache tout.
import { sauvegarde, surChangementBase } from '../services/donnees';
import { h } from './dom';
import { icone } from './icones';

export interface PleinEcran { bouton: HTMLElement; acces: HTMLElement; ouvrir: (id: string, o: { total: boolean; alertes: string[] }) => void; fermer: () => void; nettoyer: () => void }
const DOUBLE_APPUI_MS = 350;
const APPUI_COURT_MS = 250;
const BOUGE_PX = 12; // au-delà, le doigt a glissé
const PROCHE_PX = 44;
// Ce qui n'est pas du vide : rien n'y compte pour un double appui.
const PAS_VIDE = 'a, button, input, select, textarea, label, summary, [role="button"], [data-sans-double-appui], .nav, .fenetre, .voile, .panneau-sauvegarde';

// « 12 / 45 » et l'avancée, tout en haut. `lu` : ce que dit VoiceOver.
export function ligneProgression(texte: string, lu: string, part: number): HTMLElement {
  const trait = h('span', {});
  trait.style.width = `${Math.max(0, Math.min(1, part)) * 100}%`;
  return h('div', { class: 'ligne-progression', role: 'img', 'aria-label': lu, 'data-ligne-progression': '' }, h('span', {}, texte), h('span', { class: 'ligne-trait' }, trait));
}

export function pleinEcran(): PleinEcran {
  const coque = document.querySelector<HTMLElement>('.coque')!;
  let activite: string | null = null;
  let ouverte = false;
  let plein = false; // mon choix, gardé jusqu'à la fin de l'activité
  let total = false;
  let alertes: string[] = [];
  let ecartees: string[] = []; // alertes que j'ai cachées moi-même
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const bascule = h('button', { class: 'bouton icone', type: 'button', 'data-plein-ecran': '' });
  const acces = h('button', { class: 'cache acces-boutons', type: 'button', 'data-afficher-boutons': '' }, 'Afficher les boutons');

  const actives = (): string[] => [...alertes, ...(sauvegarde.indicateur().etat === 'bloquee' ? ['sauvegarde'] : [])];
  const cache = (): boolean => ouverte && plein && !actives().some((a) => !ecartees.includes(a));
  const dessiner = (): void => {
    ecartees = ecartees.filter((a) => actives().includes(a));
    const sans = cache();
    // L'écran change de forme sous mon doigt (double appui, alerte, dernière carte) : l'appui d'après ne touche rien. Pas à l'ouverture.
    if (coque.classList.contains('en-activite') && (coque.classList.contains('sans-barre') !== sans || coque.classList.contains('plein-total') !== (sans && total))) figer();
    coque.classList.toggle('en-activite', ouverte);
    coque.classList.toggle('sans-barre', sans);
    coque.classList.toggle('plein-total', sans && total);
    const nom = sans ? 'Afficher la barre du bas' : total ? 'Passer en plein écran' : 'Cacher la barre du bas';
    bascule.title = nom;
    bascule.setAttribute('aria-label', nom);
    bascule.dataset.pleinEcran = sans ? 'oui' : 'non';
    bascule.replaceChildren(icone(sans ? 'Minimize' : 'Maximize', 20));
    bascule.hidden = !ouverte;
    acces.hidden = !(sans && total);
  };
  const figer = (): void => {
    coque.classList.add('figee');
    clearTimeout(minuteur);
    minuteur = setTimeout(() => coque.classList.remove('figee'), DOUBLE_APPUI_MS);
  };
  const basculer = (): void => {
    if (cache()) plein = false; else { plein = true; ecartees = actives(); }
    dessiner();
  };
  bascule.addEventListener('click', basculer);
  acces.addEventListener('click', () => { basculer(); bascule.focus(); });

  // Vrai double appui : deux appuis courts, rapprochés dans le temps et sur l'écran, tous les deux dans le vide.
  let debut: { x: number; y: number; t: number; id: number } | null = null;
  let premier: { x: number; y: number; t: number } | null = null;
  let vide = -Infinity; // heure du dernier appui, s'il a commencé dans le vide
  const loin = (a: { x: number; y: number }, e: PointerEvent, px: number): boolean => Math.hypot(a.x - e.clientX, a.y - e.clientY) > px;
  const oublier = (): void => { debut = premier = null; };
  const surAppui = (e: PointerEvent): void => {
    vide = -Infinity;
    if (!ouverte || !total || !e.isPrimary || e.button !== 0 || coque.classList.contains('figee')) return oublier();
    const sur = (e.target as Element).closest<HTMLElement>(PAS_VIDE);
    if (!sur || sur.dataset.sansDoubleAppui === 'entre') vide = e.timeStamp; // « entre » : l'espace entre des boutons serrés, ni double appui ni bouton
    if (sur) return oublier();
    debut = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
  };
  const surLever = (e: PointerEvent): void => {
    const d = debut;
    debut = null;
    if (!d || d.id !== e.pointerId || e.timeStamp - d.t > APPUI_COURT_MS || loin(d, e, BOUGE_PX)) { premier = null; return; }
    if (premier && d.t - premier.t < DOUBLE_APPUI_MS && !loin(premier, e, PROCHE_PX)) { oublier(); basculer(); } else premier = d;
  };
  // Safari donne à un bouton proche un appui tombé juste à côté : entre deux niveaux, une carte serait notée sans que je le veuille.
  const surClic = (e: MouseEvent): void => { if (e.timeStamp - vide < 1000 && (e.target as Element).closest(PAS_VIDE)) { e.preventDefault(); e.stopPropagation(); } };
  const surTouche = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !e.repeat && !e.defaultPrevented && ouverte && total && !document.querySelector('.panneau-sauvegarde:not([hidden])')) basculer(); };
  coque.addEventListener('pointerdown', surAppui);
  coque.addEventListener('pointerup', surLever);
  coque.addEventListener('pointercancel', oublier);
  coque.addEventListener('click', surClic, true);
  window.addEventListener('keydown', surTouche);

  const arrets = [sauvegarde.surChangement(dessiner), surChangementBase(dessiner)];
  dessiner();
  return {
    bouton: bascule,
    acces,
    ouvrir: (id, o) => {
      if (id !== activite) { activite = id; plein = true; ecartees = []; }
      ouverte = true;
      total = o.total;
      alertes = o.alertes;
      dessiner();
    },
    fermer: () => {
      ouverte = false;
      dessiner();
    },
    nettoyer: () => {
      arrets.forEach((f) => f());
      coque.removeEventListener('pointerdown', surAppui);
      coque.removeEventListener('pointerup', surLever);
      coque.removeEventListener('pointercancel', oublier);
      coque.removeEventListener('click', surClic, true);
      window.removeEventListener('keydown', surTouche);
      ouverte = false;
      dessiner();
    },
  };
}
