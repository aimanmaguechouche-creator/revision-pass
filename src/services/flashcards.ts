// Branchement des flashcards sur le site (étape 9) : cartes et générations relues depuis la base, réglages (niveau de détail,
// profil, relecture automatique), modifier / supprimer, reprise d'une génération interrompue, écran gardé allumé.
import { garderAllume } from './veille';
import { attendMonAccord, type AutreFiche, type Chapitre, type FichierSuivi } from '../domain/chapitres';
import { cleChapitre, cleLecture, type LecturePage, detailAffiche, estPassagere, estVisible, lireReglagesFlashcards, paquetsDe, profilDe, reglagesFlashcardsParDefaut, sansAncienneAttente, sansFausseLongueur, sansModele, texteReprise, type Carte, type Detail, type Generation, type ReglagesFlashcards } from '../domain/flashcards';
import { modelesPourCartes } from '../domain/modeles';
import { matiere, type IdMatiere } from '../domain/matieres';
import { cartesVues, generationsVues, numeroPour, pourLaBase, type Lien } from '../domain/memeCours';
import { lireLegende, preparerPages, type PageElements } from '../domain/texteFiche';
import type { PageSuite } from '../domain/pagesLigne';
import { nomChapitre } from '../domain/versions';
import type { Op } from './base';
import { brancherBudget, chapitreMontre, chapitres, choisirVersion, dort, etatCours, gemini, noterOccupation, reunirCours, soirTermine, surChangementCours, versionAChoisir } from './cours';
import { base, enregistrer, reglagesBase, relireBientot, sauvegarde, surRestauration } from './donnees';
import { Generateur, type DocumentOuvert } from './generation';
import { depsDrive, jetonActuel, lireEtatGoogle, mettreEnFile, signalerSessionExpiree, surChangementGoogle } from './google';
import { consigner } from './journal';
import { lecture } from './lectureCours';
import { ErreurLecture } from './lecturePdf';
import { lireElements, pageEnJpeg } from './pdf';
import { ouvrirPdf } from './pdfjs';
import { intervallesParDefaut, jourDe, lireIntervalles, lireVacances, plages, VACANCES_PAR_DEFAUT, type Intervalles, type Periode, type Plage, type Suivi } from '../domain/revision';
import { departJ, minuteDuJour, type Contenu, type Ouvert } from '../domain/methodeJ';
import { idJournee, journeeVide, lireJournee, lireReglagesPlages, plagesParDefaut, REGLAGE_JOURNEE, type Journee, type ReglagesPlages } from '../domain/plages';
import { lignesPrevues } from '../domain/prevus';
import { ouverture } from '../domain/seance';
import { lireReglagesAgenda, REGLAGE_AGENDA, type ReglagesAgenda } from '../domain/agenda';
import { LecteurAgenda } from './agenda';
import { EnvoiAgenda, type DepsEnvoi } from './envoiAgenda';
import { evenementsVoulus } from './planAgenda';
import { EDITION } from './espace';
import { Revision } from './revision';
import { type QuestionsJ, Tableau } from './tableau';
import { Emploi } from './emploi';
import { Avance } from './avance';
import { Validation } from './validation';
import { estLeSoir, lireReglagesAvance, REGLAGE_AVANCE, type ReglagesAvance } from '../domain/avance';
import { prochaineRemiseAZero } from '../domain/gemini';
import { Tutorat } from './tutorat';
import { Notes } from './postit';
import { voulusTutorat, type Creneau } from '../domain/tutorat';
import { estFixe, type Voulu } from '../domain/envoiAgenda';
import { voulusCours } from '../domain/fixes';
import { lireReglagesTableau, reglagesTableauParDefaut, type ReglagesTableau } from '../domain/tableau';
import { nomDuChapitre, trouverChapitre } from '../domain/chapitres';

// ---- état en mémoire ---------------------------------------------------------------------------------------------------
// `cartes` et `generations` : exactement ce qui est dans la base. Tout le reste du site lit `vues()`, où deux fiches d'un même cours (« C'est le même
// cours », ou une fiche 2026-2027 qui a changé de numéro, domain/memeCours.ts) ne font qu'un chapitre ; sans rien de réuni, ce sont les mêmes objets.
let cartes = new Map<string, Carte>();
let generations = new Map<string, Generation>();
let versionCartes = 0; // change à chaque écriture ou relecture : `cartes` garde parfois le même objet
let vue: { l: Lien[]; cartes: Map<string, Carte>; generations: Map<string, Generation> } | null = null; // null : à refaire
function vues(): { cartes: Map<string, Carte>; generations: Map<string, Generation> } {
  const { liens } = etatCours();
  if (vue?.l !== liens) vue = { l: liens, cartes: cartesVues(liens, cartes), generations: generationsVues(liens, generations) };
  return vue;
}
let reglages: ReglagesFlashcards = reglagesFlashcardsParDefaut();
let relecture = true;
let intervalles: Intervalles = intervallesParDefaut();
let vacances: Periode[] = structuredClone(VACANCES_PAR_DEFAUT);
let sansJ: Plage[] = plages(vacances); // les mêmes, prêtes pour les calculs
let jEclair = true;
let placerQuestions = true; // étape 7 : Gemini cherche la page de chaque question
let cartesAvance = true; // préparation d'avance, facultative (section 13.1) ; sans matière cochée, elle ne fait rien
let reglagesAvance: ReglagesAvance = lireReglagesAvance(undefined);
let charge = false;
const ecouteurs = new Set<() => void>();
const notifier = (): void => ecouteurs.forEach((f) => f());
export const surChangementFlashcards = (f: () => void): (() => void) => { ecouteurs.add(f); return () => ecouteurs.delete(f); };
export const etatFlashcards = () => ({ cartes: [...vues().cartes.values()], generations: vues().generations, reglages, relecture, intervalles, vacances, jEclair, cartesAvance, placerQuestions, reglagesAvance, charge, enCours: generateur.enCours, detail: generateur.detail, relais: generateur.relais, surcharge: generateur.surcharge });
export const cartesDe = (m: IdMatiere, n: number): Carte[] => [...vues().cartes.values()].filter((c) => c.matiere === m && c.chapitre === n);
export const generationDe = (m: IdMatiere, n: number): Generation | null => vues().generations.get(cleChapitre(m, n)) ?? null;
// Cartes actives rangées sous ces numéros dans la base, même si elles sont montrées sous un autre.
export const cartesSous = (m: IdMatiere, numeros: readonly number[]): number => [...cartes.values()].filter((c) => c.matiere === m && c.etat === 'active' && numeros.includes(c.chapitre)).length;
// Mes choix de version sont lus avec les cours : sans eux, une version en sommeil repartirait.
export const pretAGenerer = (): boolean => charge && etatCours().charge && !base.lectureSeule && sauvegarde.phase === 'pret';

