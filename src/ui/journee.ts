// Onglet Planning, étape 13 : ce que je dis d'une journée (« Occupé », « C'est fini », fin des cours du matin) et les jours suivants.
// Rien n'est calculé ici : les heures viennent de services/tableau.ts, et chaque appui est enregistré tout de suite (réglage « journee:<date> »).
import { nomEvenement, type Passage } from '../domain/agenda';
import { matiere, type IdMatiere } from '../domain/matieres';
import { DERNIER_TOUR, minuteDuJour, type Entree, type Ligne } from '../domain/methodeJ';
import type { Place } from '../domain/placement';
import type { Ailleurs } from '../domain/repartition';
import { MINUIT, REPAS, texteHeure, TYPES_BLOC, type Bloc, type TypeBloc } from '../domain/plages';
import { dateLisible, isoDe, jourDe } from '../domain/revision';
import { CIBLE_ANATOMIE } from '../domain/seance';
import { nomEntree, texteDuree } from '../domain/tableau';
import { base } from '../services/donnees';
import { agenda, compterEvenements, laJournee, modifierJournee, revision, tableau } from '../services/flashcards';
import { RELIRE } from '../domain/semaine';
import type { JourAVenir, ListeJour, Manque } from '../services/tableau';
import { bouton } from './bouton';
import { h } from './dom';
import { nbQuestions } from './tachesJ';
import { enregistrement, messageAnnulable } from './enregistre';
import { champDate, champHeure } from './heure';
import { icone } from './icones';
import { grandRepos } from './repos';
import { lancerSeance } from './seance';
import { rondMini } from './rond';
import { couleurDe, iconeDeMatiere } from './tuile';

export const heures = (p: Pick<Place, 'debut' | 'fin'>): string => `${texteHeure(p.debut)} – ${texteHeure(p.fin)}`;
const nomBloc = (t: TypeBloc): string => TYPES_BLOC.find(([x]) => x === t)![1];
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
// Gardés tant que l'app est ouverte.
let occupe: { iso: string; debut: number | null; fin: number | null; type: TypeBloc } | null = null;
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const maintenant = (): number => minuteDuJour(Date.now());

