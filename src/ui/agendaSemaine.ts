// Onglet Agenda (étape 14) : la semaine, en Liste ou en Grille, et la fiche de ce que je touche. Rien n'est calculé ici (domain/semaine.ts) ni écrit : les
// boutons des fiches sont ceux de « Ma journée » (ui/ficheJ.ts et les détails partagés). Google Agenda n'est que lu. Seule nouvelle donnée : la vue
// choisie, une clé de cet appareil, jamais sauvegardée.
import { nomEvenement } from '../domain/agenda';
import { lundiDe } from '../domain/emploiDuTemps';
import { idDe } from '../domain/faireJ';
import { estRenfort, DERNIER_TOUR, minuteDuJour, type Entree } from '../domain/methodeJ';
import { matiere, MATIERES, type IdMatiere } from '../domain/matieres';
import { dateLisible, isoDe, vacancesLe } from '../domain/revision';
import {
  bornes, disposer, hautDe, heure, heuresBloc, nomJ, ouvertureGrille, PX_HEURE, sansAucunJour, sansJ, semaine,
  type BlocSemaine, type Colonne, type Semaine, type Sources,
} from '../domain/semaine';
import { nomEntree, texteDuree } from '../domain/tableau';
import { consigner } from '../services/journal';
import { base } from '../services/donnees';
import { cleLocale } from '../services/espace';
import { agenda, compterEvenements, emploi, etatFlashcards, laJournee, lesReglagesAgenda, revision, surChangementFlashcards, tableau, tutorat } from '../services/flashcards';
import { lireEtatGoogle, surChangementGoogle } from '../services/google';
import { surChangementCours } from '../services/cours';
import { etatLecture, quandLu, suivreEnvoi } from './agenda';
import { bouton } from './bouton';
import { fermerChange, vueChange, vueCours, type GestesCours } from './coursImportes';
import { h } from './dom';
import { enregistrement } from './enregistre';
import { erreursFenetre } from './erreurFenetre';
import { fenetreEtat } from './fenetreEtat';
import { ficheJ, pagesTexte } from './ficheJ';
import { icone } from './icones';
import { choisirPdf } from './importer';
import { autresPlaces, boutonFini, boutonOccupe, cartesCommencees, eclairFacultatif, fermerOccupe, mentionDeplace, mentionFini, phrasePrevu, vueAutrePlace, vueBloc, vueEvenement, vueOccupe } from './journee';
import { demanderAuPlanning } from './planning';
import { parImage, redessinPrudent } from './redessin';
import { partirDeAgenda, partirLire } from './retourLecture';
import { NOM_PUCE, segments } from './segments';
import { fenetreTutorat, fermerTutorat, vueCreneau } from './tutorat';
import { couleurDe } from './tuile';

type Vue = 'liste' | 'grille';
const CLE_VUE = cleLocale('pass.agenda.vue');
const lireVue = (): Vue => { try { return localStorage.getItem(CLE_VUE) === 'grille' ? 'grille' : 'liste'; } catch { return 'liste'; } };
const garderVue = (v: Vue): void => { try { localStorage.setItem(CLE_VUE, v); } catch { /* sans importance */ } };

type Ouverte = { t: 'bloc'; cle: string } | { t: 'attente' } | { t: 'entree'; id: string } | { t: 'plus'; cles: string[] } | null;
// Gardés tant que l'app est ouverte. « Afficher les J » revient à chaque ouverture de l'app.
let afficherJ = true;
// Ce que je retrouve au retour d'une séance ou d'une fiche de cours : la même semaine (et, pour la fiche de cours, ce qui était ouvert).
let aRetrouver: { lundi: number; ouverte: Ouverte } | null = null;
const DOUBLE_APPUI_MS = 350;
const LANCE = '[data-commencer-j],[data-reprendre-j],[data-commencer-cartes],[data-commencer-eclair],[data-reprendre-eclair],[data-commencer-anatomie],[data-reprendre-anatomie]';

