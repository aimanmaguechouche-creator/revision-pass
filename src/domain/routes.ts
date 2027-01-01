// Navigation par ancre (#/cours) : pas de pages introuvables au rechargement sur GitHub Pages (section 2.1).
import { estMatiere, type IdMatiere } from './matieres';
import { numeroValide } from './versions';
import { lireIdJ } from './faireJ';
export const ONGLETS = [
  { id: 'accueil', titre: 'Accueil', icone: 'House' },
  { id: 'planning', titre: 'Planning', icone: 'AlignLeft' },
  { id: 'agenda', titre: 'Agenda', icone: 'Calendar' },
  { id: 'cours', titre: 'Cours', icone: 'BookOpen' },
  { id: 'flashcards', titre: 'Flashcards', icone: 'Layers' },
  { id: 'qcm', titre: 'QCM', icone: 'SquareCheck' },
  { id: 'carnet', titre: 'Carnet', icone: 'Pencil' },
  { id: 'moyennes', titre: 'Moyennes', icone: 'ChartNoAxesColumn' },
] as const;

export type IdOnglet = (typeof ONGLETS)[number]['id'];

// Onglet Cours (étape 5) : liste des matières, page d'une matière (ses chapitres, ses vidéos), ses fonds de schéma (anatomie),
// page d'un chapitre, et le lecteur (un fichier, à une page). Tout est dans l'ancre : « précédent » et la réouverture de l'app marchent.
export type VueCours = 'matiere' | 'fonds' | 'chapitre' | 'lecteur';
// `version` : l'année de la fiche que je regarde, tant que je n'ai pas coché de fiche principale (biostatistique). Elle n'est que dans l'adresse.
export interface RouteCours { vue: VueCours; matiere: IdMatiere; chapitre: number | null; fichier: string | null; page: number; version?: string }
// Raccourcis d'un chapitre vers les autres onglets, déjà filtrés sur lui (#/flashcards/biostat/3).
export interface FiltreChapitre { matiere: IdMatiere; chapitre: number }

// Séance de flashcards (étape 10) : #/flashcards/<matière>/<n>/seance[/<partie>][/onglet], #/flashcards/<matière>/seance (paquet du jour),
// #/flashcards/eclair. `planning` : lancée depuis « Ma journée », elle y ramène (#/planning/cartes/<matière>, #/planning/eclair). « onglet » : séance d'un chapitre lancée depuis l'onglet Flashcards, c'est là qu'on revient (sinon, page du chapitre).
export type RouteSeance = { g: 'chapitre'; m: IdMatiere; c: number; p: number | null; onglet?: boolean } | { g: 'matiere'; m: IdMatiere; planning?: true } | { g: 'eclair'; planning?: true } | { g: 'anatomie' } | { g: 'j'; j: string }; // j : #/planning/j/<ligne>/7, ou /R7 pour le renfort laissé par le J7

// Onglet QCM (étape 7) : #/qcm/seance/<identifiant>[/<n>] (n : la correction de la n-ième question d'une séance finie), #/qcm/options[/<matière>/<n>].
export type RouteQcm = { vue: 'seance'; id: string; n: number | null } | { vue: 'options' };
export const ANCRE_OPTIONS_QCM = '#/qcm/options';
export const ancreSeanceQcm = (id: string, n: number | null = null): string => `#/qcm/seance/${id}${n === null ? '' : `/${n}`}`;

// Étape 13 bis : l'aperçu d'un emploi du temps, et la semaine du tutorat.
export type VuePlanning = 'importer' | 'tutorat';
export const ANCRE_IMPORTER = '#/planning/importer', ANCRE_TUTORAT = '#/planning/tutorat';
export type Route =
  | { page: IdOnglet; cours?: RouteCours; filtre?: FiltreChapitre; seance?: RouteSeance; gerer?: true; vue?: VuePlanning; qcm?: RouteQcm } // gerer : choix du chapitre dont je veux la liste des cartes
  | { page: 'reglages'; rubrique: string | null; onglet: IdOnglet | null };

const IDS = new Set<string>(ONGLETS.map((o) => o.id));
export const estOnglet = (id: string): id is IdOnglet => IDS.has(id);

