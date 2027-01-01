// Page Réglages (section 13) : rubriques et recherche à gauche, contenu à droite, fait seulement des éléments de `briques.ts`.
import { blocAgenda } from './agenda';
import { blocAide } from './aide';
import { chercherReglages, IDS_RUBRIQUES, REGLAGES, RUBRIQUES } from '../domain/reglages';
import { ONGLETS, type IdOnglet } from '../domain/routes';
import { EST_TEST, formaterDate } from '../services/version';
import { montrerExplication, montrerFenetre, paire, panneau, rien, tuile, valeursParDefaut } from './briques';
import { h } from './dom';
import { blocConnexion } from './google';
import { blocSauvegardes } from './sauvegardes';
import { icone } from './icones';
import { blocCours } from './cours';
import { blocGemini } from './gemini';
import { blocAvance, blocAvanceFonction } from './reglageAvance';
import { blocPlacement } from './reglageQcm';
import { blocMatieresUE } from './reglageEmploi';
import { blocAnatomieJour, blocEquilibre, blocHoraires, blocIntervalles, blocJoursCM, blocPlafond, blocRattrapage, blocReglageFin, blocReglesJ, blocVacances } from './reglagesRevision';
import { blocCorbeille, blocCorbeilleTableau, blocCorbeilleTutorat, blocEclairReglage, blocReglagesFlashcards, blocRelecture, remettreParDefaut } from './flashcards';

// Ce que montre la liste de gauche : l'ordre, le nom court, la couleur et l'icône de chaque rubrique. Les rubriques encore vides ne sont pas montrées (les anciennes
// adresses fonctionnent toujours). Le domaine garde ses noms longs : ils servent à la recherche.
const AFFICHAGE: { id: string; nom: string; couleur: string; icone: string }[] = [
  { id: 'planning', nom: 'Planning et horaires', couleur: '#8fdcff', icone: 'Calendar' },
  { id: 'flashcards', nom: 'Flashcards', couleur: '#ff9cc9', icone: 'Layers' },
  { id: 'cours', nom: 'Mes cours et le Drive', couleur: '#e9c06a', icone: 'BookOpen' },
  { id: 'compte', nom: 'Compte et Gemini', couleur: '#b7a6f7', icone: 'Brain' },
  { id: 'sauvegardes', nom: 'Sauvegardes', couleur: '#64b994', icone: 'CloudCheck' },
  { id: 'fonctions', nom: 'Fonctions', couleur: '#5fd6c4', icone: 'SlidersHorizontal' },
  { id: 'diagnostic', nom: 'Aide', couleur: '#ff9f8c', icone: 'GraduationCap' },
];
const nomAffiche = (id: string): string => AFFICHAGE.find((a) => a.id === id)?.nom ?? RUBRIQUES.find((x) => x.id === id)!.titre;

// La petite fenêtre où se trouve chaque réglage (absent : il est directement dans la page). Après elle, ce qu'il faut toucher dedans.
const segmentJ = (v: string): string => `[data-fenetre="regles-j"] [data-segment="${v}"]`;
const FENETRE_DE: Record<string, [string, string?]> = {
  'agenda-google': ['agenda'], 'agenda-ignores': ['agenda'], vacances: ['vacances'], 'pause-pedagogique': ['vacances'], horaires: ['horaires'], 'jours-de-cours': ['jours-cm'], 'matieres-ue': ['matieres-ue'], 'matieres-stables': ['matieres-stables'],
  'durees-j': ['regles-j', segmentJ('durees')], 'seuils-contenu': ['regles-j', segmentJ('contenu')], renforts: ['regles-j', segmentJ('renforts')],
  'association-matieres': ['dossier'], 'liste-fichiers': ['liste-fichiers'], 'import-precedente': ['import-precedente'], 'fiches-principales': ['fiches-principales'], 'fiches-rangees': ['fiches-rangees'], 'fichiers-a-confirmer': ['fichiers-a-confirmer'], 'bilan-cours': ['bilan-cours'], 'fichiers-disparus': ['fichiers-disparus'], 'place-archive': ['place'],
  'google-client': ['connexion-avancee'], 'google-methode': ['connexion-avancee'], 'cle-gemini': ['cle-gemini'], 'modeles-gemini': ['modeles-gemini'], 'niveaux-taches': ['niveaux-taches'], 'limites-gemini': ['limites-gemini'], 'cle-secours': ['cle-secours'],
  'copie-nommee': ['copie-nommee'], restaurer: ['restaurer'], importer: ['importer'], corbeille: ['corbeille'], 'corbeille-tableau': ['corbeille-tableau'], 'corbeille-tutorat': ['corbeille-tutorat'],
  version: ['version'], journal: ['journal'], 'diagnostic-lecture': ['diagnostic-lecture'], 'tester-archive': ['diagnostic-lecture'], 'copie-stable': ['copie-stable'], 'simuler-date': ['simuler-date'], 'effacer-local': ['effacer-local'],
};
function montrerReglage(id: string): void {
  const f = FENETRE_DE[id];
  if (f) {
    if (f[0] === 'dossier') document.querySelector<HTMLElement>('[data-dossier]')?.click(); // l'association est dans la fenêtre de chaque dossier : le premier
    else if (document.querySelector(`[data-fenetre-reglage="${f[0]}"]`)) montrerFenetre(f[0]);
    if (f[1]) document.querySelector<HTMLElement>(f[1])?.click();
  } else document.querySelector(`.reglages-contenu [data-reglage="${id}"]`)?.scrollIntoView({ block: 'center' });
}