// Parti ailleurs que dans la séance ou la fiche du cours : le retour à l'Agenda montre la semaine d'aujourd'hui, comme d'habitude.
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { if (!/^#\/(agenda|planning\/(j|eclair|cartes|anatomie)|cours|flashcards)/.test(location.hash)) aRetrouver = null; });

const jourCourt = (jour: number): string => dateLisible(jour, { weekday: 'long', day: 'numeric' });
const majuscule = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());
const moisDe = (jour: number): string => dateLisible(jour, { month: 'long' });
const numero = (jour: number): string => dateLisible(jour, { day: 'numeric' });
export const titreSemaine = (lundi: number): string => (moisDe(lundi) === moisDe(lundi + 6) ? `${numero(lundi)} – ${numero(lundi + 6)} ${moisDe(lundi)}` : `${numero(lundi)} ${moisDe(lundi)} – ${numero(lundi + 6)} ${moisDe(lundi + 6)}`);
const titreJour = (jour: number): string => `${majuscule(dateLisible(jour, { weekday: 'short' }))} ${numero(jour)}`;

export function ecranAgenda(): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran ecran-agenda', 'data-ecran': 'agenda' });
  let lundi: number | null = aRetrouver?.lundi ?? null; // null : la semaine d'aujourd'hui
  let ouverte: Ouverte = aRetrouver?.ouverte ?? null;
  aRetrouver = null;
  let vue = lireVue();
  let aNoter: string | null = null;
  let occupeOuvert = false;
  let ouverteA = -Infinity;
  let aPlacer: (() => void) | null = null; // dessinée avant d'être à l'écran : il reste à placer la Grille, sans rien recalculer
  let aCadrer = true; // la Grille se place sur l'heure utile à l'ouverture et à chaque changement de semaine ou de vue
  let calculs: ReturnType<typeof tableau.ensemble> | null = null;
  let blocs = new Map<string, BlocSemaine>();
  const ensemble = (): ReturnType<typeof tableau.ensemble> => (calculs ??= tableau.ensemble());
  const lundiVu = (): number => lundi ?? lundiDe(tableau.aujourdhui());
  const toutFermer = (): void => { ouverte = null; aNoter = null; occupeOuvert = false; fermerOccupe(); fermerChange(); fermerTutorat(); };
  const ouvrir = (x: Ouverte): void => { toutFermer(); ouverte = x; ouverteA = performance.now(); redessine(); };
  const lireCours = (href: string, classe: string): HTMLElement => {
    const a = h('a', { class: classe, href, 'data-lire-cours': '' }, 'Lire le cours');
    const retenir = { lundi: lundiVu(), ouverte };
    a.addEventListener('click', () => partirLire(href, { texte: 'Agenda', ancre: '#/agenda', revenir: () => { aRetrouver = retenir; } }));
    return a;
  };
  const fiche = ficheJ({
    listeDuJour: () => ensemble().liste, redessine: () => redessine(), agir: (f) => agir(f), lireCours, aNoter: () => aNoter, noter: (cle) => { aNoter = cle; },
    apresSoir: () => undefined, ajouter: (c) => demanderAuPlanning({ ajouter: c.id }),
  });
  const gestes: GestesCours = {
    redessine: () => redessine(), avant: () => toutFermer(), agir: (f) => agir(f), ajouter: (c) => demanderAuPlanning({ ajouter: c.id }), voir: (id) => demanderAuPlanning({ voir: id }),
    fini: (id, c) => boutonFini(c.jour, { id, debut: c.debut, fin: c.fin }, () => redessine()), mention: (id, c) => mentionFini(c.jour, { id }),
  };

  const sources = (): Sources => {
    const faits = (): ReturnType<Sources['faits']> => tableau.toutes().flatMap((ligne) => tableau.joursDe(ligne.id).filter((j) => j.etat === 'fait').map((j) => ({ ligne, j, heures: j.ms === undefined ? null : revision.heuresDuJ(j.id, j.d) })));
    const eclairM = (jour: number): IdMatiere | null => {
      if (jour > tableau.aujourdhui() + 1) return null;
      const x = revision.eclair(jour);
      // Demain, sa matière dépend de ce que je fais d'ici là, sauf la veille d'une colle (comme dans « Ma journée »).
      return jour === tableau.aujourdhui() ? ('m' in x ? x.m : null) : x.etat === 'pret' && x.veille ? x.m : null;
    };
    return {
      auj: tableau.aujourdhui(), liste: () => ensemble().liste, demain: () => ensemble().demain, aVenir: (j) => ensemble().aVenir(j), faits, eclairs: () => revision.eclairsFaits(), eclairM,
      cours: (j) => emploi.du(j), tutorat: (j) => tutorat.du(j), google: (j) => agenda.jour(j), occupes: (j) => laJournee(j).occupes,
      repos: (j) => tableau.repos(j), vacances: (j) => !!vacancesLe(j, tableau.lesVacances()), nom: (l) => tableau.nomDe(l),
      eclairPossible: () => ['pret', 'encours'].includes(revision.eclair().etat),
      cartesCommencees: () => { const x = ensemble().liste, montrees = x.places.some((p) => p.genre === 'cartes') ? x.aRevoir : []; return revision.aReprendre().flatMap(({ seance: y }) => (y.g === 'matiere' && !montrees.includes(y.m) ? [y.m] : [])); },
      jCommences: () => {
        const x = ensemble().liste, listes = new Set([...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif].map((e) => idDe(e.ligne.id, e.r, e.renfort)));
        return revision.seancesJ().flatMap(({ seance: y }) => { const ligne = tableau.ligne(y.l!); return !listes.has(y.j!) && ligne ? [{ ligne, j: y.j! }] : []; });
      },
    };
  };

  // ---- en-tête, légende ------------------------------------------------------------------------------------------------------------------------------
  const allerA = (l: number | null): void => { toutFermer(); lundi = l === lundiDe(tableau.aujourdhui()) ? null : l; aCadrer = true; redessine(); };
  function entete(pret: boolean): HTMLElement {
    const l = lundiVu();
    const importer = bouton('Importer', () => { toutFermer(); choisirPdf(); redessine(); }, '', { 'data-importer-edt': '', disabled: base.lectureSeule !== null });
    importer.prepend(icone('CalendarPlus', 20));
    const occupe = boutonOccupe(redessine, () => { toutFermer(); occupeOuvert = true; });
    occupe.classList.remove('petit');
    occupe.prepend(icone('Ban', 20));
    const j = bouton('Afficher les J', () => { afficherJ = !afficherJ; toutFermer(); redessine(); }, afficherJ ? 'accent' : '', { 'data-afficher-j': '', 'aria-pressed': String(afficherJ) });
    if (afficherJ) j.prepend(icone('Check', 20));
    return h('header', { class: 'entete entete-agenda' }, h('h1', {}, 'Agenda'),
      h('div', { class: 'ag-nav' },
        bouton('‹', () => allerA(lundiVu() - 7), 'icone', { 'aria-label': 'Semaine d\'avant', 'data-semaine-avant': '' }),
        h('span', { class: 'ag-dates', 'data-titre-semaine': isoDe(l) }, pret ? titreSemaine(l) : ''),
        bouton('›', () => allerA(lundiVu() + 7), 'icone', { 'aria-label': 'Semaine d\'après', 'data-semaine-apres': '' }),
        bouton('Cette semaine', () => allerA(null), '', { 'data-cette-semaine': '' })),
      segments([{ valeur: 'liste', texte: 'Liste' }, { valeur: 'grille', texte: 'Grille' }], vue, (v) => { vue = v as Vue; garderVue(vue); aCadrer = true; redessine(); }, 'Présentation de la semaine', { 'data-presentation': vue }),
      h('div', { class: 'entete-droite' }, occupe, importer, j));
  }
  const legende = (): HTMLElement => h('p', { class: 'ag-legende', 'data-legende': '' },
    ...MATIERES.map((m) => h('span', { class: couleurDe(m.id) }, h('i', { class: 'ag-carre', 'aria-hidden': 'true' }), NOM_PUCE[m.id])),
    h('span', {}, h('i', { class: 'ag-carre contour', 'aria-hidden': 'true' }), 'Cours'), h('span', {}, h('i', { class: 'ag-carre fait', 'aria-hidden': 'true' }), 'Fait'),
    h('span', {}, h('i', { class: 'ag-carre retard', 'aria-hidden': 'true' }), 'En retard'), h('span', {}, h('i', { class: 'ag-carre prevu', 'aria-hidden': 'true' }), 'Prévu'));

  // ---- les blocs -------------------------------------------------------------------------------------------------------------------------------------------
  function bloc(b: BlocSemaine, grille: boolean): HTMLElement {
    const couleur = b.style === 'fait' ? 'couleur-fait' : b.m ? couleurDe(b.m) : b.ref.t === 'place' ? (b.ref.place.genre === 'cartes' ? 'couleur-cartes' : b.ref.place.genre === 'eclair' ? 'couleur-eclair' : 'couleur-libre') : 'couleur-libre';
    const quand = heuresBloc(b);
    const heureEl = quand ? h('span', { class: 'ag-heure' }, quand) : null;
    const titre = h('span', { class: 'ag-titre' }, b.titre);
    const etiquette = b.tutorat ? h('span', { class: 'ag-tutorat', 'data-etiquette-tutorat': '' }, 'TUTORAT') : null;
    const x = h('button', {
      type: 'button', class: `ag-bloc ${couleur} s-${b.style}${b.retard ? ' retard' : ''}${b.tutorat ? ' tutorat' : ''}${b.discret ? ' discret' : ''}`, 'data-bloc': b.cle, 'data-genre': b.ref.t, 'data-style': b.style, ...(b.retard ? { 'data-retard': '' } : {}),
      'aria-label': [b.tutorat ? 'Tutorat' : '', b.titre, quand, b.style === 'fait' ? 'fait' : b.style === 'prevu' ? 'prévu' : b.retard ? 'en retard' : ''].filter(Boolean).join(', '),
    }, etiquette, grille ? titre : heureEl, grille ? heureEl : titre);
    x.addEventListener('click', () => ouvrir({ t: 'bloc', cle: b.cle }));
    return x;
  }
  const pastilleAttente = (s: Semaine): HTMLElement | null => (s.attente.length ? bouton(`${s.attente.length} en attente`, () => ouvrir({ t: 'attente' }), 'ag-attente', { 'data-attente': String(s.attente.length) }) : null);
  const caseJournee = (s: Semaine, c: Colonne): HTMLElement => h('div', { class: 'ag-journee', 'data-journee-jour': isoDe(c.jour) },
    c.jour === tableau.aujourdhui() ? pastilleAttente(s) : null,
    ...c.journee.map((b) => bloc(b, false)),
    c.repos ? h('span', { class: 'ag-etat-jour', 'data-repos': '' }, 'Repos') : c.vacances ? h('span', { class: 'ag-etat-jour', 'data-vacances-jour': '' }, 'Vacances') : null);
  const repos = (c: Colonne): HTMLElement | null => (c.repos && !c.blocs.length ? h('p', { class: 'ag-repos' }, icone('Moon', 20), 'Jour de repos') : null);

  function tete(s: Semaine): HTMLElement[] {
    const auj = tableau.aujourdhui();
    return [h('div', { class: 'ag-rang ag-jours' }, h('div', {}), ...s.jours.map((c) => h('div', { class: `ag-jour${c.jour === auj ? ' auj' : ''}`, 'data-jour': isoDe(c.jour) }, `${titreJour(c.jour)}${c.jour === auj ? ' · auj.' : ''}`))),
      h('div', { class: 'ag-rang ag-rang-journee' }, h('div', { class: 'ag-marge' }, 'journée'), ...s.jours.map((c) => caseJournee(s, c)))];
  }
  const colonne = (c: Colonne, enfants: (Node | null)[]): HTMLElement => h('div', { class: `ag-col${c.jour === tableau.aujourdhui() ? ' auj' : ''}`, 'data-colonne': isoDe(c.jour) }, ...enfants);
  // Liste : le matin, une seule séparation « Midi » à la même hauteur sur les 7 jours, puis l'après-midi et le soir.
  function liste(s: Semaine): HTMLElement {
    const matin = (b: BlocSemaine): boolean => b.debut! < 12 * 60;
    return h('div', { class: 'ag-defile', 'data-defile': '' },
      h('div', { class: 'ag-rang', 'data-matin': '' }, h('div', {}), ...s.jours.map((c) => colonne(c, [...c.blocs.filter(matin).map((b) => bloc(b, false)), repos(c)]))),
      h('div', { class: 'ag-midi', 'data-midi': '' }, h('span', {}, 'Midi')),
      h('div', { class: 'ag-rang ag-apres', 'data-apres-midi': '' }, h('div', {}), ...s.jours.map((c) => colonne(c, c.blocs.filter((b) => !matin(b)).map((b) => bloc(b, false))))));
  }
  function grille(s: Semaine): HTMLElement {
    const { de, a } = bornes(s), auj = tableau.aujourdhui(), m = minuteDuJour(Date.now());
    const dispositions = s.jours.map((c) => disposer(c.blocs, de));
    const total = Math.max(hautDe(a, de), ...dispositions.flatMap((d) => d.posees.map((p) => p.haut + p.hauteur)));
    const poser = (e: HTMLElement, haut: number, hauteur?: number): HTMLElement => { e.style.top = `${haut}px`; if (hauteur !== undefined) e.style.height = `${hauteur}px`; return e; };
    const heures = h('div', { class: 'ag-heures' }, ...Array.from({ length: (a - de) / 60 }, (_, i) => de + i * 60).filter((t) => t !== 12 * 60).map((t) => poser(h('span', {}, `${(t / 60) % 24} h`), hautDe(t, de))));
    const colonnes = s.jours.map((c, i) => {
      const d = dispositions[i]!;
      const enfants = d.posees.map((p) => {
        const x = poser(bloc(p.b, true), p.haut, p.hauteur);
        if (p.hauteur < 56) x.classList.add('court'); // un seul rang de titre : l'heure reste lisible
        const plus = d.plus.find((y) => y.blocs.includes(p.b));
        // À partir de trois à la fois, le bouton « +N » prend 44 px à droite.
        const largeur = plus ? `calc((100% - 44px) / ${p.cols})` : `calc(100% / ${p.cols})`;
        x.style.left = `calc(${p.col} * ${largeur})`;
        x.style.width = largeur;
        return x;
      });
      const plus = d.plus.map((p) => {
        const n = p.caches;
        const x = bouton(`+${n}`, () => ouvrir({ t: 'plus', cles: p.blocs.map((b) => b.cle) }), 'ag-plus', { 'data-plus': String(n), 'aria-label': `${p.blocs.length} choses à la même heure : voir la liste` });
        return poser(x, p.haut, 44);
      });
      const maintenant = c.jour === auj && m >= de && m < a ? poser(h('i', { class: 'ag-maintenant', 'aria-hidden': 'true', 'data-maintenant': '' }), hautDe(m, de)) : null;
      const col = colonne(c, [...enfants, ...plus, maintenant, repos(c)]);
      col.style.height = `${total}px`;
      return col;
    });
    const midi = poser(h('div', { class: 'ag-midi ag-bande', 'data-midi': '' }, h('span', {}, 'Midi')), hautDe(12 * 60, de), PX_HEURE);
    heures.style.height = `${total}px`;
    return h('div', { class: 'ag-defile', 'data-defile': '', 'data-debut-grille': String(de) }, h('div', { class: 'ag-rang ag-grille' }, midi, heures, ...colonnes));
  }

  // ---- la fiche de ce que je touche ------------------------------------------------------------------------------------------------------------------------
  const quandDe = (jour: number): string => { const auj = tableau.aujourdhui(); return jour === auj ? 'aujourd\'hui' : jour === auj + 1 ? 'demain' : jourCourt(jour); };
  const enTete = (b: BlocSemaine, duree: number | null, approche = false): HTMLElement => {
    const heures = b.debut === null ? '' : b.vers ? `vers ${heure(b.debut)}` : b.fin === null ? heure(b.debut) : `${heure(b.debut)} – ${heure(b.fin)}`;
    return h('p', { class: 'ag-fiche-quand', 'data-fiche-quand': '' }, [b.m ? matiere(b.m)!.court : null, `${quandDe(b.jour)}${heures ? ` ${heures}` : ''}`, duree === null ? null : `${approche ? 'environ ' : ''}${texteDuree(duree)}`].filter(Boolean).join(' · '));
  };
  const tache = (titre: string, detail: string, attrs: Record<string, string>): HTMLElement => h('div', { class: 'bloc-interieur ag-tache', ...attrs }, h('strong', {}, titre), h('span', {}, detail));
  function ficheDuJ(b: BlocSemaine, e: Entree): (Node | null)[] {
    const x = ensemble().liste, auj = tableau.aujourdhui(), l = e.ligne, cle = `j:${e.id}`;
    if (l.prevu) {
      const c = emploi.cours(l.id.replace(/^prevu-/, ''));
      return [enTete(b, e.duree), h('p', { class: 'detail', 'data-detail-prevu': '' }, phrasePrevu(l.j0)),
        b.jour === auj && c ? h('div', { class: 'dj-actions' }, bouton('Ajouter à mes cours', () => demanderAuPlanning({ ajouter: c.id }), 'principal grand', { 'data-ajouter-depuis': c.id, disabled: base.lectureSeule !== null })) : null];
    }
    const aujourdhui = x.aujourdhui.find((y) => y.id === e.id);
    const cartes = tableau.cartesDe(l).length, commencee = !!revision.seanceJ(e.id);
    const taches = e.renfort ? [h('p', { class: 'detail' }, `Renfort du J${e.r} : au chronomètre.`)]
      : [h('div', { class: 'ag-taches' }, tache('Relire la fiche', pagesTexte(l), { 'data-tache': 'relire' }), tache('Flashcards', cartes ? `${cartes} carte${cartes > 1 ? 's' : ''}` : 'aucune pour l\'instant', { 'data-tache': 'cartes' }))];
    const mention = mentionDeplace(e);
    const actions = aujourdhui ? [fiche.actionsJ(e, x, aujourdhui.place, cle)] : fiche.actionsAilleurs(e, cle);
    const plusTard = !aujourdhui && e.date > auj && b.jour > auj;
    return [enTete(b, e.duree), ...taches, commencee ? h('p', { class: 'detail', 'data-commencee': '' }, 'Séance commencée.') : null, mention ? h('p', { class: 'dj-mentions' }, mention) : null,
      plusTard ? h('p', { class: 'detail', 'data-a-partir-du': isoDe(e.date) }, `À faire à partir du ${dateLisible(e.date, { weekday: 'long', day: 'numeric', month: 'long' })}.`) : null, ...actions];
  }
  function ficheDeLaPlace(b: BlocSemaine): (Node | null)[] {
    if (b.ref.t !== 'place') return [];
    const p = b.ref.place, auj = tableau.aujourdhui(), x = ensemble().liste;
    if (p.genre === 'anatomie' && x.anatomie && b.jour === auj) return fiche.vueAnatomie(x.anatomie, b.debut === null ? undefined : p).detail().slice(1);
    if (b.debut === null && p.genre === 'eclair') return eclairFacultatif(x.manque);
    if (b.debut === null && p.genre === 'cartes') return cartesCommencees(x).filter((e) => e.dataset.cartesCommencees === b.m);
    if (p.genre === 'reserve' || p.genre === 'relire') return vueAutrePlace(p).detail().slice(1);
    const duree = p.fin - p.debut;
    if (b.jour !== auj) return [enTete(b, duree, true), h('p', { class: 'ag-lancer', 'data-a-lancer': '' }, icone('Clock', 20), h('span', {}, h('strong', {}, `À lancer ${jourCourt(b.jour)}`), p.genre === 'cartes' ? h('span', { class: 'detail' }, 'Le nombre de cartes sera connu ce jour-là.') : null))];
    const rang = Number(b.cle.split(':').at(-1));
    const siennes = autresPlaces(x.places.filter((y) => y.genre === p.genre), auj, [], x.aRevoir)[rang];
    return [enTete(b, duree, true), ...(siennes ? siennes.detail().slice(2) : [])];
  }
  // Titre et contenu d'une fiche.
  function contenu(b: BlocSemaine): { titre: string; corps: (Node | null)[] } {
    const r = b.ref;
    if (r.t === 'j') return { titre: b.titre, corps: ficheDuJ(b, r.e) };
    if (r.t === 'fait') return { titre: `${estRenfort(r.j) ? 'Renfort du ' : ''}${nomJ(r.j.r, false)} · ${tableau.nomDe(r.ligne)}`, corps: fiche.vueFait(r.ligne, r.j).detail().slice(1) };
    if (r.t === 'eclair-fait') return { titre: b.titre.replace(/^Fait : /, ''), corps: [enTete(b, null), h('p', { class: 'detail' }, 'Fait.')] };
    if (r.t === 'j-commence') return { titre: b.titre, corps: [h('p', { class: 'detail' }, 'Ta séance d\'hier soir n\'est pas finie.'), h('div', { class: 'dj-actions' }, fiche.boutonJ(r.j, tableau.nomDe(r.ligne), 'principal grand'))] };
    if (r.t === 'place') return { titre: b.titre, corps: ficheDeLaPlace(b) };
    if (r.t === 'cours') return { titre: b.titre, corps: vueCours(r.cours, b.jour, gestes).detail() };
    if (r.t === 'tutorat') return { titre: b.titre, corps: vueCreneau(r.creneau, gestes).detail() };
    if (r.t === 'occupe') return { titre: 'Occupé', corps: vueBloc(b.jour, r.bloc, redessine).detail().slice(1) };
    const p = r.passage, e = p.evenement;
    if (p.etat === 'ignore') {
      const serie = e.serie !== undefined && lesReglagesAgenda().ignores.includes(e.serie);
      return { titre: nomEvenement(e), corps: [h('p', { class: 'detail' }, 'Non compté : tes J peuvent être placés sur ces heures.'), h('div', { class: 'dj-actions' },
        bouton(serie ? 'Compter la série' : 'Compter de nouveau', () => enregistrement(compterEvenements(serie ? [e.id, e.serie!] : [e.id], true), 'agenda').then(() => { ouverte = null; redessine(); }), '', { 'data-compter': '', disabled: base.lectureSeule !== null }))] };
    }
    const corps = p.etat === 'bloque' ? vueEvenement(b.jour, p, redessine).detail().slice(1) : [h('p', { class: 'detail' }, 'Google Agenda : le site ne le modifie jamais. Il ne bloque pas tes J.')];
    return { titre: nomEvenement(e), corps: [h('p', { class: 'ag-fiche-quand' }, b.debut === null ? 'Toute la journée' : `${majuscule(quandDe(b.jour))} ${heure(b.debut)} – ${heure(b.fin!)}`), ...corps] };
  }
  function lignesChoix(l: { texte: string; detail: string; cle: string; x: Ouverte }[]): HTMLElement {
    return h('ul', { class: 'ag-choix' }, ...l.map((y) => {
      const b = h('button', { type: 'button', class: 'bloc-interieur', 'data-choix': y.cle }, h('strong', {}, y.texte), h('span', { class: 'detail' }, y.detail));
      b.addEventListener('click', () => ouvrir(y.x));
      return h('li', {}, b);
    }));
  }
  function fenetres(s: Semaine): HTMLElement | null {
    const o = ouverte, poser = (titre: string, id: string, corps: (Node | null)[]): HTMLElement => {
      const f = fenetreEtat(titre, id, corps.filter((x): x is Node => x !== null), () => { toutFermer(); redessine(); });
      // Juste après l'ouverture, rien ne prend l'appui : le 2ᵉ appui d'un double appui tomberait sur « Commencer ».
      f.addEventListener('click', (ev) => { if (performance.now() - ouverteA < DOUBLE_APPUI_MS && !(ev.target as Element).closest('[data-fermer-fenetre]')) { ev.preventDefault(); ev.stopPropagation(); } }, true);
      return f;
    };
    if (o?.t === 'bloc') {
      const b = blocs.get(o.cle);
      if (b) { const c = contenu(b); return poser(c.titre, 'agenda-fiche', c.corps); }
      ouverte = null; // ce n'est plus dans la semaine (fait, déplacé, supprimé) : la fiche se ferme
    } else if (o?.t === 'attente' && s.attente.length) {
      return poser(`${s.attente.length} en attente`, 'agenda-attente', [lignesChoix(s.attente.map((e) => ({ texte: `${nomEntree(e)} · ${tableau.nomDe(e.ligne)}`, detail: `${matiere(e.ligne.m)!.court} · ${texteDuree(e.duree)}`, cle: e.id, x: { t: 'entree', id: e.id } })))]);
    } else if (o?.t === 'entree') {
      const x = ensemble().liste, e = sansAucunJour(x).find((y) => y.id === o.id);
      if (e) { const v = fiche.vueEntree(e, x); return poser(v.titre, 'agenda-fiche', v.detail().slice(1)); }
      ouverte = null;
    } else if (o?.t === 'plus') {
      const l = o.cles.flatMap((cle) => blocs.get(cle) ?? []);
      if (l.length) return poser('À la même heure', 'agenda-plus', [lignesChoix(l.map((b) => ({ texte: b.titre, detail: heuresBloc(b), cle: b.cle, x: { t: 'bloc', cle: b.cle } })))]);
      ouverte = null;
    }
    const occupe = occupeOuvert ? vueOccupe(redessine) : null;
    if (occupe) return fenetreEtat('Occupé', 'occupe', [occupe], () => { toutFermer(); redessine(); });
    const change = vueChange(gestes);
    if (change) return fenetreEtat('Changer ce cours', 'changer-cours', [change], () => { toutFermer(); redessine(); });
    const t = fenetreTutorat(gestes);
    return t ? fenetreEtat(t.titre, 'tutorat', [t.contenu], () => { toutFermer(); redessine(); }) : null;
  }

  // ---- le pied : ce que vaut ce que je vois -----------------------------------------------------------------------------------------------------------------
  function pied(): HTMLElement {
    const { compte, etat: session, message } = lireEtatGoogle(), mauvais = session === 'mauvais-compte', { lu, etat } = agenda, l = lundiVu(), auj = tableau.aujourdhui();
    const coches = lesReglagesAgenda().coches, lecture = etatLecture();
    const heures = 'Après aujourd\'hui, les heures sont indicatives.';
    const google = !compte && lu === null ? 'Google n\'est pas connecté : tes rendez-vous ne sont pas dans cette semaine.'
      : !coches.length ? 'Aucun agenda coché : tes rendez-vous ne sont pas dans cette semaine.'
        : lu === null ? (etat === 'lecture' ? 'Lecture de ton agenda Google…' : 'Google Agenda pas encore lu : tes rendez-vous ne sont pas dans cette semaine.')
          : auj >= DERNIER_TOUR || l + 6 >= DERNIER_TOUR ? 'À partir du 19 avril, tes rendez-vous Google ne sont pas montrés ici.'
          : !navigator.onLine ? `Hors connexion : événements lus ${quandLu(lu)}.`
            : mauvais || etat === 'echec' || etat === 'attente-session' ? `Google Agenda pas relu : événements lus ${quandLu(lu)}.`
              : `Google Agenda lu ${quandLu(lu)}.`;
    return h('div', { class: 'ag-pied', 'data-pied': '' },
      h('p', { role: 'status' }, [google, l + 6 < lundiDe(auj) ? 'Les semaines passées sont sans tes rendez-vous Google.' : heures].join(' · ')),
      ...[...new Set([...(mauvais ? [message] : []), ...lecture.alerte])].filter((t) => t !== 'Il sera lu dès que tu seras reconnecté à Google.').map((t) => h('p', { class: 'message alerte-texte', role: 'status', 'data-agenda-alerte': '' }, t)),
      etat === 'attente-session' && !mauvais ? h('p', { class: 'message alerte-texte', 'data-agenda-alerte': '' }, 'Session Google expirée : touche le bandeau en haut pour te reconnecter.') : null,
      compte ? bouton('Actualiser', () => { void agenda.actualiser(); }, 'petit', { 'data-actualiser-agenda': '', disabled: etat === 'lecture' || !navigator.onLine }) : null);
  }

  // ---- dessin ----------------------------------------------------------------------------------------------------------------------------------------------
  const dessiner = (): void => {
    calculs = null; aPlacer = null;
    const defile = ecran.querySelector<HTMLElement>('[data-defile]');
    const defilement = defile?.scrollTop ?? 0, fenetreDefile = ecran.querySelector('.fenetre-corps')?.scrollTop ?? 0;
    const pret = etatFlashcards().charge && tableau.charge;
    ecran.replaceChildren(entete(pret));
    if (!pret) { ecran.append(h('p', { class: 'vide', 'data-chargement': '' }, 'Chargement…')); return; }
    const brut = semaine(lundiVu(), sources()), s = afficherJ ? brut : sansJ(brut);
    blocs = new Map(s.jours.flatMap((c) => [...c.blocs, ...c.journee]).map((b) => [b.cle, b]));
    const apres = s.lundi >= DERNIER_TOUR && !brut.jours.some((c) => c.blocs.some((b) => b.ref.t === 'j')); // un J0 d'avant le 19 avril reste dû
    const corps = vue === 'liste' ? liste(s) : grille(s);
    ecran.append(legende(), apres ? h('p', { class: 'detail ag-message', 'data-apres-concours': '' }, 'Depuis le 19 avril, plus aucun J.') : '', h('div', { class: 'ag-table', 'data-vue-agenda': vue, 'data-semaine-montree': isoDe(s.lundi) }, ...tete(s), corps), pied());
    const f = fenetres(s);
    if (f) ecran.append(f);
    const neuf = corps;
    if (aCadrer && ecran.isConnected) { cadrer(neuf, s); aCadrer = false; }
    else if (aCadrer) aPlacer = () => { cadrer(neuf, s); aCadrer = false; };
    else neuf.scrollTop = defilement;
    const corpsFenetre = ecran.querySelector('.fenetre-corps');
    if (corpsFenetre) corpsFenetre.scrollTop = fenetreDefile;
    erreurs.poser();
  };
  function cadrer(defile: HTMLElement, s: Semaine): void {
    if (vue !== 'grille') { defile.scrollTop = 0; return; }
    const auj = tableau.aujourdhui(), c = s.jours.find((x) => x.jour === auj);
    const minute = ouvertureGrille(c?.blocs ?? [], c ? minuteDuJour(Date.now()) : null);
    defile.scrollTop = Math.max(0, hautDe(minute, Number(defile.dataset.debutGrille)));
  }
  const erreurs = erreursFenetre(ecran);
  async function agir(f: () => Promise<unknown>): Promise<boolean> {
    const ou = erreurs.reperer();
    try {
      const r = await f();
      redessine();
      return r !== null && r !== false;
    } catch (e) {
      consigner('agenda', e);
      redessine();
      const texte = e instanceof Error ? e.message : 'Enregistrement impossible.';
      if (erreurs.montrer(ou, texte)) return false;
      ecran.querySelector('.entete')?.after(h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-agenda': '' }, `Pas enregistré : ${texte}`));
      return false;
    }
  }
  const prudent = redessinPrudent(ecran, dessiner);
  const redessine = (): void => dessiner();
  // Une séance lancée d'ici ramène ici, sur la même semaine.
  ecran.addEventListener('click', (e) => { if ((e.target as Element).closest(LANCE)) { aRetrouver = { lundi: lundiVu(), ouverte: null }; partirDeAgenda(); } }, true);

  // La Grille ne peut se placer qu'une fois à l'écran.
  queueMicrotask(() => { if (ecran.isConnected) aPlacer?.(); });
  dessiner();
  const { demander: bientot, arreter } = parImage(prudent.redessiner);
  const minuteur = setInterval(bientot, 60_000);
  const enLigne = bientot;
  window.addEventListener('online', enLigne);
  window.addEventListener('offline', enLigne);
  const arrets = [surChangementFlashcards(bientot), agenda.surChangement(bientot), surChangementCours(bientot), surChangementGoogle(bientot), suivreEnvoi(ecran)];
  return { element: ecran, nettoyer: () => { clearInterval(minuteur); arreter(); window.removeEventListener('online', enLigne); window.removeEventListener('offline', enLigne); arrets.forEach((a) => a()); prudent.nettoyer(); erreurs.nettoyer(); } };
}
