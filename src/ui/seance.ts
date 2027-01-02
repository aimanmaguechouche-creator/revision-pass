// Séance de flashcards (étape 10) : la carte qui se retourne, les 4 niveaux avec le prochain retour, annuler, modifier, supprimer, le bilan.
// Aucune donnée ici : tout passe par `revision` (services/revision.ts), qui a déjà écrit la réponse quand l'écran avance.
import { enPause, signalerTravail } from './pause';
import { lieuDeLaSource, morceauxLatex, NOMS_PAQUETS, type Carte } from '../domain/flashcards';
import { ficheDe, nomDuChapitre, trouverChapitre } from '../domain/chapitres';
import { matiere, type IdMatiere } from '../domain/matieres';
import { COURTS_MAITRISE, joursAvantRetour, MAITRISES, NOMS_MAITRISE, texteRetour, type Maitrise } from '../domain/revision';
import { ancreCours, ancreSeance, ancreSeanceQcm, type RouteSeance } from '../domain/routes';
import { aRelire, attendQcm, chronoMs, CIBLE_ANATOMIE, entamee, nbTours, toutVu, type Cible, type Place, type Seance } from '../domain/seance';
import { corrigerMinutes, lireIdJ, TEMPS_MIN, texteFraicheur } from '../domain/faireJ';
import { dernierFait, idJ, idRenfort, RESSENTIS, type JourJ, type Ligne } from '../domain/methodeJ';
import { textePages } from '../domain/pagesLigne';
import { nomEntree, texteDuree } from '../domain/tableau';
import { dateLisible, niveauDe } from '../domain/revision';
import { note20, pointsDe, texteNote } from '../domain/reponses';
import { ErreurBase } from '../services/base';
import { brouillons } from '../services/brouillons';
import { dort, etatCours, lesDeuxVersions, surChangementCours } from '../services/cours';
import { base, sauvegarde } from '../services/donnees';
import { type EnCours } from '../services/revision';
import { etatFlashcards, generationDe, questionsReglees, lesReglagesTableau, restaurerCarte, revision, supprimerCarte, surChangementFlashcards, tableau, validerCarte } from '../services/flashcards';
import { consigner } from '../services/journal';
import { annales, qcmDuJ, reponses, surChangementQcm } from '../services/qcm';
import { bloquerMiseAJour } from '../services/miseAJour';
import { bouton } from './bouton';
import { h } from './dom';
import { editeurCarte } from './editeurCarte';
import { icone } from './icones';
import { cartesParMatiere } from './journee';
import { ligneProgression, pleinEcran } from './pleinEcran';
import { redessinPrudent } from './redessin';
import { partirLire, venuDeAccueil, venuDeAgenda } from './retourLecture';
import { texteCarte } from './texteCarte';
import { tachesOuvertes } from './tachesJ';
import { tuileMatiere, tuileOutil } from './tuile';

const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const DOUBLE_APPUI_MS = 350; // juste après un changement à l'écran, un second appui viserait ce que je n'ai pas encore vu

// ---- accès ----------------------------------------------------------------------------------------------------------------------
// J éclair : la matière du jour est choisie par le site.
export function cibleDe(r: RouteSeance): Cible | null {
  if (r.g === 'chapitre') return { g: 'chapitre', m: r.m, c: r.c, p: r.p };
  if (r.g === 'matiere') return { g: 'matiere', m: r.m, c: null, p: null };
  if (r.g === 'j') { const l = tableau.ligne(lireIdJ(r.j)?.ligne ?? ''); return l ? { g: 'j', m: l.m, c: l.c, p: null, l: l.id, j: r.j } : null; }
  if (r.g === 'anatomie') return CIBLE_ANATOMIE;
  const e = revision.eclair();
  return 'm' in e ? { g: 'eclair', m: e.m, c: null, p: null } : null;
}
let lancement = false; // double appui : le second est ignoré pendant que le premier écrit la séance
export async function lancerSeance(r: RouteSeance): Promise<void> {
  if (lancement) return;
  lancement = true;
  try {
    if (r.g === 'j') await questionsReglees; // app à peine ouverte : le jeu du J est fixé au départ, les questions doivent être lues
    const cible = cibleDe(r);
    if (base.lectureSeule) throw new Error(base.lectureSeule);
    if (!cible || (!revision.enCours(cible) && !(await revision.commencer(cible)))) throw new Error(r.g === 'j' ? 'Ce J n\'est plus à faire aujourd\'hui.' : 'Rien à réviser ici pour l\'instant.');
    location.hash = ancreSeance(r);
  } finally {
    lancement = false;
  }
}
export const texteReprendre = (quoi: string, p: Place): string => `Reprendre${quoi ? ` ${quoi}` : ''} (${p.faits === p.total ? `${pluriel(p.aRevoir, 'carte')} à refaire` : `${p.tour > 1 ? `tour ${p.tour}, ` : ''}${p.numero} sur ${p.total}`})`;
const reussies = (n: number): string => (n ? pluriel(n, 'réussie') : 'Aucune réussie');
// Taille d'un texte de carte, par paliers : grand s'il est court, puis de plus en plus petit ; au dernier palier, la carte défile. Une ligne compte au
// moins 40 signes (une liste de lignes courtes prend de la place). Une formule compte pour moins que son écriture LaTeX.
function longueur(t: string): number {
  return t.split('\n').reduce((n, l, i, tous) => n + Math.max(tous.length > 1 ? 40 : 0, morceauxLatex(l).reduce((k, m) => k + (m.formule ? m.t.replace(/\\[a-z]+/gi, 'x').replace(/[{}^_\s]/g, '').length : m.t.length), 0)), 0);
}
const palier = (n: number, bornes: number[]): number => bornes.filter((b) => n > b).length + 1;
const tailleQuestion = (t: string): string => `q${palier(longueur(t), [70, 130, 220])}`;
const tailleReponse = (t: string): string => `r${palier(longueur(t), [42, 90, 180, 320])}`;
const cache = (t: string): HTMLElement => h('span', { class: 'cache' }, t); // lu par VoiceOver, pas affiché
// Bouton montré par une icône : son nom reste dans la page.
const boutonIcone = (nom: string, i: string, f: () => void, attrs: Record<string, string | boolean | undefined>): HTMLButtonElement => { const b = bouton('', f, 'icone', { title: nom, ...attrs }); b.append(icone(i, 20), cache(nom)); return b; };
const dureeLisible = (ms: number): string => (ms < 60_000 ? 'moins d\'une minute' : `${Math.round(ms / 60_000)} min`);