// ---- « Occupé » : un jour, un début, une fin, un type -------------------------------------------------------------------------------------------
export const fermerOccupe = (): void => { occupe = null; };
// `avant` : ferme toute autre petite fenêtre (planning.ts).
export function boutonOccupe(redessine: () => void, avant: () => void): HTMLElement {
  return bouton('Occupé', () => {
    const des = Math.min(22 * 60, Math.ceil((maintenant() + 1) / 60) * 60);
    avant();
    occupe = { iso: isoDe(tableau.aujourdhui()), debut: des, fin: des + 60, type: 'cours' };
    redessine();
  }, 'petit', { 'data-occupe': '', ...verrou() });
}
export function vueOccupe(redessine: () => void): HTMLElement | null {
  const o = occupe;
  if (!o) return null;
  const auj = tableau.aujourdhui();
  const message = h('p', { class: 'message alerte-texte', role: 'status', 'data-occupe-message': '' });
  const date = champDate({ class: 'champ petit', value: o.iso, min: isoDe(auj), 'aria-label': 'Jour occupé' });
  date.addEventListener('input', () => { o.iso = date.value; });
  const type = h('select', { class: 'champ petit', 'aria-label': 'Type' }, ...TYPES_BLOC.map(([v, t]) => h('option', { value: v, selected: v === o.type }, t)));
  type.addEventListener('change', () => { o.type = type.value as TypeBloc; });
  const ajouter = async (): Promise<void> => {
    const jour = jourDe(o.iso);
    if (jour === null || jour < auj) { message.textContent = 'Choisis aujourd\'hui ou un jour qui vient.'; return; }
    if (o.debut === null || o.fin === null) { message.textContent = 'Choisis le début et la fin.'; return; }
    const fin = o.fin <= 4 * 60 ? o.fin + MINUIT : o.fin; // jusqu'à minuit ou un peu plus tard : encore ce jour-là
    if (fin <= o.debut) { message.textContent = 'La fin doit être après le début.'; return; }
    const bloc: Bloc = { id: crypto.randomUUID(), debut: o.debut, fin, type: o.type };
    if (!(await enregistrement(modifierJournee(jour, (j) => { j.occupes.push(bloc); }), 'planning'))) return;
    if (occupe === o) occupe = null;
    redessine();
    messageAnnulable(`Occupé ajouté, ${heures(bloc)}`, () => modifierJournee(jour, (j) => { j.occupes = j.occupes.filter((x) => x.id !== bloc.id); }).then(redessine));
  };
  return h('section', { class: 'encadre formulaire', 'data-formulaire-occupe': '', 'aria-label': 'Occupé' },
    h('p', { class: 'detail' }, 'Aucun J ne sera placé à ces heures-là. Après une colle ou une séance du tutorat, 15 min de pause en plus.'),
    h('div', { class: 'actions' }, date, h('span', { class: 'detail' }, 'de'), champHeure('Début', o.debut, (m) => { o.debut = m; }), h('span', { class: 'detail' }, 'à'), champHeure('Fin', o.fin, (m) => { o.fin = m; }), type),
    message, h('div', { class: 'actions' }, bouton('Ajouter', ajouter, 'accent', { 'data-ajouter-occupe': '', ...verrou() }), bouton('Annuler', () => { occupe = null; redessine(); })));
}
// « C'est fini » : seulement pendant le bloc ou l'événement, et on peut l'annuler ; ses heures ne changent pas.
export function boutonFini(jour: number, b: Pick<Bloc, 'id' | 'debut' | 'fin'>, redessine: () => void): HTMLElement | null {
  const m = maintenant(), pendant = jour === tableau.aujourdhui() && m >= b.debut && m < b.fin;
  const changer = (f: Parameters<typeof modifierJournee>[1]): Promise<void> => enregistrement(modifierJournee(jour, f), 'planning').then(redessine);
  return laJournee(jour).finis[b.id] !== undefined ? bouton('Annuler « C\'est fini »', () => changer((j) => { delete j.finis[b.id]; }), '', { 'data-pas-fini': '', ...verrou() })
    : pendant ? bouton('C\'est fini', () => changer((j) => { j.finis[b.id] = maintenant(); }), 'accent', { 'data-cest-fini': '', ...verrou() }) : null;
}
export const mentionFini = (jour: number, b: Pick<Bloc, 'id'>): HTMLElement | null => { const fini = laJournee(jour).finis[b.id]; return fini === undefined ? null : h('span', { class: 'mention', 'data-fini': '' }, `fini à ${texteHeure(fini)}`); };
// Un événement de Google Agenda qui bloque, à sa place dans la journée. Le site ne le modifie jamais : il peut seulement ne pas le compter.
export const heuresPassage = (p: Passage): string => (p.evenement.jours || (p.debut === 4 * 60 && p.fin === MINUIT + 4 * 60) ? 'toute la journée' : heures(p));
export function neplusCompter(ids: string[], texte: string, redessine: () => void): Promise<void> {
  return enregistrement(compterEvenements(ids, false), 'agenda').then((ok) => { redessine(); if (ok) messageAnnulable(texte, () => compterEvenements(ids, true).then(redessine)); });
}
export function vueEvenement(jour: number, p: Passage, redessine: () => void): BlocJour {
  const nom = nomEvenement(p.evenement), entier = heuresPassage(p) === 'toute la journée';
  return {
    cle: `evt:${p.id}`, debut: p.debut, fin: p.fin, genre: 'libre', attrs: { 'data-evenement': p.id }, couleur: 'couleur-libre', icone: 'Calendar', titre: nom, sous: ['Google Agenda', entier ? 'toute la journée' : null, mentionFini(jour, p)],
    ...(entier ? { sansHeures: 'Toute la journée' } : {}), aFaire: false, actif: laJournee(jour).finis[p.id] === undefined,
    detail: () => [titreDetail(nom), h('p', { class: 'detail' }, 'Google Agenda : le site ne le modifie jamais.'), mentionFini(jour, p),
      h('div', { class: 'dj-actions' }, boutonFini(jour, p, redessine), bouton('Ne pas compter', () => neplusCompter([p.evenement.id], 'Événement non compté', redessine), '', { 'data-ne-pas-compter': '', 'aria-label': `Ne pas compter : ${nom}, ${heuresPassage(p)}`, ...verrou() }))],
  };
}
// Mes blocs « Occupé » et mes événements Google, un jour donné.
export const vuesOccupees = (jour: number, redessine: () => void): BlocJour[] => [
  ...laJournee(jour).occupes.map((b) => vueBloc(jour, b, redessine)), ...agenda.bloque(jour).map((p) => vueEvenement(jour, p, redessine)),
];
// Un bloc, à sa place dans la journée.
export function vueBloc(jour: number, b: Bloc, redessine: () => void): BlocJour {
  const fini = laJournee(jour).finis[b.id], nom = `Occupé : ${nomBloc(b.type).toLowerCase()}`;
  const changer = (f: Parameters<typeof modifierJournee>[1]): Promise<void> => enregistrement(modifierJournee(jour, f), 'planning').then(redessine);
  return {
    cle: `bloc:${b.id}`, debut: b.debut, fin: b.fin, genre: 'libre', attrs: { 'data-bloc-occupe': b.id }, couleur: 'couleur-libre', icone: 'Ban', titre: nom, sous: [texteDuree(b.fin - b.debut), mentionFini(jour, b)], aFaire: false, actif: fini === undefined,
    detail: () => [titreDetail(nom), h('p', { class: 'detail' }, `${texteDuree(b.fin - b.debut)}, aucun J n'y est placé.`), mentionFini(jour, b), h('div', { class: 'dj-actions' },
      boutonFini(jour, b, redessine),
      bouton('Supprimer', async () => { await changer((j) => { j.occupes = j.occupes.filter((x) => x.id !== b.id); delete j.finis[b.id]; }); messageAnnulable('Occupé supprimé', () => modifierJournee(jour, (j) => { j.occupes.push(b); if (fini !== undefined) j.finis[b.id] = fini; }).then(redessine)); }, '', { 'data-supprimer-occupe': '', 'aria-label': `Supprimer : occupé, ${heures(b)}`, ...verrou() }))],
  };
}

