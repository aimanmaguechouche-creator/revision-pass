// L'écran du tutorat (étape 13 bis, aperçus 4 et 5), dans l'onglet Planning : une semaine de colles et de séances, et la fenêtre pour en ajouter ou en changer une.
import { lundiDe } from '../domain/emploiDuTemps';
import { rangDe } from '../domain/chapitres';
import { matiere, type IdMatiere } from '../domain/matieres';
import { MINUIT, texteHeure } from '../domain/plages';
import { dateLisible, vacancesLe } from '../domain/revision';
import { texteDuree } from '../domain/tableau';
import { DUREE_MAX, DUREE_MIN, DUREE_PAS, DUREE_TUTORAT, heuresTutorat, NOM_GENRE, objetTutorat, titreTutorat, type Creneau } from '../domain/tutorat';
import { chapitreMontre, chapitres } from '../services/cours';
import { base } from '../services/donnees';
import { etatFlashcards, nomsChapitres, tableau, tutorat } from '../services/flashcards';
import { bouton } from './bouton';
import { dejaVu } from './choixChapitre';
import type { GestesCours } from './coursImportes';
import { h } from './dom';
import { messageAnnulable, messageDiscret } from './enregistre';
import { icone } from './icones';
import type { BlocJour } from './journee';
import { nomChap } from './nomChapitre';
import { pucesMatieres, segments } from './segments';
import { couleurDe, iconeDeMatiere, tuileMatiere } from './tuile';

type Gestes = Pick<GestesCours, 'redessine' | 'avant' | 'agir'>;
const HEURES = [13, 14, 15, 16, 17, 18], MINUTES: [number, string][] = [[0, 'pile'], [15, '15'], [30, '30']];
const DERNIER_JOUR = 3; // le tutorat a lieu du lundi au jeudi
let lundiVu: number | null = null; // la semaine montrée ; null : celle du moment
interface Saisie extends Omit<Creneau, 'm' | 'debut' | 'chapitres'> { m: IdMatiere | null; debut: number | null; tous: boolean; choisis: Set<number>; avant: Creneau | null }
let saisie: Saisie | null = null; // gardée tant que l'app est ouverte
export const fermerTutorat = (): void => { saisie = null; };
const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
const jourNom = (jour: number, o: Intl.DateTimeFormatOptions = { weekday: 'long' }): string => dateLisible(jour, o);
// Je remplis le tutorat en fin de semaine : du vendredi au dimanche, la semaine suivante, sauf s'il reste un créneau dans celle-ci.
function semaineDuMoment(): number {
  const auj = tableau.aujourdhui(), l = lundiDe(auj);
  return auj > l + DERNIER_JOUR && !tutorat.tous().some((c) => c.jour >= auj && c.jour < l + 7) ? l + 7 : l;
}
// « J éclair mardi soir » : la veille, si le J éclair existe et peut encore avoir lieu.
function veille(c: Creneau): string | null {
  const v = c.jour - 1, auj = tableau.aujourdhui();
  if (c.genre !== 'colle' || !etatFlashcards().jEclair || v < auj || tableau.repos(v) || vacancesLe(v, tableau.lesVacances())) return null;
  return v === auj ? 'J éclair ce soir' : `J éclair ${jourNom(v)} soir`;
}
const quels = (c: Creneau): string => (c.genre === 'seance' ? 'exercices' : c.chapitres === null ? 'tous les chapitres vus' : `${c.chapitres.length} chapitre${c.chapitres.length > 1 ? 's' : ''}`);
const neuve = (lundi: number): Saisie => { const auj = tableau.aujourdhui(); return { id: crypto.randomUUID(), genre: 'colle', m: null, jour: Math.min(lundi + DERNIER_JOUR, Math.max(lundi, auj)), debut: 17 * 60, duree: DUREE_TUTORAT, tous: true, choisis: new Set(), avant: null }; };
const modifier = (c: Creneau): Saisie => ({ ...c, tous: c.chapitres === null, choisis: new Set((c.chapitres ?? []).map((n) => chapitreMontre(c.m, n))), avant: c });

// Dans la semaine comme dans « Ma journée » : ce qui distingue une colle ou une séance d'un J de la même matière.
const etiquetteTutorat = (): HTMLElement => { const e = h('span', { class: 'etiquette-tutorat', 'data-etiquette-tutorat': '' }, 'TUTORAT'); e.prepend(icone('GraduationCap', 15)); return e; };

