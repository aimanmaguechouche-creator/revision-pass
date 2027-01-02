// Onglet Planning (étape 12) : ce que j'ai à faire aujourd'hui, dans l'ordre, puis le tableau de suivi (une ligne par CM). Tout s'écrit par services/tableau.ts.
import type { Carte } from '../domain/flashcards';
import { rangDe, trouverChapitre, type Chapitre } from '../domain/chapitres';
import { matiere, MATIERES, type IdMatiere } from '../domain/matieres';
import { idDe, texteFraicheur, type Fraicheur } from '../domain/faireJ';
import { dernierFait, estAnatomie, estRenfort, idJ, idRenfort, passes, RESSENTIS, type Case, type Difficulte, type Ligne, type Longueur, type Rang, type Reponses, type Ressenti } from '../domain/methodeJ';
import { texteHeure } from '../domain/plages';
import { borneMax, morceauPropose, nbPages, pagesDe, textePages, type Etendue } from '../domain/pagesLigne';
import { dateLisible, isoDe, jourDe, vacancesLe } from '../domain/revision';
import { ANCRE_TUTORAT, type VuePlanning } from '../domain/routes';
import { datesDesJ, nomEntree, texteDuree } from '../domain/tableau';
import { base } from '../services/donnees';
import { chapitreMontre, chapitres, surChangementCours } from '../services/cours';
import { generateur, agenda, cartesDe as cartesDuChapitre, emploi, etatFlashcards, generationDe, laJournee, revision, surChangementFlashcards, tableau, tutorat, validation } from '../services/flashcards';
import type { JourAVenir, ListeJour } from '../services/tableau';
import { longueurDe, vientDe } from '../domain/prevus';
import { consigner } from '../services/journal';
import { estAnnule, remplacement, vuDe, type Cours } from '../domain/emploi';
import { chapitreVise } from '../domain/avance';
import { fermerChange, ouvrirChange, vueAAjouter, vueChange, vueCours, type GestesCours } from './coursImportes';
import { ATTENTE_FICHE, court, ficheJ, lienCours, pagesTexte } from './ficheJ';
import { choisirPdf } from './importer';
import { fenetreTutorat, fermerTutorat, vueCreneau, vueTutorat } from './tutorat';
import { bouton } from './bouton';
import { h } from './dom';
import { enregistrement, erreursDans, messageAnnulable, messageDiscret } from './enregistre';
import { champDate, champHeure } from './heure';
import { icone } from './icones';
import { agendaEnErreur, suivreEnvoi, vueAgenda } from './agenda';
import { cartesCommencees, eclairFacultatif, phraseFin, phraseManque, phrasePartis, phraseTousPartis, texteAilleurs, autresPlaces, blocDuMoment, boutonFini, boutonOccupe, dansLOrdre, fermerOccupe, ligneBloc, lignePause, mentionFini, pauseMidi, texteHeuresDetail, vueMatin, vueOccupe, vueRetard, vuesOccupees, vueSuite, type BlocJour, type VueSuite } from './journee';
import { nomChap } from './nomChapitre';
import { parImage, redessinPrudent } from './redessin';
import { boutonRepos, fermerChoixRepos, titreChoixRepos, vueChoixRepos, vueRepos } from './repos';
import { partirLire } from './retourLecture';
import { cocherFiche } from './versionCours';
import { fenetreEtat } from './fenetreEtat';
import { erreursFenetre } from './erreurFenetre';
import { boutonReglages } from './boutonReglages';
import { pucesMatieres, segments } from './segments';
import { rondMini } from './rond';
import { couleurDe, iconeDeMatiere, tuileMatiere } from './tuile';

interface Formulaire {
  id: string; iso: string; m: IdMatiere | ''; cle: string; titre: string; // cle : `matière:numéro`, ou « autre » (texte libre)
  morceau: number | null; fin: number | null; // rangs dans la suite des pages ; null : ce que le site propose
  dif: Difficulte; long: Longueur; reponses: Partial<Record<Rang, Ressenti | 'non'>>; memeCm: boolean;
  autreDate?: boolean; // « Autre » touché : le champ date est montré
  edt?: string; file?: boolean; // vient d'un cours importé ; `file` : un des cours passés cochés dans l'aperçu
  finCours: number | null; // heure de fin du CM, facultative : son J0 n'est jamais placé avant
}
const scoreCourt = (score: number | null): HTMLElement | null => (score === null ? null : h('span', { class: 'score', 'data-score': String(score) }, `score ${score}`));
// La couleur et, toujours, le nombre de jours écrit.
export const pastille = (f: Fraicheur | null): HTMLElement => h('span', { class: `fraicheur ${f?.couleur ?? 'jamais'}`, 'data-couleur': f?.couleur ?? '', 'data-jours-depuis': f ? String(f.n) : '' }, texteFraicheur(f));
// Gardés tant que l'app est ouverte : regarder le cours pendant que je remplis le formulaire ne perd rien.
let form: Formulaire | null = null;
let ouverte: string | null = null; // ligne dont le détail est ouvert
let aNoter: string | null = null; // J dont je suis en train de donner le ressenti : `<ligne> <rang>`
let aSupprimer: string | null = null;
let matinOuvert = false; // petite fenêtre « Fin des CM »
let saisie: Map<string, Ressenti | 'fait' | 'non'> | null = null; // saisie du soir ouverte : ce que j'ai coché, par identifiant de J, pas encore enregistré
let filtre: IdMatiere | '' = '';
const corrections = new Map<string, { morceau: number; fin: number }>(); // pages choisies pour une ligne, pas encore enregistrées
const neuf = (iso: string, m: IdMatiere | '' = ''): Formulaire => ({ id: crypto.randomUUID(), iso, m, cle: '', titre: '', morceau: null, fin: null, dif: 'moyen', long: 'moyenne', reponses: {}, memeCm: false, finCours: null });

const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;
const DIFFICULTES: [Difficulte, string][] = [['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']];
const LONGUEURS: [Longueur, string][] = [['courte', '1 h'], ['moyenne', '2 h'], ['longue', 'Plus de 2 h']]; // noms enregistrés gardés
const titreDe = (l: Ligne): string => tableau.nomDe(l); // affichage seulement : avec la lettre de deux CM au même titre
const trouver = (cle: string): Chapitre | undefined => chapitres().find((c) => c.cle === cle);
function choix<T extends string>(nom: string, valeur: T, options: readonly (readonly [T, string])[], f: (v: T) => void, attrs: Record<string, string> = {}): HTMLSelectElement {
  const s = h('select', { class: 'champ petit', 'aria-label': nom, ...attrs }, ...options.map(([v, t]) => h('option', { value: v, selected: v === valeur }, t)));
  s.addEventListener('change', () => { s.blur(); f(s.value as T); }); // lâché avant de redessiner, sinon le dessin attend (ui/redessin.ts)
  return s;
}
const champ = (nom: string, x: Node, ...suite: (Node | string | null)[]): HTMLElement => h('div', { class: 'champ-ligne' }, h('span', { class: 'champ-nom' }, nom), h('span', { class: 'champ-valeur' }, x, ...suite));

// L'Agenda (étape 14) me fait passer ici pour ajouter un cours ou le voir dans « Mes cours » : le formulaire et le tableau n'existent qu'ici.
// L'accueil (étape 15) : « Ma journée », sur un jour, avec un bloc ouvert ou une section mise sous les yeux.
export interface Demande { ajouter?: string; voir?: string; journee?: { jour?: number; bloc?: string; section?: string } }
let demande: Demande | null = null;
export function demanderAuPlanning(d: Demande): void { demande = d; location.hash = '#/planning'; }
// « Ma journée » ou « Mes cours » : le choix tient tant que l'app est ouverte.
let vuePlanning: 'journee' | 'cours' = 'journee';
// Dans « Ma journée » : le jour affiché (null : aujourd'hui) et le bloc que j'ai touché (null : celui du moment). Aujourd'hui à chaque ouverture de l'onglet.
let jourChoisi: number | null = null;
let choisi: string | null = null;
const etroit = window.matchMedia('(max-width: 900px)'); // une seule colonne : le détail est juste sous la ligne touchée (même seuil dans src/ecrans.css)
// Une seule petite fenêtre peut exister : en ouvrir une, ou en fermer une, remet toutes les autres à zéro. Aucune ne peut donc réapparaître derrière.
// « Lire le cours » : au retour de la fiche, le même bloc est de nouveau ouvert. Dans « Mes cours », la ligne ouverte est déjà retenue.
let aRetrouver: { bloc: string; jour: number | null } | null = null;
function lireCours(href: string, classe: string, bloc: string | null = null): HTMLElement {
  const a = h('a', { class: classe, href, 'data-lire-cours': '' }, 'Lire le cours');
  const jour = jourChoisi;
  a.addEventListener('click', () => partirLire(href, { texte: 'Planning', ancre: location.hash || '#/planning', ...(bloc ? { revenir: () => { aRetrouver = { bloc, jour }; } } : {}) }));
  return a;
}
function toutFermer(): void { form = null; ouverte = aSupprimer = null; saisie = null; matinOuvert = false; fermerOccupe(); fermerChoixRepos(); fermerChange(); fermerTutorat(); }