// ---- fin des cours du matin, pour aujourd'hui ou demain ---------------------------------------------------------------------------------------------
export function vueMatin(jour: number, redessine: () => void): HTMLElement {
  const { matin } = laJournee(jour);
  const quand = jour === tableau.aujourdhui() ? 'aujourd\'hui' : 'demain';
  const poser = (m: number | 'aucun' | undefined): Promise<boolean> => enregistrement(modifierJournee(jour, (j) => { if (m === undefined) delete j.matin; else j.matin = m; }), 'planning');
  // Enregistré dès que l'heure est complète ; la page se redessine quand je quitte le champ (ui/redessin.ts), jamais pendant que je tourne la roue.
  const x = champHeure(`Mes cours du matin finissent à, ${quand}`, typeof matin === 'number' ? matin : null, (m) => { if (m !== null) void poser(m); }, { 'data-matin': quand });
  return h('div', { class: 'actions matin', 'data-matin-jour': isoDe(jour) }, h('span', {}, 'Mes cours du matin finissent à'), x,
    bouton('Pas de cours', () => poser(matin === 'aucun' ? undefined : 'aucun').then(redessine), `petit${matin === 'aucun' ? ' choisi' : ''}`, { 'aria-pressed': String(matin === 'aucun'), 'data-pas-de-cours': quand, ...verrou() }),
    matin === undefined ? h('span', { class: 'detail' }, 'comme d\'habitude') : bouton('Comme d\'habitude', () => poser(undefined).then(redessine), 'petit', { 'data-matin-habituel': quand, ...verrou() }));
}

