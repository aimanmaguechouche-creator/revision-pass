// La fenêtre « Cours de demain » de l'accueil (étape 15, point 14). Elle ne lit que ce qui est déjà là : aucun téléchargement d'avance, aucun
// appel à Gemini. La fiche proposée est celle de « Ajouter un cours » (chapitreVise), et son retour ramène à l'accueil.
import { chapitreVise } from '../domain/avance';
import { pageDePartie, ouvrirChapitre } from '../domain/cours';
import { estAnnule, vuDe, type Cours } from '../domain/emploi';
import { estAnatomie } from '../domain/methodeJ';
import { matiere } from '../domain/matieres';
import { texteHeure } from '../domain/plages';
import { ancreCours } from '../domain/routes';
import { trouverChapitre } from '../domain/chapitres';
import { chapitreMontre, chapitres } from '../services/cours';
import { emploi, tableau } from '../services/flashcards';
import { h } from './dom';
import { fenetreEtat } from './fenetreEtat';
import { partirLire } from './retourLecture';
import { couleurDe } from './tuile';

// Mes CM de demain : ni annulé, ni mineure.
export const cmDeDemain = (): Cours[] => emploi.du(tableau.aujourdhui() + 1).filter((c) => c.genre === 'cours' && !estAnnule(c)).sort((a, b) => a.debut - b.debut);

function fiche(c: Cours): HTMLElement {
  const v = vuDe(c);
  if (v.m && estAnatomie(v.m)) return h('p', { class: 'detail' }, 'La fiche arrive après le cours');
  const vise = chapitreVise(c, chapitres(), (m, n) => trouverChapitre(chapitres(), m, chapitreMontre(m, n)));
  if (!vise) return h('p', { class: 'detail' }, 'Pas de fiche trouvée');
  const href = ancreCours(vise.partie !== null ? pageDePartie(vise.chapitre, vise.partie) : ouvrirChapitre(vise.chapitre));
  const a = h('a', { class: 'bouton', href, 'data-fiche-demain': c.id }, 'Ouvrir la fiche');
  a.addEventListener('click', () => partirLire(href, { texte: 'Accueil', ancre: '#/accueil' }));
  return a;
}

export function fenetreDemain(fermer: () => void): HTMLElement {
  const l = cmDeDemain();
  return fenetreEtat('Cours de demain', 'demain', l.length ? l.map((c) => {
    const v = vuDe(c), m = v.m ? matiere(v.m)! : null;
    return h('div', { class: `rang rang-cm${v.m ? ` ${couleurDe(v.m)}` : ''}`, 'data-cm-demain': c.id }, h('i', { 'aria-hidden': 'true' }),
      h('span', {}, v.titre || m?.court || 'Cours', h('small', {}, `${texteHeure(c.debut)}${m ? `, ${m.court}` : ''}`)), fiche(c));
  }) : [h('p', { class: 'detail' }, 'Aucun cours demain.')], fermer);
}
