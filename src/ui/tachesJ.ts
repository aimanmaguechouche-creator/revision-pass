// Les deux morceaux d'un J qui a des questions (étape 7) : ses flashcards, puis ses QCM. Les mêmes dans la séance du J et dans sa fiche.
import { texteJeu } from '../domain/choixJ';
import { idJ, type Entree } from '../domain/methodeJ';
import { attendQcm, type Seance } from '../domain/seance';
import type { Question } from '../domain/questions';
import { revision, tableau } from '../services/flashcards';
import { qcmDuJ } from '../services/qcm';
import { h } from './dom';
import { icone } from './icones';

const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const tache = (nom: string, sous: string, fait: boolean, attrs: Record<string, string>, droite: HTMLElement | null = null): HTMLElement =>
  h('div', { class: `tache${fait ? ' fait' : ''}`, ...attrs }, h('div', { class: 'tache-textes' }, h('b', {}, nom), h('span', { class: 'detail' }, sous)), fait ? h('span', { class: 'tache-fait' }, icone('Check', 18), 'Fait') : droite);
const QUI = 'Le site choisit les questions\u00a0: aucune liste où piocher. À la fin, la note puis ton ressenti.';
const jeuTexte = (l: readonly Question[], environ: boolean): string => `${environ ? 'environ ' : ''}${pluriel(l.length, 'question')}\u00a0: ${texteJeu(l)}`;
// J ouvert : ce qui est fait et ce qui reste. `null` : pas de question dans ce J.
export function tachesOuvertes(s: Seance, droite: HTMLElement | null = null): HTMLElement | null {
  const { jeu, qcm, commencees } = qcmDuJ.etat(s);
  if (!jeu.length && !qcm) return null;
  const cartes = s.tous?.length ?? 0, fini = attendQcm(s);
  return h('div', { class: 'taches', 'data-taches-j': '' },
    cartes || !fini ? tache('Flashcards', pluriel(cartes, 'carte'), fini, { 'data-tache': 'cartes' }) : null,
    tache('QCM', `${jeuTexte(jeu, false)}${commencees ? `, ${commencees} avec une réponse` : ''}`, !!qcm && qcm.fin !== null, { 'data-tache': 'qcm' }, droite),
    h('p', { class: 'detail' }, QUI));
}
// Dans la fiche du J, avant ou pendant. Renfort, ou J sans question : rien, la fiche est celle d'avant.
export function tachesDuJ(e: Entree): HTMLElement | null {
  if (e.renfort) return null;
  const s = revision.seanceJ(idJ(e.ligne.id, e.r))?.seance;
  if (s) return s.qs?.length ? tachesOuvertes(s) : null;
  const l = tableau.questionsPrevues(e), cartes = tableau.cartesDe(e.ligne).length;
  return l.length ? h('div', { class: 'taches', 'data-taches-j': '' }, cartes ? tache('Flashcards', pluriel(cartes, 'carte'), false, { 'data-tache': 'cartes' }) : null, tache('QCM', jeuTexte(l, true), false, { 'data-tache': 'qcm' }), h('p', { class: 'detail' }, QUI)) : null;
}
// « environ 13 questions », ou le nombre exact une fois le J commencé.
export function nbQuestions(e: Entree): string | null {
  if (e.renfort) return null;
  const s = revision.seanceJ(idJ(e.ligne.id, e.r))?.seance, n = s ? s.qs?.length ?? 0 : tableau.questionsPrevues(e).length;
  return n ? `${s ? '' : 'environ '}${pluriel(n, 'question')}` : null;
}