// Ancre inconnue ou vide : on retombe sur l'accueil.
export function analyserAncre(ancre: string, rubriquesValides: readonly string[]): Route {
  const morceaux = ancre.replace(/^#\/?/, '').split('/').filter(Boolean).map((m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });
  const [page, a, b] = morceaux;
  if (page === 'reglages') {
    const rubrique = a && rubriquesValides.includes(a) ? a : null;
    const onglet = rubrique === 'fonctions' && b && estOnglet(b) ? b : null;
    return { page: 'reglages', rubrique, onglet };
  }
  if (!page || !estOnglet(page)) return { page: 'accueil' };
  if (page === 'cours') {
    const cours = analyserCours(morceaux.slice(1));
    return cours ? { page, cours } : { page };
  }
  if (page === 'planning' && a === 'anatomie') return { page, seance: { g: 'anatomie' } }; // les 15 min d'anatomie
  if (page === 'planning' && a === 'eclair') return { page, seance: { g: 'eclair', planning: true } };
  if (page === 'planning' && a === 'cartes') return b && estMatiere(b) ? { page, seance: { g: 'matiere', m: b, planning: true } } : { page };
  if (page === 'planning' && a === 'j') { const j = `${b}:${morceaux[3]}`; return b && lireIdJ(j) ? { page, seance: { g: 'j', j } } : { page }; }
  if (page === 'planning' && (a === 'importer' || a === 'tutorat')) return { page, vue: a };
  if (page === 'qcm' && a === 'seance') { const n = Number(morceaux[3]); return b && /^[a-z0-9-]+$/i.test(b) ? { page, qcm: { vue: 'seance', id: b, n: Number.isInteger(n) && n > 0 && n < 1000 ? n : null } } : { page }; }
  if (page === 'qcm' && a === 'options') { const c = Number(morceaux[3]); return { page, qcm: { vue: 'options' }, ...(b && estMatiere(b) && numeroValide(c) ? { filtre: { matiere: b, chapitre: c } } : {}) }; }
  const n = Number(b);
  const chapitre = !!a && estMatiere(a) && numeroValide(n);
  if (page === 'flashcards') {
    const [, , , quoi, partie] = morceaux;
    if (a === 'eclair') return { page, seance: { g: 'eclair' } };
    if (a === 'gerer') return { page, gerer: true };
    if (a && estMatiere(a) && b === 'seance') return { page, seance: { g: 'matiere', m: a } };
    const p = Number(partie);
    if (chapitre && quoi === 'seance') return { page, seance: { g: 'chapitre', m: a, c: n, p: partie !== undefined && Number.isInteger(p) && p > 0 && p < 100 ? p : null, ...(morceaux.slice(4).includes('onglet') ? { onglet: true } : {}) } };
  }
  if (chapitre) return { page, filtre: { matiere: a, chapitre: n } };
  return { page };
}

const entier = (x: string | undefined, defaut: number): number => { const n = Number(x); return x !== undefined && Number.isInteger(n) && n >= 1 && n < 100000 ? n : defaut; };
// #/cours/<matière>[/fonds | /<numéro>[/<année>][/lire/<fichier>/<page>] | /lire/<fichier>/<page>]
function analyserCours(m: string[]): RouteCours | null {
  const version = /^20\d\d-20\d\d$/.exec(m[2] ?? '')?.[0];
  const [matiere, a, b, c, d] = version ? [...m.slice(0, 2), ...m.slice(3)] : m;
  if (!matiere || !estMatiere(matiere)) return null;
  const base = { matiere, chapitre: null, fichier: null, page: 1 };
  if (a === undefined) return { ...base, vue: 'matiere' };
  if (a === 'fonds') return { ...base, vue: 'fonds' };
  if (a === 'lire') return b ? { ...base, vue: 'lecteur', fichier: b, page: entier(c, 1) } : { ...base, vue: 'matiere' };
  const n = Number(a);
  if (!numeroValide(n)) return { ...base, vue: 'matiere' };
  const annee = version ? { version } : {};
  if (b === 'lire' && c) return { ...base, vue: 'lecteur', chapitre: n, fichier: c, page: entier(d, 1), ...annee };
  return { ...base, vue: 'chapitre', chapitre: n, ...annee };
}

const enc = encodeURIComponent;
export function ancreCours(r: RouteCours): string {
  const base = `#/cours/${r.matiere}`;
  if (r.vue === 'fonds') return `${base}/fonds`;
  const chapitre = r.chapitre !== null ? `/${r.chapitre}${r.version ? `/${r.version}` : ''}` : '';
  if (r.vue === 'lecteur') return `${base}${chapitre}/lire/${enc(r.fichier ?? '')}${r.page > 1 ? `/${r.page}` : ''}`;
  if (r.vue === 'chapitre' && r.chapitre !== null) return `${base}${chapitre}`;
  return base;
}
export const ancreSeance = (r: RouteSeance): string => (r.g === 'j' ? `#/planning/j/${r.j.split(':').map(enc).join('/')}` : r.g === 'anatomie' ? '#/planning/anatomie' : r.g === 'eclair' ? (r.planning ? '#/planning/eclair' : '#/flashcards/eclair') : r.g === 'matiere' ? (r.planning ? `#/planning/cartes/${r.m}` : `#/flashcards/${r.m}/seance`) : `#/flashcards/${r.m}/${r.c}/seance${r.p !== null ? `/${r.p}` : ''}${r.onglet ? '/onglet' : ''}`);
export const ANCRE_GERER = '#/flashcards/gerer';
export const ancreFiltre = (onglet: IdOnglet, f: FiltreChapitre): string => `#/${onglet}/${f.matiere}/${f.chapitre}`;

export function ancreDe(route: Route): string {
  if (route.page !== 'reglages') {
    if (route.page === 'cours' && route.cours) return ancreCours(route.cours);
    if (route.seance) return ancreSeance(route.seance);
    if (route.gerer) return ANCRE_GERER;
    if (route.vue) return `#/planning/${route.vue}`;
    if (route.qcm) return route.qcm.vue === 'seance' ? ancreSeanceQcm(route.qcm.id, route.qcm.n) : `${ANCRE_OPTIONS_QCM}${route.filtre ? `/${route.filtre.matiere}/${route.filtre.chapitre}` : ''}`;
    if (route.filtre) return ancreFiltre(route.page, route.filtre);
    return `#/${route.page}`;
  }
  if (!route.rubrique) return '#/reglages';
  return route.onglet ? `#/reglages/${route.rubrique}/${route.onglet}` : `#/reglages/${route.rubrique}`;
}
