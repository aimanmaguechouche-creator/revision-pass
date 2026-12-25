// Onglet Planning, étape 13 : ce que je dis d'une journée (« Occupé », « C'est fini », fin des cours du matin) et les jours suivants.
// Rien n'est calculé ici : les heures viennent de services/tableau.ts, et chaque appui est enregistré tout de suite (réglage « journee:<date> »).
import { nomEvenement, type Passage } from '../domain/agenda';
import { matiere } from '../domain/matieres';
import { DERNIER_TOUR, minuteDuJour } from '../domain/methodeJ';
import type { Place, Prevue } from '../domain/placement';
import { MINUIT, texteHeure, TYPES_BLOC, type Bloc, type TypeBloc } from '../domain/plages';
import { dateLisible, isoDe, jourDe } from '../domain/revision';
import { nomEntree, texteDuree } from '../domain/tableau';
import { base } from '../services/donnees';
import { agenda, compterEvenements, laJournee, modifierJournee, tableau } from '../services/flashcards';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement, messageAnnulable } from './enregistre';
import { champHeure } from './heure';

export const heures = (p: Pick<Place, 'debut' | 'fin'>): string => `${texteHeure(p.debut)} – ${texteHeure(p.fin)}`;
const nomBloc = (t: TypeBloc): string => TYPES_BLOC.find(([x]) => x === t)![1];
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
// Gardés tant que l'app est ouverte.
let occupe: { iso: string; debut: number | null; fin: number | null; type: TypeBloc } | null = null;
let regarde: number | null = null; // jour regardé dans « Les jours suivants » ; null : demain
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const maintenant = (): number => minuteDuJour(Date.now());

