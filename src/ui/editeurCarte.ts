// Modifier une carte : le même formulaire dans la liste des cartes et pendant une séance. Le texte tapé est gardé à chaque frappe
// (`brouillons`) jusqu'à « Enregistrer » ou « Annuler ».
import type { Carte } from '../domain/flashcards';
import { brouillons, garderBrouillon } from '../services/brouillons';
import { cartesDe, modifierCarte } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';

export function editeurCarte(c: Carte, o: { principal?: boolean; fin: (enregistree: boolean) => void; changee: () => void }): { noeuds: HTMLElement[]; focus: () => void } {
  const brouillon = brouillons()[c.id];
  const recto = h('textarea', { class: 'champ zone-carte', rows: '2', 'aria-label': 'Question', 'data-champ-recto': '' });
  const verso = h('textarea', { class: 'champ zone-carte', rows: '4', 'aria-label': 'Réponse', 'data-champ-verso': '' });
  recto.value = brouillon?.recto ?? c.recto;
  verso.value = brouillon?.verso ?? c.verso;
  const garder = (): void => garderBrouillon(c.id, recto.value === c.recto && verso.value === c.verso ? null : { matiere: c.matiere, chapitre: c.chapitre, recto: recto.value, verso: verso.value, de: brouillon?.de ?? { recto: c.recto, verso: c.verso } });
  for (const x of [recto, verso]) x.addEventListener('input', garder);
  const etat = h('p', { class: 'message', role: 'status' }, brouillon ? 'Texte pas encore enregistré.' : '');
  const changee = brouillon?.de && (brouillon.de.recto !== c.recto || brouillon.de.verso !== c.verso)
    ? h('div', { class: 'message alerte-texte', 'data-carte-changee': '' }, 'Cette carte a changé entre-temps (autre appareil ou restauration). « Enregistrer » remplacera ce texte par le tien :', h('div', {}, c.recto), h('div', {}, c.verso)) : null;
  const fin = (enregistree: boolean): void => { garderBrouillon(c.id, null); o.fin(enregistree); };
  return {
    focus: () => recto.focus(),
    noeuds: [h('label', { class: 'detail' }, 'Question', recto), h('label', { class: 'detail' }, 'Réponse', verso),
      h('p', { class: 'detail' }, `Une formule s'écrit entre deux signes $.${c.signe ? ' « Enregistrer », même sans rien changer, valide la carte.' : ''}`), ...(changee ? [changee] : []), etat,
      h('div', { class: 'actions' }, bouton('Enregistrer', async () => {
        if (!recto.value.trim() || !verso.value.trim()) { etat.textContent = 'La question et la réponse ne peuvent pas être vides.'; return; }
        // Changée ailleurs pendant que j'écrivais (l'écran a attendu) : je suis prévenu avant de la remplacer.
        const actuelle = cartesDe(c.matiere, c.chapitre).find((x) => x.id === c.id);
        if (actuelle && (actuelle.recto !== c.recto || actuelle.verso !== c.verso)) { o.changee(); return; }
        await modifierCarte(c.id, recto.value.trim(), verso.value.trim());
        fin(true);
      }, o.principal ? 'principal' : 'accent petit', { 'data-enregistrer-carte': '' }), bouton('Annuler', () => fin(false), o.principal ? '' : 'petit', { 'data-annuler-carte': '' }))],
  };
}