let requete = ''; // la recherche reste affichée quand on change de rubrique
let demande: string | null = null; // réglage choisi dans la recherche : montré dès que sa rubrique est dessinée
let nettoyagesBlocs: (() => void)[] = [];
const AVEC_DEFAUT = new Set(['planning', 'flashcards', 'fonctions']);

function contenuRubrique(id: string, onglet: IdOnglet | null): HTMLElement {
  const prendre = <T extends { nettoyer: () => void }>(b: T): T => { nettoyagesBlocs.push(b.nettoyer); return b; };
  const mettre = (b: { element: HTMLElement; nettoyer: () => void }): HTMLElement => prendre(b).element;
  const corps: (HTMLElement | null)[] = [];
  if (id === 'planning') {
    corps.push(mettre(blocHoraires()), paire({}, ...[blocAgenda(), blocJoursCM(), blocMatieresUE(), blocRattrapage(), blocAnatomieJour(), blocVacances(), blocEquilibre(), blocReglesJ()].map(mettre)));
  } else if (id === 'flashcards') {
    corps.push(mettre(blocReglagesFlashcards()), mettre(blocIntervalles()), paire({}, ...[blocPlafond(), blocEclairReglage(), blocAvance(), blocReglageFin()].map(mettre)));
  } else if (id === 'cours') {
    corps.push(mettre(blocCours(() => remettreParDefaut('cours'))));
  } else if (id === 'compte') {
    const google = prendre(blocConnexion()), gemini = prendre(blocGemini(() => remettreParDefaut('compte')));
    corps.push(paire({}, google.element, gemini.element), gemini.usage, paire({}, gemini.cases, google.avancee));
  } else if (id === 'sauvegardes') {
    const b = prendre(blocSauvegardes());
    corps.push(b.element, paire({}, b.cases, mettre(blocCorbeille()), mettre(blocCorbeilleTableau()), mettre(blocCorbeilleTutorat())));
  } else if (id === 'diagnostic') {
    corps.push(mettre(blocAide()));
  } else if (id === 'fonctions' && (!onglet || onglet === 'flashcards')) {
    corps.push(panneau('Flashcards', null, paire({}, mettre(blocEclairReglage()), mettre(blocRelecture()), mettre(blocAvanceFonction()))));
  } else if (id === 'fonctions' && onglet === 'qcm') {
    corps.push(panneau('QCM', null, paire({}, mettre(blocPlacement()))));
  } else {
    const vide = rien('Aucun réglage ici pour l\'instant : ils arrivent avec les fonctions correspondantes.');
    corps.push(id === 'fonctions' ? panneau(ONGLETS.find((o) => o.id === onglet)!.titre, null, vide) : vide);
  }
  // « Valeurs par défaut », avec confirmation, seulement où il y a quelque chose à remettre ; pour « Compte et Gemini » et « Mes cours », il est dans une petite fenêtre.
  const etat = h('p', { class: 'message', role: 'status', 'data-etat-defaut': '' });
  return h('div', { class: 'rubrique r', 'data-rubrique': id },
    h('div', { class: 'rubrique-haut' }, h('h2', {}, nomAffiche(id)), AVEC_DEFAUT.has(id) ? valeursParDefaut(() => remettreParDefaut(id), etat) : null), AVEC_DEFAUT.has(id) ? etat : null, ...corps);
}