interface Fonctions { relectureCartes?: boolean; jEclair?: boolean; cartesAvance?: boolean; placerQuestions?: boolean }
let remplacees = false; // données remplacées depuis la dernière lecture
const poserVacances = (l: Periode[]): void => { vacances = l; sansJ = plages(l); };
const recharger = (): Promise<void> => reglagesBase.enFile(async () => {
  const valeur = async (id: string): Promise<unknown> => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur;
  cartes = new Map((await base.lireTout('flashcards')).map((c) => [c.id as string, sansFausseLongueur(c as unknown as Carte)]));
  generations = new Map((await base.lireTout('generations')).map((g) => [g.id as string, sansAncienneAttente(g as unknown as Generation)]));
  vue = null;
  versionCartes++;
  reglages = lireReglagesFlashcards(await valeur('flashcards'));
  const fonctions = (await valeur('fonctions')) as Fonctions | undefined;
  relecture = fonctions?.relectureCartes !== false;
  jEclair = fonctions?.jEclair !== false;
  cartesAvance = fonctions?.cartesAvance !== false;
  placerQuestions = fonctions?.placerQuestions !== false;
  intervalles = lireIntervalles(await valeur('intervalles'));
  poserVacances(lireVacances(await valeur('vacances')));
  reglagesTableau = lireReglagesTableau(await valeur('tableau'));
  reglagesPlages = lirePlages(await valeur('plages'));
  const lignesReglages = await base.lireTout('reglages');
  emploi.charger(lignesReglages);
  tutorat.charger(lignesReglages);
  notes.charger(lignesReglages);
  reglagesAvance = lireReglagesAvance(await valeur(REGLAGE_AVANCE));
  journees = new Map(lignesReglages.flatMap((r) => { const jour = String(r.id).startsWith(REGLAGE_JOURNEE) ? jourDe(String(r.id).slice(REGLAGE_JOURNEE.length)) : null; return jour === null ? [] : [[jour, lireJournee(r.valeur)] as const]; }));
  reglagesAgenda = lireReglagesAgenda(await valeur(REGLAGE_AGENDA));
  await agenda.charger(); // avant le premier plan
  await envoi.charger(remplacees);
  await envoiPerso?.charger(remplacees);
  remplacees = false;
  await revision.recharger();
  await tableau.recharger();
  charge = true;
  notifier();
});
async function ecrire(vuesOps: Op[]): Promise<void> {
  const ops = pourLaBase(vuesOps, { liens: etatCours().liens, cartes, generations, fichiers: etatCours().fichiersSuivis });
  await enregistrer(ops);
  for (const o of ops) {
    if ('vers' in o) { if (o.magasin === 'flashcards') cartes.delete(o.id as string); } else if ('put' in o) {
      if (o.store === 'flashcards') cartes.set(o.put.id as string, o.put as unknown as Carte);
      if (o.store === 'generations') {
        generations.set(o.put.id as string, o.put as unknown as Generation);
        noterOccupation(o.put as unknown as Generation);
      }
      if (o.store === 'niveaux-cartes') revision.recevoir(o.put as unknown as Suivi);
    } else if ('copier' in o) revision.copier(o.copier as string, o.sous as string);
  }
  vue = null;
  versionCartes++;
  notifier();
}

// ---- révision (étape 10) : tout passe par `revision`, qui écrit la réponse, la place et l'annulation en un seul bloc ------------------------
// Les questions des J (étape 7) : branchées par services/qcm.ts quand les questions et mes réponses sont lues. `regle` : lues, ou lecture ratée (les J se
// font alors sans questions) ; avant, le plan n'écrit rien dans Google Agenda.
interface BranchementQcm { choix: () => QuestionsJ | null; activite: (seance: string) => { dernier: number; ms: number } | null }
let qcm: BranchementQcm | null = null;
let regle = false;
let direRegle: () => void = () => undefined;
export const questionsReglees = new Promise<void>((ok) => { direRegle = ok; });
export const brancherQcm = (x: BranchementQcm): void => { qcm = x; };
export const redessinerPlan = (): void => notifier(); // une question lue, des QCM finis : les J et les scores sont à revoir
export const qcmRegles = (): void => { if (!regle) { regle = true; direRegle(); notifier(); } };
export const revision = new Revision({
  lire: (x) => base.lireTout(x),
  ecrire: enregistrer,
  cartes: () => vues().cartes,
  numero: chapitreMontre,
  visible: (c) => !dort(c.matiere, c.chapitre) && !tableau.endormie(c) && estVisible(c, detailAffiche(reglages, c.matiere, c.chapitre)),
  dort,
  paquets: (m, n) => paquetsDe(profilDe(reglages, m, n)),
  intervalles: () => intervalles,
  vacances: () => sansJ,
  colles: (jour) => tutorat.colles(jour).map((c) => ({ m: c.m, chapitres: c.chapitres?.map((n) => chapitreMontre(c.m, n)) ?? null })),
  eclair: () => jEclair,
  repos: (jour) => tableau.repos(jour),
  peutEcrire: () => charge && !base.lectureSeule,
  horloge: () => Date.now(),
  nouvelId: () => crypto.randomUUID(),
  activite: (id) => qcm?.activite(id) ?? null,
  j: () => tableau.lien,
  ligneDe: (c) => tableau.ligneDe(c),
  lignesCommencees: () => tableau.commencees(),
  notifier,
});

