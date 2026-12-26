// Plein écran d'une activité (séance de flashcards ; plus tard les QCM) : la barre du bas disparaît, le contenu prend sa place. Réutilisable :
//   const plein = pleinEcran();      une fois, à la création de l'écran
//   plein.outils                     à mettre dans l'en-tête, à côté de la flèche de retour (le même élément à chaque dessin)
//   plein.ouvrir(id)                 l'activité `id` est à l'écran : nouvelle, elle commence sans la barre ; déjà connue, elle garde ce que j'ai choisi
//   plein.fermer()                   plus d'activité à l'écran (bilan, rien à faire) : la barre revient, le bouton s'en va
//   plein.nettoyer()                 écran quitté, quel que soit le chemin : la barre revient toujours
// Rien n'est enregistré. La mise en page suit la classe `sans-barre` de la coque (src/styles.css).
import { sauvegarde, surChangementBase } from '../services/donnees';
import { h } from './dom';
import { icone } from './icones';

const DOUBLE_APPUI_MS = 350;
export interface PleinEcran { outils: HTMLElement; ouvrir: (id: string) => void; fermer: () => void; nettoyer: () => void }

export function pleinEcran(): PleinEcran {
  let activite: string | null = null;
  let ouverte = false;
  let cachee = false;
  const bascule = h('button', { class: 'bouton icone', type: 'button', 'data-plein-ecran': '' });
  // Sauvegarde bloquée : son nuage rouge est dans la barre ; cachée, un petit nuage le remplace ici.
  const nuage = h('button', { class: 'bouton icone nuage-bloque', type: 'button', 'data-nuage-bloque': '' }, icone('CloudAlert', 20));
  const outils = h('div', { class: 'outils-plein-ecran' }, bascule, nuage);
  const dessiner = (): void => {
    const sans = ouverte && cachee;
    document.querySelector('.coque')?.classList.toggle('sans-barre', sans);
    const nom = sans ? 'Afficher la barre du bas' : 'Cacher la barre du bas';
    bascule.title = nom;
    bascule.setAttribute('aria-label', nom);
    bascule.dataset.pleinEcran = sans ? 'oui' : 'non';
    bascule.replaceChildren(icone(sans ? 'Minimize' : 'Maximize', 20));
    outils.hidden = !ouverte;
    const ind = sauvegarde.indicateur();
    nuage.hidden = !sans || ind.etat !== 'bloquee';
    nuage.title = ind.libelle;
    nuage.setAttribute('aria-label', `${ind.libelle.split(' — ')[0]} : afficher la barre du bas`);
  };
  bascule.addEventListener('click', () => { cachee = !cachee; dessiner(); });
  nuage.addEventListener('click', () => { cachee = false; dessiner(); });
  const arrets = [sauvegarde.surChangement(dessiner), surChangementBase(dessiner)];
  dessiner();
  return {
    outils,
    ouvrir: (id) => { if (id !== activite) { activite = id; cachee = true; } ouverte = true; dessiner(); },
    fermer: () => {
      if (ouverte && cachee) {
        const coque = document.querySelector('.coque');
        coque?.classList.add('barre-revient');
        setTimeout(() => coque?.classList.remove('barre-revient'), DOUBLE_APPUI_MS);
      }
      ouverte = false;
      dessiner();
    },
    nettoyer: () => { arrets.forEach((f) => f()); ouverte = false; dessiner(); },
  };
}