// ---- la journée dans l'ordre des heures ---------------------------------------------------------------------------------------------------------------
// Un bloc de la journée : une ligne (heures, fil, grand bouton) et, à droite, son détail avec ses actions. La ligne ne porte jamais d'action.
export interface BlocJour {
  cle: string; // le même d'un dessin à l'autre : c'est lui qui garde le bloc choisi
  debut: number | null; fin: number | null; // null : sans heure
  sansHeuresEnTete?: true; // son détail dit lui-même ses heures
  sansHeures?: string; // dit à la place des heures dans le détail ; la ligne n'en montre pas
  genre: 'travail' | 'libre' | 'fait';
  attrs: Record<string, string>; couleur: string; icone: string; titre: string; sous: (Node | string | null)[];
  aFaire: boolean; // peut être « le prochain à faire »
  actif: boolean; // pas fini : « en cours » pendant ses heures
  detail: () => (Node | null)[];
}
export const titreDetail = (texte: string, score: number | null = null): HTMLElement => h('div', { class: 'dj-haut' }, h('h2', {}, texte), score === null ? null : rondMini(score, 58, { 'data-score': String(score) }));
// Les textes d'une ligne ou d'un détail, séparés par un point.
export const parPoints = (l: (Node | string | null)[]): (Node | string)[] => l.filter((x): x is Node | string => x !== null && x !== '').flatMap((x, i) => (i && typeof x === 'string' ? [' · ', x] : i ? [' ', x] : [x]));
const enDeuxLignes = (b: BlocJour): HTMLElement => {
  if (b.debut === null || b.sansHeures) return h('span', { class: 'heures' });
  return h('span', { class: 'heures', 'data-heures': `${b.debut}-${b.fin ?? ''}` }, h('strong', {}, texteHeure(b.debut)), b.fin === null ? null : h('span', { class: 'cache' }, ' – '), b.fin === null ? null : h('span', {}, texteHeure(b.fin)));
};
// Plus un bloc dure, plus il est haut : 60 px jusqu'à une demi-heure, 92 px à partir d'une heure et demie.
const hauteur = (b: BlocJour): number => Math.round(Math.min(92, Math.max(60, 60 + ((b.debut === null || b.fin === null ? 30 : b.fin - b.debut) - 30) * 32 / 60)));
export function ligneBloc(b: BlocJour, o: { vif: boolean; montre: boolean; touche: boolean }, choisir: (cle: string) => void): HTMLElement {
  const x = h('button', { class: 'bj-bloc', type: 'button', 'data-choisir': b.cle, 'aria-pressed': String(o.montre) },
    h('span', { class: 'bj-textes' }, h('span', { class: 'bj-titre' }, b.titre), h('span', { class: 'bj-sous' }, ...parPoints(b.sous))), icone(b.icone, 26));
  x.style.minHeight = `${hauteur(b)}px`;
  x.addEventListener('click', () => choisir(b.cle));
  return h('li', { class: `bloc-jour ${b.genre} ${b.couleur}${o.vif ? ' vif' : ''}${o.touche ? ' touche' : ''}`, ...b.attrs }, enDeuxLignes(b), h('span', { class: 'bj-fil', 'aria-hidden': 'true' }), x);
}
// « Pause du midi », entre les CM du matin et ce qui suit : une ligne à lire, jamais un bloc. Elle ne place ni ne déplace rien. `null` : pas de CM le matin, rien
// après, ou pas la place d'une pause. `avant` : la clé du bloc au-dessus duquel elle se dessine.
export function pauseMidi(l: BlocJour[]): { avant: string; debut: number; fin: number } | null {
  const cours = l.filter((b) => b.attrs['data-cours-edt'] !== undefined && b.actif && b.debut !== null && b.fin !== null && b.debut < REPAS.debut);
  const debut = Math.max(REPAS.debut, ...cours.map((b) => b.fin!)), suite = l.find((b) => b.debut !== null && !b.sansHeures && b.debut >= debut);
  if (!cours.length || !suite) return null;
  const fin = Math.min(suite.debut!, Math.max(REPAS.fin, debut + 30));
  return fin - debut < 15 ? null : { avant: suite.cle, debut, fin };
}
export const lignePause = (p: { debut: number; fin: number }): HTMLElement => h('li', { class: 'bloc-jour pause-midi', 'data-pause-midi': `${p.debut}-${p.fin}` }, h('span', { class: 'heures' }, h('strong', {}, texteHeure(p.debut)), h('span', { class: 'cache' }, ' – '), h('span', {}, texteHeure(p.fin))), h('span', { class: 'bj-fil', 'aria-hidden': 'true' }), h('div', { class: 'pause-texte' }, 'Pause du midi'));
// Le bloc en cours (un travail d'abord), sinon le prochain à faire.
export function blocDuMoment(l: BlocJour[], m = maintenant()): BlocJour | null {
  const pendant = l.filter((b) => b.actif && b.debut !== null && b.fin !== null && !b.sansHeures && b.debut <= m && m < b.fin);
  return pendant.find((b) => b.aFaire) ?? pendant.find((b) => !b.attrs['data-place-reserve']) ?? l.find((b) => b.aFaire) ?? null;
}
export function texteHeuresDetail(b: BlocJour, jour: number): string {
  if (b.sansHeures || b.debut === null) return b.sansHeures ?? 'Sans heure';
  const m = maintenant(), auj = jour === tableau.aujourdhui(), quand = b.fin === null ? texteHeure(b.debut) : `${texteHeure(b.debut)} à ${texteHeure(b.fin)}`;
  return auj ? (b.actif && b.fin !== null && b.debut <= m && m < b.fin ? `Maintenant, ${quand}` : quand.replace(/^./, (c) => c.toUpperCase())) : `${dateLisible(jour, { weekday: 'long', day: 'numeric' }).replace(/^./, (c) => c.toUpperCase())}, ${quand}`;
}
// Ce qui n'est ni un J ni la séance d'anatomie. `rang` : plusieurs blocs de cartes le même jour.
export function vueAutrePlace(p: Place, rang = 0, m: IdMatiere | null = null, action: (() => HTMLElement | null) | null = null): BlocJour {
  const texte = { cartes: 'Cartes à revoir', eclair: 'J éclair', reserve: 'Gardé pour les J0 de tes cours du jour', anatomie: 'Anatomie, au chronomètre', relire: RELIRE, j: '' }[p.genre], duree = texteDuree(p.fin - p.debut);
  const ou = { cartes: 'Durée estimée, à 10 s par carte. Elles sont aussi dans l\'onglet Flashcards.', eclair: 'Il est aussi dans l\'onglet Flashcards.', reserve: 'Aucun autre J n\'est placé à ces heures-là.', anatomie: '', relire: 'Facultatif : relis ton cours du jour tant qu\'il est frais. Ce n\'est pas un J : rien à noter, et rien ne s\'accumule si tu le sautes. Ce jour-là, pas de cartes d\'anatomie.', j: '' }[p.genre];
  const nom = m && p.genre !== 'relire' ? matiere(m)!.court : null; // un seul bloc pour tous les CM d'anatomie du jour : aucune n'est nommée
  return {
    cle: `${p.genre}:${rang}`, debut: p.debut, fin: p.fin, genre: p.genre === 'reserve' ? 'libre' : 'travail', attrs: { [`data-place-${p.genre}`]: `${p.debut}` },
    couleur: p.genre === 'reserve' ? 'couleur-libre' : m ? couleurDe(m) : p.genre === 'cartes' ? 'couleur-cartes' : 'couleur-eclair', icone: { cartes: 'Layers', eclair: 'Zap', reserve: 'Lock', anatomie: iconeDeMatiere(CIBLE_ANATOMIE.m), relire: 'BookOpen', j: '' }[p.genre],
    titre: texte, sous: [nom, duree, p.genre === 'relire' ? 'facultatif' : null], aFaire: p.genre !== 'reserve' && p.genre !== 'relire', actif: true, detail: () => [titreDetail(texte), h('p', {}, ...parPoints([nom, duree])), ou ? h('p', { class: 'detail' }, ou) : null, action?.() ?? null],
  };
}
const actions = (...x: HTMLElement[]): HTMLElement => h('div', { class: 'dj-actions' }, ...x);
// Les séances de cartes à lancer : une par matière qui en a, la commencée d'abord, avec son nombre de cartes. Sert aussi à « Ensuite », à la fin d'une séance.
export function cartesParMatiere(matieres: IdMatiere[]): { m: IdMatiere; commencee: boolean; compte: string }[] {
  const l = matieres.map((m) => ({ m, vue: revision.enCours({ g: 'matiere', m, c: null, p: null }), n: revision.contenu({ g: 'matiere', m, c: null, p: null }).length })).filter((x) => x.vue || x.n).sort((a, b) => Number(!!b.vue) - Number(!!a.vue));
  return l.map(({ m, vue, n }) => ({ m, commencee: !!vue, compte: pluriel(vue ? vue.reste.length + vue.revoir.length : n, 'carte') }));
}
// Une séance par matière, comme dans l'onglet Flashcards : la première en grand, les autres dessous.
function boutonsCartes(matieres: IdMatiere[]): HTMLElement | null {
  const l = cartesParMatiere(matieres);
  if (!l.length) return null;
  return h('div', {}, h('p', {}, `${l.length > 1 ? 'D\'abord ' : ''}${matiere(l[0]!.m)!.court}, ${l[0]!.compte}`), actions(...l.map(({ m, commencee, compte }, i) => {
    const nom = matiere(m)!.court, geste = commencee ? 'Reprendre' : 'Commencer';
    return bouton(i ? `${nom}, ${compte}` : geste, () => lancerSeance({ g: 'matiere', m, planning: true }), i ? '' : 'principal grand', { 'data-commencer-cartes': m, 'aria-label': `${geste} : cartes à revoir, ${nom}, ${compte}`, ...verrou() });
  })));
}
// Aujourd'hui : une séance de cartes commencée d'ici ou de l'onglet Flashcards, alors que plus aucun bloc de cartes ne la montre.
export function cartesCommencees(x: ListeJour): HTMLElement[] {
  const montrees = x.places.some((p) => p.genre === 'cartes') ? x.aRevoir : [];
  return revision.aReprendre().filter(({ seance: s }) => s.g === 'matiere' && !montrees.includes(s.m)).map(({ seance: s }) => h('div', { class: 'message-court', 'data-cartes-commencees': s.m }, h('span', {}, `Cartes à revoir, ${matiere(s.m)!.court} : séance commencée`), bouton('Reprendre', () => lancerSeance({ g: 'matiere', m: s.m, planning: true }), 'accent petit', { 'aria-label': `Reprendre : cartes à revoir, ${matiere(s.m)!.court}`, ...verrou() })));
}
// Ce qui n'a pas de place dans mes plages : dit, jamais placé ailleurs.
// Lance le J éclair d'aujourd'hui, ou le reprend ; `null` : rien à y réviser, ou déjà fait.
function boutonEclair(commencer: string, reprendre: string, classe: string): HTMLElement | null {
  const s = revision.eclair().etat, texte = s === 'encours' ? reprendre : commencer;
  return s === 'pret' || s === 'encours' ? bouton(texte, () => lancerSeance({ g: 'eclair', planning: true }), classe, { [s === 'encours' ? 'data-reprendre-eclair' : 'data-commencer-eclair']: '', 'aria-label': texte.includes('J éclair') ? texte : `${texte} : J éclair`, disabled: base.lectureSeule !== null }) : null;
}
// Pas de place aujourd'hui pour le J éclair : il reste faisable, sans heure, jamais dans Google Agenda ni en retard (décision du 31/12/2026).
export const eclairFacultatif = (m: Manque): HTMLElement[] => { const b = m.eclair ? boutonEclair('J éclair (facultatif)', 'Reprendre le J éclair (facultatif)', '') : null; return b ? [h('div', { class: 'actions', 'data-eclair-facultatif': '' }, b)] : []; };
export const phraseManque = (m: Manque): HTMLElement[] => { const l = [m.cartes > 0 ? `${texteDuree(m.cartes)} de cartes à revoir` : '', m.eclair ? 'le J éclair (20 min)' : ''].filter(Boolean); const r = m.relire ? [h('p', { class: 'detail', 'data-relire-sans-place': '' }, `${RELIRE} (15 min, facultatif) : pas de créneau libre ce jour-là.`)] : []; return l.length ? [...r, h('p', { class: 'detail', 'data-manque': `${m.cartes}${m.eclair ? '+eclair' : ''}` }, `Pas de place dans tes plages pour ${l.join(' ni pour ')}.`)] : r; };
// L'heure où finit ma journée de travail : J, cartes, anatomie et J éclair compris.
export const phraseFin = (places: { fin: number; genre?: Place['genre'] }[]): HTMLElement[] => { const fins = places.filter((p) => p.genre !== 'reserve' && p.genre !== 'relire').map((p) => p.fin); return fins.length ? [h('p', { class: 'detail', 'data-fin-journee': String(Math.max(...fins)) }, `Ta journée finit à ${texteHeure(Math.max(...fins))}.`)] : []; };
// Les places du plan qui ne sont pas des J, avec leur rang.
export function autresPlaces(places: Place[], jour: number, sauf: Place['genre'][] = [], aRevoir: IdMatiere[] = []): BlocJour[] {
  const rangs = new Map<string, number>();
  return places.filter((p) => p.genre !== 'j' && !sauf.includes(p.genre)).map((p) => {
    const n = rangs.get(p.genre) ?? 0;
    rangs.set(p.genre, n + 1);
    const x = p.genre === 'eclair' && jour <= tableau.aujourdhui() + 1 ? revision.eclair(jour) : null, veille = x?.etat === 'pret' && !!x.veille;
    const e = jour === tableau.aujourdhui() || veille ? x : null; // demain : sa matière dépend de ce que je fais d'ici là, sauf la veille d'une colle
    // Aujourd'hui seulement : les mêmes séances que dans l'onglet Flashcards ; leur fin ramène ici.
    const action = jour !== tableau.aujourdhui() ? null : p.genre === 'cartes' ? () => boutonsCartes(aRevoir)
      : p.genre === 'eclair' ? () => { const b = boutonEclair('Commencer', 'Reprendre', 'principal grand'); return b && actions(b); } : null;
    return vueAutrePlace(p, n, e && 'm' in e ? e.m : p.genre === 'anatomie' || p.genre === 'relire' ? CIBLE_ANATOMIE.m : null, action);
  });
}
// Dans l'ordre des heures ; sans heure, à la fin.
export const dansLOrdre = (l: BlocJour[]): BlocJour[] => [...l].sort((a, b) => (a.debut ?? Infinity) - (b.debut ?? Infinity) || 0);