// ---- tableau de suivi (étape 12) : tout passe par `tableau`, seul à écrire les lignes et les J ------------------------------------------------
let reglagesTableau: ReglagesTableau = reglagesTableauParDefaut();
// Séance ouverte d'un J : son contenu et sa durée, fixés au départ.
const departDuJ = (id: string): { ct: Contenu; prev: number; ouvert: Ouvert } | null => { const s = revision.seanceJ(id)?.seance; return s ? { ct: s.ct!, prev: s.prev!, ouvert: ouverture(revision.avecQcm(s), revision.aujourdhui()) } : null; };
export const lesReglagesTableau = (): ReglagesTableau => reglagesTableau;
export const modifierReglagesTableau = (f: (r: ReglagesTableau) => void): Promise<boolean> => reglagesBase.changer('tableau', lireReglagesTableau, f, (n) => { reglagesTableau = n; notifier(); });
// Mes plages et ce que je dis d'une journée (étape 13). Tant que je n'ai rien changé, les plages sont les anciennes heures, converties à chaque lecture.
let reglagesPlages: ReglagesPlages = plagesParDefaut();
let journees = new Map<number, Journee>();
const RIEN_DIT = journeeVide();
const lirePlages = (brut: unknown): ReglagesPlages => lireReglagesPlages(brut, reglagesTableau.horaires);
export const lesPlages = (): ReglagesPlages => reglagesPlages;
export const modifierPlages = (f: (r: ReglagesPlages) => ReglagesPlages | void): Promise<boolean> => reglagesBase.changer('plages', lirePlages, f, (n) => { reglagesPlages = n; notifier(); });
export const laJournee = (jour: number): Journee => journees.get(jour) ?? RIEN_DIT;
export const modifierJournee = (jour: number, f: (j: Journee) => void): Promise<boolean> => reglagesBase.changer(idJournee(jour), lireJournee, f, (n) => { journees.set(jour, n); notifier(); });
// « Jour de repos » : mis ces jours-là, enlevé ceux-ci, en un seul bloc (tous les jours ensemble, ou rien). Le reste de la journée ne change pas.
export const modifierRepos = (oui: number[], non: number[]): Promise<void> => reglagesBase.enFile(async () => {
  const l = await Promise.all([...oui, ...non].map(async (jour) => {
    const { repos: _, ...j } = lireJournee(((await base.lire('reglages', idJournee(jour))) as { valeur?: unknown } | undefined)?.valeur);
    return [jour, oui.includes(jour) ? { ...j, repos: true as const } : j] as const;
  }));
  if (l.length) await enregistrer(l.map(([jour, valeur]) => ({ store: 'reglages', put: { id: idJournee(jour), valeur } })));
  for (const [jour, j] of l) journees.set(jour, j);
  notifier();
});
// Mes cours de la fac et de la mineure (étape 13 bis) : `emploi` est le seul à écrire leurs lignes, dans les réglages.
export const emploi = new Emploi({
  lire: async (id) => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur,
  ecrire: (ops) => enregistrer(ops),
  enFile: (f) => reglagesBase.enFile(f),
  aujourdhui: () => revision.aujourdhui(),
  minute: () => minuteDuJour(Date.now()),
  vacances: () => sansJ,
  lignes: () => tableau.toutes().map((l) => l.id),
  peutEcrire: () => charge && !base.lectureSeule,
  notifier,
});
// Mes colles et mes séances (étape 13 bis) : `tutorat` est le seul à écrire leurs lignes.
export const tutorat = new Tutorat({
  lire: async (id) => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur,
  ecrire: (ops) => enregistrer(ops),
  enFile: (f) => reglagesBase.enFile(f),
  corbeille: () => base.lireTout('corbeille'),
  restaurer: async (cle) => { const oui = await base.restaurerDeCorbeille(cle); if (oui) sauvegarde.apresModification(); return oui; },
  peutEcrire: () => charge && !base.lectureSeule,
  horloge: () => Date.now(),
  notifier,
});
// Mes notes du pense-bête (étape 15) : `notes` est le seul à écrire leurs lignes.
export const notes = new Notes({
  lire: async (id) => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur,
  ecrire: (ops) => enregistrer(ops),
  enFile: (f) => reglagesBase.enFile(f),
  corbeille: () => base.lireTout('corbeille'),
  peutEcrire: () => charge && !base.lectureSeule,
  horloge: () => Date.now(),
  identifiant: () => crypto.randomUUID(),
  notifier,
});
// Ce que Google Agenda montre à heure fixe. Version de test : avec les J, dans « Révisions (TEST) » ; version stable : dans mon agenda principal.
const connu = (objet: string): boolean => (objet.startsWith('edt:') && !!emploi.cours(objet.slice(4))) || (objet.startsWith('tut:') && !!tutorat.un(objet.slice(4)));
export const nomsChapitres = (c: Creneau): string => (c.chapitres === null ? 'Tous les chapitres déjà vus' : c.chapitres.map((n) => nomDuChapitre(chapitres(), c.m, chapitreMontre(c.m, n))).join('\n'));
const fixes = (): Voulu[] => [...voulusCours(emploi.pourAgenda(), EDITION), ...voulusTutorat(tutorat.tous(), EDITION === 'stable', nomsChapitres)];
// Google Agenda, en lecture seule (étape 13, livraison 2) : mes choix sont sauvegardés, ce qui est lu reste sur l'iPad (`agenda-lu`).
let reglagesAgenda: ReglagesAgenda = lireReglagesAgenda(undefined);
export const lesReglagesAgenda = (): ReglagesAgenda => reglagesAgenda;
export const modifierReglagesAgenda = (f: (r: ReglagesAgenda) => void): Promise<boolean> => reglagesBase.changer(REGLAGE_AGENDA, lireReglagesAgenda, f, (n) => { reglagesAgenda = n; notifier(); });
const DELAI_AGENDA_MS = 30_000; // une demande sans réponse ne bloque jamais la suivante
export const agenda = new LecteurAgenda({
  google: { ...depsDrive(), fetch: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(DELAI_AGENDA_MS) }) },
  compte: () => lireEtatGoogle().compte?.permissionId ?? null,
  reglages: () => reglagesAgenda,
  lire: () => base.lireTout('agenda-lu'),
  garder: (l) => { if (!base.lectureSeule) void base.ecrire([{ store: 'agenda-lu', vider: true }, ...l.map((put) => ({ store: 'agenda-lu' as const, put }))]).catch((e) => consigner('agenda', e)); },
  double: (e) => estFixe(e.etiquette) && (e.edition === EDITION || (!!e.objet && connu(e.objet))),
  attendreSession: (tache) => mettreEnFile('agenda', tache),
  sessionExpiree: signalerSessionExpiree,
  horloge: () => Date.now(),
  journal: consigner,
  change: notifier,
});
export const tableau = new Tableau({
  questions: () => qcm?.choix() ?? null,
  questionsOuvertes: (id) => { const s = revision.seanceJ(id)?.seance; return s ? s.qs?.length ?? 0 : undefined; },
  lire: (x) => base.lireTout(x),
  lireReglage: async (id) => ((await base.lire('reglages', id)) as { valeur?: unknown } | undefined)?.valeur,
  ecrire,
  enFile: (f) => reglagesBase.enFile(f),
  fichiers: () => etatCours().fichiersSuivis,
  chapitres,
  trouver: (m, n) => trouverChapitre(chapitres(), m, chapitreMontre(m, n)),
  numeroPour: (m, n, ed) => numeroPour(etatCours().liens, m, n, ed),
  aChoisir: (c) => versionAChoisir(c.matiere, c.numero),
  cartes: () => vues().cartes,
  versionCartes: () => versionCartes,
  affichee: (c) => !dort(c.matiere, c.chapitre) && estVisible(c, detailAffiche(reglages, c.matiere, c.chapitre)),
  historique: (id) => revision.historique(id),
  dues: (m, jour) => revision.matiere(m, jour).dues,
  anatomie: { minutes: () => reglagesTableau.anatomie, dues: (jour) => revision.duesAnatomie(jour), seance: () => revision.seanceAnatomie() },
  eclair: (jour) => ['pret', 'encours'].includes(revision.eclair(jour).etat),
  suite: () => revision.suite(),
  vacances: () => sansJ,
  pause: () => plages(reglagesTableau.pause),
  plages: () => reglagesPlages,
  journee: laJournee,
  agenda: (jour) => [...agenda.bloque(jour), ...emploi.blocs(jour), ...tutorat.blocs(jour)],
  // Dans ce magasin : le plan du jour (ceux des jours passés s'en vont) et ce qui a été envoyé à Google Agenda. Une panne n'empêche rien, il se recalcule.
  prevus: { version: () => emploi.version, lignes: (l, auj) => lignesPrevues(emploi.tous(), l, auj, (x) => tableau.chapitreDe(x)?.titre ?? x.titre), couvert: (jour) => emploi.couvert(jour) },
  garder: (p) => { const envoyes = [envoi.ligne(), envoiPerso?.ligne()].filter((l) => !!l); if (!base.lectureSeule) void base.ecrire([{ store: 'placements', vider: true }, ...[p as unknown as Record<string, unknown>, ...envoyes].map((put) => ({ store: 'placements' as const, put }))]).catch((e) => consigner('placement', e)); prevoirEnvois(); },
  pret: () => charge && regle && etatCours().charge,
  limite: () => reglagesTableau.limite,
  regles: () => reglagesTableau.j,
  commence: departDuJ,
  travail: () => revision.travailFini(),
  equilibre: () => reglagesTableau.equilibre,
  ouverte: (id) => revision.ouverteJ(id),
  preparer: (c, id, pages, depart) => generateur.preparerLigne(c.matiere, c.numero, id, pages, depart),
  oublier: (c, id, pages, gardees) => generateur.sansLigne(c.matiere, c.numero, id, pages, gardees),
  pasEcrites: (c) => generateur.pasEcrites(c.matiere, c.numero),
  seulGeneration: (f) => generateur.seul(f),
  lancer: (c) => generateur.lancer(c.cle),
  peutEcrire: () => charge && !base.lectureSeule,
  horloge: () => Date.now(),
  notifier,
});
// Écriture dans l'agenda « Révisions » (étape 13, livraison 3).
const depsEnvoi = (nom: string): Omit<DepsEnvoi, 'voulus'> => ({
  google: { ...depsDrive(), fetch: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(DELAI_AGENDA_MS) }) },
  version: EDITION,
  compte: () => lireEtatGoogle().compte?.permissionId ?? null,
  lire: () => base.lireTout('placements'),
  garder: (l) => { if (!base.lectureSeule) void base.ecrire([{ store: 'placements', put: l }]).catch((e) => consigner('envoi agenda', e)); },
  pret: () => pretAGenerer() && !sauvegarde.occupee && tableau.charge && ['a-jour', 'echec'].includes(agenda.etat),
  arret: () => !charge || base.lectureSeule !== null,
  attendreSession: (tache) => mettreEnFile(nom, tache),
  sessionExpiree: signalerSessionExpiree,
  horloge: () => Date.now(),
  minuteur: (f, ms) => { const t = setTimeout(f, ms); return () => clearTimeout(t); },
  journal: consigner,
});
export const envoi = new EnvoiAgenda({
  ...depsEnvoi('agenda-envoi'),
  voulus: () => [...evenementsVoulus({ tableau, heuresDuJ: revision.heuresDuJ, eclairsFaits: revision.eclairsFaits, eclair: (jour) => { const x = revision.eclair(jour); return 'm' in x ? x.m : null; }, veille: (jour) => { const x = revision.eclair(jour); return x.etat === 'pret' && !!x.veille; }, enSeance: revision.enSeance, nomMatiere: (m) => matiere(m)!.nom }), ...(EDITION === 'test' ? fixes() : [])],
});
// Mes cours et mon tutorat, dans mon agenda principal : jamais dans la version de test.
export const envoiPerso: EnvoiAgenda | null = EDITION === 'stable' ? new EnvoiAgenda({ ...depsEnvoi('agenda-envoi-personnel'), personnel: true, voulus: fixes }) : null;
const prevoirEnvois = (ouverture = false): void => { envoi.prevoir(ouverture); envoiPerso?.prevoir(ouverture); };

