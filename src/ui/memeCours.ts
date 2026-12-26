// Deux fiches d'années différentes, du même numéro ou au titre proche (domain/memeCours.ts) : le site ne les mélange pas si leurs titres ne correspondent
// pas. Ici, je peux dire « C'est le même cours », ou l'annuler. Toucher un bouton n'écrit que ce choix.
import { ficheDe, type AutreFiche, type Chapitre } from '../domain/chapitres';
import { ANNEE_COURANTE, ANNEE_PRECEDENTE } from '../domain/matieres';
import { ancreCours } from '../domain/routes';
import { chapitres } from '../services/cours';
import { direMemeCours, enGeneration, surChangementFlashcards } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { enSavoirPlus } from './savoirPlus';

function contenu(c: Chapitre, plus: { ouvert: boolean }, fermer: () => void): HTMLElement | null {
  const occupe = enGeneration(c);
  const attendre = occupe ? h('p', { class: 'detail', 'data-attendre-generation': '' }, 'Des flashcards sont en cours de génération pour l\'une de ces deux fiches : ce bouton revient à la fin.') : null;
  const choisir = (avec: AutreFiche | null) => () => enregistrement(direMemeCours(c, avec), 'même cours');
  const voir = (x: AutreFiche): HTMLElement => h('a', { class: 'lien', href: ancreCours({ vue: 'chapitre', matiere: c.matiere, chapitre: x.numero, fichier: null, page: 1 }), 'data-voir-jumeau': '' }, x.titre);
  const ancienneDe = (x: AutreFiche): string => (x.edition === ANNEE_COURANTE ? c.document.edition : x.edition);
  const j = c.jumeau;
  if (j) return h('section', { class: 'bloc-version', 'data-jumeau': String(j.numero), 'data-doute': String(j.doute) },
    h('p', {}, h('strong', {}, `Il y a deux fiches n° ${ficheDe(c)}.`), ` L'autre (${j.edition}) : `,
      voir(j)),
    h('div', { class: 'actions' }, bouton('C\'est le même cours', choisir(j), '', { 'data-meme-cours': '', disabled: occupe })), attendre,
    enSavoirPlus(plus, j.doute
      ? 'Leurs titres se ressemblent, mais le site n\'est pas sûr que ce soit le même cours. Dans le doute, il ne les mélange pas : chacune a ses cartes et sa progression.'
      : 'Leurs titres sont différents : le site en fait deux cours, chacun avec ses cartes et sa progression.',
    `À toucher seulement si c'est le même cours : la fiche ${ANNEE_COURANTE} actualise alors celle de ${ancienneDe(j)}, partie par partie, avec les mêmes cartes et la même progression. Tu pourras l'annuler.`));
  const p = c.proche;
  if (p) {
    const autre = chapitres().find((x) => x.matiere === c.matiere && x.numero === p.numero);
    return h('section', { class: 'bloc-version', 'data-proche': String(p.numero) },
      h('p', {}, h('strong', {}, 'Une autre fiche a un titre proche'), autre ? ` (n° ${ficheDe(autre)}, ${p.edition}) : ` : ` (${p.edition}) : `, voir(p)),
      h('div', { class: 'actions' }, bouton('C\'est le même cours', choisir(p), '', { 'data-meme-cours': '', disabled: occupe })), attendre,
      enSavoirPlus(plus, 'Le site n\'est pas sûr que ce soit le même cours : il ne les mélange pas, chacune a ses cartes et sa progression.', `À toucher seulement si c'est le même cours : la fiche ${ANNEE_COURANTE} remplace alors celle de ${ancienneDe(p)}, partie par partie, avec les mêmes cartes et la même progression. Tu pourras l'annuler.`));
  }
  const r = c.memeCours;
  if (!r) return null;
  const nom = (titre: string | null, annee: string): string => (titre === null ? `la fiche ${annee}, qui n'est plus dans le site` : `« ${titre} » (${annee})`);
  return h('section', { class: 'bloc-version', 'data-cours-reunis': '' },
    h('p', { class: 'detail' }, `Tu as dit que c'est le même cours : ${nom(r.avant, c.choix?.versions.find((v) => v.version !== ANNEE_COURANTE)?.version ?? ANNEE_PRECEDENTE)} et ${nom(r.neufs, ANNEE_COURANTE)}.`),
    h('div', { class: 'actions' }, bouton('Annuler : ce n\'est pas le même cours', () => { fermer(); choisir(null)(); }, 'petit', { 'data-pas-meme-cours': '', disabled: occupe })), attendre,
    h('p', { class: 'detail' }, 'Si tu annules, chaque fiche retrouve les cartes faites sur ses propres pages, avec leur niveau et leurs dates.'),
    h('p', { class: 'detail', 'data-avis-reunis': '' }, 'Si tu as généré ou refait des flashcards entre-temps, regarde les cartes de chaque fiche après avoir annulé : une notion commune peut n\'avoir de carte que dans l\'une des deux. Les cartes remplacées par « Refaire les cartes » restent 30 jours dans la corbeille.'));
}
// `fermer` : ferme « Options », où se trouve l'annulation ; la page montre alors les deux fiches. Le bouton suit la génération en cours : le reste de la page n'est pas redessiné.
export function blocMemeCours(c: Chapitre, fermer: () => void): { element: HTMLElement; nettoyer: () => void } | null {
  const plus = { ouvert: false };
  const element = contenu(c, plus, fermer);
  if (!element) return null;
  const zone = h('div', {}, element);
  let avant = enGeneration(c);
  return { element: zone, nettoyer: surChangementFlashcards(() => {
    if (enGeneration(c) === avant) return;
    avant = !avant;
    zone.replaceChildren(contenu(c, plus, fermer)!);
  }) };
}