export function vueTutorat(g: Gestes): HTMLElement[] {
  const auj = tableau.aujourdhui(), lundi = lundiVu ?? semaineDuMoment(), l = tutorat.tous().filter((c) => c.jour >= lundi && c.jour < lundi + 7);
  const aller = (n: number): void => { lundiVu = lundi + n; g.redessine(); };
  const ajouter = bouton('Ajouter une colle ou une séance', () => { g.avant(); saisie = neuve(lundi); g.redessine(); }, 'principal grand', { 'data-ajouter-tutorat': '', ...verrou() });
  ajouter.prepend(icone('Plus', 20));
  return [h('div', { class: 'tutorat-haut' }, bouton('‹', () => aller(-7), 'fleche-semaine', { 'aria-label': 'Semaine d\'avant' }), h('h2', {}, `Tutorat · semaine du ${dateLisible(lundi, { day: 'numeric', month: 'long' })}`), bouton('›', () => aller(7), 'fleche-semaine', { 'aria-label': 'Semaine d\'après' })),
    h('section', { class: 'tutorat', 'data-tutorat': String(l.length) },
      l.length ? h('ul', { class: 'liste-tutorat' }, ...l.map((c) => {
        const v = veille(c), b = h('button', { type: 'button', class: `rang-tutorat ${couleurDe(c.m)}${c.jour < auj ? ' passe' : ''}`, 'data-creneau': c.id, 'aria-label': `Modifier : ${titreTutorat(c)}, ${jourNom(c.jour, { weekday: 'long', day: 'numeric', month: 'long' })}, ${heuresTutorat(c)}` },
          h('span', { class: 'rang-date' }, h('span', {}, jourNom(c.jour)), h('strong', {}, String(new Date(c.jour * 86_400_000).getUTCDate()))), tuileMatiere(c.m, 58),
          h('span', { class: 'rang-textes' }, etiquetteTutorat(), h('strong', {}, titreTutorat(c)), h('span', {}, `${heuresTutorat(c)} · ${quels(c)}`)), v ? h('span', { class: 'badge-eclair', 'data-veille': '' }, icone('Zap', 18), v) : null);
        b.addEventListener('click', () => { g.avant(); saisie = modifier(c); g.redessine(); });
        return h('li', {}, b);
      })) : h('p', { class: 'vide' }, 'Rien cette semaine. Ajoute tes colles et tes séances : le site garde leurs heures, et te fait réviser la veille d\'une colle.'),
      ajouter)];
}

