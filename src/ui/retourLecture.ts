// « Lire le cours » depuis le Planning, une séance ou Flashcards : le retour de la fiche ramène là d'où je viens. Depuis l'onglet Cours, rien ne change.
// Gardé en mémoire seulement, et oublié dès que je quitte la page ouverte.
export interface Retour { texte: 'Planning' | 'Séance' | 'Flashcards'; ancre: string; revenir?: () => void } // `revenir` : rouvrir ce qui était ouvert
let venu: (Retour & { cible: string }) | null = null;
export function partirLire(cible: string, r: Retour): void { venu = { cible, ...r }; }
export const retourLecture = (): Retour | null => (venu && venu.cible === location.hash ? venu : null);
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { if (venu && location.hash !== venu.cible) venu = null; });