// ---- les jours suivants ---------------------------------------------------------------------------------------------------------------------------------
// Un J d'un cours importé, pas encore ajouté : dit « prévu », jamais à commencer ni à noter.
export const mentionPrevu = (): HTMLElement => h('span', { class: 'mention', 'data-prevu': '' }, 'prévu');
export const CLASSE_PREVU = ' j-prevu';
export const phrasePrevu = (j0: number): string => `Prévu d'après ton emploi du temps. ${j0 === tableau.aujourdhui() ? 'À la fin du CM' : 'Le jour du CM, une fois fini'}, le site ajoute ce cours tout seul : le vrai J prend sa place.`;
// ---- un J qui a changé de jour ------------------------------------------------------------------------------------------------------------------------------
const jourCourt = (jour: number): string => dateLisible(jour, { weekday: 'long', day: 'numeric' });
// À son nouveau jour : le jour où il était prévu, discrètement.
export const mentionDeplace = (e: Entree): HTMLElement | null => (e.deplace ? h('span', { class: 'mention', 'data-deplace': isoDe(e.date) }, `prévu ${jourCourt(e.date)}`) : null);
// À son jour d'origine : où il est passé. `court` : dans une liste.
export function texteAilleurs(a: Ailleurs | undefined): string {
  if (!a) return 'plus de place avant le 19 avril';
  if ('avec' in a) return `regroupé avec le J${a.avec.split(':').at(-1)!.replace('R', '')}`;
  return `${a.jour === tableau.aujourdhui() + 1 ? 'demain' : jourCourt(a.jour)}, ${heures(a)}`;
}
// Aujourd'hui sans aucun J parce qu'ils sont à d'autres jours : où ils sont, en une ligne (« 3 J passés à demain, 1 à jeudi 14 »).
export function phraseTousPartis(l: Entree[], ailleurs: ReadonlyMap<string, Ailleurs>): HTMLElement | null {
  const jours = new Map<number, number>();
  let regroupes = 0;
  for (const e of l) { const a = ailleurs.get(e.id); if (!a) continue; if ('avec' in a) regroupes++; else jours.set(a.jour, (jours.get(a.jour) ?? 0) + 1); }
  const ou = [...jours].sort(([a], [b]) => a - b).map(([jour, n], i) => `${n} J ${i ? '' : n > 1 ? 'passés ' : 'passé '}à ${jour === tableau.aujourdhui() + 1 ? 'demain' : jourCourt(jour)}`);
  if (regroupes) ou.push(`${regroupes} J regroupé${regroupes > 1 ? 's' : ''} avec un autre`);
  return ou.length ? h('p', { class: 'vide court', 'data-tous-partis': '' }, `${ou.join(', ')}.`) : null;
}
export const phrasePartis = (l: Entree[], ailleurs: ReadonlyMap<string, Ailleurs>, titre: (l: Ligne) => string): HTMLElement[] => (l.length ? [h('p', { class: 'detail', 'data-partis': String(l.length) }, `${l.length > 1 ? 'Passés à un autre jour' : 'Passé à un autre jour'}, faute de place : ${l.map((e) => `${nomEntree(e)} de « ${titre(e.ligne)} » (${texteAilleurs(ailleurs.get(e.id))})`).join(' ; ')}.`)] : []);