export function fenetreTutorat(g: Gestes): { titre: string; contenu: HTMLElement } | null {
  const s = saisie;
  if (!s) return null;
  const lundi = lundiDe(s.jour), colle = s.genre === 'colle', { m } = s;
  const bloc = (nom: string, ...x: (Node | null)[]): HTMLElement => h('div', { class: 'form-bloc' }, h('span', { class: 'champ-nom' }, nom), ...x);
  const liste = m ? chapitres().filter((c) => c.matiere === m).sort((a, b) => rangDe(a) - rangDe(b)) : [];
  // Un chapitre que je ne vois plus (fiche partie) reste choisi : il ne disparaît pas sans que je le décide.
  const caches = [...s.choisis].filter((n) => !liste.some((c) => c.numero === n)).length;
  const enregistrer = async (): Promise<void> => {
    const manque = !m ? 'Choisis la matière.' : s.debut === null ? 'Choisis l\'heure de début.' : s.debut < 4 * 60 ? 'Un créneau commence après 4 h.' : s.debut + s.duree > MINUIT ? 'Un créneau finit avant minuit.' : colle && !s.tous && !s.choisis.size ? 'Choisis au moins un chapitre, ou « Tous ceux déjà vus ».' : null;
    if (manque) { await g.agir(() => Promise.reject(new Error(manque))); return; }
    const memes = s.avant?.m === m ? s.avant.chapitres ?? [] : []; // le même chapitre garde le numéro déjà écrit
    const c: Creneau = { id: s.id, genre: s.genre, m: m!, jour: s.jour, debut: s.debut!, duree: s.duree, chapitres: colle && !s.tous ? [...s.choisis].map((n) => memes.find((x) => chapitreMontre(m!, x) === n) ?? n).sort((a, b) => a - b) : null };
    if (await g.agir(async () => { const r = await tutorat.poser(c, s.avant); if (r && saisie === s) { saisie = null; lundiVu = lundiDe(c.jour); } return r; })) { g.redessine(); messageDiscret(s.avant ? 'Créneau modifié' : `${NOM_GENRE[c.genre]} ajoutée, ${jourNom(c.jour)} ${heuresTutorat(c)}`); }
  };
  const supprimer = async (): Promise<void> => {
    const c = s.avant!;
    if (await g.agir(async () => { const r = await tutorat.supprimer(c); if (r) saisie = null; return r; })) { g.redessine(); messageAnnulable(`${NOM_GENRE[c.genre]} supprimée`, () => g.agir(() => tutorat.restaurer(`reglages:tutorat:${c.id}`))); }
  };
  // Du lundi au jeudi. Un créneau déjà enregistré un autre jour garde le sien, tant que je ne le change pas.
  const jours = [...Array.from({ length: DERNIER_JOUR + 1 }, (_, k) => lundi + k), ...(s.avant && s.avant.jour > lundi + DERNIER_JOUR && lundiDe(s.avant.jour) === lundi ? [s.avant.jour] : [])].map((jour) => {
    const b = h('button', { type: 'button', class: 'jour-tutorat', 'aria-pressed': String(jour === s.jour), 'data-jour-tutorat': String(jour - lundi), 'aria-label': jourNom(jour, { weekday: 'long', day: 'numeric', month: 'long' }) }, h('strong', {}, jourNom(jour, { weekday: 'short' }).replace('.', '').replace(/^./, (x) => x.toUpperCase())), h('span', {}, String(new Date(jour * 86_400_000).getUTCDate())));
    b.addEventListener('click', () => { s.jour = jour; g.redessine(); });
    return b;
  });
  const pas = (n: number): void => { s.duree = Math.min(DUREE_MAX, Math.max(DUREE_MIN, s.duree + n)); g.redessine(); };
  const fin = (): string => (s.debut === null ? '' : s.debut + s.duree > MINUIT ? 'finit après minuit' : `jusqu'à ${texteHeure(s.debut + s.duree)}`);
  const finit = h('span', { class: 'detail', 'data-fin-tutorat': '' }, fin());
  // L'heure, puis « pile », « 15 » ou « 30 ». Un ancien créneau à une autre heure la garde, et l'écran le dit, tant que je n'en choisis pas une.
  const h0 = s.debut === null ? null : Math.floor(s.debut / 60), m0 = s.debut === null ? null : s.debut % 60, connue = h0 !== null && HEURES.includes(h0) && MINUTES.some(([m]) => m === m0);
  const poser = (heure: number, minute: number): void => { s.debut = heure * 60 + minute; g.redessine(); };
  const debut = h('div', { class: 'heure-tutorat', 'data-heure-tutorat': s.debut === null ? '' : String(s.debut) },
    segments(HEURES.map((x) => ({ valeur: String(x), texte: `${x} h`, attrs: { 'data-heure': String(x) } })), connue ? String(h0) : '', (v) => poser(Number(v), connue ? m0! : 0), 'Heure de début'),
    segments(MINUTES.map(([m, texte]) => ({ valeur: String(m), texte, attrs: { 'data-minute': String(m) } })), connue ? String(m0) : '', (v) => poser(connue ? h0! : HEURES.includes(h0 ?? 0) ? h0! : 17, Number(v)), 'Minutes'),
    connue || s.debut === null ? null : h('p', { class: 'detail', 'data-ancienne-heure': '' }, `Heure enregistrée : ${texteHeure(s.debut)}. Elle reste tant que tu n'en choisis pas une autre.`));
  return { titre: s.avant ? `Modifier · ${NOM_GENRE[s.avant.genre].toLowerCase()}` : 'Ajouter au tutorat', contenu: h('section', { class: 'formulaire form-tutorat', 'data-formulaire-tutorat': '' },
    segments([{ valeur: 'colle', texte: 'Colle' }, { valeur: 'seance', texte: 'Séance' }], s.genre, (v) => { s.genre = v; g.redessine(); }, 'Colle ou séance'),
    bloc('Matière', pucesMatieres(m, (v) => { s.m = v; s.choisis = new Set(s.avant && s.avant.m === v ? modifier(s.avant).choisis : []); g.redessine(); })),
    bloc(`Jour, semaine du ${dateLisible(lundi, { day: 'numeric', month: 'long' })}`, h('div', { class: 'jours-tutorat', role: 'group', 'aria-label': 'Jour' }, ...jours)),
    bloc('Début', debut), bloc('Durée', h('span', { class: 'pages-cadre' }, bouton('−', () => pas(-DUREE_PAS), 'petit pas', { 'aria-label': 'Un quart d\'heure de moins', disabled: s.duree <= DUREE_MIN }), h('span', { class: 'pages-texte' }, h('strong', { 'data-duree-tutorat': '' }, texteDuree(s.duree)), finit), bouton('+', () => pas(DUREE_PAS), 'petit pas', { 'aria-label': 'Un quart d\'heure de plus', disabled: s.duree >= DUREE_MAX }))),
    colle ? bloc('Chapitres de la colle', segments([{ valeur: 'tous', texte: 'Tous ceux déjà vus' }, { valeur: 'choix', texte: 'Je choisis' }], s.tous ? 'tous' : 'choix', (v) => { s.tous = v === 'tous'; g.redessine(); }, 'Chapitres de la colle'),
      s.tous ? null : !m ? h('p', { class: 'detail' }, 'Choisis d\'abord la matière.') : liste.length ? h('ul', { class: 'liste-chapitres', 'data-chapitres-colle': String(liste.length) }, ...liste.map((c) => {
        const oui = s.choisis.has(c.numero), b = h('button', { type: 'button', class: `choix-chapitre ${couleurDe(m)}`, role: 'checkbox', 'aria-checked': String(oui), 'data-chapitre-colle': c.cle }, h('span', { class: `rond-choix${oui ? ' oui' : ''}`, 'aria-hidden': 'true' }, icone('Check', 18)), h('span', { class: 'choix-textes' }, h('strong', {}, nomChap(c)), dejaVu(c).vu ? h('span', {}, 'déjà vu') : null));
        b.addEventListener('click', () => { if (oui) s.choisis.delete(c.numero); else s.choisis.add(c.numero); g.redessine(); });
        return h('li', {}, b);
      })) : h('p', { class: 'detail' }, 'Aucune fiche de cette matière pour l\'instant.'), !s.tous && caches ? h('p', { class: 'detail' }, `${caches} chapitre${caches > 1 ? 's' : ''} choisi${caches > 1 ? 's' : ''} sans fiche en ce moment.`) : null) : null,
    h('div', { class: 'form-fin' }, bouton(s.avant ? 'Enregistrer' : 'Ajouter', enregistrer, 'principal grand', { 'data-valider-tutorat': '', ...verrou() }), s.avant ? bouton('Supprimer', supprimer, 'large', { 'data-supprimer-tutorat': '', ...verrou() }) : null)) };
}

