// Séance de flashcards (étape 10) : la carte qui se retourne, les 4 niveaux avec le prochain retour, annuler, modifier, supprimer, le bilan.
// Aucune donnée ici : tout passe par `revision` (services/revision.ts), qui a déjà écrit la réponse quand l'écran avance.
import { lieuDeLaSource, NOMS_PAQUETS, type Carte } from '../domain/flashcards';
import { ficheDe, nomDuChapitre, trouverChapitre } from '../domain/chapitres';
import { matiere, type IdMatiere } from '../domain/matieres';
import { COURTS_MAITRISE, joursAvantRetour, MAITRISES, NOMS_MAITRISE, texteRetour, type Maitrise } from '../domain/revision';
import { ancreCours, ancreSeance, type RouteSeance } from '../domain/routes';
import { ECLAIR_MS, nbTours, type Cible, type Place, type Seance } from '../domain/seance';
import { ErreurBase } from '../services/base';
import { brouillons } from '../services/brouillons';
import { dort, etatCours, lesDeuxVersions, surChangementCours } from '../services/cours';
import { base, sauvegarde } from '../services/donnees';
import { type EnCours } from '../services/revision';
import { etatFlashcards, generationDe, restaurerCarte, revision, supprimerCarte, surChangementFlashcards, validerCarte } from '../services/flashcards';
import { consigner } from '../services/journal';
import { bloquerMiseAJour } from '../services/miseAJour';
import { bouton } from './bouton';
import { h } from './dom';
import { editeurCarte } from './editeurCarte';
import { icone } from './icones';
import { redessinPrudent } from './redessin';
import { texteCarte } from './texteCarte';

const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const DOUBLE_APPUI_MS = 350; // juste après un changement à l'écran, un second appui viserait ce que je n'ai pas encore vu

// ---- accès ----------------------------------------------------------------------------------------------------------------------
// J éclair : la matière du jour est choisie par le site.
export function cibleDe(r: RouteSeance): Cible | null {
  if (r.g === 'chapitre') return { g: 'chapitre', m: r.m, c: r.c, p: r.p };
  if (r.g === 'matiere') return { g: 'matiere', m: r.m, c: null, p: null };
  const e = revision.eclair();
  return 'm' in e ? { g: 'eclair', m: e.m, c: null, p: null } : null;
}
let lancement = false; // double appui : le second est ignoré pendant que le premier écrit la séance
export async function lancerSeance(r: RouteSeance): Promise<void> {
  if (lancement) return;
  lancement = true;
  try {
    const cible = cibleDe(r);
    if (base.lectureSeule) throw new Error(base.lectureSeule);
    if (!cible || (!revision.enCours(cible) && !(await revision.commencer(cible)))) throw new Error('Rien à réviser ici pour l\'instant.');
    location.hash = ancreSeance(r);
  } finally {
    lancement = false;
  }
}
export const texteReprendre = (quoi: string, p: Place): string => `Reprendre${quoi ? ` ${quoi}` : ''} (${p.faits === p.total ? `${pluriel(p.aRevoir, 'carte')} à refaire` : `${p.tour > 1 ? `tour ${p.tour}, ` : ''}${p.numero} sur ${p.total}`})`;
const reussies = (n: number): string => (n ? pluriel(n, 'réussie') : 'Aucune réussie');
// « Voir dans le cours » pendant une séance : le lecteur propose d'y revenir.
let venuDe: { fichier: string; ancre: string } | null = null;
export const retourSeance = (fichier: string): string | null => (venuDe?.fichier === fichier ? venuDe.ancre : null);

const dureeLisible = (ms: number): string => (ms < 60_000 ? 'moins d\'une minute' : `${Math.round(ms / 60_000)} min`);