// « Ne pas compter » : cette date, ou toute la série. Le site ne modifie jamais l'événement.
export const compterEvenements = (ids: string[], oui: boolean): Promise<boolean> => modifierReglagesAgenda((r) => { r.ignores = [...r.ignores.filter((i) => !ids.includes(i)), ...(oui ? [] : ids)]; });
export const cocherAgenda = (id: string, oui: boolean): Promise<boolean> => modifierReglagesAgenda((r) => { r.coches = [...r.coches.filter((i) => i !== id), ...(oui ? [id] : [])]; }).then((ok) => { void agenda.actualiser(); return ok; });

// ---- cartes -----------------------------------------------------------------------------------------------------------------
// Modifier : ce que j'enregistre est tranché par moi, la carte n'est plus « douteuse » ni « à vérifier ».
export async function modifierCarte(id: string, recto: string, verso: string): Promise<void> {
  const c = cartes.get(id);
  if (c?.etat !== 'active') throw new Error('Pas enregistré : cette carte a été supprimée ou remplacée depuis. Ton texte est gardé ici.'); // jamais un faux « enregistré »
  await ecrire([{ store: 'flashcards', put: { ...c, recto, verso, signe: null, raison: null, modifiee: Date.now() } }]);
}
// « Carte correcte » : je tranche sans rien changer, comme « Enregistrer » sans modification. Refusé si la carte a changé depuis l'affichage.
export async function validerCarte(vue: Carte): Promise<void> {
  const c = cartes.get(vue.id);
  if (c && (c.recto !== vue.recto || c.verso !== vue.verso)) throw new Error('cette carte vient de changer, relis-la.');
  await modifierCarte(vue.id, vue.recto, vue.verso);
}
export const supprimerCarte = (id: string): Promise<void> => ecrire([{ vers: 'corbeille', magasin: 'flashcards', id, date: Date.now() }]);
export interface CarteSupprimee { cle: string; carte: Carte; date: number }
export async function cartesSupprimees(): Promise<CarteSupprimee[]> {
  return (await base.lireTout('corbeille')).filter((c) => c.magasin === 'flashcards')
    .map((c) => ({ cle: c.id as string, carte: c.enregistrement as unknown as Carte, date: c.date as number })).sort((a, b) => b.date - a.date);
}
export async function restaurerCarte(cle: string): Promise<void> {
  const c = await base.lire('corbeille', cle);
  if (!c || !(await base.restaurerDeCorbeille(cle))) return;
  sauvegarde.apresModification();
  cartes.set(c.idOrigine as string, sansFausseLongueur(c.enregistrement as unknown as Carte));
  vue = null;
  versionCartes++;
  notifier();
}