export interface VueSuite { avant: HTMLElement[]; blocs: BlocJour[]; attrs: Record<string, string>; vide: HTMLElement | null; apres: HTMLElement[]; facultatif?: BlocJour[] } // facultatif : « Si tu veux avancer »
// `vue` : ce que services/tableau.ts a calculé pour ce jour-là, avec une heure de début et de fin pour chaque J. Un J déjà dû aujourd'hui s'y commence et s'y note ; les autres ne donnent que leur fiche (`dire.actions`).
export function vueSuite(jour: number, vue: { demain: ListeJour } | { aVenir: JourAVenir }, dire: { titre: (l: Ligne) => string; pages: (l: Ligne) => string; cours: BlocJour[]; actions: (e: Entree, cle: string) => (HTMLElement | null)[] }, redessine: () => void): VueSuite {
  const occupes = [...vuesOccupees(jour, redessine), ...dire.cours];
  const prevu = (e: Entree, place: { debut: number; fin: number }, attrs: Record<string, string>): BlocJour => {
    const { ligne } = e, [court, groupe] = nomEntree(e).split(/, (.*)/s), titre = `${court} · ${dire.titre(ligne)}`;
    return {
      cle: `j:${e.id}`, debut: place.debut, fin: place.fin, genre: 'travail', attrs, couleur: `${couleurDe(ligne.m)}${ligne.prevu ? CLASSE_PREVU : ''}`, icone: iconeDeMatiere(ligne.m), titre, sous: [ligne.prevu ? mentionPrevu() : null, matiere(ligne.m)!.court, texteDuree(e.duree), nbQuestions(e), groupe ?? null, mentionDeplace(e)], aFaire: true, actif: true,
      detail: () => [titreDetail(titre), h('p', {}, ...parPoints([matiere(ligne.m)!.court, texteDuree(e.duree), mentionDeplace(e)])), h('p', { class: 'detail' }, ...parPoints([groupe ?? null, `cours du ${dateLisible(ligne.j0)}`, ligne.prevu ? null : dire.pages(ligne)])), ligne.prevu ? h('p', { class: 'detail', 'data-detail-prevu': '' }, phrasePrevu(ligne.j0)) : null, ...dire.actions(e, `j:${e.id}`)],
    };
  };
  if ('demain' in vue) {
    const x = vue.demain;
    const blocs = dansLOrdre([...occupes, ...[...x.aujourdhui, ...x.prevus].map((e) => prevu(e, e.place, { 'data-demain': e.id })), ...autresPlaces(x.places, jour)]);
    return {
      avant: [x.vacances ? h('p', { class: 'detail' }, 'C\'est les vacances : rien n\'est obligatoire.') : x.repos ? grandRepos({ 'data-demain-repos': '' }, null, null) : vueMatin(jour, redessine)],
      blocs, attrs: { 'data-plan-demain': String(x.aujourdhui.length + x.prevus.length) }, vide: x.repos ? null : h('p', { class: 'vide', 'data-plan-demain': '0' }, 'Rien de prévu.'),
      apres: [...phraseFin(x.places), ...phraseManque(x.manque), ...phrasePartis([...x.sansPlace, ...x.prevusSansPlace], x.ailleurs, dire.titre), ...(x.repos ? [] : [h('p', { class: 'detail' }, 'En supposant que tu fais tout ce qui a une place aujourd\'hui.')])],
    };
  }
  if (tableau.repos(jour)) return { avant: [grandRepos({ 'data-indicatif-repos': '' }, null, null)], blocs: dansLOrdre(occupes), attrs: {}, vide: null, apres: [] };
  const x = vue.aVenir;
  return {
    avant: [], blocs: dansLOrdre([...occupes, ...x.places.map(({ prevue: e, debut, fin }) => prevu(e, { debut, fin }, { 'data-a-venir': e.id })), ...autresPlaces(x.autres, jour)]), attrs: { 'data-plan-a-venir': String(x.places.length) },
    vide: h('p', { class: 'vide', 'data-plan-a-venir': '0' }, jour >= DERNIER_TOUR ? 'Depuis le 19 avril, plus aucun J.' : 'Rien de prévu pour l\'instant.'),
    apres: [...phraseFin([...x.places, ...x.autres]), ...phraseManque(x.manque), ...phrasePartis(x.partis, x.ailleurs, dire.titre), h('p', { class: 'detail' }, `Si tu fais tout ce qui est prévu d'ici là : les J de tes cours importés y sont déjà (« prévu »), pas ceux des cours pas encore importés.`)],
  };
}
// Le total qui attend, et l'alerte seulement s'il monte deux dimanches de suite.
export function vueRetard(sansPlace: number): HTMLElement[] {
  const { attentes, monte } = tableau.retard();
  const t = tableau.enAttente();
  return [
    monte ? h('p', { class: 'message alerte-texte', role: 'status', 'data-retard-monte': '' }, `Ton retard monte depuis deux dimanches : ${attentes.map((a) => texteDuree(a.minutes)).join(', puis ')} en attente.`) : null,
    sansPlace && t.nombre ? h('p', { class: 'detail', 'data-attente': String(t.nombre) }, `En tout, ${pluriel(t.nombre, 'séance')} à faire, soit ${texteDuree(t.minutes)}, celles d'aujourd'hui comprises.`) : null,
  ].filter((x): x is HTMLParagraphElement => x !== null);
}