// Une colle ou une séance, à sa place dans « Ma journée ».
export function vueCreneau(c: Creneau, g: GestesCours): BlocJour {
  const id = objetTutorat(c.id), b = { ...c, id, fin: c.debut + c.duree } as never, v = veille(c), fini = g.mention(id, b);
  return {
    cle: id, debut: c.debut, fin: c.debut + c.duree, genre: 'libre', attrs: { 'data-creneau-jour': c.id }, couleur: `${couleurDe(c.m)} du-tutorat`, icone: iconeDeMatiere(c.m), titre: titreTutorat(c), sous: [etiquetteTutorat(), quels(c), fini], aFaire: false, actif: !fini, sansHeuresEnTete: true,
    detail: () => [h('div', { class: 'dj-cours' }, tuileMatiere(c.m, 58), h('div', {}, etiquetteTutorat(), h('p', { class: 'detail', 'data-detail-heures': '' }, heuresTutorat(c)), h('h2', {}, `${NOM_GENRE[c.genre]} · ${matiere(c.m)!.court}`))),
      c.genre === 'colle' ? h('ul', { class: 'chapitres-colle' }, ...nomsChapitres(c).split('\n').map((x) => h('li', {}, x))) : null, h('p', { class: 'detail' }, `Puis 15 min de pause.${v ? ` ${v}.` : ''}`), g.mention(id, b),
      h('div', { class: 'dj-actions' }, bouton('Modifier', () => { g.avant(); saisie = modifier(c); g.redessine(); }, 'large', { 'data-modifier-creneau': c.id, ...verrou() }), g.fini(id, { ...(b as object), jour: c.jour } as never))],
  };
}
