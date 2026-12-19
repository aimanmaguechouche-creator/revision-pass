// Navigation par ancre (#/cours) : pas de pages introuvables au rechargement sur GitHub Pages (section 2.1).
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

export type Route =
  | { page: IdOnglet }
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
  return { page: page && estOnglet(page) ? page : 'accueil' };
}

export function ancreDe(route: Route): string {
  if (route.page !== 'reglages') return `#/${route.page}`;
  if (!route.rubrique) return '#/reglages';
  return route.onglet ? `#/reglages/${route.rubrique}/${route.onglet}` : `#/reglages/${route.rubrique}`;
}
