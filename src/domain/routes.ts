// Navigation par ancre (#/cours) : pas de pages introuvables au rechargement sur GitHub Pages (section 2.1).
import { estMatiere, type IdMatiere } from './matieres';
export const ONGLETS = [
  { id: 'accueil', titre: 'Accueil', icone: 'House' },
  { id: 'planning', titre: 'Planning', icone: 'AlignLeft' },
  { id: 'agenda', titre: 'Agenda', icone: 'Calendar' },
  { id: 'cours', titre: 'Cours', icone: 'Square' },
  { id: 'flashcards', titre: 'Flashcards', icone: 'Layers' },
  { id: 'qcm', titre: 'QCM', icone: 'SquareCheck' },
  { id: 'carnet', titre: 'Carnet', icone: 'Pencil' },
  { id: 'moyennes', titre: 'Moyennes', icone: 'ChartNoAxesColumn' },
] as const;

export type IdOnglet = (typeof ONGLETS)[number]['id'];

// Onglet Cours (étape 5) : liste des matières, page d'une matière (ses chapitres, ses vidéos), ses fonds de schéma (anatomie),
// page d'un chapitre, et le lecteur (un fichier, à une page). Tout est dans l'ancre : « précédent » et la réouverture de l'app marchent.
export type VueCours = 'matiere' | 'fonds' | 'chapitre' | 'lecteur';
export interface RouteCours { vue: VueCours; matiere: IdMatiere; chapitre: number | null; fichier: string | null; page: number }
// Raccourcis d'un chapitre vers les autres onglets, déjà filtrés sur lui (#/flashcards/biostat/3).
export interface FiltreChapitre { matiere: IdMatiere; chapitre: number }

export type Route =
  | { page: IdOnglet; cours?: RouteCours; filtre?: FiltreChapitre }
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
  const n = Number(b);
  if (a && estMatiere(a) && Number.isInteger(n) && n > 0 && n < 1000) return { page, filtre: { matiere: a, chapitre: n } };
  return { page };
}

const entier = (x: string | undefined, defaut: number): number => { const n = Number(x); return x !== undefined && Number.isInteger(n) && n >= 1 && n < 100000 ? n : defaut; };
// #/cours/<matière>[/fonds | /<numéro>[/lire/<fichier>/<page>] | /lire/<fichier>/<page>]
function analyserCours(m: string[]): RouteCours | null {
  const [matiere, a, b, c, d] = m;
  if (!matiere || !estMatiere(matiere)) return null;
  const base = { matiere, chapitre: null, fichier: null, page: 1 };
  if (a === undefined) return { ...base, vue: 'matiere' };
  if (a === 'fonds') return { ...base, vue: 'fonds' };
  if (a === 'lire') return b ? { ...base, vue: 'lecteur', fichier: b, page: entier(c, 1) } : { ...base, vue: 'matiere' };
  const n = Number(a);
  if (!Number.isInteger(n) || n < 1 || n >= 1000) return { ...base, vue: 'matiere' };
  if (b === 'lire' && c) return { ...base, vue: 'lecteur', chapitre: n, fichier: c, page: entier(d, 1) };
  return { ...base, vue: 'chapitre', chapitre: n };
}

const enc = encodeURIComponent;
export function ancreCours(r: RouteCours): string {
  const base = `#/cours/${r.matiere}`;
  if (r.vue === 'fonds') return `${base}/fonds`;
  if (r.vue === 'lecteur') return `${base}${r.chapitre !== null ? `/${r.chapitre}` : ''}/lire/${enc(r.fichier ?? '')}${r.page > 1 ? `/${r.page}` : ''}`;
  if (r.vue === 'chapitre' && r.chapitre !== null) return `${base}/${r.chapitre}`;
  return base;
}
export const ancreFiltre = (onglet: IdOnglet, f: FiltreChapitre): string => `#/${onglet}/${f.matiere}/${f.chapitre}`;

export function ancreDe(route: Route): string {
  if (route.page !== 'reglages') {
    if (route.page === 'cours' && route.cours) return ancreCours(route.cours);
    if (route.filtre) return ancreFiltre(route.page, route.filtre);
    return `#/${route.page}`;
  }
  if (!route.rubrique) return '#/reglages';
  return route.onglet ? `#/reglages/${route.rubrique}/${route.onglet}` : `#/reglages/${route.rubrique}`;
}