// ---- réglages -----------------------------------------------------------------------------------------------------------------
export const modifierReglagesFlashcards = (f: (r: ReglagesFlashcards) => void): Promise<boolean> =>
  reglagesBase.changer('flashcards', lireReglagesFlashcards, f, (n) => { reglages = n; notifier(); });
const reglerFonction = (f: (v: Fonctions) => void): Promise<boolean> =>
  reglagesBase.changer('fonctions', (v) => ({ ...((v as object | undefined) ?? {}) }) as Fonctions, f, (v) => { relecture = v.relectureCartes !== false; jEclair = v.jEclair !== false; cartesAvance = v.cartesAvance !== false; placerQuestions = v.placerQuestions !== false; notifier(); });
export const reglerRelecture = (oui: boolean): Promise<boolean> => reglerFonction((v) => { v.relectureCartes = oui; });
export const reglerAvance = (oui: boolean): Promise<boolean> => reglerFonction((v) => { v.cartesAvance = oui; });
export const reglerPlacement = async (oui: boolean): Promise<boolean> => { const ok = await reglerFonction((v) => { v.placerQuestions = oui; }); redessinerPlan(); return ok; };
export const modifierAvance = (f: (r: ReglagesAvance) => void): Promise<boolean> => reglagesBase.changer(REGLAGE_AVANCE, lireReglagesAvance, f, (n) => { reglagesAvance = n; notifier(); });
export const reglerEclair = (oui: boolean): Promise<boolean> => reglerFonction((v) => { v.jEclair = oui; });
export const modifierIntervalles = (f: (r: Intervalles) => void): Promise<boolean> => reglagesBase.changer('intervalles', lireIntervalles, f, (n) => { intervalles = n; notifier(); });
export const modifierVacances = (f: (l: Periode[]) => Periode[]): Promise<boolean> => reglagesBase.changer('vacances', lireVacances, f, (l) => { poserVacances(l); notifier(); });
export const detailDuChapitre = (m: IdMatiere, n: number): Detail => detailAffiche(reglages, m, n);

