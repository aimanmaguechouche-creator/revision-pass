// Onglet Planning : « Jour de repos » (étape 13, cahier 10.5), de 1 à 7 jours de suite, n'importe quand jusqu'au 18 avril. Enregistré dans
// « journee:<date> » ; ce qui change se calcule dans domain/repos.ts et services/tableau.ts, rien ici.
import { DERNIER_TOUR, jourSemaine } from '../domain/methodeJ';
import { blocDe, changerRepos, REPOS_MAX, type ChangementRepos } from '../domain/repos';
import { dateLisible, isoDe, jourDe, vacancesLe } from '../domain/revision';
import { texteDuree } from '../domain/tableau';
import { base } from '../services/donnees';
import { laJournee, modifierRepos, tableau } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { champDate } from './heure';
import { enregistrement, messageAnnulable } from './enregistre';
import { icone } from './icones';

let choix: { de: string; a: string; remplace: number[] } | null = null; // formulaire ouvert, gardé tant que l'app est ouverte ; `remplace` : le repos que je modifie
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const majuscule = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());
const estRepos = (jour: number): boolean => !!laJournee(jour).repos;
// « samedi 16 janvier », « samedi 16 et dimanche 17 janvier », « du jeudi 14 au dimanche 17 janvier ».
function texteJours(l: number[]): string {
  const [de, a] = [l[0]!, l.at(-1)!];
  if (de === a) return dateLisible(de);
  const court = dateLisible(de, { month: 'long' }) === dateLisible(a, { month: 'long' }) ? dateLisible(de, { weekday: 'long', day: 'numeric' }) : dateLisible(de);
  return a === de + 1 ? `${court} et ${dateLisible(a)}` : `du ${court} au ${dateLisible(a)}`;
}
// Au départ : le prochain week-end qui n'est pas déjà en repos (ou celui en cours, le samedi).
function weekend(): { de: string; a: string } {
  const auj = tableau.aujourdhui();
  let samedi = auj + ((5 - jourSemaine(auj) + 7) % 7);
  while (samedi + 7 < DERNIER_TOUR && estRepos(samedi) && estRepos(samedi + 1)) samedi += 7;
  const de = Math.min(samedi, DERNIER_TOUR - 1);
  return { de: isoDe(de < auj ? auj : de), a: isoDe(Math.min(samedi + 1, DERNIER_TOUR - 1)) };
}