export function ecranSeance(route: RouteSeance): { element: HTMLElement; nettoyer: () => void } {
  const ecran = h('section', { class: 'ecran ecran-seance', 'data-ecran': 'seance' });
  let vue: string | null = null; // la séance montrée ici : une fois terminée, son bilan reste à l'écran
  // Liés à une carte précise : si elle s'en va d'elle-même (« Refaire » terminé, sauvegarde reçue), la suivante se montre côté question.
  let retournee: string | null = null;
  let enEdition: string | null = null;
  let montree: string | null = null;
  let changeeA = 0;
  let gele = false; // une action est en cours : l'écran attend sa fin, pour ne jamais montrer la réponse de la carte suivante
  let message: { texte: string; restaurer: string | null } | null = null;
  let erreur = '';
  let avant = '';
  let quitteVersCours = false;
  let vivant = true;
  let premier = true;
  let fermee: string | null = null;
  let debloquer: (() => void) | null = null;
  venuDe = null;

  // Temps actif : en pause quand l'app est en arrière-plan. Écrit avec chaque réponse.
  let cumul = 0;
  let depuis: number | null = document.visibilityState === 'visible' ? Date.now() : null;
  const surVisibilite = (): void => {
    if (depuis !== null) cumul += Math.max(0, Date.now() - depuis);
    depuis = document.visibilityState === 'visible' ? Date.now() : null;
  };
  const prendreTemps = (): number => {
    const ms = cumul + (depuis === null ? 0 : Math.max(0, Date.now() - depuis));
    cumul = 0;
    if (depuis !== null) depuis = Date.now();
    return ms;
  };
  document.addEventListener('visibilitychange', surVisibilite);

  const cible = (): Cible | null => cibleDe(route);
  const trouver = (): Seance | null => {
    if (vue) { const s = revision.seance(vue); if (s) return s; vue = null; }
    const c = cible();
    const x = c && revision.enCours(c);
    if (x) return x.seance;
    // Réouverture de l'app sur une séance finie : son bilan, avec l'annulation de la dernière réponse.
    const d = revision.derniere && revision.seance(revision.derniere.seance);
    return d && d.fin !== null && (route.g === 'eclair' ? d.g === 'eclair' && d.jour >= revision.aujourdhui() : !!c && revision.memeSeance(d, c)) ? d : null;
  };
  const trop = (): boolean => performance.now() - changeeA < DOUBLE_APPUI_MS;
  // Une action écrit d'abord, puis l'écran change. En cas d'échec, rien n'avance et l'écran dit pourquoi.
  async function agir(f: (ms: number) => Promise<unknown>, apres: () => void): Promise<void> {
    if (gele) return;
    gele = true;
    const ms = prendreTemps();
    erreur = '';
    try {
      if (await f(ms) !== null) { apres(); changeeA = performance.now(); } else cumul += ms;
    } catch (e) {
      cumul += ms;
      consigner('séance de flashcards', e);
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
  // Quitter ou terminer ramène là d'où la séance a été lancée : la page du chapitre ou l'onglet Flashcards.
  const versChapitre = route.g === 'chapitre' && !route.onglet ? `#/cours/${route.m}/${route.c}` : null;
  const lienRetour = (): HTMLElement => h('a', { class: 'retour', href: versChapitre ?? '#/flashcards', 'data-quitter': '' }, icone('ChevronLeft', 18), versChapitre ? 'Page du chapitre' : 'Flashcards');
  const lienFin = (classe: string): HTMLElement => h('a', { class: classe, href: versChapitre ?? '#/flashcards', 'data-fini': '' }, versChapitre ? 'Page du chapitre' : 'Retour aux flashcards');
  const sousTitre = (s: Cible): string => `Flashcards · ${matiere(s.m)!.court}${s.g === 'matiere' ? ' · cartes à revoir aujourd\'hui' : s.g === 'eclair' ? ' · 20 minutes au plus' : ''}`;
  const titre = (s: Cible): string => (s.g === 'eclair' ? 'J éclair' : s.g === 'matiere' ? 'Paquet par matière' : `${numeroFiche(s.m, s.c!)}. ${titreChapitre(s.m, s.c!)}${s.p !== null ? `, partie ${s.p}` : ''}`);
  const entete = (s: Cible | null, ...droite: (Node | null)[]): HTMLElement => h('header', { class: 'entete entete-seance' },
    h('div', { class: 'entete-titre' }, lienRetour(), s ? h('p', { class: 'detail' }, sousTitre(s)) : null, h('h1', {}, s ? titre(s) : 'J éclair')),
    h('div', { class: 'seance-droite' }, ...droite));
  const annulation = (s: Seance): HTMLElement | null => (revision.annulable()?.seance === s.id
    ? bouton('Annuler la dernière réponse', () => { const id = revision.annulable()?.carte ?? null; if (!trop()) void agir((ms) => revision.annuler(ms), () => { retournee = montree = id; message = null; }); }, 'petit', { 'data-annuler-reponse': '' }) : null);

  const boutonTerminer = (s: Seance): HTMLElement => bouton('Terminer', () => { if (!trop()) void agir(async (ms) => { vue = s.id; await revision.terminer(s.id, ms); }, () => { message = null; }); }, 'petit', { 'data-terminer': '', disabled: base.lectureSeule !== null });
  const minutes = (s: Seance): string => (s.g === 'eclair' ? `encore ${Math.max(1, Math.ceil((ECLAIR_MS - s.ms) / 60_000))} min` : '');
  const ligneInfos = (...l: string[]): HTMLElement => h('p', { class: 'detail seance-infos', 'data-seance-infos': '' }, l.filter(Boolean).join(' · '));

  function face(c: Carte, dos: boolean): HTMLElement {
    const partie = etatCours().fichiersSuivis.find((x) => x.id === c.source.fichier);
    const total = partie?.identification?.partie.total;
    const lieu = dos ? lieuDeLaSource(c.source, trouverChapitre(lesDeuxVersions(), c.matiere, c.chapitre), etatCours().fichiersSuivis, generationDe(c.matiere, c.chapitre) ?? undefined) : null;
    const lien = lieu ? h('a', { class: 'lien', href: ancreCours({ vue: 'lecteur', matiere: c.matiere, chapitre: c.chapitre, ...lieu }), 'data-voir-cours': '' }, `Voir dans le cours, p. ${lieu.page}`) : null;
    lien?.addEventListener('click', () => { quitteVersCours = true; venuDe = { fichier: lieu!.fichier, ancre: ancreSeance(route) }; });
    const paquet = c.paquet !== 'cours' ? ` · ${NOMS_PAQUETS[c.paquet]}` : '';
    return h('div', { class: `face ${dos ? 'dos' : 'devant'}` },
      h('div', { class: 'face-haut' },
        h('span', { class: 'detail' }, `${titreChapitre(c.matiere, c.chapitre)}${total && total > 1 ? ` · partie ${c.partie}/${total}` : ''}${paquet}`),
        h('span', { class: 'face-marques' },
          c.signe ? h('span', { class: 'mention alerte-texte', 'data-signe': c.signe }, `${c.signe === 'douteuse' ? 'Douteuse' : 'À vérifier'}${c.raison && dos ? ` : ${c.raison}` : ''}`) : null, // la raison peut contenir la réponse : au verso seulement
          c.etoiles ? h('span', { class: 'etoiles', 'aria-label': `Tombée ${c.etoiles} fois au concours` }, '✪'.repeat(c.etoiles)) : null)),
      h('div', { class: 'face-centre' }, texteCarte(c.recto, 'seance-recto'),
        ...(dos ? [h('hr'), texteCarte(c.verso, 'seance-verso'), h('p', { class: 'detail' }, lien ?? 'Page à vérifier dans le cours')] : [])),
      dos ? h('div', { class: 'face-bas' },
        c.signe ? bouton('Carte correcte', () => { if (!trop()) void agir(horsSeance(() => validerCarte(c)), () => undefined); }, 'petit', { 'data-carte-correcte': '' }) : null, // je tranche : la mention s'en va, la carte reste à noter
        bouton('Modifier', () => { if (trop()) return; enEdition = c.id; avant = ''; maj(); ecran.querySelector<HTMLElement>('[data-champ-recto]')?.focus(); }, 'petit', { 'data-modifier': '' }),
        bouton('Supprimer', () => { if (!trop()) void agir(horsSeance(() => supprimerCarte(c.id)), () => { message = { texte: 'Carte supprimée. Elle reste récupérable 30 jours dans Réglages > Sauvegardes et données.', restaurer: `flashcards:${c.id}` }; }); }, 'petit', { 'data-supprimer': '' }))
        : null);
  }

  function vueCarte({ seance: s, jour, place: p }: EnCours, carte: Carte): void {
    ecran.append(entete(s, annulation(s), boutonTerminer(s),
      h('span', { class: 'seance-place', 'data-place': '', 'aria-label': `Tour ${p.tour}, carte ${p.numero} sur ${p.total}` }, `Tour ${p.tour} · ${p.numero} sur ${p.total}`)));
    ecran.append(ligneInfos(p.aRevoir ? `${pluriel(p.aRevoir, 'carte')} à revoir au tour suivant` : '', minutes(s)));
    if (message) ecran.append(avis());

    const corps = h('div', { class: 'seance-corps' });
    ecran.append(corps);
    if (enEdition === carte.id) {
      const fin = (): void => { enEdition = null; avant = ''; maj(); };
      corps.append(h('div', { class: 'flashcard', 'data-edition-seance': '' }, ...editeurCarte(carte, { fin, changee: () => { avant = ''; maj(); } }).noeuds));
      return;
    }
    const vueDos = retournee === carte.id;
    const interieur = h('div', { class: `carte-tournante${vueDos ? ' posee' : ''}` }, face(carte, vueDos));
    const zone = h('div', { class: 'carte-seance', 'data-carte-seance': carte.id, 'data-cote': vueDos ? 'verso' : 'recto' }, interieur);
    const bas = h('div', { class: 'seance-bas' });
    const histoire = revision.historique(carte.id);
    const niveaux = (): HTMLElement[] => {
      const regles = revision.regles();
      return MAITRISES.map((n: Maitrise) => {
        const quand = texteRetour(joursAvantRetour(histoire, jour, n, regles));
        const b = h('button', { class: `niveau niveau-${n}`, type: 'button', 'data-niveau': String(n), 'aria-label': `${NOMS_MAITRISE[n]}, revient ${quand === 'demain' ? quand : `dans ${quand.replace(' j', ' jours')}`}` },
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
      interieur.append(face(carte, true));
      zone.dataset.cote = 'verso';
      interieur.classList.add('tourne');
      // Une fois retournée, seule la réponse reste, à plat : texte net, liens et boutons sûrs sous le doigt.
      setTimeout(() => { if (interieur.isConnected) { interieur.querySelector('.devant')?.remove(); interieur.className = 'carte-tournante posee'; } }, 320);
      bas.replaceChildren(h('div', { class: 'niveaux', role: 'group', 'aria-label': 'Ton niveau de maîtrise' }, ...niveaux()));
      avant = cle();
    };
    zone.addEventListener('click', retourner);
    if (vueDos) bas.append(h('div', { class: 'niveaux', role: 'group', 'aria-label': 'Ton niveau de maîtrise' }, ...niveaux()));
    else bas.append(bouton('Voir la réponse', retourner, 'voir-reponse', { 'data-voir-reponse': '' }));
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
    ecran.append(entete(s, annulation(s)), ligneInfos(minutes(s)));
    if (message) ecran.append(avis());
    const refaire = p.aRevoir > 1 ? `Refaire les ${p.aRevoir} cartes` : 'Refaire la carte';
    ecran.append(h('div', { class: 'seance-fin', 'data-fin-tour': String(p.tour) },
      h('h2', {}, `Tour ${p.tour} terminé`),
      h('p', { 'data-reussies': '' }, `${reussies(p.reussies)}, ${p.aRevoir} à revoir`),
      erreur ? h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-seance': '' }, erreur) : null,
      base.lectureSeule ? h('p', { class: 'message alerte-texte', 'data-lecture-seule': '' }, base.lectureSeule) : null,
      h('div', { class: 'actions' },
        bouton(refaire, () => { if (!trop()) void agir((ms) => { vue = s.id; return revision.refaire(s.id, p.tour, ms); }, () => { retournee = montree = null; message = null; }); }, 'accent grand', { 'data-tour-suivant': '', disabled: base.lectureSeule !== null }),
        boutonTerminer(s))));
  }

  // ---- bilan, ou séance à commencer ------------------------------------------------------------------------------------------------
  function vueFin(s: Seance): void {
    ecran.append(entete(s, annulation(s)));
    if (message) ecran.append(avis());
    const nouvelle = cible() ? revision.contenu(cible()!).length : 0;
    const gardees = s.g === 'eclair' ? s.file.length : 0;
    const tours = nbTours(s);
    ecran.append(h('div', { class: 'seance-fin', 'data-fin-seance': String(s.faits) },
      h('h2', {}, 'Séance terminée'),
      h('p', {}, `${pluriel(s.faits, 'carte')} en ${dureeLisible(s.ms)}.`),
      s.g === 'eclair' && s.ms >= ECLAIR_MS ? h('p', { class: 'detail', 'data-fin-eclair': '' }, 'Les 20 minutes sont passées.') : null,
      tours > 1 ? h('p', { class: 'detail' }, 'Tes notes du premier tour :') : null,
      h('div', { class: 'niveaux bilan' }, ...MAITRISES.map((n) => h('div', { class: `niveau niveau-${n}`, 'data-bilan-niveau': String(n) }, h('span', { class: 'niveau-nom' }, COURTS_MAITRISE[n]), h('span', { class: 'niveau-compte' }, String(s.niv[n - 1]))))),
      tours ? h('p', { 'data-tours': '' }, `${reussies(s.niv[2] + s.niv[3])} du premier coup · ${pluriel(tours, 'tour')}`) : null,
      gardees ? h('p', { class: 'detail', 'data-gardees': String(gardees) }, `${pluriel(gardees, 'carte')} pas vue${gardees > 1 ? 's' : ''} : en tête du prochain J éclair de cette matière.`) : null,
      erreur ? h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-seance': '' }, erreur) : null,
      h('div', { class: 'actions' }, lienFin('bouton accent'),
        nouvelle && s.g !== 'eclair' ? bouton(`Nouvelle séance (${pluriel(nouvelle, 'carte')})`, () => agir(() => { vue = null; return lancerSeance(route); }, () => { retournee = montree = null; message = null; }), '', { 'data-nouvelle-seance': '' }) : null)));
  }
  function vueSommeil(): void {
    ecran.append(entete(cible()), h('p', { class: 'vide', 'data-en-sommeil': '' }, 'Cette séance est en sommeil : ta fiche principale est celle d\'une autre année. Rien n\'est effacé, elle reprendra à la même carte si tu reviens à cette fiche (Réglages > Mes cours et le Drive).'),
      h('div', { class: 'actions' }, lienFin('bouton')));
  }
  function vueDepart(): void {
    const c = cible();
    ecran.append(entete(c));
    if (message) ecran.append(avis());
    const n = c ? revision.contenu(c).length : 0;
    if (!n) ecran.append(h('p', { class: 'vide', 'data-rien': '' }, route.g === 'chapitre' ? 'Aucune carte à réviser ici, au niveau de détail choisi.' : 'Rien à réviser pour l\'instant.'), h('div', { class: 'actions' }, lienFin('bouton')));
    else ecran.append(h('p', { class: 'vide' }, `${pluriel(n, 'carte')} à réviser.`), h('div', { class: 'actions' }, bouton('Commencer la séance', () => lancerSeance(route), 'accent grand', { 'data-commencer': '' })));
    if (erreur) ecran.append(h('p', { class: 'message alerte-texte', role: 'alert', 'data-erreur-seance': '' }, erreur));
  }

  // ---- dessin ----------------------------------------------------------------------------------------------------------------------
  // Séance ouverte : une carte à montrer, ou la fin d'un tour. Ni l'une ni l'autre : plus aucune carte.
  function courant(s: Seance | null): { x: EnCours; carte: Carte | null } | null {
    const x = s && s.fin === null ? revision.voir(s.id) : null;
    const carte = x?.reste[0] ? etatFlashcards().cartes.find((c) => c.id === x.reste[0]) ?? null : null;
    return x && (carte || (!x.reste.length && x.revoir.length)) ? { x, carte } : null;
  }
  function cle(): string {
    if (!etatFlashcards().charge) return 'chargement';
    if (dormante()) return 'sommeil';
    const s = trouver();
    const c = courant(s);
    return JSON.stringify([s, c?.x.reste, c?.x.revoir, c?.x.jour, c?.carte && [c.carte, revision.historique(c.carte.id), titreChapitre(c.carte.matiere, c.carte.chapitre)], revision.annulable()?.carte, revision.regles(), retournee, enEdition, message, erreur, s ? 0 : cible(), base.lectureSeule]);
  }
  function maj(): void {
    if (gele || !vivant) return;
    const sommeil = etatFlashcards().charge && dormante();
    const s = etatFlashcards().charge && !sommeil ? trouver() : null;
    const c = courant(s);
    const carte = c?.carte ?? null;
    // Plus aucune carte dans la séance (la dernière vient d'être supprimée, ou refaite) : elle se termine. Tant que « Remettre la carte » est
    // proposé, elle attend : le bilan s'affiche, et elle se termine en quittant l'écran.
    if (s && s.fin === null && !c && !message?.restaurer && fermee !== s.id && !base.lectureSeule) { fermee = vue = s.id; void agir((ms) => revision.terminer(s.id, ms).then(() => undefined), () => undefined); return; }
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
    if (c) { vue = s!.id; debloquer ??= bloquerMiseAJour('séance'); } else { debloquer?.(); debloquer = null; }
    sauvegarde.seance(!!c); // fin de séance : l'envoi part tout de suite
    if (!etatFlashcards().charge) ecran.append(h('p', { class: 'vide' }, 'Chargement…'));
    else if (sommeil) vueSommeil();
    else if (c) { if (carte) vueCarte(c.x, carte); else vueFinTour(c.x); }
    else if (s) vueFin(s);
    else vueDepart();
  }
  changeeA = performance.now();
  maj();
  const prudent = redessinPrudent(ecran, maj);
  const arrets = [surChangementFlashcards(prudent.redessiner), surChangementCours(prudent.redessiner), prudent.nettoyer];
  return {
    element: ecran,
    nettoyer: () => {
      vivant = false;
      arrets.forEach((f) => f());
      document.removeEventListener('visibilitychange', surVisibilite);
      debloquer?.();
      const s = vue ? revision.seance(vue) : undefined;
      if (s && s.fin === null && !quitteVersCours && !revision.enSommeil(s) && (!s.faits || !courant(s))) void revision.terminer(s.id).catch((e) => consigner('séance de flashcards', e)); // ouverte sans répondre : aucune trace ; plus aucune carte : terminée
      sauvegarde.seance(false);
    },
  };
}
