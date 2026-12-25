// Onglet Planning : « Jour de repos » (étape 13, cahier 10.5), un samedi, un dimanche ou les deux. Enregistré dans « journee:<date> » ; rien n'est calculé ici.
import { DERNIER_TOUR, jourSemaine } from '../domain/methodeJ';
import { estRepos } from '../domain/plages';
import { dateLisible, vacancesLe } from '../domain/revision';
import { texteDuree } from '../domain/tableau';
import { base } from '../services/donnees';
import { laJournee, modifierRepos, tableau } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement, messageAnnulable } from './enregistre';

const SEMAINES = 16; // week-ends proposés
let choix: { samedi: number; jours: number[] } | null = null; // formulaire ouvert, gardé tant que l'app est ouverte
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const semaine = (jour: number): string => dateLisible(jour, { weekday: 'long' });
const samediDe = (jour: number): number => jour - jourSemaine(jour) + 5;
// « samedi 16 janvier », « samedi 16 et dimanche 17 janvier ».
const texteJours = (l: number[]): string => l.map((d, i) => dateLisible(d, i < l.length - 1 && dateLisible(d, { month: 'long' }) === dateLisible(l.at(-1)!, { month: 'long' }) ? { weekday: 'long', day: 'numeric' } : undefined)).join(' et ');
const majuscule = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());
const choisis = (samedi: number): number[] => [samedi, samedi + 1].filter((d) => d >= tableau.aujourdhui() && estRepos(d, laJournee(d)));

export function boutonRepos(redessine: () => void): HTMLElement {
  return bouton('Jour de repos', () => {
    const samedi = samediDe(tableau.aujourdhui());
    choix ??= { samedi, jours: choisis(samedi) };
    redessine();
  }, 'petit', { 'data-repos': '', ...verrou() });
}
// Ce que le repos change, dit avant de valider.
function annonce(jours: number[]): string[] {
  const v = tableau.lesVacances(), auj = tableau.aujourdhui();
  const utiles = jours.filter((d) => !vacancesLe(d, v));
  if (!utiles.length) return ['Ces jours-là, c\'est déjà les vacances : rien n\'y est obligatoire.'];
  const { j, renforts, minutes } = tableau.prevusLe(utiles);
  if (!j && !renforts) return [`${majuscule(texteJours(utiles))} : aucun J ni renfort prévu pour l'instant.`];
  const veille = utiles[0]! - 1, apres = tableau.apresRepos(utiles);
  const quoi = `${majuscule(texteJours(utiles))} : ${[j ? `${j} J` : '', renforts ? pluriel(renforts, 'renfort') : ''].filter(Boolean).join(' et ')} ${j + renforts > 1 ? 'prévus' : 'prévu'}, ${texteDuree(minutes)} en tout.`;
  const prend = veille >= auj && !vacancesLe(veille, v);
  const suite = apres === null ? 'ne sera plus proposé : à partir du 19 avril, il n\'y a plus de J.' : `passera au ${dateLisible(apres)}, premier jour travaillé, puis aux jours suivants.`;
  return [quoi, prend ? `Le ${semaine(veille)} en prendra ce qui tient dans tes plages ; le reste ${suite}` : `Tout ${suite}`, 'Aucune date de J ne change.'];
}
export function vueChoixRepos(redessine: () => void): HTMLElement | null {
  if (!choix) return null;
  const o = choix, auj = tableau.aujourdhui(), premier = samediDe(auj);
  if (o.samedi < premier) Object.assign(o, { samedi: premier, jours: choisis(premier) }); // resté ouvert d'une semaine à l'autre
  o.jours = o.jours.filter((d) => d >= auj);
  const quand = h('select', { class: 'champ petit', 'aria-label': 'Week-end' }, ...Array.from({ length: SEMAINES }, (_, k) => premier + 7 * k).filter((d) => d === premier || d < DERNIER_TOUR)
    .map((d) => h('option', { value: String(d), selected: d === o.samedi }, `Week-end du ${dateLisible(d, { day: 'numeric' })} et ${dateLisible(d + 1, { day: 'numeric', month: 'long' })}`)));
  quand.addEventListener('change', () => { o.samedi = Number(quand.value); o.jours = choisis(o.samedi); quand.blur(); redessine(); });
  const cases = [o.samedi, o.samedi + 1].map((d) => {
    const x = h('input', { type: 'checkbox', checked: o.jours.includes(d), disabled: d < auj, 'data-repos-jour': d === o.samedi ? 'samedi' : 'dimanche' });
    x.addEventListener('change', () => { o.jours = [...o.jours.filter((y) => y !== d), ...(x.checked ? [d] : [])].sort((a, b) => a - b); x.blur(); redessine(); });
    return h('label', {}, x, ` ${majuscule(semaine(d))}`);
  });
  const deja = choisis(o.samedi);
  const valider = async (): Promise<void> => {
    const jours = [...o.jours], retires = deja.filter((d) => !jours.includes(d)), neufs = jours.filter((d) => !deja.includes(d));
    if (!(await enregistrement(modifierRepos(neufs, retires), 'planning'))) return;
    if (choix === o) choix = null;
    redessine();
    if (neufs.length + retires.length) messageAnnulable(`Jour de repos : ${texteJours(jours)}`, () => modifierRepos(retires, neufs).then(redessine));
  };
  return h('section', { class: 'encadre formulaire', 'data-formulaire-repos': '', 'aria-label': 'Jour de repos' }, h('h3', { class: 'sous-groupe' }, 'Jour de repos'),
    h('div', { class: 'actions' }, quand, h('span', { class: 'jours-cours' }, ...cases)),
    h('div', { 'data-annonce-repos': '', role: 'status' }, ...(o.jours.length ? annonce(o.jours) : ['Choisis samedi, dimanche ou les deux.']).map((t) => h('p', { class: 'detail' }, t))),
    h('div', { class: 'actions' }, bouton('Valider le repos', valider, 'accent', { 'data-valider-repos': '', disabled: !o.jours.length || base.lectureSeule !== null }), bouton('Fermer', () => { choix = null; redessine(); })));
}
// Les repos choisis, celui d'aujourd'hui compris, chacun avec son bouton pour l'annuler. Un jour déjà passé reste un jour de repos.
export function vueRepos(redessine: () => void): HTMLElement[] {
  const auj = tableau.aujourdhui(), premier = samediDe(auj);
  return Array.from({ length: SEMAINES }, (_, k) => choisis(premier + 7 * k)).filter((l) => l.length).map((jours) => {
    const maintenant = jours.includes(auj);
    const annuler = async (): Promise<void> => {
      if (!(await enregistrement(modifierRepos([], jours), 'planning'))) return;
      choix = null; // resté ouvert, « Valider le repos » le remettrait
      redessine();
      messageAnnulable('Repos annulé', () => modifierRepos(jours, []).then(redessine));
    };
    return h('div', { class: 'encadre', [maintenant ? 'data-jour-repos' : 'data-repos-prevu']: String(jours.length) },
      h('p', {}, h('strong', {}, maintenant ? 'Jour de repos' : 'Jour de repos prévu'), maintenant ? ` : rien à faire aujourd'hui${jours.length > 1 ? ' ni demain' : ''}. Ce que tu fais quand même compte.` : ` : ${texteJours(jours)}.`),
      h('div', { class: 'actions' }, bouton('Annuler le repos', annuler, 'petit', { 'data-annuler-repos': '', 'aria-label': `Annuler le repos : ${texteJours(jours)}`, ...verrou() })));
  });
}
