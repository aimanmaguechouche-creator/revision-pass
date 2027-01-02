// « Lire le cours » depuis le Planning, une séance ou Flashcards : le retour de la fiche ramène là d'où je viens. Depuis l'onglet Cours, rien ne change.
// Gardé en mémoire seulement, et oublié dès que je quitte la page ouverte.
export interface Retour { texte: 'Planning' | 'Séance' | 'Flashcards' | 'Agenda' | 'QCM' | 'Accueil'; ancre: string; revenir?: () => void } // `revenir` : rouvrir ce qui était ouvert
let venu: (Retour & { cible: string }) | null = null;
export function partirLire(cible: string, r: Retour): void { venu = { cible, ...r }; }
export const retourLecture = (): Retour | null => (venu && venu.cible === location.hash ? venu : null);
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { if (venu && location.hash !== venu.cible) venu = null; });
// Une séance lancée depuis l'Agenda (étape 14) ou l'accueil (étape 15) y ramène. Gardé en mémoire seulement, tant que je reste dans la séance ou dans
// une fiche ouverte depuis elle.
let depuis: 'agenda' | 'accueil' | null = null;
export function partirDeAgenda(): void { depuis = 'agenda'; }
export function partirDeAccueil(): void { depuis = 'accueil'; }
export const venuDeAgenda = (): boolean => depuis === 'agenda';
export const venuDeAccueil = (): boolean => depuis === 'accueil';
const DANS_LA_SEANCE = /^#\/(planning\/(j|eclair|cartes|anatomie)|cours|flashcards|qcm\/seance)/;
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { if (!DANS_LA_SEANCE.test(location.hash)) depuis = null; });