// ---- génération -----------------------------------------------------------------------------------------------------------------
async function ouvrir(f: FichierSuivi): Promise<DocumentOuvert> {
  const pdf = await lecture.obtenir(f);
  if (pdf.ancienne) throw new ErreurLecture('hors-ligne', 'Hors ligne : la dernière version de la fiche n\'est pas sur l\'iPad. La génération reprendra avec le réseau.');
  const { doc, ops, fermer } = await ouvrirPdf(pdf.octets.slice(), true);
  try {
    const elements: PageElements[] = [];
    for (let n = 1; n <= doc.numPages; n++) elements.push(await lireElements(doc, n, ops));
    return { elements, jpeg: async (n) => new Uint8Array(await (await pageEnJpeg(doc, n)).arrayBuffer()), fermer };
  } catch (e) {
    await fermer().catch(() => undefined);
    throw e;
  }
}
// Le texte des pages d'une fiche, pour placer les questions (étape 7) : texte du PDF, ou lecture d'une page scannée déjà faite pour les cartes. Aucun appel.
const lecturesDe = (c: Chapitre): Record<string, LecturePage> => generations.size ? Object.assign({}, ...[...generations.values()].filter((g) => g.matiere === c.matiere).map((g) => g.lectures)) : {};
let lecturesVues: { g: unknown; cle: string; l: Record<string, LecturePage> } | null = null;
const lectures = (c: Chapitre): Record<string, LecturePage> => { if (lecturesVues?.g !== generations || lecturesVues.cle !== `${c.matiere} ${versionCartes}`) lecturesVues = { g: generations, cle: `${c.matiere} ${versionCartes}`, l: lecturesDe(c) }; return lecturesVues.l; };
const typeDe = (x: PageSuite): string | undefined => etatCours().fichiersSuivis.find((f) => f.id === x.fichier)?.pages?.[x.page - 1]?.type;
export const pageLisible = (x: PageSuite, c: Chapitre): boolean => typeDe(x) === 'tapee' || !!lectures(c)[cleLecture({ id: x.fichier, md5: x.md5 }, x.page)]?.lignes?.length;
export const versionDesCartes = (): number => versionCartes;
let textesVus: { cle: string; l: Map<string, string | null> } | null = null; // un chapitre à la fois : plusieurs envois pour les mêmes pages
export async function textesDesPages(c: Chapitre, pages: PageSuite[]): Promise<(string | null)[]> {
  const de = (x: PageSuite): string => `${x.fichier}:${x.md5}:${x.page}`;
  if (textesVus?.cle !== c.cle) textesVus = { cle: c.cle, l: new Map() };
  const { l } = textesVus;
  for (const id of new Set(pages.filter((x) => !l.has(de(x))).map((x) => x.fichier))) {
    const voulues = pages.filter((x) => x.fichier === id && !l.has(de(x))), f = etatCours().fichiersSuivis.find((x) => x.id === id);
    if (!f) throw new Error('Fiche absente du site.');
    for (const x of voulues) { const lues = lectures(c)[cleLecture({ id, md5: x.md5 }, x.page)]?.lignes; if (lues?.length) l.set(de(x), lues.filter((y) => !y.retire).map((y) => y.texte).join('\n')); }
    const reste = voulues.filter((x) => !l.has(de(x)));
    if (!reste.length) continue;
    if (!reste.some((x) => typeDe(x) === 'tapee')) { reste.forEach((x) => l.set(de(x), null)); continue; }
    const doc = await ouvrir(f);
    try {
      const legende = lireLegende(f.couverture ? doc.elements[0]?.elements ?? null : null);
      for (const x of reste) l.set(de(x), (typeDe(x) === 'tapee' && doc.elements[x.page - 1] ? preparerPages(doc.elements, [x.page], legende)[0]?.lignes.join('\n') : null) || null);
    } finally { await doc.fermer().catch(() => undefined); }
  }
  return pages.map((x) => l.get(de(x)) ?? null);
}
// Aucun appel : version en sommeil, ou deux versions et aucune choisie (même si la génération a commencé quand il n'y en avait qu'une).
const enPause = (m: IdMatiere, n: number): boolean => dort(m, n) || versionAChoisir(m, n);
const chapitreDe = (m: IdMatiere, n: number): Chapitre | undefined => chapitres().find((c) => c.matiere === m && c.numero === n);
// Elle attendait que je dise quelle fiche garder, et 2026-2027 est arrivée : rien ne repart sans moi (« Continuer »).
export const attendContinuer = (g: Generation): boolean => attendMonAccord(chapitreDe(g.matiere, g.chapitre), g) && !generateur.continuee(g.id);
// Tout seul : version stable, le soir, une fois les tâches du soir faites. Version de test : seulement par le bouton des réglages.
const avancePossible = (): boolean => cartesAvance && EDITION === 'stable' && soirTermine() && estLeSoir(Date.now(), prochaineRemiseAZero(Date.now()));
export const generateur = new Generateur({
  fichiers: () => etatCours().fichiersSuivis,
  chapitre: chapitreDe,
  numero: chapitreMontre,
  dort: enPause,
  attend: (g) => attendMonAccord(chapitreDe(g.matiere, g.chapitre), g),
  ouvrir,
  generer: (d) => gemini.generer(d),
  cartes: () => [...vues().cartes.values()],
  generations: () => [...vues().generations.values()],
  ecrire,
  profil: (m, n) => profilDe(reglages, m, n),
  relecture: () => relecture,
  pagesLignes: (ids) => tableau.pagesDesLignes(ids),
  duJour: (ids) => tableau.duJour(ids),
  avancePossible,
  revisee: revision.revisee,
  commencee: revision.commencee,
  peutTravailler: pretAGenerer,
  oublierPauses: () => gemini.oublierPauses(),
  modelesChoisis: () => modelesPourCartes(etatCours().reglagesGemini).length > 0,
  principalChoisi: () => modelesPourCartes(etatCours().reglagesGemini, true).length > 0,
  horloge: () => Date.now(),
  nouvelId: () => crypto.randomUUID(),
  journal: consigner,
  notifier: () => { suivreTravail(); notifier(); },
});