export function ecranPlanning(vue?: VuePlanning): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran', 'data-ecran': 'planning' });
  jourChoisi = aRetrouver?.jour ?? null;
  choisi = aRetrouver?.bloc ?? null;
  aRetrouver = null;
  // Un même plan pour tous les jours, calculé une seule fois par dessin.
  let calculs: ReturnType<typeof tableau.ensemble> | null = null;
  const ensemble = (): ReturnType<typeof tableau.ensemble> => (calculs ??= tableau.ensemble());
  const listeDuJour = (): ListeJour => ensemble().liste;
  const listeDemain = (): ListeJour => ensemble().demain;
  const aVenir = (jour: number): JourAVenir => ensemble().aVenir(jour);
  const { vueEntree, vueFait, vuePrevu, actionsAilleurs, boutonJ, vueAnatomie, boutonAnatomie, texteAnatomie } = ficheJ({
    listeDuJour: () => listeDuJour(), redessine: () => redessine(), agir: (f) => agir(f), lireCours, aNoter: () => aNoter, ajouter: (c) => gestes.ajouter(c),
    noter: (cle, bloc) => { if (bloc !== undefined) choisi = bloc; aNoter = cle; },
    apresSoir: (bloc) => { if (jourChoisi !== null) { jourChoisi = null; choisi = bloc; } },
  });
  const dessiner = (): void => {
    calculs = null;
    const defilement = ecran.parentElement?.scrollTop;
    const defilementFenetre = ecran.querySelector('.fenetre-corps')?.scrollTop ?? 0;
    const pret = etatFlashcards().charge && tableau.charge;
    const lecture = base.lectureSeule !== null;
    ecran.replaceChildren(h('header', { class: 'entete entete-planning' }, h('h1', {}, 'Planning'),
      segments([{ valeur: 'journee', texte: 'Ma journée', attrs: { 'data-vue-planning': 'journee' } }, { valeur: 'cours', texte: 'Mes cours', attrs: { 'data-vue-planning': 'cours' } }, { valeur: 'tutorat', texte: 'Tutorat', attrs: { 'data-vue-planning': 'tutorat' } }], vue === 'tutorat' ? vue : vuePlanning, (v) => {
        if (v === 'tutorat') { toutFermer(); location.hash = ANCRE_TUTORAT; return; }
        vuePlanning = v as 'journee' | 'cours';
        if (vue === 'tutorat') { toutFermer(); location.hash = '#/planning'; } else redessine();
      }, 'Vue du Planning'),
      h('div', { class: 'entete-droite' },
        ajouterCours(pret && !lecture),
        boutonReglages('#/reglages/planning', 'Réglages de l\'onglet Planning', 46))));
    if (!pret) { ecran.append(h('p', { class: 'vide' }, 'Chargement…')); return; }
    const google = vueAgenda(redessine), present = <T,>(l: (T | null)[]): T[] => l.filter((x): x is T => x !== null);
    const aAjouter = vue === 'tutorat' ? null : vueAAjouter(ouvrirDepuisFile, gestes);
    if (aAjouter) ecran.append(aAjouter);
    if (vue === 'tutorat') ecran.append(...vueTutorat(gestes));
    else if (!aDesCours() && (vuePlanning === 'cours' || !(emploi.importe || tutorat.tous().length))) {
      ecran.append(...present([google.semaine, google.etat]));
      if (!form) ecran.append(h('p', { class: 'vide', 'data-tableau-vide': '' }, 'Aucun cours suivi pour l\'instant. Après un CM, touche « + Ajouter un cours » : le site calcule ses J et prépare ses flashcards.'), h('div', { class: 'actions' }, boutonImporter('')));
      const a = anatomieSeule();
      ecran.append(...(a.length && revision.enVacances() ? [h('div', { 'data-facultatif': '0' }, h('h3', { class: 'sous-groupe' }, 'Si tu veux avancer'), ...a)] : a));
    } else if (vuePlanning === 'cours') ecran.append(...present([google.semaine, google.etat]), ...vueAVerifier(), ...vueSansRessenti(), vueTableau());
    else { const enHaut = agendaEnErreur(); ecran.append(...present([enHaut ? google.etat : null, google.semaine]), ...vueAConfirmer(), ...vueAVerifier(), ...vueSansRessenti(), vueJournee(enHaut ? null : google.etat)); }
    ecran.append(...present([ouverte !== null && vuePlanning === 'cours' && tableau.ligne(ouverte) ? fenetreEtat(titreDe(tableau.ligne(ouverte)!), 'detail-cours', [detail(tableau.ligne(ouverte)!)], fermer) : null, form ? fenetreEtat(form.file && emploi.aAjouter().length > 1 ? `Ajouter un cours · ${emploi.aAjouter().length} à ajouter` : 'Ajouter un cours', 'ajouter-cours', [vueFormulaire(form)], fermer) : null, ...[vueChange(gestes)].map((x) => x && fenetreEtat('Changer ce cours', 'changer-cours', [x], fermer)), ...[fenetreTutorat(gestes)].map((x) => x && fenetreEtat(x.titre, 'tutorat', [x.contenu], fermer)), ...(vue === 'tutorat' ? [] : fenetresDuJour())]).slice(0, 1));
    if (defilement !== undefined && ecran.parentElement) ecran.parentElement.scrollTop = defilement;
    const corpsFenetre = ecran.querySelector('.fenetre-corps');
    if (corpsFenetre && defilementFenetre) corpsFenetre.scrollTop = defilementFenetre;
    erreurs.poser();
    repondre();
  };
  const erreurs = erreursFenetre(ecran);
  const redessine = (): void => dessiner();
  const fermer = (): void => { toutFermer(); redessine(); };
  const ajouterCours = (actif: boolean): HTMLElement => {
    const b = bouton('Ajouter un cours', () => { const encours = form; toutFermer(); form = encours ?? neuf(isoDe(tableau.aujourdhui())); redessine(); }, 'accent ajouter-grand', { 'data-ajouter-cours': '', disabled: !actif });
    b.prepend(icone('Plus', 20));
    return b;
  };
  // Une action : rien si elle est refusée ou ignorée (double appui) ; ce qui échoue est dit dans la fenêtre ouverte, sous ce que j'ai touché ; sans fenêtre, en haut de l'écran.
  async function agir(f: () => Promise<unknown>): Promise<boolean> {
    const ou = erreurs.reperer();
    try {
      const r = await f();
      redessine();
      return r !== null && r !== false;
    } catch (e) {
      consigner('planning', e);
      redessine();
      const texte = e instanceof Error ? e.message : 'Enregistrement impossible.';
      if (erreurs.montrer(ou, texte)) return false;
      ecran.querySelector('.entete')?.after(h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-planning': '' }, `Pas enregistré : ${texte}`));
      ecran.querySelector('[data-erreur-planning]')?.scrollIntoView({ block: 'nearest' });
      return false;
    }
  }

  // ---- mes cours importés (étape 13 bis) ----------------------------------------------------------------------------------------------------------------
  const aDesCours = (): boolean => tableau.toutes().length > 0;
  const boutonImporter = (classe = 'petit'): HTMLElement => { const b = bouton('Importer', () => { toutFermer(); choisirPdf(); redessine(); }, classe, { 'data-importer-edt': '', disabled: base.lectureSeule !== null }); b.prepend(icone('CalendarPlus', 20)); return b; };
  // Le formulaire habituel, déjà rempli : matière, chapitre (celui que j'ai corrigé, sinon proposé d'après l'intitulé), partie, date, fin et durée.
  function depuis(c: Cours, file: boolean): Formulaire {
    const v = vuDe(c), r = remplacement(c), f = neuf(isoDe(c.jour), v.m ?? ''), propose = chapitreVise(c, chapitres(), (m, n) => trouverChapitre(chapitres(), m, chapitreMontre(m, n)));
    Object.assign(f, { id: emploi.nouvelleLigne(c.id, crypto.randomUUID()), edt: c.id, file, finCours: c.fin, long: longueurDe(c) });
    if (propose) { f.cle = propose.chapitre.cle; if (propose.partie !== null) Object.assign(f, rangsDePartie(propose.chapitre, propose.partie)); } else if (r) Object.assign(f, { cle: 'autre', titre: r.titre });
    return f;
  }
  // Les pages d'une partie, comme quand le site ajoute un cours tout seul (`morceauPropose`).
  function rangsDePartie(c: Chapitre, n: number): { morceau: number; fin: number } | null {
    const { suite, situation } = tableau.proposer(c), m = morceauPropose(c, suite, situation, n);
    return m ? { morceau: m.de, fin: m.a } : null;
  }
  const ouvrirDepuisFile = (c: Cours): void => { toutFermer(); form = depuis(c, true); redessine(); };
  const gestes: GestesCours = { redessine: () => redessine(), avant: () => toutFermer(), agir: (f) => agir(f), ajouter: (c) => { toutFermer(); form = depuis(c, false); redessine(); }, voir: (id) => { toutFermer(); vuePlanning = 'cours'; ouverte = id; redessine(); },
    fini: (id, c) => boutonFini(c.jour, { id, debut: c.debut, fin: c.fin }, () => redessine()), mention: (id, c) => mentionFini(c.jour, { id }) };
  const coursDu = (jour: number): BlocJour[] => [...emploi.du(jour).map((c) => vueCours(c, jour, gestes)), ...tutorat.du(jour).map((c) => vueCreneau(c, gestes))];

  // Venu de l'Agenda : le formulaire ou la ligne demandée s'ouvre.
  const repondre = (): void => {
    const d = demande;
    if (!d || !etatFlashcards().charge || !tableau.charge) return;
    demande = null;
    const j = d.journee;
    if (j) {
      toutFermer();
      vuePlanning = 'journee';
      jourChoisi = j.jour !== undefined && j.jour > tableau.aujourdhui() ? j.jour : null;
      choisi = j.bloc ?? null;
      redessine();
      const ou = j.section ?? (j.bloc ? '[data-detail-jour]' : null);
      if (ou) requestAnimationFrame(() => ecran.querySelector(ou)?.scrollIntoView({ block: 'nearest' }));
      return;
    }
    const c = d.ajouter ? emploi.cours(d.ajouter) : undefined;
    if (c) gestes.ajouter(c); else if (d.voir) gestes.voir(d.voir);
  };

  // ---- pages : « − » et « + » sur la dernière page --------------------------------------------------------------------------------------------
  // `sauf` : la ligne corrigée. Renvoie aussi l'étendue choisie, bornée par les pages des autres cours.
  function pages(c: Chapitre, x: { morceau: number | null; fin: number | null }, defaut: Etendue | null, poser: (v: { morceau: number; fin: number }) => void, sauf?: string | string[], derniere = false): { element: HTMLElement; plage: Etendue | null; vues: ReturnType<typeof pagesDe> } {
    const { suite, situation: { libres, pris: tous, vues } } = tableau.proposer(c, sauf);
    // Les pages proposées à une ligne « à vérifier » restent à elle ici ; pour cette ligne-ci, seules celles des autres comptent (`sauf`).
    const pris = tous;
    const morceaux = [...(defaut && !libres.some((m) => m.de === defaut[0]) && !Array.from({ length: defaut[1] - defaut[0] + 1 }, (_, i) => defaut[0] + i).some((k) => pris.has(k)) ? [{ de: defaut[0], a: defaut[1] }] : []), ...libres];
    const m = morceaux.find((y) => y.de === (x.morceau ?? defaut?.[0])) ?? morceaux[0];
    if (!m) return { element: h('span', { class: 'detail', 'data-sans-page': '' }, vues.size ? 'Toutes les pages de cette fiche ont déjà un cours.' : 'Cette fiche n\'a pas de page à suivre.'), plage: null, vues: [] };
    const max = borneMax(suite, pris, m.de);
    const fin = Math.min(max, Math.max(m.de, x.morceau === m.de && x.fin !== null ? x.fin : defaut && defaut[0] === m.de ? defaut[1] : m.a));
    const plage: Etendue = [m.de, fin];
    const p = pagesDe(suite, ...plage);
    const pas = (n: number): void => { poser({ morceau: m.de, fin: fin + n }); redessine(); };
    return {
      plage, vues: p,
      element: h('span', { class: 'pages-choix' }, // le cadre : « − », les pages, « + »
        morceaux.length > 1 ? choix('Où commence ce cours', String(m.de), morceaux.map((y) => [String(y.de), `Depuis : ${textePages(pagesDe(suite, y.de, y.de))}${new Set(suite.map((s) => s.fichier)).size > 1 ? ` (partie ${c.parties[suite[y.de]!.morceau]?.n ?? 1})` : ''}`] as const), (v) => { const y = morceaux.find((z) => String(z.de) === v)!; poser({ morceau: y.de, fin: y.a }); redessine(); }, { 'data-morceau': '' }) : null,
        h('span', { class: 'pages-cadre' }, bouton('−', () => pas(-1), 'petit pas', { 'aria-label': 'Une page de moins', disabled: fin <= m.de }),
          h('span', { class: 'pages-texte' }, h('strong', { 'data-pages': '' }, textePages(p)), h('span', { class: 'detail' }, pluriel(nbPages(p), 'page'))),
          bouton('+', () => pas(1), 'petit pas', { 'aria-label': 'Une page de plus', disabled: fin >= max })),
        derniere && max > m.de ? choix('Dernière page vue', String(fin), Array.from({ length: max - m.de + 1 }, (_, i) => m.de + i).map((k) => [String(k), `Jusqu'à la p. ${suite[k]!.page}${suite[k]!.fichier === suite[m.de]!.fichier ? '' : ` (partie ${c.parties[suite[k]!.morceau]?.n ?? 1})`}`] as const), (v) => { poser({ morceau: m.de, fin: Number(v) }); redessine(); }, { 'data-derniere-page': '' }) : null),
    };
  }
  // ---- cours ajoutés tout seuls à la fin du CM : une question à la fois, jamais bloquante ---------------------------------------------------------------
  function vueAConfirmer(): HTMLElement[] {
    const attendues = new Set(tableau.aVerifier().map((x) => x.ligne.id)), lecture = { disabled: base.lectureSeule !== null }; // « Pages à vérifier » pose déjà la question
    const lignes = tableau.aConfirmer().filter((l) => !attendues.has(l.id)), inconnus = validation.sansMatiere(), n = lignes.length + inconnus.length;
    if (!n) return [];
    const reste = n > 1 ? h('p', { class: 'detail', 'data-reste-a-confirmer': String(n - 1) }, `Puis ${pluriel(n - 1, 'autre cours', 'autres cours')}.`) : null;
    const cadre = (question: string, sous: string, attrs: Record<string, string>, ...x: (HTMLElement | null)[]): HTMLElement[] => [h('section', { class: 'encadre', 'data-a-confirmer': String(n), ...attrs }, h('h2', { class: 'groupe' }, question), h('p', { class: 'detail' }, sous), ...x, reste)];
    const du = (jour: number): string => (jour === tableau.aujourdhui() ? 'aujourd\'hui' : dateLisible(jour)), l = lignes[0], inconnu = inconnus[0];
    if (inconnu && (!l || inconnu.jour <= l.j0)) return cadre('Quelle matière ?', `${vuDe(inconnu).titre || 'Cours'}, ${du(inconnu.jour)}. Ses J seront calculés dès que tu l'as dite.`, { 'data-matiere-a-dire': inconnu.id }, h('div', { class: 'actions' }, bouton('Dire la matière', () => { toutFermer(); ouvrirChange(inconnu); redessine(); }, 'accent petit', { 'data-dire-matiere': '', ...lecture })));
    if (!l) return [];
    const cours = emploi.tous().find((x) => vientDe(l.id, x.id)), c = tableau.chapitreDe(l);
    if (l.conf === 'chapitre' || !c) return cadre('Quel chapitre ?', `${titreDe(l) === matiere(l.m)!.court ? '' : `${titreDe(l)}, `}${matiere(l.m)!.court}, ${du(l.j0)}. Ses J sont déjà là ; ses flashcards attendent ta réponse.`, { 'data-chapitre-a-dire': l.id },
      h('div', { class: 'actions' }, bouton('Choisir le chapitre', () => { toutFermer(); if (cours) ouvrirChange(cours, 'chapitre'); else { vuePlanning = 'cours'; ouverte = l.id; } redessine(); }, 'accent petit', { 'data-dire-chapitre': '', ...lecture }),
        bouton('La fiche n\'est pas encore là', () => agir(() => tableau.corriger(l.id, { conf: null })).then(() => undefined), 'petit', { 'data-fiche-pas-la': '', ...lecture })));
    const p = pages(c, corrections.get(l.id) ?? { morceau: null, fin: null }, tableau.pages(l).plage, (v) => corrections.set(l.id, v), [l.id, ...tableau.suivants(l.id).map((x) => x.id)], true);
    return cadre('Jusqu\'à quelle page ?', `${titreDe(l)}, ${du(l.j0)}.${l.conf === 'page' ? ' Ses flashcards se préparent dès que tu confirmes, sinon ce soir.' : ''}`, { 'data-jusqua-page': l.id },
      h('div', { class: 'actions' }, p.element, p.plage ? bouton('Confirmer', async () => { if (await agir(() => tableau.confirmerPages(l.id, p.plage!, p.vues))) { corrections.delete(l.id); redessine(); messageDiscret('Pages enregistrées'); } }, 'accent petit', { 'data-confirmer-page': '', ...lecture }) : null));
  }

  // ---- ajouter un cours -------------------------------------------------------------------------------------------------------------------------
  function vueFormulaire(f: Formulaire): HTMLElement {
    const auj = tableau.aujourdhui();
    const j0 = jourDe(f.iso);
    const c = f.cle && f.cle !== 'autre' ? trouver(f.cle) : undefined;
    const date = champDate({ class: 'champ petit', value: f.iso, max: isoDe(auj), 'aria-label': 'Date du cours' });
    date.addEventListener('change', () => { f.iso = date.value; f.memeCm = false; date.blur(); redessine(); });
    const liste = f.m ? chapitres().filter((x) => x.matiere === f.m).sort((a, b) => rangDe(a) - rangDe(b)) : [];
    const p = c && !aCocher(c) ? pages(c, f, null, (v) => Object.assign(f, v)) : null;
    const j0Fait = !!c && !!p && j0 !== null && tableau.dejaRevise(c, p.plage, j0);
    const passesJ = j0 === null ? [] : passes({ j0 }, auj, vacancesJ());
    const reponse = (r: Rang): Ressenti | 'non' => f.reponses[r] ?? (r === 0 && j0Fait ? 67 : 'non');
    const titre = h('input', { class: 'champ petit', type: 'text', value: f.titre, placeholder: 'Titre du cours', 'aria-label': 'Titre du cours', maxlength: '120', autocomplete: 'off' });
    titre.addEventListener('input', () => { f.titre = titre.value; });
    const deja = f.m && j0 !== null && f.cle ? tableau.memeJour(f.m, c ?? null, f.titre, j0) : [];
    const valider = async (suivant: boolean): Promise<void> => {
      const manque = !f.m ? 'choisis la matière.' : !f.cle ? 'choisis le chapitre.' : j0 === null ? 'choisis la date du cours.' : c && aCocher(c) ? 'coche d\'abord la fiche à suivre.' : null;
      if (!f.m || j0 === null || manque) { await agir(() => Promise.reject(new Error(manque!))); return; }
      if (tableau.memeJour(f.m, c ?? null, f.titre, j0).length && !f.memeCm) { redessine(); ecran.querySelector('[data-meme-cm]')?.scrollIntoView({ block: 'nearest' }); return; }
      const reponses = Object.fromEntries(passesJ.map((r) => [r, reponse(r) === 'non' ? null : reponse(r)])) as Reponses;
      const ok = await agir(async () => {
        const l = await tableau.ajouter({ id: f.id, m: f.m as IdMatiere, chapitre: c ?? null, titre: f.cle === 'autre' ? f.titre : '', j0, plage: p?.plage ?? null, ...(p ? { pagesVues: p.vues } : {}), dif: f.dif, long: f.long, ...(j0 === auj ? { fin: f.finCours } : {}), reponses });
        if (l && f.edt) await emploi.oublier([f.edt]).catch((e) => consigner('emploi du temps', e)); // sa ligne existe : il n'attend plus, même si je la supprime un jour
        const reste = l && f.file && !suivant ? emploi.aAjouter()[0] : undefined;
        if (l && form === f) form = suivant ? { ...neuf(f.iso, f.m), ...(f.file ? { file: true } : {}) } : reste ? depuis(reste, true) : null;
        return l;
      });
      if (ok) messageDiscret(suivant ? 'Cours ajouté. Choisis maintenant le 2ᵉ chapitre.' : 'Cours ajouté');
    };
    const quelJour = f.autreDate || (j0 !== auj && j0 !== auj - 1) ? 'autre' : j0 === auj ? 'auj' : 'hier';
    const changerJour = (v: string): void => { if (v === 'autre') f.autreDate = true; else { f.autreDate = false; const iso = isoDe(v === 'auj' ? auj : auj - 1); if (iso !== f.iso) { f.iso = iso; f.memeCm = false; } } redessine(); };
    const bloc = (nom: string, ...x: (Node | string | null)[]): HTMLElement => h('div', { class: 'form-bloc' }, h('span', { class: 'champ-nom' }, nom), ...x);
    return h('section', { class: 'encadre formulaire ajout', 'data-formulaire': '', 'aria-label': 'Ajouter un cours' },
      bloc('Matière', pucesMatieres(f.m || null, (v) => { Object.assign(f, { m: v ?? '', cle: '', morceau: null, fin: null, memeCm: false }); redessine(); })),
      f.m ? bloc('Chapitre', choix<string>('Chapitre', f.cle, [['', 'Choisir…'], ...liste.map((x) => [x.cle, nomChap(x)] as const), ['autre', 'La fiche n\'est pas encore là : écrire le titre']], (v) => { Object.assign(f, { cle: v, morceau: null, fin: null, memeCm: false }); redessine(); }), f.cle === 'autre' ? titre : null) : null,
      f.cle === 'autre' ? h('p', { class: 'detail' }, estAnatomie(f.m as IdMatiere) ? 'Anatomie : aucun J tant que la fiche n\'est pas là. Ils partiront du jour où elle arrive.' : 'Les J comptent normalement. Le site proposera les pages quand la fiche arrivera.') : null,
      c && aCocher(c) ? questionFiche(c) : null,
      bloc('Date du cours', segments([{ valeur: 'auj', texte: 'Auj.' }, { valeur: 'hier', texte: 'Hier' }, { valeur: 'autre', texte: 'Autre' }], quelJour, changerJour, 'Jour du cours', { 'data-quel-jour': '' }), quelJour === 'autre' ? date : null, j0 !== null ? h('span', { class: 'detail' }, dateLisible(j0)) : null),
      p ? bloc('Pages vues', p.element) : null,
      c ? h('p', { class: 'detail', 'data-cartes-prevues': '' }, texteCartes(c, p?.vues ?? [])) : null,
      j0 === auj ? bloc('Fin du cours', champHeure('Fin du cours (facultatif)', f.finCours, (m) => { f.finCours = m; }), h('span', { class: 'detail' }, 'facultatif, pour un cours de l\'après-midi : son J0 ne sera pas placé avant')) : null,
      h('div', { class: 'form-deux' }, bloc('Durée du CM', segments(LONGUEURS.map(([valeur, texte]) => ({ valeur, texte })), f.long, (v) => { f.long = v; }, 'Durée du CM')), bloc('Difficulté', segments(DIFFICULTES.map(([valeur, texte]) => ({ valeur, texte })), f.dif, (v) => { f.dif = v; }, 'Difficulté'))),
      passesJ.length && f.cle ? h('div', { 'data-j-passes': '' }, h('p', {}, 'Ce cours est passé : dis ce que tu as déjà fait.'), j0Fait ? h('p', { class: 'detail' }, 'Tu as déjà révisé des cartes de ces pages : le J0 est proposé « fait ».') : null,
        ...passesJ.map((r) => champ(`J${r}, ${court(revisionDate(j0!, r))}`, choix<string>(`J${r}`, String(reponse(r)), [['non', 'Pas fait'], ...RESSENTIS.map((x) => [String(x.valeur), `Fait : ${x.nom.toLowerCase()}`] as const)], (v) => { f.reponses[r] = v === 'non' ? 'non' : Number(v) as Ressenti; redessine(); }))),
        reponse(0) === 'non' && passesJ.some((r) => r > 0 && reponse(r) !== 'non') ? h('p', { class: 'message alerte-texte' }, 'Le J0 n\'est pas fait : les autres J ne comptent pas encore.') : null) : null,
      deja.length && !f.memeCm ? h('div', { class: 'confirmation', role: 'alertdialog', 'data-meme-cm': '' }, h('p', {}, `« ${c?.titre ?? f.titre} » a déjà un cours ce jour-là${tableau.pages(deja[0]!).pages.length ? ` (${textePages(tableau.pages(deja[0]!).pages)})` : ''}. C'est le même CM, ou un autre ?`),
        h('div', { class: 'actions' }, bouton('Même CM', () => memeCm(f, deja.at(-1)!, c, p?.plage ?? null)), bouton('Nouveau CM', () => { f.memeCm = true; redessine(); }))) : null,
      h('div', { class: 'form-fin' }, bouton('Ajouter', () => valider(false), 'principal grand', { 'data-valider-cours': '' }), bouton('Ajouter, puis un 2ᵉ chapitre', () => valider(true), '', { 'data-deuxieme-chapitre': '' }), f.file && f.edt ? bouton('Passer ce cours', () => agir(async () => { const r = await emploi.oublier([f.edt!]); if (r && form === f) { const n = emploi.aAjouter()[0]; form = n ? depuis(n, true) : null; } return r; }).then(() => undefined), '', { 'data-passer-cours': '' }) : null, bouton(f.file ? 'Plus tard' : 'Annuler', fermer)));
  }
  // Deux heures d'affilée du même cours ne font qu'une ligne : elle prend les pages en plus, rien d'autre ne change.
  async function memeCm(f: Formulaire, l: Ligne, c: Chapitre | undefined, plage: Etendue | null): Promise<void> {
    const avant = tableau.pages(l).plage;
    const suite = c && tableau.proposer(c, l.id).suite;
    const colle = avant && plage && avant[1] + 1 === plage[0];
    const fin = f.finCours !== null && l.j0 === tableau.aujourdhui() ? { fin: f.finCours } : {}; // l'heure tapée ici vaut pour tout le CM : son J0 ne passe jamais avant
    const ok = await agir(async () => { const r = colle || 'fin' in fin ? await tableau.corriger(l.id, { ...(colle ? { plage: [avant[0], plage[1]] as Etendue, pagesVues: pagesDe(suite!, avant[0], plage[1]) } : {}), ...fin }) : l; if (r && form === f) form = null; return r; });
    if (ok) messageDiscret(colle ? `Même CM : ses pages vont maintenant jusqu'à la ${plage[1] - avant[0] + 1}ᵉ` : 'fin' in fin ? 'Même CM : heure de fin enregistrée' : 'Même CM : rien n\'a été ajouté');
  }
  const aCocher = (c: Chapitre): boolean => !!c.choix && !c.choix.principale;
  const questionFiche = (c: Chapitre): HTMLElement => h('div', { 'data-quelle-fiche': '' }, h('p', {}, 'Quelle fiche suit ton prof ? Ta réponse coche la fiche principale, avant toute génération.'),
    h('div', { class: 'actions' }, ...c.choix!.versions.map((v) => bouton(v.version, async () => { if (await cocherFiche(c, v.version)) { if (form) { const n = chapitres().find((x) => x.matiere === c.matiere && x.numero === v.numero) ?? c; Object.assign(form, { cle: n.cle, morceau: null, fin: null }); } redessine(); } }, '', { 'data-choisir-fiche': v.version }))));
  function texteCartes(c: Chapitre, vues: ReturnType<typeof pagesDe>): string {
    if (!vues.length) return '';
    const dans = (l: Carte[]): number => l.filter((x) => vues.some((p) => p.fichier === x.source.fichier && p.md5 === x.source.md5 && x.source.page >= p.de && x.source.page <= p.a)).length;
    const n = dans(cartesDuChapitre(c.matiere, c.numero).filter((x) => x.etat === 'active')), prets = dans(generateur.reserve(c));
    if (prets) return `${pluriel(prets, 'flashcard')} déjà prête${prets > 1 ? 's' : ''} d'avance pour ces pages.`;
    return n ? `${pluriel(n, 'flashcard')} déjà là pour ces pages.` : 'Ses flashcards seront préparées pour ces pages seulement.';
  }
  const vacancesJ = (): ReturnType<typeof tableau.lesVacances> => tableau.lesVacances();
  const revisionDate = (j0: number, r: Rang): number => tableau.dateDuJ(j0, r);

  // ---- à vérifier -----------------------------------------------------------------------------------------------------------------------------------
  // Anatomie : la fiche d'un cours qui l'attend est peut-être là. Une question, un appui ; ses J partent alors d'aujourd'hui.
  function vueFicheArrivee({ ligne, chapitre: c, proposition }: ReturnType<typeof tableau.aVerifier>[number]): HTMLElement {
    const p = pages(c, corrections.get(ligne.id) ?? { morceau: null, fin: null }, proposition, (v) => corrections.set(ligne.id, v), ligne.id), lecture = { disabled: base.lectureSeule !== null }, attend = tableau.sansFiche(ligne);
    return h('section', { class: 'encadre', 'data-fiche-arrivee': ligne.id }, h('h2', { class: 'groupe' }, 'Est-ce la fiche de ce cours ?'),
      h('p', {}, 'Cours du ', `${court(ligne.j0)} : `, h('strong', {}, ligne.titre), '. Fiche arrivée : ', h('strong', {}, nomChap(c)), '.'),
      attend ? h('p', { class: 'detail' }, 'Si oui, son J0 se place aujourd\'hui et ses autres J partent de là.') : tableau.joursDe(ligne.id).some((j) => j.etat === 'fait') ? null : h('p', { class: 'detail' }, 'Si oui, ses J repartent d\'aujourd\'hui.'),
      h('div', { class: 'actions' }, p.element,
        p.plage ? bouton('Oui, c\'est sa fiche', async () => { if (await agir(() => tableau.corriger(ligne.id, { chapitre: c, titre: ligne.titre, plage: p.plage, pagesVues: p.vues }))) { corrections.delete(ligne.id); redessine(); messageDiscret('Fiche rattachée'); } }, 'principal grand', { 'data-confirmer-fiche': '', ...lecture }) : null,
        attend ? bouton('Non', () => agir(() => tableau.refuserFiche(ligne.id, c)).then(() => undefined), '', { 'data-refuser-fiche': '', ...lecture }) : null));
  }
  function vueAVerifier(): HTMLElement[] {
    const tous = tableau.aVerifier(), arrivees = tous.filter((x) => estAnatomie(x.ligne.m) && !x.ligne.pages.length && !aCocher(x.chapitre)), l = tous.filter((x) => !arrivees.includes(x));
    return [...arrivees.map(vueFicheArrivee), ...(l.length ? vuePagesAVerifier(l) : [])];
  }
  function vuePagesAVerifier(l: ReturnType<typeof tableau.aVerifier>): HTMLElement[] {
    return [h('section', { class: 'encadre', 'data-a-verifier': String(l.length) }, h('h2', { class: 'groupe' }, 'Pages à vérifier'), ...l.map(({ ligne, chapitre: c, proposition, raison }) => {
      const p = aCocher(c) ? null : pages(c, corrections.get(ligne.id) ?? { morceau: null, fin: null }, proposition, (v) => corrections.set(ligne.id, v), ligne.id);
      return h('div', { class: 'ligne-verifier', 'data-verifier': ligne.id },
        h('p', {}, h('strong', {}, titreDe(ligne)), ` (cours du ${court(ligne.j0)}) : `, raison === 'changee' ? `la fiche a changé et le site n'est pas sûr des pages. Avant : ${textePages(ligne.pages)}.` : 'sa fiche est là. Quelles pages as-tu vues ?'),
        p ? h('div', { class: 'actions' }, p.element, p.plage ? bouton('Confirmer ces pages', async () => { if (await agir(() => tableau.corriger(ligne.id, { chapitre: c, plage: p.plage, pagesVues: p.vues }))) { corrections.delete(ligne.id); redessine(); messageDiscret('Pages enregistrées'); } }, 'accent petit', { 'data-confirmer-pages': '' }) : null) : questionFiche(c));
    }))];
  }

  // ---- commencer, reprendre -----------------------------------------------------------------------------------------------------------------------------
  // Le J ou le renfort de cette ligne à faire aujourd'hui.
  function aFaire(l: Ligne): string | null {
    const { seance, renfort } = tableau.vue(l).etat;
    return seance ? idJ(l.id, seance.r) : renfort && renfort.date <= tableau.aujourdhui() ? idRenfort(l.id, renfort.r) : null;
  }
  // App fermée entre la dernière carte et le ressenti : le J est fait, il ne manque que ma réponse.
  function vueSansRessenti(): HTMLElement[] {
    return tableau.sansRessenti().map(({ ligne: l, jour }) => h('div', { class: 'encadre ressenti', role: 'group', 'aria-label': 'Ressenti', 'data-sans-ressenti': jour.id }, h('span', {}, `J${jour.r} de « ${titreDe(l)} » est fait. Comment tu maîtrises ce cours ?`),
      ...RESSENTIS.map((x) => bouton(x.nom, async () => { await agir(() => tableau.corrigerRessenti(l.id, jour.r, x.valeur)); }, 'petit', { 'data-ressenti-manquant': String(x.valeur), disabled: base.lectureSeule !== null }))));
  }

  // ---- saisie du soir : les J faits hors du site, tous d'un coup ------------------------------------------------------------------------------------------
  function vueSaisie(x: ListeJour): HTMLElement {
    const coches = saisie!;
    const lignes = [...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif];
    const auj = tableau.aujourdhui();
    const faits = tableau.toutes().flatMap((l) => { const j = dernierFait(tableau.joursDe(l.id)); return j && j.d === auj ? [{ l, j }] : []; });
    const rang = (id: string, texte: string, detail: string, choixPossibles: { valeur: Ressenti | 'fait' | 'non'; nom: string }[], defaut: Ressenti | 'non' | null): HTMLElement => h('li', { class: 'entree-j', 'data-saisie': id }, h('div', { class: 'entree-texte' }, h('span', { class: 'paquet-titre' }, texte), h('span', { class: 'detail' }, detail)),
      h('div', { class: 'ressenti', role: 'group', 'aria-label': texte }, ...choixPossibles.map((y) => { const actif = (coches.get(id) ?? defaut) === y.valeur; return bouton(y.nom, () => { coches.set(id, y.valeur); redessine(); }, `petit${actif ? ' choisi' : ''}`, { 'aria-pressed': String(actif), 'data-valeur': String(y.valeur) }); })));
    const nombre = [...lignes.map((e) => idDe(e.ligne.id, e.r, e.renfort)), ...faits.map((y) => y.j.id)].filter((id) => coches.has(id) && coches.get(id) !== 'non').length;
    return h('section', { class: 'encadre', 'data-saisie-soir': '', 'aria-label': 'Saisie du soir' }, h('p', { class: 'detail' }, 'Pour les J faits hors du site, sur papier par exemple. Tes flashcards ne changent pas, et aucun temps n\'est mesuré.'),
      h('ul', { class: 'liste-j' }, ...lignes.map((e) => rang(idDe(e.ligne.id, e.r, e.renfort), titreDe(e.ligne), nomEntree(e), e.renfort ? [{ valeur: 'non', nom: 'Pas fait' }, { valeur: 'fait', nom: 'Fait' }] : [{ valeur: 'non', nom: 'Pas fait' }, ...RESSENTIS], 'non')),
        ...faits.map(({ l, j }) => rang(j.id, titreDe(l), `J${j.r}, déjà fait : tu peux corriger ton ressenti`, RESSENTIS, j.s ?? null))),
      lignes.length + faits.length ? null : h('p', { class: 'vide' }, 'Aucun J à noter aujourd\'hui.'),
      h('div', { class: 'actions' }, bouton(nombre ? `Enregistrer (${nombre})` : 'Enregistrer', async () => {
        let n = 0;
        const ok = await agir(async () => {
          const notes = lignes.flatMap((e) => { const v = coches.get(idDe(e.ligne.id, e.r, e.renfort)); return v === undefined || v === 'non' ? [] : [{ id: e.ligne.id, r: e.r, renfort: e.renfort, s: v === 'fait' ? null : v }]; });
          const r = await tableau.saisir(notes);
          if (r === null) return null;
          n = r;
          for (const { l, j } of faits) { const v = coches.get(j.id); if (typeof v === 'number' && v !== j.s && await tableau.corrigerRessenti(l.id, j.r, v)) n++; }
          saisie = null;
          return true;
        });
        if (ok && n) messageDiscret(`${n} J enregistré${n > 1 ? 's' : ''}`);
      }, 'accent', { 'data-enregistrer-saisie': '', disabled: !nombre || base.lectureSeule !== null }), bouton('Fermer', fermer)));
  }

  // ---- les 15 min d'anatomie : ce n'est pas un J, elles ne cochent rien ----------------------------------------------------------------------------------
  // Aucun cours suivi : pas de journée à dessiner, seulement cette séance.
  function anatomieSeule(): HTMLElement[] {
    const x = tableau.anatomie();
    return !x ? [] : [h('div', { class: 'entree-j', 'data-anatomie': x.etat }, h('div', { class: 'entree-texte' }, h('span', { class: 'paquet-titre' }, `${texteDuree(x.min)} d'anatomie`), x.etat === 'fait' ? h('span', { class: 'puce fait' }, 'fait') : h('span', { class: 'detail', 'data-anatomie-cartes': String(x.cartes.length) }, texteAnatomie(x))),
      x.etat === 'fait' ? null : h('div', { class: 'entree-actions' }, boutonAnatomie(x, 'accent petit')))];
  }

  // ---- « Ma journée » : la bande des 7 jours et les blocs à gauche, le détail et les gestes du jour à droite ------------------------------------------------
  const jourVu = (): number => jourChoisi ?? tableau.aujourdhui();
  const allerAu = (jour: number | null): void => { const auj = tableau.aujourdhui(); jourChoisi = jour === null || jour <= auj ? null : jour; choisi = aNoter = null; redessine(); };
  function bande(): HTMLElement {
    const auj = tableau.aujourdhui(), v = tableau.lesVacances();
    const contenu = (jour: number): string => {
      if (vacancesLe(jour, v)) return 'vacances';
      if (tableau.repos(jour)) return 'repos';
      if (tutorat.colles(jour).length) return 'colle';
      const cours = emploi.du(jour).filter((c) => !estAnnule(c));
      if (jour > auj && cours.length && cours.every((c) => c.genre === 'mineure')) return 'mineure';
      return nombreJ(jour);
    };
    const nombreJ = (jour: number): string => {
      if (jour <= auj + 1) { const x = jour === auj ? listeDuJour() : listeDemain(); return `${x.aujourdhui.length + x.prevus.length} J`; }
      return `${aVenir(jour).places.length} J`;
    };
    const premier = auj + Math.floor((jourVu() - auj) / 7) * 7; // les 7 jours qui contiennent le jour choisi, par tranches depuis aujourd'hui
    return h('div', { class: 'bande', role: 'group', 'aria-label': premier === auj ? 'Les 7 prochains jours' : `7 jours à partir du ${dateLisible(premier)}`, 'data-bande': '' }, ...Array.from({ length: 7 }, (_, k) => premier + k).map((jour) => {
      const b = h('button', { type: 'button', class: 'bande-jour', 'data-jour': isoDe(jour), 'aria-pressed': String(jour === jourVu()), 'aria-label': `${jour === auj ? 'Aujourd\'hui, ' : ''}${dateLisible(jour)} : ${contenu(jour)}${/^(mineure|colle)$/.test(contenu(jour)) ? `, ${nombreJ(jour)}` : ''}` }, h('strong', {}, dateLisible(jour, { weekday: 'short', day: 'numeric' })), h('span', {}, contenu(jour)));
      b.addEventListener('click', () => allerAu(jour));
      return b;
    }));
  }
  // N'importe quelle date, au-delà des 7 jours compris : tout en bas de la colonne.
  function autreJour(): HTMLElement {
    const auj = tableau.aujourdhui(), jour = jourVu();
    const date = champDate({ class: 'champ petit', value: isoDe(jour), min: isoDe(auj), 'aria-label': 'Jour à regarder' });
    date.addEventListener('change', () => { const n = jourDe(date.value); date.blur(); allerAu(n); ecran.querySelector('[data-bande]')?.scrollIntoView({ block: 'nearest' }); });
    return h('div', { class: 'autre-jour', 'data-autre-jour': '' }, h('span', { class: 'detail' }, 'Un autre jour'), bouton('‹', () => allerAu(jour - 1), 'petit pas', { 'aria-label': 'Jour d\'avant', disabled: jour === auj }), date,
      bouton('›', () => allerAu(jour + 1), 'petit pas', { 'aria-label': 'Jour d\'après' }), jour === auj ? null : bouton('Aujourd\'hui', () => allerAu(null), 'petit', { 'data-retour-aujourdhui': '' }));
  }
  function vueJournee(google: HTMLElement | null): HTMLElement {
    const auj = tableau.aujourdhui();
    if (jourChoisi !== null && jourChoisi <= auj) jourChoisi = null; // resté choisi jusqu'au lendemain
    const jour = jourVu(), x = listeDuJour();
    const v: VueSuite = jour === auj ? vueJour(x) : vueSuite(jour, jour === auj + 1 ? { demain: listeDemain() } : { aVenir: aVenir(jour) }, { titre: titreDe, pages: pagesTexte, cours: coursDu(jour), actions: actionsAilleurs }, redessine);
    const reprendre = jour === auj ? sansJour(x) : [], avancer = v.facultatif ?? [];
    const moment = jour === auj ? blocDuMoment(v.blocs) : null;
    // Le bloc que j'ai touché, tant qu'il existe ; sinon celui du moment. Un autre jour : son premier bloc.
    const tous = [...v.blocs, ...avancer, ...reprendre.map((y) => y.bloc)];
    if (choisi !== null && !tous.some((b) => b.cle === choisi)) choisi = aNoter = null;
    const montre = tous.find((b) => b.cle === choisi) ?? (jour === auj ? moment ?? reprendre.find((y) => y.j0)?.bloc : v.blocs.find((b) => b.genre === 'travail') ?? v.blocs[0]) ?? null;
    const fiche = h('section', { class: `grand-bloc detail-jour ${montre?.couleur ?? ''}`, 'data-detail-jour': montre?.cle ?? '', 'aria-label': 'Détail' },
      ...(montre ? [montre.sansHeuresEnTete ? '' : h('p', { class: 'dj-heures', 'data-detail-heures': '' }, texteHeuresDetail(montre, jour)), ...montre.detail().filter((y): y is Node => y !== null)] : [h('p', { class: 'vide' }, tous.length ? 'Touche un bloc pour voir son détail.' : 'Rien à montrer pour ce jour.')]));
    const sous = etroit.matches && montre !== null;
    const ligne = (b: BlocJour): HTMLElement[] => [ligneBloc(b, { vif: b === moment, montre: b === montre, touche: b.cle === choisi }, choisir), ...(sous && b === montre ? [h('li', { class: 'detail-sous' }, fiche)] : [])];
    const liste = (l: BlocJour[], attrs: Record<string, string>): HTMLElement => { const p = pauseMidi(l); return h('ol', { class: 'journee', ...attrs }, ...l.flatMap((b) => [...(p?.avant === b.cle ? [lignePause(p)] : []), ...ligne(b)])); };
    const nom = dateLisible(jour, { weekday: 'long', day: 'numeric', month: 'long' });
    return h('div', { class: 'planning-colonnes' },
      h('div', { class: 'planning-gauche' }, bande(),
        h('section', jour === auj ? { 'data-aujourdhui': String(x.aujourdhui.length) } : { 'data-jours-suivants': isoDe(jour) },
          h('h2', { class: 'groupe' }, jour === auj ? `Aujourd'hui, ${nom}` : jour === auj + 1 ? `Demain, ${nom}` : nom.replace(/^./, (c) => c.toUpperCase())),
          ...v.avant, v.blocs.length ? liste(v.blocs, v.attrs) : v.vide, ...v.apres,
          avancer.length ? h('div', { 'data-facultatif': String(x.facultatif.length) }, h('h3', { class: 'sous-groupe' }, 'Si tu veux avancer'), liste(avancer, {})) : null),
        autreJour()),
      h('aside', { class: 'planning-droite', 'data-actions-jour': '' }, sous ? null : fiche, jour === auj ? null : h('p', { class: 'detail', 'data-boutons-aujourdhui': '' }, 'Ces boutons concernent aujourd\'hui'), boutonsDuJour(),
        reprendre.length ? h('section', { 'data-sans-jour': String(reprendre.length) }, h('h2', { class: 'groupe' }, 'Sans place'),
          h('ol', { class: 'reprendre' }, ...reprendre.flatMap((y) => [ligneReprendre(y, y.bloc === montre, y.bloc.cle === choisi), ...(sous && y.bloc === montre ? [h('li', { class: 'detail-sous' }, fiche)] : [])]))) : null,
        google));
  }
  // La ligne touchée ne bouge pas sous mon doigt ; à droite, le détail revient à l'écran s'il en était sorti.
  function choisir(cle: string): void {
    const haut = (): number | undefined => [...ecran.querySelectorAll<HTMLElement>('[data-choisir]')].find((b) => b.dataset.choisir === cle)?.getBoundingClientRect().top;
    const avant = haut(), cadre = ecran.parentElement;
    aNoter = null;
    choisi = choisi === cle ? null : cle; // touché une 2e fois : le détail revient à l'affichage automatique
    redessine();
    const apres = haut();
    if (etroit.matches && cadre && avant !== undefined && apres !== undefined) cadre.scrollTop += apres - avant;
    ecran.querySelector('[data-detail-jour]')?.scrollIntoView({ block: 'nearest' });
  }
  // ---- aujourd'hui -----------------------------------------------------------------------------------------------------------------------------------
  function vueJour(x: ListeJour): VueSuite {
    const auj = tableau.aujourdhui();
    const libre = x.vacances || x.repos; // rien n'est obligatoire
    const total = x.aujourdhui.reduce((s, e) => s + e.duree, 0);
    const faits = tableau.toutes().flatMap((l) => tableau.joursDe(l.id).filter((j) => j.etat === 'fait' && j.d === auj).map((j) => ({ l, j })));
    // Toute la journée dans l'ordre des heures : J, cartes, anatomie, J éclair, place gardée, mes blocs « Occupé », mes événements Google, et ce qui est fait.
    const anatomie = x.places.find((p) => p.genre === 'anatomie');
    const blocs = dansLOrdre([
      ...x.aujourdhui.map((e) => vueEntree(e, x, e.place)), ...x.prevus.map(vuePrevu), ...autresPlaces(x.places, auj, x.anatomie ? ['anatomie'] : [], x.aRevoir), ...(x.anatomie && (anatomie || !libre) ? [vueAnatomie(x.anatomie, anatomie)] : []),
      ...vuesOccupees(auj, redessine), ...coursDu(auj), ...faits.map(({ l, j }) => vueFait(l, j)),
    ]);
    // Plus rien dans le plan, ni rien qui attende une place : le site le dit, il n'ajoute rien pour remplir mes plages.
    const finie = (faits.length > 0 || revision.eclair().etat === 'fait') && !x.places.length && !x.sansPlace.length && !x.notables.length && !x.retires.cartes && !x.retires.anatomie && !x.retires.eclair;
    const listes = new Set([...x.aujourdhui, ...x.sansPlace, ...x.repousses, ...x.notables, ...x.facultatif].map((e) => idDe(e.ligne.id, e.r, e.renfort)));
    const autres = revision.seancesJ().filter(({ seance: s }) => !listes.has(s.j!) && tableau.ligne(s.l!)); // commencé avant 4 h, le J suivant vient d'arriver
    const avant = [
      ...autres.map(({ seance: s }) => { const nom = `${estRenfort({ id: s.j!, ligne: s.l!, r: 0 }) ? 'Renfort du ' : ''}J${s.j!.split(':').at(-1)!.replace('R', '')}`; return h('div', { class: 'message-court', 'data-j-de-la-veille': s.j! }, h('span', {}, `${nom} de « ${titreDe(tableau.ligne(s.l!)!)} », commencé hier soir`), boutonJ(s.j!, nom)); }),
      ...cartesCommencees(x),
      tableau.dernierTourLe(auj) ? h('p', { class: 'detail', 'data-dernier-tour': '' }, 'Dernier tour : plus aucun J depuis le 19 avril. Seul le J0 d\'un cours d\'avant cette date reste à faire.') : null,
      x.vacances ? h('p', { class: 'detail', 'data-vacances': '' }, 'C\'est les vacances : rien n\'est obligatoire. Ce que tu fais quand même compte.') : null,
      ...vueRepos(redessine, toutFermer),
      ...(x.repos ? [] : vueRetard(x.sansPlace.length)),
      !libre && (x.aujourdhui.length || x.sansPlace.length) ? h('p', { class: 'detail', 'data-resume-jour': '' }, `${texteDuree(total)} de J${x.aujourdhui.some((e) => e.reel) ? ' (ton temps réel quand il est connu)' : ' (durées de départ)'}${resume(x)}`) : null,
      ...phrasePartis(x.prevusSansPlace, x.ailleurs, titreDe),
      libre || x.aujourdhui.length || x.prevus.length ? null : phraseTousPartis([...x.sansPlace, ...x.repousses], x.ailleurs),
      x.aujourdhui.length || x.sansPlace.length || x.prevus.length || x.prevusSansPlace.length || libre ? null : h('p', { class: 'vide court', 'data-rien-aujourdhui': '' }, finie ? 'Tout est fait pour aujourd\'hui : ta journée est finie.' : faits.length ? 'Tous les J d\'aujourd\'hui sont faits.' : 'Aucun J aujourd\'hui.'),
    ].filter((y): y is HTMLElement => y !== null);
    const facultatif = [...x.facultatif.map((e) => vueEntree(e, x)), ...(x.anatomie && libre && !anatomie ? [vueAnatomie(x.anatomie)] : [])];
    return { avant, blocs, attrs: { 'data-journee': '', 'data-faits-aujourdhui': String(faits.length) }, vide: null, apres: [...phraseFin(x.places), ...phraseManque({ ...x.manque, eclair: false }), ...eclairFacultatif(x.manque)], facultatif };
  }
  // ---- « Sans place » : un J qui n'a de place aucun jour reste visible et faisable ici. Ceux passés à un autre jour sont sur la page de ce jour-là --------
  interface AReprendre { bloc: BlocJour; j0: boolean; m: IdMatiere; duree: number }
  function sansJour(x: ListeJour): AReprendre[] {
    return [...x.sansPlace, ...x.notables, ...x.repousses].filter((e) => !x.ailleurs.get(e.id)).map((e) => ({ bloc: vueEntree(e, x), j0: e.r === 0 && !e.renfort, m: e.ligne.m, duree: e.duree }));
  }
  function ligneReprendre(y: AReprendre, montre: boolean, touche: boolean): HTMLElement {
    const b = h('button', { type: 'button', class: `reprendre-ligne bloc-interieur ${couleurDe(y.m)}${y.j0 ? ' j0' : ''}${touche ? ' touche' : ''}`, 'data-choisir': y.bloc.cle, 'aria-pressed': String(montre) }, tuileMatiere(y.m, 42), h('span', { class: 'reprendre-textes' }, h('span', { class: 'reprendre-titre' }, y.bloc.titre), h('span', { class: 'detail', 'data-reprise': '' }, texteAilleurs(undefined).replace(/^./, (c) => c.toUpperCase()))), h('span', { class: 'reprendre-duree' }, texteDuree(y.duree)));
    b.addEventListener('click', () => choisir(y.bloc.cle));
    return h('li', { ...y.bloc.attrs }, b);
  }
  // Les gestes du jour, chacun dans sa petite fenêtre.
  function boutonsDuJour(): HTMLElement {
    const auj = tableau.aujourdhui(), { matin } = laJournee(auj), libre = tableau.repos(auj) || !!vacancesLe(auj, tableau.lesVacances());
    const avec = (b: HTMLElement, nom: string): HTMLElement => { b.prepend(icone(nom, 20)); return b; };
    const fin = bouton('', () => { toutFermer(); matinOuvert = true; redessine(); }, 'petit', { 'data-fin-cm': '', disabled: libre || base.lectureSeule !== null });
    fin.append(h('span', { class: 'fin-cm' }, 'Fin des CM', h('span', { class: 'detail', 'data-fin-cm-heure': '' }, libre ? 'pas aujourd\'hui' : typeof matin === 'number' ? texteHeure(matin) : matin === 'aucun' ? 'pas de cours' : 'comme d\'habitude')));
    return h('div', { class: 'quatre-boutons' }, avec(boutonOccupe(redessine, toutFermer), 'Ban'), avec(boutonRepos(redessine, toutFermer), 'Moon'), avec(bouton('Saisie du soir', () => { toutFermer(); saisie = new Map(); redessine(); }, 'petit', { 'data-ouvrir-saisie': '', 'aria-pressed': String(saisie !== null) }), 'ClipboardCheck'), avec(fin, 'Clock'), boutonImporter());
  }
  // Occupé, repos, saisie du soir, fin des CM : chacun dans sa petite fenêtre, tant que son état existe.
  function fenetresDuJour(): (HTMLElement | null)[] {
    if (vuePlanning !== 'journee' || (!aDesCours() && !emploi.importe && !tutorat.tous().length)) return [];
    const enFenetre = (contenu: HTMLElement | null, titre: string, id: string): HTMLElement | null => (contenu ? fenetreEtat(titre, id, [contenu], fermer) : null);
    return [enFenetre(vueOccupe(redessine), 'Occupé', 'occupe'), enFenetre(vueChoixRepos(redessine), titreChoixRepos(), 'repos'), saisie ? enFenetre(vueSaisie(listeDuJour()), 'Saisie du soir', 'saisie') : null,
      matinOuvert ? enFenetre(h('section', { class: 'encadre formulaire', 'aria-label': 'Fin des CM' }, h('p', { class: 'detail' }, 'Pour aujourd\'hui : tes J peuvent commencer une demi-heure après.'), vueMatin(tableau.aujourdhui(), redessine), h('div', { class: 'actions' }, bouton('Fermer', fermer))), 'Fin des CM', 'fin-cm') : null];
  }
  function resume(x: ListeJour): string {
    const r = [x.retires.cartes ? `${texteDuree(x.retires.cartes)} de cartes à revoir` : '', x.retires.anatomie ? `${texteDuree(x.retires.anatomie)} d'anatomie` : '', x.retires.eclair ? '20 min de J éclair' : ''].filter(Boolean);
    return `${x.utile ? ` · encore ${texteDuree(x.utile)} possibles dans tes plages, sans les pauses` : ' · tes plages d\'aujourd\'hui sont finies, ou presque'}${r.length ? `, dont ${r.join(', ')}` : ''}`;
  }

  // ---- tableau ---------------------------------------------------------------------------------------------------------------------------------------
  const NOMS_ETATS: Record<Case['etat'], string> = { fait: 'fait', regroupe: 'regroupé', 'a-faire': 'à faire', rate: 'raté', 'a-venir': 'à venir', 'attend-j0': 'attend le J0', 'attend-fiche': ATTENTE_FICHE.toLowerCase(), 'dernier-tour': 'dernier tour' };
  // Le J à faire de ce cours n'attend qu'à cause d'un jour de repos.
  const estReporte = (l: Ligne): boolean => { const s = tableau.vue(l).etat.seance; return !!s && tableau.reporte({ ligne: l, renfort: false, ...s }); };
  function puces(l: Ligne, auj: number): HTMLElement {
    const { cases, renfort } = tableau.vue(l).etat, reporte = estReporte(l);
    if (tableau.sansFiche(l)) return h('span', { class: 'puces' }, h('span', { class: 'puce', 'data-attend-fiche': '' }, ATTENTE_FICHE));
    return h('span', { class: 'puces' }, ...cases.map((c) => {
      const classe = c.etat === 'a-faire' && c.date < auj && !reporte ? 'rate' : c.etat;
      const quand = c.etat === 'fait' ? `, le ${court(c.jour!.d)}` : c.etat === 'dernier-tour' || c.etat === 'attend-j0' ? '' : `, ${court(c.date)}`;
      return h('span', { class: `puce ${classe}`, 'data-j': `${c.r} ${c.etat}`, title: `J${c.r} : ${NOMS_ETATS[c.etat]}${quand}`, 'aria-label': `J${c.r} ${NOMS_ETATS[c.etat]}${quand}` }, `J${c.r}`);
    }), renfort ? h('span', { class: 'puce renfort', 'data-j-renfort': String(renfort.r), title: `Renfort de ${renfort.duree} min, ${court(renfort.date)}` }, `renfort ${court(renfort.date)}`) : null);
  }
  function vueTableau(): HTMLElement {
    const auj = tableau.aujourdhui();
    const toutes = [...tableau.toutes()].reverse();
    const matieres = MATIERES.filter((m) => toutes.some((l) => l.m === m.id));
    if (filtre && !matieres.some((m) => m.id === filtre)) filtre = '';
    const lignes = toutes.filter((l) => !filtre || l.m === filtre);
    const repos = tableau.repos(auj);
    const etats = toutes.flatMap((l) => { const { seance: s } = tableau.vue(l).etat; return s ? [estReporte(l) || (repos && !s.retard) ? 'reporte' : s.date >= auj ? 'jour' : 'retard'] : []; });
    const compte = (quoi: string): number => etats.filter((x) => x === quoi).length;
    return h('section', { 'data-tableau-suivi': String(toutes.length) },
      h('div', { class: 'entete-tableau' }, h('h2', { class: 'groupe' }, 'Tableau de suivi'), matieres.length > 1 ? pucesMatieres(filtre || null, (m) => { filtre = m ?? ''; redessine(); }, { avecToutes: true, seulement: matieres.map((m) => m.id) }) : null),
      h('div', { class: 'suivi' }, ...lignes.map((l) => {
        const { etat: { suivant, seance, score }, fraicheur } = tableau.vue(l);
        const b = h('button', { class: `suivi-ligne bloc-interieur ${couleurDe(l.m)}`, type: 'button', 'aria-expanded': String(ouverte === l.id), 'data-ligne': l.id },
          h('span', { class: `tuile t46 ${couleurDe(l.m)}`, 'aria-hidden': 'true' }, icone(iconeDeMatiere(l.m), 22)),
          h('span', { class: 'suivi-cours' }, h('span', { class: 'detail sr-seul' }, matiere(l.m)!.court), h('span', { class: 'paquet-titre' }, titreDe(l)), h('span', { class: 'detail' }, tableau.sansFiche(l) ? court(l.j0) : `${court(l.j0)} · ${pagesTexte(l)}`)),
          puces(l, auj),
          h('span', { class: 'suivi-etat' }, pastille(fraicheur), h('span', { class: 'detail suivi-prochain' }, seance ? `J${seance.r} ${seance.date >= auj ? 'aujourd\'hui' : 'à faire'}` : suivant ? `J${suivant.r} ${court(suivant.date)}` : tableau.sansFiche(l) ? '' : 'J terminés')),
          h('span', { class: 'suivi-rond' }, scoreCourt(score), rondMini(score, 54)));
        b.addEventListener('click', () => { toutFermer(); ouverte = l.id; corrections.delete(l.id); redessine(); });
        return h('div', { class: 'suivi-bloc' }, b);
      })),
      h('p', { class: 'detail', 'data-compte-suivi': '' }, `${pluriel(toutes.length, 'cours suivi', 'cours suivis')} · ${compte('jour')} J aujourd'hui · ${compte('retard')} en retard${compte('reporte') ? ` · ${pluriel(compte('reporte'), 'reporté')} (jour de repos)` : ''}`));
  }
  function detail(l: Ligne): HTMLElement {
    const c = tableau.chapitreDe(l);
    const v = tableau.vue(l);
    const auj = tableau.aujourdhui();
    const jours = tableau.joursDe(l.id);
    const der = tableau.dernierTravail(l.id);
    const derJ = dernierFait(jours);
    const lecture = base.lectureSeule !== null;
    const corriger = (x: Parameters<typeof tableau.corriger>[1]): void => { void enregistrement(tableau.corriger(l.id, x), 'planning').then(redessine); };
    const date = champDate({ class: 'champ petit', value: isoDe(l.j0), max: isoDe(auj), 'aria-label': 'Date du cours' });
    date.addEventListener('change', () => { const j0 = jourDe(date.value); date.blur(); if (j0 !== null && j0 !== l.j0) void agir(() => tableau.corriger(l.id, { j0 })); });
    const liste = chapitres().filter((x) => x.matiere === l.m).sort((a, b) => rangDe(a) - rangDe(b));
    const p = c && !aCocher(c) && v.pages.etat === 'ok' ? pages(c, corrections.get(l.id) ?? { morceau: null, fin: null }, v.pages.plage, (x) => corrections.set(l.id, x), l.id) : null;
    const change = p?.plage && JSON.stringify(p.plage) !== JSON.stringify(v.pages.plage);
    const g = c && generationDe(c.matiere, c.numero)?.travail;
    const ressenti = (nom: string): string => { const s = jours.find((x) => x.etat === 'fait' && !estRenfort(x) && `J${x.r}` === nom)?.s; return s === undefined || s === null ? '' : ` (${RESSENTIS.find((y) => y.valeur === s)?.nom.toLowerCase()})`; };
    const faits = jours.filter((j) => j.etat === 'fait').length;
    const siennes = tableau.cartesDe(l).length;
    const jid = aFaire(l);
    return h('div', { class: 'suivi-detail', 'data-detail': l.id },
      h('ul', { class: 'liste-simple detail', 'data-dates-j': '' }, ...datesDesJ(v.etat, jours, auj, court, estReporte(l)).map((x) => h('li', {}, h('strong', {}, x.nom), ` : ${x.texte}${ressenti(x.nom)}`))),
      h('p', { class: 'detail' }, siennes ? `${pluriel(siennes, 'flashcard')} pour ce cours, ${v.cartes?.[0] ?? 0} maîtrisée${(v.cartes?.[0] ?? 0) > 1 ? 's' : ''}.` : c ? 'Pas encore de flashcards pour ce cours.' : 'Fiche en attente : pas encore de flashcards.', g ? ' Des flashcards de ce chapitre sont en préparation.' : ''),
      champ('Date du cours', date),
      c || !liste.length ? null : champ('Chapitre', choix<string>('Chapitre', '', [['', 'Fiche en attente'], ...liste.map((x) => [x.cle, nomChap(x)] as const)], (k) => {
        const x = trouver(k);
        if (!x) return;
        const m = aCocher(x) ? undefined : tableau.proposer(x, l.id);
        const libre = m?.situation.libres[0];
        void agir(() => tableau.corriger(l.id, { chapitre: x, plage: libre ? [libre.de, libre.a] : null, ...(libre ? { pagesVues: pagesDe(m!.suite, libre.de, libre.a) } : {}) }));
      })),
      p ? champ('Pages vues', p.element, change ? bouton('Enregistrer ces pages', async () => { if (await agir(() => tableau.corriger(l.id, { plage: p.plage, pagesVues: p.vues }))) { corrections.delete(l.id); redessine(); messageDiscret('Pages enregistrées'); } }, 'accent petit', { 'data-enregistrer-pages': '' }) : null) : null,
      l.j0 === auj ? champ('Fin du cours', champHeure('Fin du cours', l.fin ?? null, (fin) => { void enregistrement(tableau.fixerFin(l.id, fin), 'planning'); }), h('span', { class: 'detail' }, 'son J0 n\'est pas placé avant')) : null,
      champ('Difficulté', choix('Difficulté', l.dif, DIFFICULTES, (dif) => corriger({ dif })), h('span', { class: 'champ-nom' }, 'Durée du CM'), choix('Durée du CM', l.long, LONGUEURS, (long) => corriger({ long }))),
      derJ ? champ(`Ressenti du J${derJ.r}`, choix<string>(`Ressenti du J${derJ.r}`, String(derJ.s ?? ''), [...(derJ.s === undefined || derJ.s === null ? [['', 'Pas donné'] as const] : []), ...RESSENTIS.map((x) => [String(x.valeur), x.nom] as const)], (s) => { if (s !== '') void agir(() => tableau.corrigerRessenti(l.id, derJ.r, Number(s) as Ressenti)); })) : null,
      aSupprimer === l.id
        ? h('div', { class: 'confirmation', role: 'alertdialog', 'data-confirmer-suppression': '' }, h('p', {}, `Supprimer ce cours du tableau ? ${faits ? `${pluriel(faits, 'J fait part', 'J faits partent')} avec lui` : 'Ses J partent avec lui'}${siennes ? `, et ${siennes > 1 ? `ses ${siennes} flashcards sont mises` : 'sa flashcard est mise'} en sommeil, jamais effacée${siennes > 1 ? 's' : ''}` : ''}. Tu peux le restaurer pendant 30 jours.`),
          h('div', { class: 'actions' }, bouton('Supprimer', async () => {
            if (await agir(async () => { const r = await tableau.supprimer(l.id); if (r) ouverte = aSupprimer = null; return r; })) messageAnnulable('Cours supprimé', () => agir(() => tableau.restaurer(`lignes:${l.id}`)));
          }, 'effacer-danger', { 'data-supprimer-oui': '' }), bouton('Annuler', () => { aSupprimer = null; redessine(); })))
        : h('div', { class: 'actions' },
          jid ? boutonJ(jid, `${jid.includes(':R') ? 'renfort du ' : ''}J${jid.split(':').at(-1)!.replace('R', '')}, ${titreDe(l)}`) : null,
          tableau.quandMeme(l) ? bouton('Faire quand même', async () => { const { dep } = l; if (await agir(() => tableau.faireQuandMeme(l.id))) messageAnnulable('Son J0 est à faire aujourd\'hui', () => agir(() => tableau.corriger(l.id, { dep: { valeur: dep } }))); }, 'principal', { 'data-quand-meme': '', disabled: lecture }) : null,
          c ? lireCours(lienCours(l)!, 'bouton petit') : null,
          !lecture && !g && tableau.aGenerer(l) ? bouton('Générer ses flashcards', () => agir(() => tableau.generer(l.id)).then(() => undefined), 'petit', { 'data-generer-ligne': '' }) : null,
          der ? bouton(`Annuler le ${estRenfort(der) ? 'renfort du ' : ''}J${der.r}`, () => agir(() => tableau.annuler(l.id, der.id)).then(() => undefined), 'petit', { 'data-annuler-dernier': '', disabled: lecture }) : null,
          estAnatomie(l.m) && v.pages.etat === 'ok' && !faits ? bouton('Ce n\'est pas sa fiche', async () => { const { dep } = l, plage = v.pages.plage; if (await agir(() => tableau.refuserFiche(l.id))) messageAnnulable('Le cours attend de nouveau sa fiche', () => agir(() => tableau.corriger(l.id, { chapitre: c ?? null, titre: l.titre, plage, conf: l.conf ?? null, dep: { valeur: dep } }))); }, 'petit', { 'data-pas-sa-fiche': '', disabled: lecture }) : null,
          bouton('Supprimer ce cours', () => { aSupprimer = l.id; redessine(); }, 'petit', { 'data-supprimer-ligne': '', disabled: lecture })));
  }

  dessiner();
  const prudent = redessinPrudent(ecran, dessiner), annonces = parImage(prudent.redessiner);
  etroit.addEventListener('change', prudent.redessiner);
  const minute = setInterval(() => prudent.redessiner(), 60_000); // le temps qui reste avance, et le jour change à 4 h
  const arrets = [erreursDans(erreurs), surChangementFlashcards(annonces.demander), agenda.surChangement(annonces.demander), suivreEnvoi(ecran), surChangementCours(annonces.demander), annonces.arreter, prudent.nettoyer, () => clearInterval(minute), () => etroit.removeEventListener('change', prudent.redessiner)];
  // Le cours ouvert dans « Mes cours » est retenu (« Lire le cours », puis retour) ; une question ou un ressenti en attente, non. Un J commencé : sa fenêtre a servi, elle ne revient pas après.
  return { element: ecran, nettoyer: () => { aNoter = aSupprimer = null; if (location.hash.startsWith('#/planning/j/')) ouverte = null; erreurs.nettoyer(); arrets.forEach((f) => f()); } };
}
