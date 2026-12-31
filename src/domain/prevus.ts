// Les J prévus (étape 13 bis, demande du 27/12/2026) : chaque CM importé, d'aujourd'hui ou à venir, compte dans le plan comme un cours déjà ajouté, tant que
// je ne l'ai pas ajouté moi-même. Rien n'est enregistré : ces lignes sont recalculées à chaque fois, donc elles suivent « Changer ce cours », « Pas de
// cours » et une nouvelle importation. Elles ne se valident pas, n'ont pas de carte et ne vont jamais dans Google Agenda.
import { aLieu, vuDe, type Cours } from './emploi';
import { matiere } from './matieres';
import type { Difficulte, Ligne, Longueur } from './methodeJ';
import { ressemblance } from './versions';

export const PREFIXE_PREVU = 'prevu-';
export const PREFIXE_LIGNE = 'edt-';
// « edt-<cours>-x… » : la ligne vient de ce cours.
export const vientDe = (ligne: string, cours: string): boolean => ligne.startsWith(`${PREFIXE_LIGNE}${cours}-x`);
export const longueurDe = (c: Pick<Cours, 'debut' | 'fin'>): Longueur => (c.fin - c.debut <= 60 ? 'courte' : c.fin - c.debut <= 120 ? 'moyenne' : 'longue');
const DIFFICULTE: Difficulte = 'moyen'; // comme dans le formulaire
const compte = (c: Cours): boolean => c.genre === 'cours' && !!c.ag && aLieu(c);

// `cours` : tous ceux de l'emploi du temps. `lignes` : « Mes cours ». `titre` : celui que l'écran montre.
export function lignesPrevues(cours: Cours[], lignes: Ligne[], auj: number, titre: (l: Ligne) => string = (l) => l.titre): Ligne[] {
  const libres = sansLigne(cours.filter((c) => c.jour >= auj), lignes, titre).filter((c) => !c.valide); // `valide` : j'ai supprimé sa ligne
  return libres.flatMap((c): Ligne[] => {
    const { m, titre: nom } = vuDe(c);
    // Matière inconnue : ni durée ni couleur, rien n'est prévu tant que je ne l'ai pas dite.
    return m === null ? [] : [{ id: `${PREFIXE_PREVU}${c.id}`, m, c: null, titre: nom || matiere(m)!.court, j0: c.jour, pages: [], ed: null, dif: DIFFICULTE, long: longueurDe(c), attente: false, cree: (c.jour * 1440 + c.debut) * 60_000, fin: c.fin, prevu: true }];
  });
}
// Les CM de l'emploi du temps qui n'ont pas leur ligne dans « Mes cours ».
function sansLigne(cours: Cours[], lignes: Ligne[], titre: (l: Ligne) => string): Cours[] {
  const libres = cours.filter((c) => compte(c) && !lignes.some((l) => vientDe(l.id, c.id)));
  // Ajouté à la main, sans passer par le cours importé : même jour et même matière. D'abord le même titre, sinon le premier du jour : jamais un doublon.
  for (const l of lignes) if (!l.id.startsWith(PREFIXE_LIGNE)) {
    const memes = libres.filter((c) => c.jour === l.j0 && vuDe(c).m === l.m).sort((a, b) => a.debut - b.debut);
    const pris = memes.find((c) => ressemblance(vuDe(c).titre, titre(l)) >= 0.5) ?? memes[0];
    if (pris) libres.splice(libres.indexOf(pris), 1);
  }
  return libres;
}
// À la fin d'un CM que je n'ai pas touché, le site l'ajoute lui-même (demande du 31/12/2026). `aCreer` : finis, sans ligne, dans l'ordre ; `faits` : leur
// ligne existe déjà, à noter pour ne jamais les refaire ; `aDire` : matière inconnue, rien n'est inventé. Déjà passé à l'importation (`suivi`) : jamais ici.
export const fini = (c: Pick<Cours, 'jour' | 'fin'>, auj: number, minute: number): boolean => c.jour < auj || (c.jour === auj && c.fin <= minute);
export function coursAValider(cours: Cours[], lignes: Ligne[], auj: number, minute: number, titre: (l: Ligne) => string = (l) => l.titre): { aCreer: Cours[]; faits: Cours[]; aDire: Cours[] } {
  const attendus = cours.filter((c) => compte(c) && !c.valide && !c.suivi && c.jour <= auj); // pas encore fini mais déjà ajouté par moi : noté tout de suite, sinon il reviendrait si je le supprime
  if (!attendus.length) return { aCreer: [], faits: [], aDire: [] };
  const jours = new Set(attendus.map((c) => c.jour)), libres = new Set(sansLigne(cours.filter((c) => jours.has(c.jour)), lignes.filter((l) => jours.has(l.j0) || l.id.startsWith(PREFIXE_LIGNE)), titre));
  const l = attendus.filter((c) => libres.has(c) && fini(c, auj, minute)).sort((a, b) => a.jour - b.jour || a.debut - b.debut);
  return { aCreer: l.filter((c) => vuDe(c).m !== null), aDire: l.filter((c) => vuDe(c).m === null), faits: attendus.filter((c) => !libres.has(c)) };
}
// Tous les CM de ce jour-là sont connus par l'import : plus besoin de garder du temps pour des J0 encore inconnus.
export function joursCouverts(cours: Cours[]): Set<number> {
  const l = cours.filter(compte), flous = new Set(l.filter((c) => vuDe(c).m === null).map((c) => c.jour));
  return new Set(l.map((c) => c.jour).filter((j) => !flous.has(j)));
}
