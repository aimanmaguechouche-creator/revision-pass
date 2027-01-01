// Les J prévus (étape 13 bis, demande du 27/12/2026) : chaque CM importé, d'aujourd'hui ou à venir, compte dans le plan comme un cours déjà ajouté, tant que
// je ne l'ai pas ajouté moi-même. Rien n'est enregistré : ces lignes sont recalculées à chaque fois, donc elles suivent « Changer ce cours », « Pas de
// cours » et une nouvelle importation. Elles ne se valident pas, n'ont pas de carte et ne vont jamais dans Google Agenda.
import { aLieu, vuDe, type Cours } from './emploi';
import { matiere } from './matieres';
import type { Difficulte, Ligne, Longueur } from './methodeJ';
import { memeTitre, ressemblance } from './versions';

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
// Clairement le même titre ? 0 : non, ou doute. La partie écrite à la fin de l'intitulé du CM (« … partie 2 ») n'est pas dans le titre d'une fiche.
export const sansPartie = (t: string): string => t.replace(/[\s(]*(?:partie\s*)?\d{1,2}\)?\s*$/i, '').trim();
const seul = (a: string, b: string): number => { const n = memeTitre(a, b) ? ressemblance(a, b) : 0; return n >= 0.6 ? n : 0; }; // un seul mot sur deux en commun : doute
const pareil = (ligne: string, cm: string): number => Math.max(seul(ligne, cm), seul(ligne, sansPartie(cm)));
// Les CM de l'emploi du temps qui n'ont pas leur ligne dans « Mes cours ».
function sansLigne(cours: Cours[], lignes: Ligne[], titre: (l: Ligne) => string): Cours[] {
  const libres = cours.filter((c) => compte(c) && !lignes.some((l) => vientDe(l.id, c.id)));
  // Ajouté à la main, sans passer par le cours importé : même jour, même matière et clairement le même titre. Dans le doute, le CM
  // reste à ajouter : un doublon se voit, un CM perdu ne se voit pas. Doute aussi si la ligne va aussi bien à un CM qui a déjà la sienne (c'en est la suite,
  // « Ajouter, puis un 2ᵉ chapitre »), ou à deux CM de titres différents.
  for (const l of lignes) if (!l.id.startsWith(PREFIXE_LIGNE)) {
    const nom = titre(l), note = (c: Cours): number => { const v = vuDe(c); return v.aChoisir ? 0 : pareil(nom, v.titre); };
    const memes = libres.filter((c) => c.jour === l.j0 && vuDe(c).m === l.m).map((c) => ({ c, n: note(c) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.c.debut - b.c.debut);
    const pris = memes[0];
    if (!pris) continue;
    const deja = lignes.filter((x) => x.id.startsWith(PREFIXE_LIGNE) && x.j0 === l.j0 && x.m === l.m).flatMap((x) => [pareil(nom, titre(x)), ...cours.filter((c) => vientDe(x.id, c.id)).map(note)]);
    const base = (c: Cours): string => sansPartie(vuDe(c).titre);
    if (deja.some((n) => n >= pris.n) || memes.some((x) => x.n === pris.n && !memeTitre(base(x.c), base(pris.c)))) continue;
    libres.splice(libres.indexOf(pris.c), 1);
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