function contenuRecherche(choisir: (rubrique: string) => void): HTMLElement {
  const trouves = chercherReglages(requete, REGLAGES, EST_TEST);
  const lien = (t: (typeof trouves)[number]): HTMLElement => {
    const rub = RUBRIQUES.find((r) => r.id === t.rubrique)!, a = AFFICHAGE.find((x) => x.id === rub.id);
    const x = h('a', { class: 'case ouvre', href: `#/reglages/${rub.id}` }, tuile(a?.icone ?? 'Settings', a?.couleur ?? '#8fdcff'), h('span', { class: 'case-texte' }, h('span', { class: 'case-nom' }, t.reglage ? t.reglage.nom : nomAffiche(rub.id)), h('small', { class: 'deux-lignes' }, t.reglage ? `${nomAffiche(rub.id)} · ${t.reglage.explication}` : rub.intro)), icone('ChevronRight', 20));
    // Choisir un résultat ferme la recherche : la rubrique s'affiche, et la petite fenêtre du réglage s'ouvre.
    x.addEventListener('click', () => { requete = ''; demande = t.reglage?.id ?? null; choisir(rub.id); });
    return x;
  };
  return h('div', { class: 'rubrique r', 'data-recherche': '' }, h('div', { class: 'rubrique-haut' }, h('h2', {}, 'Résultats de la recherche')),
    trouves.length ? h('div', { class: 'fen-liste resultats' }, ...trouves.map(lien)) : rien(`Aucun réglage ne correspond à « ${requete.trim()} ». Essaie un autre mot.`));
}

export function ecranReglages(rubriqueDemandee: string | null, onglet: IdOnglet | null): { element: HTMLElement; nettoyer: () => void } {
  const rubrique = rubriqueDemandee && IDS_RUBRIQUES.includes(rubriqueDemandee) ? rubriqueDemandee : 'planning';
  const droite = h('div', { class: 'reglages-contenu' });
  const ranger = (): void => { nettoyagesBlocs.forEach((f) => f()); nettoyagesBlocs = []; };
  montrerFenetre(null);
  const dessiner = (): void => {
    ranger();
    if (requete.trim()) return droite.replaceChildren(contenuRecherche((r) => { if (r === rubrique) { champ.value = ''; dessiner(); } })); // même adresse : rien d'autre ne redessinerait
    const id = demande;
    demande = null;
    if (id && !FENETRE_DE[id]) montrerExplication(id);
    droite.replaceChildren(contenuRubrique(rubrique, onglet));
    for (const a of liens) if (a.dataset.lien === rubrique) a.setAttribute('aria-current', 'page');
    if (id) queueMicrotask(() => { if (droite.isConnected) montrerReglage(id); });
  };

  const champ = h('input', { class: 'recherche-champ', type: 'search', placeholder: 'Chercher', 'aria-label': 'Chercher un réglage', autocomplete: 'off', value: requete });
  champ.addEventListener('input', () => {
    requete = champ.value;
    dessiner();
    if (requete.trim()) liens.forEach((a) => a.removeAttribute('aria-current'));
  });

  const liens = AFFICHAGE.map((r) =>
    h('a', { class: 'rubrique-lien', href: `#/reglages/${r.id}`, 'data-lien': r.id, style: `--rc: ${r.couleur}` }, h('span', { class: 'rubrique-tuile', 'aria-hidden': 'true' }, icone(r.icone, 20)), h('span', {}, r.nom)));
  liens.forEach((a) => a.addEventListener('click', () => { if (requete && a.dataset.lien === rubrique) { requete = champ.value = ''; dessiner(); } requete = ''; }));

  const gauche = h('aside', { class: 'reglages-liste' },
    h('h1', {}, 'Réglages'),
    h('div', { class: 'recherche' }, icone('Search', 16), champ),
    h('nav', { class: 'rubriques', 'aria-label': 'Rubriques des réglages' }, ...liens),
    h('div', { class: 'reglages-version' }, `Version du ${formaterDate(__PASS_DATE__)}`),
  );
  dessiner();
  return { element: h('section', { class: 'ecran reglages', 'data-ecran': 'reglages' }, gauche, droite), nettoyer: () => { ranger(); montrerFenetre(null); } };
}