// La carte retournée quand je suis parti « Voir dans le cours » : « ‹ Séance » la rend côté réponse.
let dosARetrouver: string | null = null;
export function ecranSeance(route: RouteSeance): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran ecran-seance', 'data-ecran': 'seance' });
  let vue: string | null = null; // la séance montrée ici : une fois terminée, son bilan reste à l'écran
  // Liés à une carte précise : si elle s'en va d'elle-même (« Refaire » terminé, sauvegarde reçue), la suivante se montre côté question.
  let retournee: string | null = dosARetrouver;
  let enEdition: string | null = null;
  let montree: string | null = dosARetrouver;
  dosARetrouver = null;
  let changeeA = 0;
  let gele = false; // une action est en cours : l'écran attend sa fin, pour ne jamais montrer la réponse de la carte suivante
  let message: { texte: string; restaurer: string | null } | null = null;
  let erreur = '';
  let erreurs = 0; // deux fois la même erreur : la seconde se montre aussi
  let avant = '';
  let quitteVersCours = false;
  let vivant = true;
  let premier = true;
  let fermee: string | null = null;
  let debloquer: (() => void) | null = null;
  const plein = pleinEcran();

  // Temps actif : en pause quand l'app est en arrière-plan ou pendant ma pause (ui/pause.ts). Écrit avec chaque réponse.
  let cumul = 0;
  const compte = (): boolean => document.visibilityState === 'visible' && !enPause();
  let depuis: number | null = compte() ? Date.now() : null;
  const surVisibilite = (): void => {
    if (depuis !== null) cumul += Math.max(0, Date.now() - depuis);
    depuis = compte() ? Date.now() : null;
  };
  const prendreTemps = (): number => {
    const ms = cumul + (depuis === null ? 0 : Math.max(0, Date.now() - depuis));
    cumul = 0;
    if (depuis !== null) depuis = Date.now();
    return ms;
  };
  document.addEventListener('visibilitychange', surVisibilite);
  document.addEventListener('pass-pause', surVisibilite);

  const cible = (): Cible | null => cibleDe(route);
  // Vers la fiche : la séance reste ouverte, et le retour de la fiche y ramène.
  const partirVers = (href: string): void => { quitteVersCours = true; const dos = retournee; partirLire(href, { texte: 'Séance', ancre: ancreSeance(route), revenir: () => { dosARetrouver = dos; } }); };
  let aConfirmer = false; // « Compter ce J comme fait ? »
  const trouver = (): Seance | null => {
    if (route.g === 'j') { const x = revision.seanceJ(route.j); return x?.j === 'a-faire' ? x.seance : null; } // finie : c'est le J fait qui est montré
    if (vue) {
      const x = revision.voir(vue);
      if (x && !(x.seance.g === 'anatomie' && x.seance.fin === null && x.jour !== x.seance.jour)) return x.seance; // écran resté ouvert toute la nuit : une nouvelle commence
      vue = null;
    }
    const c = cible();
    const x = c && revision.enCours(c);
    if (x) return x.seance;
    // Réouverture de l'app sur une séance finie : son bilan, avec l'annulation de la dernière réponse.
    const d = revision.derniere && revision.seance(revision.derniere.seance);
    return d && d.fin !== null && (route.g === 'eclair' || route.g === 'anatomie' ? d.g === route.g && d.jour >= revision.aujourdhui() : !!c && revision.memeSeance(d, c)) ? d : null;
  };
  const trop = (): boolean => performance.now() - changeeA < DOUBLE_APPUI_MS;
  // Une action écrit d'abord, puis l'écran change. En cas d'échec, rien n'avance et l'écran dit pourquoi.
  async function agir(f: (ms: number) => Promise<unknown>, apres: () => void): Promise<void> {
    if (gele) return;
    gele = true;
    const ms = prendreTemps();
    erreur = '';
    const relue = trouver()?.rl?.d ?? null; // une relecture en cours : le travail a commencé avec elle
    try {
      if (await f(ms) !== null) { apres(); changeeA = performance.now(); signalerTravail(relue, trouver()?.rl?.d != null); } else cumul += ms;
    } catch (e) {
      cumul += ms;
      consigner('séance de flashcards', e);
      erreurs++;
      erreur = e instanceof ErreurBase && e.code === 'modifie' ? e.message : `Pas enregistré : ${e instanceof Error ? e.message : 'réessaie.'}`;
    } finally {
      gele = false;
      avant = '';
      maj();
    }
  }

  // Action qui n'écrit pas la séance : le temps passé reste au chronomètre, la prochaine réponse l'écrira.
  const horsSeance = (f: () => Promise<void>) => async (ms: number): Promise<void> => { await f(); cumul += ms; };

  // ---- la carte ------------------------------------------------------------------------------------------------------------------
  const titreChapitre = (m: IdMatiere, n: number): string => {
    const nom = nomDuChapitre(lesDeuxVersions(), m, n);
    return nom.startsWith('Chapitre ') ? nom : nom.replace(/^\d+\. /, '');
  };
  const numeroFiche = (m: IdMatiere, n: number): number => ficheDe(trouverChapitre(lesDeuxVersions(), m, n) ?? { numero: n });
  // La version de ce cours que je n'ai pas choisie : ni carte ni bilan ici, et sa séance reste ouverte pour plus tard.
  const dormante = (): boolean => route.g === 'chapitre' && dort(route.m, route.c);
  // Quitter ou terminer ramène là d'où la séance a été lancée : la page du chapitre, l'onglet Flashcards ou le Planning.
  const versChapitre = route.g === 'chapitre' && !route.onglet ? `#/cours/${route.m}/${route.c}` : null;
  const planning = route.g === 'j' || route.g === 'anatomie' || ('planning' in route && route.planning === true);
  const agenda = planning && venuDeAgenda(), accueil = planning && venuDeAccueil();
  const quitter = accueil ? '#/accueil' : agenda ? '#/agenda' : planning ? '#/planning' : versChapitre ?? '#/flashcards';
  const lienRetour = (): HTMLElement => h('a', { class: 'bouton icone', href: quitter, 'data-quitter': '', title: 'Quitter la séance' }, icone('ChevronLeft', 24), cache(accueil ? 'Accueil' : agenda ? 'Agenda' : planning ? 'Planning' : versChapitre ? 'Page du chapitre' : 'Flashcards'));
  const lienFin = (classe: string): HTMLElement => h('a', { class: classe, href: quitter, 'data-fini': '' }, accueil ? 'Retour à l\'accueil' : agenda ? 'Retour à l\'Agenda' : planning ? 'Retour au Planning' : versChapitre ? 'Page du chapitre' : 'Retour aux flashcards');
  const nomJ = (j: string): string => { const x = lireIdJ(j); return x ? nomEntree({ renfort: x.renfort, r: x.r, regroupes: [] }) : 'J'; };
  const ceJ = (): string => (route.g === 'j' && lireIdJ(route.j)?.renfort ? 'ce renfort' : 'ce J');
  const titreLigne = (l: Ligne | undefined): string => (l ? tableau.nomDe(l) : 'Cours supprimé');
  const sousTitre = (s: Cible): string => (s.g === 'anatomie' ? 'Cartes à revoir des 3 anatomies' : s.g === 'j' ? `${nomJ(s.j!)} · ${matiere(s.m)!.court}` : '') || `Flashcards · ${matiere(s.m)!.court}${s.g === 'matiere' ? ' · cartes à revoir aujourd\'hui' : s.g === 'eclair' ? `${(s as Partial<Seance>).vc ? ' · veille de colle' : ''} · 20 minutes au plus` : ''}`;
  const titre = (s: Cible & { max?: number }): string => (s.g === 'anatomie' ? `${texteDuree(s.max ?? tableau.anatomie()?.min ?? lesReglagesTableau().anatomie)} d'anatomie` : s.g === 'j' ? titreLigne(tableau.ligne(s.l!)) : s.g === 'eclair' ? 'J éclair' : s.g === 'matiere' ? 'Paquet par matière' : `${numeroFiche(s.m, s.c!)}. ${titreChapitre(s.m, s.c!)}${s.p !== null ? `, partie ${s.p}` : ''}`);
  const entete = (s: Cible | null, ...droite: (Node | null)[]): HTMLElement => h('header', { class: 'entete-seance hors-plein-ecran' },
    lienRetour(), plein.bouton, s ? tuileMatiere(s.m, 48) : tuileOutil('cartes', 'Layers', 48),
    h('div', { class: 'entete-textes' }, h('h1', {}, s ? titre(s) : route.g === 'j' ? nomJ(route.j) : 'J éclair'), s ? h('p', { class: 'detail' }, sousTitre(s)) : null),
    h('div', { class: 'seance-droite' }, ...droite));
  // Toujours à la même place ; grisé quand il n'y a rien à annuler ici.
  const annulation = (s: { id: string } | null): HTMLElement => boutonIcone('Annuler la dernière réponse', 'Undo2', () => { const id = revision.annulable()?.carte ?? null; if (!trop()) void agir((ms) => revision.annuler(ms), () => { retournee = montree = id; message = null; }); }, { 'data-annuler-reponse': '', disabled: !s || revision.annulable()?.seance !== s.id });

  // Un J : « Terminer » quand toutes ses cartes ont été vues ; avant, je peux seulement partir, et il reste commencé.
  const boutonTerminer = (s: Seance): HTMLElement => (s.g === 'j' ? terminerJ(s) : s.g === 'anatomie' ? plusTard() : terminerLibre(s)); // l'anatomie finit au bout du temps, ou toutes cartes réussies
  // J avec des questions : toutes les cartes ont été vues, je peux passer aux QCM sans refaire les ratées.
  const versQcm = (s: Seance): HTMLElement | null => (s.g === 'j' && s.qs?.length && !attendQcm(s) && toutVu(s, revision.voir(s.id)?.reste ?? [])
    ? bouton('Passer aux QCM', () => { if (!trop()) void agir((ms) => revision.passerAuxQcm(s.id, ms), () => { message = null; }); }, '', { 'data-passer-qcm': '', ...verrou() }) : null);
  const plusTard = (): HTMLElement => h('a', { class: 'bouton', href: quitter, 'data-plus-tard-j': '' }, 'Continuer plus tard');
  const terminerJ = (s: Seance): HTMLElement => (toutVu(s, revision.voir(s.id)?.reste ?? [])
    ? bouton('Terminer', () => { if (trop()) return; aConfirmer = true; changeeA = performance.now(); avant = ''; maj(); }, '', { 'data-terminer': '', disabled: base.lectureSeule !== null })
    : plusTard());
  const terminerLibre = (s: Seance): HTMLElement => bouton('Terminer', () => { if (!trop()) void agir(async (ms) => { vue = s.id; await revision.terminer(s.id, ms); }, () => { message = null; }); }, '', { 'data-terminer': '', disabled: base.lectureSeule !== null });
  const minutes = (s: Seance): string => { const c = chronoMs(s); return c === null ? '' : `encore ${Math.max(1, Math.ceil((c - s.ms) / 60_000))} min`; };
  const ligneInfos = (...l: string[]): HTMLElement => h('p', { class: 'detail seance-infos hors-plein-ecran', 'data-seance-infos': '' }, l.filter(Boolean).join(' · '));

  // « Tour 1 · 3 sur 15 » : la barre avance avec les cartes déjà notées de ce tour.
  const avance = (p: Place): HTMLElement => {
    const barre = h('span', { class: 'avance-barre', 'aria-hidden': 'true' }, h('span', {}));
    (barre.firstElementChild as HTMLElement).style.width = `${(100 * p.faits) / Math.max(1, p.total)}%`;
    return h('div', { class: 'avance hors-plein-ecran', role: 'img', 'data-place': '', 'aria-label': `Tour ${p.tour}, carte ${p.numero} sur ${p.total}` }, h('span', {}, `Tour ${p.tour}`), cache(' · '), barre, h('span', {}, `${p.numero} sur ${p.total}`));
  };

  // En plein écran, à la place de l'en-tête : « 12 / 45 », « Tour 2 · 3 / 4 », « 12 / 45 · 8 min ».
  const progression = (s: Seance, p: Place): HTMLElement => {
    const reste = minutes(s).replace('encore ', '');
    const n = reste ? parseInt(reste, 10) : 0;
    return ligneProgression([p.tour > 1 ? `Tour ${p.tour}` : '', `${p.numero} / ${p.total}`, reste].filter(Boolean).join(' · '),
      `${p.tour > 1 ? `Tour ${p.tour}, carte` : 'Carte'} ${p.numero} sur ${p.total}${n ? `, encore ${pluriel(n, 'minute')}` : ''}`, p.faits / Math.max(1, p.total));
  };

  function face(c: Carte, dos: boolean, melange: boolean): HTMLElement {
    const partie = etatCours().fichiersSuivis.find((x) => x.id === c.source.fichier);
    const total = partie?.identification?.partie.total;
    const lieu = dos ? lieuDeLaSource(c.source, trouverChapitre(lesDeuxVersions(), c.matiere, c.chapitre), etatCours().fichiersSuivis, generationDe(c.matiere, c.chapitre) ?? undefined) : null;
    const href = lieu ? ancreCours({ vue: 'lecteur', matiere: c.matiere, chapitre: c.chapitre, ...lieu }) : '';
    const lien = lieu ? h('a', { class: 'bouton', href, 'data-voir-cours': '' }, icone('FileText', 18), `Voir dans le cours, p. ${lieu.page}`) : null;
    lien?.addEventListener('click', () => partirVers(href));
    const morceaux = morceauxLatex(c.verso.trim());
    const breve = longueur(c.verso) <= 42 || (morceaux.length === 1 && morceaux[0]!.formule);
    return h('div', { class: `face ${dos ? 'dos' : 'devant'}` },
      h('div', { class: 'face-haut' },
        h('span', { class: 'detail' }, [melange ? titreChapitre(c.matiere, c.chapitre) : '', total && total > 1 ? `Partie ${c.partie}/${total}` : '', NOMS_PAQUETS[c.paquet]].filter(Boolean).join(' · ')),
        h('span', { class: 'face-marques' },
          c.signe ? h('span', { class: 'mention alerte-texte', 'data-signe': c.signe }, `${c.signe === 'douteuse' ? 'Douteuse' : 'À vérifier'}${c.raison && dos ? ` : ${c.raison}` : ''}`) : null, // la raison peut contenir la réponse : au verso seulement
          c.etoiles ? h('span', { class: 'etoiles', role: 'img', 'aria-label': `Tombée ${c.etoiles} fois au concours` }, '✪'.repeat(c.etoiles)) : null)),
      h('div', { class: 'face-centre' }, h('div', { class: 'face-texte' }, texteCarte(c.recto, `seance-recto ${dos ? 'rappel' : tailleQuestion(c.recto)}`),
        ...(dos ? [h('hr'), texteCarte(c.verso, `seance-verso ${tailleReponse(c.verso)}${breve ? ' breve' : ''}${c.verso.trim().includes('\n') ? ' liste' : ''}`)] : []))),
      dos ? h('div', { class: 'face-bas' }, lien ?? h('span', { class: 'detail' }, 'Page à vérifier dans le cours'), h('span', { class: 'face-actions' },
        c.signe ? bouton('Carte correcte', () => { if (!trop()) void agir(horsSeance(() => validerCarte(c)), () => undefined); }, '', { 'data-carte-correcte': '' }) : null, // je tranche : la mention s'en va, la carte reste à noter
        boutonIcone('Modifier', 'Pencil', () => { if (trop()) return; enEdition = c.id; avant = ''; maj(); ecran.querySelector<HTMLElement>('[data-champ-recto]')?.focus(); }, { 'data-modifier': '' }),
        boutonIcone('Supprimer', 'Trash', () => { if (!trop()) void agir(horsSeance(() => supprimerCarte(c.id)), () => { message = { texte: 'Carte supprimée. Elle reste récupérable 30 jours dans Réglages > Sauvegardes et données.', restaurer: `flashcards:${c.id}` }; }); }, { 'data-supprimer': '' })))
        : null);
  }

  function vueCarte({ seance: s, jour, place: p }: EnCours, carte: Carte): void {
    ecran.append(plein.acces, progression(s, p), entete(s, annulation(s), boutonTerminer(s)), avance(p));
    ecran.append(ligneInfos(p.aRevoir ? `${pluriel(p.aRevoir, 'carte')} à revoir au tour suivant` : '', minutes(s)));
    if (message) ecran.append(avis());

    const corps = h('div', { class: 'seance-corps' });
    ecran.append(corps);
    if (enEdition === carte.id) {
      const fin = (): void => { enEdition = null; avant = ''; maj(); };
      corps.append(h('div', { class: 'flashcard bloc-interieur', 'data-edition-seance': '' }, ...editeurCarte(carte, { principal: true, fin, changee: () => { avant = ''; maj(); } }).noeuds));
      return;
    }
    const vueDos = retournee === carte.id;
    const melange = s.g !== 'chapitre' && s.g !== 'j'; // plusieurs chapitres possibles : son nom est sur chaque carte
    const interieur = h('div', { class: `carte-tournante${vueDos ? ' posee' : ''}` }, face(carte, vueDos, melange));
    const zone = h('div', { class: 'carte-seance', 'data-sans-double-appui': '', 'data-carte-seance': carte.id, 'data-cote': vueDos ? 'verso' : 'recto' }, interieur);
    const bas = h('div', { class: 'seance-bas' });
    const histoire = revision.historique(carte.id);
    const niveaux = (): HTMLElement[] => {
      const regles = revision.regles();
      return MAITRISES.map((n: Maitrise) => {
        const x = texteRetour(joursAvantRetour(histoire, jour, n, regles));
        const quand = x === 'demain' ? x : `dans ${x.replace(' j', ' jours')}`;
        const b = h('button', { class: `niveau niveau-${n}`, type: 'button', 'data-niveau': String(n), 'aria-label': `${NOMS_MAITRISE[n]}, revient ${quand}` },
          h('span', { class: 'niveau-nom' }, COURTS_MAITRISE[n]), h('span', { class: 'niveau-retour', 'data-retour-niveau': '' }, quand));
        b.disabled = base.lectureSeule !== null;
        b.addEventListener('click', () => { if (!trop()) void agir((ms) => { vue = s.id; return revision.repondre(s.id, carte.id, n, ms); }, () => { retournee = montree = null; message = null; }); });
        return b;
      });
    };
    const retourner = (): void => {
      if (retournee === carte.id || gele || trop()) return;
      retournee = carte.id;
      changeeA = performance.now();
      // La réponse n'entre dans la page qu'à ce moment : ni aperçu, ni lecture par VoiceOver avant.
      interieur.append(face(carte, true, melange));
      zone.dataset.cote = 'verso';
      interieur.classList.add('tourne');
      // Une fois retournée, seule la réponse reste, à plat : texte net, liens et boutons sûrs sous le doigt.
      setTimeout(() => { if (interieur.isConnected) { interieur.querySelector('.devant')?.remove(); interieur.className = 'carte-tournante posee'; } }, 320);
      bas.replaceChildren(h('div', { class: 'niveaux', role: 'group', 'data-sans-double-appui': 'entre', 'aria-label': 'Ton niveau de maîtrise' }, ...niveaux()));
      avant = cle();
    };
    zone.addEventListener('click', retourner);
    if (vueDos) bas.append(h('div', { class: 'niveaux', role: 'group', 'data-sans-double-appui': 'entre', 'aria-label': 'Ton niveau de maîtrise' }, ...niveaux()));
    else bas.append(bouton('Voir la réponse', retourner, 'principal voir-reponse', { 'data-voir-reponse': '' }));
    corps.append(zone, bas);
    // Les boutons annoncent alors la même date, ou une date plus proche que d'habitude : dire pourquoi.
    const deja = histoire.at(-1);
    if (deja && deja[0] >= jour && deja[1] < 4) corps.append(h('p', { class: 'detail seance-note', 'data-note-jour': '' }, `Déjà notée « ${COURTS_MAITRISE[deja[1]]} » aujourd'hui : la moins bonne note du jour fixe la date.`));
    if (base.lectureSeule) corps.append(h('p', { class: 'message alerte-texte seance-note', 'data-lecture-seule': '' }, base.lectureSeule));
    if (erreur) corps.append(h('p', { class: 'message alerte-texte seance-note', role: 'alert', 'data-erreur-seance': '' }, erreur));
  }
  const avis = (): HTMLElement => h('p', { class: 'message seance-note', role: 'status', 'data-message-seance': '' }, message!.texte, ' ',
    message!.restaurer ? bouton('Remettre la carte', () => { const cle = message!.restaurer!; void agir(horsSeance(() => restaurerCarte(cle)), () => { message = null; retournee = montree = null; }); }, 'petit', { 'data-remettre': '' }) : null);

  // ---- fin d'un tour ----------------------------------------------------------------------------------------------------------------
  function vueFinTour({ seance: s, place: p }: EnCours): void {
    ecran.append(plein.acces, progression(s, p), entete(s, annulation(s)), ligneInfos(minutes(s)));
    if (message) ecran.append(avis());
    const refaire = p.aRevoir > 1 ? `Refaire les ${p.aRevoir} cartes` : 'Refaire la carte';
    ecran.append(h('div', { class: 'seance-fin', 'data-fin-tour': String(p.tour) },
      h('h2', {}, `Tour ${p.tour} terminé`),
      h('div', { class: 'fin-tour', 'data-reussies': '' },
        h('div', { class: 'compte-tour reussies' }, h('strong', {}, String(p.reussies)), ` ${p.reussies > 1 ? 'réussies' : 'réussie'}`), cache(', '),
        h('div', { class: 'compte-tour a-refaire' }, h('strong', {}, String(p.aRevoir)), ' à refaire')),
      erreur ? h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-seance': '' }, erreur) : null,
      base.lectureSeule ? h('p', { class: 'message alerte-texte', 'data-lecture-seule': '' }, base.lectureSeule) : null,
      h('div', { class: 'actions' },
        bouton(refaire, () => { if (!trop()) void agir((ms) => { vue = s.id; return revision.refaire(s.id, p.tour, ms); }, () => { retournee = montree = null; message = null; }); }, 'principal grand', { 'data-tour-suivant': '', disabled: base.lectureSeule !== null }),
        versQcm(s), boutonTerminer(s))));
  }

  // ---- bilan, ou séance à commencer ------------------------------------------------------------------------------------------------
  function vueFin(s: Seance): void {
    ecran.append(entete(s, annulation(s)));
    if (message) ecran.append(avis());
    const nouvelle = cible() ? revision.contenu(cible()!).length : 0;
    const gardees = s.g === 'eclair' ? s.file.length : 0;
    const tours = nbTours(s);
    // Lancée du Planning : la matière suivante qui a des cartes à revoir, sans repasser par lui.
    const suivante = planning && s.g === 'matiere' ? cartesParMatiere(tableau.liste().aRevoir.filter((m) => m !== s.m))[0] : undefined;
    ecran.append(h('div', { class: 'seance-fin', 'data-fin-seance': String(s.faits) },
      h('h2', {}, 'Séance terminée'),
      h('p', { class: 'fin-resume' }, `${pluriel(s.faits, 'carte')} en ${dureeLisible(s.ms)}.`),
      s.ms >= (chronoMs(s) ?? Infinity) ? h('p', { class: 'detail', [s.g === 'eclair' ? 'data-fin-eclair' : 'data-fin-chrono']: '' }, `Les ${chronoMs(s)! / 60_000} minutes sont passées.${s.g === 'anatomie' ? ' Les cartes pas vues restent à revoir.' : ''}`) : null,
      tours > 1 ? h('p', { class: 'detail' }, 'Tes notes du premier tour :') : null,
      h('div', { class: 'niveaux bilan' }, ...MAITRISES.map((n) => h('div', { class: `niveau niveau-${n}`, 'data-bilan-niveau': String(n) }, h('span', { class: 'niveau-nom' }, COURTS_MAITRISE[n]), h('span', { class: 'niveau-compte' }, String(s.niv[n - 1]))))),
      tours ? h('p', { class: 'detail', 'data-tours': '' }, `${reussies(s.niv[2] + s.niv[3])} du premier coup · ${pluriel(tours, 'tour')}`) : null,
      gardees ? h('p', { class: 'detail', 'data-gardees': String(gardees) }, `${pluriel(gardees, 'carte')} pas vue${gardees > 1 ? 's' : ''} : en tête du prochain J éclair de cette matière.`) : null,
      erreur ? h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-seance': '' }, erreur) : null,
      h('div', { class: 'actions' }, lienFin('bouton principal'),
        suivante ? bouton(`Ensuite : ${matiere(suivante.m)!.court}, ${suivante.compte}`, () => lancerSeance({ g: 'matiere', m: suivante.m, planning: true }), '', { 'data-matiere-suivante': suivante.m, ...verrou() }) : null,
        nouvelle && s.g !== 'eclair' && s.g !== 'anatomie' ? bouton(`Nouvelle séance (${pluriel(nouvelle, 'carte')})`, () => agir(() => { vue = null; return lancerSeance(route); }, () => { retournee = montree = null; message = null; }), '', { 'data-nouvelle-seance': '' }) : null)));
  }
  // ---- faire un J (étape 12) --------------------------------------------------------------------------------------------------------
  const texteErreur = (): HTMLElement | null => (erreur ? h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-seance': '' }, erreur) : null);
  const texteLecture = (): HTMLElement | null => (base.lectureSeule ? h('p', { class: 'message alerte-texte', 'data-lecture-seule': '' }, base.lectureSeule) : null);
  const verrou = (): { disabled: boolean } => ({ disabled: base.lectureSeule !== null });
  const texteQuestions = (s: Seance): string => {
    const { jeu, commencees } = attendQcm(s) ? qcmDuJ.etat(s) : { jeu: s.qs ?? [], commencees: 0 }, n = jeu.length - commencees;
    return !commencees ? 'Aucune question faite\u00a0: le J est noté sans questions, elles reviendront au J suivant.' : n > 0 ? `${pluriel(n, 'question')} sans réponse\u00a0: ${n > 1 ? 'elles ne comptent pas et reviendront' : 'elle ne compte pas et reviendra'} au J suivant.` : 'Toutes les questions ont une réponse.';
  };
  // Les cartes sont finies, il reste les questions. Le J n'est pas encore fait : c'est « Terminer » les QCM qui le finit.
  function vueJQcm(s: Seance): void {
    const { jeu, qcm } = qcmDuJ.etat(s), l = tableau.ligne(s.l!), fini = !!qcm && qcm.fin !== null;
    const ouvrir = bouton(qcm ? 'Reprendre' : 'Commencer', () => {
      if (!trop()) void agir(async () => { const x = await qcmDuJ.commencer(s.id, `${nomJ(s.j!)} · ${titreLigne(l)}`); if (!x) throw new Error('ces questions ne sont plus dans le site.'); location.hash = ancreSeanceQcm(x.id); }, () => undefined);
    }, 'principal grand', { 'data-qcm-j': qcm ? 'reprendre' : 'commencer', ...verrou() });
    ecran.append(entete(s, annulation(s)));
    if (message) ecran.append(avis());
    ecran.append(h('div', { class: 'seance-fin', 'data-j-qcm': '' }, jeu.length ? tachesOuvertes(s, fini ? null : ouvrir) : h('p', { class: 'fin-resume' }, qcm?.pv?.length ? 'Plus de question pour ce J\u00a0: tu as mis les autres en «\u00a0Pas encore vu\u00a0».' : 'Les questions de ce J ne sont plus dans le site.'), texteErreur(), texteLecture(),
      h('div', { class: 'actions' }, plusTard(), bouton('Terminer', () => { if (trop()) return; aConfirmer = true; changeeA = performance.now(); avant = ''; maj(); }, fini || !jeu.length ? 'principal' : '', { 'data-terminer': '', ...verrou() }))));
  }
  function vueConfirmer(s: Seance, n: number): void {
    const fermer = (): void => { aConfirmer = false; };
    ecran.append(entete(s), h('div', { class: 'seance-fin', role: 'alertdialog', 'data-confirmer-j': '' }, h('h2', {}, `Compter ${ceJ()} comme fait\u00a0?`),
      n ? h('p', { class: 'detail' }, `${pluriel(n, 'carte')} pas encore réussie${n > 1 ? 's' : ''} : ${n > 1 ? 'elles reviendront' : 'elle reviendra'} dans les jours qui suivent.`) : null,
      s.qs?.length ? h('p', { class: 'detail', 'data-sans-case': '' }, texteQuestions(s)) : null, texteErreur(),
      h('div', { class: 'actions' }, bouton('Oui', () => { if (!trop()) void agir((ms) => (attendQcm(s) ? qcmDuJ.terminer(s.id) : revision.terminerJ(s.id, ms)), fermer); }, 'principal grand', { 'data-confirmer-oui': '', ...verrou() }),
        bouton('Non', () => { fermer(); avant = ''; maj(); }, '', { 'data-confirmer-non': '' }))));
  }
  // Les pages à relire : celles des cartes ratées pour un renfort, sinon celles du cours.
  function pagesARelire(l: Ligne): { texte: string; lieu: { fichier: string; page: number } }[] {
    if (route.g === 'j' && lireIdJ(route.j)?.renfort) {
      const lieux = tableau.cartesDe(l).filter((c) => (niveauDe(revision.historique(c.id)) ?? 4) <= 2).flatMap((c) => lieuDeLaSource(c.source, trouverChapitre(lesDeuxVersions(), c.matiere, c.chapitre), etatCours().fichiersSuivis, generationDe(c.matiere, c.chapitre) ?? undefined) ?? []);
      const ordre = tableau.pages(l).pages.map((p) => p.fichier);
      const uniques = [...new Map(lieux.map((x) => [`${x.fichier} ${x.page}`, x])).values()].sort((a, b) => ordre.indexOf(a.fichier) - ordre.indexOf(b.fichier) || a.page - b.page);
      if (uniques.length) return uniques.map((lieu) => ({ texte: `p. ${lieu.page}`, lieu }));
    }
    return tableau.pages(l).pages.map((p) => ({ texte: textePages([p]), lieu: { fichier: p.fichier, page: p.de } }));
  }
  function vueRelecture(s: Seance, l: Ligne): void {
    const pages = pagesARelire(l);
    const c = tableau.chapitreDe(l);
    const ancre = (x: typeof pages[number]): string => ancreCours({ vue: 'lecteur', matiere: l.m, chapitre: c?.numero ?? null, ...x.lieu });
    const lien = (x: typeof pages[number], texte: string): HTMLElement => { const a = h('a', { class: 'bouton', href: ancre(x), 'data-ouvrir-fiche': '' }, texte); a.addEventListener('click', () => partirVers(ancre(x))); return a; };
    const depuisA = s.rl!.d;
    const cartes = s.tous?.length ?? 0;
    ecran.append(entete(s, h('a', { class: 'bouton', href: quitter, 'data-plus-tard-j': '' }, 'Continuer plus tard')));
    ecran.append(h('div', { class: 'seance-fin', 'data-relecture': depuisA === null ? 'a-faire' : 'en-cours' }, h('h2', {}, cartes ? 'D\'abord, relis ta fiche' : 'Relis ton cours'),
      h('p', { 'data-pages-relire': '' }, pages.length ? `${pages.map((x) => x.texte).join(', ')}.` : 'Ce cours n\'a pas encore de fiche dans le site : relis-le sur papier ou dans une autre app.'),
      h('p', { class: 'detail' }, `${cartes ? `Ensuite : ${pluriel(cartes, 'carte')}${s.qs?.length ? `, puis ${pluriel(s.qs.length, 'question')}` : ''}.` : s.qs?.length ? `Ensuite : ${pluriel(s.qs.length, 'question')}.` : 'Pas encore de flashcards pour ce cours : la relecture suffit pour faire ce J.'} ${depuisA === null ? 'Le temps compte de « Relire la fiche » à « Fait », même si tu quittes l\'app.' : `Commencée à ${new Date(depuisA).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`}`),
      texteErreur(), texteLecture(),
      h('div', { class: 'actions' }, ...(depuisA === null
        ? [bouton('Relire la fiche', () => { if (!trop()) void agir((ms) => revision.relire(s.id, ms), () => { const x = pages[0]; if (x) { partirVers(ancre(x)); location.hash = ancre(x); } }); }, 'principal grand', { 'data-relire': '', ...verrou() }),
          bouton('Déjà relu', () => { if (!trop()) void agir(() => revision.relu(s.id), () => undefined); }, '', { 'data-deja-relu': '', ...verrou() })]
        : [bouton('Fait', () => { if (!trop()) void agir(() => revision.relu(s.id), () => undefined); }, 'principal grand', { 'data-relu': '', ...verrou() }), ...(pages.length > 1 ? pages.map((x) => lien(x, x.texte)) : pages.map((x) => lien(x, 'Ouvrir la fiche')))]))));
  }
  // Plus aucune carte sans que la dernière ait été répondue (refaites, supprimées) : c'est à moi de dire si le J compte.
  function vueJVide(s: Seance): void {
    ecran.append(entete(s, annulation(s)));
    if (message) ecran.append(avis());
    ecran.append(h('div', { class: 'seance-fin', 'data-j-vide': '' }, h('h2', {}, 'Plus de carte à voir'), h('p', {}, `Les cartes qui restaient ont été refaites ou supprimées. ${pluriel(s.faits, 'carte')} vue${s.faits > 1 ? 's' : ''}.`), texteErreur(), texteLecture(),
      h('div', { class: 'actions' }, versQcm(s), bouton(`Compter ${ceJ()} comme fait`, () => { if (!trop()) void agir((ms) => revision.terminerJ(s.id, ms), () => { message = null; }); }, 'principal', { 'data-compter-j': '', ...verrou() }),
        bouton('Recommencer avec les cartes actuelles', () => { if (!trop()) void agir(() => revision.commencer(cible()!), () => { message = null; }); }, '', { 'data-recommencer-j': '', ...verrou() }))));
  }
  const jourFait = (): JourJ | null => (route.g === 'j' && tableau.joursDe(lireIdJ(route.j)?.ligne ?? '').find((j) => j.id === route.j && j.etat === 'fait')) || null;
  // Mes QCM de ce J : la note sur 20, et la correction à revoir.
  function noteQcm(j: JourJ): HTMLElement | null {
    const q = j.q ? reponses.finies().filter((x) => x.j === j.id && x.qs.length).sort((a, b) => b.fin! - a.fin!)[0] : undefined;
    if (!q) return null;
    const note = note20(q.qs.flatMap((id) => { const r = reponses.reponse(q.id, id); return r ? [pointsDe(annales.question(id), r)] : []; }));
    return h('p', { 'data-j-note': '' }, `QCM\u00a0: ${note === null ? '' : `${texteNote(note)}, `}${pluriel(q.qs.length, 'question')} `, h('a', { class: 'bouton petit', href: ancreSeanceQcm(q.id) }, 'Revoir la correction'));
  }
  // Le J est déjà enregistré : ici, seulement mon ressenti et le temps, chacun écrit dès l'appui.
  function vueJFait(j: JourJ, l: Ligne): void {
    const renfort = j.id === idRenfort(l.id, j.r);
    const v = tableau.vue(l);
    const min = j.ms === undefined ? null : Math.round(j.ms / 60_000);
    const der = revision.annulable();
    const annulable = annulation(der && revision.seance(der.seance)?.j === j.id ? { id: der.seance } : null);
    const suivante = tableau.liste().aujourdhui[0];
    const manque = !renfort && (j.s ?? null) === null;
    const temps = (sens: 1 | -1, texte: string, nom: string): HTMLElement => bouton(texte, () => agir(() => tableau.corrigerTemps(j.id, corrigerMinutes(min!, sens)), () => { changeeA = -Infinity; }), 'pas', { 'aria-label': nom, disabled: base.lectureSeule !== null || (sens < 0 && min! <= TEMPS_MIN) });
    ecran.append(entete(cible(), annulable), h('div', { class: 'seance-fin', 'data-j-fait': j.id }, h('h2', {}, `${nomJ(j.id)} fait`),
      j.f ? h('p', { 'data-j-cartes': '' }, `${j.f[0]} ${j.f[0] > 1 ? 'cartes maîtrisées' : 'carte maîtrisée'} sur ${j.f[1]}${j.t ? ` · ${pluriel(j.t, 'tour')}` : ''}`) : null,
      noteQcm(j),
      min !== null ? h('div', { class: 'champ-ligne', 'data-temps-reel': String(min) }, h('span', { class: 'champ-nom' }, 'Temps réel'), h('span', { class: 'champ-valeur' }, temps(-1, '−', 'Moins de temps'), h('strong', {}, min < 1 ? 'moins d\'une minute' : texteDuree(min)), temps(1, '+', 'Plus de temps'), j.prev ? h('span', { class: 'detail' }, `durée de départ : ${texteDuree(j.prev)}`) : null)) : null,
      j.sr ? h('p', { class: 'detail', 'data-sans-relecture': '' }, 'Relecture non comptée : ce temps ne servira pas à prévoir tes prochains J, sauf si tu le corriges avec « + ».') : null,
      !renfort && dernierFait(tableau.joursDe(l.id))?.id === j.id ? h('div', { 'data-ressenti-j': String(j.s ?? '') }, h('p', {}, 'Comment tu maîtrises ce cours ?'), h('div', { class: 'niveaux', role: 'group', 'aria-label': 'Ressenti' }, ...RESSENTIS.map((x, i) => {
        const b = h('button', { class: `niveau niveau-${i + 1}${j.s === x.valeur ? ' choisi' : ''}`, type: 'button', 'aria-pressed': String(j.s === x.valeur), 'data-ressenti-valeur': String(x.valeur), ...verrou() }, h('span', { class: 'niveau-nom' }, x.nom));
        b.addEventListener('click', () => { if (!trop()) void agir(() => tableau.corrigerRessenti(l.id, j.r, x.valeur), () => undefined); });
        return b;
      }))) : null,
      manque ? null : h('p', { 'data-score-j': String(v.etat.score ?? '') }, v.etat.score === null ? 'Pas encore de score.' : h('strong', {}, `Score : ${v.etat.score} sur 100`), ` · ${texteFraicheur(v.fraicheur)}`),
      !manque && v.etat.renfort ? h('p', { class: 'detail', 'data-renfort-prevu': '' }, `Renfort de ${texteDuree(v.etat.renfort.duree)} prévu le ${dateLisible(v.etat.renfort.date)}.`) : null,
      texteErreur(), texteLecture(),
      h('div', { class: 'actions' }, lienFin(manque ? 'bouton' : 'bouton principal'),
        !manque && suivante ? bouton(`Ensuite : ${nomEntree(suivante)}, ${titreLigne(suivante.ligne)}`, () => lancerSeance({ g: 'j', j: suivante.renfort ? idRenfort(suivante.ligne.id, suivante.r) : idJ(suivante.ligne.id, suivante.r) }), '', { 'data-j-suivant': '', ...verrou() }) : null)));
  }
  const fin = (...x: (Node | null)[]): HTMLElement => h('div', { class: 'seance-fin' }, ...x);
  function vueJDepart(l: Ligne | undefined): void {
    const possible = route.g === 'j' && l && tableau.lien.depart(route.j) !== null;
    const e = texteErreur();
    ecran.append(entete(cible()), fin(h('p', { class: 'fin-resume', 'data-j-absent': l ? 'pas-a-faire' : 'supprime' }, !l ? 'Ce cours n\'est plus dans le tableau. Pour reprendre ce J, restaure le cours dans Réglages > Sauvegardes et données.'
      : possible ? `${nomJ(route.j)} à faire aujourd'hui.` : 'Ce J n\'est pas à faire aujourd\'hui : regarde ton Planning. Tes réponses aux cartes, elles, sont gardées.'),
      h('div', { class: 'actions' }, possible ? bouton('Commencer', () => lancerSeance(route), 'principal grand', { 'data-commencer-j': '', ...verrou() }) : null, lienFin(possible ? 'bouton' : 'bouton principal')), e));
  }
  function vueSommeil(): void {
    ecran.append(entete(cible()), fin(h('p', { class: 'fin-resume', 'data-en-sommeil': '' }, 'Cette séance est en sommeil : ta fiche principale est celle d\'une autre année. Rien n\'est effacé, elle reprendra à la même carte si tu reviens à cette fiche (Réglages > Mes cours et le Drive).'),
      h('div', { class: 'actions' }, lienFin('bouton principal'))));
  }
  function vueDepart(): void {
    const c = cible();
    ecran.append(entete(c));
    if (message) ecran.append(avis());
    const n = c ? revision.contenu(c).length : 0;
    if (!n) ecran.append(fin(h('p', { class: 'fin-resume', 'data-rien': '' }, route.g === 'chapitre' ? 'Aucune carte à réviser ici, au niveau de détail choisi.' : 'Rien à réviser pour l\'instant.'), h('div', { class: 'actions' }, lienFin('bouton principal'))));
    else ecran.append(fin(h('p', { class: 'fin-resume' }, `${pluriel(n, 'carte')} à réviser.`), h('div', { class: 'actions' }, bouton('Commencer la séance', () => lancerSeance(route), 'principal grand', { 'data-commencer': '' }))));
    if (erreur) ecran.append(h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-seance': '' }, erreur));
  }

  // ---- dessin ----------------------------------------------------------------------------------------------------------------------
  // Séance ouverte : une carte à montrer, ou la fin d'un tour. Ni l'une ni l'autre : plus aucune carte.
  function courant(s: Seance | null): { x: EnCours; carte: Carte | null } | null {
    const x = s && s.fin === null && !aRelire(s) ? revision.voir(s.id) : null;
    const carte = x?.reste[0] ? etatFlashcards().cartes.find((c) => c.id === x.reste[0]) ?? null : null;
    return x && (carte || (!x.reste.length && x.revoir.length)) ? { x, carte } : null;
  }
  function cle(): string {
    if (!etatFlashcards().charge) return 'chargement';
    if (dormante()) return 'sommeil';
    const s = trouver();
    const c = courant(s);
    if (route.g === 'j') { const l = tableau.ligne(lireIdJ(route.j)?.ligne ?? ''); const f = jourFait(); return JSON.stringify([s, s && attendQcm(s) && [qcmDuJ.etat(s).jeu.length, qcmDuJ.etat(s).commencees, qcmDuJ.etat(s).qcm?.fin], c?.x.reste, c?.x.revoir, c?.x.jour, c?.carte && [c.carte, revision.historique(c.carte.id)], revision.annulable()?.carte, revision.regles(), retournee, enEdition, message, erreur, aConfirmer, base.lectureSeule, l, f, l && (s ? tableau.pages(l).pages : [tableau.vue(l).etat, tableau.liste().aujourdhui[0], tableau.aujourdhui()])]); }
    return JSON.stringify([s, c?.x.reste, c?.x.revoir, c?.x.jour, c?.carte && [c.carte, revision.historique(c.carte.id), titreChapitre(c.carte.matiere, c.carte.chapitre)], revision.annulable()?.carte, revision.regles(), retournee, enEdition, message, erreur, s ? 0 : cible(), base.lectureSeule]);
  }
  function dessinerJ(s: Seance | null, c: ReturnType<typeof courant>): void {
    const l = tableau.ligne(route.g === 'j' ? lireIdJ(route.j)?.ligne ?? '' : '');
    const f = jourFait();
    if (!s) aConfirmer = false;
    if (s && l && aRelire(s)) vueRelecture(s, l);
    else if (s && aConfirmer) vueConfirmer(s, c ? c.x.reste.length + c.x.revoir.length : 0);
    else if (s && attendQcm(s)) vueJQcm(s);
    else if (c) { if (c.carte) vueCarte(c.x, c.carte); else vueFinTour(c.x); }
    else if (s) vueJVide(s);
    else if (f && l) vueJFait(f, l);
    else vueJDepart(l);
  }
  function maj(): void {
    if (gele || !vivant) return;
    const sommeil = etatFlashcards().charge && dormante();
    const s = etatFlashcards().charge && !sommeil ? trouver() : null;
    const c = courant(s);
    const carte = c?.carte ?? null;
    // Plus aucune carte dans la séance (la dernière vient d'être supprimée, ou refaite) : elle se termine. Tant que « Remettre la carte » est
    // proposé, elle attend : le bilan s'affiche, et elle se termine en quittant l'écran.
    if (s && s.g !== 'j' && s.fin === null && !c && !message?.restaurer && fermee !== s.id && !base.lectureSeule) { fermee = vue = s.id; void agir((ms) => revision.terminer(s.id, ms).then(() => undefined), () => undefined); return; }
    if (premier && carte && brouillons()[carte.id]) enEdition = retournee = montree = carte.id; // réouverture sur une carte en cours de modification
    if (etatFlashcards().charge) premier = false;
    if (c && (carte?.id ?? null) !== montree) { // une autre carte que celle à l'écran, ou la fin d'un tour : jamais déjà retournée, et un appui déjà parti ne la note pas
      montree = carte?.id ?? null;
      retournee = enEdition = null;
      changeeA = performance.now();
    }
    const k = cle();
    if (k === avant) return;
    avant = k;
    ecran.replaceChildren();
    ecran.classList.toggle('avec-carte', !!carte);
    const ouverte = !!c || (s?.g === 'j' && s.fin === null);
    if (ouverte) { vue = s!.id; debloquer ??= bloquerMiseAJour('séance'); } else { debloquer?.(); debloquer = null; }
    sauvegarde.seance(ouverte); // fin de séance : l'envoi part tout de suite
    if (!etatFlashcards().charge) ecran.append(h('p', { class: 'vide' }, 'Chargement…'));
    else if (sommeil) vueSommeil();
    else if (route.g === 'j') dessinerJ(s, c);
    else if (c) { if (carte) vueCarte(c.x, carte); else vueFinTour(c.x); }
    else if (s) vueFin(s);
    else vueDepart();
    // Relire, confirmer, plus de carte, modifier : l'en-tête reste, ses boutons servent.
    if (ouverte) plein.ouvrir(s!.id, { total: !!ecran.querySelector('[data-ligne-progression]') && !(carte && enEdition === carte.id), alertes: [base.lectureSeule ? 'lecture' : '', erreur ? `erreur ${erreurs}` : '', message ? `message ${message.restaurer ?? message.texte}` : ''].filter(Boolean) }); else plein.fermer();
  }
  changeeA = performance.now();
  maj();
  const prudent = redessinPrudent(ecran, maj);
  const arrets = [surChangementFlashcards(prudent.redessiner), surChangementQcm(prudent.redessiner), surChangementCours(prudent.redessiner), prudent.nettoyer];
  return {
    element: ecran,
    nettoyer: () => {
      vivant = false;
      arrets.forEach((f) => f());
      plein.nettoyer();
      document.removeEventListener('visibilitychange', surVisibilite);
      document.removeEventListener('pass-pause', surVisibilite);
      debloquer?.();
      const s = vue ? revision.seance(vue) : undefined;
      if (s && s.fin === null && !quitteVersCours && !revision.enSommeil(s) && (s.g === 'j' ? !entamee(s) : !s.faits || !courant(s))) void revision.terminer(s.id).catch((e) => consigner('séance de flashcards', e)); // ouverte sans répondre : aucune trace ; plus aucune carte : terminée
      sauvegarde.seance(false);
    },
  };
}