// ---- « Occupé » : un jour, un début, une fin, un type -------------------------------------------------------------------------------------------
export function boutonOccupe(redessine: () => void): HTMLElement {
  return bouton('Occupé', () => {
    const des = Math.min(22 * 60, Math.ceil((maintenant() + 1) / 60) * 60);
    occupe ??= { iso: isoDe(tableau.aujourdhui()), debut: des, fin: des + 60, type: 'cours' };
    redessine();
  }, 'petit', { 'data-occupe': '', ...verrou() });
}
export function vueOccupe(redessine: () => void): HTMLElement | null {
  const o = occupe;
  if (!o) return null;
  const auj = tableau.aujourdhui();
  const message = h('p', { class: 'message alerte-texte', role: 'status', 'data-occupe-message': '' });
  const date = h('input', { class: 'champ petit', type: 'date', value: o.iso, min: isoDe(auj), 'aria-label': 'Jour occupé' });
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
  return h('section', { class: 'encadre formulaire', 'data-formulaire-occupe': '', 'aria-label': 'Occupé' }, h('h3', { class: 'sous-groupe' }, 'Occupé'),
    h('p', { class: 'detail' }, 'Aucun J ne sera placé à ces heures-là. Après une colle ou une séance du tutorat, 15 min de pause en plus.'),
    h('div', { class: 'actions' }, date, h('span', { class: 'detail' }, 'de'), champHeure('Début', o.debut, (m) => { o.debut = m; }), h('span', { class: 'detail' }, 'à'), champHeure('Fin', o.fin, (m) => { o.fin = m; }), type),
    message, h('div', { class: 'actions' }, bouton('Ajouter', ajouter, 'accent', { 'data-ajouter-occupe': '', ...verrou() }), bouton('Annuler', () => { occupe = null; redessine(); })));
}
// « C'est fini » : seulement pendant le bloc ou l'événement, et on peut l'annuler ; ses heures ne changent pas.
function boutonFini(jour: number, b: Bloc, redessine: () => void): HTMLElement | null {
  const m = maintenant(), pendant = jour === tableau.aujourdhui() && m >= b.debut && m < b.fin;
  const changer = (f: Parameters<typeof modifierJournee>[1]): Promise<void> => enregistrement(modifierJournee(jour, f), 'planning').then(redessine);
  return laJournee(jour).finis[b.id] !== undefined ? bouton('Annuler « C\'est fini »', () => changer((j) => { delete j.finis[b.id]; }), 'petit', { 'data-pas-fini': '', ...verrou() })
    : pendant ? bouton('C\'est fini', () => changer((j) => { j.finis[b.id] = maintenant(); }), 'accent petit', { 'data-cest-fini': '', ...verrou() }) : null;
}
const mentionFini = (jour: number, b: Bloc): HTMLElement | null => { const fini = laJournee(jour).finis[b.id]; return fini === undefined ? null : h('span', { class: 'mention', 'data-fini': '' }, `fini à ${texteHeure(fini)}`); };
// Un événement de Google Agenda qui bloque, à sa place dans la journée. Le site ne le modifie jamais : il peut seulement ne pas le compter.
export const heuresPassage = (p: Passage): string => (p.evenement.jours || (p.debut === 4 * 60 && p.fin === MINUIT + 4 * 60) ? 'toute la journée' : heures(p));
export function neplusCompter(ids: string[], texte: string, redessine: () => void): Promise<void> {
  return enregistrement(compterEvenements(ids, false), 'agenda').then((ok) => { redessine(); if (ok) messageAnnulable(texte, () => compterEvenements(ids, true).then(redessine)); });
}
function vueEvenement(jour: number, p: Passage, redessine: () => void): HTMLElement {
  const nom = nomEvenement(p.evenement);
  return h('li', { class: 'entree-j fixe', 'data-evenement': p.id }, h('div', { class: 'entree-texte' }, h('span', { class: 'entree-quoi' }, h('strong', { class: 'heures' }, heuresPassage(p)), h('span', {}, nom), h('span', { class: 'mention' }, 'Google Agenda'), mentionFini(jour, p))),
    h('div', { class: 'entree-actions' }, boutonFini(jour, p, redessine), bouton('Ne pas compter', () => neplusCompter([p.evenement.id], 'Événement non compté', redessine), 'petit', { 'data-ne-pas-compter': '', 'aria-label': `Ne pas compter : ${nom}, ${heuresPassage(p)}`, ...verrou() })));
}
// Mes blocs « Occupé » et mes événements Google, un jour donné.
export const vuesOccupees = (jour: number, redessine: () => void): { debut: number; element: HTMLElement }[] => [
  ...laJournee(jour).occupes.map((b) => ({ debut: b.debut, element: vueBloc(jour, b, redessine) })), ...agenda.bloque(jour).map((p) => ({ debut: p.debut, element: vueEvenement(jour, p, redessine) })),
];
// Un bloc, à sa place dans la journée.
export function vueBloc(jour: number, b: Bloc, redessine: () => void): HTMLElement {
  const fini = laJournee(jour).finis[b.id];
  const changer = (f: Parameters<typeof modifierJournee>[1]): Promise<void> => enregistrement(modifierJournee(jour, f), 'planning').then(redessine);
  return h('li', { class: 'entree-j fixe', 'data-bloc-occupe': b.id }, h('div', { class: 'entree-texte' }, h('span', { class: 'entree-quoi' }, h('strong', { class: 'heures' }, heures(b)), h('span', {}, `Occupé : ${nomBloc(b.type).toLowerCase()}`), mentionFini(jour, b))),
    h('div', { class: 'entree-actions' },
      boutonFini(jour, b, redessine),
      bouton('Supprimer', async () => { await changer((j) => { j.occupes = j.occupes.filter((x) => x.id !== b.id); delete j.finis[b.id]; }); messageAnnulable('Occupé supprimé', () => modifierJournee(jour, (j) => { j.occupes.push(b); if (fini !== undefined) j.finis[b.id] = fini; }).then(redessine)); }, 'petit', { 'aria-label': `Supprimer : occupé, ${heures(b)}`, ...verrou() })));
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
// Ce qui n'est ni un J ni la séance d'anatomie.
export function vueAutrePlace(p: Place, nCartes?: number): HTMLElement {
  const texte = { cartes: 'Cartes à revoir', eclair: 'J éclair', reserve: 'Gardé pour les J0 de tes cours du jour', anatomie: 'Anatomie, au chronomètre', j: '' }[p.genre];
  return h('li', { class: 'entree-j fixe', [`data-place-${p.genre}`]: `${p.debut}` }, h('span', { class: 'entree-quoi' }, h('strong', { class: 'heures' }, heures(p)), h('span', {}, texte), nCartes ? h('span', { class: 'detail' }, texteDuree(nCartes)) : null));
}
export const dansLOrdre = (l: { debut: number; element: HTMLElement }[]): HTMLElement[] => [...l].sort((a, b) => a.debut - b.debut).map((x) => x.element);

// ---- les jours suivants ---------------------------------------------------------------------------------------------------------------------------------
export function vueSuite(titre: (x: { ligne: Prevue['ligne'] }) => string, redessine: () => void): HTMLElement {
  const demain = tableau.aujourdhui() + 1;
  if (regarde !== null && regarde <= demain) regarde = null;
  const jour = regarde ?? demain;
  const aller = (n: number | null): void => { regarde = n === null || n <= demain ? null : n; redessine(); };
  const date = h('input', { class: 'champ petit', type: 'date', value: isoDe(jour), min: isoDe(demain), 'aria-label': 'Jour à regarder' });
  date.addEventListener('change', () => { const n = jourDe(date.value); date.blur(); aller(n); });
  const quoi = (x: { ligne: Prevue['ligne'] }, nom: string, duree: number): HTMLElement[] => [h('span', { class: 'puce' }, nom), h('span', {}, titre(x)), h('span', { class: 'detail' }, `${matiere(x.ligne.m)!.court}, ${texteDuree(duree)}`)];
  const ligne = (attrs: Record<string, string>, ...x: (Node | null)[]): HTMLElement => h('li', { class: 'entree-j fixe', ...attrs }, h('span', { class: 'entree-quoi' }, ...x));
  const blocs = vuesOccupees(jour, redessine);
  const nomPrevue = (p: Prevue): string => (p.renfort ? `Renfort du J${p.r}` : `J${p.r}`);
  const contenu = (): HTMLElement[] => {
    if (jour === demain) {
      const x = tableau.demain();
      const l = dansLOrdre([...blocs, ...x.aujourdhui.map((e) => ({ debut: e.place.debut, element: ligne({ 'data-demain': e.id }, h('strong', { class: 'heures' }, heures(e.place)), ...quoi(e, nomEntree(e), e.duree)) })), ...x.places.filter((p) => p.genre !== 'j').map((p) => ({ debut: p.debut, element: vueAutrePlace(p) }))]);
      return [
        x.vacances ? h('p', { class: 'detail' }, 'C\'est les vacances : rien n\'est obligatoire.') : x.repos ? h('p', { class: 'detail', 'data-demain-repos': '' }, 'Jour de repos : rien n\'est prévu.') : vueMatin(demain, redessine),
        l.length ? h('ol', { class: 'liste-j', 'data-plan-demain': String(x.aujourdhui.length) }, ...l) : x.repos ? null : h('p', { class: 'vide', 'data-plan-demain': '0' }, 'Rien de prévu.'),
        ...(x.sansPlace.length ? [h('p', { class: 'detail', 'data-demain-sans-place': String(x.sansPlace.length) }, `Pas de place demain : ${x.sansPlace.map((e) => `${nomEntree(e)} de « ${titre(e)} »`).join(', ')}.`)] : []),
        x.repos ? null : h('p', { class: 'detail' }, 'En supposant que tu fais tout ce qui a une place aujourd\'hui.'),
      ].filter((y): y is HTMLElement => y !== null);
    }
    if (tableau.repos(jour)) return [h('p', { class: 'detail', 'data-indicatif-repos': '' }, 'Jour de repos : rien n\'est prévu.'), ...(blocs.length ? [h('ol', { class: 'liste-j' }, ...dansLOrdre(blocs))] : [])];
    const x = tableau.aVenir(jour);
    const l = dansLOrdre([...blocs, ...x.places.map(({ prevue: p, debut }) => ({ debut, element: ligne({ class: 'entree-j fixe indicative', 'data-indicative': p.id }, h('span', { class: 'heures' }, `vers ${texteHeure(debut)}`), ...quoi(p, nomPrevue(p), p.duree)) }))]);
    return [
      l.length || x.journee.length ? h('ol', { class: 'liste-j', 'data-plan-indicatif': String(x.places.length) }, ...x.journee.map((p) => ligne({ class: 'entree-j fixe indicative', 'data-toute-la-journee': p.id }, h('span', { class: 'heures' }, 'toute la journée'), ...quoi(p, nomPrevue(p), p.duree))), ...l) : h('p', { class: 'vide', 'data-plan-indicatif': '0' }, jour >= DERNIER_TOUR ? 'Depuis le 19 avril, plus aucun J.' : 'Rien de prévu pour l\'instant.'),
      h('p', { class: 'detail' }, 'Heures indicatives : ni tes retards, ni les J0 de tes prochains cours n\'y sont.'),
    ];
  };
  return h('section', { 'data-jours-suivants': isoDe(jour) },
    h('div', { class: 'entete-tableau' }, h('h2', { class: 'groupe' }, jour === demain ? `Demain, ${dateLisible(jour)}` : dateLisible(jour, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())),
      h('div', { class: 'actions' }, bouton('‹', () => aller(jour - 1), 'petit pas', { 'aria-label': 'Jour d\'avant', disabled: jour === demain }), date, bouton('›', () => aller(jour + 1), 'petit pas', { 'aria-label': 'Jour d\'après' }), jour === demain ? null : bouton('Demain', () => aller(null), 'petit'))),
    ...contenu());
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