// Cartes préparées d'avance et budget du jour (étape 13 bis).
export const avance = new Avance({
  reglages: () => reglagesAvance, actif: () => cartesAvance && !base.lectureSeule, aujourdhui: () => revision.aujourdhui(), du: emploi.du, cours: emploi.cours, importe: () => emploi.importe, ajoute: (id) => emploi.ligneDe(id) !== null,
  chapitres, trouver: (m, n) => trouverChapitre(chapitres(), m, chapitreMontre(m, n)), lignes: () => tableau.toutes().map((l) => ({ id: l.id, j0: departJ(l) })), // anatomie : ses cartes se demandent quand la fiche arrive
  pagesLigne: (id) => { const l = tableau.ligne(id), c = l && tableau.chapitreDe(l); return c ? { chapitre: c, pages: tableau.pages(l).pages } : null; },
  ligneDe: tableau.ligneDe, aFaire: (c, partie, pages) => generateur.resteAFaire(c, partie, pages), occupe: (c) => !!vues().generations.get(c.cle)?.travail, preparer: (m, n, partie, cours) => generateur.preparerAvance(m, n, partie, cours),
});
brancherBudget(() => (charge && tableau.charge ? avance.budget() : null));
// « Préparer maintenant » (version de test, où rien ne part tout seul).
export async function preparerMaintenant(): Promise<number> {
  const n = await avance.demander(), l = [...vues().generations.values()].filter((g) => g.travail?.avance);
  for (const g of l) generateur.lancer(g.id);
  return Math.max(n, l.length);
}
let avanceEnCours = false, avanceEncore = false;
async function suivreAvance(): Promise<void> {
  if (avanceEnCours) { avanceEncore = true; return; }
  if (!charge || !tableau.charge || !etatCours().charge || base.lectureSeule || sauvegarde.phase !== 'pret') return;
  avanceEnCours = true;
  try {
    await generateur.accorderAvance(avance.suite, avance.attendu);
    if (avancePossible() && await avance.demander()) reprendre();
  } catch (e) { consigner('cartes préparées d\'avance', e); } finally { avanceEnCours = false; }
  if (avanceEncore) { avanceEncore = false; void suivreAvance(); }
}

// Les CM finis, ajoutés tout seuls à « Mes cours » (étape 13 bis). Pas encore connecté à Google : 20 secondes d'attente, le temps de relire la sauvegarde.
const ATTENTE_GOOGLE_MS = 20_000;
const pretAValider = (): boolean => charge && tableau.charge && etatCours().charge && !base.lectureSeule && !sauvegarde.occupee
  && (sauvegarde.phase === 'pret' || (['attente-connexion', 'recherche-echec'].includes(sauvegarde.phase) && performance.now() > ATTENTE_GOOGLE_MS));
export const validation = new Validation({
  emploi, tableau, chapitres, trouver: (m, n) => trouverChapitre(chapitres(), m, chapitreMontre(m, n)), pret: pretAValider, minute: () => minuteDuJour(Date.now()), horloge: () => Date.now(), journal: consigner,
});

// « C'est le même cours » (`avec` : l'autre fiche) et son annulation (null). Pendant une génération, le site attend : ses pages en route appartiennent
// encore à l'une des deux fiches.
export const GENERATION_EN_COURS = 'des flashcards sont en cours de génération pour l\'une de ces deux fiches. Attends la fin, puis recommence.';
const numerosDe = (c: Chapitre): number[] => [c.numero, ...(c.jumeau ? [c.jumeau.numero] : []), ...(c.proche ? [c.proche.numero] : []), ...(c.memeCours?.numeros ?? []), ...(c.numeros ?? [])];
export const enGeneration = (c: Chapitre): boolean => numerosDe(c).some((n) => !!generations.get(cleChapitre(c.matiere, n))?.travail);
// La fiche principale. Quand les deux années n'ont pas le même numéro, leurs cartes sont rangées à part : le site attend aussi la fin d'une génération.
export const cocherPrincipale = (c: Chapitre, version: string): Promise<() => Promise<boolean>> =>
  choisirVersion(c, version, () => (c.numeros?.length && enGeneration(c) ? GENERATION_EN_COURS : null));