export const fermerChoixRepos = (): void => { choix = null; };
export const titreChoixRepos = (): string => (choix?.remplace.length ? 'Modifier le repos' : 'Jour de repos');
// `avant` : ferme toute autre petite fenêtre (planning.ts).
export function boutonRepos(redessine: () => void, avant: () => void): HTMLElement {
  return bouton('Jour de repos', () => { avant(); choix = { ...weekend(), remplace: [] }; redessine(); }, 'petit', { 'data-repos': '', disabled: base.lectureSeule !== null || tableau.aujourdhui() >= DERNIER_TOUR });
}
// Ce que le repos change, dit avant de valider.
function annonce(c: ChangementRepos, choisis: number): string[] {
  if (c.erreur === 'ordre') return ['Le dernier jour doit être le même jour que le premier, ou après.'];
  if (c.erreur === 'dates') return ['Choisis des jours entre aujourd\'hui et le 18 avril.'];
  if (c.erreur === 'long') return [`${REPOS_MAX} jours de repos de suite au plus : cela en ferait ${c.bloc.length}${c.bloc.length > choisis ? ', avec le repos juste à côté' : ''}.`];
  const v = tableau.lesVacances(), auj = tableau.aujourdhui();
  const utiles = c.bloc.filter((d) => d >= auj && !vacancesLe(d, v));
  if (!utiles.length) return ['Ces jours-là, c\'est déjà les vacances : rien n\'y est obligatoire.'];
  const { j, renforts, minutes } = tableau.prevusLe(utiles);
  const apres = tableau.apresRepos(utiles, c.non), veille = c.bloc[0]! - 1, n = j + renforts;
  const quoi = `${majuscule(texteJours(utiles))}${c.bloc.length > choisis ? ' (avec le repos juste à côté)' : ''} : ${n ? `${[j ? `${j} J` : '', renforts ? pluriel(renforts, 'renfort') : ''].filter(Boolean).join(' et ')} ${n > 1 ? 'prévus' : 'prévu'}, ${texteDuree(minutes)} en tout.` : 'aucun J ni renfort prévu pour l\'instant.'}`;
  const suite = apres === null ? 'ne sera plus proposé : à partir du 19 avril, il n\'y a plus de J.' : `passera au ${dateLisible(apres)}, premier jour travaillé, puis aux jours suivants.`;
  const prend = veille >= auj && !vacancesLe(veille, v) && !vacancesLe(c.bloc[0]!, v); // un jour de vacances n'est pas un jour de repos : la veille n'avance rien
  const cm = utiles.some((d) => tableau.cmPossible(d));
  return [
    quoi,
    n ? (prend ? `Le ${dateLisible(veille, { weekday: 'long' })} en prendra ce qui tient dans tes plages${c.bloc.length > 2 ? ' (2 jours d\'avance au plus)' : ''} ; le reste ${suite}` : `Tout ${suite}`) : '',
    cm ? `Si tu as des CM ${utiles.length > 1 ? 'ces jours-là' : 'ce jour-là'}, ajoute-les normalement : leurs J0 ${apres === null ? 'resteront à faire à partir du 19 avril.' : `passeront en premier le ${dateLisible(apres)}, premier jour travaillé.`}` : '',
    c.non.length ? `Plus en repos : ${c.non.at(-1)! - c.non[0]! === c.non.length - 1 ? texteJours(c.non) : c.non.map((d) => dateLisible(d)).join(', ')}.` : '',
    'Aucune date de J ne change.',
  ].filter(Boolean);
}
export function vueChoixRepos(redessine: () => void): HTMLElement | null {
  if (!choix) return null;
  const o = choix, auj = tableau.aujourdhui();
  if ((jourDe(o.de) ?? auj) < auj) o.de = isoDe(auj); // resté ouvert d'un jour à l'autre
  const [de, a] = [jourDe(o.de), jourDe(o.a)];
  const c: ChangementRepos = de === null || a === null ? { bloc: [], oui: [], non: [], erreur: 'dates' } : changerRepos({ de, a, auj, estRepos, remplace: o.remplace });
  const date = (nom: string, valeur: string, poser: (iso: string) => void): HTMLElement => {
    const x = champDate({ class: 'champ petit', value: valeur, min: isoDe(auj), max: isoDe(DERNIER_TOUR - 1), 'aria-label': nom });
    x.addEventListener('change', () => { poser(x.value); x.blur(); redessine(); });
    const jour = jourDe(valeur);
    return h('div', { class: 'champ-ligne' }, h('span', { class: 'champ-nom' }, nom), h('span', { class: 'champ-valeur' }, x, jour === null ? null : h('span', { class: 'detail' }, dateLisible(jour))));
  };
  const valider = async (): Promise<void> => {
    const { bloc, oui, non } = c;
    if (oui.length + non.length && !(await enregistrement(modifierRepos(oui, non), 'planning'))) return;
    if (choix === o) choix = null;
    redessine();
    if (oui.length + non.length) messageAnnulable(`Jour de repos : ${texteJours(bloc.filter((d) => d >= auj))}`, () => modifierRepos(non, oui).then(redessine));
  };
  return h('section', { class: 'encadre formulaire', 'data-formulaire-repos': '', 'aria-label': 'Jour de repos' },
    // Le dernier jour suit le premier quand ils ne vont plus ensemble.
    date('Premier jour', o.de, (iso) => { o.de = iso; const d = jourDe(iso), fin = jourDe(o.a); if (d !== null && (fin === null || fin < d || fin - d >= REPOS_MAX)) o.a = iso; }),
    date('Dernier jour', o.a, (iso) => { o.a = iso; }),
    h('div', { 'data-annonce-repos': c.erreur ?? '', role: 'status' }, ...annonce(c, de === null || a === null ? 0 : a - de + 1).map((t) => h('p', { class: c.erreur ? 'message alerte-texte' : 'detail' }, t))),
    h('div', { class: 'actions' }, bouton('Valider le repos', valider, 'accent', { 'data-valider-repos': '', disabled: !!c.erreur || base.lectureSeule !== null }), bouton('Fermer', () => { choix = null; redessine(); })));
}
// Les repos choisis, celui d'aujourd'hui compris : les jours qui se suivent ensemble, avec un seul bouton pour annuler. Un jour déjà passé reste un jour de repos.
export function vueRepos(redessine: () => void, avant: () => void): HTMLElement[] {
  const auj = tableau.aujourdhui(), blocs: number[][] = [];
  for (let d = auj; d < DERNIER_TOUR; d++) if (estRepos(d)) { const l = blocDe(d, estRepos).filter((x) => x >= auj); blocs.push(l); d = l.at(-1)!; }
  return blocs.map((jours) => {
    const annuler = async (): Promise<void> => {
      if (!(await enregistrement(modifierRepos([], jours), 'planning'))) return;
      choix = null; // resté ouvert, « Valider le repos » le remettrait
      redessine();
      messageAnnulable('Repos annulé', () => modifierRepos(jours, []).then(redessine));
    };
    const jusque = jours.length === 1 ? '' : jours.length === 2 ? ' ni demain' : `, ni jusqu'au ${dateLisible(jours.at(-1)!)} compris`;
    const actions = h('div', { class: 'actions' }, bouton('Annuler le repos', annuler, 'petit', { 'data-annuler-repos': '', 'aria-label': `Annuler le repos : ${texteJours(jours)}`, ...verrou() }),
      bouton('Modifier', () => { avant(); choix = { de: isoDe(jours[0]!), a: isoDe(jours.at(-1)!), remplace: jours }; redessine(); }, 'petit', { 'data-modifier-repos': '', 'aria-label': `Modifier le repos : ${texteJours(jours)}`, ...verrou() }));
    return jours.includes(auj) ? grandRepos({ 'data-jour-repos': String(jours.length) }, `Rien à faire aujourd'hui${jusque}. Ce que tu fais quand même compte.`, actions)
      : h('div', { class: 'message-court', 'data-repos-prevu': String(jours.length) }, icone('Moon', 18), h('span', {}, h('strong', {}, 'Jour de repos prévu'), ` : ${texteJours(jours)}.`), actions);
  });
}
// Le grand bloc d'un jour de repos : une lune, « Rien n'est prévu », et ce qu'on peut en faire.
export const grandRepos = (attrs: Record<string, string>, texte: string | null, actions: HTMLElement | null): HTMLElement => h('div', { class: 'grand-bloc grand-repos', ...attrs },
  h('span', { class: 'lune', 'aria-hidden': 'true' }, icone('Moon', 40)), h('h3', {}, 'Jour de repos'), h('p', { class: 'grand-repos-rien' }, 'Rien n\'est prévu'), texte ? h('p', { class: 'detail' }, texte) : null, actions);