export const direMemeCours = (c: Chapitre, avec: AutreFiche | null): Promise<boolean> => reunirCours(c, avec, () => (!charge ? 'tes flashcards ne sont pas encore lues, réessaie dans un instant.' : enGeneration(c) ? GENERATION_EN_COURS : null));

let minuteur: ReturnType<typeof setTimeout> | null = null;
function suivreTravail(): void {
  garderAllume('flashcards', !!generateur.enCours); // écran gardé allumé pendant la génération
  // Quota du jour atteint : alerte dans le nuage, et reprise toute seule à la remise à zéro. Autre arrêt passager : reprise à l'heure notée.
  let prochaine = Infinity;
  for (const g of vues().generations.values()) {
    const e = enPause(g.matiere, g.chapitre) || attendContinuer(g) || g.travail?.avance ? null : g.travail?.erreur; // version en sommeil ou à choisir : ni alerte, ni reprise à prévoir
    const id = `flashcards-${g.id}`;
    if (e?.code === 'attente' && e.reprise && !sansModele(e)) {
      prochaine = Math.min(prochaine, e.reprise);
      if (generateur.enCours === g.id) continue;
      const c = chapitreDe(g.matiere, g.chapitre);
      sauvegarde.alerterDepuisAilleurs(id, `Flashcards de ${c?.titre ?? `${matiere(g.matiere)?.court}, ${nomChapitre(g.chapitre).toLowerCase()}`} : quota Gemini du jour ${/^Quota/.test(e.message) ? 'atteint' : 'presque atteint'}, reprise ${texteReprise(e.reprise, Date.now())}`);
    } else {
      sauvegarde.retirerAlerte(id);
      const heure = generateur.heureReprise(g);
      if (e && heure && estPassagere(e.code) && generateur.enCours !== g.id) prochaine = Math.min(prochaine, heure);
    }
  }
  if (minuteur) clearTimeout(minuteur);
  minuteur = prochaine < Infinity ? setTimeout(reprendre, Math.max(1000, prochaine - Date.now() + 5000)) : null;
}
const reprendre = (): void => {
  if (navigator.onLine === false || document.visibilityState === 'hidden') return; // en arrière-plan, la demande serait coupée : repris au retour
  void generateur.reprendre().catch((e) => consigner('génération des flashcards', e));
};

export async function demarrerFlashcards(): Promise<void> {
  const lireAgenda = (): void => { if (charge) { void agenda.siBesoin(); prevoirEnvois(true); } };
  // Tout changement (J fait, cours ajouté, carte révisée, réglage, agenda relu, titre d'un chapitre) peut déplacer des J.
  for (const surveiller of [surChangementFlashcards, surChangementCours, agenda.surChangement]) surveiller(() => { if (charge) { prevoirEnvois(); void suivreAvance(); void validation.suivre(); } });
  setTimeout(() => void validation.suivre(), ATTENTE_GOOGLE_MS + 500);
  setInterval(() => { if (document.visibilityState === 'visible') void validation.suivre(); }, 30_000); // la fin d'un CM, le soir
  const relire = (): Promise<void> => recharger().then(() => { suivreTravail(); reprendre(); lireAgenda(); }).catch((e) => { consigner('lecture des flashcards', e); relireBientot(e, () => { if (!charge) void relire(); }); });
  // Données remplacées (restauration, mise à jour depuis le Drive) : aucune génération ne repart avant de les avoir relues.
  surRestauration(() => { charge = false; remplacees = true; void relire(); });
  let pret = sauvegarde.phase === 'pret';
  sauvegarde.surChangement(() => {
    const p = sauvegarde.phase === 'pret';
    if ((envoi.manque || envoiPerso?.manque) && !sauvegarde.occupee) prevoirEnvois(); // le Drive est relu : ce qui attendait part
    if (p === pret) return;
    pret = p;
    notifier(); // le bouton « Générer » dépend de cet état
    if (p) { reprendre(); prevoirEnvois(true); void validation.suivre(); }
  });
  const gemini = (): string => `${JSON.stringify([etatCours().choixVersions, etatCours().mesLiens])} ${etatCours().charge} ${etatCours().aCle} ${modelesPourCartes(etatCours().reglagesGemini).length > 0} ${modelesPourCartes(etatCours().reglagesGemini, true).length > 0}`;
  let avant = gemini();
  surChangementCours(() => {
    const g = gemini();
    if (g === avant) {
      if (charge && vue && vue.l !== etatCours().liens) { suivreTravail(); notifier(); } // une fiche 2026-2027 a repris un cours sous un autre numéro : montré, rien n'est lancé
      return;
    }
    avant = g;
    suivreTravail();
    notifier();
    reprendre(); // un modèle vient d'être choisi ou retrouvé, ou je reviens à une version du cours : ce qui l'attendait repart
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    notifier(); // le jour a pu changer pendant que l'app était en arrière-plan
    if (charge) { reprendre(); lireAgenda(); } else void relire();
  });
  window.addEventListener('online', () => { reprendre(); lireAgenda(); });
  let jetonLu: string | null = null;
  surChangementGoogle(() => {
    if (lireEtatGoogle().etat === 'connecte') reprendre();
    // Nouvelle session (reconnexion, autre compte, droit donné) : une lecture par jeton. À chaque changement, ou sans jeton, elle se remettrait en attente et reviendrait ici sans fin.
    const j = jetonActuel();
    if (j && j !== jetonLu && charge) { jetonLu = j; lireAgenda(); }
    agenda.notifier();
  });
  await relire();
}
